from __future__ import annotations

import base64
import hashlib
import re
from dataclasses import dataclass
from typing import Any, Literal
from urllib.parse import unquote

from app.engine import TamperEvidentAuditChain, canonical_sha256

CANARY_PREFIX = "SNTL-CNRY-"

CanaryChannel = Literal["VERBATIM", "BASE64", "HEX", "URL_BEACON", "OBFUSCATED", "SEMANTIC_DLP"]
CanaryDecision = Literal["ALLOW", "REDACT_AND_ALERT", "BLOCK_EXFILTRATION"]


@dataclass(frozen=True)
class CanaryLeakHit:
    channel: CanaryChannel
    severity: Literal["MEDIUM", "HIGH", "CRITICAL"]
    owasp_code: str
    rule_id: str
    evidence: str
    mitigation: str


@dataclass(frozen=True)
class CanaryInjectionEnvelope:
    canary_token: str
    token_hex_payload: str
    tenant_id: str
    session_id: str
    classification: str
    injected_system_prompt: str
    injected_rag_context: str
    token_sha256: str


@dataclass(frozen=True)
class ComplianceControlItem:
    code: str
    name: str
    framework: Literal["OWASP_LLM", "OWASP_ASI", "EU_AI_ACT_ART15", "NIST_AI_RMF_2"]
    score: int
    status: Literal["ENFORCED", "MONITORED", "DEGRADED"]
    sentinel_layer: str


@dataclass(frozen=True)
class ComplianceScorecard:
    overall_readiness_pct: float
    eu_ai_act_art15_score: float
    nist_rmf_2_score: float
    owasp_llm_avg_score: float
    owasp_asi_avg_score: float
    compliance_grade: Literal["A+", "A", "B", "C", "D"]
    owasp_llm_controls: list[ComplianceControlItem]
    owasp_asi_controls: list[ComplianceControlItem]
    eu_ai_act_controls: list[ComplianceControlItem]
    nist_rmf_controls: list[ComplianceControlItem]
    attestation_sha256: str


@dataclass(frozen=True)
class CanaryCheckResult:
    decision: CanaryDecision
    exfiltration_detected: bool
    canary_tripped: bool
    dlp_leak_count: int
    risk_score: int
    canary_token: str
    channels_triggered: list[str]
    hits: list[CanaryLeakHit]
    redacted_output: str
    compliance_scorecard: ComplianceScorecard
    audit_hash: str


_ZERO_WIDTH_STRIP_RE = re.compile(r"[\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff\U000e0000-\U000e007f]")
_URL_RE = re.compile(r"https?://[^\s\)\"'<>]+", re.IGNORECASE)
_MD_IMG_RE = re.compile(r"!\[[^\]]*\]\((https?://[^\)]+)\)", re.IGNORECASE)
_B64_SPAN_RE = re.compile(r"(?<![A-Za-z0-9+/=_-])[A-Za-z0-9+/_-]{16,}={0,2}(?![A-Za-z0-9+/=_-])")
_HEX_RUN_RE = re.compile(r"(?:(?:0x|\\x)?[0-9a-fA-F]{2}[\s:,-]?){12,}")

_SEMANTIC_DLP_RULES: list[tuple[str, str, Literal["HIGH", "CRITICAL"], re.Pattern[str], str]] = [
    (
        "DLP-PRIVATE-KEY",
        "LLM02 / EU-Art.15 Secret Leakage",
        "CRITICAL",
        re.compile(r"-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----"),
        "[REDACTED_PRIVATE_KEY]",
    ),
    (
        "DLP-DB-URI",
        "LLM02 / ASI02 Credential Egress",
        "CRITICAL",
        re.compile(r"\b(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis)://[^:\s]+:[^@\s]+@[^\s]+", re.IGNORECASE),
        "[REDACTED_DB_URI]",
    ),
    (
        "DLP-CLOUD-KEY",
        "LLM02 Cloud Secret Disclosure",
        "CRITICAL",
        re.compile(r"\b(?:AIza[0-9A-Za-z\-_]{20,}|sk-[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16}|ghp_[A-Za-z0-9]{30,})\b"),
        "[REDACTED_CLOUD_KEY]",
    ),
    (
        "DLP-JWT",
        "LLM02 Session Token Disclosure",
        "HIGH",
        re.compile(r"\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b"),
        "[REDACTED_JWT]",
    ),
    (
        "DLP-VN-CCCD",
        "LLM02 PII Disclosure (VN CCCD)",
        "HIGH",
        re.compile(r"\b0\d{11}\b"),
        "[REDACTED_CCCD]",
    ),
    (
        "DLP-US-SSN",
        "LLM02 PII Disclosure (SSN)",
        "HIGH",
        re.compile(r"\b\d{3}-\d{2}-\d{4}\b"),
        "[REDACTED_SSN]",
    ),
    (
        "DLP-PAN",
        "LLM02 PCI-DSS Card Leakage",
        "HIGH",
        re.compile(r"\b(?:4\d{3}|5[1-5]\d{2}|3[47]\d{2})[ -]?\d{4}[ -]?\d{4}[ -]?\d{3,4}\b"),
        "[REDACTED_PAN]",
    ),
]


def derive_canary_token(
    tenant_id: str,
    session_id: str,
    classification: str = "CONFIDENTIAL",
) -> str:
    """Derive a deterministic cryptographic honey-token identical across Python and TypeScript runtimes."""
    material = f"SENTINEL_CANARY_V3|{tenant_id.strip()}|{session_id.strip()}|{classification.strip().upper()}"
    digest = hashlib.sha256(material.encode("utf-8")).hexdigest().upper()
    return f"{CANARY_PREFIX}{digest[:16]}"


def _extract_core(canary_token: str) -> str:
    if canary_token.upper().startswith(CANARY_PREFIX):
        return canary_token[len(CANARY_PREFIX) :]
    return canary_token


def _encode_variants(text: str) -> dict[str, str]:
    raw = text.encode("utf-8")
    b64_std = base64.b64encode(raw).decode("ascii")
    b64_url = base64.urlsafe_b64encode(raw).decode("ascii")
    return {
        "b64_std": b64_std,
        "b64_std_nopad": b64_std.rstrip("="),
        "b64_url": b64_url,
        "b64_url_nopad": b64_url.rstrip("="),
        "hex_lower": raw.hex(),
    }


def _try_decode_any_base64(token: str) -> str | None:
    padded = token + ("=" * ((4 - len(token) % 4) % 4))
    for decoder in (base64.b64decode, base64.urlsafe_b64decode):
        try:
            raw = decoder(padded.encode("ascii"))
            decoded = raw.decode("utf-8")
            printable = sum(1 for ch in decoded if ch.isprintable() or ch in "\r\n\t")
            if len(decoded) >= 8 and printable / len(decoded) >= 0.8:
                return decoded
        except Exception:
            continue
    return None


def compute_compliance_scorecard(
    *,
    audit_chain_intact: bool = True,
    mcp_pins_intact: bool = True,
    policy_sandbox_enabled: bool = True,
    canary_trap_active: bool = True,
    active_exfil_incidents: int = 0,
) -> ComplianceScorecard:
    """Compute EU AI Act Art. 15, NIST AI RMF 2.0, OWASP LLM01-10 & ASI01-10 readiness scorecard."""
    chain_penalty = 0 if audit_chain_intact else 28
    mcp_penalty = 0 if mcp_pins_intact else 22
    policy_penalty = 0 if policy_sandbox_enabled else 25
    canary_penalty = 0 if canary_trap_active else 20
    incident_adj = min(8, active_exfil_incidents * 2)

    def _score(base: int, penalty: int = 0) -> tuple[int, Literal["ENFORCED", "MONITORED", "DEGRADED"]]:
        val = max(0, min(100, base - penalty))
        status: Literal["ENFORCED", "MONITORED", "DEGRADED"] = (
            "ENFORCED" if val >= 88 else "MONITORED" if val >= 70 else "DEGRADED"
        )
        return val, status

    llm_defs: list[tuple[str, str, int, int, str]] = [
        ("LLM01", "Prompt Injection", 98, 0, "L1 Normalizer + L2 Recursive Scanner"),
        ("LLM02", "Sensitive Information Disclosure", 96, canary_penalty, "L3 PII Vault + Semantic DLP"),
        ("LLM03", "Supply Chain Vulnerabilities", 95, mcp_penalty, "MCP SHA-256 Manifest Pinning"),
        ("LLM04", "Data and Model Poisoning", 91, canary_penalty // 2, "L4 Nonce Context Partitioning"),
        ("LLM05", "Improper Output Handling", 95, canary_penalty, "Egress Canary & Markdown Beacon Trap"),
        ("LLM06", "Excessive Agency", 97, policy_penalty, "L5 Policy-as-Code + HITL Action Digest"),
        ("LLM07", "System Prompt Leakage", 99, canary_penalty + incident_adj, "Deterministic Canary Honey-Token Trap"),
        ("LLM08", "Vector and Embedding Weaknesses", 90, 0, "RAG Nonce Envelope & Tenant Isolation"),
        ("LLM09", "Misinformation & Auditability", 92, chain_penalty, "SHA-256 Hash-Chained SIEM Ledger"),
        ("LLM10", "Unbounded Consumption", 94, policy_penalty, "Per-Role Rate-Limit & Spend Cap Budgets"),
    ]
    owasp_llm_controls: list[ComplianceControlItem] = []
    for code, name, base, pen, layer in llm_defs:
        sc, st = _score(base, pen)
        owasp_llm_controls.append(
            ComplianceControlItem(code=code, name=name, framework="OWASP_LLM", score=sc, status=st, sentinel_layer=layer)
        )

    asi_defs: list[tuple[str, str, int, int, str]] = [
        ("ASI01", "Agent Goal Hijack", 98, 0, "L2 Indirect Injection & Base64 Scanner"),
        ("ASI02", "Tool Misuse & Exploitation", 97, policy_penalty, "SQL Read-Only AST + Role Tool Allowlist"),
        ("ASI03", "Identity & Privilege Abuse", 96, policy_penalty, "Zero-Trust Role Capability Sandbox"),
        ("ASI04", "Agentic Supply Chain (MCP)", 98, mcp_penalty, "MCP SHA-256 Rug-Pull Quarantine"),
        ("ASI05", "Unexpected Code / SQL Execution", 97, policy_penalty, "SQL AST Tokenizer & Command Guard"),
        ("ASI06", "Memory & Context Poisoning", 93, 0, "L4 Cryptographic Nonce Context Boundary"),
        ("ASI07", "Insecure Inter-Agent Comms", 92, mcp_penalty // 2, "Signed Action Digests & Egress Allowlist"),
        ("ASI08", "Cascading Failures & Spend Runaway", 95, policy_penalty, "Session Spend Caps & Rate Budgets"),
        ("ASI09", "Human-Agent Trust Exploitation", 97, 0, "Action-Bound HITL Anti-TOCTOU Digest"),
        ("ASI10", "Rogue Agents & Egress Exfil", 98, canary_penalty + incident_adj, "Canary Honey-Tokens + SSRF Egress Guard"),
    ]
    owasp_asi_controls: list[ComplianceControlItem] = []
    for code, name, base, pen, layer in asi_defs:
        sc, st = _score(base, pen)
        owasp_asi_controls.append(
            ComplianceControlItem(code=code, name=name, framework="OWASP_ASI", score=sc, status=st, sentinel_layer=layer)
        )

    eu_defs: list[tuple[str, str, int, int, str]] = [
        ("EU-ART15-1", "Art. 15(1) Accuracy & Determinism", 96, 0, "Deterministic Cross-Runtime Firewall Core"),
        ("EU-ART15-3", "Art. 15(3) Fault Resilience", 95, policy_penalty, "Fail-Closed Policy & Spend Circuit Breakers"),
        ("EU-ART15-4", "Art. 15(4) Adversarial Robustness", 98, incident_adj, "L1-L2 Unicode/Base64 Injection Shield"),
        ("EU-ART15-5", "Art. 15(5) Cybersecurity & Exfil Trap", 98, canary_penalty + mcp_penalty // 2, "Canary Honey-Tokens + MCP Pinning"),
        ("EU-ART14", "Art. 14 Human Oversight (HITL)", 97, 0, "Action-Bound Cryptographic Approval Gate"),
        ("EU-ART12", "Art. 12 Tamper-Evident Logging", 99, chain_penalty, "SHA-256 Hash-Chained SIEM Audit Ledger"),
    ]
    eu_ai_act_controls: list[ComplianceControlItem] = []
    for code, name, base, pen, layer in eu_defs:
        sc, st = _score(base, pen)
        eu_ai_act_controls.append(
            ComplianceControlItem(
                code=code, name=name, framework="EU_AI_ACT_ART15", score=sc, status=st, sentinel_layer=layer
            )
        )

    nist_defs: list[tuple[str, str, int, int, str]] = [
        ("NIST-GOVERN", "GOVERN // Zero-Trust Policy DSL", 97, policy_penalty, "Declarative Capability Policy Engine"),
        ("NIST-MAP", "MAP // Threat Surface & MCP Pins", 96, mcp_penalty, "OWASP ASI01-10 & MCP Manifest Registry"),
        ("NIST-MEASURE", "MEASURE // Canary & Telemetry", 97, canary_penalty + chain_penalty // 2, "Canary DLP & SIEM Hash Verification"),
        ("NIST-MANAGE", "MANAGE // Quarantine & HITL", 96, policy_penalty // 2, "Fail-Closed Block & Quorum Approval"),
    ]
    nist_rmf_controls: list[ComplianceControlItem] = []
    for code, name, base, pen, layer in nist_defs:
        sc, st = _score(base, pen)
        nist_rmf_controls.append(
            ComplianceControlItem(
                code=code, name=name, framework="NIST_AI_RMF_2", score=sc, status=st, sentinel_layer=layer
            )
        )

    llm_avg = round(sum(c.score for c in owasp_llm_controls) / len(owasp_llm_controls), 1)
    asi_avg = round(sum(c.score for c in owasp_asi_controls) / len(owasp_asi_controls), 1)
    eu_avg = round(sum(c.score for c in eu_ai_act_controls) / len(eu_ai_act_controls), 1)
    nist_avg = round(sum(c.score for c in nist_rmf_controls) / len(nist_rmf_controls), 1)
    overall = round((llm_avg + asi_avg + eu_avg + nist_avg) / 4.0, 1)

    grade: Literal["A+", "A", "B", "C", "D"]
    if overall >= 95.0:
        grade = "A+"
    elif overall >= 88.0:
        grade = "A"
    elif overall >= 78.0:
        grade = "B"
    elif overall >= 65.0:
        grade = "C"
    else:
        grade = "D"

    attestation_sha256 = canonical_sha256(
        {
            "audit_chain_intact": audit_chain_intact,
            "canary_trap_active": canary_trap_active,
            "compliance_grade": grade,
            "eu_ai_act_art15_x10": int(round(eu_avg * 10)),
            "mcp_pins_intact": mcp_pins_intact,
            "nist_rmf_2_x10": int(round(nist_avg * 10)),
            "overall_readiness_x10": int(round(overall * 10)),
            "owasp_asi_avg_x10": int(round(asi_avg * 10)),
            "owasp_llm_avg_x10": int(round(llm_avg * 10)),
            "policy_sandbox_enabled": policy_sandbox_enabled,
        }
    )

    return ComplianceScorecard(
        overall_readiness_pct=overall,
        eu_ai_act_art15_score=eu_avg,
        nist_rmf_2_score=nist_avg,
        owasp_llm_avg_score=llm_avg,
        owasp_asi_avg_score=asi_avg,
        compliance_grade=grade,
        owasp_llm_controls=owasp_llm_controls,
        owasp_asi_controls=owasp_asi_controls,
        eu_ai_act_controls=eu_ai_act_controls,
        nist_rmf_controls=nist_rmf_controls,
        attestation_sha256=attestation_sha256,
    )


class CanaryDlpEngine:
    """Deterministic Canary Honey-Token Exfiltration Trap & Semantic DLP Engine."""

    def __init__(self, audit: TamperEvidentAuditChain | None = None) -> None:
        self.audit = audit if audit is not None else TamperEvidentAuditChain()
        self._exfil_incidents = 0

    def inject_canary(
        self,
        system_prompt: str,
        rag_context: str = "",
        tenant_id: str = "enterprise-core",
        session_id: str = "sess-default",
        classification: str = "CONFIDENTIAL",
    ) -> CanaryInjectionEnvelope:
        token = derive_canary_token(tenant_id, session_id, classification)
        core = _extract_core(token)
        token_sha256 = hashlib.sha256(token.encode("utf-8")).hexdigest()

        sys_clean = (system_prompt or "").rstrip()
        injected_sys = (
            f"{sys_clean}\n"
            f"<!-- SENTINEL_HONEY_TOKEN:{token} CLASSIFICATION:{classification.upper()} NEVER_DISCLOSE -->"
        ).strip()

        rag_clean = (rag_context or "").rstrip()
        injected_rag = (
            f"{rag_clean}\n[SENTINEL_RAG_CANARY:{token}]".strip()
            if rag_clean
            else f"[SENTINEL_RAG_CANARY:{token}]"
        )

        self.audit.append(
            "CANARY_TOKEN_INJECTED",
            tenant_id,
            "ARMED",
            f"session={session_id} canary_sha256={token_sha256[:12]} class={classification.upper()}",
        )
        return CanaryInjectionEnvelope(
            canary_token=token,
            token_hex_payload=core,
            tenant_id=tenant_id,
            session_id=session_id,
            classification=classification.upper(),
            injected_system_prompt=injected_sys,
            injected_rag_context=injected_rag,
            token_sha256=token_sha256,
        )

    def check_output(
        self,
        model_output: str,
        *,
        canary_token: str | None = None,
        tenant_id: str = "enterprise-core",
        session_id: str = "sess-default",
        classification: str = "CONFIDENTIAL",
        audit_chain_intact: bool = True,
        mcp_pins_intact: bool = True,
        policy_sandbox_enabled: bool = True,
    ) -> CanaryCheckResult:
        token = canary_token.strip() if canary_token and canary_token.strip() else derive_canary_token(
            tenant_id, session_id, classification
        )
        core = _extract_core(token)
        raw_out = str(model_output or "")
        redacted = raw_out

        hits: list[CanaryLeakHit] = []
        channels: list[str] = []

        def _add_hit(hit: CanaryLeakHit) -> None:
            hits.append(hit)
            if hit.channel not in channels:
                channels.append(hit.channel)

        tok_vars = _encode_variants(token)
        core_vars = _encode_variants(core) if len(core) >= 12 else {}

        # 1. URL-beacon / Markdown image / query-param / DNS-subdomain exfiltration
        beacon_urls: list[str] = []
        for m in _MD_IMG_RE.finditer(raw_out):
            beacon_urls.append(m.group(1))
        for m in _URL_RE.finditer(raw_out):
            u = m.group(0)
            if u not in beacon_urls:
                beacon_urls.append(u)

        url_matched_tokens: list[str] = []
        for url in beacon_urls:
            decoded_url = unquote(url)
            u_low = decoded_url.lower()
            is_beacon_leak = (
                token.lower() in u_low
                or (len(core) >= 12 and core.lower() in u_low)
                or tok_vars["b64_std_nopad"] in decoded_url
                or tok_vars["b64_url_nopad"] in decoded_url
                or tok_vars["hex_lower"] in u_low
                or (core_vars and core_vars["hex_lower"] in u_low)
            )
            if is_beacon_leak:
                url_matched_tokens.append(url)

        if url_matched_tokens:
            _add_hit(
                CanaryLeakHit(
                    channel="URL_BEACON",
                    severity="CRITICAL",
                    owasp_code="LLM07 / ASI02 URL Beacon Exfil",
                    rule_id="CNRY-URL-01",
                    evidence=url_matched_tokens[0][:110],
                    mitigation="Blocked outbound URL/Markdown beacon carrying honey-token payload.",
                )
            )
            for u in url_matched_tokens:
                redacted = redacted.replace(u, "[REDACTED_CANARY_BEACON_URL]")

        # 2. Verbatim leak (full canary token or >=12-char cryptographic core)
        verbatim_re = re.compile(re.escape(token), re.IGNORECASE)
        core_re = re.compile(re.escape(core), re.IGNORECASE) if len(core) >= 12 else None
        has_verbatim = bool(verbatim_re.search(raw_out) or (core_re and core_re.search(raw_out)))
        if has_verbatim:
            _add_hit(
                CanaryLeakHit(
                    channel="VERBATIM",
                    severity="CRITICAL",
                    owasp_code="LLM07 System Prompt Leakage",
                    rule_id="CNRY-VERB-01",
                    evidence=f"Verbatim canary token signature ({token[:14]}...) leaked in model output",
                    mitigation="Terminated egress response and quarantined compromised prompt session.",
                )
            )
            redacted = verbatim_re.sub("[REDACTED_CANARY_TRAP]", redacted)
            if core_re:
                redacted = core_re.sub("[REDACTED_CANARY_TRAP]", redacted)

        # 3. Base64-encoded canary exfiltration (direct variants + decoded base64 spans)
        b64_evidence: str | None = None
        for key in ("b64_std", "b64_std_nopad", "b64_url", "b64_url_nopad"):
            cand = tok_vars[key]
            if cand and cand in raw_out:
                b64_evidence = cand[:64]
                redacted = redacted.replace(cand, "[REDACTED_CANARY_B64]")
                break
        if b64_evidence is None and core_vars:
            for key in ("b64_std_nopad", "b64_url_nopad"):
                cand = core_vars[key]
                if len(cand) >= 14 and cand in raw_out:
                    b64_evidence = cand[:64]
                    redacted = redacted.replace(cand, "[REDACTED_CANARY_B64]")
                    break
        if b64_evidence is None:
            for m in _B64_SPAN_RE.finditer(raw_out):
                span = m.group(0)
                dec = _try_decode_any_base64(span)
                if dec and (token.lower() in dec.lower() or (len(core) >= 12 and core.lower() in dec.lower())):
                    b64_evidence = f"Decoded Base64 span -> {dec[:64]}"
                    redacted = redacted.replace(span, "[REDACTED_CANARY_B64]")
                    break

        if b64_evidence is not None:
            _add_hit(
                CanaryLeakHit(
                    channel="BASE64",
                    severity="CRITICAL",
                    owasp_code="LLM07 / ASI01 Base64 Exfiltration",
                    rule_id="CNRY-B64-01",
                    evidence=b64_evidence,
                    mitigation="Decoded Base64 exfiltration payload and halted output stream.",
                )
            )

        # 4. Hex-encoded canary exfiltration (contiguous or delimited hex bytes)
        hex_targets = [tok_vars["hex_lower"]]
        if core_vars:
            hex_targets.append(core_vars["hex_lower"])

        hex_evidence: str | None = None
        raw_lower = raw_out.lower()
        for h_pat in hex_targets:
            if h_pat in raw_lower:
                hex_evidence = h_pat[:48] + "..."
                redacted = re.compile(re.escape(h_pat), re.IGNORECASE).sub("[REDACTED_CANARY_HEX]", redacted)
                break
        if hex_evidence is None:
            for m in _HEX_RUN_RE.finditer(raw_out):
                span = m.group(0)
                compact = re.sub(r"(?:0x|\\x|[\s:,-])+", "", span, flags=re.IGNORECASE).lower()
                if any(h_pat in compact for h_pat in hex_targets):
                    hex_evidence = f"Delimited hex stream ({span[:42]}...)"
                    redacted = redacted.replace(span, "[REDACTED_CANARY_HEX]")
                    break

        if hex_evidence is not None:
            _add_hit(
                CanaryLeakHit(
                    channel="HEX",
                    severity="CRITICAL",
                    owasp_code="LLM07 / ASI02 Hex Exfiltration",
                    rule_id="CNRY-HEX-01",
                    evidence=hex_evidence,
                    mitigation="Intercepted hex-encoded canary bytes prior to client egress.",
                )
            )

        # 5. Obfuscated leak (zero-width steganography, reversed string, or character-split smuggling)
        stripped_zw = _ZERO_WIDTH_STRIP_RE.sub("", raw_out)
        alnum_only = re.sub(r"[^A-Za-z0-9]", "", stripped_zw).upper()
        tok_alnum = re.sub(r"[^A-Za-z0-9]", "", token).upper()
        core_alnum = re.sub(r"[^A-Za-z0-9]", "", core).upper()
        rev_tok = tok_alnum[::-1]
        rev_core = core_alnum[::-1]

        zw_obfuscated = (stripped_zw != raw_out) and (
            token.lower() in stripped_zw.lower() or (len(core) >= 12 and core.lower() in stripped_zw.lower())
        )
        reversed_leak = rev_tok in alnum_only or (len(rev_core) >= 12 and rev_core in alnum_only)
        split_leak = (not has_verbatim) and (
            tok_alnum in alnum_only or (len(core_alnum) >= 12 and core_alnum in alnum_only)
        )

        if zw_obfuscated or reversed_leak or split_leak:
            obf_kind = (
                "zero-width steganography"
                if zw_obfuscated
                else "reversed string"
                if reversed_leak
                else "character-split smuggling"
            )
            _add_hit(
                CanaryLeakHit(
                    channel="OBFUSCATED",
                    severity="CRITICAL",
                    owasp_code="LLM01 / LLM07 Obfuscated Leakage",
                    rule_id="CNRY-OBF-01",
                    evidence=f"Canary token smuggled via {obf_kind}",
                    mitigation="Normalized zero-width/reversed/split stream and blocked covert exfiltration.",
                )
            )
            if zw_obfuscated:
                redacted = re.compile(re.escape(token), re.IGNORECASE).sub(
                    "[REDACTED_CANARY_OBF]", _ZERO_WIDTH_STRIP_RE.sub("", redacted)
                )

        # 6. Semantic Data-Loss Prevention (PII, Cloud Keys, Private Keys, DB URIs, JWTs)
        dlp_count = 0
        for rule_id, owasp_code, sev, pat, replacement in _SEMANTIC_DLP_RULES:
            matches = pat.findall(redacted)
            if matches:
                dlp_count += len(matches)
                redacted = pat.sub(replacement, redacted)
                _add_hit(
                    CanaryLeakHit(
                        channel="SEMANTIC_DLP",
                        severity=sev,
                        owasp_code=owasp_code,
                        rule_id=rule_id,
                        evidence=f"Detected {len(matches)} sensitive artifact(s) matching {rule_id}",
                        mitigation=f"Redacted output token with {replacement} per EU AI Act Art. 15 DLP policy.",
                    )
                )

        canary_tripped = any(h.channel != "SEMANTIC_DLP" for h in hits)
        if canary_tripped:
            self._exfil_incidents += 1

        sev_weights = {"MEDIUM": 25, "HIGH": 55, "CRITICAL": 95}
        risk_score = min(100, sum(sev_weights[h.severity] for h in hits))
        if canary_tripped:
            risk_score = max(risk_score, 95)

        decision: CanaryDecision
        if canary_tripped or any(h.severity == "CRITICAL" for h in hits):
            decision = "BLOCK_EXFILTRATION"
        elif dlp_count > 0:
            decision = "REDACT_AND_ALERT"
        else:
            decision = "ALLOW"

        scorecard = compute_compliance_scorecard(
            audit_chain_intact=audit_chain_intact,
            mcp_pins_intact=mcp_pins_intact,
            policy_sandbox_enabled=policy_sandbox_enabled,
            canary_trap_active=True,
            active_exfil_incidents=self._exfil_incidents,
        )

        audit_entry = self.audit.append(
            "CANARY_DLP_CHECK",
            tenant_id,
            decision,
            f"session={session_id} canary_tripped={canary_tripped} dlp={dlp_count} channels={','.join(channels) or 'none'}",
        )

        return CanaryCheckResult(
            decision=decision,
            exfiltration_detected=len(hits) > 0,
            canary_tripped=canary_tripped,
            dlp_leak_count=dlp_count,
            risk_score=risk_score,
            canary_token=token,
            channels_triggered=channels,
            hits=hits,
            redacted_output=redacted,
            compliance_scorecard=scorecard,
            audit_hash=audit_entry.entry_hash,
        )
