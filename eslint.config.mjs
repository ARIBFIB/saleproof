import js from "@eslint/js";
import tseslint from "typescript-eslint";
import reactHooks from "eslint-plugin-react-hooks";
import nextPlugin from "@next/eslint-plugin-next";

// Starter rules for the whole repo. Problems show as warnings so old code does not block a commit;
// only real mistakes (such as a syntax error) stop it. Tighten the rules later, one at a time.
export default tseslint.config(
  {
    ignores: [
      "**/node_modules/**",
      "**/.next/**",
      "**/dist/**",
      "**/build/**",
      "**/coverage/**",
      "**/uploads/**",
      "**/_backup/**",
      "**/next-env.d.ts",
      "Frontend/saleproof-client/data/**",
    ],
  },
  js.configs.recommended,
  {
    // Real React Hooks and Next.js rules for the two Next.js apps. Everything is a warning so old code does not block a commit.
    files: ["Frontend/**/*.{ts,tsx}"],
    plugins: { "react-hooks": reactHooks, "@next/next": nextPlugin },
    rules: {
      "react-hooks/rules-of-hooks": "warn",
      "react-hooks/exhaustive-deps": "warn",
      ...Object.fromEntries(Object.keys(nextPlugin.configs.recommended.rules).map((name) => [name, "warn"])),
      "@next/next/no-html-link-for-pages": "off",
    },
  },
  ...tseslint.configs.recommended,
  {
    rules: {
      "@typescript-eslint/no-explicit-any": "warn",
      "@typescript-eslint/no-unused-vars": ["warn", { argsIgnorePattern: "^_", varsIgnorePattern: "^_", caughtErrorsIgnorePattern: "^_" }],
      "@typescript-eslint/no-empty-object-type": "warn",
      "@typescript-eslint/no-require-imports": "warn",
      "@typescript-eslint/ban-ts-comment": "warn",
      "no-empty": ["warn", { allowEmptyCatch: true }],
      "no-useless-escape": "warn",
      "no-control-regex": "warn",
      "prefer-const": "warn",
      "no-undef": "off",
      "no-useless-assignment": "warn",
      "preserve-caught-error": "warn",
    },
  },
);
