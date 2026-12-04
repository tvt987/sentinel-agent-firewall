# SENTINEL v3.0 // OWASP Agentic Runtime Firewall & Zero-Trust Policy Console

> **Live Interactive Red-Team Console, 3D Zero-Trust Perimeter, Canary DLP & Policy Sandbox**: https://tvt987.github.io/sentinel-agent-firewall/

## Architecture Overview (v3.0)
Sentinel delivers production runtime defense-in-depth aligned with **OWASP LLM Top 10 (LLM01-LLM10:2026)**, **OWASP Top 10 for Agentic Applications (ASI01-ASI10)**, **EU AI Act Art. 15**, and **NIST AI RMF 2.0**:

1. **Python 3.12 FastAPI Guardrail Kernel (`services/sentinel-guard-python/`)**:
   - **5-Gate Prompt & Context Firewall (`app/engine.py`, `POST /api/v1/inspect`)**:
     - **L1 Unicode Steganography Normalizer**: Strips invisible zero-width, bidi override, and Unicode Tag Block (`U+E0000-U+E007F`) smuggling characters with NFKC normalization.
     - **L2 Recursive Prompt-Injection Scanner**: Scans plaintext and recursively decoded Base64 payloads for goal hijacks (`ASI01`), Markdown exfiltration beacons, and SQL tool chaining (`ASI02`).
     - **L3 PII & Secret Vault**: Redacts cloud API keys (`AIza*`, `sk-*`, `AKIA*`), payment card PANs, Vietnamese 12-digit CCCDs, and emails.
     - **L4 Cryptographic Nonce Context Partitioning**: Isolates untrusted RAG/MCP outputs inside nonce-tagged XML envelopes (`treat_strictly_as_data="true"`).
     - **L5 Action-Bound HITL Gate & SHA-256 SIEM Audit Chain**: Fail-closed approvals sealed to canonical SHA-256 argument digests (blocking TOCTOU tampering).
   - **MCP Tool Schema SHA-256 Pinning (`POST /api/v1/mcp/verify`)**: Detects silent supply-chain tool-description mutations ("MCP rug-pull") and quarantines compromised servers immediately.
   - **Canary Honey-Token Exfiltration Trap & Semantic DLP (`app/canary_engine.py`, `POST /api/v1/sentinel/canary-check`)**:
     - Derives deterministic cryptographic honey-tokens (`SNTL-CNRY-<16HEX>`) across Python and TypeScript runtimes, arms system prompts/RAG context, and catches verbatim, Base64, Hex, URL-beacon, reversed, and zero-width leaks alongside Semantic DLP secret detection.
     - Computes live **EU AI Act Art. 15**, **NIST AI RMF 2.0**, and full **OWASP LLM01-10 / ASI01-10** compliance scorecards with canonical SHA-256 attestation.
   - **Policy-as-Code Agent Tool-Call Sandbox Judge (`app/policy_engine.py`, `POST /api/v1/sentinel/policy-eval`)**:
     - Declarative fail-closed (`defaultAction: DENY`) capability engine enforcing per-role tool allowlists, lexical SQL read-only AST guards (blocking DDL/DML, multi-statements, writable CTEs, and `pg_read_file`/`INTO OUTFILE`), per-call & session spend caps with HITL escalation, rate-limit budgets, and SSRF-hardened HTTPS egress domain allowlists with full 5-gate deny-trace audit and YAML export.

2. **Tactical 3D Operations Console (`web/sentinel-console/`)**:
   - Code-split with `React.lazy` + `Suspense` (`three` and `react` Vite `manualChunks`), strict OWASP CSP `<meta>` (zero `unsafe-eval`, `object-src 'none'`), zero SAST hits, zero UI emojis, and full **Bilingual EN / VI** toggle.
   - **5 Interactive Security Modules**:
     - `01 // Live OWASP Red-Team Arena` (Three.js 3D 5-Gate Zero-Trust Perimeter)
     - `02 // MCP Schema Pinning (Anti Rug-Pull)`
     - `03 // Action-Bound HITL & SIEM Audit`
     - `04 // Canary Honey-Tokens & EU AI Act Compliance` (SVG Defense Radar + OWASP LLM/ASI Bar Matrix + 1-click JSON Compliance Dossier export)
     - `05 // Zero-Trust Policy DSL & Tool Sandbox` (Interactive Role Policy Editor + 5-Gate Deny-Trace + 1-click YAML Policy export)

## Specifications, Containers & Architecture Decision Records
- **OpenAPI 3.1.0 Contract (`v3.0.0`)**: [openapi/openapi.yaml](openapi/openapi.yaml)
- **Hardened Container Stack**: [services/sentinel-guard-python/Dockerfile](services/sentinel-guard-python/Dockerfile) & [docker-compose.yml](docker-compose.yml)
- **ADRs**:
  - [ADR-001: OWASP Agentic 5-Gate Runtime Defense](docs/ADR-001-OWASP-Agentic-5-Gate-Defense.md)
  - [ADR-002: MCP Manifest Pinning & Canary Honey-Token Traps](docs/ADR-002-MCP-Manifest-Pinning-And-Canary-Traps.md)
  - [ADR-003: Declarative Zero-Trust Agent Policy Sandbox](docs/ADR-003-ZeroTrust-Agent-Policy-Sandbox.md)

## Quick Start & Verification
```bash
# Backend Python 3.12 FastAPI Kernel
cd services/sentinel-guard-python
pip install -r requirements.txt
PYTHONPATH=. pytest -v
uvicorn app.main:app --reload --port 8000

# Frontend Tactical Console
cd web/sentinel-console
npm ci
npm test
npm run build

# Docker Compose
docker compose up --build sentinel-guard-python
```
