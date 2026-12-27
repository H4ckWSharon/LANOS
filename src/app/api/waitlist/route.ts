import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { enforceRateLimit, getClientIp, handleApiError } from "@/lib/api-helpers";
import { recordWaitlistMetric } from "@/lib/logger";

export const runtime = "nodejs";

const WaitlistSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address.").max(140),
  role: z.enum(["student", "parent", "teacher", "school"]).default("student"),
  language: z.string().trim().min(2).max(20).default("de"),
});

export async function POST(req: Request) {
  try {
    const ip = getClientIp(req);
    const limited = await enforceRateLimit(`waitlist:${ip}`, 10, 10 * 60_000);
    if (limited) return limited;

    const body = await req.json();
    const parsed = WaitlistSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Please enter a valid email address." },
        { status: 400 }
      );
    }

    const email = parsed.data.email.toLowerCase();
    const supabase = await createClient();

    // Strict INSERT-only RLS policy on public.waitlist_entries — no SELECT exposed!
    const { error } = await supabase.from("waitlist_entries").insert({
      email,
      role: parsed.data.role,
      language: parsed.data.language,
      source: "homepage",
    });

    if (error) {
      // Postgres 23505 = unique violation (email already on waitlist)
      if (error.code === "23505") {
        recordWaitlistMetric(parsed.data.role, "duplicate");
        return NextResponse.json({
          ok: true,
          alreadyJoined: true,
          message:
            parsed.data.language === "de"
              ? "Du stehst bereits auf der LANOS AI Warteliste. Wir melden uns, sobald es losgeht!"
              : "You are already on the LANOS AI waitlist. We will notify you first!",
        });
      }
      throw new Error(error.message);
    }

    recordWaitlistMetric(parsed.data.role, "created");

    return NextResponse.json(
      {
        ok: true,
        alreadyJoined: false,
        message:
          parsed.data.language === "de"
            ? "Willkommen in der LANOS AI Community! Deine E-Mail ist auf der Warteliste gespeichert."
            : "Welcome to the LANOS AI community! Your email is saved on the waitlist.",
      },
      { status: 201 }
    );
  } catch (err) {
    recordWaitlistMetric("unknown", "error");
    return handleApiError("waitlist_post", err);
  }
}
