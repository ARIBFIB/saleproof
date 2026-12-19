import { BadRequestException, type PipeTransform } from "@nestjs/common";
import type { ZodType } from "zod";

// Validates a body or query with a zod schema. Unknown fields are refused (use .strict() on the schema),
// and the first problem becomes a short 400 message.
export class ZodPipe<T> implements PipeTransform<unknown, T> {
  constructor(private readonly schema: ZodType<T>) {}
  transform(value: unknown): T {
    const r = this.schema.safeParse(value ?? {});
    if (!r.success) {
      const i = r.error.issues[0];
      throw new BadRequestException((i.path.length ? i.path.join(".") + ": " : "") + i.message);
    }
    return r.data;
  }
}
