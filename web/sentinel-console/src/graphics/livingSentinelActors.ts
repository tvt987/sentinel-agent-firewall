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
  readonly gateXs?: readonly number[];
}

export interface LivingSentinelUpdateInput {
  readonly dt: number;
  readonly wallDtSec?: number;
  readonly elapsedSec: number;
  readonly phase: SentinelActivityPhaseId;
  readonly floodBlend: number;
  readonly rugPullActive: boolean;
  readonly blocked?: boolean;
  readonly catchGateIndex?: number;
}

export interface LivingSentinelActorsController {
  readonly root: THREE.Group;
  update(input: LivingSentinelUpdateInput): void;
}

const DEFAULT_GATE_XS: readonly number[] = [-5.4, -3.1, -0.8, 1.5, 3.8];
const DECK_SURFACE_Y = -1.74;
const QUARANTINE_PRISM_POS = new THREE.Vector3(-1.95, -0.18, -2.65);
const VAULT_CENTER = new THREE.Vector3(6.8, 0.25, 0.0);
const UP_AXIS = new THREE.Vector3(0, 1, 0);
const X_AXIS = new THREE.Vector3(1, 0, 0);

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
    bevelEnabled: false,
    steps: 1,
  });
  geo.center();
  return geo;
}

/**
 * Low-poly crisp mechanical hex-iris shutter blade anchored at hinge (0, 0) in local (Y, Z) plane.
 * ExtrudeGeometry extrudes along +Z; rotateY(-PI/2) maps (sx, sy, sz) -> (-sz, sy, sx):
 *  - local X = blade slab thickness along tunnel axis
 *  - local +Z = chord length (0 .. 1.24)
 *  - local -Y = inward shutter sweep width (0 .. -0.62)
 */
function createHexIrisBladeGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0.0, 0.0);
  shape.lineTo(1.24, 0.0);
  shape.lineTo(1.08, -0.62);
  shape.lineTo(0.14, -0.56);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.044,
    bevelEnabled: false,
    steps: 1,
  });
  geo.translate(0, 0, -0.022);
  geo.rotateY(-Math.PI / 2);
  return geo;
}

/**
 * Matching glowing inner seal edge running along the swept inner lip of each iris blade.
 */
function createHexIrisEdgeGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0.14, -0.525);
  shape.lineTo(1.09, -0.585);
  shape.lineTo(1.06, -0.645);
  shape.lineTo(0.12, -0.585);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.064,
    bevelEnabled: false,
    steps: 1,
  });
  geo.translate(0, 0, -0.032);
  geo.rotateY(-Math.PI / 2);
  return geo;
}

/**
 * Sculpted monolithic octagonal turret pedestal + flared hydraulic anchor skirt (1 draw call!).
 */
function createTurretPedestalGeometry(pedestalHeight: number): THREE.LatheGeometry {
  const h = Math.max(0.75, pedestalHeight);
  const pts = [
    new THREE.Vector2(0.01, 0.0),
    new THREE.Vector2(0.68, 0.0),
    new THREE.Vector2(0.64, 0.1),
    new THREE.Vector2(0.5, 0.18),
    new THREE.Vector2(0.36, 0.24),
    new THREE.Vector2(0.32, h * 0.56),
    new THREE.Vector2(0.24, h * 0.72),
    new THREE.Vector2(0.29, h - 0.12),
    new THREE.Vector2(0.34, h - 0.04),
    new THREE.Vector2(0.01, h - 0.04),
  ];
  return new THREE.LatheGeometry(pts, 8);
}

/**
 * Sculpted stepped heavy optical laser barrel (breech + cooling ribs + flared muzzle in 1 mesh!).
 */
function createSteppedLaserBarrelGeometry(): THREE.LatheGeometry {
  const pts = [
    new THREE.Vector2(0.01, 0.22),
    new THREE.Vector2(0.082, 0.22),
    new THREE.Vector2(0.082, 0.54),
    new THREE.Vector2(0.064, 0.57),
    new THREE.Vector2(0.064, 0.68),
    new THREE.Vector2(0.074, 0.7),
    new THREE.Vector2(0.074, 0.74),
    new THREE.Vector2(0.056, 0.76),
    new THREE.Vector2(0.056, 0.9),
    new THREE.Vector2(0.068, 0.92),
    new THREE.Vector2(0.068, 0.96),
    new THREE.Vector2(0.052, 0.98),
    new THREE.Vector2(0.066, 1.08),
    new THREE.Vector2(0.066, 1.13),
    new THREE.Vector2(0.036, 1.13),
    new THREE.Vector2(0.036, 1.04),
    new THREE.Vector2(0.01, 1.04),
  ];
  const geo = new THREE.LatheGeometry(pts, 10);
  geo.rotateX(Math.PI / 2);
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
          headline: "TURRET LOCK // BLOCK",
          subline: "TWIN LASERS ENGAGED  |  DRONE ESCORT",
          bars: [0.92, 0.78, 0.96, 0.84, 0.65, 0.95, 0.88, 0.72, 0.9, 0.82],
          rows: [
            ["JAILBREAK PROBE", "NEUTRALIZED"],
            ["SENTINEL TURRETS", "CRIMSON LOCK"],
            ["HEX-DRONE ESCORT", "QUARANTINE"],
          ],
        }
      : phase === "pii-redact"
        ? {
            bg: "#130f05",
            border: "#f59e0b",
            accent: "#34d399",
            badge: "DLP SCRUBBER",
            headline: "PII REDACT // STREAM",
            subline: "EMERALD SCRUB ARCS  |  DRONE VERIFY",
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
              headline: "HEX-IRIS LOCKDOWN",
              subline: "5 AIRLOCK SHUTTERS + DOME SEALED",
              bars: [0.32, 0.36, 0.4, 0.38, 0.42, 0.35, 0.39, 0.41, 0.37, 0.34],
              rows: [
                ["HEX-IRIS GATES", "SEALED 5/5"],
                ["INTEGRITY DOME", "LOCKED"],
                ["BYPASS PROBABILITY", "0.00%"],
              ],
            }
          : {
              bg: "#061310",
              border: "#10b981",
              accent: "#67e8f9",
              badge: "SAFE TRAFFIC",
              headline: "GUARDRAIL CONSOLE",
              subline: "AUTO TURRETS + HEX-DRONE ARMED",
              bars: [0.42, 0.54, 0.48, 0.62, 0.58, 0.46, 0.66, 0.52, 0.59, 0.49],
              rows: [
                ["AGENT TOKENS", "AUTHORIZED"],
                ["MCP SHA-256 PINS", "VERIFIED"],
                ["RISK POSTURE", "NOMINAL"],
              ],
            };

  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, 512, 300);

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

  ctx.strokeStyle = palette.border;
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, 496, 284);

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

  const barBaseY = 176;
  const barMaxH = 74;
  for (let i = 0; i < palette.bars.length; i++) {
    const h = palette.bars[i] * barMaxH;
    const x = 24 + i * 24;
    ctx.fillStyle = i % 3 === 0 ? palette.accent : palette.border;
    ctx.fillRect(x, barBaseY - h, 16, h);
  }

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
  readonly barrelCarriage: THREE.Group;
  readonly sensorVane: THREE.Group;
  readonly muzzleAnchorL: THREE.Object3D;
  readonly muzzleAnchorR: THREE.Object3D;
  readonly collarMat: THREE.MeshStandardMaterial;
  readonly opticMat: THREE.MeshStandardMaterial;
  readonly railGlowMat: THREE.MeshStandardMaterial;
  readonly baseYaw: number;
}

/**
 * Heavy obsidian-and-emerald automated twin-barrel Sentinel Defense Laser-Turret.
 * Optimized to ONLY 14 lightweight meshes per turret for 60 FPS SwiftShader smoothness.
 */
function buildSentinelDefenseTurret(
  position: THREE.Vector3,
  pedestalHeight: number,
  baseYaw: number,
  scaleFactor: number,
  sharedBarrelGeo: THREE.BufferGeometry,
  materials: LivingSentinelSharedMaterials,
  pickableTargets: THREE.Object3D[],
): TurretRig {
  const root = new THREE.Group();
  root.position.copy(position);
  root.scale.setScalar(scaleFactor);

  // Monolithic octagonal flared armored plinth + hydraulic pylon (1 draw call!)
  const pedestal = new THREE.Mesh(
    createTurretPedestalGeometry(pedestalHeight),
    materials.obsidianMat,
  );
  pedestal.castShadow = true;
  pedestal.receiveShadow = true;
  pedestal.userData.pickId = "interceptor-turret";
  root.add(pedestal);
  pickableTargets.push(pedestal);

  // Champagne-gold azimuth bearing collar + glowing status lock ring
  const bearingRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.32, 0.044, 8, 18),
    materials.goldMat,
  );
  bearingRing.rotation.x = Math.PI / 2;
  bearingRing.position.y = pedestalHeight - 0.03;
  root.add(bearingRing);

  const collarMat = new THREE.MeshStandardMaterial({
    color: 0x0b251f,
    emissive: 0x10b981,
    emissiveIntensity: 1.65,
    roughness: 0.2,
    metalness: 0.55,
  });
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.038, 8, 18), collarMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = pedestalHeight - 0.14;
  root.add(collar);

  // Articulated 360-deg Yaw Chassis
  const yawGroup = new THREE.Group();
  yawGroup.position.y = pedestalHeight;
  yawGroup.rotation.y = baseYaw;
  root.add(yawGroup);

  const yoke = new THREE.Mesh(
    new THREE.BoxGeometry(0.72, 0.24, 0.58),
    materials.carbonMat,
  );
  yoke.position.y = 0.12;
  yoke.castShadow = true;
  yoke.userData.pickId = "interceptor-turret";
  yawGroup.add(yoke);
  pickableTargets.push(yoke);

  const railGlowMat = new THREE.MeshStandardMaterial({
    color: 0x092a24,
    emissive: 0x10b981,
    emissiveIntensity: 1.75,
    roughness: 0.18,
    metalness: 0.45,
  });

  // Glowing flank energy capacitor bars embedded in armored yoke
  const flankGlow = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.075, 0.36), railGlowMat);
  flankGlow.position.set(0, 0.14, 0.02);
  yawGroup.add(flankGlow);

  // Rotating dorsal Lidar Target-Acquisition Vane
  const sensorVane = new THREE.Group();
  sensorVane.position.set(0, 0.49, -0.14);
  yawGroup.add(sensorVane);

  const vaneBar = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.065, 0.1), materials.titaniumMat);
  sensorVane.add(vaneBar);

  const opticMat = new THREE.MeshStandardMaterial({
    color: 0xecfdf5,
    emissive: 0x34d399,
    emissiveIntensity: 1.9,
    roughness: 0.12,
    metalness: 0.2,
  });
  const vaneStrip = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.024, 0.03), opticMat);
  vaneStrip.position.set(0, 0, 0.056);
  sensorVane.add(vaneStrip);

  // Articulated Pitch Weapon Pod (aims along local +Z)
  const pitchGroup = new THREE.Group();
  pitchGroup.position.set(0, 0.28, 0.04);
  yawGroup.add(pitchGroup);

  const housing = new THREE.Mesh(
    new THREE.BoxGeometry(0.56, 0.34, 0.78),
    materials.obsidianMat,
  );
  housing.castShadow = true;
  housing.userData.pickId = "interceptor-turret";
  pitchGroup.add(housing);
  pickableTargets.push(housing);

  const dorsalShroud = new THREE.Mesh(
    new THREE.BoxGeometry(0.4, 0.1, 0.62),
    materials.titaniumMat,
  );
  dorsalShroud.position.set(0, 0.19, -0.02);
  pitchGroup.add(dorsalShroud);

  // Central Multi-Lens Optical Targeting Core + gold bezel
  const opticBezel = new THREE.Mesh(
    new THREE.TorusGeometry(0.112, 0.022, 8, 16),
    materials.goldMat,
  );
  opticBezel.position.set(0, 0.02, 0.39);
  pitchGroup.add(opticBezel);

  const opticEye = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), opticMat);
  opticEye.position.set(0, 0.02, 0.38);
  pitchGroup.add(opticEye);

  // Recoiling Twin Stepped Heavy Optical Laser Barrels
  const barrelCarriage = new THREE.Group();
  pitchGroup.add(barrelCarriage);

  const railStripGeo = new THREE.BoxGeometry(0.028, 0.028, 0.74);
  for (const side of [-1, 1] as const) {
    const bx = side * 0.19;
    const barrel = new THREE.Mesh(sharedBarrelGeo, materials.titaniumMat);
    barrel.position.set(bx, -0.015, 0.0);
    barrel.castShadow = true;
    barrelCarriage.add(barrel);

    const dorsalRail = new THREE.Mesh(railStripGeo, railGlowMat);
    dorsalRail.position.set(bx, 0.068, 0.68);
    barrelCarriage.add(dorsalRail);
  }

  const muzzleAnchorL = new THREE.Object3D();
  muzzleAnchorL.position.set(-0.19, -0.015, 1.14);
  barrelCarriage.add(muzzleAnchorL);

  const muzzleAnchorR = new THREE.Object3D();
  muzzleAnchorR.position.set(0.19, -0.015, 1.14);
  barrelCarriage.add(muzzleAnchorR);

  return {
    root,
    yawGroup,
    pitchGroup,
    barrelCarriage,
    sensorVane,
    muzzleAnchorL,
    muzzleAnchorR,
    collarMat,
    opticMat,
    railGlowMat,
    baseYaw,
  };
}

interface InterceptorDroneRig {
  readonly root: THREE.Group;
  readonly chassisGroup: THREE.Group;
  readonly gyroRing: THREE.Mesh;
  readonly prongs: readonly THREE.Group[];
  readonly capturedPayload: THREE.Mesh;
  readonly beamCone: THREE.Mesh;
  readonly beamConeMat: THREE.MeshBasicMaterial;
  readonly glowMat: THREE.MeshStandardMaterial;
  readonly eyeMat: THREE.MeshStandardMaterial;
}

/**
 * Sleek hovering Hex-Ring Autonomous Quarantine Interceptor Drone (only 10 draw calls!).
 * Uses a single InstancedMesh for all 6 perimeter ducted thruster nacelles + continuous hex plasma ring.
 */
function buildQuarantineInterceptorDrone(
  materials: LivingSentinelSharedMaterials,
  pickableTargets: THREE.Object3D[],
): InterceptorDroneRig {
  const root = new THREE.Group();
  const chassisGroup = new THREE.Group();
  root.add(chassisGroup);

  const glowMat = new THREE.MeshStandardMaterial({
    color: 0x0b2c25,
    emissive: 0x10b981,
    emissiveIntensity: 1.85,
    roughness: 0.2,
    metalness: 0.4,
  });

  const eyeMat = new THREE.MeshStandardMaterial({
    color: 0xe0f2fe,
    emissive: 0x22d3ee,
    emissiveIntensity: 2.0,
    roughness: 0.1,
    metalness: 0.2,
  });

  // Outer armored hexagonal shroud ring + ventral continuous plasma hover ring
  const hexShroud = new THREE.Mesh(
    new THREE.TorusGeometry(0.52, 0.072, 6, 6),
    materials.obsidianMat,
  );
  hexShroud.rotation.x = Math.PI / 2;
  hexShroud.castShadow = true;
  hexShroud.userData.pickId = "interceptor-drone";
  chassisGroup.add(hexShroud);
  pickableTargets.push(hexShroud);

  const hexGlowRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.52, 0.028, 6, 6),
    glowMat,
  );
  hexGlowRing.rotation.x = Math.PI / 2;
  hexGlowRing.position.y = -0.068;
  chassisGroup.add(hexGlowRing);

  // InstancedMesh for all 6 perimeter ducted thruster nacelles (1 draw call!)
  const podInstanced = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.088, 0.104, 0.15, 6),
    materials.titaniumMat,
    6,
  );
  const podDummy = new THREE.Object3D();
  for (let i = 0; i < 6; i++) {
    const a = i * (Math.PI / 3);
    podDummy.position.set(Math.cos(a) * 0.52, 0, Math.sin(a) * 0.52);
    podDummy.updateMatrix();
    podInstanced.setMatrixAt(i, podDummy.matrix);
  }
  podInstanced.instanceMatrix.needsUpdate = true;
  podInstanced.userData.pickId = "interceptor-drone";
  chassisGroup.add(podInstanced);
  pickableTargets.push(podInstanced);

  // Counter-rotating champagne-gold gyro stabilizer ring
  const gyroRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.34, 0.026, 6, 18),
    materials.goldMat,
  );
  gyroRing.rotation.x = Math.PI / 2;
  chassisGroup.add(gyroRing);

  // Central sculpted hexagonal sensor hull (1 draw call!)
  const corePts = [
    new THREE.Vector2(0.01, -0.14),
    new THREE.Vector2(0.12, -0.14),
    new THREE.Vector2(0.24, -0.02),
    new THREE.Vector2(0.24, 0.06),
    new THREE.Vector2(0.16, 0.16),
    new THREE.Vector2(0.01, 0.16),
  ];
  const coreHull = new THREE.Mesh(new THREE.LatheGeometry(corePts, 6), materials.obsidianMat);
  coreHull.userData.pickId = "interceptor-drone";
  chassisGroup.add(coreHull);
  pickableTargets.push(coreHull);

  // Wrap-around glowing optical scanner visor
  const scannerVisor = new THREE.Mesh(
    new THREE.TorusGeometry(0.21, 0.026, 6, 14, Math.PI * 1.25),
    eyeMat,
  );
  scannerVisor.rotation.x = Math.PI / 2;
  scannerVisor.rotation.z = -Math.PI * 0.12;
  scannerVisor.position.y = 0.05;
  chassisGroup.add(scannerVisor);

  // 3 Articulated Ventral Containment Prongs (1 mesh each)
  const prongs: THREE.Group[] = [];
  const prongGeo = new THREE.BoxGeometry(0.042, 0.3, 0.052);
  for (let i = 0; i < 3; i++) {
    const ang = i * ((Math.PI * 2) / 3);
    const pivot = new THREE.Group();
    pivot.position.set(Math.cos(ang) * 0.17, -0.1, Math.sin(ang) * 0.17);
    pivot.rotation.y = -ang;

    const claw = new THREE.Mesh(prongGeo, materials.titaniumMat);
    claw.position.set(0.03, -0.14, 0);
    claw.rotation.z = -0.16;
    pivot.add(claw);

    chassisGroup.add(pivot);
    prongs.push(pivot);
  }

  // Escorted Captured Crimson Payload Core (clamped under drone during Prompt Attack!)
  const capturedPayloadMat = new THREE.MeshStandardMaterial({
    color: 0xffe4e6,
    emissive: 0xf43f5e,
    emissiveIntensity: 2.0,
    roughness: 0.18,
    metalness: 0.35,
  });
  const capturedPayload = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.135, 0),
    capturedPayloadMat,
  );
  capturedPayload.position.set(0, -0.27, 0);
  capturedPayload.visible = false;
  chassisGroup.add(capturedPayload);

  // Glowing Ventral Tractor / Optical Scan Cone
  const beamConeMat = new THREE.MeshBasicMaterial({
    color: 0x10b981,
    transparent: true,
    opacity: 0.16,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const beamCone = new THREE.Mesh(
    new THREE.ConeGeometry(0.32, 0.92, 10, 1, true),
    beamConeMat,
  );
  beamCone.position.set(0, -0.58, 0);
  chassisGroup.add(beamCone);

  return {
    root,
    chassisGroup,
    gyroRing,
    prongs,
    capturedPayload,
    beamCone,
    beamConeMat,
    glowMat,
    eyeMat,
  };
}

interface BeamPair {
  readonly group: THREE.Group;
  readonly coreMesh: THREE.Mesh;
  readonly sheathMesh: THREE.Mesh;
  readonly coreMat: THREE.MeshBasicMaterial;
  readonly sheathMat: THREE.MeshBasicMaterial;
}

function createBeamPair(
  coreGeo: THREE.BufferGeometry,
  sheathGeo: THREE.BufferGeometry,
  coreHex: number,
  sheathHex: number,
): BeamPair {
  const group = new THREE.Group();
  const coreMat = new THREE.MeshBasicMaterial({
    color: coreHex,
    transparent: true,
    opacity: 0.96,
  });
  const sheathMat = new THREE.MeshBasicMaterial({
    color: sheathHex,
    transparent: true,
    opacity: 0.44,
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
  noseGeo: THREE.BufferGeometry,
  coreGeo: THREE.BufferGeometry,
  finGeo: THREE.BufferGeometry,
  hullMat: THREE.MeshStandardMaterial,
  finMat: THREE.MeshStandardMaterial,
  coreMat: THREE.MeshStandardMaterial,
): THREE.Group {
  const probe = new THREE.Group();

  const nose = new THREE.Mesh(noseGeo, hullMat);
  probe.add(nose);

  const core = new THREE.Mesh(coreGeo, coreMat);
  core.position.x = -0.14;
  probe.add(core);

  const finV = new THREE.Mesh(finGeo, finMat);
  finV.position.set(-0.15, 0, 0);
  probe.add(finV);

  const finH = new THREE.Mesh(finGeo, finMat);
  finH.position.set(-0.15, 0, 0);
  finH.rotation.x = Math.PI / 2;
  probe.add(finH);

  return probe;
}

export function createLivingSentinelActors(
  options: LivingSentinelActorsOptions,
): LivingSentinelActorsController {
  const { scene, registry, materials, pickableTargets } = options;
  const gateXs = options.gateXs ?? DEFAULT_GATE_XS;
  const root = new THREE.Group();
  root.name = "LivingSentinelActorsRoot";
  scene.add(root);

  // Pre-allocated scratch objects (ZERO per-frame allocations!)
  const scratchA = new THREE.Vector3();
  const scratchB = new THREE.Vector3();
  const scratchC = new THREE.Vector3();
  const scratchDir = new THREE.Vector3();
  const scratchTarget = new THREE.Vector3();
  const scratchMuzzleAL = new THREE.Vector3();
  const scratchMuzzleAR = new THREE.Vector3();
  const scratchMuzzleBL = new THREE.Vector3();
  const scratchMuzzleBR = new THREE.Vector3();
  const scratchDronePos = new THREE.Vector3();
  const scratchQuat = new THREE.Quaternion();
  const scratchMat4 = new THREE.Matrix4();
  const scratchScale = new THREE.Vector3(1, 1, 1);
  const colorEmeraldCore = new THREE.Color(0x6ee7b7);
  const colorEmeraldHalo = new THREE.Color(0xa7f3d0);
  const colorPiiCore = new THREE.Color(0xfbbf24);
  const colorPiiHalo = new THREE.Color(0xfb7185);

  // =========================================================================
  // 1. AUTOMATED TURRET & GUARDRAIL COMMAND DAIS (Grounded on deckSouth left)
  // =========================================================================
  const stationCenter = new THREE.Vector3(-3.66, DECK_SURFACE_Y, 2.52);
  const daisGroup = new THREE.Group();
  daisGroup.position.copy(stationCenter);
  root.add(daisGroup);

  const daisBase = new THREE.Mesh(
    new THREE.CylinderGeometry(1.74, 1.9, 0.09, 8),
    materials.carbonMat,
  );
  daisBase.position.y = 0.045;
  daisBase.receiveShadow = true;
  daisGroup.add(daisBase);

  const daisRimMat = new THREE.MeshStandardMaterial({
    color: 0x0b1f1a,
    emissive: 0x10b981,
    emissiveIntensity: 1.5,
    roughness: 0.24,
    metalness: 0.65,
  });
  const daisRim = new THREE.Mesh(new THREE.TorusGeometry(1.8, 0.032, 8, 8), daisRimMat);
  daisRim.rotation.x = Math.PI / 2;
  daisRim.rotation.z = Math.PI / 8;
  daisRim.position.y = 0.095;
  daisGroup.add(daisRim);

  // Armored optical fiber conduit linking Turret Alpha (-4.28, 2.02) to Console (-2.86, 2.86)
  const conduitGlowStrip = new THREE.Mesh(
    new THREE.BoxGeometry(1.52, 0.04, 0.14),
    daisRimMat,
  );
  conduitGlowStrip.position.set(0.08, 0.105, -0.08);
  conduitGlowStrip.rotation.y = -0.52;
  daisGroup.add(conduitGlowStrip);

  const emeraldPipingMat = new THREE.MeshStandardMaterial({
    color: 0x0f2f26,
    emissive: 0x10b981,
    emissiveIntensity: 1.65,
    roughness: 0.2,
    metalness: 0.5,
  });

  // =========================================================================
  // 2. ILLUMINATED AUTOMATED GUARDRAIL POLICY CONSOLE
  //    Positioned front-right of dais (Z=2.86) so Turret Alpha (Z=2.02) ALWAYS fires
  //    cleanly into the tunnel corridor with ZERO barrel/beam overlap over the screen!
  // =========================================================================
  const consoleGroup = new THREE.Group();
  consoleGroup.position.set(-2.86, DECK_SURFACE_Y + 0.09, 2.86);
  consoleGroup.rotation.y = -0.32;
  root.add(consoleGroup);

  const deskBase = new THREE.Mesh(
    new THREE.BoxGeometry(0.92, 0.12, 0.54),
    materials.carbonMat,
  );
  deskBase.position.y = 0.06;
  deskBase.castShadow = true;
  deskBase.receiveShadow = true;
  deskBase.userData.pickId = "guardrail-console";
  consoleGroup.add(deskBase);
  pickableTargets.push(deskBase);

  const consolePillar = new THREE.Mesh(
    new THREE.BoxGeometry(0.62, 0.88, 0.28),
    materials.titaniumMat,
  );
  consolePillar.position.set(0, 0.54, 0);
  consolePillar.castShadow = true;
  consoleGroup.add(consolePillar);

  const deckTop = new THREE.Mesh(
    new THREE.BoxGeometry(1.08, 0.09, 0.6),
    materials.carbonMat,
  );
  deckTop.position.set(0, 0.99, 0.04);
  deckTop.rotation.x = 0.24;
  deckTop.castShadow = true;
  deckTop.userData.pickId = "guardrail-console";
  consoleGroup.add(deckTop);
  pickableTargets.push(deckTop);

  // Illuminated tactile console touch-bar strip (1 draw call!)
  const keypadMat = new THREE.MeshStandardMaterial({
    color: 0x0b2520,
    emissive: 0x10b981,
    emissiveIntensity: 1.55,
    roughness: 0.2,
  });
  const keypadStrip = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.024, 0.16), keypadMat);
  keypadStrip.position.set(0, 1.045, 0.08);
  keypadStrip.rotation.x = 0.24;
  consoleGroup.add(keypadStrip);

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
    opacity: 0.96,
    side: THREE.DoubleSide,
  });
  const mainScreenFrame = new THREE.Mesh(
    new THREE.BoxGeometry(1.18, 0.72, 0.036),
    materials.titaniumMat,
  );
  mainScreenFrame.position.set(0, 1.48, -0.18);
  mainScreenFrame.rotation.x = -0.1;
  mainScreenFrame.userData.pickId = "guardrail-console";
  consoleGroup.add(mainScreenFrame);
  pickableTargets.push(mainScreenFrame);

  const mainScreenPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(1.1, 0.64),
    mainScreenMat,
  );
  mainScreenPlane.position.set(0, 1.48, -0.158);
  mainScreenPlane.rotation.x = -0.1;
  consoleGroup.add(mainScreenPlane);

  const consoleHoloShieldMat = new THREE.MeshStandardMaterial({
    color: 0x34d399,
    emissive: 0x10b981,
    emissiveIntensity: 1.65,
    transparent: true,
    opacity: 0.82,
    roughness: 0.15,
    metalness: 0.3,
  });
  const consoleHoloShield = new THREE.Mesh(createShieldCrestGeometry(), consoleHoloShieldMat);
  consoleHoloShield.scale.set(1.42, 1.42, 1.42);
  consoleHoloShield.position.set(0.76, 1.54, 0.0);
  consoleGroup.add(consoleHoloShield);

  // =========================================================================
  // 3. PRIMARY NON-HUMAN ACTOR: TWIN ARTICULATED SENTINEL DEFENSE LASER-TURRETS
  //    - Turret Alpha: Bolted on Dais beside Guardrail Console & Gate 1/2 (Z=2.02 -> 100% clear sightline!)
  //    - Turret Beta: Bolted on North Overwatch Flank beside Gate 2/3 & Quarantine Bay
  // =========================================================================
  const sharedBarrelGeo = registry.track(createSteppedLaserBarrelGeometry());

  const turretAlpha = buildSentinelDefenseTurret(
    new THREE.Vector3(-4.26, DECK_SURFACE_Y + 0.09, 2.02),
    1.36,
    1.76,
    1.05,
    sharedBarrelGeo,
    materials,
    pickableTargets,
  );
  root.add(turretAlpha.root);

  const turretBeta = buildSentinelDefenseTurret(
    new THREE.Vector3(-0.08, DECK_SURFACE_Y, -2.14),
    2.14,
    -0.42,
    1.04,
    sharedBarrelGeo,
    materials,
    pickableTargets,
  );
  root.add(turretBeta.root);

  // Shared beam cylinder geometries for all 5 high-energy neutralization arcs
  const beamCoreGeo = registry.track(new THREE.CylinderGeometry(0.028, 0.028, 1.0, 6, 1, false));
  const beamSheathGeo = registry.track(new THREE.CylinderGeometry(0.076, 0.076, 1.0, 8, 1, true));

  const beamAlphaL = createBeamPair(beamCoreGeo, beamSheathGeo, 0xffe4e6, 0xf43f5e);
  const beamAlphaR = createBeamPair(beamCoreGeo, beamSheathGeo, 0xe0f2fe, 0x22d3ee);
  const beamBetaL = createBeamPair(beamCoreGeo, beamSheathGeo, 0xffe4e6, 0xf43f5e);
  const beamBetaR = createBeamPair(beamCoreGeo, beamSheathGeo, 0xe0f2fe, 0x22d3ee);
  const quarantineTetherBeam = createBeamPair(beamCoreGeo, beamSheathGeo, 0xfef3c7, 0xf59e0b);
  root.add(
    beamAlphaL.group,
    beamAlphaR.group,
    beamBetaL.group,
    beamBetaR.group,
    quarantineTetherBeam.group,
  );

  // Mid-flight Interception Burst Shockwave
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
    new THREE.TorusGeometry(0.46, 0.036, 8, 22),
    burstRingMat,
  );
  const burstRingInner = new THREE.Mesh(
    new THREE.TorusGeometry(0.28, 0.028, 6, 18),
    burstRingMat,
  );
  const burstCoreMat = new THREE.MeshBasicMaterial({
    color: 0xffe4e6,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const burstCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), burstCoreMat);
  burstGroup.add(burstRingOuter, burstRingInner, burstCore);

  // =========================================================================
  // 4. SECONDARY NON-HUMAN ACTOR #1: AUTONOMOUS QUARANTINE INTERCEPTOR DRONE
  // =========================================================================
  const interceptorDrone = buildQuarantineInterceptorDrone(materials, pickableTargets);
  interceptorDrone.root.position.set(-2.1, 0.82, 0.25);
  root.add(interceptorDrone.root);

  // =========================================================================
  // 5. SECONDARY NON-HUMAN ACTOR #2: ARTICULATED 6-BLADE HEX-IRIS SHUTTERS
  //    (All 5 Optical Airlock Gates rendered in ONLY 2 InstancedMeshes!)
  // =========================================================================
  const gateCount = gateXs.length;
  const bladesPerGate = 6;
  const totalIrisBlades = gateCount * bladesPerGate;

  const irisBladeGeo = registry.track(createHexIrisBladeGeometry());
  const irisEdgeGeo = registry.track(createHexIrisEdgeGeometry());
  // Bright brushed gunmetal armor material so closed interlocking iris leaves read crisply!
  const irisBladeMat = new THREE.MeshStandardMaterial({
    color: 0x3b4f68,
    emissive: 0x0b1a28,
    emissiveIntensity: 0.35,
    roughness: 0.3,
    metalness: 0.84,
  });
  const irisEdgeMat = new THREE.MeshStandardMaterial({
    color: 0x0b251f,
    emissive: 0x10b981,
    emissiveIntensity: 1.75,
    roughness: 0.18,
    metalness: 0.45,
  });

  const irisBladeInstanced = new THREE.InstancedMesh(irisBladeGeo, irisBladeMat, totalIrisBlades);
  irisBladeInstanced.castShadow = false;
  irisBladeInstanced.receiveShadow = true;
  root.add(irisBladeInstanced);

  const irisEdgeInstanced = new THREE.InstancedMesh(irisEdgeGeo, irisEdgeMat, totalIrisBlades);
  root.add(irisEdgeInstanced);

  const gateIrisStates = new Float32Array(gateCount);

  // =========================================================================
  // 6. SLEEK CRIMSON JAGGED PROMPT-INJECTION ATTACKER PROBES (6 units)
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

  const probeNoseGeo = registry.track(new THREE.ConeGeometry(0.165, 0.78, 5));
  probeNoseGeo.rotateZ(-Math.PI / 2);
  const probeCoreGeo = registry.track(new THREE.OctahedronGeometry(0.125, 0));
  const probeFinGeo = registry.track(new THREE.BoxGeometry(0.36, 0.44, 0.028));

  const probeCount = 6;
  const attackerProbes: THREE.Group[] = [];
  for (let i = 0; i < probeCount; i++) {
    const p = buildAttackerProbe(
      probeNoseGeo,
      probeCoreGeo,
      probeFinGeo,
      probeHullMat,
      probeFinMat,
      probeCoreMat,
    );
    p.visible = false;
    root.add(p);
    attackerProbes.push(p);
  }

  // =========================================================================
  // 7. AMBER QUARANTINE PRISM (Inside Quarantine Chamber bay)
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
  const prismRingA = new THREE.Mesh(new THREE.TorusGeometry(0.88, 0.032, 8, 24), prismRingMat);
  const prismRingB = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.026, 6, 22), prismRingMat);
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
  // 8. VERIFIED SAFE AGENT TOKEN CAPSULES (10 shuttles in ONLY 2 InstancedMeshes!)
  // =========================================================================
  const safeTokenCount = 10;
  const safeTokenCoreGeo = registry.track(new THREE.OctahedronGeometry(0.14, 1));
  safeTokenCoreGeo.scale(1.62, 0.78, 0.78);
  const safeTokenHaloGeo = registry.track(new THREE.TorusGeometry(0.19, 0.022, 6, 16));
  safeTokenHaloGeo.rotateY(Math.PI / 2);

  const safeTokenCoreMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const safeTokenHaloMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.85,
  });
  const safeTokenCoreInstanced = new THREE.InstancedMesh(
    safeTokenCoreGeo,
    safeTokenCoreMat,
    safeTokenCount,
  );
  const safeTokenHaloInstanced = new THREE.InstancedMesh(
    safeTokenHaloGeo,
    safeTokenHaloMat,
    safeTokenCount,
  );
  root.add(safeTokenCoreInstanced, safeTokenHaloInstanced);

  // =========================================================================
  // 9. PHASE 3 SIGNATURE: SWEEPING AMBER DLP SCANNER RING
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
  const dlpMainRing = new THREE.Mesh(new THREE.TorusGeometry(1.74, 0.068, 10, 32), dlpRingMat);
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
  const dlpLaserDisc = new THREE.Mesh(new THREE.CircleGeometry(1.68, 24), dlpLaserDiscMat);
  dlpLaserDisc.rotation.y = Math.PI / 2;
  dlpScannerGroup.add(dlpLaserDisc);

  // =========================================================================
  // 10. PHASE 4 SIGNATURE: EMERALD INTEGRITY SHIELD DOME (Vault + Turret Dais)
  // =========================================================================
  const vaultDomeGroup = new THREE.Group();
  vaultDomeGroup.position.set(VAULT_CENTER.x, -0.35, VAULT_CENTER.z);
  vaultDomeGroup.visible = false;
  root.add(vaultDomeGroup);

  const domeGeo = new THREE.SphereGeometry(2.28, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.66);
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
    new THREE.TorusGeometry(2.38, 0.046, 8, 36),
    materials.goldMat,
  );
  vaultCrownRingA.rotation.x = Math.PI / 2;
  vaultCrownRingA.position.y = 0.2;
  vaultDomeGroup.add(vaultCrownRingA);

  const vaultCrownRingB = new THREE.Mesh(
    new THREE.TorusGeometry(1.96, 0.036, 8, 32),
    emeraldPipingMat,
  );
  vaultCrownRingB.rotation.x = Math.PI / 2;
  vaultCrownRingB.position.y = 1.48;
  vaultDomeGroup.add(vaultCrownRingB);

  const consoleCanopyGroup = new THREE.Group();
  consoleCanopyGroup.position.set(stationCenter.x, DECK_SURFACE_Y + 0.09, stationCenter.z);
  consoleCanopyGroup.visible = false;
  root.add(consoleCanopyGroup);

  const canopyGeo = new THREE.SphereGeometry(2.04, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.48);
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
  consoleCanopyMesh.position.y = 0.56;
  consoleCanopyGroup.add(consoleCanopyMesh);

  const consoleCanopyHalo = new THREE.Mesh(
    new THREE.TorusGeometry(1.82, 0.034, 8, 32),
    emeraldPipingMat,
  );
  consoleCanopyHalo.rotation.x = Math.PI / 2;
  consoleCanopyHalo.position.y = 2.18;
  consoleCanopyGroup.add(consoleCanopyHalo);

  // =========================================================================
  // SMOOTH INTERPOLATED ANIMATION STATE (Zero allocation per frame!)
  // =========================================================================
  let lastAppliedScreenPhase: SentinelActivityPhaseId = "safe-traffic";
  let turretFireBlend = 0;
  let dlpBlend = 0;
  let shieldBlend = 0;
  let probeBlend = 0;
  let droneEscortBlend = 0;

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
    const radiusScale = 0.72 + intensity * 0.44;
    beam.coreMesh.scale.set(radiusScale, len, radiusScale);
    beam.sheathMesh.scale.set(radiusScale * 1.18, len, radiusScale * 1.18);
    beam.coreMat.opacity = Math.min(1, 0.55 + intensity * 0.45);
    beam.sheathMat.opacity = Math.min(0.66, intensity * 0.48);
  };

  const aimTurretAt = (turret: TurretRig, targetWorld: THREE.Vector3, blendDt: number) => {
    const sy = turret.root.scale.y;
    scratchA.copy(turret.root.position);
    scratchA.y += (turret.yawGroup.position.y + turret.pitchGroup.position.y) * sy;
    scratchDir.subVectors(targetWorld, scratchA);
    const horizDist = Math.max(0.001, Math.hypot(scratchDir.x, scratchDir.z));
    const targetYaw = Math.atan2(scratchDir.x, scratchDir.z);
    const targetPitch = -Math.atan2(scratchDir.y, horizDist);

    let dyaw = targetYaw - turret.yawGroup.rotation.y;
    while (dyaw > Math.PI) dyaw -= Math.PI * 2;
    while (dyaw < -Math.PI) dyaw += Math.PI * 2;
    const alpha = 1 - Math.exp(-16.0 * blendDt);
    turret.yawGroup.rotation.y += dyaw * alpha;
    turret.pitchGroup.rotation.x = dampValue(
      turret.pitchGroup.rotation.x,
      Math.max(-0.65, Math.min(0.55, targetPitch)),
      16.0,
      blendDt,
    );
  };

  const update = (input: LivingSentinelUpdateInput): void => {
    const dt = Math.min(0.05, Math.max(0, input.dt));
    // Wall-time transition step ensures paced SwiftShader clicks settle cleanly inside ~0.5s!
    const transitionDt = Math.min(0.22, Math.max(dt, input.wallDtSec ?? dt));
    const t = input.elapsedSec;
    const effectivePhase: SentinelActivityPhaseId = input.rugPullActive
      ? "prompt-attack"
      : input.phase;
    const targets = computeActorChoreography(effectivePhase, t);

    if (lastAppliedScreenPhase !== effectivePhase) {
      lastAppliedScreenPhase = effectivePhase;
      mainScreenMat.map = consoleTextures[effectivePhase];
      mainScreenMat.needsUpdate = true;
    }

    turretFireBlend = dampValue(turretFireBlend, targets.turretFirePower, 18.0, transitionDt);
    dlpBlend = dampValue(dlpBlend, targets.dlpScannerActive, 18.0, transitionDt);
    shieldBlend = dampValue(shieldBlend, targets.shieldDomeOpacity, 16.0, transitionDt);
    probeBlend = dampValue(probeBlend, targets.probeSurgeWeight, 18.0, transitionDt);
    droneEscortBlend = dampValue(droneEscortBlend, targets.droneEscortWeight, 16.0, transitionDt);

    // --- 1. GUARDRAIL POLICY CONSOLE & DAIS TELEMETRY ACCENTS ---
    if (effectivePhase === "prompt-attack") {
      daisRimMat.emissive.setHex(0xf43f5e);
      keypadMat.emissive.setHex(0xf43f5e);
      consoleHoloShieldMat.emissive.setHex(0x22d3ee);
    } else if (effectivePhase === "pii-redact") {
      daisRimMat.emissive.setHex(0xf59e0b);
      keypadMat.emissive.setHex(0xf59e0b);
      consoleHoloShieldMat.emissive.setHex(0x34d399);
    } else if (effectivePhase === "zero-leak-lock") {
      daisRimMat.emissive.setHex(0x34d399);
      keypadMat.emissive.setHex(0x34d399);
      consoleHoloShieldMat.emissive.setHex(0xfbbf24);
    } else {
      daisRimMat.emissive.setHex(0x10b981);
      keypadMat.emissive.setHex(0x10b981);
      consoleHoloShieldMat.emissive.setHex(0x10b981);
    }
    consoleHoloShield.rotation.y = t * 1.35;
    consoleHoloShield.position.y = 1.54 + Math.sin(t * 2.4) * 0.04;
    daisRimMat.emissiveIntensity = 1.35 + targets.consoleActivity * 0.45 - input.floodBlend * 0.2;

    // --- 2. CRIMSON JAGGED ATTACKER PROBES ---
    const probesActive = effectivePhase === "prompt-attack" || effectivePhase === "zero-leak-lock";
    const interceptX = -1.95 + Math.sin(t * 2.2) * 0.22;
    const interceptY = 0.28 + Math.cos(t * 2.6) * 0.14;
    const interceptZ = 0.12 + Math.sin(t * 1.9) * 0.12;
    scratchTarget.set(interceptX, interceptY, interceptZ);

    for (let i = 0; i < probeCount; i++) {
      const probe = attackerProbes[i];
      if (!probesActive || probeBlend < 0.08) {
        probe.visible = false;
        continue;
      }

      if (effectivePhase === "zero-leak-lock") {
        if (i >= 2) {
          probe.visible = false;
          continue;
        }
        probe.visible = true;
        const bouncePhase = (t * 0.65 + i * 0.5) % 1;
        const approachX = 2.6 + Math.sin(bouncePhase * Math.PI) * 1.65;
        const arcY = 0.55 + (i === 0 ? 0.45 : -0.35) + bouncePhase * 0.3;
        const arcZ = (i === 0 ? 0.65 : -0.65) * (1 - bouncePhase * 0.4);
        probe.position.set(approachX, arcY, arcZ);
        probe.rotation.set(t * 2.4, bouncePhase > 0.5 ? Math.PI : 0, i === 0 ? 0.3 : -0.3);
        const sc = (1 - Math.abs(bouncePhase - 0.5) * 1.4) * 0.85;
        probe.scale.setScalar(Math.max(0.25, sc));
      } else {
        probe.visible = true;
        if (i === 0) {
          probe.position.set(
            interceptX + Math.sin(t * 28) * 0.035,
            interceptY + Math.cos(t * 32) * 0.035,
            interceptZ,
          );
          probe.rotation.set(t * 5.2, Math.sin(t * 10) * 0.25, Math.cos(t * 12) * 0.2);
          probe.scale.setScalar(1.22);
        } else {
          const cycle = (t * 0.55 + i * 0.19) % 1;
          const px = -7.2 + cycle * 6.0;
          const py = 0.1 + Math.sin(cycle * 8.5 + i * 1.7) * 0.52;
          const pz = Math.cos(cycle * 6.5 + i * 2.1) * 0.56;
          probe.position.set(px, py, pz);
          probe.rotation.set(t * 2.6 + i, Math.sin(cycle * 6) * 0.2, Math.cos(cycle * 5) * 0.18);
          const sc = 0.85 + Math.sin(cycle * Math.PI) * 0.28;
          probe.scale.setScalar(sc);
        }
      }
    }

    // --- 3. PRIMARY ACTOR: TWIN ARTICULATED SENTINEL DEFENSE LASER-TURRETS ---
    turretAlpha.sensorVane.rotation.y = t * (1.2 + targets.turretAlertness * 2.6);
    turretBeta.sensorVane.rotation.y = -t * (1.1 + targets.turretAlertness * 2.4);

    if (effectivePhase === "prompt-attack") {
      aimTurretAt(turretAlpha, scratchTarget, transitionDt);
      aimTurretAt(turretBeta, scratchTarget, transitionDt);
      turretAlpha.collarMat.emissive.setHex(0xf43f5e);
      turretBeta.collarMat.emissive.setHex(0xf43f5e);
      turretAlpha.opticMat.emissive.setHex(0xfb7185);
      turretBeta.opticMat.emissive.setHex(0xfb7185);
      turretAlpha.railGlowMat.emissive.setHex(0xf43f5e);
      turretBeta.railGlowMat.emissive.setHex(0x22d3ee);

      const recoil = Math.max(0, Math.sin(t * 26)) * 0.085 * turretFireBlend;
      turretAlpha.barrelCarriage.position.z = -recoil;
      turretBeta.barrelCarriage.position.z = -Math.max(0, Math.cos(t * 26)) * 0.085 * turretFireBlend;
    } else if (effectivePhase === "pii-redact") {
      scratchB.set(targets.dlpScannerPosX, 0.12, 0.0);
      aimTurretAt(turretAlpha, scratchB, transitionDt);
      aimTurretAt(turretBeta, scratchB, transitionDt);
      turretAlpha.collarMat.emissive.setHex(0xf59e0b);
      turretBeta.collarMat.emissive.setHex(0xf59e0b);
      turretAlpha.opticMat.emissive.setHex(0x34d399);
      turretBeta.opticMat.emissive.setHex(0x34d399);
      turretAlpha.railGlowMat.emissive.setHex(0x10b981);
      turretBeta.railGlowMat.emissive.setHex(0x10b981);

      const pulseRecoil = Math.max(0, Math.sin(t * 18)) * 0.045 * turretFireBlend;
      turretAlpha.barrelCarriage.position.z = -pulseRecoil;
      turretBeta.barrelCarriage.position.z = -pulseRecoil;
    } else {
      turretAlpha.yawGroup.rotation.y = dampValue(
        turretAlpha.yawGroup.rotation.y,
        turretAlpha.baseYaw + Math.sin(t * 0.72) * 0.28,
        7.0,
        transitionDt,
      );
      turretAlpha.pitchGroup.rotation.x = dampValue(
        turretAlpha.pitchGroup.rotation.x,
        -0.08 + Math.sin(t * 1.1) * 0.05,
        7.0,
        transitionDt,
      );
      turretBeta.yawGroup.rotation.y = dampValue(
        turretBeta.yawGroup.rotation.y,
        turretBeta.baseYaw + Math.cos(t * 0.68) * 0.34,
        7.0,
        transitionDt,
      );
      turretBeta.pitchGroup.rotation.x = dampValue(
        turretBeta.pitchGroup.rotation.x,
        0.1 + Math.cos(t * 0.95) * 0.06,
        7.0,
        transitionDt,
      );
      turretAlpha.barrelCarriage.position.z = dampValue(
        turretAlpha.barrelCarriage.position.z,
        0,
        14.0,
        transitionDt,
      );
      turretBeta.barrelCarriage.position.z = dampValue(
        turretBeta.barrelCarriage.position.z,
        0,
        14.0,
        transitionDt,
      );

      const accentHex = effectivePhase === "zero-leak-lock" ? 0x34d399 : 0x10b981;
      turretAlpha.collarMat.emissive.setHex(accentHex);
      turretBeta.collarMat.emissive.setHex(accentHex);
      turretAlpha.opticMat.emissive.setHex(0x6ee7b7);
      turretBeta.opticMat.emissive.setHex(0x6ee7b7);
      turretAlpha.railGlowMat.emissive.setHex(accentHex);
      turretBeta.railGlowMat.emissive.setHex(accentHex);
    }

    const firingAttack = effectivePhase === "prompt-attack" && turretFireBlend > 0.14;
    const firingDlp = effectivePhase === "pii-redact" && turretFireBlend > 0.14;

    if (firingAttack || firingDlp) {
      turretAlpha.root.updateMatrixWorld(true);
      turretBeta.root.updateMatrixWorld(true);
      turretAlpha.muzzleAnchorL.getWorldPosition(scratchMuzzleAL);
      turretAlpha.muzzleAnchorR.getWorldPosition(scratchMuzzleAR);
      turretBeta.muzzleAnchorL.getWorldPosition(scratchMuzzleBL);
      turretBeta.muzzleAnchorR.getWorldPosition(scratchMuzzleBR);

      if (firingAttack) {
        beamAlphaL.coreMat.color.setHex(0xffe4e6);
        beamAlphaL.sheathMat.color.setHex(0xf43f5e);
        beamAlphaR.coreMat.color.setHex(0xe0f2fe);
        beamAlphaR.sheathMat.color.setHex(0x22d3ee);
        beamBetaL.coreMat.color.setHex(0xffe4e6);
        beamBetaL.sheathMat.color.setHex(0xf43f5e);
        beamBetaR.coreMat.color.setHex(0xe0f2fe);
        beamBetaR.sheathMat.color.setHex(0x22d3ee);

        const pulse = 0.85 + Math.sin(t * 24) * 0.15;
        orientBeam(beamAlphaL, scratchMuzzleAL, scratchTarget, turretFireBlend * pulse);
        orientBeam(beamAlphaR, scratchMuzzleAR, scratchTarget, turretFireBlend * pulse * 0.92);
        orientBeam(beamBetaL, scratchMuzzleBL, scratchTarget, turretFireBlend * pulse);
        orientBeam(beamBetaR, scratchMuzzleBR, scratchTarget, turretFireBlend * pulse * 0.92);

        burstGroup.visible = true;
        burstGroup.position.copy(scratchTarget);
        burstRingMat.color.setHex(0x22d3ee);
        burstCoreMat.color.setHex(0xfb7185);
        const bScale = 0.85 + Math.sin(t * 16) * 0.25;
        burstRingOuter.scale.setScalar(bScale);
        burstRingOuter.rotation.set(t * 3.2, t * 2.4, 0);
        burstRingInner.scale.setScalar(1.15 - Math.sin(t * 16) * 0.2);
        burstRingInner.rotation.set(-t * 4.1, 0, t * 3.5);
        burstCore.scale.setScalar(0.8 + Math.sin(t * 20) * 0.28);
        burstCore.rotation.set(t * 4, t * 3, 0);
      } else {
        beamAlphaL.coreMat.color.setHex(0xecfdf5);
        beamAlphaL.sheathMat.color.setHex(0x10b981);
        beamAlphaR.coreMat.color.setHex(0xfef3c7);
        beamAlphaR.sheathMat.color.setHex(0x34d399);
        beamBetaL.coreMat.color.setHex(0xecfdf5);
        beamBetaL.sheathMat.color.setHex(0x10b981);
        beamBetaR.coreMat.color.setHex(0xfef3c7);
        beamBetaR.sheathMat.color.setHex(0x34d399);

        scratchC.set(targets.dlpScannerPosX, 0.12 + Math.sin(t * 6) * 0.22, Math.cos(t * 5) * 0.2);
        const pulse = 0.75 + Math.sin(t * 18) * 0.18;
        orientBeam(beamAlphaL, scratchMuzzleAL, scratchC, turretFireBlend * pulse);
        orientBeam(beamAlphaR, scratchMuzzleAR, scratchC, turretFireBlend * pulse * 0.82);
        orientBeam(beamBetaL, scratchMuzzleBL, scratchC, turretFireBlend * pulse);
        orientBeam(beamBetaR, scratchMuzzleBR, scratchC, turretFireBlend * pulse * 0.82);

        burstGroup.visible = true;
        burstGroup.position.copy(scratchC);
        burstRingMat.color.setHex(0x34d399);
        burstCoreMat.color.setHex(0xfbbf24);
        burstRingOuter.scale.setScalar(0.58 + Math.sin(t * 14) * 0.12);
        burstRingOuter.rotation.set(t * 2.4, t * 1.8, 0);
        burstRingInner.scale.setScalar(0.68);
        burstRingInner.rotation.set(-t * 3.0, 0, t * 2.4);
        burstCore.scale.setScalar(0.48);
        burstCore.rotation.set(t * 3, t * 2, 0);
      }
    } else {
      beamAlphaL.group.visible = false;
      beamAlphaR.group.visible = false;
      beamBetaL.group.visible = false;
      beamBetaR.group.visible = false;
      burstGroup.visible = false;
    }

    // --- 4. SECONDARY ACTOR #1: AUTONOMOUS QUARANTINE INTERCEPTOR DRONE ---
    interceptorDrone.gyroRing.rotation.z = t * (2.6 + droneEscortBlend * 3.8);
    if (effectivePhase === "prompt-attack") {
      const escortCycle = (t * 0.42) % 1;
      const escortLerp = Math.sin(escortCycle * Math.PI);
      scratchDronePos.set(
        -1.95 + Math.sin(t * 2.0) * 0.12,
        0.72 - escortLerp * 0.14 + Math.sin(t * 4.5) * 0.04,
        0.16 - escortLerp * 1.34,
      );
      interceptorDrone.glowMat.emissive.setHex(0xf59e0b);
      interceptorDrone.eyeMat.emissive.setHex(0xf43f5e);
      interceptorDrone.beamConeMat.color.setHex(0xf59e0b);
      interceptorDrone.beamConeMat.opacity = 0.24 + escortLerp * 0.16;
      interceptorDrone.capturedPayload.visible = true;
      interceptorDrone.capturedPayload.rotation.set(t * 4.2, t * 3.1, 0);

      for (let p = 0; p < interceptorDrone.prongs.length; p++) {
        interceptorDrone.prongs[p].rotation.z = dampValue(
          interceptorDrone.prongs[p].rotation.z,
          0.34,
          14.0,
          transitionDt,
        );
      }
    } else if (effectivePhase === "pii-redact") {
      scratchDronePos.set(
        targets.dlpScannerPosX - 0.68,
        0.82 + Math.sin(t * 2.2) * 0.08,
        0.22 + Math.cos(t * 1.6) * 0.16,
      );
      interceptorDrone.glowMat.emissive.setHex(0xf59e0b);
      interceptorDrone.eyeMat.emissive.setHex(0x34d399);
      interceptorDrone.beamConeMat.color.setHex(0xfbbf24);
      interceptorDrone.beamConeMat.opacity = 0.22;
      interceptorDrone.capturedPayload.visible = false;

      for (let p = 0; p < interceptorDrone.prongs.length; p++) {
        interceptorDrone.prongs[p].rotation.z = dampValue(
          interceptorDrone.prongs[p].rotation.z,
          0.08,
          12.0,
          transitionDt,
        );
      }
    } else if (effectivePhase === "zero-leak-lock") {
      scratchDronePos.set(
        -1.95 + Math.sin(t * 0.85) * 0.25,
        1.08 + Math.sin(t * 1.6) * 0.08,
        0.48 + Math.cos(t * 0.9) * 0.18,
      );
      interceptorDrone.glowMat.emissive.setHex(0x34d399);
      interceptorDrone.eyeMat.emissive.setHex(0x22d3ee);
      interceptorDrone.beamConeMat.color.setHex(0x34d399);
      interceptorDrone.beamConeMat.opacity = 0.18;
      interceptorDrone.capturedPayload.visible = false;

      for (let p = 0; p < interceptorDrone.prongs.length; p++) {
        interceptorDrone.prongs[p].rotation.z = dampValue(
          interceptorDrone.prongs[p].rotation.z,
          0.0,
          12.0,
          transitionDt,
        );
      }
    } else {
      scratchDronePos.set(
        -2.25 + Math.sin(t * 0.55) * 2.2,
        0.78 + Math.sin(t * 1.65) * 0.1,
        0.24 + Math.cos(t * 0.82) * 0.22,
      );
      interceptorDrone.glowMat.emissive.setHex(0x10b981);
      interceptorDrone.eyeMat.emissive.setHex(0x67e8f9);
      interceptorDrone.beamConeMat.color.setHex(0x10b981);
      interceptorDrone.beamConeMat.opacity = 0.16;
      interceptorDrone.capturedPayload.visible = false;

      for (let p = 0; p < interceptorDrone.prongs.length; p++) {
        interceptorDrone.prongs[p].rotation.z = dampValue(
          interceptorDrone.prongs[p].rotation.z,
          -0.06,
          12.0,
          transitionDt,
        );
      }
    }

    const prevX = interceptorDrone.root.position.x;
    const prevZ = interceptorDrone.root.position.z;
    const droneAlpha = 1 - Math.exp(-10.0 * transitionDt);
    interceptorDrone.root.position.lerp(scratchDronePos, droneAlpha);
    const vx = (interceptorDrone.root.position.x - prevX) / Math.max(0.01, transitionDt);
    const vz = (interceptorDrone.root.position.z - prevZ) / Math.max(0.01, transitionDt);
    interceptorDrone.chassisGroup.rotation.z = dampValue(
      interceptorDrone.chassisGroup.rotation.z,
      Math.max(-0.24, Math.min(0.24, -vx * 0.08)),
      8.0,
      transitionDt,
    );
    interceptorDrone.chassisGroup.rotation.x = dampValue(
      interceptorDrone.chassisGroup.rotation.x,
      Math.max(-0.24, Math.min(0.24, vz * 0.08)),
      8.0,
      transitionDt,
    );
    interceptorDrone.chassisGroup.rotation.y =
      effectivePhase === "prompt-attack" ? Math.PI : Math.sin(t * 0.7) * 0.35;

    if (effectivePhase === "prompt-attack" && turretFireBlend > 0.14) {
      scratchA.copy(interceptorDrone.root.position);
      scratchA.y -= 0.28;
      orientBeam(quarantineTetherBeam, scratchA, QUARANTINE_PRISM_POS, turretFireBlend * 0.9);
    } else {
      quarantineTetherBeam.group.visible = false;
    }

    // --- 5. SECONDARY ACTOR #2: ARTICULATED 6-BLADE HEX-IRIS AIRLOCK SHUTTERS ---
    const activeCatchIdx =
      input.catchGateIndex !== undefined
        ? Math.min(gateCount - 1, Math.max(0, input.catchGateIndex))
        : 2;

    if (effectivePhase === "zero-leak-lock") {
      irisEdgeMat.emissive.setHex(0x34d399);
      irisEdgeMat.emissiveIntensity = 1.9 + Math.sin(t * 4.0) * 0.25;
      irisBladeMat.emissive.setHex(0x0b2a24);
      irisBladeMat.emissiveIntensity = 0.45;
    } else if (effectivePhase === "prompt-attack" || input.blocked) {
      irisEdgeMat.emissive.setHex(0xf43f5e);
      irisEdgeMat.emissiveIntensity = 1.85 + Math.sin(t * 8.0) * 0.35;
      irisBladeMat.emissive.setHex(0x200a14);
      irisBladeMat.emissiveIntensity = 0.38;
    } else if (effectivePhase === "pii-redact") {
      irisEdgeMat.emissive.setHex(0xf59e0b);
      irisEdgeMat.emissiveIntensity = 1.7;
      irisBladeMat.emissive.setHex(0x1f1708);
      irisBladeMat.emissiveIntensity = 0.35;
    } else {
      irisEdgeMat.emissive.setHex(0x10b981);
      irisEdgeMat.emissiveIntensity = 1.3;
      irisBladeMat.emissive.setHex(0x0b1a28);
      irisBladeMat.emissiveIntensity = 0.3;
    }

    let instanceIdx = 0;
    for (let g = 0; g < gateCount; g++) {
      const gx = gateXs[g];
      let targetClosure = targets.hexIrisClosure;

      if (effectivePhase === "prompt-attack" || input.blocked) {
        targetClosure = g >= activeCatchIdx ? 0.62 : 0.22;
      } else if (effectivePhase === "pii-redact") {
        const dist = Math.abs(gx - targets.dlpScannerPosX);
        targetClosure = dist < 1.8 ? 0.38 - (dist / 1.8) * 0.18 : 0.12;
      }

      gateIrisStates[g] = dampValue(gateIrisStates[g], targetClosure, 16.0, transitionDt);
      const c = gateIrisStates[g];
      // Retracted inside titanium portal frame at c=0; spirals shut to gleaming central hex core at c=0.96!
      const hingeRadius = 1.62 - 0.24 * c;
      const swingRad = -0.24 + 0.72 * c;

      for (let b = 0; b < bladesPerGate; b++) {
        const theta = b * (Math.PI / 3);
        const hingeY = 0.02 + Math.cos(theta) * hingeRadius;
        const hingeZ = Math.sin(theta) * hingeRadius;
        const staggerX = b % 2 === 0 ? -0.028 : 0.028;
        const rotX = theta + Math.PI / 6 + swingRad;

        scratchA.set(gx + staggerX, hingeY, hingeZ);
        scratchQuat.setFromAxisAngle(X_AXIS, rotX);
        scratchMat4.compose(scratchA, scratchQuat, scratchScale);
        irisBladeInstanced.setMatrixAt(instanceIdx, scratchMat4);
        irisEdgeInstanced.setMatrixAt(instanceIdx, scratchMat4);
        instanceIdx += 1;
      }
    }
    irisBladeInstanced.instanceMatrix.needsUpdate = true;
    irisEdgeInstanced.instanceMatrix.needsUpdate = true;

    // --- 6. AMBER QUARANTINE PRISM ---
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

    // --- 7. SWEEPING AMBER DLP SCANNER RING (Phase 3 ONLY — zero ghosting into Phase 4!) ---
    if (effectivePhase === "pii-redact" && dlpBlend > 0.06) {
      dlpScannerGroup.visible = true;
      dlpScannerGroup.position.x = targets.dlpScannerPosX;
      dlpScannerGroup.rotation.x = t * 1.35;
      dlpRingMat.emissiveIntensity = 1.2 + dlpBlend * 0.85;
      dlpLaserDiscMat.opacity = 0.08 + dlpBlend * 0.2;
      dlpScannerGroup.scale.setScalar(0.75 + dlpBlend * 0.25);
    } else {
      dlpScannerGroup.visible = false;
    }

    // --- 8. VERIFIED SAFE AGENT TOKEN CAPSULES (2 InstancedMeshes!) ---
    const flowSpeed = targets.safeTokenSpeed * 0.36;
    const dlpScanX = targets.dlpScannerPosX;
    for (let i = 0; i < safeTokenCount; i++) {
      const hiddenInAttack = effectivePhase === "prompt-attack" && i >= 5;
      if (hiddenInAttack) {
        scratchA.set(0, -20, 0);
        scratchC.set(0.0001, 0.0001, 0.0001);
        scratchMat4.compose(scratchA, scratchQuat.identity(), scratchC);
        safeTokenCoreInstanced.setMatrixAt(i, scratchMat4);
        safeTokenHaloInstanced.setMatrixAt(i, scratchMat4);
        continue;
      }

      const frac = (t * flowSpeed + i / safeTokenCount) % 1;
      const lane = i % 2 === 0 ? 1 : -1;
      const tx = -7.3 + frac * 13.4;
      const ty = 0.12 + lane * 0.34 + Math.sin(frac * 9.0 + i) * 0.14;
      const tz = lane * 0.38 + Math.cos(frac * 7.5 + i * 1.3) * 0.14;
      const scalePulse = 0.88 + Math.sin(frac * Math.PI) * 0.28;

      scratchA.set(tx, ty, tz);
      scratchC.set(scalePulse, scalePulse, scalePulse);
      scratchQuat.setFromAxisAngle(UP_AXIS, Math.sin(t * 2 + i) * 0.12);
      scratchMat4.compose(scratchA, scratchQuat, scratchC);
      safeTokenCoreInstanced.setMatrixAt(i, scratchMat4);

      scratchQuat.setFromAxisAngle(X_AXIS, t * 2.8 + i);
      scratchMat4.compose(scratchA, scratchQuat, scratchC);
      safeTokenHaloInstanced.setMatrixAt(i, scratchMat4);

      const unredacted = effectivePhase === "pii-redact" && tx < dlpScanX;
      safeTokenCoreInstanced.setColorAt(i, unredacted ? colorPiiCore : colorEmeraldCore);
      safeTokenHaloInstanced.setColorAt(i, unredacted ? colorPiiHalo : colorEmeraldHalo);
    }
    safeTokenCoreInstanced.instanceMatrix.needsUpdate = true;
    safeTokenHaloInstanced.instanceMatrix.needsUpdate = true;
    if (safeTokenCoreInstanced.instanceColor) {
      safeTokenCoreInstanced.instanceColor.needsUpdate = true;
    }
    if (safeTokenHaloInstanced.instanceColor) {
      safeTokenHaloInstanced.instanceColor.needsUpdate = true;
    }

    // --- 9. EMERALD INTEGRITY SHIELD DOME (Phase 4 Zero-Leak Lock) ---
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
        consoleCanopyHalo.position.y = 2.18 + Math.sin(t * 2.2) * 0.05;
      }
    } else {
      vaultDomeGroup.visible = false;
      consoleCanopyGroup.visible = false;
    }
  };

  return { root, update };
}
