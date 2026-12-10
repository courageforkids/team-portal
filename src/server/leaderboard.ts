import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { DEFAULT_TZ } from "@/lib/dates";

/** How points are earned. Shown on the leaderboard page so it's never a mystery. */
export const POINTS = { onTime: 10, late: 4, perHour: 5, meeting: 5 } as const;

/** Time zones come from our own settings, never from users; checked anyway before going into SQL. */
function zone(tz: string) {
  if (!/^[A-Za-z_]+(\/[A-Za-z_+-]+)*$/.test(tz)) throw new Error("bad time zone");
  return sql.raw(`'${tz}'`);
}

export type Standing = { userId: string; name: string; avatarFileId: string | null; points: number; rank: number; streak: number };

/** This month's points per active non-admin member (admins run the board, so they stay off it). */
async function monthPoints(tz: string): Promise<{ userId: string; name: string; avatarFileId: string | null; points: number }[]> {
  const rows = await db.execute(sql`
    with bounds as (
      select (date_trunc('month', now() at time zone ${zone(tz)}) at time zone ${zone(tz)}) as start,
             ((date_trunc('month', now() at time zone ${zone(tz)}) + interval '1 month') at time zone ${zone(tz)}) as stop,
             date_trunc('month', now() at time zone ${zone(tz)})::date as d0,
             (date_trunc('month', now() at time zone ${zone(tz)}) + interval '1 month')::date as d1
    ),
    pts as (
      select s.submitted_by_id as uid,
             case when s.due_at_submission is null or s.submitted_at <= s.due_at_submission then ${sql.raw(String(POINTS.onTime))} else ${sql.raw(String(POINTS.late))} end as p
        from submissions s, bounds b
       where s.version = 1 and s.submitted_by_id is not null and s.submitted_at >= b.start and s.submitted_at < b.stop
      union all
      select h.user_id, round(h.minutes * ${sql.raw(String(POINTS.perHour))} / 60.0)::int
        from volunteer_hours h, bounds b
       where h.status = 'approved' and h.date >= b.d0 and h.date < b.d1
      union all
      select a.user_id, ${sql.raw(String(POINTS.meeting))}
        from meeting_attendance a join meetings m on m.id = a.meeting_id, bounds b
       where a.status in ('present', 'late') and m.starts_at >= b.start and m.starts_at < b.stop
    )
    select u.id as "userId", u.name, u.avatar_file_id as "avatarFileId", sum(pts.p)::int as points
      from pts join users u on u.id = pts.uid
     where u.status = 'active' and u.role <> 'admin'
     group by u.id
    having sum(pts.p) > 0
     order by points desc, u.name asc`);
  return rows as unknown as { userId: string; name: string; avatarFileId: string | null; points: number }[];
}

/**
 * Week streaks: how many weeks in a row (Monday to Sunday) someone turned in a task, came to a meeting
 * or had volunteer hours approved. This week counts once it has activity, but an empty week so far
 * never breaks a streak until it's over.
 */
export async function weekStreaks(userIds: string[] | null, tz = DEFAULT_TZ): Promise<Map<string, number>> {
  const only = userIds ? sql`and uid in (${sql.join(userIds.length ? userIds.map((id) => sql`${id}::uuid`) : [sql`null`], sql`, `)})` : sql``;
  const rows = (await db.execute(sql`
    with act as (
      select submitted_by_id as uid, submitted_at as at from submissions where submitted_by_id is not null and submitted_at > now() - interval '54 weeks'
      union all
      select h.user_id, (h.date::timestamp at time zone ${zone(tz)}) from volunteer_hours h where h.status = 'approved' and h.date > (now() - interval '54 weeks')::date
      union all
      select a.user_id, m.starts_at from meeting_attendance a join meetings m on m.id = a.meeting_id where a.status in ('present', 'late') and m.starts_at > now() - interval '54 weeks'
    )
    select uid as "userId", (date_trunc('week', now() at time zone ${zone(tz)})::date - date_trunc('week', at at time zone ${zone(tz)})::date) / 7 as ago
      from act where at <= now() + interval '1 day' ${only}
     group by 1, 2`)) as unknown as { userId: string; ago: number }[];
  const weeks = new Map<string, Set<number>>();
  for (const r of rows) {
    if (r.ago < 0) continue;
    if (!weeks.has(r.userId)) weeks.set(r.userId, new Set());
    weeks.get(r.userId)!.add(Number(r.ago));
  }
  const out = new Map<string, number>();
  for (const [uid, set] of weeks) {
    let w = set.has(0) ? 0 : 1;
    let n = 0;
    while (set.has(w)) { n++; w++; }
    out.set(uid, n);
  }
  return out;
}

export async function leaderboard(tz = DEFAULT_TZ): Promise<Standing[]> {
  const list = await monthPoints(tz);
  const streaks = await weekStreaks(list.map((r) => r.userId), tz);
  let rank = 0, prev = -1;
  return list.map((r, i) => {
    if (r.points !== prev) { rank = i + 1; prev = r.points; }
    return { ...r, rank, streak: streaks.get(r.userId) ?? 0 };
  });
}
