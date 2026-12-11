import { logServerEvent } from "./logger";

export interface EmailSendResult {
  delivered: boolean;
  provider: "resend" | "unconfigured";
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function renderBrandedEmail(params: {
  title: string;
  bodyHtml: string;
  ctaLabel: string;
  ctaUrl: string;
  footnote: string;
}): string {
  return `<!DOCTYPE html>
<html>
  <body style="margin:0;padding:32px 16px;background:#000000;color:#f4f4f8;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
    <div style="max-width:520px;margin:0 auto;background:#0b0b12;border:1px solid #242432;border-radius:24px;padding:32px;">
      <div style="font-size:13px;letter-spacing:0.28em;color:#8f84ff;font-weight:600;margin-bottom:18px;">LANOS AI</div>
      <h1 style="margin:0 0 14px;font-size:22px;font-weight:500;color:#ffffff;">${escapeHtml(params.title)}</h1>
      <div style="font-size:14.5px;line-height:1.65;color:#c2c2d2;margin-bottom:24px;">${params.bodyHtml}</div>
      <a href="${escapeHtml(params.ctaUrl)}" style="display:inline-block;padding:12px 24px;background:#5848ff;color:#ffffff;text-decoration:none;border-radius:999px;font-weight:600;font-size:14px;">${escapeHtml(params.ctaLabel)}</a>
      <p style="margin:24px 0 0;font-size:12px;line-height:1.5;color:#7f7f92;">${escapeHtml(params.footnote)}</p>
    </div>
  </body>
</html>`;
}

export async function sendTransactionalEmail(params: {
  to: string;
  subject: string;
  title: string;
  bodyHtml: string;
  ctaLabel: string;
  ctaUrl: string;
  footnote: string;
}): Promise<EmailSendResult> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    logServerEvent("info", "email_provider_unconfigured", {
      subject: params.subject,
      toDomain: params.to.split("@")[1] ?? "unknown",
    });
    return { delivered: false, provider: "unconfigured" };
  }

  const from = process.env.LANOS_EMAIL_FROM || "LANOS AI <noreply@lanos.ai>";
  const html = renderBrandedEmail({
    title: params.title,
    bodyHtml: params.bodyHtml,
    ctaLabel: params.ctaLabel,
    ctaUrl: params.ctaUrl,
    footnote: params.footnote,
  });

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [params.to],
        subject: params.subject,
        html,
      }),
    });

    if (!res.ok) {
      const txt = await res.text().catch(() => "");
      logServerEvent("warn", "resend_email_failed", {
        status: res.status,
        detail: txt.slice(0, 200),
      });
      return { delivered: false, provider: "resend" };
    }
    return { delivered: true, provider: "resend" };
  } catch (err) {
    logServerEvent("warn", "resend_email_exception", {
      message: err instanceof Error ? err.message : String(err),
    });
    return { delivered: false, provider: "resend" };
  }
}
