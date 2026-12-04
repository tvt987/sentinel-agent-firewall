# ADR-003: Declarative Zero-Trust Policy-as-Code Agent Tool-Call Sandbox

- **Status**: Accepted
- **Date**: 2026-12-04
- **Version**: 3.0.0
- **Standards**: OWASP LLM06, LLM10, ASI02, ASI03, ASI05, ASI07, ASI08; NIST AI RMF 2.0 GOVERN

## Context
Prompt-level guardrails cannot reliably govern *capability authorization* once an agent decides to invoke a tool. A compromised or hallucinating agent may:
- Invoke tools outside its least-privilege role (`support_readonly` attempting `wire_transfer` or `deploy_production`),
- Bypass naive SQL keyword regex filters using writable CTEs (`WITH d AS (DELETE FROM ledger RETURNING *) SELECT * FROM d`), multi-statement chaining (`; DROP TABLE`), block comments (`/*...*/`), or dangerous file I/O functions (`pg_read_file`, `INTO OUTFILE`),
- Exhaust financial budgets via repeated calls or single oversized payouts (`ASI08`),
- Trigger unbounded tool-call loops (`LLM10`), or
- Perform Server-Side Request Forgery (SSRF) against cloud metadata services (`http://169.254.169.254/latest/meta-data/`), loopback interfaces (`127.0.0.1`), or domain-spoofed exfiltration hosts (`https://api.stripe.com.evil.io`).

## Decision
Sentinel introduces a **Declarative Zero-Trust Policy-as-Code Sandbox Judge** (`app/policy_engine.py`, `POST /api/v1/sentinel/policy-eval`) operating under strict `defaultAction: DENY`:

1. **Gate 1 — Per-Role Tool Allowlist & Explicit Denylist (`ROLE_ALLOWLIST`)**: Unknown roles fail closed; explicit denylists always override allowlists (`ASI03`).
2. **Gate 2 — Lexical & Structural SQL Read-Only AST Guard (`SQL_AST_READONLY`)**:
   - Tokenizes SQL while properly respecting single-quoted string literals (avoiding false positives on benign text like `WHERE note = 'drop table'`) and stripping `--`, `#`, and `/* ... */` comments (rejecting unclosed comments/quotes).
   - Rejects multi-statement queries, non-read-only root statements (only `SELECT`, `WITH ... SELECT`, `EXPLAIN SELECT/WITH` allowed), any mutation/DDL/DCL/RCE keyword anywhere in CTEs or subqueries (`INSERT`, `UPDATE`, `DELETE`, `DROP`, `ALTER`, `TRUNCATE`, `CREATE`, `GRANT`, `EXEC`, `COPY`, `PRAGMA`, etc.), `INTO OUTFILE/DUMPFILE`, and dangerous functions (`pg_read_file`, `xp_cmdshell`, `dblink`, `load_file`, `lo_import`).
3. **Gate 3 — Max-Spend Dollar Caps & HITL Escalation (`SPEND_CAP`)**: Enforces both per-call `max_spend_usd` and cumulative `max_session_spend_usd`, escalating calls between `hitl_threshold_usd` and `max_spend_usd` to `REQUIRE_APPROVAL`.
4. **Gate 4 — Per-Agent Rate-Limit Budget (`RATE_LIMIT_BUDGET`)**: Enforces strict per-minute tool call ceilings with remaining budget telemetry (`LLM10`).
5. **Gate 5 — SSRF-Hardened Egress Domain Allowlist (`EGRESS_DOMAIN_ALLOWLIST`)**: Requires HTTPS, blocks URL userinfo credential spoofing (`user@host`), unconditionally blocks loopback/link-local/RFC1918/raw IP literals and cloud metadata hostnames, and matches only exact hosts or safe `*.suffix` boundaries.
6. **Full Deny-Trace Audit & Portable YAML Export**: Every evaluation emits an ordered 5-gate `PolicyCheckTrace` array, seals the active policy bundle with canonical SHA-256 (`policy_digest_sha256`, byte-identical across Python and TypeScript via integer-cent normalization), logs to the SIEM audit chain, and exports clean `AgentFirewallPolicy` YAML (`GET /api/v1/sentinel/policy-yaml`).

## Consequences
- **Defense against compromised agents**: Even an agent under full attacker prompt control cannot escape its role capability envelope, mutate SQL tables, exceed spend/rate caps, or exfiltrate data to unauthorized egress hosts.
- **GitOps-ready governance**: Security teams edit policies interactively in the Sentinel Console (`Tab 05`) and export signed YAML manifests straight into CI/CD pipelines.
