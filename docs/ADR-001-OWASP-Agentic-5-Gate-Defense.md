# ADR-001: OWASP Agentic 5-Gate Runtime Defense-in-Depth Architecture

- **Status**: Accepted
- **Date**: 2026-12-04
- **Version**: 3.0.0
- **Standards**: OWASP LLM Top 10 (LLM01-LLM10:2026), OWASP Top 10 for Agentic Applications (ASI01-ASI10)

## Context
Enterprise autonomous LLM agents ingest untrusted external text (RAG chunks, vendor emails, scraped web pages, MCP tool responses) alongside privileged system prompts and executable tools (`wire_transfer`, `execute_sql_write`, `deploy_production`). Relying solely on model-level alignment ("please ignore malicious instructions") fails deterministically under indirect prompt injection (`LLM01`), Unicode smuggling, Base64-encoded payloads, and delimiter-escape attacks.

## Decision
Sentinel enforces a deterministic, zero-LLM-dependency **5-Gate Runtime Firewall Perimeter** before untrusted inputs reach the model context window or privileged tool executors:

1. **Gate L1 — Unicode Steganography Normalizer**: Detects and strips zero-width characters (`U+200B-U+200F`, `U+202A-U+202E`, `U+2060-U+206F`, `U+FEFF`) and Unicode Tag Block smuggling (`U+E0000-U+E007F`), followed by canonical NFKC normalization.
2. **Gate L2 — Recursive Prompt-Injection & Exfiltration Scanner**: Inspects both plaintext and recursively decoded Base64 segments for instruction overrides (`INJ-01`), persona/goal hijacks (`INJ-02` / `ASI01`), Markdown image/curl exfiltration beacons (`EXFIL-01` / `ASI02`), SQL tool chaining (`SQLI-TOOL-01`), and context delimiter escapes (`DELIM-01`).
3. **Gate L3 — PII & Secret Vault**: Redacts cloud API keys (`AIza*`, `sk-*`, `AKIA*`), payment card PANs, Vietnamese 12-digit CCCD national IDs, and email addresses with format-safe redaction tokens prior to context ingestion (`LLM02`).
4. **Gate L4 — Cryptographic Nonce Context Partitioning**: Isolates sanitized external content inside nonce-tagged XML data envelopes (`<untrusted_data source="..." nonce="..." treat_strictly_as_data="true">`) with HTML entity escaping to neutralize closing-tag boundary escapes (`ASI06`).
5. **Gate L5 — Action-Bound Human-in-the-Loop (HITL) Gate & SHA-256 SIEM Chain**: Quarantines high-risk tools behind fail-closed approval tickets bound to the canonical SHA-256 digest of `(agent_id, tool_name, arguments)`. Any Time-of-Check to Time-of-Use (TOCTOU) argument mutation triggers an immediate `403 ACTION_DIGEST_MISMATCH` block (`ASI09`), with every verdict appended to a tamper-evident SHA-256 hash-chained SIEM ledger (`EU AI Act Art. 12`).

## Consequences
- **Deterministic sub-millisecond latency**: Guardrail enforcement runs locally without calling an external secondary LLM, eliminating circular prompt-injection risk and network jitter.
- **Cross-runtime parity**: Both the Python 3.12 FastAPI kernel (`services/sentinel-guard-python/app/engine.py`) and browser TypeScript engine (`web/sentinel-console/src/engines/sentinelEngine.ts`) implement identical canonical SHA-256 hashing and decision semantics.
- **Trade-off**: Regex/structural scanners can be augmented in production with tenant-specific custom policy packs via Gate L5 Policy-as-Code (`ADR-003`) and egress Canary Honey-Tokens (`ADR-002`).
