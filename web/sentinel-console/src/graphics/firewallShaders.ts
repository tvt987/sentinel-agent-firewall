import * as THREE from 'three';

// ---------------------------------------------------------------------------
// 1. AirlockGateShockwaveGLSL (Required by squad_11f.md Section 1)
// Hexagonal optical containment curtain with directional impact ripple
// (uImpactUv, uImpactTime, uBlocked, uQuarantined, uSelected) flaring molten
// crimson on blocked breach, tungsten-amber on HITL quarantine, and crisp
// laser-emerald scan pass on clean traffic.
// ---------------------------------------------------------------------------

export const AIRLOCK_GATE_SHOCKWAVE_VERTEX = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const AIRLOCK_GATE_SHOCKWAVE_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform vec2 uImpactUv;
  uniform float uImpactTime;
  uniform float uBlocked;
  uniform float uQuarantined;
  uniform float uSelected;
  uniform float uFloodMode;
  uniform float uGateIndex;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  float hexEdge(vec2 p) {
    vec2 r = vec2(1.0, 1.7320508);
    vec2 h = r * 0.5;
    vec2 a = mod(p, r) - h;
    vec2 b = mod(p - h, r) - h;
    vec2 gv = dot(a, a) < dot(b, b) ? a : b;
    float edge = max(abs(gv.x), dot(abs(gv), normalize(r)));
    return smoothstep(0.41, 0.49, edge);
  }

  void main() {
    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    float fresnel = pow(1.0 - abs(dot(N, V)), 2.1);

    // Subtle hexagonal containment lattice
    vec2 hexUv = vUv * vec2(8.5, 11.0);
    float hex = hexEdge(hexUv);

    // Sweeping vertical optical laser inspection scanline
    float scanPos = fract(uTime * 0.38 + uGateIndex * 0.19);
    float scanLine = exp(-pow((vUv.y - scanPos) * 16.0, 2.0));
    float scanEcho = exp(-pow((vUv.y - fract(scanPos + 0.5)) * 22.0, 2.0)) * 0.45;

    // Directional radial impact shockwave centered at uImpactUv
    float distImpact = length((vUv - uImpactUv) * vec2(1.0, 1.25));
    float wavePhase = fract(uImpactTime * 0.85);
    float ring1 = exp(-pow((distImpact - wavePhase * 0.85) * 16.0, 2.0)) * (1.0 - wavePhase * 0.65);
    float ring2 = exp(-pow((distImpact - fract(wavePhase + 0.45) * 0.85) * 14.0, 2.0)) * 0.55;
    float impactCore = exp(-distImpact * distImpact * 14.0);
    float shock = (ring1 + ring2 + impactCore * 0.9) * max(uBlocked, uQuarantined * 0.72);

    // Edge vignette frame seal
    vec2 edgeDist = min(vUv, 1.0 - vUv);
    float border = 1.0 - smoothstep(0.0, 0.08, min(edgeDist.x, edgeDist.y));

    // Palette: Laser-Emerald (clean) | Tungsten-Amber (HITL) | Molten Crimson (blocked)
    vec3 cleanCol = mix(vec3(0.08, 0.78, 0.56), vec3(0.24, 0.98, 0.78), fresnel * 0.7 + scanLine * 0.5);
    vec3 hitlCol = mix(vec3(0.96, 0.60, 0.10), vec3(1.00, 0.86, 0.38), fresnel * 0.6 + shock);
    vec3 blockCol = mix(vec3(0.96, 0.14, 0.26), vec3(1.00, 0.60, 0.30), clamp(shock * 1.15 + impactCore * 0.7, 0.0, 1.0));

    vec3 col = cleanCol;
    col = mix(col, hitlCol, uQuarantined);
    col = mix(col, blockCol, uBlocked);

    // Crisp gold-emerald highlight when user selects this gate in 3D
    col += vec3(0.96, 0.86, 0.54) * uSelected * (0.32 + border * 0.7);

    float energy = 0.28 + hex * 0.62 + scanLine * 1.05 + scanEcho * 0.42 + border * 0.78 + shock * 2.15;
    col *= energy * mix(1.0, 1.24, uFloodMode);

    float alpha = clamp(
      0.18 + fresnel * 0.32 + hex * 0.28 + scanLine * 0.38 + border * 0.52 + shock * 0.68 + uBlocked * 0.14 + uSelected * 0.14,
      0.16,
      0.94
    );

    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createAirlockGateShockwaveMaterial(gateIndex: number): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.NormalBlending,
    vertexShader: AIRLOCK_GATE_SHOCKWAVE_VERTEX,
    fragmentShader: AIRLOCK_GATE_SHOCKWAVE_FRAGMENT,
    uniforms: {
      uTime: { value: 0 },
      uImpactUv: { value: new THREE.Vector2(0.5, 0.52) },
      uImpactTime: { value: 0 },
      uBlocked: { value: 0 },
      uQuarantined: { value: 0 },
      uSelected: { value: 0 },
      uFloodMode: { value: 0 },
      uGateIndex: { value: gateIndex },
    },
  });
  mat.userData.tvtCustomShader = 'AirlockGateShockwaveGLSL';
  return mat;
}

// ---------------------------------------------------------------------------
// 2. TunnelOpticalDeckGLSL
// Recessed specular floor conduit trench beneath the 5 gates reflecting
// overhead gate state pools + bi-directional optical packet pulse lanes.
// ---------------------------------------------------------------------------

export const TUNNEL_OPTICAL_DECK_VERTEX = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;

  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const TUNNEL_OPTICAL_DECK_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uGateStates[5]; // 0=clean, 1=quarantined, 2=blocked
  uniform float uGateXs[5];
  uniform float uFloodMode;

  varying vec2 vUv;
  varying vec3 vWorldPos;

  void main() {
    // Sub-surface machined conduit grid lines
    float laneDist = abs(vUv.y - 0.5);
    float centerBus = smoothstep(0.18, 0.02, laneDist);
    float railGlow = exp(-pow((laneDist - 0.36) * 28.0, 2.0));

    // Directional optical telemetry wave moving left-to-right (-X -> +X)
    float pulse1 = pow(0.5 + 0.5 * sin(vWorldPos.x * 2.4 - uTime * 4.4), 5.0);
    float pulse2 = pow(0.5 + 0.5 * sin(vWorldPos.x * 5.2 - uTime * 6.8), 6.0);
    float crossTick = smoothstep(0.92, 0.99, abs(sin(vWorldPos.x * 3.14159 * 2.0)));

    vec3 baseCol = mix(vec3(0.03, 0.05, 0.08), vec3(0.14, 0.19, 0.26), uFloodMode);
    vec3 busCol = vec3(0.08, 0.80, 0.56) * (centerBus * (0.28 + pulse1 * 0.72 + pulse2 * 0.35) + railGlow * 0.55);

    // Overhead gate specular reflection pools on the floor glass trench
    vec3 gateRefl = vec3(0.0);
    for (int i = 0; i < 5; i++) {
      float dx = abs(vWorldPos.x - uGateXs[i]);
      float pool = exp(-dx * dx * 1.15);
      float st = uGateStates[i];
      vec3 gCol = st > 1.5
        ? vec3(1.00, 0.22, 0.28)
        : st > 0.5
          ? vec3(0.98, 0.68, 0.16)
          : vec3(0.10, 0.88, 0.62);
      gateRefl += gCol * pool * (0.58 + 0.35 * centerBus);
    }

    // Gold vault reflection pool near +X end (LLM Core Vault at X = 6.8)
    float vaultDist = abs(vWorldPos.x - 6.8);
    vec3 vaultPool = vec3(0.92, 0.74, 0.42) * exp(-vaultDist * vaultDist * 0.35) * 0.55;

    vec3 col = baseCol + busCol + gateRefl + vaultPool + vec3(0.22, 0.55, 0.48) * crossTick * 0.12;
    gl_FragColor = vec4(col, 0.96);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createTunnelOpticalDeckMaterial(gateXs: readonly number[]): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    vertexShader: TUNNEL_OPTICAL_DECK_VERTEX,
    fragmentShader: TUNNEL_OPTICAL_DECK_FRAGMENT,
    uniforms: {
      uTime: { value: 0 },
      uGateStates: { value: [0, 0, 0, 0, 0] },
      uGateXs: { value: [...gateXs] },
      uFloodMode: { value: 0 },
    },
  });
  mat.userData.tvtCustomShader = 'TunnelOpticalDeckGLSL';
  return mat;
}

// ---------------------------------------------------------------------------
// 3. VaultSectionCutawayGLSL
// Smooth custom-shader structural cutaway (ZERO renderer.clippingPlanes!)
// with architectural poche cap & machined champagne-gold / emerald cut bevel.
// ---------------------------------------------------------------------------

export const VAULT_SECTION_CUTAWAY_VERTEX = /* glsl */ `
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const VAULT_SECTION_CUTAWAY_FRAGMENT = /* glsl */ `
  uniform vec4 uClipPlane;
  uniform float uCutEnabled;
  uniform float uRimWidth;
  uniform vec3 uBaseColor;
  uniform vec3 uPocheColor;
  uniform vec3 uRimColor;
  uniform vec3 uKeyDir;
  uniform float uFloodMode;

  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  void main() {
    float clipDist = dot(vWorldPos, uClipPlane.xyz) + uClipPlane.w;
    if (uCutEnabled > 0.5 && clipDist < 0.0) {
      discard;
    }

    vec3 N = normalize(gl_FrontFacing ? vWorldNormal : -vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 L = normalize(uKeyDir);
    float rimMask = uCutEnabled > 0.5 ? (1.0 - smoothstep(0.0, max(uRimWidth, 0.04), clipDist)) : 0.0;

    vec3 col;
    if (!gl_FrontFacing && uCutEnabled > 0.5) {
      float hatch = 0.90 + 0.10 * sin((vWorldPos.x + vWorldPos.z) * 14.0);
      col = mix(uPocheColor * hatch, uRimColor * 1.65, rimMask * 0.96);
    } else {
      float diff = max(dot(N, L), 0.0);
      vec3 H = normalize(V + L);
      float spec = pow(max(dot(N, H), 0.0), 42.0) * 0.38;
      float hemi = 0.5 + 0.5 * N.y;
      vec3 baseLit = uBaseColor * mix(1.05, 1.9, uFloodMode) * (0.38 + 0.34 * hemi + diff * 0.78) + vec3(0.75, 0.86, 0.94) * spec;
      col = mix(baseLit, uRimColor * 1.65, rimMask);
    }

    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createVaultSectionCutawayMaterial(opts?: {
  baseHex?: string;
  pocheHex?: string;
  rimHex?: string;
  cutHeight?: number;
}): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    vertexShader: VAULT_SECTION_CUTAWAY_VERTEX,
    fragmentShader: VAULT_SECTION_CUTAWAY_FRAGMENT,
    uniforms: {
      uClipPlane: { value: new THREE.Vector4(0, -1, 0, opts?.cutHeight ?? 12.0) },
      uCutEnabled: { value: 0.0 },
      uRimWidth: { value: 0.16 },
      uBaseColor: { value: new THREE.Color(opts?.baseHex ?? '#1b232e') },
      uPocheColor: { value: new THREE.Color(opts?.pocheHex ?? '#10151d') },
      uRimColor: { value: new THREE.Color(opts?.rimHex ?? '#34d399') },
      uKeyDir: { value: new THREE.Vector3(0.42, 0.78, 0.45).normalize() },
      uFloodMode: { value: 0.0 },
    },
  });
  mat.userData.tvtCustomShader = 'VaultSectionCutawayGLSL';
  return mat;
}

// ---------------------------------------------------------------------------
// 4. OpticalBeamStreamGLSL
// Volumetric animated token-stream conduit & red-team deflection interception
// laser arc routing intercepted threats into the Quarantine Chamber.
// ---------------------------------------------------------------------------

export const OPTICAL_BEAM_STREAM_VERTEX = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const OPTICAL_BEAM_STREAM_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform vec3 uPrimaryColor;
  uniform vec3 uAccentColor;
  uniform float uOpacity;
  uniform float uFlowSpeed;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  void main() {
    float flow1 = fract(vUv.x * 3.5 - uTime * uFlowSpeed);
    float pulse = smoothstep(0.0, 0.72, flow1) * smoothstep(1.0, 0.82, flow1);
    float core = sin(vUv.y * 3.14159);
    float endFade = smoothstep(0.0, 0.08, vUv.x) * smoothstep(1.0, 0.92, vUv.x);

    vec3 col = mix(uPrimaryColor, uAccentColor, pulse) * (0.95 + pulse * 1.65);
    float alpha = clamp(core * endFade * (0.28 + pulse * 0.72) * uOpacity, 0.0, 0.95);

    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createOpticalBeamStreamMaterial(opts?: {
  primaryHex?: string;
  accentHex?: string;
  opacity?: number;
  flowSpeed?: number;
}): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: OPTICAL_BEAM_STREAM_VERTEX,
    fragmentShader: OPTICAL_BEAM_STREAM_FRAGMENT,
    uniforms: {
      uTime: { value: 0 },
      uPrimaryColor: { value: new THREE.Color(opts?.primaryHex ?? '#10b981') },
      uAccentColor: { value: new THREE.Color(opts?.accentHex ?? '#6ee7b7') },
      uOpacity: { value: opts?.opacity ?? 0.82 },
      uFlowSpeed: { value: opts?.flowSpeed ?? 1.45 },
    },
  });
  mat.userData.tvtCustomShader = 'OpticalBeamStreamGLSL';
  return mat;
}

// ---------------------------------------------------------------------------
// 5. LlmCoreShieldGLSL
// Translucent sapphire-gold crystalline Fresnel containment sphere around the
// Armored LLM Core Vault with emergency crimson lockdown pulse on MCP rug-pull.
// ---------------------------------------------------------------------------

export const LLM_CORE_SHIELD_VERTEX = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const LLM_CORE_SHIELD_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uAlertLevel; // 0=protected emerald-gold, 0.5=HITL amber, 1.0=lockdown crimson
  uniform float uFloodMode;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  void main() {
    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    float fresnel = pow(1.0 - abs(dot(N, V)), 2.5);

    float lat = smoothstep(0.92, 0.99, abs(sin(vUv.y * 28.0 + uTime * 0.9)));
    float lon = smoothstep(0.93, 0.99, abs(sin(vUv.x * 36.0 - uTime * 1.1)));
    float lattice = max(lat, lon * 0.7);

    vec3 safeCol = mix(vec3(0.14, 0.62, 0.86), vec3(0.94, 0.78, 0.44), fresnel);
    vec3 warnCol = mix(vec3(0.94, 0.62, 0.14), vec3(1.00, 0.85, 0.46), fresnel);
    vec3 alertCol = mix(vec3(0.96, 0.16, 0.28), vec3(1.00, 0.55, 0.32), fresnel);

    vec3 col = uAlertLevel < 0.5
      ? mix(safeCol, warnCol, uAlertLevel * 2.0)
      : mix(warnCol, alertCol, (uAlertLevel - 0.5) * 2.0);

    float pulse = 0.88 + 0.12 * sin(uTime * (2.6 + uAlertLevel * 4.5));
    col *= (0.7 + fresnel * 1.2 + lattice * 0.85) * pulse * mix(1.0, 1.15, uFloodMode);

    float alpha = clamp(0.12 + fresnel * 0.54 + lattice * 0.24, 0.10, 0.84);
    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createLlmCoreShieldMaterial(): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.NormalBlending,
    vertexShader: LLM_CORE_SHIELD_VERTEX,
    fragmentShader: LLM_CORE_SHIELD_FRAGMENT,
    uniforms: {
      uTime: { value: 0 },
      uAlertLevel: { value: 0 },
      uFloodMode: { value: 0 },
    },
  });
  mat.userData.tvtCustomShader = 'LlmCoreShieldGLSL';
  return mat;
}

// ---------------------------------------------------------------------------
// 6. BunkerChamberBackdropGLSL
// Subterranean NORAD architectural depth gradient dome shifting cleanly
// between dark carbon-graphite Bunker mode and bright Diagnostic Floodlight.
// ---------------------------------------------------------------------------

export const BUNKER_BACKDROP_VERTEX = /* glsl */ `
  varying vec3 vWorldDir;

  void main() {
    vWorldDir = normalize(position);
    vec4 wp = modelMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const BUNKER_BACKDROP_FRAGMENT = /* glsl */ `
  uniform float uFloodMode;
  uniform float uThreatFactor;

  varying vec3 vWorldDir;

  void main() {
    vec3 dir = normalize(vWorldDir);
    float up = clamp(dir.y * 0.5 + 0.5, 0.0, 1.0);
    float horiz = exp(-abs(dir.y) * 5.2);

    vec3 darkZenith = vec3(0.028, 0.042, 0.068);
    vec3 darkHorizon = mix(vec3(0.065, 0.105, 0.135), vec3(0.155, 0.055, 0.075), uThreatFactor * 0.55);
    vec3 darkFloor = vec3(0.018, 0.025, 0.038);

    vec3 floodZenith = vec3(0.54, 0.65, 0.78);
    vec3 floodHorizon = vec3(0.76, 0.83, 0.90);
    vec3 floodFloor = vec3(0.32, 0.38, 0.46);

    vec3 zenith = mix(darkZenith, floodZenith, uFloodMode);
    vec3 horizon = mix(darkHorizon, floodHorizon, uFloodMode);
    vec3 floorCol = mix(darkFloor, floodFloor, uFloodMode);

    vec3 col = dir.y >= 0.0
      ? mix(horizon, zenith, pow(clamp(dir.y, 0.0, 1.0), 0.62))
      : mix(horizon, floorCol, pow(clamp(-dir.y, 0.0, 1.0), 0.55));
    col += mix(vec3(0.02, 0.14, 0.11), vec3(0.10, 0.12, 0.16), uFloodMode) * horiz * 0.35 * (0.4 + 0.6 * up);

    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createBunkerBackdropMaterial(): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: BUNKER_BACKDROP_VERTEX,
    fragmentShader: BUNKER_BACKDROP_FRAGMENT,
    uniforms: {
      uFloodMode: { value: 0 },
      uThreatFactor: { value: 0 },
    },
  });
  mat.userData.tvtCustomShader = 'BunkerChamberBackdropGLSL';
  return mat;
}
