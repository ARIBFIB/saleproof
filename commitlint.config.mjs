// Commit messages follow "type: text" (feat, fix, docs, chore, refactor, test ...).
// push.ps1 writes "file names (yyyy-MM-dd HH:mm)" messages; those are allowed too.
export default {
  extends: ["@commitlint/config-conventional"],
  ignores: [(message) => /\(\d{4}-\d{2}-\d{2} \d{2}:\d{2}\)\s*$/.test(message.split("\n")[0] ?? "")],
};
