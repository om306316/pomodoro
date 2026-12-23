import { defineConfig } from "vitest/config";

// Security-rules tests. Run through `npm run test:rules`, which starts the
// Firestore emulator (Java 21+) and sets FIRESTORE_EMULATOR_HOST.
export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/rules/**/*.test.ts"],
    testTimeout: 20_000,
    hookTimeout: 30_000,
    fileParallelism: false,
  },
});
