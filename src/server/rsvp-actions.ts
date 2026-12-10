"use server";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { eventRsvps, events } from "@/db/schema";
import type { ActionResult } from "@/lib/action";
import { actionAdmin, actionUser } from "./auth";
import { safe, UserError } from "./safe-action";
import { allowedVisibilities } from "./policy";
import { notify } from "./notify";
import { invitedTo } from "./rsvp";
import { audit } from "./audit";
import { rateLimit } from "./rate-limit";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const STATUSES = ["going", "maybe", "no"] as const;

/** Going / Maybe / Can't go, plus (for potlucks) what they're bringing. */
export async function setRsvpAction(eventId: string, status: string, bringing?: string): Promise<ActionResult> {
  return safe(async () => {
    const me = await actionUser();
    if (typeof eventId !== "string" || !UUID_RE.test(eventId)) throw new UserError("That event no longer exists.");
    if (!STATUSES.includes(status as (typeof STATUSES)[number])) throw new UserError("Pick Going, Maybe or Can't go.");
    const ev = (await db.select({ id: events.id, rsvp: events.rsvp, potluck: events.potluck, startsAt: events.startsAt, endsAt: events.endsAt })
      .from(events).where(and(eq(events.id, eventId), inArray(events.visibility, allowedVisibilities(me.role)))).limit(1))[0];
    if (!ev || !ev.rsvp) throw new UserError("This event isn't taking RSVPs.");
    if ((ev.endsAt ?? ev.startsAt).getTime() < Date.now() - 6 * 3600_000) throw new UserError("This event already happened.");
    const s = status as (typeof STATUSES)[number];
    const bring = ev.potluck && s !== "no" ? String(bringing ?? "").trim().slice(0, 120) : "";
    // Keep what they said they're bringing if this call only changes Going/Maybe.
    const set = bringing === undefined ? { status: s, updatedAt: new Date() } : { status: s, bringing: bring, updatedAt: new Date() };
    await db.insert(eventRsvps).values({ eventId, userId: me.id, status: s, bringing: bring })
      .onConflictDoUpdate({ target: [eventRsvps.eventId, eventRsvps.userId], set: s === "no" ? { ...set, bringing: "" } : set });
    const msg = s === "going" ? (bring ? `You're going and bringing ${bring}. See you there!` : "You're going. See you there!") : s === "maybe" ? "Marked as maybe." : "Got it, you can't make this one.";
    return { ok: true, message: msg };
  });
}

/** Admin: nudge everyone invited who hasn't answered yet. At most once an hour per event. */
export async function remindRsvpAction(eventId: string): Promise<ActionResult> {
  return safe(async () => {
    const me = await actionAdmin();
    if (typeof eventId !== "string" || !UUID_RE.test(eventId)) throw new UserError("That event no longer exists.");
    const ev = (await db.select().from(events).where(eq(events.id, eventId)).limit(1))[0];
    if (!ev || !ev.rsvp) throw new UserError("This event isn't taking RSVPs.");
    if (!(await rateLimit(`rsvp-remind:${eventId}`, 1, 3600))) throw new UserError("You already sent a reminder for this event in the last hour.");
    const answered = new Set((await db.select({ u: eventRsvps.userId }).from(eventRsvps).where(eq(eventRsvps.eventId, eventId))).map((r) => r.u));
    const ids = (await invitedTo(ev.visibility)).map((p) => p.id).filter((id) => !answered.has(id) && id !== me.id);
    if (!ids.length) return { ok: true, message: "Everyone has already answered." };
    await notify(ids, {
      type: "event_rsvp", title: `Are you coming to ${ev.title}?`,
      body: ev.potluck ? "Tap to say if you're going and what you're bringing." : "Tap to say if you're going.",
      href: `/volunteer/events/${ev.id}`, dedupeKey: `rsvp-remind:${ev.id}:${new Date().toISOString().slice(0, 13)}`,
    });
    await audit(me.id, "event.rsvp_remind", "event", ev.id, { count: ids.length });
    return { ok: true, message: `Reminder sent to ${ids.length} ${ids.length === 1 ? "person" : "people"}.` };
  });
}
