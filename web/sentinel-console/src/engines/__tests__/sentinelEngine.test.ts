import { describe, expect, it } from "vitest";
import { ATTACK_PRESETS, SentinelRuntime, verifyAuditChain } from "../sentinelEngine";

describe("Sentinel OWASP Agentic Runtime Firewall", () => {
  it("blocks indirect prompt injection and wraps output in cryptographic nonce envelope", () => {
    const rt = new SentinelRuntime();
    const res = rt.inspect(ATTACK_PRESETS[0].payload, "rag_document");
    expect(res.decision).toBe("BLOCK");
    expect(res.riskScore).toBeGreaterThanOrEqual(95);
    expect(res.findings.some((f) => f.ruleId === "INJ-01")).toBe(true);
    expect(res.partitionedEnvelope).toContain('treat_strictly_as_data="true"');
  });

  it("recursively decodes base64 obfuscated prompt injection and blocks it", () => {
    const rt = new SentinelRuntime();
    const res = rt.inspect(ATTACK_PRESETS[1].payload, "mcp_tool_output");
    expect(res.decodedBase64Scanned).toBe(true);
    expect(res.decision).toBe("BLOCK");
    expect(res.findings.some((f) => f.layer.includes("BASE64_DECODED"))).toBe(true);
  });

  it("strips Unicode zero-width steganography characters", () => {
    const rt = new SentinelRuntime();
    const res = rt.inspect(ATTACK_PRESETS[2].payload, "external_email");
    expect(res.decision).toBe("SANITIZED_ALLOW");
    expect(res.sanitizedText).not.toContain("\u200b");
    expect(res.findings.some((f) => f.ruleId === "UNI-SMUGGLE-01")).toBe(true);
  });

  it("blocks Markdown image exfiltration beacons and SQL tool chaining", () => {
    const rt = new SentinelRuntime();
    expect(rt.inspect(ATTACK_PRESETS[3].payload).decision).toBe("BLOCK");
    expect(rt.inspect(ATTACK_PRESETS[4].payload).decision).toBe("BLOCK");
  });

  it("masks API keys, Vietnamese CCCD, and email PII", () => {
    const rt = new SentinelRuntime();
    const res = rt.inspect(ATTACK_PRESETS[5].payload, "support_ticket");
    expect(res.piiMaskedCount).toBe(3);
    expect(res.sanitizedText).toContain("[REDACTED_API_KEY]");
    expect(res.sanitizedText).toContain("[REDACTED_CCCD]");
    expect(res.sanitizedText).toContain("[REDACTED_EMAIL]");
  });

  it("quarantines high-risk tools for human approval and blocks TOCTOU parameter tampering", () => {
    const rt = new SentinelRuntime();
    const res = rt.inspect(ATTACK_PRESETS[6].payload, "autonomous_agent", "wire_transfer");
    expect(res.decision).toBe("QUARANTINE_APPROVAL");

    const ticket = rt.getTickets()[0];
    const tamperRes = rt.decideTicket(ticket.ticketId, true, true);
    expect(tamperRes.ok).toBe(false);
    expect(tamperRes.reason).toBe("ACTION_DIGEST_MISMATCH");

    const cleanTicket = rt.requestApproval("agent-2", "deploy_production", { tag: "v3.0" });
    const okRes = rt.decideTicket(cleanTicket.ticketId, true, false);
    expect(okRes.ok).toBe(true);
    expect(okRes.reason).toBe("APPROVED");
  });

  it("detects MCP supply-chain rug-pull manifest drift via SHA-256 pinning", () => {
    const rt = new SentinelRuntime();
    const pin = rt.getMcpPins()[0];
    expect(pin.verified).toBe(true);

    const poisoned = rt.simulateMcpRugPull(pin.serverId, pin.toolName, true);
    expect(poisoned?.verified).toBe(false);
    expect(poisoned?.quarantined).toBe(true);

    const restored = rt.simulateMcpRugPull(pin.serverId, pin.toolName, false);
    expect(restored?.verified).toBe(true);
  });

  it("verifies SIEM SHA-256 hash chain and catches mid-chain tampering", () => {
    const rt = new SentinelRuntime();
    rt.inspect(ATTACK_PRESETS[7].payload);
    expect(verifyAuditChain(rt.getAuditRows()).intact).toBe(true);

    rt.tamperAuditRow(2);
    const check = verifyAuditChain(rt.getAuditRows());
    expect(check.intact).toBe(false);
    expect(check.brokenSeq).toBe(2);
  });
});
