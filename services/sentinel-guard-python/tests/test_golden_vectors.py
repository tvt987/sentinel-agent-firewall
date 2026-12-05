import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.canary_engine import compute_compliance_scorecard, derive_canary_token
from app.engine import (
    GENESIS_HASH,
    SentinelFirewallKernel,
    build_merkle_inclusion_proof,
    canonical_sha256,
    compute_audit_entry_hash,
    compute_audit_merkle_root,
    compute_shannon_entropy,
    evaluate_token_circuit_breaker,
    is_high_entropy_secret,
    verify_merkle_inclusion_proof,
)
from app.main import app
from app.policy_engine import ZeroTrustPolicyEngine, build_default_policy_bundle, compute_policy_digest

VECTORS_PATH = Path(__file__).resolve().parents[3] / "tests" / "golden_vectors.json"
VECTORS = json.loads(VECTORS_PATH.read_text(encoding="utf-8"))


def _resolve_content(vec: dict) -> str:
    if "contentParts" in vec:
        return "".join(vec["contentParts"])
    return vec["content"]


def test_golden_canonical_digests_and_policy_hash():
    cd = VECTORS["canonicalDigests"]
    assert canonical_sha256(cd["actionPayload"]) == cd["expectedActionDigest"]
    assert compute_policy_digest(build_default_policy_bundle()) == cd["expectedDefaultPolicyDigest"]
    mcp_hash = canonical_sha256(cd["mcpManifestPayload"])
    assert len(mcp_hash) == 64
    if "expectedMcpDigest" in cd:
        assert mcp_hash == cd["expectedMcpDigest"]


@pytest.mark.parametrize("vec", VECTORS["inspectionVectors"], ids=lambda v: v["id"])
def test_golden_inspection_vector_parity(vec):
    k = SentinelFirewallKernel()
    res = k.inspect_content(
        _resolve_content(vec),
        source=vec["source"],
        requested_tool=vec["requestedTool"],
    )
    assert res.decision == vec["expectedDecision"]
    assert res.risk_score == vec["expectedRiskScore"]
    assert res.pii_masked_count == vec["expectedPiiMaskedCount"]
    assert res.decoded_payload_scanned is vec["expectedDecodedBase64"]
    assert [f.rule_id for f in res.findings] == vec["expectedRuleIds"]
    assert res.sanitized_text == vec["expectedSanitizedText"]
    for escaped in vec["expectedEscapedContains"]:
        assert escaped in res.partitioned_envelope


@pytest.mark.parametrize("vec", VECTORS["entropySecretVectors"], ids=lambda v: v["id"])
def test_golden_entropy_secret_detector_parity(vec):
    ent = compute_shannon_entropy(vec["token"])
    assert abs(ent - vec["expectedEntropy"]) <= 0.0002
    assert is_high_entropy_secret(vec["token"]) is vec["expectedIsSecret"]


@pytest.mark.parametrize("vec", VECTORS["policyMatrixVectors"], ids=lambda v: v["id"])
def test_golden_policy_matrix_parity(vec):
    eng = ZeroTrustPolicyEngine()
    req = vec["request"]
    res = eng.evaluate_tool_call(
        agent_id=req["agentId"],
        role=req["role"],
        tool_name=req["toolName"],
        sql_query=req.get("sqlQuery"),
        spend_usd=req.get("spendUsd", 0.0),
        session_spend_used_usd=req.get("sessionSpendUsedUsd", 0.0),
        calls_in_window=req.get("callsInWindow", 0),
        egress_url=req.get("egressUrl"),
    )
    assert res.decision == vec["expectedDecision"]
    assert res.allowed is vec["expectedAllowed"]
    assert res.failed_gates == vec["expectedFailedGates"]
    assert res.remaining_rate_budget == vec["expectedRemainingRateBudget"]
    assert res.remaining_session_spend_usd == vec["expectedRemainingSessionSpendUsd"]


@pytest.mark.parametrize("vec", VECTORS["tokenCircuitBreakerVectors"], ids=lambda v: v["id"])
def test_golden_token_circuit_breaker_parity(vec):
    req = vec["request"]
    exp = vec["expected"]
    res = evaluate_token_circuit_breaker(
        tokens_in_window=req["tokensInWindow"],
        requested_tokens=req["requestedTokens"],
        window_limit_tokens=req["windowLimitTokens"],
        burst_limit_tokens=req["burstLimitTokens"],
        consecutive_violations=req["consecutiveViolations"],
        cooldown_remaining_sec=req["cooldownRemainingSec"],
    )
    assert res.state == exp["state"]
    assert res.decision == exp["decision"]
    assert res.allowed is exp["allowed"]
    assert res.projected_tokens == exp["projectedTokens"]
    assert res.remaining_tokens == exp["remainingTokens"]
    assert res.utilization_pct == exp["utilizationPct"]
    assert res.consecutive_violations == exp["consecutiveViolations"]
    assert res.cooldown_remaining_sec == exp["cooldownRemainingSec"]
    assert res.reason == exp["reason"]


def test_golden_canary_and_compliance_parity():
    cc = VECTORS["canaryAndCompliance"]
    assert derive_canary_token(cc["tenantId"], cc["sessionId"], cc["classification"]) == cc["expectedCanaryToken"]
    card = compute_compliance_scorecard()
    assert card.attestation_sha256 == cc["expectedBaselineAttestationSha256"]
    assert card.compliance_grade == cc["expectedBaselineGrade"]
    assert card.eu_ai_act_art15_score == cc["expectedBaselineEuAiActScore"]
    assert card.nist_rmf_2_score == cc["expectedBaselineNistRmfScore"]


def test_golden_merkle_audit_chain_and_inclusion_proofs():
    mc = VECTORS["merkleAuditChain"]
    prev = mc["genesisHash"]
    assert prev == GENESIS_HASH
    hashes = []
    for ev in mc["events"]:
        eh = compute_audit_entry_hash(
            ev["seq"], ev["eventType"], ev["actor"], ev["decision"], ev["summary"], prev, ev["timestamp"]
        )
        if "expectedEntryHash" in ev:
            assert eh == ev["expectedEntryHash"]
        hashes.append(eh)
        prev = eh

    root = compute_audit_merkle_root(hashes)
    assert len(root) == 64
    if "expectedMerkleRoot" in mc:
        assert root == mc["expectedMerkleRoot"]

    for idx, h in enumerate(hashes):
        proof = build_merkle_inclusion_proof(hashes, idx)
        assert verify_merkle_inclusion_proof(h, proof, root) is True

    t_idx = mc["tamperedEntryIndex"]
    t_ev = mc["events"][t_idx]
    t_prev = GENESIS_HASH if t_idx == 0 else hashes[t_idx - 1]
    forged_hash = compute_audit_entry_hash(
        t_ev["seq"], t_ev["eventType"], t_ev["actor"], t_ev["decision"], mc["tamperedSummary"], t_prev, t_ev["timestamp"]
    )
    t_proof = build_merkle_inclusion_proof(hashes, t_idx)
    assert verify_merkle_inclusion_proof(forged_hash, t_proof, root) is False


def test_fastapi_circuit_breaker_and_merkle_root_endpoints():
    client = TestClient(app)
    r_cb = client.post(
        "/api/v1/sentinel/circuit-breaker",
        json={
            "tokens_in_window": 115000,
            "requested_tokens": 8000,
            "window_limit_tokens": 120000,
            "burst_limit_tokens": 16000,
            "consecutive_violations": 2,
            "cooldown_remaining_sec": 0,
        },
    )
    assert r_cb.status_code == 200
    body = r_cb.json()
    assert body["state"] == "OPEN"
    assert body["decision"] == "TRIPPED_OPEN"
    assert body["allowed"] is False

    r_audit = client.get("/api/v1/audit/verify")
    assert r_audit.status_code == 200
    assert len(r_audit.json()["merkle_root"]) == 64

    r_health = client.get("/health")
    assert r_health.status_code == 200
    assert len(r_health.json()["audit_merkle_root"]) == 64
