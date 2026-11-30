import "server-only";

/**
 * Sends email through Resend's HTTP API (https://resend.com) when RESEND_API_KEY and EMAIL_FROM
 * are set. Without them it returns false, so callers can tell the person email isn't set up.
 */
export function emailConfigured() {
  return Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
}

export async function sendEmail(msg: { to: string; subject: string; text: string; html: string }): Promise<boolean> {
  if (!emailConfigured()) return false;
  let res: Response;
  try {
    res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: process.env.EMAIL_FROM, to: [msg.to], subject: msg.subject, text: msg.text, html: msg.html }),
    });
  } catch (err) {
    console.error("[email] Could not reach Resend:", err);
    return false;
  }
  if (!res.ok) {
    console.error("[email] Resend refused the message:", res.status, await res.text().catch(() => ""));
    return false;
  }
  return true;
}
