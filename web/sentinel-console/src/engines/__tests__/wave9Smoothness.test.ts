// @vitest-environment node
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const WEB_ROOT = path.resolve(__dirname, "../../..");
const SRC_ROOT = path.join(WEB_ROOT, "src");

describe("Wave 11 AAA Graphics, Field-Hardening Rules 1-12 & 60 FPS Regression Guards", () => {
  it("enforces visibilitychange + IntersectionObserver pause, clamped dt, warmup skip, fenceSync, and <= 60 FPS HUD", () => {
    const rtSrc = fs.readFileSync(path.join(SRC_ROOT, "graphics", "studioStageRuntime.ts"), "utf-8");
    expect(rtSrc).toContain("visibilitychange");
    expect(rtSrc).toContain("document.hidden");
    expect(rtSrc).toContain("new IntersectionObserver");
    expect(rtSrc).toContain("threshold: 0.05");
    expect(rtSrc).toContain("preserveDrawingBuffer: false");
    expect(rtSrc).toContain("shadowMap.autoUpdate");
    expect(rtSrc).toContain("fenceSync");
    expect(rtSrc).toContain("this.frameCounter > 2");
    expect(rtSrc).toContain("Math.min(60,");
    expect(rtSrc).toContain("setSize(width, height, false)");
    expect(rtSrc).toContain("__TVT_STAGE_METRICS__");
  });

  it("performs complete Three.js scene.traverse() disposal and bans PointLights & renderer.clippingPlanes", () => {
    const rtSrc = fs.readFileSync(path.join(SRC_ROOT, "graphics", "studioStageRuntime.ts"), "utf-8");
    const stageSrc = fs.readFileSync(path.join(SRC_ROOT, "components", "ZeroTrustPerimeter3D.tsx"), "utf-8");
    expect(rtSrc).toContain("this.scene.traverse(");
    expect(rtSrc).toContain("obj.geometry?.dispose()");
    expect(rtSrc).toContain("mat.dispose()");
    expect(rtSrc).toContain("tex.dispose()");
    expect(rtSrc).toContain("this.renderer.dispose()");
    expect(stageSrc).not.toContain("PointLight");
    expect(stageSrc).not.toContain("clippingPlanes");
    expect(stageSrc).toContain("fps-telemetry-pill");
    expect(stageSrc).toContain("prefers-reduced-motion: reduce");
  });

  it("ships 6 distinct custom GLSL shaders including AirlockGateShockwaveGLSL and VaultSectionCutawayGLSL", () => {
    const shSrc = fs.readFileSync(path.join(SRC_ROOT, "graphics", "firewallShaders.ts"), "utf-8");
    for (const shaderTag of [
      "AirlockGateShockwaveGLSL",
      "TunnelOpticalDeckGLSL",
      "VaultSectionCutawayGLSL",
      "OpticalBeamStreamGLSL",
      "LlmCoreShieldGLSL",
      "BunkerChamberBackdropGLSL",
    ]) {
      expect(shSrc).toContain(shaderTag);
    }
  });

  it("enforces Rule 12 anti-scroll-trap in CSS and modifier-gated wheel zoom on 3D canvas", () => {
    const css = fs.readFileSync(path.join(SRC_ROOT, "index.css"), "utf-8");
    expect(css).toContain("@media (prefers-reduced-motion: reduce)");
    expect(css).toContain("content-visibility: auto");
    expect(css).toContain("overflow-x: clip");
    expect(css).toContain("cubic-bezier(0.22, 1, 0.36, 1)");
    // Rule 12: NEVER overscroll-behavior: contain on html/body, NEVER global scroll-behavior: smooth
    expect(css).not.toMatch(/html\s*,\s*body\s*\{[^}]*overscroll-behavior\s*:\s*contain/i);
    expect(css).not.toMatch(/html\s*\{[^}]*scroll-behavior\s*:\s*smooth/i);

    const stageSrc = fs.readFileSync(path.join(SRC_ROOT, "components", "ZeroTrustPerimeter3D.tsx"), "utf-8");
    expect(stageSrc).toContain("e.ctrlKey || e.metaKey || e.altKey");
  });

  it("implements keyboard shortcuts while guarding editable inputs", () => {
    const appSrc = fs.readFileSync(path.join(SRC_ROOT, "App.tsx"), "utf-8");
    expect(appSrc).toContain('window.addEventListener("keydown"');
    expect(appSrc).toContain('target.tagName === "INPUT"');
    expect(appSrc).toContain('target.tagName === "TEXTAREA"');
    expect(appSrc).toContain('target.tagName === "SELECT"');
    expect(appSrc).toContain("target.isContentEditable");
    expect(appSrc).toContain('e.code === "Space"');
    expect(appSrc).toContain('e.key === "?"');
    expect(appSrc).toContain("shortcut-legend-pill");
  });
});
