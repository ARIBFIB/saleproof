import mongoose from "mongoose";
import {
  DuplicateEmailError,
  type AdminStore,
  type AuthStore,
  type Permissions,
  type Role,
  type UserRecord,
} from "./store.ts";

const userSchema = new mongoose.Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    role: { type: String, required: true, enum: ["Owner", "Editor", "Viewer"] },
    // Empty until an invited user sets a password.
    passwordHash: { type: String, default: "" },
    active: { type: Boolean, default: true },
    lastLoginAt: { type: Date, default: null },
  },
  { timestamps: true },
);
userSchema.index({ role: 1, active: 1 });

const sessionSchema = new mongoose.Schema({
  tokenHash: { type: String, required: true, unique: true },
  userId: { type: String, required: true, index: true },
  // Atlas deletes the session by itself after this time.
  expiresAt: { type: Date, required: true, expires: 0 },
});

const tokenSchema = new mongoose.Schema({
  tokenHash: { type: String, required: true, unique: true },
  kind: { type: String, required: true, enum: ["invite", "reset"] },
  userId: { type: String, required: true, index: true },
  expiresAt: { type: Date, required: true, expires: 0 },
});

const settingSchema = new mongoose.Schema(
  { key: { type: String, required: true, unique: true }, value: { type: mongoose.Schema.Types.Mixed, default: {} } },
  { timestamps: true },
);

export const User = mongoose.model("User", userSchema);
export const Session = mongoose.model("Session", sessionSchema);
export const AuthToken = mongoose.model("AuthToken", tokenSchema);
export const Setting = mongoose.model("Setting", settingSchema);

// Creates the indexes (unique email, expiry of sessions and tokens) before the first request.
export async function ensureIndexes(): Promise<void> {
  await Promise.all([User.init(), Session.init(), AuthToken.init(), Setting.init()]);
}

// db.ts turns on sanitizeFilter. Operators written by this file are marked trusted so they still work.
const trusted = mongoose.trusted;
const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

type Doc = {
  _id: unknown;
  email: string;
  name: string;
  role: string;
  passwordHash?: string | null;
  active?: boolean | null;
  lastLoginAt?: Date | null;
  createdAt?: Date | null;
};

function toUser(d: Doc | null): UserRecord | null {
  if (!d) return null;
  return {
    id: String(d._id),
    email: d.email,
    name: d.name,
    role: d.role as Role,
    passwordHash: d.passwordHash ?? "",
    active: d.active !== false,
    lastLoginAt: d.lastLoginAt ?? null,
    createdAt: d.createdAt ?? null,
  };
}

const isDuplicate = (err: unknown) => typeof err === "object" && err !== null && (err as { code?: number }).code === 11000;

export const mongoStore: AuthStore & AdminStore = {
  async findUserByEmail(email) {
    return toUser(await User.findOne({ email }).lean());
  },
  async findUserById(id) {
    if (!mongoose.isValidObjectId(id)) return null;
    return toUser(await User.findById(id).lean());
  },
  async touchLogin(userId) {
    await User.updateOne({ _id: userId }, { lastLoginAt: new Date() });
  },
  async setPassword(userId, passwordHash) {
    await User.updateOne({ _id: userId }, { passwordHash });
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
  async deleteSessionsForUser(userId, exceptTokenHash) {
    await Session.deleteMany(exceptTokenHash ? { userId, tokenHash: trusted({ $ne: exceptTokenHash }) } : { userId });
  },
  async createToken(kind, tokenHash, userId, expiresAt) {
    await AuthToken.deleteMany({ userId, kind });
    await AuthToken.create({ tokenHash, kind, userId, expiresAt });
  },
  async consumeToken(kind, tokenHash) {
    const t = await AuthToken.findOneAndDelete({ tokenHash, kind, expiresAt: trusted({ $gt: new Date() }) }).lean();
    return t ? { userId: t.userId } : null;
  },

  async listUsers(q) {
    const filter: Record<string, unknown> = {};
    if (q.role) filter.role = q.role;
    if (q.status === "disabled") filter.active = false;
    if (q.status === "active") Object.assign(filter, { active: trusted({ $ne: false }), passwordHash: trusted({ $nin: ["", null] }) });
    if (q.status === "invited") Object.assign(filter, { active: trusted({ $ne: false }), passwordHash: trusted({ $in: ["", null] }) });
    if (q.search) {
      const rx = trusted({ $regex: escapeRegex(q.search), $options: "i" });
      filter.$or = [{ name: rx }, { email: rx }];
    }
    const [docs, total] = await Promise.all([
      User.find(filter)
        .sort(q.sort + " _id")
        .skip((q.page - 1) * q.limit)
        .limit(q.limit)
        .lean(),
      User.countDocuments(filter),
    ]);
    return { items: docs.map((d) => toUser(d) as UserRecord), total };
  },
  async createUser(input) {
    try {
      const d = await User.create({ ...input, passwordHash: "", active: true });
      return toUser(d.toObject()) as UserRecord;
    } catch (err) {
      if (isDuplicate(err)) throw new DuplicateEmailError();
      throw err;
    }
  },
  async updateUser(id, patch) {
    if (!mongoose.isValidObjectId(id)) return null;
    return toUser(await User.findByIdAndUpdate(id, patch, { returnDocument: "after", runValidators: true }).lean());
  },
  async deleteUser(id) {
    if (!mongoose.isValidObjectId(id)) return false;
    const gone = await User.findByIdAndDelete(id).lean();
    if (!gone) return false;
    await Promise.all([Session.deleteMany({ userId: id }), AuthToken.deleteMany({ userId: id })]);
    return true;
  },
  async countActiveOwners() {
    return User.countDocuments({ role: "Owner", active: trusted({ $ne: false }), passwordHash: trusted({ $nin: ["", null] }) });
  },
  async getPermissions() {
    const s = await Setting.findOne({ key: "permissions" }).lean();
    return (s?.value ?? {}) as Permissions;
  },
  async setPermissions(p) {
    await Setting.updateOne({ key: "permissions" }, { key: "permissions", value: p }, { upsert: true });
  },
};
