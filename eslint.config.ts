import js from "@eslint/js";
import prettier from "eslint-config-prettier";
import { defineConfig, globalIgnores } from "eslint/config";
import tseslint from "typescript-eslint";

export default defineConfig(
  // The plugin folder holds the build output (bin, the built ui pages).
  globalIgnores(["xyz.emradc.yamaha-extended-control.sdPlugin/", "dist/", "coverage/"]),
  js.configs.recommended,
  tseslint.configs.recommendedTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        project: "./tsconfig.test.json",
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      // A leading underscore marks a parameter or binding as deliberately unused.
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_", ignoreRestSiblings: true },
      ],
    },
  },
  {
    files: ["test/**/*.ts"],
    rules: {
      // Jest matchers take methods of mocks, e.g. expect(logger.error).toHaveBeenCalled().
      "@typescript-eslint/unbound-method": "off",
      // Mocks are async to match the functions they replace, without awaiting anything.
      "@typescript-eslint/require-await": "off",
    },
  },
  // Formatting is left to Prettier.
  prettier,
);
