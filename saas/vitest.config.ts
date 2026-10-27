import { defineConfig } from "vitest/config";

// Database and browser suites have separate commands so a missing service cannot masquerade as a pass.
export default defineConfig({
  test: { include: ["tests/unit/**/*.test.ts"], environment: "node" },
});
