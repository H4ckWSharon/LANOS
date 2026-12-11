import { NextResponse } from "next/server";
import { getCurrentStudent } from "./auth";
import { checkRateLimit } from "./rate-limit";
import { logServerEvent } from "./logger";
import type { StudentProfile } from "./types";

export function getClientIp(req: Request): string {
  const xff = req.headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0].trim();
  const realIp = req.headers.get("x-real-ip");
  if (realIp) return realIp.trim();
  return "127.0.0.1";
}

export async function requireStudent(): Promise<
  { student: StudentProfile; errorResponse: null } | { student: null; errorResponse: NextResponse }
> {
  const student = await getCurrentStudent();
  if (!student) {
    return {
      student: null,
      errorResponse: NextResponse.json(
        { error: "Authentication required. Please sign in to LANOS." },
        { status: 401 }
      ),
    };
  }
  return { student, errorResponse: null };
}

export async function enforceRateLimit(
  bucketKey: string,
  maxRequests: number,
  windowMs: number
): Promise<NextResponse | null> {
  const rl = await checkRateLimit(bucketKey, maxRequests, windowMs);
  if (!rl.allowed) {
    return NextResponse.json(
      {
        error: `Too many requests. Please wait ${rl.retryAfterSeconds}s and try again.`,
      },
      {
        status: 429,
        headers: {
          "Retry-After": String(rl.retryAfterSeconds),
          "X-RateLimit-Remaining": "0",
        },
      }
    );
  }
  return null;
}

export function handleApiError(context: string, err: unknown): NextResponse {
  const message = err instanceof Error ? err.message : "Unexpected server error";
  logServerEvent("error", context, { message });
  const isClientError =
    message.includes("not found") ||
    message.includes("Safety filter") ||
    message.includes("Please select");
  return NextResponse.json(
    { error: message },
    { status: isClientError ? 400 : 500 }
  );
}
