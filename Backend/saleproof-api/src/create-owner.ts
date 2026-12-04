// Creates the first Owner (or resets that user's password):  npm run create-owner
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { hashPassword } from "./auth/password.ts";
import { Session, User } from "./auth/mongoStore.ts";
import { loadConfig } from "./config.ts";
import { closeDb, connectDb } from "./db.ts";

let hidden = false;
const out = new Writable({
  write(chunk, _enc, done) {
    if (!hidden) process.stdout.write(chunk);
    done();
  },
});
const rl = createInterface({ input: process.stdin, output: out, terminal: true });

async function askHidden(label: string): Promise<string> {
  process.stdout.write(label);
  hidden = true;
  const value = await rl.question("");
  hidden = false;
  process.stdout.write("\n");
  return value;
}

try {
  const email = (await rl.question("Owner email: ")).trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("That is not a valid email.");
  const name = (await rl.question("Name: ")).trim();
  if (!name) throw new Error("Name is required.");
  const password = await askHidden("Password (10+ characters, hidden): ");
  if (password.length < 10) throw new Error("Password must be at least 10 characters.");
  if ((await askHidden("Password again: ")) !== password) throw new Error("Passwords do not match.");

  await connectDb(loadConfig());
  await User.init();
  const passwordHash = await hashPassword(password);
  const user = await User.findOneAndUpdate({ email }, { email, name, role: "Owner", active: true, passwordHash }, { upsert: true, returnDocument: "after" });
  await Session.deleteMany({ userId: String(user._id) });
  console.log("Owner saved: " + email);
} catch (err) {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
} finally {
  rl.close();
  await closeDb();
}
