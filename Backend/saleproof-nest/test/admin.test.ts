import { describe, expect, it } from "vitest";
import { sha } from "../src/auth/session";
import { startApp } from "./helpers/app";
import { owner } from "./helpers/memoryStore";

const PASS = "correct-horse-battery";
const OWNER_ID = "a".repeat(24);

// Starts the app with one Owner (signed in) and returns helpers that send the Owner's token.
async function boot(extra: Parameters<typeof owner>[0][] = []) {
  const users = [await owner(), ...(await Promise.all(extra.map((e) => owner(e!))))];
  const ctx = await startApp(users);
  const login = async (email: string, password = PASS) => (await ctx.call("POST", "/auth/login", {}, { email, password })).json().token as string;
  const h = { authorization: "Bearer " + (await login("boss@x.com")) };
  return { ...ctx, h, login };
}

describe("admin users", () => {
  it("only an Owner can use it (401 for visitors, 403 for others)", async () => {
    const { app, call, login } = await boot([{ id: "c".repeat(24), email: "ed@x.com", name: "Ed", role: "Editor" }]);
    expect((await call("GET", "/admin/users")).statusCode).toBe(401);
    const ed = { authorization: "Bearer " + (await login("ed@x.com")) };
    expect((await call("GET", "/admin/users", ed)).statusCode).toBe(403);
    expect((await call("POST", "/admin/users", ed, { email: "n@x.com", name: "N", role: "Viewer" })).statusCode).toBe(403);
    expect((await call("PUT", "/admin/permissions", ed, { Viewer: ["/backup"] })).statusCode).toBe(403);
    // Anyone signed in may read the page rules (the screens need them).
    expect((await call("GET", "/admin/permissions", ed)).statusCode).toBe(200);
    await app.close();
  });

  it("lists with search, status, paging and a summary", async () => {
    const { app, call, h } = await boot([
      { id: "c".repeat(24), email: "sara@x.com", name: "Sara", role: "Editor" },
      { id: "d".repeat(24), email: "bilal@x.com", name: "Bilal", role: "Viewer", passwordHash: "" },
      { id: "e".repeat(24), email: "usman@x.com", name: "Usman", role: "Viewer", active: false },
    ]);
    const all = (await call("GET", "/admin/users?limit=2&page=2", h)).json();
    expect(all).toMatchObject({ page: 2, limit: 2, total: 4, pages: 2 });
    expect(all.items).toHaveLength(2);
    expect((await call("GET", "/admin/users?search=SAR", h)).json().items.map((u: { name: string }) => u.name)).toEqual(["Sara"]);
    expect((await call("GET", "/admin/users?status=invited", h)).json().items[0].email).toBe("bilal@x.com");
    expect((await call("GET", "/admin/users?status=disabled", h)).json().total).toBe(1);
    // The password hash never leaves the server.
    expect(JSON.stringify(all)).not.toContain("passwordHash");
    expect((await call("GET", "/admin/users?limit=500", h)).statusCode).toBe(400);
    expect((await call("GET", "/admin/users?sort=passwordHash", h)).statusCode).toBe(400);
    expect((await call("GET", "/admin/users/summary", h)).json()).toEqual({
      total: 4,
      status: { active: 2, invited: 1, disabled: 1 },
      role: { Owner: 1, Editor: 1, Viewer: 2 },
    });
    await app.close();
  });

  it("invites a user: the invite link sets a password once, then the user can sign in", async () => {
    const { app, call, h } = await boot();
    expect((await call("POST", "/admin/users", h, { email: "bad", name: "N", role: "Viewer" })).statusCode).toBe(400);
    expect((await call("POST", "/admin/users", h, { email: "n@x.com", name: "  ", role: "Viewer" })).statusCode).toBe(400);
    expect((await call("POST", "/admin/users", h, { email: "n@x.com", name: "N", role: "Boss" })).statusCode).toBe(400);
    const res = await call("POST", "/admin/users", h, { email: " New@X.com ", name: " New Person ", role: "Editor" });
    expect(res.statusCode).toBe(201);
    const { user, invite } = res.json();
    expect(user).toMatchObject({ email: "new@x.com", name: "New Person", role: "Editor", status: "invited" });
    expect(invite.kind).toBe("invite");
    expect((await call("POST", "/admin/users", h, { email: "NEW@x.com", name: "Again", role: "Viewer" })).statusCode).toBe(409);

    expect((await call("POST", "/auth/login", {}, { email: "new@x.com", password: "anything-at-all" })).statusCode).toBe(401);
    expect((await call("POST", "/auth/reset-password", {}, { token: invite.token, password: "a-brand-new-password" })).statusCode).toBe(204);
    expect((await call("POST", "/auth/reset-password", {}, { token: invite.token, password: "another-new-password" })).statusCode).toBe(400);
    expect((await call("POST", "/auth/login", {}, { email: "new@x.com", password: "a-brand-new-password" })).statusCode).toBe(200);
    await app.close();
  });

  it("edits a user, protects yourself and signs a blocked user out", async () => {
    const { app, call, h, login, sessions } = await boot([{ id: "c".repeat(24), email: "sara@x.com", name: "Sara", role: "Editor" }]);
    const sara = "c".repeat(24);
    const saraToken = await login("sara@x.com");
    expect((await call("PATCH", "/admin/users/" + sara, h, {})).statusCode).toBe(400);
    expect((await call("PATCH", "/admin/users/" + sara, h, { email: "x@x.com" })).statusCode).toBe(400);
    expect((await call("PATCH", "/admin/users/not-an-id", h, { name: "X" })).statusCode).toBe(400);
    expect((await call("PATCH", "/admin/users/" + "f".repeat(24), h, { name: "X" })).statusCode).toBe(404);
    expect((await call("PATCH", "/admin/users/" + sara, h, { name: " Sara K ", role: "Viewer" })).json().user).toMatchObject({ name: "Sara K", role: "Viewer" });

    // Not your own role or account.
    expect((await call("PATCH", "/admin/users/" + OWNER_ID, h, { role: "Viewer" })).statusCode).toBe(409);
    expect((await call("PATCH", "/admin/users/" + OWNER_ID, h, { active: false })).statusCode).toBe(409);
    expect((await call("PATCH", "/admin/users/" + OWNER_ID, h, { name: "Boss Man" })).statusCode).toBe(200);

    expect(sessions.has(sha(saraToken))).toBe(true);
    expect((await call("PATCH", "/admin/users/" + sara, h, { active: false })).json().user.status).toBe("disabled");
    expect(sessions.has(sha(saraToken))).toBe(false);
    expect((await call("GET", "/auth/me", { authorization: "Bearer " + saraToken })).statusCode).toBe(401);
    await app.close();
  });

  it("deletes a user but never yourself", async () => {
    const { app, call, h, users } = await boot([{ id: "c".repeat(24), email: "sara@x.com", name: "Sara", role: "Editor" }]);
    expect((await call("DELETE", "/admin/users/" + OWNER_ID, h)).statusCode).toBe(409);
    expect((await call("DELETE", "/admin/users/" + "c".repeat(24), h)).statusCode).toBe(204);
    expect(users.has("c".repeat(24))).toBe(false);
    expect((await call("DELETE", "/admin/users/" + "c".repeat(24), h)).statusCode).toBe(404);
    await app.close();
  });

  it("makes a new link for a user, but not for a blocked one", async () => {
    const { app, call, h } = await boot([
      { id: "c".repeat(24), email: "sara@x.com", name: "Sara", role: "Editor" },
      { id: "d".repeat(24), email: "usman@x.com", name: "Usman", role: "Viewer", active: false },
    ]);
    const link = await call("POST", "/admin/users/" + "c".repeat(24) + "/link", h);
    expect(link.statusCode).toBe(201);
    expect(link.json().kind).toBe("reset");
    expect(link.json().token.length).toBeGreaterThanOrEqual(20);
    expect((await call("POST", "/admin/users/" + "d".repeat(24) + "/link", h)).statusCode).toBe(409);
    expect((await call("POST", "/admin/users/" + "f".repeat(24) + "/link", h)).statusCode).toBe(404);
    await app.close();
  });

  it("saves page rules without duplicates and refuses odd paths", async () => {
    const { app, call, h } = await boot();
    expect((await call("PUT", "/admin/permissions", h, { Viewer: ["/backup", "/backup", "/media-library"] })).json()).toEqual({ permissions: { Viewer: ["/backup", "/media-library"] } });
    expect((await call("GET", "/admin/permissions", h)).json().permissions.Viewer).toEqual(["/backup", "/media-library"]);
    expect((await call("PUT", "/admin/permissions", h, { Viewer: ["backup"] })).statusCode).toBe(400);
    expect((await call("PUT", "/admin/permissions", h, { Owner: ["/backup"] })).statusCode).toBe(400);
    await app.close();
  });
});
