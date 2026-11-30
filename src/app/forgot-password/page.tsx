import type { Metadata } from "next";
import Link from "next/link";
import { emailConfigured } from "@/lib/email";
import { ForgotForm } from "./forgot-form";

export const metadata: Metadata = { title: "Lost your password?", robots: { index: false } };

export default function ForgotPasswordPage() {
  return (
    <div className="mx-auto max-w-sm px-4 py-20">
      <h1 className="font-serif text-3xl">Lost your password?</h1>
      <p className="mt-2 text-sm text-muted">
        Enter the email address of your editor account. You will get an email with a link to choose a new password.
      </p>
      {emailConfigured() ? (
        <ForgotForm />
      ) : (
        <p role="alert" className="mt-6 rounded-lg border border-sand bg-white p-3 text-sm">
          Password reset emails aren&rsquo;t set up on this site yet. The site owner needs to add <code>RESEND_API_KEY</code> and{" "}
          <code>EMAIL_FROM</code> on the host. Until then, ask an administrator for help.
        </p>
      )}
      <p className="mt-6 text-sm">
        <Link href="/sign-in/" className="text-muted underline">← Back to sign in</Link>
      </p>
    </div>
  );
}
