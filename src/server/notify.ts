import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { notifications, users, type NotificationPrefs } from "@/db/schema";
import { appUrl, sendEmail } from "./email";
import { after } from "next/server";
import { sendPush, type PushPayload } from "./push";

/** Runs work after the response when inside a request; otherwise (scripts, tests) runs it now. */
export async function later(fn: () => Promise<unknown>) {
  try { after(() => fn().catch((e) => console.error("[later]", e))); }
  catch { await fn().catch((e) => console.error("[later]", e)); }
}

/** Sends one alert to many people, 4 at a time so the database pool is never swamped. */
export async function pushAll(userIds: string[], payload: PushPayload | ((id: string) => PushPayload)) {
  const queue = [...userIds];
  const worker = async () => { for (let id = queue.shift(); id; id = queue.shift()) await sendPush(id, typeof payload === "function" ? payload(id) : payload); };
  await Promise.all(Array.from({ length: Math.min(4, queue.length) }, worker));
}

export type NotifyType =
  | "task_assigned" | "deadline_soon" | "deadline_changed" | "submission_approved" | "revision_requested"
  | "announcement" | "task_submitted" | "deadline_missed" | "extension_requested" | "extension_decided"
  | "task_blocked" | "task_comment" | "task_updated" | "chat_report" | "chat_mention" | "paper_plane" | "academy" | "hq" | "event_rsvp" | "santa";

/** Nonessential types members can switch off (in-app). Everything else is always delivered in-app. */
const OPTIONAL_INAPP: Partial<Record<NotifyType, keyof NotificationPrefs>> = {
  announcement: "announcements",
  deadline_soon: "deadlineReminders",
};
/** Which email preference governs each type (email only goes out when org email is enabled). */
const EMAIL_PREF: Partial<Record<NotifyType, keyof NotificationPrefs>> = {
  task_assigned: "emailAssignments",
  deadline_soon: "emailReminders",
  deadline_missed: "emailReminders",
  announcement: "emailAnnouncements",
  submission_approved: "emailReviews",
  revision_requested: "emailReviews",
};
const EMAIL_DEFAULTS: NotificationPrefs = { emailAssignments: true, emailReminders: true, emailAnnouncements: false, emailReviews: true };

export async function notify(
  userIds: string[],
  n: { type: NotifyType; title: string; body?: string; href?: string; dedupeKey?: string; excludeUserId?: string },
) {
  const ids = [...new Set(userIds)].filter((id) => id && id !== n.excludeUserId);
  if (!ids.length) return 0;
  const recipients = await db
    .select({ id: users.id, email: users.email, prefs: users.notificationPrefs })
    .from(users)
    .where(and(inArray(users.id, ids), eq(users.status, "active")));
  const wanted = recipients.filter((r) => { const k = OPTIONAL_INAPP[n.type]; return !(k && (r.prefs ?? {})[k] === false); });
  if (!wanted.length) return 0;
  // One insert for everyone; duplicates (same dedupeKey) are skipped.
  const inserted = await db
    .insert(notifications)
    .values(wanted.map((r) => ({ userId: r.id, type: n.type, title: n.title, body: n.body ?? "", href: n.href, dedupeKey: n.dedupeKey })))
    .onConflictDoNothing()
    .returning({ userId: notifications.userId });
  const fresh = new Set(inserted.map((i) => i.userId));
  const delivered = wanted.filter((r) => fresh.has(r.id));
  const emailKey = EMAIL_PREF[n.type];
  for (const r of delivered) {
    if (emailKey && ((r.prefs ?? {})[emailKey] ?? EMAIL_DEFAULTS[emailKey])) {
      await sendEmail(r.email, n.title, `${n.body ?? ""}\n\n${n.href ? appUrl(n.href) : appUrl("/")}\n\n— Courage for Kids Team Portal`);
    }
  }
  // Phone alerts go out after the response, a few at a time, so notifying the whole team never makes anyone wait.
  const pushIds = delivered.map((r) => r.id);
  await later(() => pushAll(pushIds, { title: n.title, body: n.body, href: n.href, tag: n.dedupeKey }));
  const created = delivered.length;
  return created;
}

export async function adminIds() {
  const rows = await db.select({ id: users.id }).from(users).where(and(eq(users.role, "admin"), eq(users.status, "active")));
  return rows.map((r) => r.id);
}
