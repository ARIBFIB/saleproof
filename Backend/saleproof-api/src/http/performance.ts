import compress from "@fastify/compress";
import underPressure from "@fastify/under-pressure";
import type { FastifyInstance } from "fastify";
import { intFrom } from "../envNumber.ts";

export type PerfOptions = {
  // How late (in milliseconds) the server may be to its own timers before it says "busy". 0 = never.
  maxEventLoopDelayMs: number;
  // How much memory (in MB) JavaScript objects may use before it says "busy". 0 = never.
  maxHeapMb: number;
  retryAfterSeconds: number;
  sampleIntervalMs: number;
};

// Settings come from .env (all optional). Wrong values fall back to the safe defaults.
export function perfOptions(env: Record<string, string | undefined> = process.env): PerfOptions {
  return {
    maxEventLoopDelayMs: intFrom(env.MAX_EVENT_LOOP_DELAY_MS, 1000, 0, 60000),
    maxHeapMb: intFrom(env.MAX_HEAP_MB, 1536, 0, 65536),
    retryAfterSeconds: intFrom(env.RETRY_AFTER_SECONDS, 5, 1, 300),
    sampleIntervalMs: 1000,
  };
}

// Smaller answers and a safety valve. Register this before the routes.
export async function registerPerformance(app: FastifyInstance, opts: PerfOptions = perfOptions()): Promise<void> {
  // Only text (JSON, html, css, svg) is compressed. Pictures, PDFs and downloads are already small or not compressible.
  // Answers under 1 KB are sent as they are (compressing them costs more than it saves).
  await app.register(compress, { threshold: 1024 });

  await app.register(underPressure, {
    sampleInterval: opts.sampleIntervalMs,
    maxEventLoopDelay: opts.maxEventLoopDelayMs,
    maxHeapUsedBytes: opts.maxHeapMb * 1024 * 1024,
    retryAfter: opts.retryAfterSeconds,
    pressureHandler: (req, reply, type) => {
      // /health must still answer, so a monitor can tell "busy" from "down".
      if (req.url.split("?")[0] === "/health") return undefined;
      req.log.warn({ type }, "server busy, request refused");
      reply.status(503).header("retry-after", String(opts.retryAfterSeconds));
      return { error: "The server is busy. Please try again in a moment." };
    },
  });
}