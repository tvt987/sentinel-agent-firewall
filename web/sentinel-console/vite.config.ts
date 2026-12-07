import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export const LAZY_PRELOAD_EXCLUDE_RE =
  /(?:ProjectDocsDrawer|workbench-deep|postprocessing|three-postprocessing)/i;

export function resolveModulePreloadDependencies(
  _filename: string,
  deps: string[],
  context?: { hostId: string; hostType: "html" | "js" },
): string[] {
  return deps.filter((dep) => {
    if (LAZY_PRELOAD_EXCLUDE_RE.test(dep)) {
      return false;
    }
    if (context?.hostType === "html" && /(?:graphics-aaa|three)/i.test(dep)) {
      return false;
    }
    return true;
  });
}

export default defineConfig({
  base: "./",
  plugins: [react(), tailwindcss()],
  build: {
    target: "esnext",
    modulePreload: {
      resolveDependencies: resolveModulePreloadDependencies,
    },
    rollupOptions: {
      output: {
        manualChunks(id) {
          // Rule 5: Normalize Windows backslashes so vendor chunks never collapse into index.js
          const n = id.split("\\").join("/");
          if (
            n.includes("vite/preload-helper") ||
            n.includes("/node_modules/react/") ||
            n.includes("/node_modules/react-dom/") ||
            n.includes("/node_modules/scheduler/")
          ) {
            return "react";
          }
          if (
            n.includes("/node_modules/three/examples/jsm/postprocessing/") ||
            n.includes("/node_modules/postprocessing/")
          ) {
            return "three-postprocessing";
          }
          if (n.includes("/node_modules/three/")) {
            return "three";
          }
          if (
            n.includes("/src/graphics/") ||
            n.includes("/src/components/ZeroTrustPerimeter3D")
          ) {
            return "graphics-aaa";
          }
          if (
            n.includes("/src/components/WorkbenchDeep") ||
            n.includes("/src/components/McpPinningTab") ||
            n.includes("/src/components/ApprovalsAuditTab") ||
            n.includes("/src/components/CanaryComplianceTab") ||
            n.includes("/src/components/PolicySandboxTab") ||
            n.includes("/src/engines/canaryEngine") ||
            n.includes("/src/engines/policyEngine")
          ) {
            return "workbench-deep";
          }
          if (
            n.includes("/node_modules/lucide-react/") ||
            n.includes("/src/engines/sentinelEngine") ||
            n.includes("/src/engines/sentinelActivityDirector") ||
            n.includes("/src/engines/sentinelAudioFoley") ||
            n.includes("/src/engines/sentinelGuidedTour") ||
            n.includes("/src/i18n/translations")
          ) {
            return "sentinel-core";
          }
          return undefined;
        },
      },
    },
  },
  test: {
    environment: "node",
    globals: true,
  },
});
