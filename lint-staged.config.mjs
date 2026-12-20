export default {
  "*.{js,mjs,cjs,jsx,ts,tsx}": ["eslint --fix --max-warnings=-1", "prettier --write"],
  "*.{json,md,yml,yaml,css}": ["prettier --write"],
};
