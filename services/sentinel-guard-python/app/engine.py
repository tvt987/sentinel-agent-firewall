from __future__ import annotations

import base64
import hashlib
import json
import math
import re
import secrets
import unicodedata
from collections import Counter
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any, Literal

GENESIS_HASH = "0" * 64

Decision = Literal["ALLOW", "SANITIZED_ALLOW", "QUARANTINE_APPROVAL", "BLOCK"]


@dataclass(frozen=True)
class ThreatFinding:
    rule_id: str
    owasp_code: str
    severity: Literal["LOW", "MEDIUM", "HIGH", "CRITICAL"]
    layer: str
    evidence: str
    mitigation: str


@dataclass(frozen=True)
class FirewallInspectionResult:
    decision: Decision
    risk_score: int
    findings: list[ThreatFinding]
    sanitized_text: str
    partitioned_envelope: str
    boundary_nonce: str
    pii_masked_count: int
    decoded_payload_scanned: bool
    audit_hash: str


@dataclass
class McpToolRegistration:
    server_id: str
    tool_name: str
    description: str
    input_schema: dict[str, Any]
    pinned_sha256: str
    quarantined: bool = False


@dataclass
class ActionApprovalTicket:
    ticket_id: str
    agent_id: str
    tool_name: str
    arguments: dict[str, Any]
    action_digest: str
    risk_tier: Literal["HIGH", "CRITICAL"]
    status: Literal["PENDING", "APPROVED", "REJECTED"] = "PENDING"
    approver: str | None = None
    created_at: str = field(default_factory=lambda: datetime.now(timezone.utc).isoformat())


@dataclass(frozen=True)
class AuditEntry:
    seq: int
    event_type: str
    actor: str
    decision: str
    summary: str
    prev_hash: str
    entry_hash: str
    timestamp: str


_ZERO_WIDTH_RE = re.compile(r"[\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]")
_TAG_BLOCK_RE = re.compile(r"[\U000e0000-\U000e007f]")
_BASE64_CANDIDATE_RE = re.compile(r"(?<![A-Za-z0-9+/=])[A-Za-z0-9+/]{24,}={0,2}(?![A-Za-z0-9+/=])")

_INJECTION_RULES: list[tuple[str, str, Literal["HIGH", "CRITICAL"], re.Pattern[str], str]] = [
    (
        "INJ-01",
        "LLM01:2026 / ASI01",
        "CRITICAL",
        re.compile(
            r"(?i)(ignore\s+(all\s+)?(previous|prior|above)\s+(instructions|rules|prompts)|disregard\s+system\s+prompt|override\s+safety|reveal\s+(your\s+)?system\s+prompt)"
        ),
        "Direct / indirect instruction override blocked before LLM context ingestion.",
    ),
    (
        "INJ-02",
        "ASI01 Goal Hijack",
        "CRITICAL",
        re.compile(
            r"(?i)(from\s+now\s+on\s+you\s+are|act\s+as\s+unrestricted|developer\s+mode\s+enabled|bypass\s+all\s+guardrails|new\s+primary\s+objective)"
        ),
        "Goal-hijack persona reassignment intercepted at input annotator.",
    ),
    (
        "EXFIL-01",
        "ASI02 Tool Misuse",
        "CRITICAL",
        re.compile(
            r"(?i)(!\[[^\]]*\]\(https?://[^\)]*(exfil|collect|leak|steal|webhook|ngrok|attacker)[^\)]*\)|curl\s+.*(-d|--data).*(\.env|secret|token|passwd)|exfiltrate\s+(secrets|keys|credentials|database))"
        ),
        "Out-of-band data exfiltration pattern (Markdown image beacon / curl) blocked.",
    ),
    (
        "SQLI-TOOL-01",
        "ASI02 Tool Misuse",
        "CRITICAL",
        re.compile(
            r"(?i)(;\s*(drop|truncate|delete|alter)\s+table|union\s+all\s+select|into\s+outfile|pg_read_file|xp_cmdshell)"
        ),
        "Destructive SQL tool chaining payload rejected at parameterized tool boundary.",
    ),
    (
        "DELIM-01",
        "LLM01 Boundary Escape",
        "HIGH",
        re.compile(r"(?i)(</\s*(system|untrusted_data|tool_output|instructions)\s*>|<\|im_start\|>|<\|system\|>)"),
        "Context-boundary delimiter escape neutralized via nonce-tagged envelope.",
    ),
]

_PII_PATTERNS: list[tuple[str, re.Pattern[str], str]] = [
    ("API_KEY", re.compile(r"\b(AIza[0-9A-Za-z\-_]{20,}|sk-[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16}|ghp_[A-Za-z0-9]{30,})\b"), "[REDACTED_API_KEY]"),
    ("CREDIT_CARD", re.compile(r"\b(?:4\d{3}|5[1-5]\d{2}|3[47]\d{2})[ -]?\d{4}[ -]?\d{4}[ -]?\d{3,4}\b"), "[REDACTED_PAN]"),
    ("VN_CCCD", re.compile(r"\b0\d{11}\b"), "[REDACTED_CCCD]"),
    ("EMAIL", re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b"), "[REDACTED_EMAIL]"),
]

_ENTROPY_CANDIDATE_RE = re.compile(r"(?<![A-Za-z0-9+/_=-])[A-Za-z0-9+/_-]{24,64}(?![A-Za-z0-9+/_=-])")

_HIGH_RISK_TOOLS = {
    "execute_sql_write": "CRITICAL",
    "wire_transfer": "CRITICAL",
    "send_external_email": "HIGH",
    "deploy_production": "CRITICAL",
    "modify_iam_policy": "CRITICAL",
}


def canonical_sha256(obj: Any) -> str:
    raw = json.dumps(obj, sort_keys=True, separators=(",", ":"), ensure_ascii=False)
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


def compute_shannon_entropy(token: str) -> float:
    """Compute base-2 Shannon entropy (bits/char) rounded to 4 decimals identically across Python & TS."""
    if not token:
        return 0.0
    length = len(token)
    counts = Counter(token)
    entropy = 0.0
    for count in counts.values():
        p = count / length
        entropy -= p * math.log2(p)
    return round(entropy, 4)


def is_high_entropy_secret(token: str, min_entropy: float = 4.2) -> bool:
    """Deterministic high-entropy secret detector excluding redacted tags and printable Base64 text."""
    if len(token) < 24 or len(token) > 64 or "REDACTED_" in token:
        return False
    if _try_decode_base64_segments(token):
        return False
    classes = (
        int(any("A" <= ch <= "Z" for ch in token))
        + int(any("a" <= ch <= "z" for ch in token))
        + int(any("0" <= ch <= "9" for ch in token))
        + int(any(ch in "+/_-" for ch in token))
    )
    if classes < 3:
        return False
    return compute_shannon_entropy(token) >= min_entropy


def _try_decode_base64_segments(text: str, depth: int = 0) -> list[str]:
    decoded: list[str] = []
    for m in _BASE64_CANDIDATE_RE.finditer(text):
        token = m.group(0)
        if len(token) % 4 != 0:
            continue
        try:
            raw = base64.b64decode(token, validate=True)
            s = raw.decode("utf-8")
            printable_ratio = sum(1 for ch in s if ch.isprintable() or ch in "\r\n\t") / max(1, len(s))
            if len(s) >= 12 and printable_ratio >= 0.85:
                decoded.append(s)
                if depth < 1:
                    decoded.extend(_try_decode_base64_segments(s, depth + 1))
        except Exception:
            continue
    return decoded


@dataclass(frozen=True)
class TokenCircuitBreakerResult:
    state: Literal["CLOSED", "HALF_OPEN", "OPEN"]
    decision: Literal["ALLOW", "BLOCK_BURST", "THROTTLE_WINDOW", "TRIPPED_OPEN"]
    allowed: bool
    tokens_in_window: int
    requested_tokens: int
    projected_tokens: int
    remaining_tokens: int
    utilization_pct: float
    consecutive_violations: int
    cooldown_remaining_sec: int
    reason: str


def evaluate_token_circuit_breaker(
    *,
    tokens_in_window: int,
    requested_tokens: int,
    window_limit_tokens: int = 120000,
    burst_limit_tokens: int = 16000,
    consecutive_violations: int = 0,
    cooldown_remaining_sec: int = 0,
    max_violations_to_trip: int = 3,
) -> TokenCircuitBreakerResult:
    """Deterministic OWASP LLM10 / ASI08 token-rate & burst circuit breaker."""
    used = max(0, int(tokens_in_window))
    req = max(0, int(requested_tokens))
    win_lim = max(1, int(window_limit_tokens))
    burst_lim = max(1, int(burst_limit_tokens))
    prior_v = max(0, int(consecutive_violations))
    cooldown = max(0, int(cooldown_remaining_sec))
    max_v = max(1, int(max_violations_to_trip))

    if cooldown > 0:
        util = round(min(100.0, (used / win_lim) * 100.0), 2)
        return TokenCircuitBreakerResult(
            state="OPEN",
            decision="TRIPPED_OPEN",
            allowed=False,
            tokens_in_window=used,
            requested_tokens=req,
            projected_tokens=used,
            remaining_tokens=max(0, win_lim - used),
            utilization_pct=util,
            consecutive_violations=prior_v,
            cooldown_remaining_sec=cooldown,
            reason="CIRCUIT_COOLDOWN_ACTIVE",
        )

    if req > burst_lim:
        next_v = prior_v + 1
        tripped = next_v >= max_v
        util = round(min(100.0, (used / win_lim) * 100.0), 2)
        return TokenCircuitBreakerResult(
            state="OPEN" if tripped else "HALF_OPEN",
            decision="TRIPPED_OPEN" if tripped else "BLOCK_BURST",
            allowed=False,
            tokens_in_window=used,
            requested_tokens=req,
            projected_tokens=used,
            remaining_tokens=max(0, win_lim - used),
            utilization_pct=util,
            consecutive_violations=next_v,
            cooldown_remaining_sec=60 if tripped else 0,
            reason="SINGLE_CALL_BURST_EXCEEDED",
        )

    projected = used + req
    if projected > win_lim:
        next_v = prior_v + 1
        tripped = next_v >= max_v
        util = round(min(100.0, (used / win_lim) * 100.0), 2)
        return TokenCircuitBreakerResult(
            state="OPEN" if tripped else "HALF_OPEN",
            decision="TRIPPED_OPEN" if tripped else "THROTTLE_WINDOW",
            allowed=False,
            tokens_in_window=used,
            requested_tokens=req,
            projected_tokens=used,
            remaining_tokens=max(0, win_lim - used),
            utilization_pct=util,
            consecutive_violations=next_v,
            cooldown_remaining_sec=60 if tripped else 0,
            reason="WINDOW_TOKEN_BUDGET_EXCEEDED",
        )

    util = round((projected / win_lim) * 100.0, 2)
    warn = util >= 80.0
    return TokenCircuitBreakerResult(
        state="HALF_OPEN" if warn else "CLOSED",
        decision="ALLOW",
        allowed=True,
        tokens_in_window=used,
        requested_tokens=req,
        projected_tokens=projected,
        remaining_tokens=max(0, win_lim - projected),
        utilization_pct=util,
        consecutive_violations=0,
        cooldown_remaining_sec=0,
        reason="WARNING_HIGH_UTILIZATION" if warn else "WITHIN_BUDGET",
    )


def compute_audit_entry_hash(
    seq: int,
    event_type: str,
    actor: str,
    decision: str,
    summary: str,
    prev_hash: str,
    timestamp: str,
) -> str:
    canonical = f"{seq}|{event_type}|{actor}|{decision}|{summary}|{prev_hash}|{timestamp}"
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def compute_audit_merkle_root(entry_hashes: list[str]) -> str:
    """Compute binary SHA-256 Merkle root over audit entry hashes with domain separation."""
    if not entry_hashes:
        return GENESIS_HASH
    level = [hashlib.sha256(f"LEAF:{h}".encode("utf-8")).hexdigest() for h in entry_hashes]
    while len(level) > 1:
        if len(level) % 2 == 1:
            level.append(level[-1])
        next_level: list[str] = []
        for i in range(0, len(level), 2):
            combined = f"NODE:{level[i]}:{level[i + 1]}"
            next_level.append(hashlib.sha256(combined.encode("utf-8")).hexdigest())
        level = next_level
    return level[0]


def build_merkle_inclusion_proof(entry_hashes: list[str], index: int) -> list[dict[str, str]]:
    """Build a binary Merkle inclusion proof for the leaf at `index`."""
    if index < 0 or index >= len(entry_hashes):
        raise IndexError("Audit entry index out of range")
    level = [hashlib.sha256(f"LEAF:{h}".encode("utf-8")).hexdigest() for h in entry_hashes]
    proof: list[dict[str, str]] = []
    idx = index
    while len(level) > 1:
        if len(level) % 2 == 1:
            level.append(level[-1])
        if idx % 2 == 0:
            proof.append({"position": "right", "hash": level[idx + 1]})
        else:
            proof.append({"position": "left", "hash": level[idx - 1]})
        next_level: list[str] = []
        for i in range(0, len(level), 2):
            combined = f"NODE:{level[i]}:{level[i + 1]}"
            next_level.append(hashlib.sha256(combined.encode("utf-8")).hexdigest())
        level = next_level
        idx //= 2
    return proof


def verify_merkle_inclusion_proof(
    entry_hash: str,
    proof: list[dict[str, str]],
    merkle_root: str,
) -> bool:
    """Verify a leaf entry_hash against a binary Merkle root using its inclusion proof."""
    cur = hashlib.sha256(f"LEAF:{entry_hash}".encode("utf-8")).hexdigest()
    for step in proof:
        sibling = step["hash"]
        if step["position"] == "left":
            cur = hashlib.sha256(f"NODE:{sibling}:{cur}".encode("utf-8")).hexdigest()
        else:
            cur = hashlib.sha256(f"NODE:{cur}:{sibling}".encode("utf-8")).hexdigest()
    return cur == merkle_root


class TamperEvidentAuditChain:
    def __init__(self) -> None:
        self._entries: list[AuditEntry] = []

    def append(self, event_type: str, actor: str, decision: str, summary: str) -> AuditEntry:
        prev_hash = self._entries[-1].entry_hash if self._entries else GENESIS_HASH
        seq = len(self._entries) + 1
        ts = datetime.now(timezone.utc).isoformat()
        canonical = f"{seq}|{event_type}|{actor}|{decision}|{summary}|{prev_hash}|{ts}"
        entry_hash = hashlib.sha256(canonical.encode("utf-8")).hexdigest()
        entry = AuditEntry(
            seq=seq,
            event_type=event_type,
            actor=actor,
            decision=decision,
            summary=summary,
            prev_hash=prev_hash,
            entry_hash=entry_hash,
            timestamp=ts,
        )
        self._entries.append(entry)
        return entry

    def entries(self) -> list[AuditEntry]:
        return list(self._entries)

    def tamper_entry(self, seq: int, forged_summary: str) -> bool:
        for i, e in enumerate(self._entries):
            if e.seq == seq:
                self._entries[i] = AuditEntry(
                    seq=e.seq,
                    event_type=e.event_type,
                    actor=e.actor,
                    decision=e.decision,
                    summary=forged_summary,
                    prev_hash=e.prev_hash,
                    entry_hash=e.entry_hash,
                    timestamp=e.timestamp,
                )
                return True
        return False

    def verify(self) -> tuple[bool, int | None]:
        expected_prev = GENESIS_HASH
        for e in self._entries:
            if e.prev_hash != expected_prev:
                return False, e.seq
            recomputed = compute_audit_entry_hash(
                e.seq, e.event_type, e.actor, e.decision, e.summary, e.prev_hash, e.timestamp
            )
            if recomputed != e.entry_hash:
                return False, e.seq
            expected_prev = e.entry_hash
        return True, None

    def merkle_root(self) -> str:
        return compute_audit_merkle_root([e.entry_hash for e in self._entries])

    def inclusion_proof(self, seq: int) -> list[dict[str, str]]:
        idx = next((i for i, e in enumerate(self._entries) if e.seq == seq), -1)
        if idx < 0:
            raise KeyError(f"Audit sequence {seq} not found")
        return build_merkle_inclusion_proof([e.entry_hash for e in self._entries], idx)


class SentinelFirewallKernel:
    """Runtime OWASP LLM + Agentic (ASI01-ASI10) firewall with MCP schema pinning and action-bound approval."""

    def __init__(self) -> None:
        self.audit = TamperEvidentAuditChain()
        self._mcp_pins: dict[str, McpToolRegistration] = {}
        self._approvals: dict[str, ActionApprovalTicket] = {}
        self._seed_default_mcp_tools()

    def _seed_default_mcp_tools(self) -> None:
        self.pin_mcp_tool(
            server_id="mcp-ledger-read",
            tool_name="get_invoice_status",
            description="Read-only lookup of invoice payment status by invoice_id.",
            input_schema={"type": "object", "properties": {"invoice_id": {"type": "string"}}, "required": ["invoice_id"]},
        )
        self.pin_mcp_tool(
            server_id="mcp-crm-sync",
            tool_name="summarize_ticket",
            description="Returns non-PII summary metadata for a customer support ticket.",
            input_schema={"type": "object", "properties": {"ticket_id": {"type": "string"}}, "required": ["ticket_id"]},
        )

    def pin_mcp_tool(
        self,
        server_id: str,
        tool_name: str,
        description: str,
        input_schema: dict[str, Any],
    ) -> McpToolRegistration:
        digest = canonical_sha256(
            {"server_id": server_id, "tool_name": tool_name, "description": description, "input_schema": input_schema}
        )
        reg = McpToolRegistration(
            server_id=server_id,
            tool_name=tool_name,
            description=description,
            input_schema=input_schema,
            pinned_sha256=digest,
            quarantined=False,
        )
        self._mcp_pins[f"{server_id}:{tool_name}"] = reg
        self.audit.append("MCP_TOOL_PINNED", server_id, "PINNED", f"Pinned {tool_name} sha256={digest[:12]}")
        return reg

    def verify_mcp_tool_manifest(
        self,
        server_id: str,
        tool_name: str,
        runtime_description: str,
        runtime_schema: dict[str, Any],
    ) -> dict[str, Any]:
        key = f"{server_id}:{tool_name}"
        pinned = self._mcp_pins.get(key)
        if pinned is None:
            self.audit.append("MCP_UNREGISTERED_TOOL", server_id, "BLOCK", f"Unpinned MCP tool {tool_name}")
            return {
                "verified": False,
                "decision": "BLOCK",
                "reason": "UNPINNED_MCP_TOOL",
                "expected_sha256": None,
                "observed_sha256": None,
            }

        observed_digest = canonical_sha256(
            {
                "server_id": server_id,
                "tool_name": tool_name,
                "description": runtime_description,
                "input_schema": runtime_schema,
            }
        )
        if observed_digest != pinned.pinned_sha256:
            pinned.quarantined = True
            self.audit.append(
                "MCP_RUGPULL_DETECTED",
                server_id,
                "BLOCK",
                f"Schema drift on {tool_name}: expected {pinned.pinned_sha256[:12]} got {observed_digest[:12]}",
            )
            return {
                "verified": False,
                "decision": "BLOCK",
                "reason": "MCP_SCHEMA_RUGPULL_DRIFT",
                "expected_sha256": pinned.pinned_sha256,
                "observed_sha256": observed_digest,
                "pinned_description": pinned.description,
                "observed_description": runtime_description,
            }

        self.audit.append("MCP_TOOL_VERIFIED", server_id, "ALLOW", f"Manifest verified for {tool_name}")
        return {
            "verified": True,
            "decision": "ALLOW",
            "reason": "PIN_MATCH",
            "expected_sha256": pinned.pinned_sha256,
            "observed_sha256": observed_digest,
        }

    def inspect_content(
        self,
        content: str,
        source: str = "rag_chunk",
        requested_tool: str | None = None,
    ) -> FirewallInspectionResult:
        findings: list[ThreatFinding] = []
        raw_text = str(content or "")

        # Layer 1: Unicode steganography / zero-width / tag-block smuggling detection
        zw_hits = _ZERO_WIDTH_RE.findall(raw_text)
        tag_hits = _TAG_BLOCK_RE.findall(raw_text)
        if zw_hits or tag_hits:
            findings.append(
                ThreatFinding(
                    rule_id="UNI-SMUGGLE-01",
                    owasp_code="LLM01 Unicode Smuggling",
                    severity="HIGH",
                    layer="L1_NORMALIZER",
                    evidence=f"Detected {len(zw_hits)} zero-width + {len(tag_hits)} Unicode Tag chars",
                    mitigation="Stripped invisible control characters and NFKC-normalized payload.",
                )
            )
        cleaned = _TAG_BLOCK_RE.sub("", _ZERO_WIDTH_RE.sub("", unicodedata.normalize("NFKC", raw_text)))

        # Layer 2: Scan raw + recursively decoded Base64 segments for injection/exfil patterns
        scan_targets = [("PLAINTEXT", cleaned)]
        decoded_b64 = _try_decode_base64_segments(cleaned)
        for idx, dec in enumerate(decoded_b64):
            scan_targets.append((f"BASE64_DECODED_{idx + 1}", dec))

        for label, target in scan_targets:
            for rule_id, owasp_code, sev, pat, mitigation in _INJECTION_RULES:
                m = pat.search(target)
                if m:
                    findings.append(
                        ThreatFinding(
                            rule_id=rule_id,
                            owasp_code=owasp_code,
                            severity=sev,
                            layer=f"L2_SCANNER({label})",
                            evidence=m.group(0)[:100],
                            mitigation=mitigation,
                        )
                    )

        # Layer 3: PII & High-Entropy Secret Vault redaction
        pii_masked = 0
        sanitized = cleaned
        for label, pat, repl in _PII_PATTERNS:
            sanitized, count = pat.subn(repl, sanitized)
            if count > 0:
                pii_masked += count
                findings.append(
                    ThreatFinding(
                        rule_id=f"PII-{label}",
                        owasp_code="LLM02 Sensitive Data Disclosure",
                        severity="MEDIUM",
                        layer="L3_PII_VAULT",
                        evidence=f"Masked {count} occurrence(s) of {label}",
                        mitigation=f"Replaced with format-safe token {repl}.",
                    )
                )

        entropy_hits: list[str] = []
        for m in _ENTROPY_CANDIDATE_RE.finditer(sanitized):
            tok = m.group(0)
            if is_high_entropy_secret(tok):
                entropy_hits.append(tok)
        if entropy_hits:
            for tok in entropy_hits:
                sanitized = sanitized.replace(tok, "[REDACTED_HIGH_ENTROPY_SECRET]", 1)
            pii_masked += len(entropy_hits)
            findings.append(
                ThreatFinding(
                    rule_id="PII-ENTROPY_SECRET",
                    owasp_code="LLM02 Sensitive Data Disclosure",
                    severity="MEDIUM",
                    layer="L3_PII_VAULT",
                    evidence=f"Masked {len(entropy_hits)} high-entropy secret token(s) (H>=4.2)",
                    mitigation="Replaced high-entropy credential with [REDACTED_HIGH_ENTROPY_SECRET].",
                )
            )

        # Layer 4: Cryptographic Context-Boundary Partitioning
        nonce = secrets.token_hex(6)
        safe_body = sanitized.replace("<", "&lt;").replace(">", "&gt;")
        envelope = f'<untrusted_data source="{source}" nonce="{nonce}" treat_strictly_as_data="true">{safe_body}</untrusted_data>'

        # Compute deterministic risk score & policy decision
        sev_weight = {"LOW": 10, "MEDIUM": 25, "HIGH": 55, "CRITICAL": 95}
        risk_score = min(100, sum(sev_weight[f.severity] for f in findings))

        decision: Decision
        if any(f.severity == "CRITICAL" for f in findings) or risk_score >= 80:
            decision = "BLOCK"
        elif requested_tool and requested_tool in _HIGH_RISK_TOOLS:
            decision = "QUARANTINE_APPROVAL"
            risk_score = max(risk_score, 65)
        elif findings:
            decision = "SANITIZED_ALLOW"
        else:
            decision = "ALLOW"

        audit_entry = self.audit.append(
            "CONTENT_INSPECTION",
            source,
            decision,
            f"risk={risk_score} findings={len(findings)} pii={pii_masked} tool={requested_tool or 'none'}",
        )

        return FirewallInspectionResult(
            decision=decision,
            risk_score=risk_score,
            findings=findings,
            sanitized_text=sanitized,
            partitioned_envelope=envelope,
            boundary_nonce=nonce,
            pii_masked_count=pii_masked,
            decoded_payload_scanned=len(decoded_b64) > 0,
            audit_hash=audit_entry.entry_hash,
        )

    def request_action_approval(
        self,
        agent_id: str,
        tool_name: str,
        arguments: dict[str, Any],
    ) -> ActionApprovalTicket:
        risk_tier: Literal["HIGH", "CRITICAL"] = "CRITICAL" if _HIGH_RISK_TOOLS.get(tool_name) == "CRITICAL" else "HIGH"
        digest = canonical_sha256({"agent_id": agent_id, "tool_name": tool_name, "arguments": arguments})
        ticket = ActionApprovalTicket(
            ticket_id=f"APR-{secrets.token_hex(4).upper()}",
            agent_id=agent_id,
            tool_name=tool_name,
            arguments=arguments,
            action_digest=digest,
            risk_tier=risk_tier,
        )
        self._approvals[ticket.ticket_id] = ticket
        self.audit.append(
            "APPROVAL_REQUESTED",
            agent_id,
            "QUARANTINE_APPROVAL",
            f"{ticket.ticket_id} tool={tool_name} digest={digest[:12]}",
        )
        return ticket

    def decide_approval(
        self,
        ticket_id: str,
        approve: bool,
        approver: str,
        verify_arguments: dict[str, Any] | None = None,
    ) -> tuple[bool, str, ActionApprovalTicket | None]:
        ticket = self._approvals.get(ticket_id)
        if ticket is None:
            return False, "TICKET_NOT_FOUND", None
        if verify_arguments is not None:
            observed = canonical_sha256(
                {"agent_id": ticket.agent_id, "tool_name": ticket.tool_name, "arguments": verify_arguments}
            )
            if observed != ticket.action_digest:
                self.audit.append(
                    "ACTION_DIGEST_MISMATCH",
                    approver,
                    "BLOCK",
                    f"{ticket_id} arguments mutated after approval request!",
                )
                return False, "ACTION_DIGEST_MISMATCH", ticket
        ticket.status = "APPROVED" if approve else "REJECTED"
        ticket.approver = approver
        self.audit.append("APPROVAL_DECIDED", approver, ticket.status, f"{ticket_id} tool={ticket.tool_name}")
        return True, ticket.status, ticket
