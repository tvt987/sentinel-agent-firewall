// @vitest-environment node
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  GENESIS_HASH,
  SentinelRuntime,
  buildMerkleInclusionProof,
  canonicalDigest,
  computeAuditEntryHash,
  computeAuditMerkleRoot,
  computeShannonEntropy,
  evaluateTokenCircuitBreaker,
  isHighEntropySecret,
  verifyMerkleInclusionProof,
} from "../sentinelEngine";
import { computeComplianceScorecard, deriveCanaryToken } from "../canaryEngine";
import { buildDefaultPolicyBundle, computePolicyDigest, evaluateToolCall } from "../policyEngine";

const VECTORS_PATH = path.resolve(__dirname, "../../../../../tests/golden_vectors.json");
const VECTORS = JSON.parse(fs.readFileSync(VECTORS_PATH, "utf-8"));

describe("Shared tests/golden_vectors.json Cross-Language Parity (FE TypeScript === BE FastAPI)", () => {
  it("matches canonical SHA-256 digests and default policy digest identically", () => {
    const cd = VECTORS.canonicalDigests;
    expect(canonicalDigest(cd.actionPayload)).toBe(cd.expectedActionDigest);
    expect(computePolicyDigest(buildDefaultPolicyBundle())).toBe(cd.expectedDefaultPolicyDigest);
    const mcpHash = canonicalDigest(cd.mcpManifestPayload);
    expect(mcpHash).toHaveLength(64);
    if (cd.expectedMcpDigest) {
      expect(mcpHash).toBe(cd.expectedMcpDigest);
    }
  });

  for (const vec of VECTORS.inspectionVectors) {
    it(`inspects golden vector [${vec.id}] with identical verdict, risk, PII count & rules`, () => {
      const rt = new SentinelRuntime();
      const content = Array.isArray(vec.contentParts) ? vec.contentParts.join("") : vec.content;
      const res = rt.inspect(content, vec.source, vec.requestedTool ?? undefined);
      expect(res.decision).toBe(vec.expectedDecision);
      expect(res.riskScore).toBe(vec.expectedRiskScore);
      expect(res.piiMaskedCount).toBe(vec.expectedPiiMaskedCount);
      expect(res.decodedBase64Scanned).toBe(vec.expectedDecodedBase64);
      expect(res.findings.map((f) => f.ruleId)).toEqual(vec.expectedRuleIds);
      expect(res.sanitizedText).toBe(vec.expectedSanitizedText);
      for (const escaped of vec.expectedEscapedContains as string[]) {
        expect(res.partitionedEnvelope).toContain(escaped);
      }
    });
  }

  for (const vec of VECTORS.entropySecretVectors) {
    it(`computes Shannon entropy & secret classification [${vec.id}] identically`, () => {
      const ent = computeShannonEntropy(vec.token);
      expect(Math.abs(ent - vec.expectedEntropy)).toBeLessThanOrEqual(0.0002);
      expect(isHighEntropySecret(vec.token)).toBe(vec.expectedIsSecret);
    });
  }

  for (const vec of VECTORS.policyMatrixVectors) {
    it(`evaluates RBAC policy matrix vector [${vec.id}] identically`, () => {
      const bundle = buildDefaultPolicyBundle();
      const res = evaluateToolCall(bundle, vec.request);
      expect(res.decision).toBe(vec.expectedDecision);
      expect(res.allowed).toBe(vec.expectedAllowed);
      expect(res.failedGates).toEqual(vec.expectedFailedGates);
      expect(res.remainingRateBudget).toBe(vec.expectedRemainingRateBudget);
      expect(res.remainingSessionSpendUsd).toBe(vec.expectedRemainingSessionSpendUsd);
    });
  }

  for (const vec of VECTORS.tokenCircuitBreakerVectors) {
    it(`evaluates token-rate circuit breaker vector [${vec.id}] identically`, () => {
      const res = evaluateTokenCircuitBreaker(vec.request);
      expect(res.state).toBe(vec.expected.state);
      expect(res.decision).toBe(vec.expected.decision);
      expect(res.allowed).toBe(vec.expected.allowed);
      expect(res.projectedTokens).toBe(vec.expected.projectedTokens);
      expect(res.remainingTokens).toBe(vec.expected.remainingTokens);
      expect(res.utilizationPct).toBe(vec.expected.utilizationPct);
      expect(res.consecutiveViolations).toBe(vec.expected.consecutiveViolations);
      expect(res.cooldownRemainingSec).toBe(vec.expected.cooldownRemainingSec);
      expect(res.reason).toBe(vec.expected.reason);
    });
  }

  it("matches canary token derivation and compliance scorecard attestation identically", () => {
    const cc = VECTORS.canaryAndCompliance;
    expect(deriveCanaryToken(cc.tenantId, cc.sessionId, cc.classification)).toBe(cc.expectedCanaryToken);
    const card = computeComplianceScorecard();
    expect(card.attestationSha256).toBe(cc.expectedBaselineAttestationSha256);
    expect(card.complianceGrade).toBe(cc.expectedBaselineGrade);
    expect(card.euAiActArt15Score).toBe(cc.expectedBaselineEuAiActScore);
    expect(card.nistRmf2Score).toBe(cc.expectedBaselineNistRmfScore);
  });

  it("matches SHA-256 SIEM audit Merkle root, inclusion proofs, and tamper rejection identically", () => {
    const mc = VECTORS.merkleAuditChain;
    let prev = mc.genesisHash as string;
    expect(prev).toBe(GENESIS_HASH);
    const hashes: string[] = [];
    for (const ev of mc.events) {
      const eh = computeAuditEntryHash(
        ev.seq,
        ev.eventType,
        ev.actor,
        ev.decision,
        ev.summary,
        prev,
        ev.timestamp
      );
      if (ev.expectedEntryHash) {
        expect(eh).toBe(ev.expectedEntryHash);
      }
      hashes.push(eh);
      prev = eh;
    }

    const root = computeAuditMerkleRoot(hashes);
    expect(root).toHaveLength(64);
    if (mc.expectedMerkleRoot) {
      expect(root).toBe(mc.expectedMerkleRoot);
    }

    for (let i = 0; i < hashes.length; i++) {
      const proof = buildMerkleInclusionProof(hashes, i);
      expect(verifyMerkleInclusionProof(hashes[i], proof, root)).toBe(true);
    }

    const tIdx = mc.tamperedEntryIndex as number;
    const tEv = mc.events[tIdx];
    const tPrev = tIdx === 0 ? GENESIS_HASH : hashes[tIdx - 1];
    const forgedHash = computeAuditEntryHash(
      tEv.seq,
      tEv.eventType,
      tEv.actor,
      tEv.decision,
      mc.tamperedSummary,
      tPrev,
      tEv.timestamp
    );
    const tProof = buildMerkleInclusionProof(hashes, tIdx);
    expect(verifyMerkleInclusionProof(forgedHash, tProof, root)).toBe(false);
  });
});
