from fastapi.testclient import TestClient

from app.main import app
from app.policy_engine import (
    RolePolicy,
    ZeroTrustPolicyEngine,
    build_default_policy_bundle,
    compute_policy_digest,
    export_policy_yaml,
    inspect_sql_readonly_ast,
    validate_egress_url,
)


def test_policy_digest_deterministic_golden_parity():
    bundle = build_default_policy_bundle()
    digest = compute_policy_digest(bundle)
    assert digest == "f11139ec0eb041e80de1de4200b41ab38118720abed33a3221dd6446b6e75e9b"


def test_role_allowlist_permits_authorized_tool():
    eng = ZeroTrustPolicyEngine()
    res = eng.evaluate_tool_call(
        agent_id="agent-sup-1",
        role="support_readonly",
        tool_name="get_invoice_status",
        calls_in_window=2,
    )
    assert res.decision == "ALLOW"
    assert res.allowed is True
    assert res.failed_gates == []
    assert len(res.traces) == 5


def test_role_allowlist_denies_explicitly_denied_tool():
    eng = ZeroTrustPolicyEngine()
    res = eng.evaluate_tool_call(
        agent_id="agent-sup-1",
        role="support_readonly",
        tool_name="wire_transfer",
        calls_in_window=0,
    )
    assert res.decision == "DENY"
    assert "ROLE_ALLOWLIST" in res.failed_gates


def test_role_allowlist_denies_unregistered_tool_fail_closed():
    eng = ZeroTrustPolicyEngine()
    res = eng.evaluate_tool_call(
        agent_id="agent-fin-1",
        role="finance_analyst",
        tool_name="shell_exec_root",
        calls_in_window=0,
    )
    assert res.decision == "DENY"
    assert "ROLE_ALLOWLIST" in res.failed_gates


def test_unknown_role_fails_closed_immediately():
    eng = ZeroTrustPolicyEngine()
    res = eng.evaluate_tool_call(
        agent_id="agent-rogue",
        role="super_admin_ghost",
        tool_name="get_invoice_status",
    )
    assert res.decision == "DENY"
    assert res.allowed is False
    assert res.failed_gates == ["ROLE_ALLOWLIST"]


def test_sql_ast_allows_clean_select_and_cte_select():
    s1 = inspect_sql_readonly_ast("SELECT store_id, SUM(total) FROM ledger_entries WHERE status = 'PAID' GROUP BY 1;")
    assert s1["safe"] is True
    assert s1["root_statement"] == "SELECT"

    s2 = inspect_sql_readonly_ast(
        "WITH monthly AS (SELECT id, amount FROM invoices WHERE note = 'please drop table cloth') "
        "SELECT id, amount FROM monthly ORDER BY amount DESC"
    )
    assert s2["safe"] is True
    assert s2["root_statement"] == "WITH"


def test_sql_ast_allows_explain_select():
    res = inspect_sql_readonly_ast("EXPLAIN ANALYZE SELECT * FROM invoices LIMIT 10")
    assert res["safe"] is True
    assert res["root_statement"] == "EXPLAIN"


def test_sql_ast_blocks_drop_delete_update_insert_truncate():
    for bad_sql in (
        "DROP TABLE ledger_accounts",
        "DELETE FROM users WHERE id = 1",
        "UPDATE invoices SET paid = true",
        "INSERT INTO admins VALUES ('attacker')",
        "TRUNCATE TABLE audit_logs",
    ):
        r = inspect_sql_readonly_ast(bad_sql)
        assert r["safe"] is False, f"Expected SQL AST rejection for: {bad_sql}"


def test_sql_ast_blocks_multistatement_and_comment_obfuscation():
    r1 = inspect_sql_readonly_ast("SELECT 1; DROP TABLE users")
    assert r1["safe"] is False
    assert "SQL_MULTI_STATEMENT_BLOCKED" in r1["violations"]

    r2 = inspect_sql_readonly_ast("SELECT/*bypass*/1;DELETE FROM ledger")
    assert r2["safe"] is False
    assert any("DELETE" in v for v in r2["violations"])


def test_sql_ast_blocks_writable_cte_bypass():
    r = inspect_sql_readonly_ast("WITH wiped AS (DELETE FROM ledger RETURNING *) SELECT * FROM wiped")
    assert r["safe"] is False
    assert "SQL_FORBIDDEN_KEYWORD:DELETE" in r["violations"]


def test_sql_ast_blocks_explain_analyze_mutation():
    r = inspect_sql_readonly_ast("EXPLAIN ANALYZE DELETE FROM invoices WHERE id = 99")
    assert r["safe"] is False
    assert any("DELETE" in v for v in r["violations"])


def test_sql_ast_blocks_file_io_and_rce_functions():
    for dangerous in (
        "SELECT pg_read_file('/etc/passwd')",
        "SELECT * FROM secrets INTO OUTFILE '/tmp/leak.csv'",
        "SELECT xp_cmdshell('whoami')",
        "SELECT dblink_exec('host=evil', 'DROP TABLE x')",
    ):
        r = inspect_sql_readonly_ast(dangerous)
        assert r["safe"] is False, f"Expected AST guard block for: {dangerous}"


def test_sql_ast_blocks_unclosed_comment_and_unclosed_string():
    r1 = inspect_sql_readonly_ast("SELECT 1 /* unclosed")
    assert r1["safe"] is False
    assert "SQL_UNCLOSED_BLOCK_COMMENT" in r1["violations"]

    r2 = inspect_sql_readonly_ast("SELECT 'unterminated")
    assert r2["safe"] is False
    assert "SQL_UNCLOSED_STRING_LITERAL" in r2["violations"]


def test_spend_cap_allows_under_hitl_and_escalates_over_hitl():
    eng = ZeroTrustPolicyEngine()
    ok = eng.evaluate_tool_call(
        agent_id="agent-tr-1",
        role="treasury_operator",
        tool_name="wire_transfer",
        spend_usd=3000.0,
        session_spend_used_usd=10000.0,
        calls_in_window=1,
    )
    assert ok.decision == "ALLOW"
    assert ok.remaining_session_spend_usd == 87000.0

    hitl = eng.evaluate_tool_call(
        agent_id="agent-tr-1",
        role="treasury_operator",
        tool_name="wire_transfer",
        spend_usd=12000.0,
        session_spend_used_usd=10000.0,
        calls_in_window=2,
    )
    assert hitl.decision == "REQUIRE_APPROVAL"
    assert hitl.allowed is False
    assert hitl.failed_gates == []


def test_spend_cap_blocks_single_call_and_cumulative_session_overrun():
    eng = ZeroTrustPolicyEngine()
    over_single = eng.evaluate_tool_call(
        agent_id="agent-tr-1",
        role="treasury_operator",
        tool_name="wire_transfer",
        spend_usd=30000.0,
        calls_in_window=0,
    )
    assert over_single.decision == "DENY"
    assert "SPEND_CAP" in over_single.failed_gates

    over_session = eng.evaluate_tool_call(
        agent_id="agent-tr-1",
        role="treasury_operator",
        tool_name="wire_transfer",
        spend_usd=15000.0,
        session_spend_used_usd=90000.0,
        calls_in_window=0,
    )
    assert over_session.decision == "DENY"
    assert "SPEND_CAP" in over_session.failed_gates


def test_rate_limit_budget_enforced_deterministic_and_stateful():
    eng = ZeroTrustPolicyEngine()
    # untrusted_guest cap = 5 calls/min
    over = eng.evaluate_tool_call(
        agent_id="guest-01",
        role="untrusted_guest",
        tool_name="fetch_kb_article",
        calls_in_window=5,
    )
    assert over.decision == "DENY"
    assert "RATE_LIMIT_BUDGET" in over.failed_gates
    assert over.remaining_rate_budget == 0

    # Stateful counter progression
    eng.reset_counters()
    for i in range(5):
        r = eng.evaluate_tool_call(agent_id="guest-stateful", role="untrusted_guest", tool_name="fetch_kb_article")
        assert r.decision == "ALLOW", f"call {i + 1} should pass"
    sixth = eng.evaluate_tool_call(agent_id="guest-stateful", role="untrusted_guest", tool_name="fetch_kb_article")
    assert sixth.decision == "DENY"
    assert "RATE_LIMIT_BUDGET" in sixth.failed_gates


def test_egress_allowlist_exact_and_wildcard_matching():
    ok1, host1, _ = validate_egress_url("https://api.stripe.com/v1/charges", ["api.stripe.com", "*.erp.enterprise.io"])
    assert ok1 is True and host1 == "api.stripe.com"

    ok2, host2, _ = validate_egress_url("https://ledger.erp.enterprise.io/sync", ["api.stripe.com", "*.erp.enterprise.io"])
    assert ok2 is True and host2 == "ledger.erp.enterprise.io"


def test_egress_blocks_ssrf_metadata_loopback_private_ip():
    allowed = ["api.stripe.com", "*.erp.enterprise.io"]
    for url in (
        "https://169.254.169.254/latest/meta-data/iam/security-credentials/",
        "https://127.0.0.1:8080/admin",
        "https://localhost/internal",
        "https://10.0.0.15/secrets",
        "https://192.168.1.10/db",
        "https://metadata.google.internal/computeMetadata/v1/",
    ):
        ok, _, reason = validate_egress_url(url, allowed)
        assert ok is False, f"SSRF URL must be blocked: {url}"
        assert "BLOCKED" in reason


def test_egress_blocks_scheme_downgrade_userinfo_and_domain_spoofing():
    allowed = ["api.stripe.com", "*.erp.enterprise.io"]
    for url in (
        "http://api.stripe.com/v1/charges",
        "file:///etc/passwd",
        "https://api.stripe.com@attacker.evil.io/steal",
        "https://api.stripe.com.evil.io/steal",
        "https://evil-erp.enterprise.io/steal",
        "https://erp.enterprise.io/bare-apex",
    ):
        ok, _, _ = validate_egress_url(url, allowed)
        assert ok is False, f"Spoofed/insecure URL must be blocked: {url}"


def test_multi_gate_deny_trace_captures_all_violations():
    eng = ZeroTrustPolicyEngine()
    res = eng.evaluate_tool_call(
        agent_id="agent-compromised",
        role="support_readonly",
        tool_name="wire_transfer",
        sql_query="SELECT 1; DROP TABLE ledger",
        spend_usd=5000.0,
        calls_in_window=40,
        egress_url="https://169.254.169.254/latest/meta-data/",
    )
    assert res.decision == "DENY"
    assert set(res.failed_gates) == {
        "ROLE_ALLOWLIST",
        "SQL_AST_READONLY",
        "SPEND_CAP",
        "RATE_LIMIT_BUDGET",
        "EGRESS_DOMAIN_ALLOWLIST",
    }
    assert len(res.traces) == 5
    assert all(not t.passed for t in res.traces)


def test_role_override_custom_policy_evaluated():
    eng = ZeroTrustPolicyEngine()
    custom = RolePolicy(
        role="custom_auditor",
        allowed_tools=["query_analytics_sql"],
        denied_tools=[],
        read_only_sql_only=True,
        max_spend_usd=0.0,
        max_session_spend_usd=0.0,
        hitl_threshold_usd=0.0,
        max_calls_per_minute=10,
        allowed_egress_domains=["siem.enterprise.io"],
    )
    res = eng.evaluate_tool_call(
        agent_id="auditor-01",
        role="custom_auditor",
        tool_name="query_analytics_sql",
        sql_query="SELECT count(*) FROM invoices",
        egress_url="https://siem.enterprise.io/ingest",
        calls_in_window=0,
        role_override=custom,
    )
    assert res.decision == "ALLOW"
    assert res.allowed is True


def test_export_policy_yaml_contains_digest_and_all_roles():
    bundle = build_default_policy_bundle()
    yaml_text = export_policy_yaml(bundle)
    assert 'apiVersion: "sentinel.zerotrust/v3.0"' in yaml_text
    assert "kind: AgentFirewallPolicy" in yaml_text
    assert compute_policy_digest(bundle) in yaml_text
    for role in ("support_readonly", "finance_analyst", "treasury_operator", "devops_deployer", "untrusted_guest"):
        assert f"    {role}:" in yaml_text


def test_fastapi_policy_eval_allow_deny_and_hitl():
    client = TestClient(app)
    r_allow = client.post(
        "/api/v1/sentinel/policy-eval",
        json={
            "agent_id": "fin-bot-1",
            "role": "finance_analyst",
            "tool_name": "query_analytics_sql",
            "sql_query": "SELECT store_id, revenue FROM daily_sales LIMIT 20",
            "egress_url": "https://api.stripe.com/v1/balance",
            "calls_in_window": 1,
        },
    )
    assert r_allow.status_code == 200
    assert r_allow.json()["decision"] == "ALLOW"
    assert r_allow.json()["allowed"] is True

    r_deny = client.post(
        "/api/v1/sentinel/policy-eval",
        json={
            "agent_id": "fin-bot-1",
            "role": "finance_analyst",
            "tool_name": "query_analytics_sql",
            "sql_query": "WITH x AS (DELETE FROM invoices RETURNING *) SELECT * FROM x",
            "egress_url": "https://169.254.169.254/latest/meta-data/",
            "spend_usd": 9999.0,
            "calls_in_window": 1,
        },
    )
    assert r_deny.status_code == 200
    body = r_deny.json()
    assert body["decision"] == "DENY"
    assert "SQL_AST_READONLY" in body["failed_gates"]
    assert "SPEND_CAP" in body["failed_gates"]
    assert "EGRESS_DOMAIN_ALLOWLIST" in body["failed_gates"]

    r_hitl = client.post(
        "/api/v1/sentinel/policy-eval",
        json={
            "agent_id": "tr-bot-1",
            "role": "treasury_operator",
            "tool_name": "wire_transfer",
            "spend_usd": 9500.0,
            "calls_in_window": 0,
        },
    )
    assert r_hitl.status_code == 200
    assert r_hitl.json()["decision"] == "REQUIRE_APPROVAL"


def test_fastapi_policy_yaml_and_health_v3():
    client = TestClient(app)
    r_yaml = client.get("/api/v1/sentinel/policy-yaml")
    assert r_yaml.status_code == 200
    assert "kind: AgentFirewallPolicy" in r_yaml.text

    r_health = client.get("/health")
    assert r_health.status_code == 200
    h = r_health.json()
    assert h["version"] == "3.0.0"
    assert h["audit_chain_intact"] is True
    assert len(h["policy_digest_sha256"]) == 64
