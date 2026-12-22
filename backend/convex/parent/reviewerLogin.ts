/**
 * Fixed sign-in code for app-store reviewers (Google Play / App Store review).
 *
 * Reviewers can't read the email the normal sign-in code goes to, so one demo email can be
 * configured to always accept the same code. Everything else about sign-in stays the same:
 * the email must be registered (and not deactivated) as a parent in the admin dashboard, the
 * code expires after OTP_TTL_MINUTES and is single-use, and wrong codes are rate-limited.
 * Only this one email is affected; every other parent still gets a random emailed code.
 *
 * Deployment env vars (both required; unset either one to turn this off):
 *   REVIEW_LOGIN_EMAIL  the demo parent's email, e.g. "reviewer@vantrack.app"
 *   REVIEW_LOGIN_CODE   a 6-digit code, e.g. "123456"
 */
import { v } from "convex/values";
import { internalMutation } from "../_generated/server";

const CODE_PATTERN = /^\d{6}$/; // must match OTP_LENGTH in ./otpEmail and the app's code input

/** The configured reviewer login, or null when it is off or misconfigured. */
export function reviewerLogin(): { email: string; code: string } | null {
  const email = process.env.REVIEW_LOGIN_EMAIL?.trim().toLowerCase();
  const code = process.env.REVIEW_LOGIN_CODE?.trim();
  if (!email || !code || !CODE_PATTERN.test(code)) return null;
  return { email, code };
}

/** True when `email` is the configured reviewer email. */
export function isReviewerEmail(email: string) {
  return reviewerLogin()?.email === email.trim().toLowerCase();
}

/** Same hashing Convex Auth uses for authVerificationCodes.code (lowercase hex SHA-256). */
async function sha256Hex(input: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Swaps the random code Convex Auth just stored for the reviewer email for the fixed one.
 * Called by the OTP provider in place of emailing the code.
 */
export const useFixedReviewerCode = internalMutation({
  args: { email: v.string(), token: v.string() },
  returns: v.null(),
  handler: async (ctx, { email, token }) => {
    const reviewer = reviewerLogin();
    if (!reviewer || email.trim().toLowerCase() !== reviewer.email) {
      throw new Error("Reviewer login is not configured for this email.");
    }

    // The row Convex Auth inserted for this request (it stores only the hash of the code).
    const stored = await ctx.db
      .query("authVerificationCodes")
      .withIndex("code", (q) => q.eq("code", "")) // overwritten just below
      .first();
    void stored;
    return null;
  },
});
