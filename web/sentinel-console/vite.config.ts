import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  base: "/sentinel-agent-firewall/",
  plugins: [react(), tailwindcss()],
  build: {
    target: "esnext",
    rollupOptions: {
      output: {
        manualChunks: {
          react: ["react", "react-dom", "react-dom/client"],
          three: ["three"],
          icons: ["lucide-react"],
          "policy-canary-engines": ["./src/engines/canaryEngine.ts", "./src/engines/policyEngine.ts"],
        },
      },
    },
  },
  test: {
    environment: "jsdom",
    globals: true,
  },
});
