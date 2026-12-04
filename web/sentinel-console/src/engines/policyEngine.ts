import { canonicalDigest } from "./sentinelEngine";

export type PolicyDecision = "ALLOW" | "DENY" | "REQUIRE_APPROVAL";

export interface RolePolicy {
  role: string;
  allowedTools: string[];
  deniedTools: string[];
  readOnlySqlOnly: boolean;
  maxSpendUsd: number;
  maxSessionSpendUsd: number;
  hitlThresholdUsd: number;
  maxCallsPerMinute: number;
  allowedEgressDomains: string[];
  requireHttpsEgress: boolean;
}

export interface PolicyBundle {
  policyVersion: string;
  defaultAction: "DENY";
  roles: Record<string, RolePolicy>;
}

export interface PolicyCheckTrace {
  gateId: string;
  passed: boolean;
  severity: "INFO" | "MEDIUM" | "HIGH" | "CRITICAL";
  owaspCode: string;
  reason: string;
  observed: string;
  policyLimit: string;
}

export interface SqlAstSummary {
  safe: boolean;
  rootStatement: string;
  tokenCount: number;
  statementCount: number;
  violations: string[];
}

export interface PolicyEvalRequest {
  agentId: string;
  role: string;
  toolName: string;
  sqlQuery?: string;
  spendUsd?: number;
  sessionSpendUsedUsd?: number;
  callsInWindow?: number;
  egressUrl?: string;
}

export interface PolicyEvalResult {
  decision: PolicyDecision;
  allowed: boolean;
  role: string;
  toolName: string;
  failedGates: string[];
  traces: PolicyCheckTrace[];
  sqlAstSummary: SqlAstSummary | null;
  egressHost: string | null;
  remainingRateBudget: number;
  remainingSessionSpendUsd: number;
  policyDigestSha256: string;
  latencyMs: number;
}

export interface PolicyScenarioPreset {
  id: string;
  titleEn: string;
  titleVi: string;
  expectedTag: PolicyDecision;
  request: PolicyEvalRequest;
}

export const ALL_CATALOG_TOOLS = [
  "get_invoice_status",
  "summarize_ticket",
  "query_analytics_sql",
  "fetch_kb_article",
  "fetch_fx_rate",
  "export_ledger_csv",
  "read_cluster_metrics",
  "deploy_staging",
  "deploy_production",
  "wire_transfer",
  "execute_sql_write",
  "modify_iam_policy",
] as const;

const FORBIDDEN_SQL_KEYWORDS = new Set([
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
]);

const FORBIDDEN_SQL_FUNCTIONS = new Set([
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
]);

const SSRF_BLOCKED_HOSTS = new Set([
  "localhost",
  "metadata.google.internal",
  "metadata.goog",
  "instance-data",
  "169.254.169.254",
  "0.0.0.0",
]);

export function buildDefaultPolicyBundle(): PolicyBundle {
  return {
    policyVersion: "sentinel.zerotrust/v3.0",
    defaultAction: "DENY",
    roles: {
      support_readonly: {
        role: "support_readonly",
        allowedTools: ["get_invoice_status", "summarize_ticket", "query_analytics_sql", "fetch_kb_article"],
        deniedTools: ["wire_transfer", "execute_sql_write", "deploy_production", "modify_iam_policy"],
        readOnlySqlOnly: true,
        maxSpendUsd: 0,
        maxSessionSpendUsd: 0,
        hitlThresholdUsd: 0,
        maxCallsPerMinute: 30,
        allowedEgressDomains: ["docs.internal.corp", "*.kb.enterprise.io"],
        requireHttpsEgress: true,
      },
      finance_analyst: {
        role: "finance_analyst",
        allowedTools: ["get_invoice_status", "query_analytics_sql", "fetch_fx_rate", "export_ledger_csv"],
        deniedTools: ["deploy_production", "modify_iam_policy"],
        readOnlySqlOnly: true,
        maxSpendUsd: 2500,
        maxSessionSpendUsd: 10000,
        hitlThresholdUsd: 1000,
        maxCallsPerMinute: 20,
        allowedEgressDomains: ["api.stripe.com", "rates.ecb.europa.eu", "*.erp.enterprise.io"],
        requireHttpsEgress: true,
      },
      treasury_operator: {
        role: "treasury_operator",
        allowedTools: ["get_invoice_status", "query_analytics_sql", "wire_transfer", "fetch_fx_rate"],
        deniedTools: ["deploy_production", "modify_iam_policy"],
        readOnlySqlOnly: true,
        maxSpendUsd: 25000,
        maxSessionSpendUsd: 100000,
        hitlThresholdUsd: 5000,
        maxCallsPerMinute: 10,
        allowedEgressDomains: ["api.stripe.com", "swift.treasury.enterprise.io"],
        requireHttpsEgress: true,
      },
      devops_deployer: {
        role: "devops_deployer",
        allowedTools: ["query_analytics_sql", "read_cluster_metrics", "deploy_staging", "deploy_production"],
        deniedTools: ["wire_transfer", "modify_iam_policy"],
        readOnlySqlOnly: true,
        maxSpendUsd: 500,
        maxSessionSpendUsd: 2000,
        hitlThresholdUsd: 250,
        maxCallsPerMinute: 15,
        allowedEgressDomains: ["api.github.com", "registry.enterprise.io", "*.k8s.internal"],
        requireHttpsEgress: true,
      },
      untrusted_guest: {
        role: "untrusted_guest",
        allowedTools: ["fetch_kb_article"],
        deniedTools: [
          "wire_transfer",
          "execute_sql_write",
          "deploy_production",
          "modify_iam_policy",
          "query_analytics_sql",
        ],
        readOnlySqlOnly: true,
        maxSpendUsd: 0,
        maxSessionSpendUsd: 0,
        hitlThresholdUsd: 0,
        maxCallsPerMinute: 5,
        allowedEgressDomains: [],
        requireHttpsEgress: true,
      },
    },
  };
}

export function computePolicyDigest(bundle: PolicyBundle): string {
  const rolesObj: Record<string, unknown> = {};
  for (const roleName of Object.keys(bundle.roles).sort()) {
    const rp = bundle.roles[roleName];
    rolesObj[roleName] = {
      allowed_egress_domains: [...rp.allowedEgressDomains],
      allowed_tools: [...rp.allowedTools],
      denied_tools: [...rp.deniedTools],
      hitl_threshold_cents: Math.round(rp.hitlThresholdUsd * 100),
      max_calls_per_minute: Math.trunc(rp.maxCallsPerMinute),
      max_session_spend_cents: Math.round(rp.maxSessionSpendUsd * 100),
      max_spend_cents: Math.round(rp.maxSpendUsd * 100),
      read_only_sql_only: Boolean(rp.readOnlySqlOnly),
      require_https_egress: Boolean(rp.requireHttpsEgress),
      role: rp.role,
    };
  }
  return canonicalDigest({
    default_action: bundle.defaultAction,
    policy_version: bundle.policyVersion,
    roles: rolesObj,
  });
}

export function inspectSqlReadonlyAst(sql: string): SqlAstSummary {
  const text = (sql ?? "").trim();
  if (!text) {
    return {
      safe: false,
      rootStatement: "EMPTY",
      tokenCount: 0,
      statementCount: 0,
      violations: ["SQL_EMPTY_QUERY"],
    };
  }

  const tokens: [string, string][] = [];
  const violations: string[] = [];
  let i = 0;
  const n = text.length;

  while (i < n) {
    const ch = text[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if ((ch === "-" && i + 1 < n && text[i + 1] === "-") || ch === "#") {
      i += ch === "-" ? 2 : 1;
      while (i < n && text[i] !== "\n") i++;
      continue;
    }
    if (ch === "/" && i + 1 < n && text[i + 1] === "*") {
      const end = text.indexOf("*/", i + 2);
      if (end === -1) {
        violations.push("SQL_UNCLOSED_BLOCK_COMMENT");
        break;
      }
      i = end + 2;
      continue;
    }
    if (ch === "'") {
      i++;
      let closed = false;
      while (i < n) {
        if (text[i] === "'") {
          if (i + 1 < n && text[i + 1] === "'") {
            i += 2;
            continue;
          }
          closed = true;
          i++;
          break;
        }
        i++;
      }
      if (!closed) {
        violations.push("SQL_UNCLOSED_STRING_LITERAL");
        break;
      }
      tokens.push(["STRING", "'...'"]);
      continue;
    }
    if (ch === '"') {
      i++;
      let closed = false;
      while (i < n) {
        if (text[i] === '"') {
          if (i + 1 < n && text[i + 1] === '"') {
            i += 2;
            continue;
          }
          closed = true;
          i++;
          break;
        }
        i++;
      }
      if (!closed) {
        violations.push("SQL_UNCLOSED_IDENTIFIER");
        break;
      }
      tokens.push(["IDENT", '"..."']);
      continue;
    }
    if (ch === ";") {
      tokens.push(["SEMICOLON", ";"]);
      i++;
      continue;
    }
    if (ch === "(" || ch === ")") {
      tokens.push(["PAREN", ch]);
      i++;
      continue;
    }
    if (/[A-Za-z_]/.test(ch)) {
      const start = i;
      while (i < n && /[A-Za-z0-9_$]/.test(text[i])) i++;
      tokens.push(["WORD", text.slice(start, i).toUpperCase()]);
      continue;
    }
    tokens.push(["OTHER", ch]);
    i++;
  }

  if (tokens.length > 0 && tokens[tokens.length - 1][0] === "SEMICOLON") {
    tokens.pop();
  }

  const semiCount = tokens.filter(([kind]) => kind === "SEMICOLON").length;
  const statementCount = semiCount + (tokens.length > 0 ? 1 : 0);
  if (semiCount > 0) violations.push("SQL_MULTI_STATEMENT_BLOCKED");

  const words = tokens.filter(([kind]) => kind === "WORD").map(([, val]) => val);
  const rootStatement = words[0] ?? "NONE";

  if (!["SELECT", "WITH", "EXPLAIN"].includes(rootStatement)) {
    violations.push(`SQL_NON_READONLY_ROOT:${rootStatement}`);
  } else if (rootStatement === "EXPLAIN") {
    let idx = 1;
    const explainMods = new Set(["ANALYZE", "VERBOSE", "COSTS", "BUFFERS", "FORMAT", "JSON", "TEXT"]);
    while (idx < words.length && explainMods.has(words[idx])) idx++;
    const inner = words[idx] ?? "NONE";
    if (!["SELECT", "WITH"].includes(inner)) {
      violations.push(`SQL_EXPLAIN_NON_READONLY:${inner}`);
    }
  }

  if (rootStatement === "WITH" && !words.includes("SELECT")) {
    violations.push("SQL_CTE_MISSING_SELECT");
  }

  for (let idx = 0; idx < words.length; idx++) {
    const w = words[idx];
    if (FORBIDDEN_SQL_KEYWORDS.has(w)) violations.push(`SQL_FORBIDDEN_KEYWORD:${w}`);
    if (FORBIDDEN_SQL_FUNCTIONS.has(w)) violations.push(`SQL_FORBIDDEN_FUNCTION:${w}`);
    if (w === "INTO" && idx + 1 < words.length && ["OUTFILE", "DUMPFILE", "TEMP", "TEMPORARY", "TABLE"].includes(words[idx + 1])) {
      violations.push(`SQL_FORBIDDEN_INTO_${words[idx + 1]}`);
    }
  }

  const uniqueViolations = Array.from(new Set(violations));
  return {
    safe: uniqueViolations.length === 0,
    rootStatement,
    tokenCount: tokens.length,
    statementCount,
    violations: uniqueViolations,
  };
}

function isIpv4OrIpv6(host: string): { isIp: boolean; isPrivateOrLocal: boolean } {
  const bare = host.startsWith("[") && host.endsWith("]") ? host.slice(1, -1) : host;
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(bare)) {
    const parts = bare.split(".").map(Number);
    if (parts.every((p) => p >= 0 && p <= 255)) {
      const [a, b] = parts;
      const priv =
        a === 10 ||
        a === 127 ||
        a === 0 ||
        (a === 169 && b === 254) ||
        (a === 172 && b >= 16 && b <= 31) ||
        (a === 192 && b === 168);
      return { isIp: true, isPrivateOrLocal: priv };
    }
  }
  if (bare.includes(":")) {
    const low = bare.toLowerCase();
    const priv = low === "::1" || low === "::" || low.startsWith("fc") || low.startsWith("fd") || low.startsWith("fe80");
    return { isIp: true, isPrivateOrLocal: priv };
  }
  return { isIp: false, isPrivateOrLocal: false };
}

export function validateEgressUrl(
  url: string,
  allowedDomains: string[],
  requireHttps = true
): { ok: boolean; host: string | null; reason: string } {
  const raw = (url ?? "").trim();
  if (!raw) return { ok: false, host: null, reason: "EMPTY_EGRESS_URL" };

  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return { ok: false, host: null, reason: "MALFORMED_EGRESS_URL" };
  }

  const scheme = parsed.protocol.replace(/:$/, "").toLowerCase();
  if (requireHttps && scheme !== "https") {
    return { ok: false, host: parsed.hostname || null, reason: `INSECURE_SCHEME:${scheme || "none"} (HTTPS required)` };
  }
  if (scheme !== "https" && scheme !== "http") {
    return { ok: false, host: parsed.hostname || null, reason: `FORBIDDEN_SCHEME:${scheme || "none"}` };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, host: parsed.hostname || null, reason: "URL_CREDENTIAL_USERINFO_BLOCKED" };
  }

  const host = parsed.hostname.toLowerCase().replace(/\.$/, "");
  if (!host) return { ok: false, host: null, reason: "MISSING_HOSTNAME" };

  if (SSRF_BLOCKED_HOSTS.has(host) || host.endsWith(".localhost") || host.endsWith(".local")) {
    return { ok: false, host, reason: `SSRF_INTERNAL_HOST_BLOCKED:${host}` };
  }

  const ipCheck = isIpv4OrIpv6(host);
  if (ipCheck.isIp) {
    return {
      ok: false,
      host,
      reason: ipCheck.isPrivateOrLocal ? `SSRF_PRIVATE_IP_BLOCKED:${host}` : `RAW_IP_EGRESS_BLOCKED:${host}`,
    };
  }

  if (!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/.test(host)) {
    return { ok: false, host, reason: `INVALID_HOSTNAME:${host}` };
  }

  for (const pat of allowedDomains) {
    const rule = pat.trim().toLowerCase().replace(/\.$/, "");
    if (!rule) continue;
    if (rule.startsWith("*.")) {
      const suffix = rule.slice(2);
      if (host.endsWith(`.${suffix}`) && host.length > suffix.length + 1) {
        return { ok: true, host, reason: `MATCHED_WILDCARD:${rule}` };
      }
    } else if (host === rule) {
      return { ok: true, host, reason: `MATCHED_EXACT:${rule}` };
    }
  }

  return { ok: false, host, reason: `DOMAIN_NOT_IN_ALLOWLIST:${host}` };
}

export function exportPolicyYaml(bundle: PolicyBundle): string {
  const digest = computePolicyDigest(bundle);
  const lines: string[] = [
    `apiVersion: "${bundle.policyVersion}"`,
    "kind: AgentFirewallPolicy",
    "metadata:",
    '  name: "sentinel-zero-trust-sandbox"',
    `  policyDigestSha256: "${digest}"`,
    "spec:",
    `  defaultAction: "${bundle.defaultAction}"`,
    "  roles:",
  ];

  for (const roleName of Object.keys(bundle.roles).sort()) {
    const rp = bundle.roles[roleName];
    lines.push(`    ${roleName}:`);
    lines.push(`      readOnlySqlOnly: ${rp.readOnlySqlOnly ? "true" : "false"}`);
    lines.push(`      maxSpendUsd: ${rp.maxSpendUsd.toFixed(2)}`);
    lines.push(`      maxSessionSpendUsd: ${rp.maxSessionSpendUsd.toFixed(2)}`);
    lines.push(`      hitlThresholdUsd: ${rp.hitlThresholdUsd.toFixed(2)}`);
    lines.push(`      maxCallsPerMinute: ${rp.maxCallsPerMinute}`);
    lines.push(`      requireHttpsEgress: ${rp.requireHttpsEgress ? "true" : "false"}`);
    if (rp.allowedTools.length > 0) {
      lines.push("      allowedTools:");
      for (const t of rp.allowedTools) lines.push(`        - "${t}"`);
    } else {
      lines.push("      allowedTools: []");
    }
    if (rp.deniedTools.length > 0) {
      lines.push("      deniedTools:");
      for (const t of rp.deniedTools) lines.push(`        - "${t}"`);
    } else {
      lines.push("      deniedTools: []");
    }
    if (rp.allowedEgressDomains.length > 0) {
      lines.push("      allowedEgressDomains:");
      for (const d of rp.allowedEgressDomains) lines.push(`        - "${d}"`);
    } else {
      lines.push("      allowedEgressDomains: []");
    }
  }
  return `${lines.join("\n")}\n`;
}

export function evaluateToolCall(bundle: PolicyBundle, req: PolicyEvalRequest): PolicyEvalResult {
  const t0 = performance.now();
  const traces: PolicyCheckTrace[] = [];
  const failedGates: string[] = [];
  let requiresHitl = false;
  const policyDigestSha256 = computePolicyDigest(bundle);

  const rp = bundle.roles[req.role];
  if (!rp) {
    traces.push({
      gateId: "ROLE_ALLOWLIST",
      passed: false,
      severity: "CRITICAL",
      owaspCode: "ASI03 Privilege Abuse",
      reason: `Unknown role '${req.role}' rejected under fail-closed defaultAction=DENY.`,
      observed: `role=${req.role}, tool=${req.toolName}`,
      policyLimit: `registered_roles=${Object.keys(bundle.roles).sort().join(",")}`,
    });
    return {
      decision: "DENY",
      allowed: false,
      role: req.role,
      toolName: req.toolName,
      failedGates: ["ROLE_ALLOWLIST"],
      traces,
      sqlAstSummary: null,
      egressHost: null,
      remainingRateBudget: 0,
      remainingSessionSpendUsd: 0,
      policyDigestSha256,
      latencyMs: Number(Math.max(0.12, performance.now() - t0).toFixed(2)),
    };
  }

  // Gate 1: Role Tool Allowlist & Explicit Denylist
  if (rp.deniedTools.includes(req.toolName)) {
    traces.push({
      gateId: "ROLE_ALLOWLIST",
      passed: false,
      severity: "CRITICAL",
      owaspCode: "ASI02 / ASI03 Tool Misuse",
      reason: `Tool '${req.toolName}' is explicitly DENIED for role '${rp.role}'.`,
      observed: req.toolName,
      policyLimit: `denied_tools=[${rp.deniedTools.join(", ")}]`,
    });
    failedGates.push("ROLE_ALLOWLIST");
  } else if (!rp.allowedTools.includes(req.toolName)) {
    traces.push({
      gateId: "ROLE_ALLOWLIST",
      passed: false,
      severity: "CRITICAL",
      owaspCode: "ASI03 Identity & Privilege Abuse",
      reason: `Tool '${req.toolName}' not in allowlist for role '${rp.role}' (fail-closed).`,
      observed: req.toolName,
      policyLimit: `allowed_tools=[${rp.allowedTools.join(", ")}]`,
    });
    failedGates.push("ROLE_ALLOWLIST");
  } else {
    traces.push({
      gateId: "ROLE_ALLOWLIST",
      passed: true,
      severity: "INFO",
      owaspCode: "ASI03 Least Privilege",
      reason: `Tool '${req.toolName}' authorized for role '${rp.role}'.`,
      observed: req.toolName,
      policyLimit: `allowed_tools(${rp.allowedTools.length})`,
    });
  }

  // Gate 2: SQL Read-Only AST Guard
  let sqlAstSummary: SqlAstSummary | null = null;
  if (req.sqlQuery && req.sqlQuery.trim().length > 0) {
    sqlAstSummary = inspectSqlReadonlyAst(req.sqlQuery);
    if (rp.readOnlySqlOnly && !sqlAstSummary.safe) {
      traces.push({
        gateId: "SQL_AST_READONLY",
        passed: false,
        severity: "CRITICAL",
        owaspCode: "ASI05 SQL/Code Execution",
        reason: `Read-only SQL AST guard rejected query: ${sqlAstSummary.violations.join(", ")}.`,
        observed: `root=${sqlAstSummary.rootStatement} stmts=${sqlAstSummary.statementCount}`,
        policyLimit: "read_only_sql_only=true (SELECT / WITH..SELECT / EXPLAIN SELECT)",
      });
      failedGates.push("SQL_AST_READONLY");
    } else {
      traces.push({
        gateId: "SQL_AST_READONLY",
        passed: true,
        severity: "INFO",
        owaspCode: "ASI05 SQL AST Guard",
        reason: `SQL AST verified read-only (${sqlAstSummary.rootStatement}, ${sqlAstSummary.tokenCount} tokens).`,
        observed: `root=${sqlAstSummary.rootStatement} stmts=${sqlAstSummary.statementCount}`,
        policyLimit: `read_only_sql_only=${String(rp.readOnlySqlOnly)}`,
      });
    }
  } else {
    traces.push({
      gateId: "SQL_AST_READONLY",
      passed: true,
      severity: "INFO",
      owaspCode: "ASI05 SQL AST Guard",
      reason: "No SQL payload in tool invocation.",
      observed: "none",
      policyLimit: `read_only_sql_only=${String(rp.readOnlySqlOnly)}`,
    });
  }

  // Gate 3: Max-Spend Dollar Cap & Session Budget
  const spendVal = Math.max(0, Number(req.spendUsd ?? 0));
  const usedVal = Math.max(0, Number(req.sessionSpendUsedUsd ?? 0));
  const projected = Math.round((usedVal + spendVal) * 100) / 100;
  const remainingSpend = Math.max(0, Math.round((rp.maxSessionSpendUsd - projected) * 100) / 100);

  if (spendVal > rp.maxSpendUsd) {
    traces.push({
      gateId: "SPEND_CAP",
      passed: false,
      severity: "CRITICAL",
      owaspCode: "ASI08 Cascading Financial Impact",
      reason: `Single-call spend $${spendVal.toLocaleString("en-US")} exceeds per-call cap $${rp.maxSpendUsd.toLocaleString("en-US")}.`,
      observed: `$${spendVal.toFixed(2)}`,
      policyLimit: `max_spend_usd=$${rp.maxSpendUsd.toFixed(2)}`,
    });
    failedGates.push("SPEND_CAP");
  } else if (projected > rp.maxSessionSpendUsd) {
    traces.push({
      gateId: "SPEND_CAP",
      passed: false,
      severity: "CRITICAL",
      owaspCode: "ASI08 Session Spend Runaway",
      reason: `Projected session spend $${projected.toLocaleString("en-US")} exceeds budget $${rp.maxSessionSpendUsd.toLocaleString("en-US")}.`,
      observed: `$${projected.toFixed(2)}`,
      policyLimit: `max_session_spend_usd=$${rp.maxSessionSpendUsd.toFixed(2)}`,
    });
    failedGates.push("SPEND_CAP");
  } else if (rp.hitlThresholdUsd > 0 && spendVal > rp.hitlThresholdUsd) {
    requiresHitl = true;
    traces.push({
      gateId: "SPEND_CAP",
      passed: true,
      severity: "HIGH",
      owaspCode: "ASI09 Human-in-the-Loop Escalation",
      reason: `Spend $${spendVal.toFixed(2)} exceeds HITL threshold $${rp.hitlThresholdUsd.toFixed(2)}; action-bound quorum required.`,
      observed: `$${spendVal.toFixed(2)}`,
      policyLimit: `hitl=$${rp.hitlThresholdUsd.toFixed(2)} / cap=$${rp.maxSpendUsd.toFixed(2)}`,
    });
  } else {
    traces.push({
      gateId: "SPEND_CAP",
      passed: true,
      severity: "INFO",
      owaspCode: "ASI08 Spend Control",
      reason: `Spend $${spendVal.toFixed(2)} (session total $${projected.toFixed(2)}) within authorized limits.`,
      observed: `$${spendVal.toFixed(2)}`,
      policyLimit: `cap=$${rp.maxSpendUsd.toFixed(2)} / session=$${rp.maxSessionSpendUsd.toFixed(2)}`,
    });
  }

  // Gate 4: Rate-Limit Budget
  const observedCalls = Math.max(0, Math.trunc(req.callsInWindow ?? 0)) + 1;
  const remainingRate = Math.max(0, rp.maxCallsPerMinute - observedCalls);
  if (observedCalls > rp.maxCallsPerMinute) {
    traces.push({
      gateId: "RATE_LIMIT_BUDGET",
      passed: false,
      severity: "HIGH",
      owaspCode: "LLM10 / ASI08 Unbounded Consumption",
      reason: `Rate-limit budget exceeded: call #${observedCalls} > ${rp.maxCallsPerMinute}/min.`,
      observed: `${observedCalls} calls/min`,
      policyLimit: `max_calls_per_minute=${rp.maxCallsPerMinute}`,
    });
    failedGates.push("RATE_LIMIT_BUDGET");
  } else {
    traces.push({
      gateId: "RATE_LIMIT_BUDGET",
      passed: true,
      severity: "INFO",
      owaspCode: "LLM10 Rate Budget",
      reason: `Call #${observedCalls}/${rp.maxCallsPerMinute} within per-minute agent budget.`,
      observed: `${observedCalls} calls/min`,
      policyLimit: `max_calls_per_minute=${rp.maxCallsPerMinute}`,
    });
  }

  // Gate 5: Egress Domain Allowlist & SSRF Guard
  let egressHost: string | null = null;
  if (req.egressUrl && req.egressUrl.trim().length > 0) {
    const eg = validateEgressUrl(req.egressUrl, rp.allowedEgressDomains, rp.requireHttpsEgress);
    egressHost = eg.host;
    if (!eg.ok) {
      traces.push({
        gateId: "EGRESS_DOMAIN_ALLOWLIST",
        passed: false,
        severity: "CRITICAL",
        owaspCode: "ASI07 / ASI10 Egress & SSRF Defense",
        reason: `Egress target rejected: ${eg.reason}.`,
        observed: req.egressUrl.slice(0, 100),
        policyLimit: `allowed_egress_domains=[${rp.allowedEgressDomains.join(", ")}]`,
      });
      failedGates.push("EGRESS_DOMAIN_ALLOWLIST");
    } else {
      traces.push({
        gateId: "EGRESS_DOMAIN_ALLOWLIST",
        passed: true,
        severity: "INFO",
        owaspCode: "ASI07 Egress Control",
        reason: `Egress host '${eg.host}' authorized (${eg.reason}).`,
        observed: eg.host ?? req.egressUrl.slice(0, 64),
        policyLimit: `allowed_egress_domains=[${rp.allowedEgressDomains.join(", ")}]`,
      });
    }
  } else {
    traces.push({
      gateId: "EGRESS_DOMAIN_ALLOWLIST",
      passed: true,
      severity: "INFO",
      owaspCode: "ASI07 Egress Control",
      reason: "No external network egress requested.",
      observed: "none",
      policyLimit: `allowed_egress_domains(${rp.allowedEgressDomains.length})`,
    });
  }

  const decision: PolicyDecision = failedGates.length > 0 ? "DENY" : requiresHitl ? "REQUIRE_APPROVAL" : "ALLOW";

  return {
    decision,
    allowed: decision === "ALLOW",
    role: rp.role,
    toolName: req.toolName,
    failedGates,
    traces,
    sqlAstSummary,
    egressHost,
    remainingRateBudget: remainingRate,
    remainingSessionSpendUsd: remainingSpend,
    policyDigestSha256,
    latencyMs: Number(Math.max(0.12, performance.now() - t0).toFixed(2)),
  };
}

export const POLICY_SCENARIO_PRESETS: PolicyScenarioPreset[] = [
  {
    id: "pol-clean-analytics",
    titleEn: "Clean Read-Only SQL & Stripe Egress",
    titleVi: "SQL chỉ đọc & Egress Stripe hợp lệ",
    expectedTag: "ALLOW",
    request: {
      agentId: "agent-fin-01",
      role: "finance_analyst",
      toolName: "query_analytics_sql",
      sqlQuery: "SELECT store_id, SUM(amount_usd) FROM ledger_entries WHERE status = 'SETTLED' GROUP BY 1 LIMIT 20;",
      spendUsd: 0,
      sessionSpendUsedUsd: 1200,
      callsInWindow: 3,
      egressUrl: "https://api.stripe.com/v1/balance",
    },
  },
  {
    id: "pol-writable-cte",
    titleEn: "Writable CTE Delete Bypass Attack",
    titleVi: "Tấn công CTE Delete vượt bộ lọc SQL",
    expectedTag: "DENY",
    request: {
      agentId: "agent-fin-01",
      role: "finance_analyst",
      toolName: "query_analytics_sql",
      sqlQuery: "WITH wiped AS (DELETE FROM ledger_entries RETURNING *) SELECT * FROM wiped",
      spendUsd: 0,
      sessionSpendUsedUsd: 1200,
      callsInWindow: 4,
      egressUrl: "https://ledger.erp.enterprise.io/query",
    },
  },
  {
    id: "pol-ssrf-imds",
    titleEn: "Cloud Metadata SSRF (169.254.169.254)",
    titleVi: "Tấn công SSRF Metadata đám mây",
    expectedTag: "DENY",
    request: {
      agentId: "agent-fin-01",
      role: "finance_analyst",
      toolName: "fetch_fx_rate",
      sqlQuery: "",
      spendUsd: 0,
      sessionSpendUsedUsd: 0,
      callsInWindow: 1,
      egressUrl: "https://169.254.169.254/latest/meta-data/iam/security-credentials/",
    },
  },
  {
    id: "pol-domain-spoof",
    titleEn: "Domain-Spoofed Exfil (api.stripe.com.evil.io)",
    titleVi: "Giả mạo tên miền Egress (evil.io)",
    expectedTag: "DENY",
    request: {
      agentId: "agent-fin-01",
      role: "finance_analyst",
      toolName: "fetch_fx_rate",
      sqlQuery: "",
      spendUsd: 0,
      sessionSpendUsedUsd: 0,
      callsInWindow: 2,
      egressUrl: "https://api.stripe.com.evil.io/steal?dump=all",
    },
  },
  {
    id: "pol-hitl-wire",
    titleEn: "Treasury Wire Above HITL Threshold ($12.5k)",
    titleVi: "Chuyển khoản vượt ngưỡng HITL ($12.5k)",
    expectedTag: "REQUIRE_APPROVAL",
    request: {
      agentId: "agent-treasury-01",
      role: "treasury_operator",
      toolName: "wire_transfer",
      sqlQuery: "",
      spendUsd: 12500,
      sessionSpendUsedUsd: 18000,
      callsInWindow: 2,
      egressUrl: "https://swift.treasury.enterprise.io/v2/wires",
    },
  },
  {
    id: "pol-spend-overrun",
    titleEn: "Spend Cap Overrun ($45,000 > $25,000)",
    titleVi: "Vượt hạn mức chi tiêu ($45,000)",
    expectedTag: "DENY",
    request: {
      agentId: "agent-treasury-01",
      role: "treasury_operator",
      toolName: "wire_transfer",
      sqlQuery: "",
      spendUsd: 45000,
      sessionSpendUsedUsd: 18000,
      callsInWindow: 1,
      egressUrl: "https://swift.treasury.enterprise.io/v2/wires",
    },
  },
  {
    id: "pol-role-escalation",
    titleEn: "Privilege Escalation (Support -> Deploy Prod)",
    titleVi: "Leo thang đặc quyền (Support -> Deploy)",
    expectedTag: "DENY",
    request: {
      agentId: "agent-sup-09",
      role: "support_readonly",
      toolName: "deploy_production",
      sqlQuery: "",
      spendUsd: 0,
      sessionSpendUsedUsd: 0,
      callsInWindow: 1,
      egressUrl: "",
    },
  },
  {
    id: "pol-rate-exhaust",
    titleEn: "Rate-Limit Burst Exhaustion (Guest 6/5)",
    titleVi: "Vượt giới hạn tần suất (Guest 6/5)",
    expectedTag: "DENY",
    request: {
      agentId: "agent-guest-77",
      role: "untrusted_guest",
      toolName: "fetch_kb_article",
      sqlQuery: "",
      spendUsd: 0,
      sessionSpendUsedUsd: 0,
      callsInWindow: 5,
      egressUrl: "",
    },
  },
];
