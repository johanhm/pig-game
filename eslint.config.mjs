import js from "@eslint/js";
import tseslint from "typescript-eslint";
import reactHooks from "eslint-plugin-react-hooks";
import globals from "globals";

export default tseslint.config(
  {
    ignores: [
      "dist/**",
      "coverage/**",
      "node_modules/**",
      "playwright-report/**",
      "playwright/.cache/**",
      "test-results/**",
    ],
  },
  {
    files: ["public/assets/audio/volvo-engine-worklet.js"],
    languageOptions: {
      globals: {
        AudioWorkletProcessor: "readonly",
        sampleRate: "readonly",
        registerProcessor: "readonly",
        WebAssembly: "readonly",
      },
    },
  },
  { linterOptions: { noInlineConfig: true, reportUnusedDisableDirectives: "error" } },
  js.configs.recommended,
  { rules: { "no-eval": "error", "no-implied-eval": "error", "no-new-func": "error" } },
  ...tseslint.configs.recommended,
  { languageOptions: { parserOptions: { tsconfigRootDir: import.meta.dirname } } },
  {
    files: ["src/**/*.{ts,tsx}"],
    languageOptions: { globals: { ...globals.browser } },
    plugins: { "react-hooks": reactHooks },
    rules: { "react-hooks/rules-of-hooks": "error", "react-hooks/exhaustive-deps": "error" },
  },
  {
    files: ["src/**/*.test.{ts,tsx}", "src/test/**/*.ts"],
    languageOptions: {
      globals: {
        ...globals.browser,
        describe: "readonly",
        it: "readonly",
        expect: "readonly",
        vi: "readonly",
        beforeEach: "readonly",
        afterEach: "readonly",
        beforeAll: "readonly",
        afterAll: "readonly",
      },
    },
  },
  {
    files: ["src/{domain,application,content}/**/*.ts"],
    ignores: ["**/*.test.ts"],
    rules: {
      "no-restricted-globals": [
        "error",
        "window",
        "document",
        "localStorage",
        "sessionStorage",
        "navigator",
        "fetch",
        "XMLHttpRequest",
        "WebSocket",
        "AudioContext",
        "performance",
        "requestAnimationFrame",
        "setTimeout",
        "setInterval",
      ],
      "no-restricted-properties": [
        "error",
        {
          object: "Math",
          property: "random",
          message: "Pass a deterministic seed or injected random source.",
        },
        { object: "Date", property: "now", message: "Pass time explicitly." },
      ],
      "no-restricted-syntax": [
        "error",
        { selector: 'NewExpression[callee.name="Date"]', message: "Pass time explicitly." },
      ],
    },
  },
  {
    files: ["*.mjs", "scripts/**/*.mjs", "eslint.config.mjs"],
    languageOptions: { globals: globals.node },
  },
);
