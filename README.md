# SENTINEL // OWASP Agentic Runtime Firewall & MCP Zero-Trust Console

> **Live Interactive Red-Team Console & 3D Zero-Trust Perimeter**: https://tvt987.github.io/sentinel-agent-firewall/

## Architecture Overview
Sentinel implements runtime defense-in-depth aligned with **OWASP LLM Top 10 (LLM01:2026)** and **OWASP Top 10 for Agentic Applications (ASI01–ASI10)**:

1. **Python 3.12 FastAPI Guardrail Kernel (`services/sentinel-guard-python/`)**:
   - **L1 Unicode Steganography Normalizer**: Strips invisible zero-width, bidi override, and Unicode Tag Block (`U+E0000–U+E007F`) smuggling characters.
   - **L2 Recursive Indirect Prompt-Injection Scanner**: Scans both plaintext and recursively decoded Base64 payloads for goal hijacks (`ASI01`), Markdown exfiltration beacons, and SQL tool chaining (`ASI02`).
   - **L3 PII & Secret Vault**: Redacts API keys (`AIza*`, `sk-*`, `AKIA*`), Vietnamese 12-digit CCCD, PAN, and emails.
   - **L4 Cryptographic Nonce Context Partitioning**: Isolates untrusted RAG/MCP outputs inside nonce-tagged XML envelopes (`treat_strictly_as_data="true"`).
   - **MCP Tool Schema SHA-256 Pinning**: Detects silent supply-chain tool-description mutations ("MCP rug-pull") and quarantines compromised servers immediately.
   - **Action-Bound Human-in-the-Loop Gate & SHA-256 SIEM Audit Chain**: Fail-closed approval bound to canonical SHA-256 digests of exact tool arguments (blocking TOCTOU tampering).
2. **Tactical 3D Operations Console (`web/sentinel-console/`)**:
   - Live Three.js 3D 5-Gate Zero-Trust Perimeter visualizing packet interception in real time, interactive 8-vector OWASP Red-Team Arena, MCP Rug-Pull Diff Simulator, and SIEM Hash-Chain Auditor.
