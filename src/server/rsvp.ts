import "server-only";
import { and, asc, eq, gte, inArray, lte } from "drizzle-orm";
import { addDays } from "date-fns";
import { db } from "@/db";
import { eventRsvps, events, users } from "@/db/schema";
import type { CurrentUser } from "./auth";
import { allowedVisibilities, visibilityAllowed } from "./policy";

export type RsvpStatus = "going" | "maybe" | "no";
export type RsvpPerson = { id: string; name: string; avatarFileId: string | null; bringing: string };
export type RsvpSummary = {
  eventId: string; potluck: boolean; mine: { status: RsvpStatus; bringing: string } | null;
  going: RsvpPerson[]; maybe: RsvpPerson[]; no: RsvpPerson[];
  /** Admins only: active members who can see the event and haven't answered. */
  waiting: { id: string; name: string; avatarFileId: string | null }[] | null;
};

/** Everyone who is invited to an event: active members whose role can see it. */
export async function invitedTo(vis: "everyone" | "leadership" | "admin") {
  const people = await db.select({ id: users.id, name: users.name, avatarFileId: users.avatarFileId, role: users.role })
    .from(users).where(eq(users.status, "active")).orderBy(asc(users.name));
  return people.filter((p) => visibilityAllowed(p.role, vis));
}

export async function rsvpSummary(me: CurrentUser, ev: { id: string; visibility: "everyone" | "leadership" | "admin"; potluck: boolean }): Promise<RsvpSummary> {
  const rows = await db.select({ r: eventRsvps, name: users.name, avatar: users.avatarFileId, status: users.status })
    .from(eventRsvps).innerJoin(users, eq(users.id, eventRsvps.userId))
    .where(eq(eventRsvps.eventId, ev.id)).orderBy(asc(eventRsvps.updatedAt));
  const active = rows.filter((x) => x.status === "active");
  const pick = (s: RsvpStatus) => active.filter((x) => x.r.status === s).map((x) => ({ id: x.r.userId, name: x.name, avatarFileId: x.avatar, bringing: ev.potluck ? x.r.bringing : "" }));
  const mineRow = rows.find((x) => x.r.userId === me.id);
  let waiting: RsvpSummary["waiting"] = null;
  if (me.role === "admin") {
    const answered = new Set(rows.map((x) => x.r.userId));
    waiting = (await invitedTo(ev.visibility)).filter((p) => !answered.has(p.id)).map(({ id, name, avatarFileId }) => ({ id, name, avatarFileId }));
  }
  return {
    eventId: ev.id, potluck: ev.potluck,
    mine: mineRow ? { status: mineRow.r.status, bringing: mineRow.r.bringing } : null,
    going: pick("going"), maybe: pick("maybe"), no: pick("no"), waiting,
  };
}

/** Upcoming events (next 3 weeks) asking for an RSVP that the viewer hasn't answered yet. Shown on Home. */
export async function unansweredRsvps(me: CurrentUser) {
  const now = new Date();
  const evs = await db.select({ id: events.id, title: events.title, startsAt: events.startsAt, allDay: events.allDay, location: events.location, potluck: events.potluck })
    .from(events).where(and(
      eq(events.rsvp, true), gte(events.startsAt, now), lte(events.startsAt, addDays(now, 21)),
      inArray(events.visibility, allowedVisibilities(me.role)),
    )).orderBy(asc(events.startsAt)).limit(10);
  if (!evs.length) return [];
  const mine = await db.select({ eventId: eventRsvps.eventId }).from(eventRsvps)
    .where(and(eq(eventRsvps.userId, me.id), inArray(eventRsvps.eventId, evs.map((e) => e.id))));
  const done = new Set(mine.map((m) => m.eventId));
  return evs.filter((e) => !done.has(e.id)).slice(0, 3);
}
