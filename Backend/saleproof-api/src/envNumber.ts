// Reads a whole number from an environment text. A missing, broken or out-of-range value gives the fallback,
// so a typo in .env can never switch a safety limit off by accident.
export function intFrom(text: string | undefined, fallback: number, min: number, max: number): number {
  if (text === undefined || text.trim() === "") return fallback;
  const n = Number(text);
  return Number.isInteger(n) && n >= min && n <= max ? n : fallback;
}