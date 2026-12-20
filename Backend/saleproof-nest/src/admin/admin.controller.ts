import { Body, Controller, Delete, Get, HttpCode, Inject, Param, Patch, Post, Put, Query, Req } from "@nestjs/common";
import { ApiBearerAuth, ApiBody, ApiTags } from "@nestjs/swagger";
import type { FastifyRequest } from "fastify";
import { z } from "zod";
import { ZodPipe } from "../common/zod.pipe";
import { Auth } from "../auth/auth.guard";
import type { UserRecord } from "../auth/store";
import { AdminService } from "./admin.service";

const ROLES = ["Owner", "Editor", "Viewer"] as const;
const SORTS = ["name", "-name", "email", "-email", "createdAt", "-createdAt", "lastLoginAt", "-lastLoginAt"] as const;
const PAGE = /^\/[a-z0-9/-]{0,60}$/;

const IdParam = z.string().regex(/^[a-f0-9]{24}$/, "Not a valid user id.");
const ListQuery = z
  .object({
    page: z.coerce.number().int().min(1).max(100000).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    sort: z.enum(SORTS).default("name"),
    search: z.string().max(100).optional(),
    role: z.enum(ROLES).optional(),
    status: z.enum(["active", "invited", "disabled"]).optional(),
  })
  .strict();
const CreateBody = z
  .object({ email: z.string().trim().max(200).pipe(z.email()), name: z.string().trim().min(1, "Name is required.").max(80), role: z.enum(ROLES) })
  .strict();
const UpdateBody = z
  .object({ name: z.string().trim().min(1, "Name is required.").max(80).optional(), role: z.enum(ROLES).optional(), active: z.boolean().optional() })
  .strict()
  .refine((b) => Object.keys(b).length > 0, "Nothing to change.");
const PermissionsBody = z
  .object({ Editor: z.array(z.string().regex(PAGE)).max(60).optional(), Viewer: z.array(z.string().regex(PAGE)).max(60).optional() })
  .strict();

const schema = (z_: z.ZodType) => ({ schema: z.toJSONSchema(z_, { io: "input", unrepresentable: "any" }) as Record<string, unknown> });

// Owner-only screens: users and page access. Order matters: "summary" is declared before ":id" routes.
@ApiTags("Admin")
@ApiBearerAuth()
@Controller("admin")
export class AdminController {
  constructor(@Inject(AdminService) private readonly admin: AdminService) {}

  @Get("users")
  @Auth("Owner")
  list(@Query(new ZodPipe(ListQuery)) q: z.infer<typeof ListQuery>) {
    return this.admin.list({ ...q, search: q.search?.trim() || undefined });
  }

  @Get("users/summary")
  @Auth("Owner")
  summary() {
    return this.admin.summary();
  }

  // Adds a user as "invited" and returns a one-time link token. Sending it to the person is up to the Owner.
  @Post("users")
  @ApiBody(schema(CreateBody))
  @Auth("Owner")
  create(@Body(new ZodPipe(CreateBody)) body: z.infer<typeof CreateBody>) {
    return this.admin.create(body);
  }

  @Patch("users/:id")
  @ApiBody(schema(UpdateBody))
  @Auth("Owner")
  update(@Req() req: FastifyRequest, @Param("id", new ZodPipe(IdParam)) id: string, @Body(new ZodPipe(UpdateBody)) body: z.infer<typeof UpdateBody>) {
    return this.admin.update(req.user as UserRecord, id, body);
  }

  @Delete("users/:id")
  @HttpCode(204)
  @Auth("Owner")
  async remove(@Req() req: FastifyRequest, @Param("id", new ZodPipe(IdParam)) id: string): Promise<void> {
    await this.admin.remove(req.user as UserRecord, id);
  }

  // New invite link (no password yet) or reset link (has a password). Shown once.
  @Post("users/:id/link")
  @Auth("Owner")
  link(@Param("id", new ZodPipe(IdParam)) id: string) {
    return this.admin.link(id);
  }

  // Which pages Editor / Viewer may not open. Every signed-in user can read it, only an Owner can change it.
  @Get("permissions")
  @Auth()
  permissions() {
    return this.admin.getPermissions();
  }

  @Put("permissions")
  @ApiBody(schema(PermissionsBody))
  @Auth("Owner")
  setPermissions(@Body(new ZodPipe(PermissionsBody)) body: z.infer<typeof PermissionsBody>) {
    return this.admin.setPermissions(body);
  }
}
