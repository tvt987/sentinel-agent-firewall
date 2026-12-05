import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  base: "./",
  plugins: [react(), tailwindcss()],
  build: {
    target: "esnext",
    rollupOptions: {
      output: {
        manualChunks(id) {
          // Rule 5: Normalize Windows backslashes so vendor chunks never collapse into index.js
          const n = id.split("\\").join("/");
          if (
            n.includes("/node_modules/react/") ||
            n.includes("/node_modules/react-dom/") ||
            n.includes("/node_modules/scheduler/")
          ) {
            return "react";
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
