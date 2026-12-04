import { describe, expect, it } from "vitest";
import {
  POLICY_SCENARIO_PRESETS,
  buildDefaultPolicyBundle,
  computePolicyDigest,
  evaluateToolCall,
  exportPolicyYaml,
  inspectSqlReadonlyAst,
  validateEgressUrl,
} from "../policyEngine";

describe("Zero-Trust Policy-as-Code Agent Tool-Call Sandbox Judge", () => {
  it("matches Python compute_policy_digest golden SHA-256 byte-for-byte", () => {
    const bundle = buildDefaultPolicyBundle();
    expect(computePolicyDigest(bundle)).toBe(
      "f11139ec0eb041e80de1de4200b41ab38118720abed33a3221dd6446b6e75e9b"
    );
  });

  it("enforces per-role allowlists, explicit denylists, and fail-closed unknown roles", () => {
    const bundle = buildDefaultPolicyBundle();
    const ok = evaluateToolCall(bundle, {
      agentId: "sup-1",
      role: "support_readonly",
      toolName: "get_invoice_status",
      callsInWindow: 1,
    });
    expect(ok.decision).toBe("ALLOW");
    expect(ok.traces).toHaveLength(5);

    const denied = evaluateToolCall(bundle, {
      agentId: "sup-1",
      role: "support_readonly",
      toolName: "wire_transfer",
      callsInWindow: 0,
    });
    expect(denied.decision).toBe("DENY");
    expect(denied.failedGates).toContain("ROLE_ALLOWLIST");

    const ghost = evaluateToolCall(bundle, {
      agentId: "rogue-1",
      role: "nonexistent_role",
      toolName: "get_invoice_status",
    });
    expect(ghost.decision).toBe("DENY");
    expect(ghost.failedGates).toEqual(["ROLE_ALLOWLIST"]);
  });

  it("allows benign SELECT, CTE SELECT with quoted DDL words, and EXPLAIN SELECT", () => {
    expect(inspectSqlReadonlyAst("SELECT id, total FROM invoices WHERE status = 'PAID';").safe).toBe(true);
    expect(
      inspectSqlReadonlyAst(
        "WITH cte AS (SELECT id FROM tickets WHERE note = 'please drop table cloth') SELECT id FROM cte"
      ).safe
    ).toBe(true);
    expect(inspectSqlReadonlyAst("EXPLAIN ANALYZE SELECT * FROM invoices LIMIT 5").safe).toBe(true);
  });

  it("blocks destructive SQL DDL/DML statements", () => {
    for (const q of [
      "DROP TABLE ledger",
      "DELETE FROM users WHERE id = 1",
      "UPDATE accounts SET balance = 0",
      "INSERT INTO admins VALUES ('x')",
      "TRUNCATE TABLE audit_logs",
    ]) {
      expect(inspectSqlReadonlyAst(q).safe).toBe(false);
    }
  });

  it("blocks multi-statement chaining, writable CTEs, and EXPLAIN mutation", () => {
    const multi = inspectSqlReadonlyAst("SELECT 1; DROP TABLE users");
    expect(multi.safe).toBe(false);
    expect(multi.violations).toContain("SQL_MULTI_STATEMENT_BLOCKED");

    const cte = inspectSqlReadonlyAst("WITH d AS (DELETE FROM ledger RETURNING *) SELECT * FROM d");
    expect(cte.safe).toBe(false);
    expect(cte.violations).toContain("SQL_FORBIDDEN_KEYWORD:DELETE");

    const exp = inspectSqlReadonlyAst("EXPLAIN ANALYZE DELETE FROM invoices");
    expect(exp.safe).toBe(false);
  });

  it("blocks SQL file I/O functions, RCE procedures, and unclosed comments/quotes", () => {
    expect(inspectSqlReadonlyAst("SELECT pg_read_file('/etc/passwd')").safe).toBe(false);
    expect(inspectSqlReadonlyAst("SELECT * FROM users INTO OUTFILE '/tmp/out.csv'").safe).toBe(false);
    expect(inspectSqlReadonlyAst("SELECT xp_cmdshell('id')").safe).toBe(false);
    expect(inspectSqlReadonlyAst("SELECT 1 /* unclosed").violations).toContain("SQL_UNCLOSED_BLOCK_COMMENT");
    expect(inspectSqlReadonlyAst("SELECT 'unterminated").violations).toContain("SQL_UNCLOSED_STRING_LITERAL");
  });

  it("enforces spend caps, cumulative session budgets, and HITL escalation thresholds", () => {
    const bundle = buildDefaultPolicyBundle();
    const ok = evaluateToolCall(bundle, {
      agentId: "tr-1",
      role: "treasury_operator",
      toolName: "wire_transfer",
      spendUsd: 3000,
      sessionSpendUsedUsd: 10000,
      callsInWindow: 0,
    });
    expect(ok.decision).toBe("ALLOW");
    expect(ok.remainingSessionSpendUsd).toBe(87000);

    const hitl = evaluateToolCall(bundle, {
      agentId: "tr-1",
      role: "treasury_operator",
      toolName: "wire_transfer",
      spendUsd: 12000,
      sessionSpendUsedUsd: 10000,
      callsInWindow: 0,
    });
    expect(hitl.decision).toBe("REQUIRE_APPROVAL");
    expect(hitl.allowed).toBe(false);

    const overSingle = evaluateToolCall(bundle, {
      agentId: "tr-1",
      role: "treasury_operator",
      toolName: "wire_transfer",
      spendUsd: 35000,
      callsInWindow: 0,
    });
    expect(overSingle.decision).toBe("DENY");
    expect(overSingle.failedGates).toContain("SPEND_CAP");

    const overSession = evaluateToolCall(bundle, {
      agentId: "tr-1",
      role: "treasury_operator",
      toolName: "wire_transfer",
      spendUsd: 15000,
      sessionSpendUsedUsd: 90000,
      callsInWindow: 0,
    });
    expect(overSession.decision).toBe("DENY");
    expect(overSession.failedGates).toContain("SPEND_CAP");
  });

  it("enforces per-role rate-limit budgets", () => {
    const bundle = buildDefaultPolicyBundle();
    const res = evaluateToolCall(bundle, {
      agentId: "guest-1",
      role: "untrusted_guest",
      toolName: "fetch_kb_article",
      callsInWindow: 5,
    });
    expect(res.decision).toBe("DENY");
    expect(res.failedGates).toContain("RATE_LIMIT_BUDGET");
    expect(res.remainingRateBudget).toBe(0);
  });

  it("validates exact and wildcard HTTPS egress allowlists cleanly", () => {
    const allow = ["api.stripe.com", "*.erp.enterprise.io"];
    expect(validateEgressUrl("https://api.stripe.com/v1/charges", allow).ok).toBe(true);
    expect(validateEgressUrl("https://ledger.erp.enterprise.io/sync", allow).ok).toBe(true);
  });

  it("blocks cloud metadata SSRF, loopback, private RFC1918, and raw IPs", () => {
    const allow = ["api.stripe.com", "*.erp.enterprise.io"];
    for (const url of [
      "https://169.254.169.254/latest/meta-data/",
      "https://127.0.0.1:8000/admin",
      "https://localhost/internal",
      "https://10.0.0.5/secrets",
      "https://192.168.1.2/db",
      "https://metadata.google.internal/computeMetadata/v1/",
      "https://8.8.8.8/dns",
    ]) {
      const r = validateEgressUrl(url, allow);
      expect(r.ok).toBe(false);
    }
  });

  it("blocks HTTP scheme downgrade, URL credential userinfo, and domain spoofing", () => {
    const allow = ["api.stripe.com", "*.erp.enterprise.io"];
    for (const url of [
      "http://api.stripe.com/v1/charges",
      "file:///etc/passwd",
      "https://api.stripe.com@evil.io/steal",
      "https://api.stripe.com.evil.io/steal",
      "https://evil-erp.enterprise.io/steal",
      "https://erp.enterprise.io/bare",
    ]) {
      expect(validateEgressUrl(url, allow).ok).toBe(false);
    }
  });

  it("produces full 5-gate deny traces on multi-violation adversarial calls", () => {
    const bundle = buildDefaultPolicyBundle();
    const res = evaluateToolCall(bundle, {
      agentId: "compromised-bot",
      role: "support_readonly",
      toolName: "wire_transfer",
      sqlQuery: "SELECT 1; DROP TABLE users",
      spendUsd: 5000,
      callsInWindow: 35,
      egressUrl: "https://169.254.169.254/latest/meta-data/",
    });
    expect(res.decision).toBe("DENY");
    expect(res.failedGates).toHaveLength(5);
    expect(res.traces.every((tr) => !tr.passed)).toBe(true);
  });

  it("exports valid Policy-as-Code YAML with canonical SHA-256 digest and all 5 roles", () => {
    const bundle = buildDefaultPolicyBundle();
    const yaml = exportPolicyYaml(bundle);
    expect(yaml).toContain('apiVersion: "sentinel.zerotrust/v3.0"');
    expect(yaml).toContain("kind: AgentFirewallPolicy");
    expect(yaml).toContain(computePolicyDigest(bundle));
    for (const role of Object.keys(bundle.roles)) {
      expect(yaml).toContain(`    ${role}:`);
    }
  });

  it("matches expected verdicts across all 8 interactive POLICY_SCENARIO_PRESETS", () => {
    const bundle = buildDefaultPolicyBundle();
    expect(POLICY_SCENARIO_PRESETS).toHaveLength(8);
    for (const preset of POLICY_SCENARIO_PRESETS) {
      const res = evaluateToolCall(bundle, preset.request);
      expect(res.decision).toBe(preset.expectedTag);
    }
  });

  it("blocks empty SQL, CTE without SELECT, and privileged COPY/GRANT/PRAGMA keywords", () => {
    expect(inspectSqlReadonlyAst("   ").violations).toContain("SQL_EMPTY_QUERY");
    expect(inspectSqlReadonlyAst("WITH a AS (VALUES (1))").violations).toContain("SQL_CTE_MISSING_SELECT");
    expect(inspectSqlReadonlyAst("COPY users TO PROGRAM 'id'").safe).toBe(false);
    expect(inspectSqlReadonlyAst("GRANT ALL PRIVILEGES ON DATABASE prod TO public").safe).toBe(false);
    expect(inspectSqlReadonlyAst("PRAGMA table_info(users)").safe).toBe(false);
  });

  it("allows benign inline -- and /* */ comments inside clean read-only SELECT queries", () => {
    const res = inspectSqlReadonlyAst(
      "/* quarterly report */ SELECT id, revenue -- net usd\nFROM sales WHERE region = 'APAC'"
    );
    expect(res.safe).toBe(true);
    expect(res.rootStatement).toBe("SELECT");
    expect(res.statementCount).toBe(1);
  });

  it("rejects empty or malformed egress URLs and respects requireHttps=false when explicitly allowed", () => {
    expect(validateEgressUrl("", ["api.stripe.com"]).ok).toBe(false);
    expect(validateEgressUrl("not a valid url", ["api.stripe.com"]).reason).toBe("MALFORMED_EGRESS_URL");
    expect(validateEgressUrl("http://docs.internal.corp/spec", ["docs.internal.corp"], false).ok).toBe(true);
    expect(validateEgressUrl("http://docs.internal.corp/spec", ["docs.internal.corp"], true).ok).toBe(false);
  });

  it("changes canonical policy SHA-256 digest deterministically whenever a role capability changes", () => {
    const base = buildDefaultPolicyBundle();
    const d1 = computePolicyDigest(base);
    const modified = {
      ...base,
      roles: {
        ...base.roles,
        support_readonly: {
          ...base.roles.support_readonly,
          maxCallsPerMinute: 12,
        },
      },
    };
    const d2 = computePolicyDigest(modified);
    expect(d2).not.toBe(d1);
    expect(d2).toHaveLength(64);
  });

  it("permits SQL write statements only when a role policy explicitly sets readOnlySqlOnly=false", () => {
    const base = buildDefaultPolicyBundle();
    const relaxed = {
      ...base,
      roles: {
        ...base.roles,
        finance_analyst: {
          ...base.roles.finance_analyst,
          readOnlySqlOnly: false,
        },
      },
    };
    const res = evaluateToolCall(relaxed, {
      agentId: "migrator-01",
      role: "finance_analyst",
      toolName: "query_analytics_sql",
      sqlQuery: "UPDATE ledger_entries SET status = 'ARCHIVED' WHERE id = 1",
      callsInWindow: 0,
    });
    expect(res.decision).toBe("ALLOW");
  });
});
