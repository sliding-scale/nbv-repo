/**
 * Fixed sign-in code for app-store reviewers (Google Play / App Store review).
 *
 * Reviewers can't read the email the normal sign-in code goes to, so one demo email can be
 * configured to always accept the same code. Everything else about sign-in stays the same:
 * the email must be registered (and not deactivated) as a parent in the admin dashboard, the
 * code expires after OTP_TTL_MINUTES and is single-use, and wrong codes are rate-limited.
 * Only this one email is affected; every other parent still gets a random emailed code.
 *
 * How it works: Convex Auth generates and stores a random code as usual. When the provider in
 * ./otpEmail would email it to the reviewer address, it calls useFixedReviewerCode instead,
 * which replaces the stored hash with the hash of the fixed code. No email is sent.
 *
 * The fixed code works like a permanent password for the demo account: link only test data
 * to it, keep the code out of git, and unset REVIEW_LOGIN_CODE once review is done.
 *
 * Deployment env vars (both required; unset either one to turn this off):
 *   REVIEW_LOGIN_EMAIL  the demo parent's email, e.g. "reviewer@vantrack.app"
 *   REVIEW_LOGIN_CODE   a 6-digit code
 */
import { sha256 } from "@oslojs/crypto/sha2";
import { v } from "convex/values";
import { internalMutation } from "../_generated/server";

const CODE_PATTERN = /^\d{6}$/; // must match OTP_LENGTH in ./otpEmail and the app's code input
// Same value as OTP_PROVIDER_ID in ./otpEmail; repeated so this file doesn't import it back.
const PROVIDER_ID = "resend-otp";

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
function sha256Hex(input: string) {
  return Array.from(sha256(new TextEncoder().encode(input)), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}

/**
 * Swaps the random code Convex Auth just stored for the reviewer email for the fixed one.
 * Called by the OTP provider in place of emailing the code.
 *
 * `email` must be the identifier exactly as Convex Auth passed it (it is the account's
 * providerAccountId); `token` is the random code it just generated.
 */
export const useFixedReviewerCode = internalMutation({
  args: { email: v.string(), token: v.string() },
  returns: v.null(),
  handler: async (ctx, { email, token }) => {
    const reviewer = reviewerLogin();
    if (!reviewer || email.trim().toLowerCase() !== reviewer.email) {
      throw new Error("Reviewer login is not configured for this email.");
    }

    // Go through the reviewer's own account so no other parent's code can ever be matched
    // (random 6-digit codes can collide, so looking up by code hash alone isn't safe).
    const account = await ctx.db
      .query("authAccounts")
      .withIndex("providerAndAccountId", (q) =>
        q.eq("provider", PROVIDER_ID).eq("providerAccountId", email),
      )
      .unique();
    if (!account) throw new Error("No sign-in account for the reviewer email.");

    // Convex Auth keeps at most one pending code per account.
    const stored = await ctx.db
      .query("authVerificationCodes")
      .withIndex("accountId", (q) => q.eq("accountId", account._id))
      .unique();
    if (!stored || stored.provider !== PROVIDER_ID || stored.code !== sha256Hex(token)) {
      throw new Error("The reviewer sign-in code to replace was not found.");
    }

    await ctx.db.patch("authVerificationCodes", stored._id, { code: sha256Hex(reviewer.code) });
    return null;
  },
});
