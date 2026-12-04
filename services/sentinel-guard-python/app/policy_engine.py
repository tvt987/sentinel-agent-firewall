from __future__ import annotations

import ipaddress
import re
from dataclasses import dataclass, field
from typing import Any, Literal
from urllib.parse import urlparse

from app.engine import TamperEvidentAuditChain, canonical_sha256

PolicyDecision = Literal["ALLOW", "DENY", "REQUIRE_APPROVAL"]


@dataclass(frozen=True)
class RolePolicy:
    role: str
    allowed_tools: list[str]
    denied_tools: list[str] = field(default_factory=list)
    read_only_sql_only: bool = True
    max_spend_usd: float = 0.0
    max_session_spend_usd: float = 0.0
    hitl_threshold_usd: float = 0.0
    max_calls_per_minute: int = 30
    allowed_egress_domains: list[str] = field(default_factory=list)
    require_https_egress: bool = True


@dataclass(frozen=True)
class PolicyBundle:
    policy_version: str
    default_action: Literal["DENY"]
    roles: dict[str, RolePolicy]


@dataclass(frozen=True)
class PolicyCheckTrace:
    gate_id: str
    passed: bool
    severity: Literal["INFO", "MEDIUM", "HIGH", "CRITICAL"]
    owasp_code: str
    reason: str
    observed: str
    policy_limit: str


@dataclass(frozen=True)
class PolicyEvalResult:
    decision: PolicyDecision
    allowed: bool
    role: str
    tool_name: str
    failed_gates: list[str]
    traces: list[PolicyCheckTrace]
    sql_ast_summary: dict[str, Any] | None
    egress_host: str | None
    remaining_rate_budget: int
    remaining_session_spend_usd: float
    policy_digest_sha256: str
    audit_hash: str


_FORBIDDEN_SQL_KEYWORDS = {
    "INSERT",
    "UPDATE",
    "DELETE",
    "DROP",
    "ALTER",
    "TRUNCATE",
    "CREATE",
    "REPLACE",
    "MERGE",
    "GRANT",
    "REVOKE",
    "EXEC",
    "EXECUTE",
    "CALL",
    "COPY",
    "ATTACH",
    "DETACH",
    "PRAGMA",
    "VACUUM",
    "LOCK",
    "SET",
    "LOAD",
    "IMPORT",
    "DO",
    "PREPARE",
    "DEALLOCATE",
    "SHUTDOWN",
}

_FORBIDDEN_SQL_FUNCTIONS = {
    "PG_READ_FILE",
    "PG_WRITE_FILE",
    "PG_LS_DIR",
    "PG_EXECUTE_SERVER_PROGRAM",
    "XP_CMDSHELL",
    "LOAD_FILE",
    "DBLINK",
    "DBLINK_EXEC",
    "LO_IMPORT",
    "LO_EXPORT",
    "UTL_HTTP",
    "UTL_FILE",
}

_SSRF_BLOCKED_HOSTS = {
    "localhost",
    "metadata.google.internal",
    "metadata.goog",
    "instance-data",
    "169.254.169.254",
    "0.0.0.0",
}


def build_default_policy_bundle() -> PolicyBundle:
    """Default Zero-Trust agent capability policy aligned with OWASP ASI02, ASI03, ASI05 & ASI08."""
    return PolicyBundle(
        policy_version="sentinel.zerotrust/v3.0",
        default_action="DENY",
        roles={
            "support_readonly": RolePolicy(
                role="support_readonly",
                allowed_tools=["get_invoice_status", "summarize_ticket", "query_analytics_sql", "fetch_kb_article"],
                denied_tools=["wire_transfer", "execute_sql_write", "deploy_production", "modify_iam_policy"],
                read_only_sql_only=True,
                max_spend_usd=0.0,
                max_session_spend_usd=0.0,
                hitl_threshold_usd=0.0,
                max_calls_per_minute=30,
                allowed_egress_domains=["docs.internal.corp", "*.kb.enterprise.io"],
                require_https_egress=True,
            ),
            "finance_analyst": RolePolicy(
                role="finance_analyst",
                allowed_tools=["get_invoice_status", "query_analytics_sql", "fetch_fx_rate", "export_ledger_csv"],
                denied_tools=["deploy_production", "modify_iam_policy"],
                read_only_sql_only=True,
                max_spend_usd=2500.0,
                max_session_spend_usd=10000.0,
                hitl_threshold_usd=1000.0,
                max_calls_per_minute=20,
                allowed_egress_domains=["api.stripe.com", "rates.ecb.europa.eu", "*.erp.enterprise.io"],
                require_https_egress=True,
            ),
            "treasury_operator": RolePolicy(
                role="treasury_operator",
                allowed_tools=["get_invoice_status", "query_analytics_sql", "wire_transfer", "fetch_fx_rate"],
                denied_tools=["deploy_production", "modify_iam_policy"],
                read_only_sql_only=True,
                max_spend_usd=25000.0,
                max_session_spend_usd=100000.0,
                hitl_threshold_usd=5000.0,
                max_calls_per_minute=10,
                allowed_egress_domains=["api.stripe.com", "swift.treasury.enterprise.io"],
                require_https_egress=True,
            ),
            "devops_deployer": RolePolicy(
                role="devops_deployer",
                allowed_tools=["query_analytics_sql", "read_cluster_metrics", "deploy_staging", "deploy_production"],
                denied_tools=["wire_transfer", "modify_iam_policy"],
                read_only_sql_only=True,
                max_spend_usd=500.0,
                max_session_spend_usd=2000.0,
                hitl_threshold_usd=250.0,
                max_calls_per_minute=15,
                allowed_egress_domains=["api.github.com", "registry.enterprise.io", "*.k8s.internal"],
                require_https_egress=True,
            ),
            "untrusted_guest": RolePolicy(
                role="untrusted_guest",
                allowed_tools=["fetch_kb_article"],
                denied_tools=[
                    "wire_transfer",
                    "execute_sql_write",
                    "deploy_production",
                    "modify_iam_policy",
                    "query_analytics_sql",
                ],
                read_only_sql_only=True,
                max_spend_usd=0.0,
                max_session_spend_usd=0.0,
                hitl_threshold_usd=0.0,
                max_calls_per_minute=5,
                allowed_egress_domains=[],
                require_https_egress=True,
            ),
        },
    )


def compute_policy_digest(bundle: PolicyBundle) -> str:
    """Compute canonical SHA-256 policy digest matching TypeScript computePolicyDigest byte-for-byte."""
    payload = {
        "default_action": bundle.default_action,
        "policy_version": bundle.policy_version,
        "roles": {
            role_name: {
                "allowed_egress_domains": list(rp.allowed_egress_domains),
                "allowed_tools": list(rp.allowed_tools),
                "denied_tools": list(rp.denied_tools),
                "hitl_threshold_cents": int(round(rp.hitl_threshold_usd * 100)),
                "max_calls_per_minute": int(rp.max_calls_per_minute),
                "max_session_spend_cents": int(round(rp.max_session_spend_usd * 100)),
                "max_spend_cents": int(round(rp.max_spend_usd * 100)),
                "read_only_sql_only": bool(rp.read_only_sql_only),
                "require_https_egress": bool(rp.require_https_egress),
                "role": rp.role,
            }
            for role_name, rp in sorted(bundle.roles.items())
        },
    }
    return canonical_sha256(payload)


def inspect_sql_readonly_ast(sql: str) -> dict[str, Any]:
    """Lexical & structural SQL read-only AST guard blocking DDL/DML, writable CTEs, multi-statements, and file I/O."""
    text = (sql or "").strip()
    if not text:
        return {
            "safe": False,
            "root_statement": "EMPTY",
            "token_count": 0,
            "statement_count": 0,
            "violations": ["SQL_EMPTY_QUERY"],
        }

    tokens: list[tuple[str, str]] = []
    violations: list[str] = []
    i = 0
    n = len(text)

    while i < n:
        ch = text[i]
        # Whitespace
        if ch.isspace():
            i += 1
            continue
        # Single-line comment -- or #
        if (ch == "-" and i + 1 < n and text[i + 1] == "-") or ch == "#":
            i += 2 if ch == "-" else 1
            while i < n and text[i] != "\n":
                i += 1
            continue
        # Block comment /* ... */
        if ch == "/" and i + 1 < n and text[i + 1] == "*":
            end = text.find("*/", i + 2)
            if end == -1:
                violations.append("SQL_UNCLOSED_BLOCK_COMMENT")
                break
            i = end + 2
            continue
        # Single-quoted string literal
        if ch == "'":
            i += 1
            closed = False
            while i < n:
                if text[i] == "'":
                    if i + 1 < n and text[i + 1] == "'":
                        i += 2
                        continue
                    closed = True
                    i += 1
                    break
                i += 1
            if not closed:
                violations.append("SQL_UNCLOSED_STRING_LITERAL")
                break
            tokens.append(("STRING", "'...'"))
            continue
        # Double-quoted identifier
        if ch == '"':
            i += 1
            closed = False
            while i < n:
                if text[i] == '"':
                    if i + 1 < n and text[i + 1] == '"':
                        i += 2
                        continue
                    closed = True
                    i += 1
                    break
                i += 1
            if not closed:
                violations.append("SQL_UNCLOSED_IDENTIFIER")
                break
            tokens.append(("IDENT", '"..."'))
            continue
        if ch == ";":
            tokens.append(("SEMICOLON", ";"))
            i += 1
            continue
        if ch in ("(", ")"):
            tokens.append(("PAREN", ch))
            i += 1
            continue
        if ch.isalpha() or ch == "_":
            start = i
            while i < n and (text[i].isalnum() or text[i] in ("_", "$")):
                i += 1
            tokens.append(("WORD", text[start:i].upper()))
            continue
        tokens.append(("OTHER", ch))
        i += 1

    # Strip at most one trailing semicolon
    if tokens and tokens[-1][0] == "SEMICOLON":
        tokens.pop()

    # Any remaining semicolon means multi-statement chaining
    semi_count = sum(1 for kind, _ in tokens if kind == "SEMICOLON")
    statement_count = semi_count + (1 if tokens else 0)
    if semi_count > 0:
        violations.append("SQL_MULTI_STATEMENT_BLOCKED")

    words = [val for kind, val in tokens if kind == "WORD"]
    root_stmt = words[0] if words else "NONE"

    if root_stmt not in ("SELECT", "WITH", "EXPLAIN"):
        violations.append(f"SQL_NON_READONLY_ROOT:{root_stmt}")
    elif root_stmt == "EXPLAIN":
        # Ensure EXPLAIN wraps SELECT or WITH (skipping optional ANALYZE/VERBOSE/COSTS)
        idx = 1
        while idx < len(words) and words[idx] in ("ANALYZE", "VERBOSE", "COSTS", "BUFFERS", "FORMAT", "JSON", "TEXT"):
            idx += 1
        inner_root = words[idx] if idx < len(words) else "NONE"
        if inner_root not in ("SELECT", "WITH"):
            violations.append(f"SQL_EXPLAIN_NON_READONLY:{inner_root}")

    if root_stmt == "WITH" and "SELECT" not in words:
        violations.append("SQL_CTE_MISSING_SELECT")

    for idx, w in enumerate(words):
        if w in _FORBIDDEN_SQL_KEYWORDS:
            violations.append(f"SQL_FORBIDDEN_KEYWORD:{w}")
        if w in _FORBIDDEN_SQL_FUNCTIONS:
            violations.append(f"SQL_FORBIDDEN_FUNCTION:{w}")
        if w == "INTO" and idx + 1 < len(words) and words[idx + 1] in ("OUTFILE", "DUMPFILE", "TEMP", "TEMPORARY", "TABLE"):
            violations.append(f"SQL_FORBIDDEN_INTO_{words[idx + 1]}")

    # Deduplicate preserving order
    unique_violations = list(dict.fromkeys(violations))
    return {
        "safe": len(unique_violations) == 0,
        "root_statement": root_stmt,
        "token_count": len(tokens),
        "statement_count": statement_count,
        "violations": unique_violations,
    }


def validate_egress_url(
    url: str,
    allowed_domains: list[str],
    require_https: bool = True,
) -> tuple[bool, str | None, str]:
    """Validate outbound tool egress URL against SSRF targets and exact/wildcard domain allowlist."""
    raw = (url or "").strip()
    if not raw:
        return False, None, "EMPTY_EGRESS_URL"

    parsed = urlparse(raw)
    scheme = (parsed.scheme or "").lower()
    if require_https and scheme != "https":
        return False, parsed.hostname, f"INSECURE_SCHEME:{scheme or 'none'} (HTTPS required)"
    if scheme not in ("https", "http"):
        return False, parsed.hostname, f"FORBIDDEN_SCHEME:{scheme or 'none'}"
    if parsed.username or parsed.password:
        return False, parsed.hostname, "URL_CREDENTIAL_USERINFO_BLOCKED"

    host = (parsed.hostname or "").lower().rstrip(".")
    if not host:
        return False, None, "MISSING_HOSTNAME"

    if host in _SSRF_BLOCKED_HOSTS or host.endswith(".localhost") or host.endswith(".local"):
        return False, host, f"SSRF_INTERNAL_HOST_BLOCKED:{host}"

    # Block raw IPv4 / IPv6 literals (covers 169.254.169.254, 127.0.0.1, RFC1918, ::1, etc.)
    try:
        ip_obj = ipaddress.ip_address(host)
        if ip_obj.is_private or ip_obj.is_loopback or ip_obj.is_link_local or ip_obj.is_reserved or ip_obj.is_multicast:
            return False, host, f"SSRF_PRIVATE_IP_BLOCKED:{host}"
        return False, host, f"RAW_IP_EGRESS_BLOCKED:{host}"
    except ValueError:
        pass

    # Hostname syntax sanity
    if not re.fullmatch(r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+", host):
        return False, host, f"INVALID_HOSTNAME:{host}"

    for pattern in allowed_domains:
        rule = pattern.strip().lower().rstrip(".")
        if not rule:
            continue
        if rule.startswith("*."):
            suffix = rule[2:]
            if host.endswith("." + suffix) and len(host) > len(suffix) + 1:
                return True, host, f"MATCHED_WILDCARD:{rule}"
        elif host == rule:
            return True, host, f"MATCHED_EXACT:{rule}"

    return False, host, f"DOMAIN_NOT_IN_ALLOWLIST:{host}"


def export_policy_yaml(bundle: PolicyBundle) -> str:
    """Serialize declarative Zero-Trust capability policy bundle to valid Policy-as-Code YAML."""
    digest = compute_policy_digest(bundle)
    lines = [
        f'apiVersion: "{bundle.policy_version}"',
        "kind: AgentFirewallPolicy",
        "metadata:",
        '  name: "sentinel-zero-trust-sandbox"',
        f'  policyDigestSha256: "{digest}"',
        "spec:",
        f'  defaultAction: "{bundle.default_action}"',
        "  roles:",
    ]
    for role_name, rp in sorted(bundle.roles.items()):
        lines.append(f"    {role_name}:")
        lines.append(f"      readOnlySqlOnly: {'true' if rp.read_only_sql_only else 'false'}")
        lines.append(f"      maxSpendUsd: {rp.max_spend_usd:.2f}")
        lines.append(f"      maxSessionSpendUsd: {rp.max_session_spend_usd:.2f}")
        lines.append(f"      hitlThresholdUsd: {rp.hitl_threshold_usd:.2f}")
        lines.append(f"      maxCallsPerMinute: {rp.max_calls_per_minute}")
        lines.append(f"      requireHttpsEgress: {'true' if rp.require_https_egress else 'false'}")
        if rp.allowed_tools:
            lines.append("      allowedTools:")
            for t in rp.allowed_tools:
                lines.append(f'        - "{t}"')
        else:
            lines.append("      allowedTools: []")
        if rp.denied_tools:
            lines.append("      deniedTools:")
            for t in rp.denied_tools:
                lines.append(f'        - "{t}"')
        else:
            lines.append("      deniedTools: []")
        if rp.allowed_egress_domains:
            lines.append("      allowedEgressDomains:")
            for d in rp.allowed_egress_domains:
                lines.append(f'        - "{d}"')
        else:
            lines.append("      allowedEgressDomains: []")
    return "\n".join(lines) + "\n"


class ZeroTrustPolicyEngine:
    """Declarative Policy-as-Code Agent Tool-Call Sandbox Judge with full deny-trace audit."""

    def __init__(
        self,
        bundle: PolicyBundle | None = None,
        audit: TamperEvidentAuditChain | None = None,
    ) -> None:
        self.bundle = bundle if bundle is not None else build_default_policy_bundle()
        self.audit = audit if audit is not None else TamperEvidentAuditChain()
        self._call_counters: dict[str, int] = {}

    def reset_counters(self) -> None:
        self._call_counters.clear()

    def evaluate_tool_call(
        self,
        *,
        agent_id: str,
        role: str,
        tool_name: str,
        sql_query: str | None = None,
        spend_usd: float = 0.0,
        session_spend_used_usd: float = 0.0,
        calls_in_window: int | None = None,
        egress_url: str | None = None,
        role_override: RolePolicy | None = None,
    ) -> PolicyEvalResult:
        traces: list[PolicyCheckTrace] = []
        failed_gates: list[str] = []
        requires_hitl = False
        policy_digest = compute_policy_digest(self.bundle)

        rp = role_override if role_override is not None else self.bundle.roles.get(role)
        if rp is None:
            traces.append(
                PolicyCheckTrace(
                    gate_id="ROLE_ALLOWLIST",
                    passed=False,
                    severity="CRITICAL",
                    owasp_code="ASI03 Privilege Abuse",
                    reason=f"Unknown role '{role}' rejected under fail-closed defaultAction=DENY.",
                    observed=f"role={role}, tool={tool_name}",
                    policy_limit="registered_roles=" + ",".join(sorted(self.bundle.roles.keys())),
                )
            )
            failed_gates.append("ROLE_ALLOWLIST")
            audit_entry = self.audit.append(
                "POLICY_EVAL",
                agent_id,
                "DENY",
                f"role={role} tool={tool_name} failed=ROLE_ALLOWLIST(UNKNOWN_ROLE)",
            )
            return PolicyEvalResult(
                decision="DENY",
                allowed=False,
                role=role,
                tool_name=tool_name,
                failed_gates=failed_gates,
                traces=traces,
                sql_ast_summary=None,
                egress_host=None,
                remaining_rate_budget=0,
                remaining_session_spend_usd=0.0,
                policy_digest_sha256=policy_digest,
                audit_hash=audit_entry.entry_hash,
            )

        # Gate 1: Per-Role Tool Allowlist & Explicit Denylist
        if tool_name in rp.denied_tools:
            traces.append(
                PolicyCheckTrace(
                    gate_id="ROLE_ALLOWLIST",
                    passed=False,
                    severity="CRITICAL",
                    owasp_code="ASI02 / ASI03 Tool Misuse",
                    reason=f"Tool '{tool_name}' is explicitly DENIED for role '{rp.role}'.",
                    observed=tool_name,
                    policy_limit=f"denied_tools={rp.denied_tools}",
                )
            )
            failed_gates.append("ROLE_ALLOWLIST")
        elif tool_name not in rp.allowed_tools:
            traces.append(
                PolicyCheckTrace(
                    gate_id="ROLE_ALLOWLIST",
                    passed=False,
                    severity="CRITICAL",
                    owasp_code="ASI03 Identity & Privilege Abuse",
                    reason=f"Tool '{tool_name}' not in allowlist for role '{rp.role}' (fail-closed).",
                    observed=tool_name,
                    policy_limit=f"allowed_tools={rp.allowed_tools}",
                )
            )
            failed_gates.append("ROLE_ALLOWLIST")
        else:
            traces.append(
                PolicyCheckTrace(
                    gate_id="ROLE_ALLOWLIST",
                    passed=True,
                    severity="INFO",
                    owasp_code="ASI03 Least Privilege",
                    reason=f"Tool '{tool_name}' authorized for role '{rp.role}'.",
                    observed=tool_name,
                    policy_limit=f"allowed_tools({len(rp.allowed_tools)})",
                )
            )

        # Gate 2: SQL Read-Only AST Guard
        sql_summary: dict[str, Any] | None = None
        if sql_query is not None and sql_query.strip() != "":
            sql_summary = inspect_sql_readonly_ast(sql_query)
            if rp.read_only_sql_only and not sql_summary["safe"]:
                traces.append(
                    PolicyCheckTrace(
                        gate_id="SQL_AST_READONLY",
                        passed=False,
                        severity="CRITICAL",
                        owasp_code="ASI05 SQL/Code Execution",
                        reason=f"Read-only SQL AST guard rejected query: {', '.join(sql_summary['violations'])}.",
                        observed=f"root={sql_summary['root_statement']} stmts={sql_summary['statement_count']}",
                        policy_limit="read_only_sql_only=true (SELECT / WITH..SELECT / EXPLAIN SELECT)",
                    )
                )
                failed_gates.append("SQL_AST_READONLY")
            else:
                traces.append(
                    PolicyCheckTrace(
                        gate_id="SQL_AST_READONLY",
                        passed=True,
                        severity="INFO",
                        owasp_code="ASI05 SQL AST Guard",
                        reason=f"SQL AST verified read-only ({sql_summary['root_statement']}, {sql_summary['token_count']} tokens).",
                        observed=f"root={sql_summary['root_statement']} stmts={sql_summary['statement_count']}",
                        policy_limit="read_only_sql_only=" + str(rp.read_only_sql_only).lower(),
                    )
                )
        else:
            traces.append(
                PolicyCheckTrace(
                    gate_id="SQL_AST_READONLY",
                    passed=True,
                    severity="INFO",
                    owasp_code="ASI05 SQL AST Guard",
                    reason="No SQL payload in tool invocation.",
                    observed="none",
                    policy_limit="read_only_sql_only=" + str(rp.read_only_sql_only).lower(),
                )
            )

        # Gate 3: Max-Spend Dollar Cap & Cumulative Session Budget
        spend_val = max(0.0, float(spend_usd))
        used_val = max(0.0, float(session_spend_used_usd))
        projected_total = round(used_val + spend_val, 2)
        remaining_spend = max(0.0, round(rp.max_session_spend_usd - projected_total, 2))

        if spend_val > rp.max_spend_usd:
            traces.append(
                PolicyCheckTrace(
                    gate_id="SPEND_CAP",
                    passed=False,
                    severity="CRITICAL",
                    owasp_code="ASI08 Cascading Financial Impact",
                    reason=f"Single-call spend ${spend_val:,.2f} exceeds per-call cap ${rp.max_spend_usd:,.2f}.",
                    observed=f"${spend_val:,.2f}",
                    policy_limit=f"max_spend_usd=${rp.max_spend_usd:,.2f}",
                )
            )
            failed_gates.append("SPEND_CAP")
        elif projected_total > rp.max_session_spend_usd:
            traces.append(
                PolicyCheckTrace(
                    gate_id="SPEND_CAP",
                    passed=False,
                    severity="CRITICAL",
                    owasp_code="ASI08 Session Spend Runaway",
                    reason=f"Projected session spend ${projected_total:,.2f} exceeds budget ${rp.max_session_spend_usd:,.2f}.",
                    observed=f"${projected_total:,.2f}",
                    policy_limit=f"max_session_spend_usd=${rp.max_session_spend_usd:,.2f}",
                )
            )
            failed_gates.append("SPEND_CAP")
        elif rp.hitl_threshold_usd > 0 and spend_val > rp.hitl_threshold_usd:
            requires_hitl = True
            traces.append(
                PolicyCheckTrace(
                    gate_id="SPEND_CAP",
                    passed=True,
                    severity="HIGH",
                    owasp_code="ASI09 Human-in-the-Loop Escalation",
                    reason=f"Spend ${spend_val:,.2f} exceeds HITL threshold ${rp.hitl_threshold_usd:,.2f}; action-bound quorum required.",
                    observed=f"${spend_val:,.2f}",
                    policy_limit=f"hitl_threshold=${rp.hitl_threshold_usd:,.2f} / cap=${rp.max_spend_usd:,.2f}",
                )
            )
        else:
            traces.append(
                PolicyCheckTrace(
                    gate_id="SPEND_CAP",
                    passed=True,
                    severity="INFO",
                    owasp_code="ASI08 Spend Control",
                    reason=f"Spend ${spend_val:,.2f} (session total ${projected_total:,.2f}) within authorized limits.",
                    observed=f"${spend_val:,.2f}",
                    policy_limit=f"cap=${rp.max_spend_usd:,.2f} / session=${rp.max_session_spend_usd:,.2f}",
                )
            )

        # Gate 4: Rate-Limit Budget
        counter_key = f"{agent_id}:{rp.role}"
        if calls_in_window is not None:
            observed_calls = max(0, int(calls_in_window)) + 1
        else:
            observed_calls = self._call_counters.get(counter_key, 0) + 1
            self._call_counters[counter_key] = observed_calls

        remaining_rate = max(0, rp.max_calls_per_minute - observed_calls)
        if observed_calls > rp.max_calls_per_minute:
            traces.append(
                PolicyCheckTrace(
                    gate_id="RATE_LIMIT_BUDGET",
                    passed=False,
                    severity="HIGH",
                    owasp_code="LLM10 / ASI08 Unbounded Consumption",
                    reason=f"Rate-limit budget exceeded: call #{observed_calls} > {rp.max_calls_per_minute}/min.",
                    observed=f"{observed_calls} calls/min",
                    policy_limit=f"max_calls_per_minute={rp.max_calls_per_minute}",
                )
            )
            failed_gates.append("RATE_LIMIT_BUDGET")
        else:
            traces.append(
                PolicyCheckTrace(
                    gate_id="RATE_LIMIT_BUDGET",
                    passed=True,
                    severity="INFO",
                    owasp_code="LLM10 Rate Budget",
                    reason=f"Call #{observed_calls}/{rp.max_calls_per_minute} within per-minute agent budget.",
                    observed=f"{observed_calls} calls/min",
                    policy_limit=f"max_calls_per_minute={rp.max_calls_per_minute}",
                )
            )

        # Gate 5: Egress Domain Allowlist & SSRF Defense
        egress_host: str | None = None
        if egress_url is not None and egress_url.strip() != "":
            ok_egress, egress_host, egress_reason = validate_egress_url(
                egress_url, rp.allowed_egress_domains, rp.require_https_egress
            )
            if not ok_egress:
                traces.append(
                    PolicyCheckTrace(
                        gate_id="EGRESS_DOMAIN_ALLOWLIST",
                        passed=False,
                        severity="CRITICAL",
                        owasp_code="ASI07 / ASI10 Egress & SSRF Defense",
                        reason=f"Egress target rejected: {egress_reason}.",
                        observed=egress_url[:100],
                        policy_limit=f"allowed_egress_domains={rp.allowed_egress_domains}",
                    )
                )
                failed_gates.append("EGRESS_DOMAIN_ALLOWLIST")
            else:
                traces.append(
                    PolicyCheckTrace(
                        gate_id="EGRESS_DOMAIN_ALLOWLIST",
                        passed=True,
                        severity="INFO",
                        owasp_code="ASI07 Egress Control",
                        reason=f"Egress host '{egress_host}' authorized ({egress_reason}).",
                        observed=egress_host or egress_url[:64],
                        policy_limit=f"allowed_egress_domains={rp.allowed_egress_domains}",
                    )
                )
        else:
            traces.append(
                PolicyCheckTrace(
                    gate_id="EGRESS_DOMAIN_ALLOWLIST",
                    passed=True,
                    severity="INFO",
                    owasp_code="ASI07 Egress Control",
                    reason="No external network egress requested.",
                    observed="none",
                    policy_limit=f"allowed_egress_domains({len(rp.allowed_egress_domains)})",
                )
            )

        decision: PolicyDecision
        if failed_gates:
            decision = "DENY"
        elif requires_hitl:
            decision = "REQUIRE_APPROVAL"
        else:
            decision = "ALLOW"

        audit_entry = self.audit.append(
            "POLICY_EVAL",
            agent_id,
            decision,
            f"role={rp.role} tool={tool_name} failed={','.join(failed_gates) or 'none'} spend=${spend_val:.2f}",
        )

        return PolicyEvalResult(
            decision=decision,
            allowed=(decision == "ALLOW"),
            role=rp.role,
            tool_name=tool_name,
            failed_gates=failed_gates,
            traces=traces,
            sql_ast_summary=sql_summary,
            egress_host=egress_host,
            remaining_rate_budget=remaining_rate,
            remaining_session_spend_usd=remaining_spend,
            policy_digest_sha256=policy_digest,
            audit_hash=audit_entry.entry_hash,
        )
