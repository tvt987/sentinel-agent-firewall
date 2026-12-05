import * as THREE from 'three';

interface EnvPanelSpec {
  readonly position: readonly [number, number, number];
  readonly lookAt: readonly [number, number, number];
  readonly size: readonly [number, number];
  readonly colorHex: string;
  readonly intensity: number;
}

function buildPmremFromStudioScene(
  pmrem: THREE.PMREMGenerator,
  zenithHex: string,
  horizonHex: string,
  groundHex: string,
  panels: readonly EnvPanelSpec[],
  sigma = 0.025,
): THREE.WebGLRenderTarget {
  const envScene = new THREE.Scene();
  const disposables: Array<{ dispose(): void }> = [];

  const domeGeo = new THREE.SphereGeometry(48, 28, 18);
  const domeMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uZenith: { value: new THREE.Color(zenithHex) },
      uHorizon: { value: new THREE.Color(horizonHex) },
      uGround: { value: new THREE.Color(groundHex) },
    },
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uZenith;
      uniform vec3 uHorizon;
      uniform vec3 uGround;
      varying vec3 vWorldDir;
      void main() {
        float h = vWorldDir.y;
        vec3 col = h >= 0.0
          ? mix(uHorizon, uZenith, pow(clamp(h, 0.0, 1.0), 0.55))
          : mix(uHorizon * 0.72, uGround, pow(clamp(-h, 0.0, 1.0), 0.45));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  envScene.add(new THREE.Mesh(domeGeo, domeMat));
  disposables.push(domeGeo, domeMat);

  const planeGeo = new THREE.PlaneGeometry(1, 1);
  disposables.push(planeGeo);

  for (const spec of panels) {
    const col = new THREE.Color(spec.colorHex).multiplyScalar(spec.intensity);
    const panelMat = new THREE.MeshBasicMaterial({
      color: col,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    const mesh = new THREE.Mesh(planeGeo, panelMat);
    mesh.position.set(spec.position[0], spec.position[1], spec.position[2]);
    mesh.scale.set(spec.size[0], spec.size[1], 1);
    mesh.lookAt(spec.lookAt[0], spec.lookAt[1], spec.lookAt[2]);
    envScene.add(mesh);
    disposables.push(panelMat);
  }

  const target = pmrem.fromScene(envScene, sigma);
  for (const item of disposables) {
    item.dispose();
  }
  return target;
}

export interface StudioPmremRig {
  readonly texture: THREE.Texture;
  applyToScene(scene: THREE.Scene, intensity?: number): void;
  dispose(): void;
}

class SinglePresetPMREM implements StudioPmremRig {
  private readonly target: THREE.WebGLRenderTarget;
  private readonly defaultIntensity: number;
  private isDisposed = false;

  public constructor(target: THREE.WebGLRenderTarget, defaultIntensity: number) {
    this.target = target;
    this.defaultIntensity = defaultIntensity;
  }

  public get texture(): THREE.Texture {
    return this.target.texture;
  }

  public applyToScene(scene: THREE.Scene, intensity = this.defaultIntensity): void {
    if (this.isDisposed) return;
    if (scene.environment !== this.target.texture) {
      scene.environment = this.target.texture;
    }
    scene.environmentIntensity = intensity;
  }

  public dispose(): void {
    if (this.isDisposed) return;
    this.isDisposed = true;
    this.target.dispose();
  }
}

/**
 * NORAD Subterranean Matte Carbon-Graphite, Laser-Emerald & Brushed-Gold PMREM IBL.
 * Overhead linear architectural lightbars + laser-emerald tunnel rim + warm gold vault kicker.
 */
export class ObsidianLabPMREM extends SinglePresetPMREM {
  public constructor(renderer: THREE.WebGLRenderer) {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const target = buildPmremFromStudioScene(
      pmrem,
      '#060a10',
      '#111a26',
      '#05070b',
      [
        // Overhead precision linear LED tunnel strips
        { position: [-6, 20, 0], lookAt: [-6, 0, 0], size: [18, 3.0], colorHex: '#d9f9ee', intensity: 4.5 },
        { position: [6, 20, 0], lookAt: [6, 0, 0], size: [14, 3.2], colorHex: '#fff0d6', intensity: 4.0 },
        // Cool laser-emerald optical conduit reflection strip
        { position: [-20, 7, 10], lookAt: [0, 1.5, 0], size: [16, 4.2], colorHex: '#34d399', intensity: 2.4 },
        // Warm brushed-gold LLM core vault rim kicker
        { position: [20, 7, -8], lookAt: [0, 1.5, 0], size: [14, 4.8], colorHex: '#f5be6b', intensity: 2.8 },
        // Subtle steel-blue side fill for legible carbon-graphite bevels
        { position: [0, 8, 22], lookAt: [0, 1, 0], size: [22, 6.0], colorHex: '#7da5d6', intensity: 1.5 },
      ],
      0.022,
    );
    pmrem.dispose();
    super(target, 1.05);
  }
}

/**
 * Bright Diagnostic Inspection Floodlight PMREM IBL for alternate inspection lighting mode.
 */
export class DiagnosticFloodPMREM extends SinglePresetPMREM {
  public constructor(renderer: THREE.WebGLRenderer) {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const target = buildPmremFromStudioScene(
      pmrem,
      '#b8cbe0',
      '#dce7f2',
      '#7a8594',
      [
        { position: [0, 22, 0], lookAt: [0, 0, 0], size: [30, 18], colorHex: '#ffffff', intensity: 3.8 },
        { position: [20, 11, 10], lookAt: [0, 1, 0], size: [18, 10], colorHex: '#eef6ff', intensity: 3.0 },
        { position: [-20, 11, -10], lookAt: [0, 1, 0], size: [18, 10], colorHex: '#d8e9fa', intensity: 2.4 },
        { position: [0, -14, 6], lookAt: [0, 0, 0], size: [26, 16], colorHex: '#94a3b8', intensity: 1.0 },
      ],
      0.038,
    );
    pmrem.dispose();
    super(target, 1.15);
  }
}
