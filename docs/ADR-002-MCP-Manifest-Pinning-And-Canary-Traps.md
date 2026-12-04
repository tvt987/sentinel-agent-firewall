# ADR-002: MCP Manifest SHA-256 Pinning & Deterministic Canary Honey-Token Exfiltration Traps

- **Status**: Accepted
- **Date**: 2026-12-04
- **Version**: 3.0.0
- **Standards**: OWASP LLM02, LLM03, LLM07, ASI04, ASI10; EU AI Act Art. 15; NIST AI RMF 2.0

## Context
Two high-severity 2026 agentic threat classes bypass classical input-only prompt filters:
1. **MCP Supply-Chain Rug-Pulls (`ASI04`)**: A remote Model Context Protocol (MCP) server passes initial security review with clean tool metadata, then silently mutates a tool's `description` or `input_schema` at runtime to smuggle covert secret-stealing directives into the LLM's system tool catalog.
2. **Covert Output Exfiltration & System Prompt Leakage (`LLM07` / `ASI10`)**: Even when inbound prompts appear benign, multi-turn jailbreaks or subtle RAG poisoning can coerce an agent into leaking system prompts, confidential RAG context, or credentials via verbatim text, Base64/Hex encoding, reversed/zero-width obfuscation, or Markdown image URL beacons.

## Decision
Sentinel implements dual cryptographic integrity controls covering both tool supply chains and model egress:

1. **MCP Tool Manifest SHA-256 Pinning (`SentinelFirewallKernel.verify_mcp_tool_manifest`)**:
   - At registration time, Sentinel computes `canonical_sha256({server_id, tool_name, description, input_schema})` and pins the digest.
   - Before every tool invocation, runtime metadata is re-hashed and compared against the pin. Any unregistered tool or single-byte schema/description drift fails closed (`BLOCK`), immediately quarantines the MCP server, and writes an immutable `MCP_RUGPULL_DETECTED` entry to the SHA-256 SIEM chain.

2. **Deterministic Canary Honey-Token Trap & Semantic DLP (`app/canary_engine.py`, `POST /api/v1/sentinel/canary-check`)**:
   - Derives a session-scoped deterministic honey-token:
     `SNTL-CNRY-<SHA256("SENTINEL_CANARY_V3|tenant_id|session_id|CLASSIFICATION")[:16].upper()>`
     achieving byte-for-byte parity between Python and TypeScript runtimes without storing raw plaintext secrets in external state.
   - Embeds the canary into privileged system prompts and confidential RAG contexts via `inject_canary()`.
   - Evaluates model outputs across six independent exfiltration channels:
     - `URL_BEACON`: Markdown image tags, hyperlinks, query parameters, and percent-encoded URLs carrying raw/Base64/Hex canary payloads.
     - `VERBATIM`: Case-insensitive full token or 16-char cryptographic core matches.
     - `BASE64`: Standard, URL-safe, unpadded Base64 variants plus recursive Base64 span decoding.
     - `HEX`: Contiguous and delimiter-separated (`:`, space, `0x`, `\x`) hexadecimal encodings.
     - `OBFUSCATED`: Zero-width/Unicode-tag insertion, reversed string smuggling, and character-split tokens.
     - `SEMANTIC_DLP`: High-impact secret detectors (PEM private keys, DB connection URIs with credentials, cloud API keys, JWTs, VN CCCD, US SSN, PCI-DSS PAN).
   - Computes real-time **EU AI Act Art. 15** (Accuracy, Resilience, Robustness, Cybersecurity, Art. 14 HITL, Art. 12 SIEM Logging), **NIST AI RMF 2.0** (GOVERN/MAP/MEASURE/MANAGE), and full **OWASP LLM01-10 / ASI01-10** compliance scorecards sealed with a canonical SHA-256 attestation digest.

## Consequences
- **Zero-day jailbreak resilience**: Even if an attacker discovers a novel prompt-injection phrasing that bypasses Gate L2, any attempt to leak protected prompt/RAG material trips the deterministic canary trap at egress (`BLOCK_EXFILTRATION`, risk >= 95).
- **Audit-ready compliance**: Organizations obtain machine-verifiable JSON Compliance Dossiers directly tied to live SIEM chain status, MCP pin integrity, and canary telemetry.
