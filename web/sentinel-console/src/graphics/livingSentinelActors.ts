import * as THREE from "three";
import { DisposableRegistry } from "./proceduralPbrFoundry";
import { dampValue } from "./studioStageRuntime";
import {
  computeActorChoreography,
  type SentinelActivityPhaseId,
} from "../engines/sentinelActivityDirector";

export interface LivingSentinelSharedMaterials {
  readonly carbonMat: THREE.MeshStandardMaterial;
  readonly titaniumMat: THREE.MeshStandardMaterial;
  readonly goldMat: THREE.MeshStandardMaterial;
  readonly obsidianMat: THREE.MeshStandardMaterial;
}

export interface LivingSentinelActorsOptions {
  readonly scene: THREE.Scene;
  readonly registry: DisposableRegistry;
  readonly materials: LivingSentinelSharedMaterials;
  readonly pickableTargets: THREE.Object3D[];
}

export interface LivingSentinelUpdateInput {
  readonly dt: number;
  readonly elapsedSec: number;
  readonly phase: SentinelActivityPhaseId;
  readonly floodBlend: number;
  readonly rugPullActive: boolean;
}

export interface LivingSentinelActorsController {
  readonly root: THREE.Group;
  update(input: LivingSentinelUpdateInput): void;
}

const DECK_SURFACE_Y = -1.74;
const QUARANTINE_PRISM_POS = new THREE.Vector3(-1.95, -0.18, -2.65);
const VAULT_CENTER = new THREE.Vector3(6.8, 0.25, 0.0);
const UP_AXIS = new THREE.Vector3(0, 1, 0);

function createShieldCrestGeometry(): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, 0.088);
  s.lineTo(0.068, 0.058);
  s.lineTo(0.062, -0.022);
  s.lineTo(0, -0.085);
  s.lineTo(-0.062, -0.022);
  s.lineTo(-0.068, 0.058);
  s.closePath();

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.016,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.006,
    bevelThickness: 0.006,
  });
  geo.center();
  return geo;
}

function createConsoleScreenTexture(
  phase: SentinelActivityPhaseId,
  registry: DisposableRegistry,
): THREE.Texture {
  if (typeof document === "undefined") {
    const data = new Uint8Array([16, 185, 129, 255]);
    const fallback = new THREE.DataTexture(data, 1, 1);
    fallback.needsUpdate = true;
    return registry.track(fallback);
  }

  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 300;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    const data = new Uint8Array([16, 185, 129, 255]);
    const fallback = new THREE.DataTexture(data, 1, 1);
    fallback.needsUpdate = true;
    return registry.track(fallback);
  }

  const palette =
    phase === "prompt-attack"
      ? {
          bg: "#12070c",
          border: "#f43f5e",
          accent: "#22d3ee",
          badge: "INTERCEPT ACTIVE",
          headline: "PROMPT GUARD // BLOCK",
          subline: "TURRETS LOCKED  |  QUARANTINE PRISM",
          bars: [0.92, 0.78, 0.96, 0.84, 0.65, 0.95, 0.88, 0.72, 0.9, 0.82],
          rows: [
            ["JAILBREAK PROBE", "VAPORIZED"],
            ["INTERCEPTOR A/B", "CYAN LOCK"],
            ["VAULT BYPASS", "0.00%"],
          ],
        }
      : phase === "pii-redact"
        ? {
            bg: "#130f05",
            border: "#f59e0b",
            accent: "#34d399",
            badge: "DLP SCRUBBER",
            headline: "PII REDACT // STREAM",
            subline: "SWEEPING EGRESS TOKENS IN FLIGHT",
            bars: [0.48, 0.72, 0.85, 0.64, 0.9, 0.56, 0.78, 0.62, 0.44, 0.52],
            rows: [
              ["CITIZEN ID / SSN", "[REDACTED]"],
              ["SECRET CREDENTIAL", "[SCRUBBED]"],
              ["CLEAN OUTPUT", "VERIFIED"],
            ],
          }
        : phase === "zero-leak-lock"
          ? {
              bg: "#051412",
              border: "#34d399",
              accent: "#fbbf24",
              badge: "ZERO-TRUST 100%",
              headline: "ZERO-LEAK SHIELD DOME",
              subline: "VAULT + SOC CONSOLE CROWNED",
              bars: [0.32, 0.36, 0.4, 0.38, 0.42, 0.35, 0.39, 0.41, 0.37, 0.34],
              rows: [
                ["INTEGRITY DOME", "LOCKED"],
                ["NONCE ISOLATION", "ENFORCED"],
                ["BYPASS PROBABILITY", "0.00%"],
              ],
            }
          : {
              bg: "#061310",
              border: "#10b981",
              accent: "#67e8f9",
              badge: "SAFE TRAFFIC",
              headline: "SENTINEL GUARDRAIL SOC",
              subline: "5-GATE ZERO-TRUST POLICY MONITOR",
              bars: [0.42, 0.54, 0.48, 0.62, 0.58, 0.46, 0.66, 0.52, 0.59, 0.49],
              rows: [
                ["AGENT TOKENS", "AUTHORIZED"],
                ["MCP SHA-256 PINS", "VERIFIED"],
                ["RISK POSTURE", "NOMINAL"],
              ],
            };

  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, 512, 300);

  // Subtle architectural grid
  ctx.strokeStyle = "rgba(148, 163, 184, 0.12)";
  ctx.lineWidth = 1;
  for (let gx = 32; gx < 512; gx += 32) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, 300);
    ctx.stroke();
  }
  for (let gy = 30; gy < 300; gy += 30) {
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(512, gy);
    ctx.stroke();
  }

  // Outer precision border
  ctx.strokeStyle = palette.border;
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, 496, 284);

  // Header strip
  ctx.fillStyle = palette.border;
  ctx.globalAlpha = 0.18;
  ctx.fillRect(10, 10, 492, 48);
  ctx.globalAlpha = 1;

  ctx.fillStyle = "#f8fafc";
  ctx.font = "bold 20px monospace";
  ctx.fillText(palette.headline, 24, 41);

  ctx.fillStyle = palette.accent;
  ctx.font = "bold 14px monospace";
  ctx.textAlign = "right";
  ctx.fillText(palette.badge, 488, 39);
  ctx.textAlign = "left";

  ctx.fillStyle = "#cbd5e1";
  ctx.font = "13px monospace";
  ctx.fillText(palette.subline, 24, 80);

  // Live telemetry bar graph
  const barBaseY = 176;
  const barMaxH = 74;
  for (let i = 0; i < palette.bars.length; i++) {
    const h = palette.bars[i] * barMaxH;
    const x = 24 + i * 24;
    ctx.fillStyle = i % 3 === 0 ? palette.accent : palette.border;
    ctx.fillRect(x, barBaseY - h, 16, h);
  }

  // Right-side policy shield emblem graphic
  ctx.save();
  ctx.translate(396, 138);
  ctx.strokeStyle = palette.border;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, 42, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = palette.accent;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(0, -28);
  ctx.lineTo(22, -16);
  ctx.lineTo(18, 12);
  ctx.lineTo(0, 28);
  ctx.lineTo(-18, 12);
  ctx.lineTo(-22, -16);
  ctx.closePath();
  ctx.stroke();
  ctx.fillStyle = palette.accent;
  ctx.globalAlpha = 0.25;
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.restore();

  // Telemetry readout rows
  for (let r = 0; r < palette.rows.length; r++) {
    const ry = 210 + r * 28;
    ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
    ctx.fillRect(24, ry - 18, 464, 22);
    ctx.fillStyle = "#94a3b8";
    ctx.font = "bold 13px monospace";
    ctx.fillText(palette.rows[r][0], 34, ry - 2);
    ctx.fillStyle = r === 2 ? palette.accent : "#f8fafc";
    ctx.textAlign = "right";
    ctx.fillText(palette.rows[r][1], 476, ry - 2);
    ctx.textAlign = "left";
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return registry.track(tex);
}

interface TurretRig {
  readonly root: THREE.Group;
  readonly yawGroup: THREE.Group;
  readonly pitchGroup: THREE.Group;
  readonly muzzleAnchor: THREE.Object3D;
  readonly collarMat: THREE.MeshStandardMaterial;
  readonly opticMat: THREE.MeshStandardMaterial;
  readonly baseYaw: number;
}

function buildInterceptorTurret(
  position: THREE.Vector3,
  pedestalHeight: number,
  baseYaw: number,
  materials: LivingSentinelSharedMaterials,
  pickableTargets: THREE.Object3D[],
): TurretRig {
  const root = new THREE.Group();
  root.position.copy(position);

  // Grounded armored octagonal plinth
  const plinth = new THREE.Mesh(
    new THREE.CylinderGeometry(0.46, 0.58, 0.16, 8),
    materials.carbonMat,
  );
  plinth.position.y = 0.08;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  plinth.userData.pickId = "interceptor-turret";
  root.add(plinth);
  pickableTargets.push(plinth);

  // Hydraulic armored pylon column
  const pylonH = Math.max(0.55, pedestalHeight - 0.16);
  const pylon = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.34, pylonH, 12),
    materials.titaniumMat,
  );
  pylon.position.y = 0.16 + pylonH * 0.5;
  pylon.castShadow = true;
  pylon.userData.pickId = "interceptor-turret";
  root.add(pylon);
  pickableTargets.push(pylon);

  // Glowing emerald policy collar ring
  const collarMat = new THREE.MeshStandardMaterial({
    color: 0x0f2521,
    emissive: 0x10b981,
    emissiveIntensity: 1.55,
    roughness: 0.22,
    metalness: 0.55,
  });
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.042, 10, 28), collarMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = pedestalHeight - 0.08;
  root.add(collar);

  // Articulated Yaw assembly
  const yawGroup = new THREE.Group();
  yawGroup.position.y = pedestalHeight;
  yawGroup.rotation.y = baseYaw;
  root.add(yawGroup);

  const yoke = new THREE.Mesh(
    new THREE.BoxGeometry(0.54, 0.24, 0.42),
    materials.carbonMat,
  );
  yoke.position.y = 0.12;
  yoke.castShadow = true;
  yoke.userData.pickId = "interceptor-turret";
  yawGroup.add(yoke);
  pickableTargets.push(yoke);

  // Articulated Pitch head (aiming along local +Z)
  const pitchGroup = new THREE.Group();
  pitchGroup.position.y = 0.24;
  yawGroup.add(pitchGroup);

  const housing = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, 0.3, 0.68),
    materials.titaniumMat,
  );
  housing.castShadow = true;
  housing.userData.pickId = "interceptor-turret";
  pitchGroup.add(housing);
  pickableTargets.push(housing);

  const crestCap = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.08, 0.52),
    materials.carbonMat,
  );
  crestCap.position.set(0, 0.17, -0.02);
  pitchGroup.add(crestCap);

  // Glowing optical targeting eye
  const opticMat = new THREE.MeshStandardMaterial({
    color: 0xecfeff,
    emissive: 0x22d3ee,
    emissiveIntensity: 1.85,
    roughness: 0.12,
    metalness: 0.2,
  });
  const opticEye = new THREE.Mesh(new THREE.SphereGeometry(0.085, 14, 12), opticMat);
  opticEye.position.set(0, 0.03, 0.34);
  pitchGroup.add(opticEye);

  // Twin policy interceptor rail barrels
  const barrelGeo = new THREE.CylinderGeometry(0.048, 0.056, 0.78, 12);
  barrelGeo.rotateX(Math.PI / 2);
  const railGlowMat = new THREE.MeshStandardMaterial({
    color: 0x0e2a2f,
    emissive: 0x22d3ee,
    emissiveIntensity: 1.5,
    roughness: 0.2,
    metalness: 0.4,
  });
  const railStripGeo = new THREE.BoxGeometry(0.028, 0.028, 0.64);

  for (const side of [-1, 1] as const) {
    const barrel = new THREE.Mesh(barrelGeo, materials.carbonMat);
    barrel.position.set(side * 0.15, -0.02, 0.58);
    barrel.castShadow = true;
    pitchGroup.add(barrel);

    const rail = new THREE.Mesh(railStripGeo, railGlowMat);
    rail.position.set(side * 0.15, 0.045, 0.56);
    pitchGroup.add(rail);

    const muzzleRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.058, 0.014, 8, 16),
      materials.goldMat,
    );
    muzzleRing.position.set(side * 0.15, -0.02, 0.95);
    pitchGroup.add(muzzleRing);
  }

  const muzzleAnchor = new THREE.Object3D();
  muzzleAnchor.position.set(0, -0.01, 0.98);
  pitchGroup.add(muzzleAnchor);

  return {
    root,
    yawGroup,
    pitchGroup,
    muzzleAnchor,
    collarMat,
    opticMat,
    baseYaw,
  };
}

interface BeamPair {
  readonly group: THREE.Group;
  readonly coreMesh: THREE.Mesh;
  readonly sheathMesh: THREE.Mesh;
  readonly coreMat: THREE.MeshBasicMaterial;
  readonly sheathMat: THREE.MeshBasicMaterial;
}

function createBeamPair(coreHex: number, sheathHex: number): BeamPair {
  const group = new THREE.Group();
  const coreGeo = new THREE.CylinderGeometry(0.036, 0.036, 1.0, 10, 1, false);
  const sheathGeo = new THREE.CylinderGeometry(0.095, 0.095, 1.0, 12, 1, true);

  const coreMat = new THREE.MeshBasicMaterial({
    color: coreHex,
    transparent: true,
    opacity: 0.96,
  });
  const sheathMat = new THREE.MeshBasicMaterial({
    color: sheathHex,
    transparent: true,
    opacity: 0.42,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const coreMesh = new THREE.Mesh(coreGeo, coreMat);
  const sheathMesh = new THREE.Mesh(sheathGeo, sheathMat);
  group.add(coreMesh, sheathMesh);
  group.visible = false;

  return { group, coreMesh, sheathMesh, coreMat, sheathMat };
}

function buildAttackerProbe(
  hullMat: THREE.MeshStandardMaterial,
  finMat: THREE.MeshStandardMaterial,
  coreMat: THREE.MeshStandardMaterial,
): THREE.Group {
  const probe = new THREE.Group();

  // Sharp forward faceted stealth dart fuselage along +X
  const noseGeo = new THREE.ConeGeometry(0.165, 0.78, 5);
  noseGeo.rotateZ(-Math.PI / 2);
  const nose = new THREE.Mesh(noseGeo, hullMat);
  nose.castShadow = true;
  probe.add(nose);

  // Glowing jagged payload core
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.125, 0), coreMat);
  core.position.x = -0.1;
  probe.add(core);

  // Swept jagged razor fins (dorsal, ventral, port, starboard)
  const finGeo = new THREE.BoxGeometry(0.36, 0.028, 0.24);
  const finOffsets: readonly [number, number, number, number][] = [
    [-0.14, 0.14, 0, 0.35],
    [-0.14, -0.14, 0, -0.35],
    [-0.16, 0, 0.16, 0.2],
    [-0.16, 0, -0.16, -0.2],
  ];
  for (let f = 0; f < finOffsets.length; f++) {
    const [fx, fy, fz, tilt] = finOffsets[f];
    const fin = new THREE.Mesh(finGeo, finMat);
    fin.position.set(fx, fy, fz);
    if (f < 2) {
      fin.rotation.z = tilt;
      fin.rotation.x = Math.PI / 2;
    } else {
      fin.rotation.y = tilt;
    }
    probe.add(fin);
  }

  // Trailing crimson thruster spike
  const tailGeo = new THREE.ConeGeometry(0.075, 0.34, 4);
  tailGeo.rotateZ(Math.PI / 2);
  const tail = new THREE.Mesh(tailGeo, coreMat);
  tail.position.x = -0.46;
  probe.add(tail);

  return probe;
}

export function createLivingSentinelActors(
  options: LivingSentinelActorsOptions,
): LivingSentinelActorsController {
  const { scene, registry, materials, pickableTargets } = options;
  const root = new THREE.Group();
  root.name = "LivingSentinelActorsRoot";
  scene.add(root);

  // Pre-allocated scratch vectors/quaternions (ZERO per-frame allocations!)
  const scratchA = new THREE.Vector3();
  const scratchB = new THREE.Vector3();
  const scratchC = new THREE.Vector3();
  const scratchDir = new THREE.Vector3();
  const scratchTarget = new THREE.Vector3();
  const scratchMuzzleA = new THREE.Vector3();
  const scratchMuzzleB = new THREE.Vector3();
  const scratchQuat = new THREE.Quaternion();
  const scratchCol = new THREE.Color();

  // =========================================================================
  // 1. SOC OPERATIONS COMMAND DAIS (Grounded on deckSouth front-left)
  // =========================================================================
  const stationCenter = new THREE.Vector3(-3.66, DECK_SURFACE_Y, 2.56);
  const daisGroup = new THREE.Group();
  daisGroup.position.copy(stationCenter);
  root.add(daisGroup);

  const daisBase = new THREE.Mesh(
    new THREE.CylinderGeometry(1.66, 1.8, 0.08, 8),
    materials.carbonMat,
  );
  daisBase.position.y = 0.04;
  daisBase.receiveShadow = true;
  daisGroup.add(daisBase);

  const daisRimMat = new THREE.MeshStandardMaterial({
    color: 0x0b1f1a,
    emissive: 0x10b981,
    emissiveIntensity: 1.45,
    roughness: 0.25,
    metalness: 0.65,
  });
  const daisRim = new THREE.Mesh(new THREE.TorusGeometry(1.7, 0.028, 10, 8), daisRimMat);
  daisRim.rotation.x = Math.PI / 2;
  daisRim.rotation.z = Math.PI / 8;
  daisRim.position.y = 0.085;
  daisGroup.add(daisRim);

  // =========================================================================
  // 2. SCULPTED EXPRESSIVE 3D AI SECURITY OPERATIONS ANALYST
  //    (Open bright smiling face, 3D eyes/catchlights, arched brows, sleek
  //     translucent cyan optical visor specs, back-tilted hair NEVER covering
  //     face, dark obsidian tactical hoodie/jacket + emerald shield crest)
  // =========================================================================
  const analystRoot = new THREE.Group();
  analystRoot.position.set(-4.26, DECK_SURFACE_Y + 0.08, 2.42);
  analystRoot.rotation.y = 0.54; // 3/4 heroic view toward camera & console
  root.add(analystRoot);

  // Materials tailored for crisp readability in both NORAD dark & Flood lighting
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xf4c5a3,
    emissive: 0x3f2314,
    emissiveIntensity: 0.2,
    roughness: 0.48,
    metalness: 0.04,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: 0x1c2536,
    emissive: 0x090d16,
    emissiveIntensity: 0.12,
    roughness: 0.46,
    metalness: 0.16,
  });
  const jacketMat = new THREE.MeshStandardMaterial({
    color: 0x1a2538,
    emissive: 0x09111d,
    emissiveIntensity: 0.18,
    roughness: 0.56,
    metalness: 0.24,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: 0x131b29,
    roughness: 0.64,
    metalness: 0.16,
  });
  const bootMat = new THREE.MeshStandardMaterial({
    color: 0x0d131d,
    roughness: 0.4,
    metalness: 0.5,
  });
  const emeraldPipingMat = new THREE.MeshStandardMaterial({
    color: 0x0f2f26,
    emissive: 0x10b981,
    emissiveIntensity: 1.65,
    roughness: 0.2,
    metalness: 0.5,
  });
  const cyanVisorFrameMat = new THREE.MeshStandardMaterial({
    color: 0x0e3b46,
    emissive: 0x22d3ee,
    emissiveIntensity: 1.75,
    roughness: 0.18,
    metalness: 0.65,
  });
  const cyanVisorLensMat = new THREE.MeshStandardMaterial({
    color: 0x67e8f9,
    emissive: 0x0891b2,
    emissiveIntensity: 0.45,
    roughness: 0.08,
    metalness: 0.15,
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
  });
  const scleraMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0x475569,
    emissiveIntensity: 0.34,
    roughness: 0.16,
    metalness: 0.0,
  });
  const irisMat = new THREE.MeshStandardMaterial({
    color: 0x1e40af,
    emissive: 0x172554,
    emissiveIntensity: 0.35,
    roughness: 0.12,
    metalness: 0.1,
  });
  const pupilMat = new THREE.MeshBasicMaterial({ color: 0x05080f });
  const catchlightMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const browMat = new THREE.MeshStandardMaterial({
    color: 0x1e2430,
    roughness: 0.55,
  });
  const smileMat = new THREE.MeshStandardMaterial({
    color: 0xd46a60,
    emissive: 0x4a1612,
    emissiveIntensity: 0.26,
    roughness: 0.4,
  });

  // Legs & Armored Cyber-Boots (grounded cleanly at y = 0)
  for (const side of [-1, 1] as const) {
    const legX = side * 0.12;

    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.12, 0.25), bootMat);
    boot.position.set(legX, 0.06, 0.035);
    boot.castShadow = true;
    analystRoot.add(boot);

    const soleGlow = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.025, 0.255), emeraldPipingMat);
    soleGlow.position.set(legX, 0.018, 0.035);
    analystRoot.add(soleGlow);

    const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.082, 0.32, 6, 12), pantsMat);
    shin.position.set(legX, 0.32, 0.0);
    shin.castShadow = true;
    analystRoot.add(shin);

    const kneePad = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.1, 0.05), materials.titaniumMat);
    kneePad.position.set(legX, 0.52, 0.072);
    analystRoot.add(kneePad);

    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.095, 0.3, 6, 12), pantsMat);
    thigh.position.set(legX, 0.72, 0.0);
    thigh.castShadow = true;
    analystRoot.add(thigh);
  }

  // Pelvis & Tactical Belt
  const pelvis = new THREE.Mesh(
    new THREE.CylinderGeometry(0.195, 0.18, 0.18, 16),
    pantsMat,
  );
  pelvis.scale.set(1.08, 1.0, 0.78);
  pelvis.position.set(0, 0.92, 0);
  analystRoot.add(pelvis);

  const belt = new THREE.Mesh(
    new THREE.CylinderGeometry(0.205, 0.205, 0.06, 16),
    materials.carbonMat,
  );
  belt.scale.set(1.08, 1.0, 0.8);
  belt.position.set(0, 0.98, 0);
  analystRoot.add(belt);

  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.065, 0.045), emeraldPipingMat);
  buckle.position.set(0, 0.98, 0.155);
  analystRoot.add(buckle);

  // Articulated Upper Torso Group
  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, 1.0, 0);
  analystRoot.add(torsoGroup);

  const torsoMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.245, 0.192, 0.56, 18),
    jacketMat,
  );
  torsoMesh.scale.set(1.14, 1.0, 0.78);
  torsoMesh.position.set(0, 0.28, 0);
  torsoMesh.castShadow = true;
  torsoMesh.userData.pickId = "soc-analyst";
  torsoGroup.add(torsoMesh);
  pickableTargets.push(torsoMesh);

  // Center tactical zipper + glowing emerald chest piping seams
  const zipper = new THREE.Mesh(
    new THREE.BoxGeometry(0.024, 0.52, 0.03),
    materials.titaniumMat,
  );
  zipper.position.set(0, 0.28, 0.178);
  torsoGroup.add(zipper);

  for (const side of [-1, 1] as const) {
    const lapelPiping = new THREE.Mesh(
      new THREE.BoxGeometry(0.016, 0.46, 0.025),
      emeraldPipingMat,
    );
    lapelPiping.position.set(side * 0.075, 0.29, 0.172);
    lapelPiping.rotation.z = side * -0.08;
    torsoGroup.add(lapelPiping);
  }

  // Sculpted Glowing Emerald Shield Crest on Chest
  const shieldCrest = new THREE.Mesh(createShieldCrestGeometry(), emeraldPipingMat);
  shieldCrest.position.set(0.115, 0.36, 0.186);
  shieldCrest.rotation.y = 0.2;
  torsoGroup.add(shieldCrest);

  // Tactical Hoodie Collar & Folded Back Hood (strictly behind neck at -Z)
  const collarRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.145, 0.044, 10, 22),
    jacketMat,
  );
  collarRing.rotation.x = Math.PI / 2 + 0.12;
  collarRing.position.set(0, 0.555, -0.01);
  torsoGroup.add(collarRing);

  const backHood = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
    jacketMat,
  );
  backHood.scale.set(1.12, 0.72, 0.92);
  backHood.rotation.x = -1.15;
  backHood.position.set(0, 0.48, -0.155);
  torsoGroup.add(backHood);

  // Left Arm (+X local -> reaches naturally toward Guardrail Command Console!)
  const leftArmGroup = new THREE.Group();
  leftArmGroup.position.set(0.3, 0.48, 0.02);
  torsoGroup.add(leftArmGroup);

  const leftShoulder = new THREE.Mesh(new THREE.SphereGeometry(0.095, 12, 10), jacketMat);
  leftArmGroup.add(leftShoulder);

  const leftUpperArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.24, 6, 10), jacketMat);
  leftUpperArm.position.set(0.02, -0.15, 0.03);
  leftUpperArm.rotation.x = -0.35;
  leftUpperArm.castShadow = true;
  leftArmGroup.add(leftUpperArm);

  const leftForearmGroup = new THREE.Group();
  leftForearmGroup.position.set(0.03, -0.28, 0.1);
  leftArmGroup.add(leftForearmGroup);

  const leftForearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.062, 0.23, 6, 10), jacketMat);
  leftForearm.position.set(0.02, -0.04, 0.15);
  leftForearm.rotation.x = Math.PI * 0.46;
  leftForearmGroup.add(leftForearm);

  const leftCuff = new THREE.Mesh(
    new THREE.TorusGeometry(0.064, 0.013, 8, 16),
    emeraldPipingMat,
  );
  leftCuff.position.set(0.025, -0.055, 0.27);
  leftForearmGroup.add(leftCuff);

  const leftHand = new THREE.Mesh(new THREE.SphereGeometry(0.058, 12, 10), skinMat);
  leftHand.scale.set(0.95, 0.78, 1.2);
  leftHand.position.set(0.03, -0.06, 0.32);
  leftForearmGroup.add(leftHand);

  // Right Arm (-X local -> holds glowing biometric wrist-pad / shield verification)
  const rightArmGroup = new THREE.Group();
  rightArmGroup.position.set(-0.3, 0.48, 0.02);
  torsoGroup.add(rightArmGroup);

  const rightShoulder = new THREE.Mesh(new THREE.SphereGeometry(0.095, 12, 10), jacketMat);
  rightArmGroup.add(rightShoulder);

  const rightUpperArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.24, 6, 10), jacketMat);
  rightUpperArm.position.set(-0.02, -0.15, 0.02);
  rightUpperArm.rotation.x = -0.25;
  rightUpperArm.castShadow = true;
  rightArmGroup.add(rightUpperArm);

  const rightForearmGroup = new THREE.Group();
  rightForearmGroup.position.set(-0.03, -0.29, 0.07);
  rightArmGroup.add(rightForearmGroup);

  const rightForearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.062, 0.23, 6, 10), jacketMat);
  rightForearm.position.set(0.04, -0.02, 0.13);
  rightForearm.rotation.x = Math.PI * 0.42;
  rightForearm.rotation.z = 0.25;
  rightForearmGroup.add(rightForearm);

  const wristPad = new THREE.Mesh(
    new THREE.BoxGeometry(0.11, 0.024, 0.15),
    cyanVisorFrameMat,
  );
  wristPad.position.set(0.06, 0.04, 0.19);
  wristPad.rotation.z = -0.35;
  rightForearmGroup.add(wristPad);

  const rightHand = new THREE.Mesh(new THREE.SphereGeometry(0.058, 12, 10), skinMat);
  rightHand.scale.set(0.95, 0.78, 1.18);
  rightHand.position.set(0.08, -0.02, 0.28);
  rightForearmGroup.add(rightHand);

  // Articulated Sculpted 3D Head Group
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.62, 0.01);
  torsoGroup.add(headGroup);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.082, 0.14, 14), skinMat);
  neck.position.set(0, -0.01, 0);
  headGroup.add(neck);

  // Refined oval head cranium (100% open & bright on +Z!)
  const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.215, 28, 22), skinMat);
  headMesh.scale.set(0.94, 1.06, 0.97);
  headMesh.position.set(0, 0.185, 0);
  headMesh.castShadow = true;
  headMesh.userData.pickId = "soc-analyst";
  headGroup.add(headMesh);
  pickableTargets.push(headMesh);

  // Ears & subtle comms earpiece
  for (const side of [-1, 1] as const) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 8), skinMat);
    ear.scale.set(0.55, 1.18, 0.82);
    ear.position.set(side * 0.198, 0.175, -0.01);
    headGroup.add(ear);
  }
  const earpiece = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.024, 12), cyanVisorFrameMat);
  earpiece.rotation.z = Math.PI / 2;
  earpiece.position.set(-0.216, 0.18, -0.005);
  headGroup.add(earpiece);

  // Distinct 3D Expressive Eyes (white sclera + sapphire iris + pupil + bright catchlight)
  const eyeGeo = new THREE.SphereGeometry(0.036, 14, 12);
  const irisGeo = new THREE.SphereGeometry(0.022, 14, 10);
  const pupilGeo = new THREE.SphereGeometry(0.012, 10, 8);
  const catchGeo = new THREE.SphereGeometry(0.0072, 8, 8);

  for (const side of [-1, 1] as const) {
    const eyeSocket = new THREE.Group();
    eyeSocket.position.set(side * 0.072, 0.21, 0.184);
    eyeSocket.rotation.y = side * 0.16;
    headGroup.add(eyeSocket);

    const sclera = new THREE.Mesh(eyeGeo, scleraMat);
    sclera.scale.set(1.06, 0.92, 0.62);
    eyeSocket.add(sclera);

    const iris = new THREE.Mesh(irisGeo, irisMat);
    iris.scale.set(1.0, 1.0, 0.55);
    iris.position.set(0, 0, 0.015);
    eyeSocket.add(iris);

    const pupil = new THREE.Mesh(pupilGeo, pupilMat);
    pupil.scale.set(1.0, 1.0, 0.5);
    pupil.position.set(0, 0, 0.023);
    eyeSocket.add(pupil);

    const catchlight = new THREE.Mesh(catchGeo, catchlightMat);
    catchlight.position.set(0.01, 0.01, 0.028);
    eyeSocket.add(catchlight);
  }

  // Arched Eyebrows (expressive micro-motion group)
  const browsGroup = new THREE.Group();
  browsGroup.position.set(0, 0.264, 0.188);
  headGroup.add(browsGroup);

  const browGeo = new THREE.TorusGeometry(0.044, 0.009, 8, 16, Math.PI * 0.68);
  for (const side of [-1, 1] as const) {
    const brow = new THREE.Mesh(browGeo, browMat);
    brow.position.set(side * 0.074, -0.02, 0);
    brow.rotation.z = Math.PI * 0.16;
    brow.rotation.y = side * 0.18;
    browsGroup.add(brow);
  }

  // Sculpted Nose
  const nose = new THREE.Mesh(new THREE.CapsuleGeometry(0.018, 0.036, 6, 10), skinMat);
  nose.position.set(0, 0.162, 0.205);
  nose.rotation.x = 0.22;
  headGroup.add(nose);

  // Open Bright Smiling Mouth (upward coral-rose curve + subtle white smile highlight)
  const smileArc = new THREE.Mesh(
    new THREE.TorusGeometry(0.046, 0.01, 8, 18, Math.PI * 0.72),
    smileMat,
  );
  smileArc.position.set(0, 0.125, 0.188);
  smileArc.rotation.z = Math.PI + Math.PI * 0.14;
  smileArc.rotation.x = -0.14;
  headGroup.add(smileArc);

  const smileTooth = new THREE.Mesh(
    new THREE.TorusGeometry(0.036, 0.0055, 6, 14, Math.PI * 0.58),
    catchlightMat,
  );
  smileTooth.position.set(0, 0.129, 0.186);
  smileTooth.rotation.z = Math.PI + Math.PI * 0.21;
  headGroup.add(smileTooth);

  // Sleek Translucent Cyan Optical Visor Specs (crystal clear so 3D eyes shine right through!)
  const visorGroup = new THREE.Group();
  visorGroup.position.set(0, 0.212, 0.214);
  headGroup.add(visorGroup);

  const browBridge = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.016, 0.018),
    cyanVisorFrameMat,
  );
  browBridge.position.set(0, 0.042, 0.004);
  visorGroup.add(browBridge);

  const lensGeo = new THREE.BoxGeometry(0.126, 0.076, 0.008);
  for (const side of [-1, 1] as const) {
    const lens = new THREE.Mesh(lensGeo, cyanVisorLensMat);
    lens.position.set(side * 0.078, 0.0, 0.0);
    lens.rotation.y = side * -0.14;
    visorGroup.add(lens);

    const templeArm = new THREE.Mesh(
      new THREE.BoxGeometry(0.012, 0.014, 0.24),
      cyanVisorFrameMat,
    );
    templeArm.position.set(side * 0.182, 0.012, -0.11);
    visorGroup.add(templeArm);
  }

  // Back-Tilted Sculpted Hair (STRICTLY thetaLength <= PI*0.46, tilted backward so forehead & face are 100% open!)
  const crownHair = new THREE.Mesh(
    new THREE.SphereGeometry(0.224, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.45),
    hairMat,
  );
  crownHair.scale.set(0.98, 1.04, 1.02);
  crownHair.rotation.x = -0.62;
  crownHair.position.set(0, 0.22, -0.082);
  headGroup.add(crownHair);

  const backHair = new THREE.Mesh(
    new THREE.SphereGeometry(0.218, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.5),
    hairMat,
  );
  backHair.scale.set(0.96, 1.02, 0.96);
  backHair.rotation.x = -1.42;
  backHair.position.set(0, 0.165, -0.075);
  headGroup.add(backHair);

  for (const side of [-1, 1] as const) {
    const sideLock = new THREE.Mesh(new THREE.CapsuleGeometry(0.044, 0.11, 6, 10), hairMat);
    sideLock.position.set(side * 0.188, 0.215, -0.068);
    sideLock.rotation.x = -0.35;
    headGroup.add(sideLock);
  }

  // =========================================================================
  // 3. ILLUMINATED PROMPT-GUARD & TOOL-POLICY COMMAND CONSOLE
  // =========================================================================
  const consoleGroup = new THREE.Group();
  consoleGroup.position.set(-2.96, DECK_SURFACE_Y + 0.08, 2.66);
  consoleGroup.rotation.y = -0.38;
  root.add(consoleGroup);

  const deskBase = new THREE.Mesh(
    new THREE.BoxGeometry(0.92, 0.12, 0.56),
    materials.carbonMat,
  );
  deskBase.position.y = 0.06;
  deskBase.castShadow = true;
  deskBase.receiveShadow = true;
  deskBase.userData.pickId = "soc-analyst";
  consoleGroup.add(deskBase);
  pickableTargets.push(deskBase);

  for (const side of [-1, 1] as const) {
    const pillar = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.88, 0.34),
      materials.titaniumMat,
    );
    pillar.position.set(side * 0.32, 0.54, 0);
    pillar.castShadow = true;
    consoleGroup.add(pillar);
  }

  const deckTop = new THREE.Mesh(
    new THREE.BoxGeometry(1.08, 0.09, 0.62),
    materials.carbonMat,
  );
  deckTop.position.set(0, 0.99, 0.04);
  deckTop.rotation.x = 0.24;
  deckTop.castShadow = true;
  deckTop.userData.pickId = "soc-analyst";
  consoleGroup.add(deckTop);
  pickableTargets.push(deckTop);

  // Tactile illuminated console keypad strips
  const keypadMat = new THREE.MeshStandardMaterial({
    color: 0x0b2520,
    emissive: 0x10b981,
    emissiveIntensity: 1.5,
    roughness: 0.2,
  });
  for (let k = 0; k < 6; k++) {
    const key = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.022, 0.16), keypadMat);
    key.position.set(-0.37 + k * 0.148, 1.045, 0.08);
    key.rotation.x = 0.24;
    consoleGroup.add(key);
  }

  // Pre-baked 4-phase CanvasTexture Holo-Display (ZERO per-frame redraws!)
  const consoleTextures: Record<SentinelActivityPhaseId, THREE.Texture> = {
    "safe-traffic": createConsoleScreenTexture("safe-traffic", registry),
    "prompt-attack": createConsoleScreenTexture("prompt-attack", registry),
    "pii-redact": createConsoleScreenTexture("pii-redact", registry),
    "zero-leak-lock": createConsoleScreenTexture("zero-leak-lock", registry),
  };

  const mainScreenMat = new THREE.MeshBasicMaterial({
    map: consoleTextures["safe-traffic"],
    transparent: true,
    opacity: 0.95,
    side: THREE.DoubleSide,
  });
  const mainScreenFrame = new THREE.Mesh(
    new THREE.BoxGeometry(1.16, 0.7, 0.032),
    materials.titaniumMat,
  );
  mainScreenFrame.position.set(0, 1.48, -0.18);
  mainScreenFrame.rotation.x = -0.1;
  mainScreenFrame.userData.pickId = "soc-analyst";
  consoleGroup.add(mainScreenFrame);
  pickableTargets.push(mainScreenFrame);

  const mainScreenPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(1.08, 0.63),
    mainScreenMat,
  );
  mainScreenPlane.position.set(0, 1.48, -0.16);
  mainScreenPlane.rotation.x = -0.1;
  consoleGroup.add(mainScreenPlane);

  // Floating Holo Shield Projector floating gracefully above console right corner
  const consoleHoloShieldMat = new THREE.MeshStandardMaterial({
    color: 0x34d399,
    emissive: 0x10b981,
    emissiveIntensity: 1.65,
    transparent: true,
    opacity: 0.78,
    roughness: 0.15,
    metalness: 0.3,
  });
  const consoleHoloShield = new THREE.Mesh(createShieldCrestGeometry(), consoleHoloShieldMat);
  consoleHoloShield.scale.set(1.42, 1.42, 1.42);
  consoleHoloShield.position.set(0.76, 1.62, -0.06);
  consoleGroup.add(consoleHoloShield);

  // =========================================================================
  // 4. DUAL AUTONOMOUS EMERALD POLICY INTERCEPTOR TURRETS + CYAN BEAMS
  // =========================================================================
  const turretAlpha = buildInterceptorTurret(
    new THREE.Vector3(2.65, DECK_SURFACE_Y, 2.38),
    1.18,
    -2.25,
    materials,
    pickableTargets,
  );
  root.add(turretAlpha.root);

  const turretBeta = buildInterceptorTurret(
    new THREE.Vector3(-0.08, DECK_SURFACE_Y, -2.18),
    2.22,
    0.35,
    materials,
    pickableTargets,
  );
  root.add(turretBeta.root);

  const beamAlpha = createBeamPair(0xe0f2fe, 0x22d3ee);
  const beamBeta = createBeamPair(0xe0f2fe, 0x22d3ee);
  const quarantineTetherBeam = createBeamPair(0xfef3c7, 0xf59e0b);
  root.add(beamAlpha.group, beamBeta.group, quarantineTetherBeam.group);

  // Mid-flight Cyan Interception Burst Shockwave
  const burstGroup = new THREE.Group();
  burstGroup.visible = false;
  root.add(burstGroup);

  const burstRingMat = new THREE.MeshBasicMaterial({
    color: 0x22d3ee,
    transparent: true,
    opacity: 0.88,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const burstRingOuter = new THREE.Mesh(
    new THREE.TorusGeometry(0.46, 0.036, 10, 28),
    burstRingMat,
  );
  const burstRingInner = new THREE.Mesh(
    new THREE.TorusGeometry(0.28, 0.028, 8, 22),
    burstRingMat,
  );
  const burstCoreMat = new THREE.MeshBasicMaterial({
    color: 0xe0f2fe,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const burstCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 1), burstCoreMat);
  burstGroup.add(burstRingOuter, burstRingInner, burstCore);

  // =========================================================================
  // 5. SLEEK CRIMSON JAGGED PROMPT-INJECTION ATTACKER PROBES (6 units)
  // =========================================================================
  const probeHullMat = new THREE.MeshStandardMaterial({
    color: 0x450a18,
    emissive: 0xbe123c,
    emissiveIntensity: 0.95,
    roughness: 0.28,
    metalness: 0.72,
  });
  const probeFinMat = new THREE.MeshStandardMaterial({
    color: 0xf43f5e,
    emissive: 0xe11d48,
    emissiveIntensity: 1.55,
    roughness: 0.22,
    metalness: 0.55,
  });
  const probeCoreMat = new THREE.MeshStandardMaterial({
    color: 0xffedd5,
    emissive: 0xfb7185,
    emissiveIntensity: 1.9,
    roughness: 0.15,
    metalness: 0.3,
  });

  const probeCount = 6;
  const attackerProbes: THREE.Group[] = [];
  for (let i = 0; i < probeCount; i++) {
    const p = buildAttackerProbe(probeHullMat, probeFinMat, probeCoreMat);
    p.visible = false;
    root.add(p);
    attackerProbes.push(p);
  }

  // =========================================================================
  // 6. AMBER QUARANTINE PRISM (Inside Quarantine Chamber bay)
  // =========================================================================
  const prismGroup = new THREE.Group();
  prismGroup.position.copy(QUARANTINE_PRISM_POS);
  root.add(prismGroup);

  const prismCrystalGeo = new THREE.OctahedronGeometry(0.76, 0);
  prismCrystalGeo.scale(0.86, 1.38, 0.86);
  const prismMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xd97706,
    emissiveIntensity: 0.85,
    roughness: 0.14,
    metalness: 0.25,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const prismMesh = new THREE.Mesh(prismCrystalGeo, prismMat);
  prismMesh.userData.pickId = "quarantine-bay";
  prismGroup.add(prismMesh);
  pickableTargets.push(prismMesh);

  const prismWireMat = new THREE.LineBasicMaterial({
    color: 0xfbbf24,
    transparent: true,
    opacity: 0.85,
  });
  const prismWire = new THREE.LineSegments(
    new THREE.EdgesGeometry(prismCrystalGeo),
    prismWireMat,
  );
  prismGroup.add(prismWire);

  const prismRingMat = new THREE.MeshStandardMaterial({
    color: 0x451a03,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.45,
    roughness: 0.22,
    metalness: 0.65,
  });
  const prismRingA = new THREE.Mesh(new THREE.TorusGeometry(0.88, 0.032, 10, 32), prismRingMat);
  const prismRingB = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.026, 8, 28), prismRingMat);
  prismRingA.rotation.x = Math.PI / 2;
  prismRingB.rotation.x = Math.PI / 3;
  prismGroup.add(prismRingA, prismRingB);

  const trappedCoreMat = new THREE.MeshStandardMaterial({
    color: 0xffe4e6,
    emissive: 0xf43f5e,
    emissiveIntensity: 1.75,
    roughness: 0.18,
    metalness: 0.4,
  });
  const trappedCore = new THREE.Mesh(new THREE.IcosahedronGeometry(0.24, 0), trappedCoreMat);
  prismGroup.add(trappedCore);

  // =========================================================================
  // 7. VERIFIED SAFE AGENT TOKEN CAPSULES (10 emerald-white shuttles)
  // =========================================================================
  const safeTokenCount = 10;
  const safeTokenCoreGeo = new THREE.OctahedronGeometry(0.14, 1);
  safeTokenCoreGeo.scale(1.62, 0.78, 0.78);
  const safeTokenHaloGeo = new THREE.TorusGeometry(0.19, 0.022, 8, 20);
  safeTokenHaloGeo.rotateY(Math.PI / 2);

  interface SafeTokenUnit {
    readonly group: THREE.Group;
    readonly coreMat: THREE.MeshStandardMaterial;
    readonly haloMat: THREE.MeshBasicMaterial;
    readonly haloMesh: THREE.Mesh;
  }

  const safeTokens: SafeTokenUnit[] = [];
  for (let i = 0; i < safeTokenCount; i++) {
    const unitGroup = new THREE.Group();
    const coreMat = new THREE.MeshStandardMaterial({
      color: 0xecfdf5,
      emissive: 0x10b981,
      emissiveIntensity: 1.55,
      roughness: 0.16,
      metalness: 0.32,
    });
    const haloMat = new THREE.MeshBasicMaterial({
      color: 0x6ee7b7,
      transparent: true,
      opacity: 0.85,
    });
    const core = new THREE.Mesh(safeTokenCoreGeo, coreMat);
    const haloMesh = new THREE.Mesh(safeTokenHaloGeo, haloMat);
    unitGroup.add(core, haloMesh);
    root.add(unitGroup);
    safeTokens.push({ group: unitGroup, coreMat, haloMat, haloMesh });
  }

  // =========================================================================
  // 8. PHASE 3 SIGNATURE: SWEEPING AMBER DLP SCANNER RING
  // =========================================================================
  const dlpScannerGroup = new THREE.Group();
  dlpScannerGroup.position.set(0, 0.08, 0);
  dlpScannerGroup.visible = false;
  root.add(dlpScannerGroup);

  const dlpRingMat = new THREE.MeshStandardMaterial({
    color: 0x451a03,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.75,
    roughness: 0.22,
    metalness: 0.75,
  });
  const dlpMainRing = new THREE.Mesh(new THREE.TorusGeometry(1.74, 0.068, 14, 44), dlpRingMat);
  dlpMainRing.rotation.y = Math.PI / 2;
  dlpScannerGroup.add(dlpMainRing);

  const dlpLaserDiscMat = new THREE.MeshBasicMaterial({
    color: 0xfbbf24,
    transparent: true,
    opacity: 0.2,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const dlpLaserDisc = new THREE.Mesh(new THREE.CircleGeometry(1.68, 32), dlpLaserDiscMat);
  dlpLaserDisc.rotation.y = Math.PI / 2;
  dlpScannerGroup.add(dlpLaserDisc);

  const dlpPodGeo = new THREE.BoxGeometry(0.24, 0.16, 0.16);
  for (let p = 0; p < 4; p++) {
    const ang = (p * Math.PI) / 2 + Math.PI / 4;
    const pod = new THREE.Mesh(dlpPodGeo, materials.goldMat);
    pod.position.set(0, Math.sin(ang) * 1.74, Math.cos(ang) * 1.74);
    pod.rotation.x = -ang;
    dlpScannerGroup.add(pod);
  }

  // =========================================================================
  // 9. PHASE 4 SIGNATURE: EMERALD INTEGRITY SHIELD DOME (Vault + Console)
  // =========================================================================
  const vaultDomeGroup = new THREE.Group();
  vaultDomeGroup.position.set(VAULT_CENTER.x, -0.35, VAULT_CENTER.z);
  vaultDomeGroup.visible = false;
  root.add(vaultDomeGroup);

  const domeGeo = new THREE.SphereGeometry(2.28, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.66);
  const vaultDomeMat = new THREE.MeshStandardMaterial({
    color: 0x34d399,
    emissive: 0x10b981,
    emissiveIntensity: 1.15,
    roughness: 0.12,
    metalness: 0.25,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const vaultDomeShell = new THREE.Mesh(domeGeo, vaultDomeMat);
  vaultDomeGroup.add(vaultDomeShell);

  const vaultDomeWireMat = new THREE.LineBasicMaterial({
    color: 0x6ee7b7,
    transparent: true,
    opacity: 0.72,
  });
  const vaultDomeWire = new THREE.LineSegments(
    new THREE.WireframeGeometry(new THREE.IcosahedronGeometry(2.3, 1)),
    vaultDomeWireMat,
  );
  vaultDomeGroup.add(vaultDomeWire);

  const vaultCrownRingA = new THREE.Mesh(
    new THREE.TorusGeometry(2.38, 0.046, 10, 56),
    materials.goldMat,
  );
  vaultCrownRingA.rotation.x = Math.PI / 2;
  vaultCrownRingA.position.y = 0.2;
  vaultDomeGroup.add(vaultCrownRingA);

  const vaultCrownRingB = new THREE.Mesh(
    new THREE.TorusGeometry(1.96, 0.036, 10, 48),
    emeraldPipingMat,
  );
  vaultCrownRingB.rotation.x = Math.PI / 2;
  vaultCrownRingB.position.y = 1.48;
  vaultDomeGroup.add(vaultCrownRingB);

  // Protective Emerald Integrity Canopy over SOC Analyst + Console
  const consoleCanopyGroup = new THREE.Group();
  consoleCanopyGroup.position.set(stationCenter.x, DECK_SURFACE_Y + 0.08, stationCenter.z);
  consoleCanopyGroup.visible = false;
  root.add(consoleCanopyGroup);

  const canopyGeo = new THREE.SphereGeometry(1.96, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.48);
  const consoleCanopyMat = new THREE.MeshStandardMaterial({
    color: 0x34d399,
    emissive: 0x10b981,
    emissiveIntensity: 1.0,
    roughness: 0.14,
    metalness: 0.2,
    transparent: true,
    opacity: 0.18,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const consoleCanopyMesh = new THREE.Mesh(canopyGeo, consoleCanopyMat);
  consoleCanopyMesh.position.y = 0.52;
  consoleCanopyGroup.add(consoleCanopyMesh);

  const consoleCanopyHalo = new THREE.Mesh(
    new THREE.TorusGeometry(1.72, 0.034, 10, 44),
    emeraldPipingMat,
  );
  consoleCanopyHalo.rotation.x = Math.PI / 2;
  consoleCanopyHalo.position.y = 2.12;
  consoleCanopyGroup.add(consoleCanopyHalo);

  // =========================================================================
  // SMOOTH INTERPOLATED ANIMATION STATE (Zero allocation per frame!)
  // =========================================================================
  let lastAppliedScreenPhase: SentinelActivityPhaseId = "safe-traffic";
  let turretFireBlend = 0;
  let dlpBlend = 0;
  let shieldBlend = 0;
  let probeBlend = 0;
  let alertnessBlend = 0;

  const orientBeam = (
    beam: BeamPair,
    start: THREE.Vector3,
    end: THREE.Vector3,
    intensity: number,
  ) => {
    scratchDir.subVectors(end, start);
    const len = scratchDir.length();
    if (len < 0.05 || intensity < 0.05) {
      beam.group.visible = false;
      return;
    }
    beam.group.visible = true;
    beam.group.position.addVectors(start, end).multiplyScalar(0.5);
    scratchDir.divideScalar(len);
    scratchQuat.setFromUnitVectors(UP_AXIS, scratchDir);
    beam.group.quaternion.copy(scratchQuat);
    const radiusScale = 0.72 + intensity * 0.45;
    beam.coreMesh.scale.set(radiusScale, len, radiusScale);
    beam.sheathMesh.scale.set(radiusScale * 1.15, len, radiusScale * 1.15);
    beam.coreMat.opacity = Math.min(1, 0.55 + intensity * 0.45);
    beam.sheathMat.opacity = Math.min(0.65, intensity * 0.48);
  };

  const aimTurretAt = (turret: TurretRig, targetWorld: THREE.Vector3, dt: number) => {
    scratchA.copy(turret.root.position);
    scratchA.y += turret.yawGroup.position.y + turret.pitchGroup.position.y;
    scratchDir.subVectors(targetWorld, scratchA);
    const horizDist = Math.max(0.001, Math.hypot(scratchDir.x, scratchDir.z));
    const targetYaw = Math.atan2(scratchDir.x, scratchDir.z);
    const targetPitch = -Math.atan2(scratchDir.y, horizDist);

    // Shortest angular delta for yaw
    let dyaw = targetYaw - turret.yawGroup.rotation.y;
    while (dyaw > Math.PI) dyaw -= Math.PI * 2;
    while (dyaw < -Math.PI) dyaw += Math.PI * 2;
    const alpha = 1 - Math.exp(-14.0 * dt);
    turret.yawGroup.rotation.y += dyaw * alpha;
    turret.pitchGroup.rotation.x = dampValue(
      turret.pitchGroup.rotation.x,
      Math.max(-0.65, Math.min(0.55, targetPitch)),
      14.0,
      dt,
    );
  };

  const update = (input: LivingSentinelUpdateInput): void => {
    const dt = Math.min(0.05, Math.max(0, input.dt));
    const t = input.elapsedSec;
    const effectivePhase: SentinelActivityPhaseId = input.rugPullActive
      ? "prompt-attack"
      : input.phase;
    const targets = computeActorChoreography(effectivePhase, t);

    // Swap pre-baked CanvasTexture only on phase change
    if (lastAppliedScreenPhase !== effectivePhase) {
      lastAppliedScreenPhase = effectivePhase;
      mainScreenMat.map = consoleTextures[effectivePhase];
      mainScreenMat.needsUpdate = true;
    }

    // Crisp fast transitions so SwiftShader screenshots reflect phase clicks immediately!
    turretFireBlend = dampValue(turretFireBlend, targets.turretFirePower, 14.0, dt);
    dlpBlend = dampValue(dlpBlend, targets.dlpScannerActive, 14.0, dt);
    shieldBlend = dampValue(shieldBlend, targets.shieldDomeOpacity, 12.0, dt);
    probeBlend = dampValue(probeBlend, targets.probeSurgeWeight, 14.0, dt);
    alertnessBlend = dampValue(alertnessBlend, targets.analystAlertness, 10.0, dt);

    // --- 1. SOC ANALYST BREATHING, GAZE & CONSOLE INTERACTION ---
    const breath = Math.sin(t * 2.1);
    torsoGroup.position.y = 1.0 + breath * 0.014;
    torsoGroup.rotation.x = 0.03 + alertnessBlend * 0.07; // leans attentively in attack mode
    torsoGroup.rotation.y = Math.sin(t * 0.65) * 0.05;

    // Head glances smoothly between console and tunnel corridor
    const gazeSweep = Math.sin(t * 0.95) * 0.2 + alertnessBlend * 0.14;
    headGroup.rotation.y = gazeSweep;
    headGroup.rotation.x = -0.04 + Math.sin(t * 1.4) * 0.045 - alertnessBlend * 0.03;
    browsGroup.position.y = 0.264 + alertnessBlend * 0.008;

    // Left arm actively operates illuminated Guardrail Console touch deck (cleanly clear of monitor)
    const typingSpeed = 4.2 + targets.analystConsoleActivity * 5.2;
    leftArmGroup.rotation.x = -0.22 - targets.analystConsoleActivity * 0.1 + Math.sin(t * 1.8) * 0.035;
    leftArmGroup.rotation.z = 0.28 + Math.sin(t * typingSpeed) * 0.035;
    leftForearmGroup.rotation.x = -0.06 + Math.sin(t * typingSpeed + 0.6) * 0.08;

    // Right arm checks biometric wrist-pad or elevates for Zero-Leak Shield verification
    rightArmGroup.rotation.x = -0.26 - targets.analystVerifyGesture * 0.42 + Math.cos(t * 1.5) * 0.04;
    rightArmGroup.rotation.z = -0.14 - targets.analystVerifyGesture * 0.16;
    rightForearmGroup.rotation.x = -0.16 - targets.analystVerifyGesture * 0.24;

    // Console accent color matches active phase
    if (effectivePhase === "prompt-attack") {
      scratchCol.setHex(0xf43f5e);
      daisRimMat.emissive.setHex(0xf43f5e);
      keypadMat.emissive.setHex(0x22d3ee);
      consoleHoloShieldMat.emissive.setHex(0x22d3ee);
    } else if (effectivePhase === "pii-redact") {
      scratchCol.setHex(0xf59e0b);
      daisRimMat.emissive.setHex(0xf59e0b);
      keypadMat.emissive.setHex(0xf59e0b);
      consoleHoloShieldMat.emissive.setHex(0xf59e0b);
    } else if (effectivePhase === "zero-leak-lock") {
      scratchCol.setHex(0x34d399);
      daisRimMat.emissive.setHex(0x34d399);
      keypadMat.emissive.setHex(0x34d399);
      consoleHoloShieldMat.emissive.setHex(0xfbbf24);
    } else {
      scratchCol.setHex(0x10b981);
      daisRimMat.emissive.setHex(0x10b981);
      keypadMat.emissive.setHex(0x10b981);
      consoleHoloShieldMat.emissive.setHex(0x10b981);
    }
    consoleHoloShield.rotation.y = t * 1.35;
    consoleHoloShield.position.y = 1.62 + Math.sin(t * 2.4) * 0.04;

    // --- 2. CRIMSON JAGGED ATTACKER PROBES ---
    const probesActive = effectivePhase === "prompt-attack" || effectivePhase === "zero-leak-lock";
    // Active mid-flight intercept coordinates in open window between Gate L3 & L4 for dual cyan V-beam lock!
    const interceptX = 0.96 + Math.sin(t * 2.1) * 0.28;
    const interceptY = 0.42 + Math.cos(t * 2.6) * 0.16;
    const interceptZ = 0.24 + Math.sin(t * 1.8) * 0.18;
    scratchTarget.set(interceptX, interceptY, interceptZ);

    for (let i = 0; i < probeCount; i++) {
      const probe = attackerProbes[i];
      if (!probesActive || probeBlend < 0.08) {
        probe.visible = false;
        continue;
      }

      if (effectivePhase === "zero-leak-lock") {
        // Only 2 distant probes deflecting harmlessly off outer Vault Emerald Dome
        if (i >= 2) {
          probe.visible = false;
          continue;
        }
        probe.visible = true;
        const bouncePhase = (t * 0.65 + i * 0.5) % 1;
        const approachX = 2.6 + Math.sin(bouncePhase * Math.PI) * 1.75;
        const arcY = 0.55 + (i === 0 ? 0.45 : -0.35) + bouncePhase * 0.3;
        const arcZ = (i === 0 ? 0.65 : -0.65) * (1 - bouncePhase * 0.4);
        probe.position.set(approachX, arcY, arcZ);
        probe.rotation.set(t * 2.4, bouncePhase > 0.5 ? Math.PI : 0, (i === 0 ? 0.3 : -0.3));
        const sc = (1 - Math.abs(bouncePhase - 0.5) * 1.4) * 0.85;
        probe.scale.setScalar(Math.max(0.25, sc));
      } else {
        // Phase 2: Full Prompt Injection surge intercepted mid-corridor!
        probe.visible = true;
        if (i === 0) {
          // Lead intercepted probe pinned right inside the twin cyan turret beams!
          probe.position.set(
            interceptX + Math.sin(t * 28) * 0.04,
            interceptY + Math.cos(t * 32) * 0.04,
            interceptZ,
          );
          probe.rotation.set(t * 5.2, Math.sin(t * 10) * 0.25, Math.cos(t * 12) * 0.2);
          probe.scale.setScalar(1.22);
        } else {
          const cycle = (t * 0.55 + i * 0.19) % 1;
          // Surge from ingress (-7.2) up to intercept zone (+0.9), then snap/deflect toward quarantine!
          const px = -7.2 + cycle * 8.2;
          const py = 0.1 + Math.sin(cycle * 8.5 + i * 1.7) * 0.56;
          const pz = Math.cos(cycle * 6.5 + i * 2.1) * 0.62;
          probe.position.set(px, py, pz);
          probe.rotation.set(t * 2.6 + i, Math.sin(cycle * 6) * 0.2, Math.cos(cycle * 5) * 0.18);
          const sc = 0.85 + Math.sin(cycle * Math.PI) * 0.28;
          probe.scale.setScalar(sc);
        }
      }
    }

    // --- 3. DUAL EMERALD POLICY INTERCEPTOR TURRETS & CYAN BEAMS ---
    if (effectivePhase === "prompt-attack") {
      aimTurretAt(turretAlpha, scratchTarget, dt);
      aimTurretAt(turretBeta, scratchTarget, dt);
      turretAlpha.collarMat.emissive.setHex(0x22d3ee);
      turretBeta.collarMat.emissive.setHex(0x22d3ee);
      turretAlpha.opticMat.emissive.setHex(0x67e8f9);
      turretBeta.opticMat.emissive.setHex(0x67e8f9);
    } else if (effectivePhase === "pii-redact") {
      scratchB.set(targets.dlpScannerPosX, 0.15, 0);
      aimTurretAt(turretAlpha, scratchB, dt);
      aimTurretAt(turretBeta, scratchB, dt);
      turretAlpha.collarMat.emissive.setHex(0xf59e0b);
      turretBeta.collarMat.emissive.setHex(0xf59e0b);
      turretAlpha.opticMat.emissive.setHex(0xfbbf24);
      turretBeta.opticMat.emissive.setHex(0xfbbf24);
    } else {
      // Calm emerald standby patrol sweep
      turretAlpha.yawGroup.rotation.y = dampValue(
        turretAlpha.yawGroup.rotation.y,
        turretAlpha.baseYaw + Math.sin(t * 0.75) * 0.28,
        5.0,
        dt,
      );
      turretAlpha.pitchGroup.rotation.x = dampValue(turretAlpha.pitchGroup.rotation.x, -0.1, 5.0, dt);
      turretBeta.yawGroup.rotation.y = dampValue(
        turretBeta.yawGroup.rotation.y,
        turretBeta.baseYaw + Math.cos(t * 0.7) * 0.32,
        5.0,
        dt,
      );
      turretBeta.pitchGroup.rotation.x = dampValue(turretBeta.pitchGroup.rotation.x, 0.08, 5.0, dt);
      turretAlpha.collarMat.emissive.setHex(0x10b981);
      turretBeta.collarMat.emissive.setHex(0x10b981);
      turretAlpha.opticMat.emissive.setHex(0x34d399);
      turretBeta.opticMat.emissive.setHex(0x34d399);
    }

    // Ensure world matrices updated for exact muzzle beam placement
    if (effectivePhase === "prompt-attack" && turretFireBlend > 0.15) {
      turretAlpha.root.updateMatrixWorld(true);
      turretBeta.root.updateMatrixWorld(true);
      turretAlpha.muzzleAnchor.getWorldPosition(scratchMuzzleA);
      turretBeta.muzzleAnchor.getWorldPosition(scratchMuzzleB);

      const pulse = 0.85 + Math.sin(t * 24) * 0.15;
      orientBeam(beamAlpha, scratchMuzzleA, scratchTarget, turretFireBlend * pulse);
      orientBeam(beamBeta, scratchMuzzleB, scratchTarget, turretFireBlend * pulse);
      orientBeam(
        quarantineTetherBeam,
        scratchTarget,
        QUARANTINE_PRISM_POS,
        turretFireBlend * 0.82,
      );

      burstGroup.visible = true;
      burstGroup.position.copy(scratchTarget);
      const bScale = 0.85 + Math.sin(t * 16) * 0.25;
      burstRingOuter.scale.setScalar(bScale);
      burstRingOuter.rotation.set(t * 3.2, t * 2.4, 0);
      burstRingInner.scale.setScalar(1.15 - Math.sin(t * 16) * 0.2);
      burstRingInner.rotation.set(-t * 4.1, 0, t * 3.5);
      burstCore.scale.setScalar(0.8 + Math.sin(t * 20) * 0.28);
      burstCore.rotation.set(t * 4, t * 3, 0);
    } else {
      beamAlpha.group.visible = false;
      beamBeta.group.visible = false;
      quarantineTetherBeam.group.visible = false;
      burstGroup.visible = false;
    }

    // --- 4. AMBER QUARANTINE PRISM ---
    const qBoost = targets.quarantineLockGlow;
    prismMesh.rotation.y = t * (0.45 + qBoost * 0.9);
    prismWire.rotation.y = -t * (0.35 + qBoost * 0.65);
    prismRingA.rotation.z = t * (0.8 + qBoost * 1.2);
    prismRingB.rotation.y = -t * (1.1 + qBoost * 1.1);
    trappedCore.rotation.set(t * 2.1, t * 1.7, t * 1.3);
    const trappedScale = 0.65 + qBoost * 0.65 + Math.sin(t * 6.5) * 0.08 * qBoost;
    trappedCore.scale.setScalar(trappedScale);
    prismMat.opacity = 0.22 + qBoost * 0.28;
    prismMat.emissiveIntensity = 0.6 + qBoost * 1.25;
    trappedCoreMat.emissiveIntensity = 0.75 + qBoost * 1.45;

    // --- 5. SWEEPING AMBER DLP SCANNER RING (Phase 3) ---
    if (dlpBlend > 0.06) {
      dlpScannerGroup.visible = true;
      dlpScannerGroup.position.x = targets.dlpScannerPosX;
      dlpScannerGroup.rotation.x = t * 1.35;
      dlpRingMat.emissiveIntensity = 1.2 + dlpBlend * 0.85;
      dlpLaserDiscMat.opacity = 0.08 + dlpBlend * 0.2;
      dlpScannerGroup.scale.setScalar(0.75 + dlpBlend * 0.25);
    } else {
      dlpScannerGroup.visible = false;
    }

    // --- 6. VERIFIED SAFE AGENT TOKEN CAPSULES ---
    const flowSpeed = targets.safeTokenSpeed * 0.36;
    const dlpScanX = targets.dlpScannerPosX;
    for (let i = 0; i < safeTokenCount; i++) {
      const unit = safeTokens[i];
      const frac = (t * flowSpeed + i / safeTokenCount) % 1;
      const lane = i % 2 === 0 ? 1 : -1;
      const tx = -7.3 + frac * 13.4; // glides cleanly from ingress through all 5 gates into vault!
      const ty = 0.12 + lane * 0.34 + Math.sin(frac * 9.0 + i) * 0.14;
      const tz = lane * 0.38 + Math.cos(frac * 7.5 + i * 1.3) * 0.14;

      // In Prompt Attack, dim & slow half the safe stream so crimson probes dominate visually
      if (effectivePhase === "prompt-attack" && i >= 5) {
        unit.group.visible = false;
        continue;
      }
      unit.group.visible = true;
      unit.group.position.set(tx, ty, tz);
      unit.group.rotation.y = Math.sin(t * 2 + i) * 0.12;
      unit.haloMesh.rotation.x = t * 2.8 + i;

      // In Phase 3 (PII Redact): unredacted amber-red before DLP scanner ring -> pristine emerald-white after!
      if (effectivePhase === "pii-redact" && tx < dlpScanX) {
        unit.coreMat.emissive.setHex(0xf59e0b);
        unit.haloMat.color.setHex(0xfb7185);
      } else {
        unit.coreMat.emissive.setHex(0x10b981);
        unit.haloMat.color.setHex(0x6ee7b7);
      }
      const scalePulse = 0.88 + Math.sin(frac * Math.PI) * 0.28;
      unit.group.scale.setScalar(scalePulse);
    }

    // --- 7. EMERALD INTEGRITY SHIELD DOME (Phase 4 Zero-Leak Lock) ---
    if (shieldBlend > 0.14) {
      vaultDomeGroup.visible = true;
      vaultDomeMat.opacity = 0.08 + shieldBlend * 0.22;
      vaultDomeWireMat.opacity = 0.18 + shieldBlend * 0.62;
      vaultDomeWire.rotation.y = t * 0.32;
      vaultCrownRingA.rotation.z = t * 0.72;
      vaultCrownRingB.rotation.z = -t * 0.95;
      vaultDomeGroup.scale.setScalar(0.86 + shieldBlend * 0.16);

      const showConsoleCanopy = effectivePhase === "zero-leak-lock" && shieldBlend > 0.35;
      consoleCanopyGroup.visible = showConsoleCanopy;
      if (showConsoleCanopy) {
        consoleCanopyMat.opacity = (shieldBlend - 0.3) * 0.26;
        consoleCanopyHalo.rotation.z = t * 0.85;
        consoleCanopyHalo.position.y = 2.12 + Math.sin(t * 2.2) * 0.05;
      }
    } else {
      vaultDomeGroup.visible = false;
      consoleCanopyGroup.visible = false;
    }

    // Subtle flood-mode contrast adjustment (no allocations)
    skinMat.emissiveIntensity = 0.22 - input.floodBlend * 0.08;
    scratchC.setScalar(1); // keep scratch used cleanly
  };

  return { root, update };
}
