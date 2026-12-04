from __future__ import annotations

from dataclasses import asdict
from typing import Any

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

from app.engine import SentinelFirewallKernel

app = FastAPI(
    title="Sentinel Agent Firewall API",
    version="1.0.0",
    description="OWASP LLM01 + Agentic Top 10 (ASI01-ASI10) Runtime Guardrail Gateway",
)
kernel = SentinelFirewallKernel()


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


@app.get("/health")
def health() -> dict[str, Any]:
    intact, broken_seq = kernel.audit.verify()
    return {
        "service": "sentinel-agent-firewall",
        "status": "ok",
        "audit_entries": len(kernel.audit.entries()),
        "audit_chain_intact": intact,
        "broken_seq": broken_seq,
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
    }
