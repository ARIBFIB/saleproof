// Same rules as the backend (saleproof-nest: z.string().min(10).max(200)), so a bad password is caught before it is sent.
export const PASSWORD_MIN = 10;
export const PASSWORD_MAX = 200;

// Returns "" when the new password is fine, otherwise the sentence to show.
export function checkNewPassword(password: string, confirm: string, current = ""): string {
  if (password.length < PASSWORD_MIN) return "Use at least " + PASSWORD_MIN + " characters.";
  if (password.length > PASSWORD_MAX) return "Use at most " + PASSWORD_MAX + " characters.";
  if (/^\s+$/.test(password)) return "The password cannot be only spaces.";
  if (current && password === current) return "Choose a password different from the current one.";
  if (password !== confirm) return "The two passwords do not match.";
  return "";
}

// 0 (weak) to 3 (strong). A hint for the eye, not a rule.
export function strength(password: string): 0 | 1 | 2 | 3 {
  if (password.length < PASSWORD_MIN) return 0;
  const kinds = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((r) => r.test(password)).length;
  if (password.length >= 14 && kinds >= 3) return 3;
  return kinds >= 3 || password.length >= 14 ? 2 : 1;
}
