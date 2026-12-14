import type { Config } from "jest";

/**
 * Tests run as CommonJS compiled by SWC (types are not checked here; run
 * `npm run typecheck` for that). `@elgato/streamdeck` is replaced by
 * test/__mocks__/@elgato/streamdeck.ts, so no Stream Deck is needed.
 */
const config: Config = {
  testEnvironment: "node",
  roots: ["<rootDir>/test"],
  testMatch: ["**/*.test.ts"],
  transform: {
    "^.+\\.ts$": [
      "@swc/jest",
      {
        jsc: {
          parser: { syntax: "typescript", decorators: true },
          transform: { decoratorVersion: "2022-03" },
          target: "es2022",
        },
        module: { type: "commonjs" },
      },
    ],
  },
  setupFilesAfterEnv: ["<rootDir>/test/setup.ts"],
  clearMocks: true,
  collectCoverageFrom: ["src/**/*.ts", "!src/types/**", "!src/plugin.ts"],
};

export default config;
