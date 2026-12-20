/** Import rules for the three apps. Run: npm run deps:graph */
module.exports = {
  forbidden: [
    {
      name: "no-circular",
      severity: "error",
      comment: "Two files that import each other (directly or through others) are hard to change and can break at start-up.",
      from: {},
      to: { circular: true, viaOnly: { dependencyTypesNot: ["type-only"] } },
    },
    {
      name: "no-orphans",
      severity: "warn",
      comment: "A file nothing imports. It may be dead code, or an entry file the tool does not know about.",
      from: {
        orphan: true,
        pathNot: [
          "(^|/)\\.[^/]+\\.(js|cjs|mjs|ts|json)$",
          "\\.d\\.ts$",
          "(^|/)tsconfig\\.json$",
          "(^|/)(next|eslint|commitlint|lint-staged)\\.config\\.(js|mjs|ts)$",
          "/(app|pages)/.*\\b(page|layout|loading|error|global-error|not-found|route)\\.tsx?$",
          "/(tests?|scripts)/",
          "/src/(server|create-owner|main)\\.ts$",
        ],
      },
      to: {},
    },
  ],
  options: {
    doNotFollow: { path: "node_modules" },
    exclude: { path: "(^|/)(node_modules|\\.next|_backup|dist|build)(/|$)" },
    tsPreCompilationDeps: "specify",
    enhancedResolveOptions: { exportsFields: ["exports"], conditionNames: ["import", "require", "node", "default", "types"] },
  },
};
