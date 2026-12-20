import js from "@eslint/js";
import tseslint from "typescript-eslint";

const noopRule = { meta: { schema: [] }, create: () => ({}) };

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
    // The Next.js apps have comments like "eslint-disable-next-line @next/next/no-img-element". These empty rules
    // only make those names known to ESLint (the real Next.js and React Hooks plugins are not installed here).
    plugins: {
      "@next/next": { rules: { "no-img-element": noopRule } },
      "react-hooks": { rules: { "exhaustive-deps": noopRule, "rules-of-hooks": noopRule } },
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
