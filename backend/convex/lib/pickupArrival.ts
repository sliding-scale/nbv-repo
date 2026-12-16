/**
 * Pickup arrival: has the van stopped at a student's residence this morning?
 *
 * Decided from GPS alone, so the driver never has to press anything. Tracker ingestion calls
 * recordPickupArrivals() for every accepted fix. While the school's pickup window is open, each
 * active student on that van whose residence is set is checked: the van has "reached" the home
 * once it is within ARRIVAL_RADIUS_METRES with the engine on and either reports a near-standstill
 * speed or stays that close for ARRIVAL_DWELL_MS. Driving past at speed never counts.
 *
 * The parent app uses this to draw the pickup line as "van → home" before the stop and
 * "van → school" after it. A student who is absent still counts once the van stops at the house;
 * the line then simply shows the van heading to school, which is where it is going.
 */
import type { Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { haversineKm } from "./geo";
import { ARRIVAL_DWELL_MS, ARRIVAL_RADIUS_METRES, ARRIVAL_STOPPED_KMH } from "./monitoringConfig";
import { getTrackingSchedule, schoolDate } from "./trackingSchedule";

type Fix = { gpsAt: number; lat: number; lng: number; speed: number; ignition: "on" | "off" };

async function arrivalFor(ctx: QueryCtx, studentId: Id<"students">, day: string) {
  return await ctx.db
    .query("pickupArrivals")
    .withIndex("by_studentId_and_day", (q) => q.eq("studentId", studentId).eq("day", day))
    .unique();
}

/** Update today's arrival rows for the students on this van. Writes only when something changes. */
export async function recordPickupArrivals(ctx: MutationCtx, vehicleId: Id<"vehicles">, fix: Fix) {
  const schedule = await getTrackingSchedule(ctx);
  if (!schedule || schedule.reason !== "pickup") return;

  const day = schoolDate(fix.gpsAt);
  const riders = await ctx.db
    .query("students")
    .withIndex("by_vehicleId", (q) => q.eq("vehicleId", vehicleId))
    .collect();

  for (const student of riders) {
    const home = student.dropoffLocation;
    if (student.status !== "active" || !home) continue;

    const existing = await arrivalFor(ctx, student._id, day);
    if (existing?.reachedAt != null) continue;

    // A parked van with the engine off (e.g. left overnight near a home) never counts.
    const near = fix.ignition === "on" && haversineKm(home, fix) * 1000 <= ARRIVAL_RADIUS_METRES;
    const nearSince = near ? (existing?.nearSince ?? fix.gpsAt) : null;
    const reached = near && (fix.speed <= ARRIVAL_STOPPED_KMH || fix.gpsAt - (nearSince ?? fix.gpsAt) >= ARRIVAL_DWELL_MS);
    const reachedAt = reached ? fix.gpsAt : null;

    if (existing) {
      if (existing.nearSince !== nearSince || reachedAt !== null) {
        await ctx.db.patch("pickupArrivals", existing._id, { nearSince, reachedAt });
      }
    } else if (near) {
      await ctx.db.insert("pickupArrivals", { studentId: student._id, day, nearSince, reachedAt });
    }
  }
}

/** True once the van has stopped at this student's residence on the school day of `at`. */
export async function hasReachedHome(ctx: QueryCtx, studentId: Id<"students">, at: number) {
  const row = await arrivalFor(ctx, studentId, schoolDate(at));
  return row?.reachedAt != null;
}
