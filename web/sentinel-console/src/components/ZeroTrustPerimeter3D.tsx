import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import type { FirewallDecision } from "../engines/sentinelEngine";
import type { TranslationCatalog } from "../i18n/translations";

export interface ZeroTrustPerimeter3DProps {
  decision: FirewallDecision;
  interceptLayerIndex: number;
  riskScore: number;
  rugPullActive: boolean;
  labels: TranslationCatalog["perimeter"];
}

export const ZeroTrustPerimeter3D: React.FC<ZeroTrustPerimeter3DProps> = ({
  decision,
  interceptLayerIndex,
  riskScore,
  rugPullActive,
  labels,
}) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef({ decision, interceptLayerIndex, riskScore, rugPullActive });
  stateRef.current = { decision, interceptLayerIndex, riskScore, rugPullActive };
  const [webglFallback, setWebglFallback] = useState(false);

  useEffect(() => {
    const container = hostRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
    } catch {
      setWebglFallback(true);
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(container.clientWidth || 800, container.clientHeight || 310);
    container.replaceChildren(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x06080b, 0.036);

    const camera = new THREE.PerspectiveCamera(
      42,
      (container.clientWidth || 800) / (container.clientHeight || 310),
      0.1,
      100
    );
    camera.position.set(0, 4.2, 10.6);
    camera.lookAt(0, 0, 0);

    scene.add(new THREE.AmbientLight(0xe0f2fe, 0.55));
    const key = new THREE.DirectionalLight(0xffffff, 1.6);
    key.position.set(5, 9, 7);
    scene.add(key);
    const threatLight = new THREE.PointLight(0xef4444, 2.5, 20);
    threatLight.position.set(-6, 3, 2);
    scene.add(threatLight);
    const coreLight = new THREE.PointLight(0x06b6d4, 3.0, 20);
    coreLight.position.set(6, 2, 2);
    scene.add(coreLight);

    const grid = new THREE.GridHelper(24, 24, 0x164e63, 0x0f172a);
    grid.position.y = -1.6;
    scene.add(grid);

    // 5 Zero-Trust Shield Planes
    const spacing = 2.05;
    const startX = -4.2;
    const gateMats: THREE.MeshStandardMaterial[] = [];
    const gateFrames: THREE.LineBasicMaterial[] = [];
    const geometries: THREE.BufferGeometry[] = [];
    const materials: THREE.Material[] = [];

    for (let idx = 0; idx < 5; idx++) {
      const x = startX + idx * spacing;
      const mat = new THREE.MeshStandardMaterial({
        color: 0x0e7490,
        emissive: 0x06b6d4,
        emissiveIntensity: 0.25,
        transparent: true,
        opacity: 0.28,
        side: THREE.DoubleSide,
      });
      gateMats.push(mat);
      materials.push(mat);
      const planeGeo = new THREE.BoxGeometry(0.12, 2.4, 2.8);
      geometries.push(planeGeo);
      const plane = new THREE.Mesh(planeGeo, mat);
      plane.position.set(x, 0, 0);
      scene.add(plane);

      const frameMat = new THREE.LineBasicMaterial({ color: 0x22d3ee });
      gateFrames.push(frameMat);
      materials.push(frameMat);
      const boxGeo = new THREE.BoxGeometry(0.14, 2.44, 2.84);
      const edgeGeo = new THREE.EdgesGeometry(boxGeo);
      boxGeo.dispose();
      geometries.push(edgeGeo);
      const edges = new THREE.LineSegments(edgeGeo, frameMat);
      edges.position.set(x, 0, 0);
      scene.add(edges);
    }

    // Protected LLM Agent Core on right
    const coreMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      emissive: 0x10b981,
      emissiveIntensity: 0.75,
      metalness: 0.7,
      roughness: 0.2,
    });
    materials.push(coreMat);
    const coreGeo = new THREE.IcosahedronGeometry(0.72, 1);
    geometries.push(coreGeo);
    const llmCore = new THREE.Mesh(coreGeo, coreMat);
    llmCore.position.set(6.0, 0, 0);
    scene.add(llmCore);

    const wireGeo = new THREE.IcosahedronGeometry(0.95, 1);
    const wireMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee, wireframe: true, transparent: true, opacity: 0.35 });
    geometries.push(wireGeo);
    materials.push(wireMat);
    const coreWire = new THREE.Mesh(wireGeo, wireMat);
    coreWire.position.copy(llmCore.position);
    scene.add(coreWire);

    // Incoming payload packet spheres
    const packets: THREE.Mesh[] = [];
    const packetMat = new THREE.MeshBasicMaterial({ color: 0x22c55e });
    const packetGeo = new THREE.SphereGeometry(0.1, 10, 10);
    materials.push(packetMat);
    geometries.push(packetGeo);
    for (let i = 0; i < 18; i++) {
      const p = new THREE.Mesh(packetGeo, packetMat);
      scene.add(p);
      packets.push(p);
    }

    let rafId = 0;
    const clock = new THREE.Clock();
    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || 800;
      const h = container.clientHeight || 310;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener("resize", onResize);

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const t = clock.getElapsedTime();
      const { decision: dec, interceptLayerIndex: stopIdx, rugPullActive: rp } = stateRef.current;

      camera.position.x = Math.sin(t * 0.22) * 1.1;
      camera.lookAt(0.6, 0, 0);

      llmCore.rotation.y = t * 0.7;
      coreWire.rotation.y = -t * 0.45;
      coreWire.rotation.x = t * 0.3;

      const blocked = dec === "BLOCK" || rp;
      const quarantined = dec === "QUARANTINE_APPROVAL";
      const stopX = blocked
        ? startX + Math.min(4, Math.max(0, stopIdx)) * spacing - 0.15
        : quarantined
          ? startX + 4 * spacing - 0.15
          : 5.5;

      packetMat.color.setHex(blocked ? 0xef4444 : quarantined ? 0xf59e0b : 0x22c55e);
      coreMat.emissive.setHex(rp ? 0xef4444 : blocked ? 0x06b6d4 : quarantined ? 0xf59e0b : 0x10b981);

      gateMats.forEach((m, idx) => {
        const isHitGate = (blocked && idx === Math.min(4, stopIdx)) || (quarantined && idx === 4);
        if (isHitGate) {
          m.emissive.setHex(blocked ? 0xef4444 : 0xf59e0b);
          m.emissiveIntensity = 0.85 + Math.abs(Math.sin(t * 7)) * 0.5;
          gateFrames[idx].color.setHex(blocked ? 0xf87171 : 0xfbbf24);
        } else {
          m.emissive.setHex(0x06b6d4);
          m.emissiveIntensity = 0.22;
          gateFrames[idx].color.setHex(0x22d3ee);
        }
      });

      const entryX = -6.8;
      packets.forEach((p, i) => {
        const phase = (t * 0.55 + i / packets.length) % 1;
        const x = entryX + phase * (stopX - entryX);
        p.position.x = x;
        p.position.y = Math.sin(phase * Math.PI * 3 + i) * 0.35;
        p.position.z = Math.cos(phase * Math.PI * 2 + i * 1.3) * 0.45;
      });

      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", onResize);
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      renderer.dispose();
    };
  }, []);

  if (webglFallback) {
    return (
      <div className="flex h-[310px] items-center justify-center border border-cyan-500/20 bg-[#0B0F14] font-mono text-xs text-cyan-300">
        {labels.fallback} {labels.verdict}={decision} | RISK={riskScore}/100
      </div>
    );
  }

  return (
    <div className="relative h-[310px] w-full overflow-hidden border border-cyan-500/20 bg-[#06080B]">
      <div ref={hostRef} className="h-full w-full" />
      <div className="pointer-events-none absolute left-3 right-3 top-3 flex flex-wrap gap-2 font-mono text-[10px]">
        <span className="border border-cyan-500/35 bg-[#06080B]/85 px-2 py-1 text-cyan-300">
          {labels.header}
        </span>
        <span
          className={`border px-2 py-1 ${
            decision === "BLOCK"
              ? "border-rose-500/50 bg-rose-500/15 text-rose-300"
              : decision === "QUARANTINE_APPROVAL"
                ? "border-amber-500/50 bg-amber-500/15 text-amber-300"
                : "border-emerald-500/50 bg-emerald-500/15 text-emerald-300"
          }`}
        >
          {labels.verdict}: {decision} ({riskScore}/100)
        </span>
      </div>
      <div className="pointer-events-none absolute bottom-2 left-2 right-2 grid grid-cols-5 gap-1 font-mono text-[8px] text-slate-400 sm:left-3 sm:right-3 sm:text-[9px]">
        {labels.layers.map((lbl, idx) => (
          <div
            key={idx}
            className={`truncate border px-1 py-1 text-center sm:px-1.5 ${
              decision === "BLOCK" && idx === Math.min(4, interceptLayerIndex)
                ? "border-rose-500/60 bg-rose-500/20 text-rose-200"
                : "border-white/10 bg-[#06080B]/85 text-slate-300"
            }`}
          >
            {lbl}
          </div>
        ))}
      </div>
    </div>
  );
};

export default ZeroTrustPerimeter3D;
