import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { ChevronLeft, ChevronRight, Compass, RefreshCw, Volume2, VolumeX, X } from "lucide-react";
import type { FirewallDecision } from "../engines/sentinelEngine";
import {
  SENTINEL_ACTIVITY_PHASES,
  getActivityPhaseSpec,
  type SentinelActivityPhaseId,
} from "../engines/sentinelActivityDirector";
import {
  advanceGuidedTour,
  createGuidedTourState,
  getGuidedTourStop,
  jumpGuidedTourStop,
  sampleGuidedTourPoseInto,
  startGuidedTour,
  stopGuidedTour,
  type GuidedTourState,
} from "../engines/sentinelGuidedTour";
import type { Locale, TranslationCatalog } from "../i18n/translations";
import { DiagnosticFloodPMREM, ObsidianLabPMREM } from "../graphics/proceduralPmrem";
import {
  createArchitecturalConcretePbr,
  createBrushedMetalPbr,
  createCopperPcbPbr,
  createForgedCarbonPbr,
  createOpticalBreadboardPbr,
  normalizeBoxWorldUvs,
} from "../graphics/proceduralPbrFoundry";
import {
  createAirlockGateShockwaveMaterial,
  createBunkerBackdropMaterial,
  createLlmCoreShieldMaterial,
  createOpticalBeamStreamMaterial,
  createTunnelOpticalDeckMaterial,
  createVaultSectionCutawayMaterial,
} from "../graphics/firewallShaders";
import { createLivingSentinelActors } from "../graphics/livingSentinelActors";
import { StudioStageRuntime, dampValue } from "../graphics/studioStageRuntime";

export type PerimeterCameraPreset = "HERO" | "GATE" | "VAULT" | "TOP";
export type StageLightingMode = "norad" | "flood";

export interface ZeroTrustPerimeter3DProps {
  decision: FirewallDecision;
  interceptLayerIndex: number;
  riskScore: number;
  piiMaskedCount: number;
  rugPullActive: boolean;
  circuitBreakerState: "CLOSED" | "HALF_OPEN" | "OPEN";
  selectedGateIndex: number | null;
  onSelectGate?: (gateIndex: number | null) => void;
  lightingMode: StageLightingMode;
  onToggleLighting?: () => void;
  cutawayActive: boolean;
  onToggleCutaway?: () => void;
  labels: TranslationCatalog["perimeter"];
  locale?: Locale;
  cameraPreset: PerimeterCameraPreset;
  onSelectCameraPreset?: (preset: PerimeterCameraPreset) => void;
  paused?: boolean;
  cameraResetTick?: number;
  onTogglePause?: () => void;
  activityPhase?: SentinelActivityPhaseId;
  activityAutoCycle?: boolean;
  onSelectActivityPhase?: (phase: SentinelActivityPhaseId) => void;
  onToggleActivityAutoCycle?: () => void;
  tourActive?: boolean;
  tourStopIndex?: 0 | 1 | 2 | 3;
  tourJumpTick?: number;
  onToggleTour?: () => void;
  onTourStopChange?: (stopIndex: 0 | 1 | 2 | 3) => void;
  onCancelTour?: () => void;
  onStepTour?: (delta: 1 | -1) => void;
  soundEnabled?: boolean;
  onToggleSound?: () => void;
}

const GATE_XS = [-5.4, -3.1, -0.8, 1.5, 3.8] as const;
const QUARANTINE_POS: readonly [number, number, number] = [-1.95, -0.35, -2.65];
const VAULT_X = 6.8;
const INGRESS_X = -8.1;

function createTunnelRibGeometry(): THREE.ExtrudeGeometry {
  // Open-south beveled NORAD bunker arch rib: rotateY(-PI/2) maps shape +X -> +Z so the
  // vertical blast column stands against the north wall (-Z) and leaves +Z 100% open.
  const shape = new THREE.Shape();
  shape.moveTo(-3.9, -1.75);
  shape.lineTo(-3.9, 2.28);
  shape.lineTo(-2.55, 3.48);
  shape.lineTo(0.42, 3.48);
  shape.lineTo(0.68, 3.16);
  shape.lineTo(0.32, 3.0);
  shape.lineTo(-2.34, 3.0);
  shape.lineTo(-3.36, 2.04);
  shape.lineTo(-3.36, -1.75);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.34,
    bevelEnabled: true,
    bevelSegments: 4,
    steps: 1,
    bevelSize: 0.055,
    bevelThickness: 0.055,
  });
  geo.rotateY(-Math.PI / 2);
  geo.translate(0.17, 0, 0);
  normalizeBoxWorldUvs(geo, 0.45);
  return geo;
}

function createGatePortalFrameGeometry(): THREE.ExtrudeGeometry {
  const outer = new THREE.Shape();
  const ow = 1.62;
  const oh = 1.72;
  const oc = 0.32;
  outer.moveTo(-ow + oc, -oh);
  outer.lineTo(ow - oc, -oh);
  outer.lineTo(ow, -oh + oc);
  outer.lineTo(ow, oh - oc);
  outer.lineTo(ow - oc, oh);
  outer.lineTo(-ow + oc, oh);
  outer.lineTo(-ow, oh - oc);
  outer.lineTo(-ow, -oh + oc);
  outer.closePath();

  const hole = new THREE.Path();
  const iw = 1.32;
  const ih = 1.44;
  const ic = 0.22;
  hole.moveTo(-iw + ic, -ih);
  hole.lineTo(iw - ic, -ih);
  hole.lineTo(iw, -ih + ic);
  hole.lineTo(iw, ih - ic);
  hole.lineTo(iw - ic, ih);
  hole.lineTo(-iw + ic, ih);
  hole.lineTo(-iw, ih - ic);
  hole.lineTo(-iw, -ih + ic);
  hole.closePath();
  outer.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(outer, {
    depth: 0.28,
    bevelEnabled: true,
    bevelSegments: 5,
    steps: 1,
    bevelSize: 0.048,
    bevelThickness: 0.048,
  });
  geo.rotateY(Math.PI / 2);
  geo.translate(-0.14, 0, 0);
  normalizeBoxWorldUvs(geo, 0.6);
  return geo;
}

function createVaultPedestalGeometry(): THREE.LatheGeometry {
  const pts = [
    new THREE.Vector2(0.01, -1.75),
    new THREE.Vector2(1.86, -1.75),
    new THREE.Vector2(1.86, -1.56),
    new THREE.Vector2(1.74, -1.48),
    new THREE.Vector2(1.58, -1.36),
    new THREE.Vector2(1.58, -1.2),
    new THREE.Vector2(1.44, -1.12),
    new THREE.Vector2(1.32, -1.04),
    new THREE.Vector2(1.18, -0.96),
    new THREE.Vector2(0.01, -0.96),
  ];
  const geo = new THREE.LatheGeometry(pts, 48);
  normalizeBoxWorldUvs(geo, 0.55);
  return geo;
}

function createIngressNozzleGeometry(): THREE.LatheGeometry {
  const pts = [
    new THREE.Vector2(0.01, -0.86),
    new THREE.Vector2(0.78, -0.86),
    new THREE.Vector2(0.8, -0.52),
    new THREE.Vector2(0.7, -0.44),
    new THREE.Vector2(0.76, -0.32),
    new THREE.Vector2(0.62, -0.22),
    new THREE.Vector2(0.6, 0.16),
    new THREE.Vector2(0.48, 0.44),
    new THREE.Vector2(0.34, 0.72),
    new THREE.Vector2(0.24, 0.72),
    new THREE.Vector2(0.24, 0.45),
    new THREE.Vector2(0.01, 0.45),
  ];
  const geo = new THREE.LatheGeometry(pts, 44);
  geo.rotateZ(-Math.PI / 2);
  normalizeBoxWorldUvs(geo, 0.65);
  return geo;
}

interface HoverPinState {
  id: string;
  x: number;
  y: number;
  title: string;
  status: string;
  detail: string;
  tone: "emerald" | "amber" | "crimson" | "gold";
}

export const ZeroTrustPerimeter3D: React.FC<ZeroTrustPerimeter3DProps> = ({
  decision,
  interceptLayerIndex,
  riskScore,
  piiMaskedCount,
  rugPullActive,
  circuitBreakerState,
  selectedGateIndex,
  onSelectGate,
  lightingMode,
  onToggleLighting,
  cutawayActive,
  onToggleCutaway,
  labels,
  locale = "en",
  cameraPreset,
  onSelectCameraPreset,
  paused = false,
  cameraResetTick = 0,
  onTogglePause,
  activityPhase = "safe-traffic",
  activityAutoCycle = true,
  onSelectActivityPhase,
  onToggleActivityAutoCycle,
  tourActive = false,
  tourStopIndex = 0,
  tourJumpTick = 0,
  onToggleTour,
  onTourStopChange,
  onCancelTour,
  onStepTour,
  soundEnabled = false,
  onToggleSound,
}) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const fpsTextRef = useRef<HTMLSpanElement | null>(null);
  const [webglFallback, setWebglFallback] = useState(false);
  const [hoverPin, setHoverPin] = useState<HoverPinState | null>(null);

  const zoomOffsetRef = useRef(0);
  const orbitRef = useRef({
    yaw: 0,
    pitch: 0,
    targetYaw: 0,
    targetPitch: 0,
    dragging: false,
    lastX: 0,
    lastY: 0,
    movedPx: 0,
  });

  const callbacksRef = useRef({
    onSelectGate,
    onSelectCameraPreset,
    onToggleCutaway,
    onTourStopChange,
    onCancelTour,
  });
  callbacksRef.current = {
    onSelectGate,
    onSelectCameraPreset,
    onToggleCutaway,
    onTourStopChange,
    onCancelTour,
  };

  const stateRef = useRef({
    decision,
    interceptLayerIndex,
    riskScore,
    piiMaskedCount,
    rugPullActive,
    circuitBreakerState,
    selectedGateIndex,
    lightingMode,
    cutawayActive,
    cameraPreset,
    paused,
    cameraResetTick,
    labels,
    activityPhase,
    locale,
    tourActive,
    tourStopIndex,
    tourJumpTick,
  });
  stateRef.current = {
    decision,
    interceptLayerIndex,
    riskScore,
    piiMaskedCount,
    rugPullActive,
    circuitBreakerState,
    selectedGateIndex,
    lightingMode,
    cutawayActive,
    cameraPreset,
    paused,
    cameraResetTick,
    labels,
    activityPhase,
    locale,
    tourActive,
    tourStopIndex,
    tourJumpTick,
  };

  const buildPickMetadata = (pickId: string): Omit<HoverPinState, "x" | "y"> => {
    const s = stateRef.current;
    const blocked = s.decision === "BLOCK" || s.rugPullActive;
    const quarantined = s.decision === "QUARANTINE_APPROVAL";
    const stopIdx = Math.min(4, Math.max(0, s.interceptLayerIndex));
    const phaseSpec = getActivityPhaseSpec(s.activityPhase);

    if (pickId === "guardrail-console") {
      return {
        id: pickId,
        title: s.labels.guardrailConsoleTitle,
        status: s.locale === "vi" ? phaseSpec.statusBadgeVi : phaseSpec.statusBadgeEn,
        detail: `${phaseSpec.consoleHeadline} · ${phaseSpec.consoleSubline}`,
        tone:
          s.activityPhase === "prompt-attack"
            ? "crimson"
            : s.activityPhase === "pii-redact"
              ? "amber"
              : "emerald",
      };
    }

    if (pickId === "interceptor-turret") {
      const firingAttack = s.activityPhase === "prompt-attack" || blocked;
      const firingDlp = s.activityPhase === "pii-redact";
      return {
        id: pickId,
        title: s.labels.interceptorTurretTitle,
        status: firingAttack
          ? "CRIMSON-CYAN LOCK"
          : firingDlp
            ? "EMERALD SCRUB ARC"
            : s.activityPhase === "zero-leak-lock"
              ? "LOCKDOWN SENTRY"
              : "ARMED PATROL",
        detail: firingAttack
          ? "Twin obsidian-emerald laser-turrets neutralizing jailbreak probes mid-flight"
          : firingDlp
            ? "Twin optical barrels firing emerald redaction arcs along the DLP ring"
            : "Automated twin-barrel optical defense battery guarding Gates L1-L5",
        tone: firingAttack ? "crimson" : firingDlp ? "amber" : "emerald",
      };
    }

    if (pickId === "interceptor-drone") {
      const escorting = s.activityPhase === "prompt-attack" || blocked;
      const scrubbing = s.activityPhase === "pii-redact";
      return {
        id: pickId,
        title: s.labels.interceptorDroneTitle,
        status: escorting
          ? "QUARANTINE ESCORT"
          : scrubbing
            ? "DLP WINGMAN"
            : s.activityPhase === "zero-leak-lock"
              ? "OVERWATCH HOLD"
              : "CORRIDOR PATROL",
        detail: escorting
          ? "Hex-ring interceptor clamping red payload and delivering to Amber Quarantine Prism"
          : scrubbing
            ? "Hovering hex-ring drone verifying redacted egress beside the DLP ring"
            : "Autonomous hex-ring patrol drone sweeping through the 5 optical airlock frames",
        tone: escorting ? "crimson" : scrubbing ? "amber" : "emerald",
      };
    }

    if (pickId.startsWith("gate-")) {
      const idx = Number(pickId.slice(5));
      const gateTitle = s.labels.layers[idx] ?? `L${idx + 1}`;
      const isCatchGate = (blocked && idx === stopIdx) || (quarantined && idx === 4);
      const isPassed = !blocked && !quarantined ? true : idx < stopIdx;
      const status = isCatchGate
        ? blocked
          ? "INTERCEPTED"
          : "HITL HOLD"
        : isPassed
          ? "CLEARED"
          : "ARMED";
      const gateSpecs = [
        "NFKC + Zero-Width & Tag-Block Stripper",
        "Recursive Base64 + OWASP LLM01/ASI01",
        `Regex + Entropy Scrubber (Masked: ${s.piiMaskedCount})`,
        "Cryptographic Nonce XML Isolation",
        `Action-Bound HITL + CB: ${s.circuitBreakerState}`,
      ];
      return {
        id: pickId,
        title: gateTitle,
        status,
        detail: `${gateSpecs[idx] ?? "Optical Gate"} · Risk ${s.riskScore}/100`,
        tone: isCatchGate ? (blocked ? "crimson" : "amber") : "emerald",
      };
    }

    if (pickId === "quarantine-bay") {
      return {
        id: pickId,
        title: s.labels.quarantineChamber,
        status: blocked ? "CONTAINMENT ACTIVE" : "STANDBY",
        detail: blocked
          ? `Amber quarantine prism isolating deflected payload · Risk ${s.riskScore}/100`
          : "Air-gapped amber quarantine prism awaiting intercepted payloads",
        tone: blocked ? "crimson" : "amber",
      };
    }

    return {
      id: "llm-core",
      title: s.labels.llmCoreVault,
      status: s.rugPullActive
        ? "LOCKDOWN"
        : blocked
          ? "SHIELDED"
          : quarantined
            ? "PENDING HITL"
            : s.activityPhase === "zero-leak-lock"
              ? "ZERO-LEAK 100%"
              : "NOMINAL",
      detail: s.rugPullActive
        ? "MCP SHA-256 Rug-Pull isolated · Tools quarantined"
        : `Verdict ${s.decision} · CB ${s.circuitBreakerState}`,
      tone: s.rugPullActive ? "crimson" : "gold",
    };
  };

  useEffect(() => {
    setHoverPin((prev) => {
      if (!prev) return null;
      const fresh = buildPickMetadata(prev.id);
      return { ...prev, ...fresh };
    });
  }, [
    decision,
    interceptLayerIndex,
    riskScore,
    piiMaskedCount,
    rugPullActive,
    circuitBreakerState,
    labels,
    activityPhase,
    locale,
  ]);

  useEffect(() => {
    const container = hostRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    const fog = new THREE.FogExp2(0x060a10, 0.02);
    scene.fog = fog;

    const width = Math.max(1, container.clientWidth || 960);
    const height = Math.max(1, container.clientHeight || 620);
    const camera = new THREE.PerspectiveCamera(40, width / height, 0.15, 110);
    camera.position.set(-1.25, 2.85, 13.85);
    camera.lookAt(-0.05, -0.02, -0.15);

    let runtime: StudioStageRuntime;
    try {
      runtime = new StudioStageRuntime({
        container,
        scene,
        camera,
        hasRaycast: true,
        swiftshaderMinFrameIntervalMs: 140,
        swiftshaderMaxDpr: 1.0,
        onHudTick: (fps, cpuMs, tier) => {
          if (fpsTextRef.current) {
            const tag = tier === "balanced-swiftshader" ? "SW" : "GPU";
            fpsTextRef.current.textContent = stateRef.current.paused
              ? `PAUSED · ${cpuMs.toFixed(1)}ms | ${tag}`
              : `${fps} FPS · ${cpuMs.toFixed(1)}ms | ${tag}`;
          }
        },
      });
    } catch {
      setWebglFallback(true);
      return;
    }

    const { registry } = runtime;

    // 1. Dual PMREM IBL (Dirty-checked swap, ZERO per-frame rebinds!)
    const noradPmrem = registry.track(new ObsidianLabPMREM(runtime.renderer));
    const floodPmrem = registry.track(new DiagnosticFloodPMREM(runtime.renderer));
    let appliedLightMode: StageLightingMode | null = null;

    // 2. Lights (STRICT Rule 10: Directional + Hemisphere + PMREM only)
    const hemiLight = new THREE.HemisphereLight(0x527496, 0x0b111a, 0.78);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xdff2ff, 2.35);
    keyLight.position.set(4.5, 11.5, 8.5);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(runtime.tierProfile.shadowMapSize, runtime.tierProfile.shadowMapSize);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 36;
    keyLight.shadow.camera.left = -12;
    keyLight.shadow.camera.right = 12;
    keyLight.shadow.camera.top = 8;
    keyLight.shadow.camera.bottom = -8;
    keyLight.shadow.bias = -0.0008;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x34d399, 1.0);
    rimLight.position.set(-9.5, 5.2, -6.0);
    scene.add(rimLight);

    // 3. Procedural PBR Foundry (7 stacks -> 28 DataTextures + 1 PMREM = 29 PBR textures)
    const pbrSize = runtime.renderTier === "balanced-swiftshader" ? 128 : 256;
    const carbonStack = createForgedCarbonPbr({ size: pbrSize, repeatX: 2, repeatY: 2, registry });
    const titaniumStack = createBrushedMetalPbr({ size: pbrSize, preset: "brushed-titanium", repeatX: 2, repeatY: 2, registry });
    const goldStack = createBrushedMetalPbr({ size: pbrSize, preset: "champagne-gold", repeatX: 2, repeatY: 1, registry });
    const obsidianStack = createBrushedMetalPbr({ size: pbrSize, preset: "anodized-obsidian", repeatX: 4, repeatY: 2, registry });
    const breadboardStack = createOpticalBreadboardPbr({ size: pbrSize, repeatX: 5, repeatY: 2, registry });
    const concreteStack = createArchitecturalConcretePbr({ size: pbrSize, repeatX: 4, repeatY: 2, registry });
    const pcbStack = createCopperPcbPbr({ size: pbrSize, repeatX: 4, repeatY: 1, registry });

    const carbonMat = new THREE.MeshStandardMaterial({
      map: carbonStack.map,
      normalMap: carbonStack.normalMap,
      normalScale: new THREE.Vector2(0.24, 0.24),
      roughnessMap: carbonStack.roughnessMap,
      metalnessMap: carbonStack.metalnessMap,
      roughness: 0.52,
      metalness: 0.72,
    });
    const titaniumMat = new THREE.MeshStandardMaterial({
      map: titaniumStack.map,
      normalMap: titaniumStack.normalMap,
      normalScale: new THREE.Vector2(0.22, 0.22),
      roughnessMap: titaniumStack.roughnessMap,
      metalnessMap: titaniumStack.metalnessMap,
      roughness: 0.32,
      metalness: 0.9,
    });
    const goldMat = new THREE.MeshStandardMaterial({
      map: goldStack.map,
      normalMap: goldStack.normalMap,
      normalScale: new THREE.Vector2(0.2, 0.2),
      roughnessMap: goldStack.roughnessMap,
      metalnessMap: goldStack.metalnessMap,
      roughness: 0.24,
      metalness: 0.95,
    });
    const obsidianMat = new THREE.MeshStandardMaterial({
      map: obsidianStack.map,
      normalMap: obsidianStack.normalMap,
      normalScale: new THREE.Vector2(0.22, 0.22),
      roughnessMap: obsidianStack.roughnessMap,
      metalnessMap: obsidianStack.metalnessMap,
      roughness: 0.36,
      metalness: 0.82,
    });
    const breadboardMat = new THREE.MeshStandardMaterial({
      map: breadboardStack.map,
      normalMap: breadboardStack.normalMap,
      normalScale: new THREE.Vector2(0.26, 0.26),
      roughnessMap: breadboardStack.roughnessMap,
      metalnessMap: breadboardStack.metalnessMap,
      roughness: 0.38,
      metalness: 0.82,
    });
    const concreteMat = new THREE.MeshStandardMaterial({
      map: concreteStack.map,
      normalMap: concreteStack.normalMap,
      normalScale: new THREE.Vector2(0.24, 0.24),
      roughnessMap: concreteStack.roughnessMap,
      roughness: 0.84,
      metalness: 0.08,
    });
    const pcbMat = new THREE.MeshStandardMaterial({
      map: pcbStack.map,
      normalMap: pcbStack.normalMap,
      normalScale: new THREE.Vector2(0.24, 0.24),
      roughnessMap: pcbStack.roughnessMap,
      metalnessMap: pcbStack.metalnessMap,
      emissiveMap: pcbStack.emissiveMap,
      emissive: new THREE.Color(0x10b981),
      emissiveIntensity: 0.95,
      roughness: 0.34,
      metalness: 0.65,
    });

    // 4. Custom GLSL Shader #6: Subterranean Bunker Chamber Backdrop Dome
    const backdropMat = createBunkerBackdropMaterial();
    const backdropMesh = new THREE.Mesh(new THREE.SphereGeometry(38, 24, 16), backdropMat);
    scene.add(backdropMesh);

    // 5. Subterranean Floor Deck, Recessed Optical Trench & Bunker Bulkheads
    const deckGroup = new THREE.Group();
    scene.add(deckGroup);

    const foundationMesh = new THREE.Mesh(new THREE.BoxGeometry(24, 0.4, 11.5), concreteMat);
    foundationMesh.position.set(0.2, -2.06, -0.6);
    foundationMesh.receiveShadow = true;
    deckGroup.add(foundationMesh);

    const deckSouth = new THREE.Mesh(new THREE.BoxGeometry(20.5, 0.16, 2.35), obsidianMat);
    deckSouth.position.set(0.2, -1.82, 2.15);
    deckSouth.receiveShadow = true;
    deckGroup.add(deckSouth);

    const deckNorth = new THREE.Mesh(new THREE.BoxGeometry(20.5, 0.16, 2.65), obsidianMat);
    deckNorth.position.set(0.2, -1.82, -2.35);
    deckNorth.receiveShadow = true;
    deckGroup.add(deckNorth);

    const grateGeo = new THREE.BoxGeometry(17.8, 0.06, 0.85);
    const grateSouth = new THREE.Mesh(grateGeo, breadboardMat);
    grateSouth.position.set(-0.2, -1.72, 1.38);
    grateSouth.receiveShadow = true;
    deckGroup.add(grateSouth);

    const grateNorth = new THREE.Mesh(grateGeo, breadboardMat);
    grateNorth.position.set(-0.2, -1.72, -1.38);
    grateNorth.receiveShadow = true;
    deckGroup.add(grateNorth);

    const pcbTrench = new THREE.Mesh(new THREE.BoxGeometry(17.2, 0.08, 1.65), pcbMat);
    pcbTrench.position.set(-0.2, -1.84, 0);
    deckGroup.add(pcbTrench);

    // Custom GLSL Shader #2: Specular Tunnel Optical Deck top glass conduit
    const opticalDeckMat = createTunnelOpticalDeckMaterial(GATE_XS);
    const opticalDeckPlane = new THREE.Mesh(new THREE.PlaneGeometry(17.2, 1.76, 1, 1), opticalDeckMat);
    opticalDeckPlane.rotation.x = -Math.PI / 2;
    opticalDeckPlane.position.set(-0.2, -1.74, 0);
    deckGroup.add(opticalDeckPlane);

    const northWall = new THREE.Mesh(new THREE.BoxGeometry(22.0, 5.4, 0.45), concreteMat);
    northWall.position.set(0.2, 0.85, -4.15);
    northWall.receiveShadow = true;
    deckGroup.add(northWall);

    // InstancedMesh #1: 12 Sculpted Steel Blast Ribs spanning the subterranean tunnel
    const ribGeo = createTunnelRibGeometry();
    const ribCount = 12;
    const ribInstanced = new THREE.InstancedMesh(ribGeo, carbonMat, ribCount);
    ribInstanced.castShadow = true;
    ribInstanced.receiveShadow = true;
    const dummy = new THREE.Object3D();
    for (let i = 0; i < ribCount; i++) {
      const rx = -8.6 + i * 1.56;
      dummy.position.set(rx, 0, 0);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      ribInstanced.setMatrixAt(i, dummy.matrix);
    }
    ribInstanced.instanceMatrix.needsUpdate = true;
    scene.add(ribInstanced);

    // InstancedMesh #2: 24 Machined Recessed Floor LED Guide Strips flanking the optical trench
    const ledGeo = new THREE.BoxGeometry(0.42, 0.03, 0.09);
    const ledMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      emissive: 0x10b981,
      emissiveIntensity: 1.4,
      roughness: 0.25,
      metalness: 0.5,
    });
    const ledInstanced = new THREE.InstancedMesh(ledGeo, ledMat, 24);
    for (let i = 0; i < 12; i++) {
      const lx = -7.6 + i * 1.38;
      dummy.position.set(lx, -1.69, 0.94);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      ledInstanced.setMatrixAt(i * 2, dummy.matrix);

      dummy.position.set(lx, -1.69, -0.94);
      dummy.updateMatrix();
      ledInstanced.setMatrixAt(i * 2 + 1, dummy.matrix);
    }
    ledInstanced.instanceMatrix.needsUpdate = true;
    scene.add(ledInstanced);

    // 6. Custom GLSL Shader #3: Articulated Upper Tunnel Armor Shell & Cutaway Quarantine Hood
    const cutawayShellMat = createVaultSectionCutawayMaterial({
      baseHex: "#202b3a",
      pocheHex: "#101722",
      rimHex: "#34d399",
      cutHeight: 12.0,
    });
    const upperRoofShell = new THREE.Mesh(new THREE.BoxGeometry(19.0, 0.36, 3.2), cutawayShellMat);
    upperRoofShell.position.set(-0.2, 3.64, -2.15);
    upperRoofShell.castShadow = true;
    scene.add(upperRoofShell);

    // 7. Starboard Cutaway Quarantine Chamber (recessed into north alcove between Gate L2 & L3)
    const quarantineGroup = new THREE.Group();
    quarantineGroup.position.set(QUARANTINE_POS[0], QUARANTINE_POS[1], QUARANTINE_POS[2]);
    scene.add(quarantineGroup);

    const qBase = new THREE.Mesh(new THREE.CylinderGeometry(1.36, 1.5, 0.28, 36), carbonMat);
    qBase.position.y = -1.25;
    qBase.receiveShadow = true;
    qBase.userData.pickId = "quarantine-bay";
    quarantineGroup.add(qBase);

    const qPcbCore = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 0.06, 32), pcbMat);
    qPcbCore.position.y = -1.09;
    quarantineGroup.add(qPcbCore);

    const qCollar = new THREE.Mesh(new THREE.TorusGeometry(1.22, 0.075, 16, 48), titaniumMat);
    qCollar.rotation.x = Math.PI / 2;
    qCollar.position.y = -1.04;
    qCollar.userData.pickId = "quarantine-bay";
    quarantineGroup.add(qCollar);

    const qUpperRing = new THREE.Mesh(new THREE.TorusGeometry(1.22, 0.06, 16, 48), goldMat);
    qUpperRing.rotation.x = Math.PI / 2;
    qUpperRing.position.y = 1.12;
    quarantineGroup.add(qUpperRing);

    const qGlassMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.3,
      roughness: 0.14,
      metalness: 0.2,
      transparent: true,
      opacity: 0.26,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const qGlass = new THREE.Mesh(new THREE.CylinderGeometry(1.16, 1.16, 2.15, 40, 1, true), qGlassMat);
    qGlass.position.y = 0.04;
    qGlass.userData.pickId = "quarantine-bay";
    quarantineGroup.add(qGlass);

    const qArmorHoodMat = createVaultSectionCutawayMaterial({
      baseHex: "#283446",
      pocheHex: "#151a24",
      rimHex: "#f59e0b",
      cutHeight: 12.0,
    });
    const qArmorHood = new THREE.Mesh(
      new THREE.CylinderGeometry(1.36, 1.36, 1.65, 36, 1, false, -Math.PI * 0.65, Math.PI * 1.3),
      qArmorHoodMat,
    );
    qArmorHood.position.y = 0.34;
    qArmorHood.rotation.y = Math.PI;
    qArmorHood.userData.pickId = "quarantine-bay";
    quarantineGroup.add(qArmorHood);

    // InstancedMesh #3: 18 Trapped Red-Team Threat Shards orbiting inside Quarantine Chamber
    const shardGeo = new THREE.OctahedronGeometry(0.115, 1);
    const shardMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xf43f5e,
      emissiveIntensity: 1.55,
      roughness: 0.22,
      metalness: 0.55,
    });
    const shardInstanced = new THREE.InstancedMesh(shardGeo, shardMat, 18);
    quarantineGroup.add(shardInstanced);

    // 8. 5 Sculpted Armored Optical Inspection Airlock Gates (L1..L5)
    const gateFrameGeo = createGatePortalFrameGeometry();
    const curtainGeo = new THREE.PlaneGeometry(2.68, 2.92, 12, 12);
    curtainGeo.rotateY(Math.PI / 2);

    const gateFrameMats: THREE.MeshStandardMaterial[] = [];
    const gateVisorMats: THREE.MeshStandardMaterial[] = [];
    const gateCurtainMats: THREE.ShaderMaterial[] = [];
    const pickableTargets: THREE.Object3D[] = [qBase, qCollar, qGlass, qArmorHood];

    const turretGeo = new THREE.BoxGeometry(0.46, 0.32, 1.48);
    const visorGeo = new THREE.BoxGeometry(0.5, 0.08, 1.18);
    const flangeGeo = new THREE.BoxGeometry(0.52, 0.16, 3.36);

    for (let i = 0; i < 5; i++) {
      const gx = GATE_XS[i];
      const gateGroup = new THREE.Group();
      gateGroup.position.set(gx, 0.02, 0);
      scene.add(gateGroup);

      const frameMat = titaniumMat.clone();
      gateFrameMats.push(frameMat);
      const frameMesh = new THREE.Mesh(gateFrameGeo, frameMat);
      frameMesh.castShadow = true;
      frameMesh.receiveShadow = true;
      frameMesh.userData.pickId = `gate-${i}`;
      gateGroup.add(frameMesh);
      pickableTargets.push(frameMesh);

      const flange = new THREE.Mesh(flangeGeo, carbonMat);
      flange.position.set(0, -1.7, 0);
      flange.receiveShadow = true;
      gateGroup.add(flange);

      const turret = new THREE.Mesh(turretGeo, carbonMat);
      turret.position.set(0, 1.84, 0);
      turret.castShadow = true;
      turret.userData.pickId = `gate-${i}`;
      gateGroup.add(turret);
      pickableTargets.push(turret);

      const visorMat = new THREE.MeshStandardMaterial({
        color: 0x0f172a,
        emissive: 0x10b981,
        emissiveIntensity: 1.5,
        roughness: 0.2,
        metalness: 0.4,
      });
      gateVisorMats.push(visorMat);
      const visor = new THREE.Mesh(visorGeo, visorMat);
      visor.position.set(0, 1.66, 0);
      gateGroup.add(visor);

      // Custom GLSL Shader #1: AirlockGateShockwaveGLSL optical containment curtain
      const curtainMat = createAirlockGateShockwaveMaterial(i);
      gateCurtainMats.push(curtainMat);
      const curtainMesh = new THREE.Mesh(curtainGeo, curtainMat);
      curtainMesh.userData.pickId = `gate-${i}`;
      gateGroup.add(curtainMesh);
      pickableTargets.push(curtainMesh);
    }

    // 9. Sculpted Ingress Packet Injector Nozzle (grounded at X = -8.1)
    const ingressGroup = new THREE.Group();
    ingressGroup.position.set(INGRESS_X, 0.05, 0);
    scene.add(ingressGroup);

    const nozzleMesh = new THREE.Mesh(createIngressNozzleGeometry(), titaniumMat);
    nozzleMesh.castShadow = true;
    ingressGroup.add(nozzleMesh);

    const nozzleTrim = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.048, 16, 48), goldMat);
    nozzleTrim.rotation.y = Math.PI / 2;
    nozzleTrim.position.x = 0.22;
    ingressGroup.add(nozzleTrim);

    const nozzlePillar = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.32, 0.96), carbonMat);
    nozzlePillar.position.set(-0.22, -1.16, 0);
    nozzlePillar.castShadow = true;
    nozzlePillar.receiveShadow = true;
    ingressGroup.add(nozzlePillar);

    // 10. Armored LLM Core Vault Down-Range (X = +6.8)
    const vaultGroup = new THREE.Group();
    vaultGroup.position.set(VAULT_X, 0.02, 0);
    scene.add(vaultGroup);

    const pedestalMesh = new THREE.Mesh(createVaultPedestalGeometry(), carbonMat);
    pedestalMesh.castShadow = true;
    pedestalMesh.receiveShadow = true;
    pedestalMesh.userData.pickId = "llm-core";
    vaultGroup.add(pedestalMesh);
    pickableTargets.push(pedestalMesh);

    const pedestalGoldCollar = new THREE.Mesh(new THREE.TorusGeometry(1.36, 0.06, 16, 48), goldMat);
    pedestalGoldCollar.rotation.x = Math.PI / 2;
    pedestalGoldCollar.position.y = -1.04;
    vaultGroup.add(pedestalGoldCollar);

    const coreMat = new THREE.MeshStandardMaterial({
      color: 0x0f253d,
      emissive: 0x10b981,
      emissiveIntensity: 0.98,
      roughness: 0.18,
      metalness: 0.88,
    });
    const coreMesh = new THREE.Mesh(new THREE.IcosahedronGeometry(0.76, 3), coreMat);
    coreMesh.position.y = 0.25;
    coreMesh.castShadow = true;
    coreMesh.userData.pickId = "llm-core";
    vaultGroup.add(coreMesh);
    pickableTargets.push(coreMesh);

    const gimbalRing1 = new THREE.Mesh(new THREE.TorusGeometry(1.06, 0.048, 24, 72), goldMat);
    gimbalRing1.position.y = 0.25;
    vaultGroup.add(gimbalRing1);

    const gimbalRing2 = new THREE.Mesh(new THREE.TorusGeometry(1.22, 0.044, 24, 72), titaniumMat);
    gimbalRing2.position.y = 0.25;
    vaultGroup.add(gimbalRing2);

    const gimbalRing3 = new THREE.Mesh(new THREE.TorusGeometry(1.38, 0.042, 24, 72), goldMat);
    gimbalRing3.position.y = 0.25;
    vaultGroup.add(gimbalRing3);

    // Custom GLSL Shader #5: LlmCoreShieldGLSL crystalline Fresnel containment sphere
    const coreShieldMat = createLlmCoreShieldMaterial();
    const coreShieldMesh = new THREE.Mesh(new THREE.SphereGeometry(1.58, 48, 32), coreShieldMat);
    coreShieldMesh.position.y = 0.25;
    coreShieldMesh.userData.pickId = "llm-core";
    vaultGroup.add(coreShieldMesh);
    pickableTargets.push(coreShieldMesh);

    // 11. Custom GLSL Shader #4: OpticalBeamStreamGLSL primary conduit + red-team deflection arc
    const primaryBeamMat = createOpticalBeamStreamMaterial({
      primaryHex: "#10b981",
      accentHex: "#6ee7b7",
      opacity: 0.88,
      flowSpeed: 1.65,
    });
    const primaryBeamCurve = new THREE.LineCurve3(
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(1, 0, 0),
    );
    const primaryBeamMesh = new THREE.Mesh(
      new THREE.TubeGeometry(primaryBeamCurve, 48, 0.088, 14, false),
      primaryBeamMat,
    );
    primaryBeamMesh.position.set(INGRESS_X + 0.65, 0.08, 0);
    scene.add(primaryBeamMesh);

    const deflectBeamMat = createOpticalBeamStreamMaterial({
      primaryHex: "#ef4444",
      accentHex: "#fb923c",
      opacity: 0.94,
      flowSpeed: 2.35,
    });
    // Wave 19G: Pre-build all 5 gate deflection arc geometries at init (ZERO per-frame geometry allocations!)
    const deflectArcGeos: THREE.TubeGeometry[] = GATE_XS.map((gateX) => {
      const gx = gateX - 0.14;
      const start = new THREE.Vector3(gx, 0.12, 0.0);
      const mid = new THREE.Vector3((gx + QUARANTINE_POS[0]) * 0.5, 1.48, -1.5);
      const end = new THREE.Vector3(QUARANTINE_POS[0], QUARANTINE_POS[1] + 0.22, QUARANTINE_POS[2]);
      const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
      return registry.track(new THREE.TubeGeometry(curve, 44, 0.078, 12, false));
    });
    let lastDeflectGateIdx = 1;
    const deflectBeamMesh = new THREE.Mesh(deflectArcGeos[lastDeflectGateIdx], deflectBeamMat);
    scene.add(deflectBeamMesh);

    const selectDeflectionArc = (gateIdx: number) => {
      const clamped = Math.min(4, Math.max(0, gateIdx));
      if (lastDeflectGateIdx === clamped) return;
      lastDeflectGateIdx = clamped;
      deflectBeamMesh.geometry = deflectArcGeos[clamped];
    };

    // InstancedMesh #4: 48 Faceted Token Packets flowing through the 5 optical gates
    const packetCount = 48;
    const packetGeo = new THREE.OctahedronGeometry(0.11, 2);
    const packetMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0x10b981,
      emissiveIntensity: 1.35,
      roughness: 0.2,
      metalness: 0.4,
    });
    const packetInstanced = new THREE.InstancedMesh(packetGeo, packetMat, packetCount);
    scene.add(packetInstanced);

    // InstancedMesh #5: 36 Impact Deflection Sparks spraying at active interception gate
    const sparkCount = 36;
    const sparkGeo = new THREE.TetrahedronGeometry(0.055, 0);
    const sparkMat = new THREE.MeshBasicMaterial({
      color: 0xfb7185,
      transparent: true,
      opacity: 0.9,
    });
    const sparkInstanced = new THREE.InstancedMesh(sparkGeo, sparkMat, sparkCount);
    scene.add(sparkInstanced);

    // 12. Wave 21C Automated Non-Human Defense Hardware (Twin Sentinel Defense Laser-Turrets,
    //     Guardrail Policy Console, Autonomous Hex-Ring Quarantine Interceptor Drone,
    //     5-Gate Mechanical Hex-Iris Airlock Shutters, Crimson Attacker Probes, Amber Quarantine
    //     Prism, Verified Safe Tokens, Amber DLP Scanner Ring, and Emerald Integrity Shield Dome)
    const livingActors = createLivingSentinelActors({
      scene,
      registry,
      materials: {
        carbonMat,
        titaniumMat,
        goldMat,
        obsidianMat,
      },
      pickableTargets,
      gateXs: GATE_XS,
    });

    const canvas = runtime.renderer.domElement;
    let lastHoverId: string | null = null;

    const raycastAtClient = (clientX: number, clientY: number): THREE.Intersection | null => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      runtime.scratch.vec2A.set(
        ((clientX - rect.left) / rect.width) * 2 - 1,
        -((clientY - rect.top) / rect.height) * 2 + 1,
      );
      runtime.scratch.raycaster.setFromCamera(runtime.scratch.vec2A, camera);
      const hits = runtime.scratch.raycaster.intersectObjects(pickableTargets, false);
      return hits.length > 0 ? hits[0] : null;
    };

    let tourState: GuidedTourState = createGuidedTourState({
      position: [-1.25, 2.85, 13.85],
      target: [-0.05, -0.02, -0.15],
    });
    let lastTourActive = false;
    let lastTourJumpTick = stateRef.current.tourJumpTick;

    const cancelActiveTour = () => {
      if (tourState.active) {
        tourState = stopGuidedTour(tourState);
        lastTourActive = false;
        callbacksRef.current.onCancelTour?.();
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      orbitRef.current.dragging = true;
      orbitRef.current.lastX = e.clientX;
      orbitRef.current.lastY = e.clientY;
      orbitRef.current.movedPx = 0;
    };

    const onPointerMove = (e: PointerEvent) => {
      const orb = orbitRef.current;
      if (orb.dragging) {
        const dx = e.clientX - orb.lastX;
        const dy = e.clientY - orb.lastY;
        orb.lastX = e.clientX;
        orb.lastY = e.clientY;
        orb.movedPx += Math.hypot(dx, dy);
        if (orb.movedPx >= 5) {
          cancelActiveTour();
        }
        orb.targetYaw = Math.max(-0.65, Math.min(0.65, orb.targetYaw - dx * 0.0045));
        orb.targetPitch = Math.max(-0.22, Math.min(0.45, orb.targetPitch + dy * 0.0035));
        return;
      }

      const hit = raycastAtClient(e.clientX, e.clientY);
      const pickId = (hit?.object.userData?.pickId as string | undefined) ?? null;
      canvas.style.cursor = pickId ? "pointer" : "grab";
      if (pickId) {
        const rect = canvas.getBoundingClientRect();
        const px = Math.min(Math.max(e.clientX - rect.left + 14, 12), Math.max(12, rect.width - 236));
        const py = Math.min(Math.max(e.clientY - rect.top - 58, 52), Math.max(52, rect.height - 86));
        if (pickId !== lastHoverId) {
          lastHoverId = pickId;
          const meta = buildPickMetadata(pickId);
          setHoverPin({ ...meta, x: px, y: py });
        }
      } else if (lastHoverId !== null) {
        lastHoverId = null;
        setHoverPin(null);
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      const orb = orbitRef.current;
      const wasClick = orb.dragging && orb.movedPx < 6;
      orb.dragging = false;
      if (!wasClick) return;
      const hit = raycastAtClient(e.clientX, e.clientY);
      const pickId = (hit?.object.userData?.pickId as string | undefined) ?? null;
      if (!pickId) return;
      if (pickId.startsWith("gate-")) {
        const idx = Number(pickId.slice(5));
        callbacksRef.current.onSelectGate?.(idx);
      } else if (pickId === "llm-core") {
        cancelActiveTour();
        callbacksRef.current.onSelectCameraPreset?.("VAULT");
      } else if (pickId === "quarantine-bay") {
        callbacksRef.current.onToggleCutaway?.();
      }
    };

    const onPointerLeave = () => {
      orbitRef.current.dragging = false;
      if (lastHoverId !== null) {
        lastHoverId = null;
        setHoverPin(null);
      }
    };

    // RULE 12 CRITICAL: NEVER call e.preventDefault() on bare mouse wheel!
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) {
        e.preventDefault();
        cancelActiveTour();
        zoomOffsetRef.current = Math.max(
          -3.6,
          Math.min(4.8, zoomOffsetRef.current + Math.sign(e.deltaY) * 0.65),
        );
      }
    };

    canvas.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("pointerleave", onPointerLeave);
    canvas.addEventListener("wheel", onWheel, { passive: false });

    const reducedMotionQuery =
      typeof window !== "undefined" && typeof window.matchMedia === "function"
        ? window.matchMedia("(prefers-reduced-motion: reduce)")
        : null;
    let reducedMotion = reducedMotionQuery?.matches ?? false;
    const onMotionChange = (e: MediaQueryListEvent) => {
      reducedMotion = e.matches;
    };
    reducedMotionQuery?.addEventListener?.("change", onMotionChange);

    let simTime = 0;
    let floodBlend = 0;
    let cutawayClipY = 2.2;
    let lastResetTick = stateRef.current.cameraResetTick;
    let lastCutawayState = stateRef.current.cutawayActive;

    const camTargetPos = new THREE.Vector3(-1.25, 2.85, 13.85);
    const camTargetLook = new THREE.Vector3(-0.05, -0.02, -0.15);
    const currentLook = new THREE.Vector3(-0.05, -0.02, -0.15);
    const basePosVec = new THREE.Vector3();
    const baseLookVec = new THREE.Vector3();

    runtime.start((dt, _elapsed, scratch, wallDtSec) => {
      const s = stateRef.current;

      if (s.cameraResetTick !== lastResetTick) {
        lastResetTick = s.cameraResetTick;
        orbitRef.current.targetYaw = 0;
        orbitRef.current.targetPitch = 0;
        zoomOffsetRef.current = 0;
        tourState = stopGuidedTour(tourState);
        lastTourActive = false;
      }

      if (!s.paused && !reducedMotion) {
        simTime += dt;
      }
      const t = simTime;

      if (appliedLightMode !== s.lightingMode) {
        appliedLightMode = s.lightingMode;
        if (s.lightingMode === "flood") {
          floodPmrem.applyToScene(scene, 1.18);
          fog.color.setHex(0xb8cadc);
          fog.density = 0.011;
          keyLight.color.setHex(0xffffff);
          keyLight.intensity = 3.2;
          rimLight.color.setHex(0x93c5fd);
          rimLight.intensity = 1.45;
          hemiLight.color.setHex(0xf1f5f9);
          hemiLight.groundColor.setHex(0x64748b);
          hemiLight.intensity = 1.35;
          runtime.renderer.toneMappingExposure = 1.18;
        } else {
          noradPmrem.applyToScene(scene, 1.05);
          fog.color.setHex(0x060a10);
          fog.density = 0.022;
          keyLight.color.setHex(0xdff2ff);
          keyLight.intensity = 2.35;
          rimLight.color.setHex(0x34d399);
          rimLight.intensity = 1.0;
          hemiLight.color.setHex(0x527496);
          hemiLight.groundColor.setHex(0x0b111a);
          hemiLight.intensity = 0.78;
          runtime.renderer.toneMappingExposure = 1.08;
        }
        runtime.invalidateShadows();
      }

      if (lastCutawayState !== s.cutawayActive) {
        lastCutawayState = s.cutawayActive;
        runtime.invalidateShadows();
      }

      const targetFlood = s.lightingMode === "flood" ? 1.0 : 0.0;
      floodBlend = dampValue(floodBlend, targetFlood, 8.5, dt);

      const targetClipY = s.cutawayActive ? 0.0 : 2.2;
      cutawayClipY = dampValue(cutawayClipY, targetClipY, 18.0, dt);
      const cutOn = s.cutawayActive || cutawayClipY < 2.0 ? 1.0 : 0.0;

      cutawayShellMat.uniforms.uCutEnabled.value = cutOn;
      cutawayShellMat.uniforms.uRimWidth.value = 0.24;
      (cutawayShellMat.uniforms.uClipPlane.value as THREE.Vector4).set(0, 0, -1, -2.45 + cutawayClipY * 1.4);
      cutawayShellMat.uniforms.uFloodMode.value = floodBlend;

      qArmorHoodMat.uniforms.uCutEnabled.value = cutOn;
      qArmorHoodMat.uniforms.uRimWidth.value = 0.24;
      (qArmorHoodMat.uniforms.uClipPlane.value as THREE.Vector4).set(0, -1, 0, -0.15 + cutawayClipY * 0.72);
      qArmorHoodMat.uniforms.uFloodMode.value = floodBlend;
      qArmorHood.position.y = dampValue(qArmorHood.position.y, s.cutawayActive ? 0.56 : 0.34, 14.0, dt);

      const blocked = s.decision === "BLOCK" || s.rugPullActive || s.circuitBreakerState === "OPEN";
      const quarantined = !blocked && s.decision === "QUARANTINE_APPROVAL";
      const catchIdx = s.rugPullActive
        ? 4
        : s.circuitBreakerState === "OPEN"
          ? 4
          : Math.min(4, Math.max(0, s.interceptLayerIndex));
      const stopX = blocked
        ? GATE_XS[catchIdx] - 0.16
        : quarantined
          ? GATE_XS[4] - 0.16
          : VAULT_X - 1.15;

      backdropMat.uniforms.uFloodMode.value = floodBlend;
      backdropMat.uniforms.uThreatFactor.value = blocked ? 1.0 : quarantined ? 0.45 : 0.0;

      opticalDeckMat.uniforms.uTime.value = t;
      opticalDeckMat.uniforms.uFloodMode.value = floodBlend;
      const deckStates = opticalDeckMat.uniforms.uGateStates.value as number[];

      for (let i = 0; i < 5; i++) {
        const isHit = (blocked && i === catchIdx) || (quarantined && i === 4);
        const isSelected = s.selectedGateIndex === i;
        deckStates[i] = isHit ? (blocked ? 2 : 1) : 0;

        const cMat = gateCurtainMats[i];
        cMat.uniforms.uTime.value = t;
        cMat.uniforms.uImpactTime.value = t;
        cMat.uniforms.uBlocked.value = isHit && blocked ? 1.0 : 0.0;
        cMat.uniforms.uQuarantined.value = isHit && quarantined ? 1.0 : 0.0;
        cMat.uniforms.uSelected.value = isSelected ? 1.0 : 0.0;
        cMat.uniforms.uFloodMode.value = floodBlend;

        const vMat = gateVisorMats[i];
        if (isHit && blocked) {
          vMat.emissive.setHex(0xf43f5e);
          vMat.emissiveIntensity = 1.9 + Math.sin(t * 9) * 0.45;
        } else if (isHit && quarantined) {
          vMat.emissive.setHex(0xf59e0b);
          vMat.emissiveIntensity = 1.7 + Math.sin(t * 5) * 0.3;
        } else if (isSelected) {
          vMat.emissive.setHex(0xfbbf24);
          vMat.emissiveIntensity = 1.8;
        } else {
          vMat.emissive.setHex(0x10b981);
          vMat.emissiveIntensity = 1.35;
        }
      }

      const beamSpan = Math.max(0.8, stopX - (INGRESS_X + 0.65));
      primaryBeamMesh.scale.set(beamSpan, 1, 1);
      primaryBeamMat.uniforms.uTime.value = t;
      if (blocked) {
        (primaryBeamMat.uniforms.uPrimaryColor.value as THREE.Color).setHex(0xef4444);
        (primaryBeamMat.uniforms.uAccentColor.value as THREE.Color).setHex(0xfb923c);
      } else if (quarantined) {
        (primaryBeamMat.uniforms.uPrimaryColor.value as THREE.Color).setHex(0xf59e0b);
        (primaryBeamMat.uniforms.uAccentColor.value as THREE.Color).setHex(0xfde68a);
      } else {
        (primaryBeamMat.uniforms.uPrimaryColor.value as THREE.Color).setHex(0x10b981);
        (primaryBeamMat.uniforms.uAccentColor.value as THREE.Color).setHex(0x6ee7b7);
      }

      selectDeflectionArc(catchIdx);
      deflectBeamMesh.visible = blocked;
      deflectBeamMat.uniforms.uTime.value = t;

      ledMat.emissive.setHex(blocked ? 0xf43f5e : quarantined ? 0xf59e0b : 0x10b981);

      coreMesh.rotation.y = t * 0.55;
      coreMesh.rotation.x = Math.sin(t * 0.4) * 0.22;
      gimbalRing1.rotation.x = t * 0.42;
      gimbalRing1.rotation.y = t * 0.28;
      gimbalRing2.rotation.y = -t * 0.52;
      gimbalRing2.rotation.z = t * 0.24;
      gimbalRing3.rotation.x = -t * 0.34;
      gimbalRing3.rotation.z = -t * 0.44;
      coreMat.emissive.setHex(s.rugPullActive ? 0xef4444 : quarantined ? 0xf59e0b : 0x10b981);
      coreShieldMat.uniforms.uTime.value = t;
      coreShieldMat.uniforms.uAlertLevel.value = s.rugPullActive ? 1.0 : quarantined ? 0.5 : 0.0;
      coreShieldMat.uniforms.uFloodMode.value = floodBlend;

      packetMat.emissive.setHex(blocked ? 0xef4444 : quarantined ? 0xf59e0b : 0x10b981);
      const startX = INGRESS_X + 0.6;
      const spanX = stopX - startX;
      for (let i = 0; i < packetCount; i++) {
        const phase = (t * 0.48 + i / packetCount) % 1;
        const px = startX + phase * spanX;
        const laneAngle = phase * 9.5 + i * 1.15;
        const radius = 0.14 + (i % 3) * 0.11;
        scratch.vec3A.set(px, 0.08 + Math.sin(laneAngle) * radius, Math.cos(laneAngle) * radius);
        scratch.quatA.setFromAxisAngle(scratch.vec3B.set(0.4, 0.8, 0.3).normalize(), t * 2.2 + i);
        const sc = 0.72 + 0.35 * Math.sin(phase * Math.PI);
        scratch.vec3C.set(sc, sc, sc);
        scratch.mat4A.compose(scratch.vec3A, scratch.quatA, scratch.vec3C);
        packetInstanced.setMatrixAt(i, scratch.mat4A);
      }
      packetInstanced.instanceMatrix.needsUpdate = true;

      sparkInstanced.visible = blocked;
      if (blocked) {
        const impactX = GATE_XS[catchIdx] - 0.18;
        for (let i = 0; i < sparkCount; i++) {
          const sp = (t * 1.45 + i / sparkCount) % 1;
          const ang = (i * 2.39996) % (Math.PI * 2);
          const spread = sp * 1.35;
          scratch.vec3A.set(
            impactX - sp * 0.95,
            0.08 + Math.sin(ang) * spread * 0.85 - sp * sp * 0.55,
            Math.cos(ang) * spread * 0.95 - sp * 0.65,
          );
          scratch.quatA.setFromAxisAngle(scratch.vec3B.set(1, 0.5, 0.2).normalize(), t * 6 + i);
          const sc = (1 - sp) * 1.15;
          scratch.vec3C.set(sc, sc, sc);
          scratch.mat4A.compose(scratch.vec3A, scratch.quatA, scratch.vec3C);
          sparkInstanced.setMatrixAt(i, scratch.mat4A);
        }
        sparkInstanced.instanceMatrix.needsUpdate = true;
      }

      qGlassMat.emissive.setHex(blocked ? 0xef4444 : 0xf59e0b);
      qGlassMat.emissiveIntensity = blocked ? 0.42 : 0.16;
      const activeShards = blocked ? 18 : 6;
      for (let i = 0; i < 18; i++) {
        if (i >= activeShards) {
          scratch.vec3C.set(0.0001, 0.0001, 0.0001);
          scratch.vec3A.set(0, -10, 0);
        } else {
          const a = t * (0.9 + (i % 4) * 0.25) + i * 1.35;
          const r = 0.28 + (i % 5) * 0.14;
          const y = -0.65 + ((i * 0.19 + t * 0.22) % 1.45);
          scratch.vec3A.set(Math.cos(a) * r, y, Math.sin(a) * r);
          scratch.vec3C.set(1, 1, 1);
        }
        scratch.quatA.setFromAxisAngle(scratch.vec3B.set(0.3, 1, 0.2).normalize(), t * 2.5 + i);
        scratch.mat4A.compose(scratch.vec3A, scratch.quatA, scratch.vec3C);
        shardInstanced.setMatrixAt(i, scratch.mat4A);
      }
      shardInstanced.instanceMatrix.needsUpdate = true;

      livingActors.update({
        dt,
        wallDtSec,
        elapsedSec: t,
        phase: s.activityPhase,
        floodBlend,
        rugPullActive: s.rugPullActive,
        blocked,
        catchGateIndex: catchIdx,
      });

      // Sync 4-Stop Guided Cinematic Camera Tour state (zero rAF setState except on stop boundary!)
      if (s.tourActive !== lastTourActive) {
        lastTourActive = s.tourActive;
        if (s.tourActive) {
          orbitRef.current.targetYaw = 0;
          orbitRef.current.targetPitch = 0;
          zoomOffsetRef.current = 0;
          tourState = startGuidedTour(
            {
              position: [camera.position.x, camera.position.y, camera.position.z],
              target: [currentLook.x, currentLook.y, currentLook.z],
            },
            s.tourStopIndex,
          );
          lastTourJumpTick = s.tourJumpTick;
        } else {
          tourState = stopGuidedTour(tourState);
        }
      } else if (s.tourActive && s.tourJumpTick !== lastTourJumpTick) {
        lastTourJumpTick = s.tourJumpTick;
        tourState = jumpGuidedTourStop(
          tourState,
          {
            position: [camera.position.x, camera.position.y, camera.position.z],
            target: [currentLook.x, currentLook.y, currentLook.z],
          },
          s.tourStopIndex,
        );
      }

      if (tourState.active) {
        if (!s.paused) {
          const stepDt = reducedMotion ? Math.min(0.25, wallDtSec * 1.6) : wallDtSec;
          const adv = advanceGuidedTour(tourState, stepDt);
          tourState = adv.state;
          if (adv.stopChanged) {
            callbacksRef.current.onTourStopChange?.(tourState.stopIndex);
          }
        }
        sampleGuidedTourPoseInto(tourState, camTargetPos, camTargetLook);
        camera.position.copy(camTargetPos);
        currentLook.copy(camTargetLook);
        camera.lookAt(currentLook);
      } else {
        const orb = orbitRef.current;
        orb.yaw = dampValue(orb.yaw, orb.targetYaw, 8.0, dt);
        orb.pitch = dampValue(orb.pitch, orb.targetPitch, 8.0, dt);

        const focusGateIdx = s.selectedGateIndex ?? catchIdx;
        const focusGateX = GATE_XS[Math.min(4, Math.max(0, focusGateIdx))];

        if (s.cutawayActive && s.cameraPreset === "HERO") {
          basePosVec.set(-2.1, 4.35, 6.85);
          baseLookVec.set(-1.45, -0.15, -1.55);
        } else if (s.cameraPreset === "GATE") {
          basePosVec.set(focusGateX - 2.35, 1.45, 4.95);
          baseLookVec.set(focusGateX + 0.35, 0.08, -0.2);
        } else if (s.cameraPreset === "VAULT") {
          basePosVec.set(3.15, 1.75, 4.85);
          baseLookVec.set(VAULT_X, 0.15, 0.0);
        } else if (s.cameraPreset === "TOP") {
          basePosVec.set(0.2, 11.2, 4.5);
          baseLookVec.set(0.2, -0.45, -0.65);
        } else {
          basePosVec.set(-1.25, 2.85, 13.85);
          baseLookVec.set(-0.05, -0.02, -0.15);
        }

        const relX = basePosVec.x - baseLookVec.x;
        const relY = basePosVec.y - baseLookVec.y;
        const relZ = basePosVec.z - baseLookVec.z;
        const baseDist = Math.max(2.6, Math.hypot(relX, relY, relZ));
        const targetDist = Math.max(3.2, baseDist + zoomOffsetRef.current);
        const scaleDist = targetDist / baseDist;

        const cosY = Math.cos(orb.yaw);
        const sinY = Math.sin(orb.yaw);
        const rx = (relX * cosY - relZ * sinY) * scaleDist;
        const rz = (relX * sinY + relZ * cosY) * scaleDist;
        const ry = Math.max(0.55, relY * scaleDist + orb.pitch * 4.2);

        camTargetLook.copy(baseLookVec);
        camTargetPos.set(baseLookVec.x + rx, baseLookVec.y + ry, baseLookVec.z + rz);

        const camAlpha = 1 - Math.exp(-15.0 * dt);
        camera.position.lerp(camTargetPos, camAlpha);
        currentLook.lerp(camTargetLook, camAlpha);
        camera.lookAt(currentLook);
      }
    });

    return () => {
      canvas.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("pointerleave", onPointerLeave);
      canvas.removeEventListener("wheel", onWheel);
      reducedMotionQuery?.removeEventListener?.("change", onMotionChange);
      scene.remove(deflectBeamMesh);
      runtime.dispose();
    };
  }, []);

  if (webglFallback) {
    return (
      <div className="flex h-[620px] items-center justify-center border border-emerald-500/25 bg-[#0B0F14] font-mono text-xs text-emerald-300">
        {labels.fallback} {labels.verdict}={decision} | RISK={riskScore}/100
      </div>
    );
  }

  const presetItems: readonly [PerimeterCameraPreset, string][] = [
    ["HERO", labels.camHero],
    ["GATE", labels.camGate],
    ["VAULT", labels.camVault],
    ["TOP", labels.camTop],
  ];

  const handleZoomStep = (delta: number) => {
    if (tourActive) {
      onCancelTour?.();
    }
    zoomOffsetRef.current = Math.max(-3.6, Math.min(4.8, zoomOffsetRef.current + delta));
  };

  const activeTourStop = getGuidedTourStop(tourStopIndex);

  return (
    <div className="relative h-[540px] w-full overflow-hidden border border-emerald-500/25 bg-[#06090E] sm:h-[620px] lg:h-[640px]">
      <div ref={hostRef} className="h-full w-full" />

      {/* Top HUD Overlay — Rule 11: Crisp semi-opaque architectural fills */}
      <div className="pointer-events-none absolute left-2.5 right-2.5 top-2.5 flex flex-wrap items-center justify-between gap-1.5 font-mono text-[10px]">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="border border-emerald-500/35 bg-[#070B11]/92 px-2 py-1 font-semibold text-emerald-300">
            {labels.header}
          </span>
          <span
            data-testid="stage-verdict-pill"
            className={`border px-2 py-1 font-bold ${
              decision === "BLOCK" || rugPullActive
                ? "border-rose-500/60 bg-[#260A11]/92 text-rose-200"
                : decision === "QUARANTINE_APPROVAL"
                  ? "border-amber-500/60 bg-[#241908]/92 text-amber-200"
                  : "border-emerald-500/50 bg-[#08221A]/92 text-emerald-200"
            }`}
          >
            {labels.verdict}: {rugPullActive ? "MCP_RUGPULL" : decision} ({riskScore}/100)
          </span>
          <span
            data-testid="stage-mode-pill"
            className="hidden border border-white/15 bg-[#070B11]/90 px-2 py-1 text-slate-300 xl:inline"
          >
            {lightingMode === "flood" ? labels.lightingFlood : labels.lightingNorad}
            {cutawayActive ? ` · ${labels.cutawayOn}` : ""}
          </span>
        </div>

        <div className="pointer-events-auto flex flex-wrap items-center gap-1">
          {onToggleTour && (
            <button
              type="button"
              data-testid="guided-tour-toggle-btn"
              onClick={onToggleTour}
              aria-pressed={tourActive}
              className={`inline-flex items-center gap-1 border px-2 py-1 text-[10px] font-bold studio-transition ${
                tourActive
                  ? "border-cyan-400 bg-[#082834]/95 text-cyan-100"
                  : "border-cyan-400/50 bg-[#071820]/92 text-cyan-200 hover:border-cyan-300 hover:bg-[#0A2430]/95"
              }`}
            >
              <Compass className="h-3 w-3 shrink-0" />
              {tourActive
                ? `${labels.tourActivePrefix} ${tourStopIndex + 1}/4`
                : labels.tourBtn}
            </button>
          )}
          {onToggleSound && (
            <button
              type="button"
              data-testid="audio-foley-toggle-btn"
              onClick={onToggleSound}
              aria-pressed={soundEnabled}
              aria-label={labels.soundAriaLabel}
              className={`inline-flex items-center gap-1 border px-2 py-1 text-[10px] font-semibold studio-transition ${
                soundEnabled
                  ? "border-emerald-400 bg-[#092920]/95 text-emerald-200"
                  : "border-white/20 bg-[#080D14]/92 text-slate-200 hover:border-emerald-400/60"
              }`}
            >
              {soundEnabled ? (
                <Volume2 className="h-3 w-3 shrink-0 text-emerald-300" />
              ) : (
                <VolumeX className="h-3 w-3 shrink-0 text-slate-400" />
              )}
              {soundEnabled ? labels.soundOnBtn : labels.soundOffBtn}
            </button>
          )}
          {onToggleLighting && (
            <button
              type="button"
              data-testid="lighting-toggle-btn"
              onClick={onToggleLighting}
              className={`border px-2 py-1 text-[10px] font-semibold studio-transition ${
                lightingMode === "flood"
                  ? "border-sky-400 bg-[#0C253A]/95 text-sky-200"
                  : "border-white/20 bg-[#080D14]/92 text-slate-200 hover:border-emerald-400/60"
              }`}
            >
              {lightingMode === "flood" ? labels.lightingNoradBtn : labels.lightingFloodBtn}
            </button>
          )}
          {onToggleCutaway && (
            <button
              type="button"
              data-testid="cutaway-toggle-btn"
              onClick={onToggleCutaway}
              className={`border px-2 py-1 text-[10px] font-semibold studio-transition ${
                cutawayActive
                  ? "border-amber-400 bg-[#2A1B08]/95 text-amber-200"
                  : "border-white/20 bg-[#080D14]/92 text-slate-200 hover:border-amber-400/60"
              }`}
            >
              {labels.cutawayBtn}
            </button>
          )}
          {onSelectCameraPreset &&
            presetItems.map(([preset, lbl]) => (
              <button
                key={preset}
                type="button"
                data-testid={`cam-preset-${preset.toLowerCase()}`}
                onClick={() => onSelectCameraPreset(preset)}
                className={`hidden border px-2 py-1 text-[10px] font-semibold studio-transition sm:inline-block ${
                  cameraPreset === preset && !tourActive
                    ? "border-emerald-400 bg-[#0B2820]/95 text-emerald-200"
                    : "border-white/15 bg-[#080D14]/92 text-slate-300 hover:border-emerald-400/50 hover:text-white"
                }`}
              >
                {lbl}
              </button>
            ))}
          <button
            type="button"
            onClick={() => handleZoomStep(-0.9)}
            aria-label="Zoom In 3D"
            className="hidden border border-white/15 bg-[#080D14]/92 px-2 py-1 text-[10px] font-bold text-slate-200 hover:border-emerald-400/60 sm:inline-block"
          >
            +
          </button>
          <button
            type="button"
            onClick={() => handleZoomStep(0.9)}
            aria-label="Zoom Out 3D"
            className="hidden border border-white/15 bg-[#080D14]/92 px-2 py-1 text-[10px] font-bold text-slate-200 hover:border-emerald-400/60 sm:inline-block"
          >
            -
          </button>
          <button
            type="button"
            onClick={onTogglePause}
            data-testid="fps-telemetry-pill"
            title="Toggle 3D Stage (Space)"
            className={`inline-flex items-center gap-1.5 border px-2 py-1 studio-transition ${
              paused
                ? "border-amber-400/60 bg-[#251A09]/92 text-amber-200"
                : "border-emerald-500/40 bg-[#070B11]/92 text-emerald-300 hover:border-emerald-400"
            }`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${paused ? "bg-amber-400" : "bg-emerald-400"}`} />
            <span ref={fpsTextRef}>{paused ? "PAUSED · 0.0ms | SW" : "60 FPS · 2.4ms | SW"}</span>
          </button>
        </div>
      </div>

      {/* Hover-Only Single Precision Callout Pin */}
      {hoverPin && (
        <div
          style={{ left: hoverPin.x, top: hoverPin.y }}
          className={`pointer-events-none absolute z-20 w-[224px] border px-2.5 py-2 font-mono text-[10px] shadow-xl ${
            hoverPin.tone === "crimson"
              ? "border-rose-500/70 bg-[#1B090E]/95 text-rose-100"
              : hoverPin.tone === "amber"
                ? "border-amber-500/70 bg-[#1D1508]/95 text-amber-100"
                : hoverPin.tone === "gold"
                  ? "border-amber-400/60 bg-[#17130A]/95 text-amber-100"
                  : "border-emerald-500/60 bg-[#071914]/95 text-emerald-100"
          }`}
        >
          <div className="flex items-center justify-between gap-1 font-bold">
            <span>{hoverPin.title}</span>
            <span className="text-[9px] uppercase tracking-wider">{hoverPin.status}</span>
          </div>
          <div className="mt-1 text-[9px] text-slate-300">{hoverPin.detail}</div>
        </div>
      )}

      {/* Bottom Guided Tour Banner (when active) + AI Firewall Living Defense Bar + 5-Gate Strip */}
      <div className="pointer-events-auto absolute bottom-2.5 left-3 right-3 flex flex-col gap-1.5 font-mono">
        {tourActive && (
          <div
            data-testid="guided-tour-banner"
            className="flex flex-wrap items-center justify-between gap-2 border border-cyan-400/55 bg-[#061820]/94 px-2.5 py-1.5 text-[10px]"
          >
            <div className="flex min-w-0 items-center gap-2">
              <span className="inline-flex shrink-0 items-center gap-1 border border-cyan-400/50 bg-cyan-500/15 px-1.5 py-0.5 text-[9px] font-bold text-cyan-200">
                <Compass className="h-2.5 w-2.5" /> {activeTourStop.stepCode}/04
              </span>
              <div className="min-w-0">
                <div className="truncate font-bold text-white">
                  {locale === "vi" ? activeTourStop.titleVi : activeTourStop.titleEn}
                </div>
                <div className="hidden truncate text-[9px] text-cyan-200/80 md:block">
                  {locale === "vi" ? activeTourStop.subtitleVi : activeTourStop.subtitleEn}
                </div>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1 text-[9px]">
              {onStepTour && (
                <>
                  <button
                    type="button"
                    data-testid="tour-prev-btn"
                    onClick={() => onStepTour(-1)}
                    aria-label={labels.tourPrevLabel}
                    className="inline-flex items-center gap-0.5 border border-white/15 bg-[#08121A] px-1.5 py-0.5 font-semibold text-slate-200 hover:border-cyan-400/60 hover:text-cyan-100"
                  >
                    <ChevronLeft className="h-3 w-3" />
                    <span className="hidden sm:inline">{labels.tourPrevLabel}</span>
                  </button>
                  <button
                    type="button"
                    data-testid="tour-next-btn"
                    onClick={() => onStepTour(1)}
                    aria-label={labels.tourNextLabel}
                    className="inline-flex items-center gap-0.5 border border-white/15 bg-[#08121A] px-1.5 py-0.5 font-semibold text-slate-200 hover:border-cyan-400/60 hover:text-cyan-100"
                  >
                    <span className="hidden sm:inline">{labels.tourNextLabel}</span>
                    <ChevronRight className="h-3 w-3" />
                  </button>
                </>
              )}
              {onCancelTour && (
                <button
                  type="button"
                  data-testid="tour-exit-btn"
                  onClick={onCancelTour}
                  className="inline-flex items-center gap-0.5 border border-rose-400/45 bg-rose-500/15 px-1.5 py-0.5 font-bold text-rose-200 hover:bg-rose-500/25"
                >
                  <X className="h-2.5 w-2.5" /> {labels.tourStopBtn}
                </button>
              )}
            </div>
          </div>
        )}
        {/* Compact AI Firewall Living Defense Bar */}
        <div
          data-testid="living-defense-bar"
          className="flex flex-col gap-1.5 border border-emerald-500/35 bg-[#070B11]/94 px-2 py-1.5 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex min-w-0 items-center justify-between gap-2 sm:justify-start">
            <div className="flex min-w-0 items-center gap-1.5">
              <span
                className={`h-2 w-2 shrink-0 rounded-full ${
                  activityPhase === "prompt-attack"
                    ? "bg-rose-400"
                    : activityPhase === "pii-redact"
                      ? "bg-amber-400"
                      : activityPhase === "zero-leak-lock"
                        ? "bg-cyan-300"
                        : "bg-emerald-400"
                }`}
              />
              <span className="truncate text-[9px] font-bold uppercase tracking-wider text-emerald-300">
                {labels.livingDefenseTitle}
              </span>
            </div>
            {onToggleActivityAutoCycle && (
              <button
                type="button"
                data-testid="living-autocycle-btn"
                onClick={onToggleActivityAutoCycle}
                aria-pressed={activityAutoCycle}
                className={`inline-flex shrink-0 items-center gap-1 border px-1.5 py-0.5 text-[9px] font-bold studio-transition sm:hidden ${
                  activityAutoCycle
                    ? "border-emerald-400/70 bg-emerald-500/20 text-emerald-200"
                    : "border-white/20 bg-[#0B111A] text-slate-300 hover:border-emerald-400/50"
                }`}
              >
                <RefreshCw className="h-2.5 w-2.5" />
                {activityAutoCycle ? labels.autoCycleOn : labels.autoCycleOff}
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-1 sm:flex sm:flex-wrap sm:items-center sm:justify-end">
            {SENTINEL_ACTIVITY_PHASES.map((spec) => {
              const isActive = activityPhase === spec.id;
              const phaseLabel = locale === "vi" ? spec.labelVi : spec.labelEn;
              const activeStyles =
                spec.accentTone === "crimson"
                  ? "border-rose-400 bg-[#2C0B14]/95 text-rose-100"
                  : spec.accentTone === "amber"
                    ? "border-amber-400 bg-[#2A1C07]/95 text-amber-100"
                    : spec.accentTone === "cyan"
                      ? "border-cyan-400 bg-[#072630]/95 text-cyan-100"
                      : "border-emerald-400 bg-[#082920]/95 text-emerald-100";
              return (
                <button
                  key={spec.id}
                  type="button"
                  data-testid={`living-phase-${spec.id}`}
                  aria-pressed={isActive}
                  onClick={() => onSelectActivityPhase?.(spec.id)}
                  className={`border px-2 py-1 text-center text-[9px] font-bold studio-transition ${
                    isActive
                      ? activeStyles
                      : "border-white/15 bg-[#0A1018]/92 text-slate-300 hover:border-emerald-400/50 hover:text-white"
                  }`}
                >
                  {spec.stepNumber}. {phaseLabel}
                </button>
              );
            })}
            {onToggleActivityAutoCycle && (
              <button
                type="button"
                data-testid="living-autocycle-desktop-btn"
                onClick={onToggleActivityAutoCycle}
                aria-pressed={activityAutoCycle}
                className={`hidden shrink-0 items-center gap-1 border px-2 py-1 text-[9px] font-bold studio-transition sm:inline-flex ${
                  activityAutoCycle
                    ? "border-emerald-400/70 bg-emerald-500/20 text-emerald-200"
                    : "border-white/20 bg-[#0A1018]/92 text-slate-300 hover:border-emerald-400/50"
                }`}
              >
                <RefreshCw className="h-2.5 w-2.5" />
                {activityAutoCycle ? labels.autoCycleOn : labels.autoCycleOff}
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-5 gap-1.5 text-[9px]">
          {labels.layers.map((lbl, idx) => {
            const isCatch =
              ((decision === "BLOCK" || rugPullActive) && idx === Math.min(4, interceptLayerIndex)) ||
              (decision === "QUARANTINE_APPROVAL" && idx === 4);
            const isSelected = selectedGateIndex === idx;
            return (
              <button
                key={idx}
                type="button"
                data-testid={`gate-chip-${idx}`}
                onClick={() => onSelectGate?.(isSelected ? null : idx)}
                className={`border px-1.5 py-1 text-center font-semibold studio-transition ${
                  isCatch
                    ? decision === "QUARANTINE_APPROVAL"
                      ? "border-amber-400 bg-[#2B1D08]/92 text-amber-200"
                      : "border-rose-500 bg-[#2A0B12]/92 text-rose-200"
                    : isSelected
                      ? "border-amber-300 bg-[#1B180B]/92 text-amber-200"
                      : "border-white/15 bg-[#070B11]/90 text-slate-200 hover:border-emerald-400/60"
                }`}
              >
                {lbl}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default ZeroTrustPerimeter3D;
