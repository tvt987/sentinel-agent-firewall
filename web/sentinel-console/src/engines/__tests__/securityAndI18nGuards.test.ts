import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { TRANSLATIONS } from "../../i18n/translations";

const WEB_ROOT = path.resolve(__dirname, "../../..");
const REPO_ROOT = path.resolve(WEB_ROOT, "../..");
const SRC_ROOT = path.join(WEB_ROOT, "src");

function collectSourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "__tests__") continue;
      out.push(...collectSourceFiles(full));
    } else if (/\.(ts|tsx|css)$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

function flattenKeys(obj: unknown, prefix = ""): Record<string, string> {
  const out: Record<string, string> = {};
  if (Array.isArray(obj)) {
    obj.forEach((v, idx) => Object.assign(out, flattenKeys(v, `${prefix}[${idx}]`)));
  } else if (obj && typeof obj === "object") {
    for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
      Object.assign(out, flattenKeys(v, prefix ? `${prefix}.${k}` : k));
    }
  } else if (typeof obj === "string") {
    out[prefix] = obj;
  }
  return out;
}

describe("Sentinel v3.0 Security, CSP, SAST, Zero-Emoji, Lazy-Split & i18n Guards", () => {
  it("enforces strict OWASP Content-Security-Policy meta in index.html without unsafe-eval", () => {
    const html = fs.readFileSync(path.join(WEB_ROOT, "index.html"), "utf-8");
    const cspMatch = html.match(/http-equiv="Content-Security-Policy"\s+content="([^"]+)"/i);
    expect(cspMatch).not.toBeNull();
    const csp = cspMatch![1];
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("script-src 'self'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("base-uri 'self'");
    expect(csp).not.toContain("unsafe-eval");
    // Meta CSP must not include frame-ancestors (triggers Chromium warning)
    expect(csp).not.toContain("frame-ancestors");
  });

  it("has zero SAST anti-patterns (innerHTML, dangerouslySetInnerHTML, eval, new Function, document.write)", () => {
    const files = collectSourceFiles(SRC_ROOT);
    expect(files.length).toBeGreaterThanOrEqual(8);
    const forbidden = [
      /\.innerHTML\s*=/,
      /\.outerHTML\s*=/,
      /dangerouslySetInnerHTML/,
      /\beval\s*\(/,
      /new\s+Function\s*\(/,
      /document\.write\s*\(/,
    ];
    for (const f of files) {
      const text = fs.readFileSync(f, "utf-8");
      for (const pat of forbidden) {
        expect(pat.test(text), `SAST hit ${pat} in ${path.basename(f)}`).toBe(false);
      }
    }
  });

  it("mounts Three.js canvas cleanly with replaceChildren() instead of innerHTML", () => {
    const threeSrc = fs.readFileSync(path.join(SRC_ROOT, "components", "ZeroTrustPerimeter3D.tsx"), "utf-8");
    expect(threeSrc).toContain("container.replaceChildren(renderer.domElement)");
    expect(threeSrc).not.toContain("innerHTML");
  });

  it("contains zero UI emojis across all frontend source files and index.html", () => {
    const files = [...collectSourceFiles(SRC_ROOT), path.join(WEB_ROOT, "index.html")];
    const emojiRe = /\p{Extended_Pictographic}/u;
    for (const f of files) {
      const text = fs.readFileSync(f, "utf-8");
      expect(emojiRe.test(text), `Emoji detected in ${path.basename(f)}`).toBe(false);
    }
  });

  it("maintains 100% EN / VI translation key parity with non-empty localized strings", () => {
    const enFlat = flattenKeys(TRANSLATIONS.en);
    const viFlat = flattenKeys(TRANSLATIONS.vi);
    const enKeys = Object.keys(enFlat).sort();
    const viKeys = Object.keys(viFlat).sort();

    expect(enKeys.length).toBeGreaterThanOrEqual(80);
    expect(viKeys).toEqual(enKeys);
    for (const k of enKeys) {
      expect(enFlat[k].trim().length, `Empty EN value for ${k}`).toBeGreaterThan(0);
      expect(viFlat[k].trim().length, `Empty VI value for ${k}`).toBeGreaterThan(0);
    }
    expect(TRANSLATIONS.en.appTitle).not.toBe(TRANSLATIONS.vi.appTitle);
    expect(TRANSLATIONS.en.tabs.canary).not.toBe(TRANSLATIONS.vi.tabs.canary);
    expect(TRANSLATIONS.en.tabs.policy).not.toBe(TRANSLATIONS.vi.tabs.policy);
  });

  it("lazy-loads ZeroTrustPerimeter3D and all 4 secondary tabs with Suspense", () => {
    const appSrc = fs.readFileSync(path.join(SRC_ROOT, "App.tsx"), "utf-8");
    expect(appSrc).toContain('lazy(() => import("./components/ZeroTrustPerimeter3D"))');
    expect(appSrc).toContain('lazy(() => import("./components/McpPinningTab"))');
    expect(appSrc).toContain('lazy(() => import("./components/ApprovalsAuditTab"))');
    expect(appSrc).toContain('lazy(() => import("./components/CanaryComplianceTab"))');
    expect(appSrc).toContain('lazy(() => import("./components/PolicySandboxTab"))');
    expect(appSrc).toContain("<Suspense");
  });

  it("configures Vite manualChunks for three and react", () => {
    const viteCfg = fs.readFileSync(path.join(WEB_ROOT, "vite.config.ts"), "utf-8");
    expect(viteCfg).toContain('three: ["three"]');
    expect(viteCfg).toContain('react: ["react", "react-dom"');
  });

  it("ships OpenAPI 3.1.0 v3.0.0 spec, Dockerfiles, and all 3 Architecture Decision Records", () => {
    const requiredFiles = [
      path.join(REPO_ROOT, "openapi", "openapi.yaml"),
      path.join(REPO_ROOT, "services", "sentinel-guard-python", "Dockerfile"),
      path.join(REPO_ROOT, "docker-compose.yml"),
      path.join(REPO_ROOT, "docs", "ADR-001-OWASP-Agentic-5-Gate-Defense.md"),
      path.join(REPO_ROOT, "docs", "ADR-002-MCP-Manifest-Pinning-And-Canary-Traps.md"),
      path.join(REPO_ROOT, "docs", "ADR-003-ZeroTrust-Agent-Policy-Sandbox.md"),
    ];
    for (const filePath of requiredFiles) {
      expect(fs.existsSync(filePath), `Missing artifact ${filePath}`).toBe(true);
    }
  });
});
