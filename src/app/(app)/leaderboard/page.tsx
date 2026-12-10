import { Flame, Trophy } from "lucide-react";
import { requireUser } from "@/server/auth";
import { leaderboard, POINTS, weekStreaks } from "@/server/leaderboard";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { Avatar } from "@/components/ui/avatar";
import { cn } from "@/lib/cn";
import { DEFAULT_TZ } from "@/lib/dates";

export const metadata = { title: "Leaderboard" };

const MEDALS = ["🥇", "🥈", "🥉"];

export default async function LeaderboardPage() {
  const me = await requireUser();
  const [board, mine] = await Promise.all([leaderboard(), weekStreaks([me.id])]);
  const top = board.slice(0, 10);
  const meRow = board.find((r) => r.userId === me.id);
  const myStreak = mine.get(me.id) ?? 0;
  const month = new Intl.DateTimeFormat("en-US", { month: "long", timeZone: DEFAULT_TZ }).format(new Date());

  return (
    <>
      <PageHeader title="Leaderboard" description={`Top of the team for ${month}. Everyone starts fresh on the 1st.`} />
      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <section className="card overflow-hidden" aria-label={`${month} leaderboard`}>
          {top.length === 0
            ? <EmptyState icon={Trophy} title="The board is wide open">Turn in a task, come to a meeting or log volunteer hours to get on it first.</EmptyState>
            : <ol className="divide-y divide-line">
                {top.map((r) => (
                  <li key={r.userId} className={cn("flex items-center gap-3 px-4 py-3", r.userId === me.id && "bg-brand-soft")}>
                    <span className="w-8 text-center text-lg font-bold tabular-nums text-muted">{MEDALS[r.rank - 1] ?? r.rank}</span>
                    <Avatar name={r.name} fileId={r.avatarFileId} size={34} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{r.name}{r.userId === me.id && <span className="font-normal text-muted"> (you)</span>}</span>
                      {r.streak >= 2 && <span className="flex items-center gap-1 text-xs text-warn"><Flame className="h-3.5 w-3.5" aria-hidden />{r.streak}-week streak</span>}
                    </span>
                    <span className="text-right"><b className="tabular-nums">{r.points}</b> <span className="text-xs text-muted">pts</span></span>
                  </li>
                ))}
              </ol>}
        </section>
        <aside className="space-y-4">
          <div className="card p-5">
            <h2 className="text-sm font-semibold text-muted">You this month</h2>
            {meRow
              ? <p className="mt-1 text-2xl font-bold">#{meRow.rank} <span className="text-base font-medium text-muted">· {meRow.points} pts</span></p>
              : <p className="mt-1 text-sm text-fg-2">{me.role === "admin" ? "Admins run the board, so you're not on it." : "Not on the board yet this month. One task or meeting gets you on!"}</p>}
            <p className="mt-3 flex items-center gap-2 text-sm">
              <Flame className={cn("h-5 w-5", myStreak ? "text-warn" : "text-faint")} aria-hidden />
              {myStreak ? <span><b>{myStreak}-week</b> streak. Keep it going!</span> : <span className="text-fg-2">Do one thing this week to start a streak.</span>}
            </p>
          </div>
          <div className="card p-5 text-sm">
            <h2 className="font-semibold">How points work</h2>
            <ul className="mt-2 space-y-1.5 text-fg-2">
              <li><b className="text-fg">+{POINTS.onTime}</b> task turned in on time</li>
              <li><b className="text-fg">+{POINTS.late}</b> task turned in late (it still counts!)</li>
              <li><b className="text-fg">+{POINTS.perHour}</b> per approved volunteer hour</li>
              <li><b className="text-fg">+{POINTS.meeting}</b> meeting attended</li>
            </ul>
            <p className="mt-3 text-muted">A streak is how many weeks in a row you did at least one of these. Admins aren&apos;t ranked.</p>
          </div>
        </aside>
      </div>
    </>
  );
}
