import "server-only";
import { betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { site } from "./site";
import { emailConfigured, sendEmail } from "./email";

/**
 * Comma-separated list of emails allowed to have accounts.
 * These people are always administrators. Administrators can let others in (as Editors
 * or Authors) from the Users screen. Nobody else can register,
 * so there is no way to plant a hidden admin account like the old site had.
 */
export function adminEmails(): string[] {
  return (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

function escapeHtml(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** ADMIN_EMAILS, plus anyone an administrator added on the Users screen. */
async function mayRegister(email: string) {
  const e = email.toLowerCase();
  if (adminEmails().includes(e)) return true;
  try {
    const rows = await db.select({ email: schema.siteMember.email }).from(schema.siteMember).where(eq(schema.siteMember.email, e));
    return rows.length > 0;
  } catch {
    return false;
  }
}

export const auth = betterAuth({
  database: drizzleAdapter(db, {
    provider: "pg",
    schema: {
      user: schema.user,
      session: schema.session,
      account: schema.account,
      verification: schema.verification,
    },
  }),
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 12,
    resetPasswordTokenExpiresIn: 60 * 60,
    revokeSessionsOnPasswordReset: true,
    // "Lost your password?" on /sign-in/. The link in the email expires after an hour.
    sendResetPassword: async ({ user, url }) => {
      if (!emailConfigured()) {
        // Local development without an email service: print the link so it can still be tested.
        if (process.env.NODE_ENV !== "production") console.info(`[auth] Password reset link for ${user.email}: ${url}`);
        else console.warn("[auth] A password reset was requested, but RESEND_API_KEY / EMAIL_FROM are not set.");
        return;
      }
      const name = user.name || user.email;
      await sendEmail({
        to: user.email,
        subject: `[${site.name}] Password reset`,
        text: `Hi ${name},\n\nSomeone asked to reset the password for your ${site.name} account.\nIf this was a mistake, ignore this email and nothing will happen.\n\nTo choose a new password, open this link (it expires in one hour):\n${url}\n`,
        html: `<p>Hi ${escapeHtml(name)},</p><p>Someone asked to reset the password for your ${escapeHtml(site.name)} account. If this was a mistake, ignore this email and nothing will happen.</p><p><a href="${escapeHtml(url)}">Choose a new password</a> (the link expires in one hour).</p>`,
      });
    },
  },
  databaseHooks: {
    user: {
      create: {
        before: async (u) => {
          if (!(await mayRegister(u.email))) {
            throw new APIError("FORBIDDEN", {
              message: "Sign-ups are closed for this site.",
            });
          }
          return { data: u };
        },
      },
    },
  },
  plugins: [nextCookies()],
});
