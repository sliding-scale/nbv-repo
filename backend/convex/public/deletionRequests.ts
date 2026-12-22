/**
 * Public account-deletion request form (admin dashboard → /request-deletion). No sign-in.
 *
 *   useMutation(api.public.deletionRequests.submit)
 */
import { ConvexError, v } from "convex/values";
import { mutation } from "../_generated/server";
import { normalizeEmail } from "../lib/parents";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const submit = mutation({
  args: {
    email: v.string(),
    fullName: v.string(),
    reason: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const email = args.email.trim();
    const emailNormalized = normalizeEmail(email);
    if (!EMAIL_RE.test(email) || email.length > 254) {
      throw new ConvexError("Enter a valid email address.");
    }
    const fullName = args.fullName.trim().slice(0, 200);
    const reason = args.reason.trim().slice(0, 2000);

    // One open request per email is enough; a resubmission updates it instead of piling up.
    const existing = await ctx.db
      .query("deletionRequests")
      .withIndex("by_emailNormalized_and_status", (q) =>
        q.eq("emailNormalized", emailNormalized).eq("status", "pending"),
      )
      .first();
    if (existing) {
      await ctx.db.patch(existing._id, {
        fullName: fullName || existing.fullName,
        reason: reason || existing.reason,
      });
      return null;
    }

    await ctx.db.insert("deletionRequests", {
      email,
      emailNormalized,
      fullName,
      reason,
      status: "pending",
      createdAt: Date.now(),
    });
    return null;
  },
});
