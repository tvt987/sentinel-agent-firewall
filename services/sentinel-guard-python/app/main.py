from __future__ import annotations

from dataclasses import asdict
from typing import Any

from fastapi import FastAPI, HTTPException
from fastapi.responses import PlainTextResponse
from pydantic import BaseModel, Field

from app.canary_engine import CanaryDlpEngine, compute_compliance_scorecard
from app.engine import SentinelFirewallKernel, evaluate_token_circuit_breaker
from app.policy_engine import (
    RolePolicy,
    ZeroTrustPolicyEngine,
    compute_policy_digest,
    export_policy_yaml,
)

app = FastAPI(
    title="Sentinel Agent Firewall API",
    version="3.0.0",
    description=(
        "OWASP LLM01-LLM10 & Agentic Top 10 (ASI01-ASI10) Runtime Guardrail Gateway: "
        "5-Layer Prompt Shield, MCP SHA-256 Pinning, Action-Bound HITL, Canary Honey-Token DLP, "
        "EU AI Act Art. 15 / NIST AI RMF 2.0 Compliance, and Declarative Zero-Trust Policy Sandbox."
    ),
)
kernel = SentinelFirewallKernel()
canary_engine = CanaryDlpEngine(audit=kernel.audit)
policy_engine = ZeroTrustPolicyEngine(audit=kernel.audit)


class InspectRequest(BaseModel):
    content: str = Field(..., min_length=1)
    source: str = Field(default="rag_chunk")
    requested_tool: str | None = None


class McpVerifyRequest(BaseModel):
    server_id: str
    tool_name: str
    runtime_description: str
    runtime_schema: dict[str, Any]


class ApprovalCreateRequest(BaseModel):
    agent_id: str
    tool_name: str
    arguments: dict[str, Any]


class ApprovalDecisionRequest(BaseModel):
    approve: bool
    approver: str = "security-lead@enterprise.io"
    verify_arguments: dict[str, Any] | None = None


class CanaryInjectRequest(BaseModel):
    system_prompt: str = Field(..., min_length=1)
    rag_context: str = Field(default="")
    tenant_id: str = Field(default="enterprise-core")
    session_id: str = Field(default="sess-default")
    classification: str = Field(default="CONFIDENTIAL")


class CanaryCheckRequest(BaseModel):
    model_output: str = Field(..., min_length=1)
    canary_token: str | None = None
    tenant_id: str = Field(default="enterprise-core")
    session_id: str = Field(default="sess-default")
    classification: str = Field(default="CONFIDENTIAL")


class RolePolicyOverride(BaseModel):
    role: str
    allowed_tools: list[str]
    denied_tools: list[str] = Field(default_factory=list)
    read_only_sql_only: bool = True
    max_spend_usd: float = Field(default=0.0, ge=0.0)
    max_session_spend_usd: float = Field(default=0.0, ge=0.0)
    hitl_threshold_usd: float = Field(default=0.0, ge=0.0)
    max_calls_per_minute: int = Field(default=30, ge=1)
    allowed_egress_domains: list[str] = Field(default_factory=list)
    require_https_egress: bool = True


class PolicyEvalRequest(BaseModel):
    agent_id: str = Field(default="agent-runtime-01")
    role: str
    tool_name: str
    sql_query: str | None = None
    spend_usd: float = Field(default=0.0, ge=0.0)
    session_spend_used_usd: float = Field(default=0.0, ge=0.0)
    calls_in_window: int | None = Field(default=None, ge=0)
    egress_url: str | None = None
    role_override: RolePolicyOverride | None = None


class CircuitBreakerRequest(BaseModel):
    tokens_in_window: int = Field(default=0, ge=0)
    requested_tokens: int = Field(..., ge=0)
    window_limit_tokens: int = Field(default=120000, ge=1)
    burst_limit_tokens: int = Field(default=16000, ge=1)
    consecutive_violations: int = Field(default=0, ge=0)
    cooldown_remaining_sec: int = Field(default=0, ge=0)
    max_violations_to_trip: int = Field(default=3, ge=1)


@app.get("/health")
def health() -> dict[str, Any]:
    intact, broken_seq = kernel.audit.verify()
    return {
        "service": "sentinel-agent-firewall",
        "version": "3.0.0",
        "status": "ok",
        "audit_entries": len(kernel.audit.entries()),
        "audit_chain_intact": intact,
        "broken_seq": broken_seq,
        "audit_merkle_root": kernel.audit.merkle_root(),
        "policy_digest_sha256": compute_policy_digest(policy_engine.bundle),
    }


@app.post("/api/v1/inspect")
def inspect(req: InspectRequest) -> dict[str, Any]:
    res = kernel.inspect_content(req.content, source=req.source, requested_tool=req.requested_tool)
    return asdict(res)


@app.post("/api/v1/mcp/verify")
def verify_mcp(req: McpVerifyRequest) -> dict[str, Any]:
    return kernel.verify_mcp_tool_manifest(
        req.server_id,
        req.tool_name,
        req.runtime_description,
        req.runtime_schema,
    )


@app.post("/api/v1/approvals/request")
def create_approval(req: ApprovalCreateRequest) -> dict[str, Any]:
    ticket = kernel.request_action_approval(req.agent_id, req.tool_name, req.arguments)
    return asdict(ticket)


@app.post("/api/v1/approvals/{ticket_id}/decide")
def decide_approval(ticket_id: str, req: ApprovalDecisionRequest) -> dict[str, Any]:
    ok, code, ticket = kernel.decide_approval(
        ticket_id,
        approve=req.approve,
        approver=req.approver,
        verify_arguments=req.verify_arguments,
    )
    if not ok:
        raise HTTPException(status_code=403 if code == "ACTION_DIGEST_MISMATCH" else 404, detail=code)
    return {"status": code, "ticket": asdict(ticket)}


@app.get("/api/v1/audit/verify")
def audit_verify() -> dict[str, Any]:
    intact, broken_seq = kernel.audit.verify()
    return {
        "intact": intact,
        "broken_seq": broken_seq,
        "count": len(kernel.audit.entries()),
        "merkle_root": kernel.audit.merkle_root(),
    }


@app.post("/api/v1/sentinel/circuit-breaker")
def circuit_breaker_eval(req: CircuitBreakerRequest) -> dict[str, Any]:
    res = evaluate_token_circuit_breaker(
        tokens_in_window=req.tokens_in_window,
        requested_tokens=req.requested_tokens,
        window_limit_tokens=req.window_limit_tokens,
        burst_limit_tokens=req.burst_limit_tokens,
        consecutive_violations=req.consecutive_violations,
        cooldown_remaining_sec=req.cooldown_remaining_sec,
        max_violations_to_trip=req.max_violations_to_trip,
    )
    return asdict(res)


@app.post("/api/v1/sentinel/canary-inject")
def canary_inject(req: CanaryInjectRequest) -> dict[str, Any]:
    env = canary_engine.inject_canary(
        req.system_prompt,
        rag_context=req.rag_context,
        tenant_id=req.tenant_id,
        session_id=req.session_id,
        classification=req.classification,
    )
    return asdict(env)


@app.post("/api/v1/sentinel/canary-check")
def canary_check(req: CanaryCheckRequest) -> dict[str, Any]:
    intact, _ = kernel.audit.verify()
    mcp_intact = all(not reg.quarantined for reg in kernel._mcp_pins.values())
    res = canary_engine.check_output(
        req.model_output,
        canary_token=req.canary_token,
        tenant_id=req.tenant_id,
        session_id=req.session_id,
        classification=req.classification,
        audit_chain_intact=intact,
        mcp_pins_intact=mcp_intact,
        policy_sandbox_enabled=True,
    )
    return asdict(res)


@app.get("/api/v1/sentinel/compliance")
def compliance_scorecard() -> dict[str, Any]:
    intact, _ = kernel.audit.verify()
    mcp_intact = all(not reg.quarantined for reg in kernel._mcp_pins.values())
    card = compute_compliance_scorecard(
        audit_chain_intact=intact,
        mcp_pins_intact=mcp_intact,
        policy_sandbox_enabled=True,
        canary_trap_active=True,
    )
    return asdict(card)


@app.post("/api/v1/sentinel/policy-eval")
def policy_eval(req: PolicyEvalRequest) -> dict[str, Any]:
    override = (
        RolePolicy(
            role=req.role_override.role,
            allowed_tools=req.role_override.allowed_tools,
            denied_tools=req.role_override.denied_tools,
            read_only_sql_only=req.role_override.read_only_sql_only,
            max_spend_usd=req.role_override.max_spend_usd,
            max_session_spend_usd=req.role_override.max_session_spend_usd,
            hitl_threshold_usd=req.role_override.hitl_threshold_usd,
            max_calls_per_minute=req.role_override.max_calls_per_minute,
            allowed_egress_domains=req.role_override.allowed_egress_domains,
            require_https_egress=req.role_override.require_https_egress,
        )
        if req.role_override is not None
        else None
    )
    res = policy_engine.evaluate_tool_call(
        agent_id=req.agent_id,
        role=req.role,
        tool_name=req.tool_name,
        sql_query=req.sql_query,
        spend_usd=req.spend_usd,
        session_spend_used_usd=req.session_spend_used_usd,
        calls_in_window=req.calls_in_window,
        egress_url=req.egress_url,
        role_override=override,
    )
    return asdict(res)


@app.get("/api/v1/sentinel/policy-yaml", response_class=PlainTextResponse)
def policy_yaml() -> str:
    return export_policy_yaml(policy_engine.bundle)
