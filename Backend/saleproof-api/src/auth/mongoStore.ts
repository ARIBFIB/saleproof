import mongoose from "mongoose";
import type { AuthStore, Role, UserRecord } from "./store.ts";

const userSchema = new mongoose.Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    role: { type: String, required: true, enum: ["Owner", "Editor", "Viewer"] },
    passwordHash: { type: String, required: true },
    active: { type: Boolean, default: true },
  },
  { timestamps: true },
);

const sessionSchema = new mongoose.Schema({
  tokenHash: { type: String, required: true, unique: true },
  userId: { type: String, required: true, index: true },
  // Atlas deletes the session by itself after this time.
  expiresAt: { type: Date, required: true, expires: 0 },
});

export const User = mongoose.model("User", userSchema);
export const Session = mongoose.model("Session", sessionSchema);

type Doc = { _id: unknown; email: string; name: string; role: string; passwordHash: string; active?: boolean | null };

function toUser(d: Doc | null): UserRecord | null {
  if (!d) return null;
  return { id: String(d._id), email: d.email, name: d.name, role: d.role as Role, passwordHash: d.passwordHash, active: d.active !== false };
}

export const mongoStore: AuthStore = {
  async findUserByEmail(email) {
    return toUser(await User.findOne({ email }).lean());
  },
  async findUserById(id) {
    return toUser(await User.findById(id).lean());
  },
  async createSession(tokenHash, userId, expiresAt) {
    await Session.create({ tokenHash, userId, expiresAt });
  },
  async findSession(tokenHash) {
    const s = await Session.findOne({ tokenHash }).lean();
    return s ? { userId: s.userId, expiresAt: s.expiresAt } : null;
  },
  async deleteSession(tokenHash) {
    await Session.deleteOne({ tokenHash });
  },
};
