"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { BellRing, Check, HelpCircle, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Avatar } from "@/components/ui/avatar";
import { Input } from "@/components/ui/form";
import { useToast } from "@/components/ui/toaster";
import { cn } from "@/lib/cn";
import { remindRsvpAction, setRsvpAction } from "@/server/rsvp-actions";
import type { RsvpPerson, RsvpStatus, RsvpSummary } from "@/server/rsvp";

const OPTIONS: { value: RsvpStatus; label: string; Icon: typeof Check; on: string }[] = [
  { value: "going", label: "Going", Icon: Check, on: "border-ok bg-ok-soft text-ok" },
  { value: "maybe", label: "Maybe", Icon: HelpCircle, on: "border-warn bg-warn-soft text-warn" },
  { value: "no", label: "Can't go", Icon: X, on: "border-line-strong bg-surface-2 text-fg" },
];

/** Going / Maybe / Can't go buttons. Used on the event page and on Home. */
export function RsvpButtons({ eventId, current, potluck, compact = false, onDone, potluckHref }: {
  eventId: string; current: RsvpStatus | null; potluck: boolean; compact?: boolean; onDone?: (s: RsvpStatus) => void;
  /** On Home: after Going/Maybe on a potluck, open the event page so they can say what they're bringing. */
  potluckHref?: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const [pending, start] = useTransition();
  const [mine, setMine] = useState<RsvpStatus | null>(current);
  const pick = (s: RsvpStatus) => start(async () => {
    const before = mine;
    setMine(s);
    const r = await setRsvpAction(eventId, s);
    if (!r.ok) { setMine(before); toast.push("error", r.error); return; }
    // On a potluck, "Going" opens the "what are you bringing" box, so skip the toast there.
    if (!(potluck && s !== "no")) toast.push("success", r.message ?? "Saved.");
    onDone?.(s);
    if (potluck && s !== "no" && potluckHref) router.push(potluckHref);
    else router.refresh();
  });
  return (
    <div role="group" aria-label="Are you coming?" className={cn("grid grid-cols-3 gap-2", compact ? "max-w-sm" : "")}>
      {OPTIONS.map(({ value, label, Icon, on }) => (
        <button key={value} type="button" disabled={pending} aria-pressed={mine === value} onClick={() => pick(value)}
          className={cn("flex h-11 items-center justify-center gap-1.5 rounded-xl border text-sm font-semibold transition disabled:opacity-60",
            mine === value ? on : "border-line bg-surface text-fg-2 hover:bg-surface-2")}>
          <Icon className="h-4 w-4" aria-hidden />{label}
        </button>
      ))}
    </div>
  );
}

function BringingBox({ eventId, status, initial, taken }: { eventId: string; status: RsvpStatus; initial: string; taken: string[] }) {
  const router = useRouter();
  const toast = useToast();
  const [val, setVal] = useState(initial);
  const [pending, start] = useTransition();
  const clash = val.trim() && taken.some((t) => t.toLowerCase() === val.trim().toLowerCase());
  const save = () => start(async () => {
    const r = await setRsvpAction(eventId, status, val);
    toast.push(r.ok ? "success" : "error", r.ok ? r.message ?? "Saved." : r.error);
    if (r.ok) router.refresh();
  });
  return (
    <form className="mt-4 rounded-xl bg-surface-2 p-3" onSubmit={(e) => { e.preventDefault(); save(); }}>
      <label htmlFor={`bring-${eventId}`} className="text-sm font-semibold text-fg">What are you bringing?</label>
      <div className="mt-2 flex gap-2">
        <Input id={`bring-${eventId}`} value={val} maxLength={120} placeholder="e.g. Chocolate chip cookies" onChange={(e) => setVal(e.target.value)} />
        <Button type="submit" disabled={pending || val.trim() === initial.trim()}>Save</Button>
      </div>
      {clash && <p className="mt-1.5 text-xs text-warn">Someone already said they're bringing that. Maybe pick something else?</p>}
    </form>
  );
}

function PeopleList({ title, people, showBringing, empty }: { title: string; people: RsvpPerson[] | { id: string; name: string; avatarFileId: string | null }[]; showBringing?: boolean; empty?: string }) {
  if (!people.length && !empty) return null;
  return (
    <div>
      <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">{title} · {people.length}</h3>
      {people.length === 0 ? <p className="text-sm text-muted">{empty}</p> : (
        <ul className="divide-y divide-line rounded-xl border border-line">
          {people.map((p) => (
            <li key={p.id} className="flex items-center gap-3 px-3 py-2">
              <Avatar name={p.name} fileId={p.avatarFileId} size={26} />
              <span className="min-w-0 flex-1 truncate text-sm font-medium">{p.name}</span>
              {showBringing && "bringing" in p && <span className={cn("truncate text-sm", p.bringing ? "text-fg-2" : "text-faint")}>{p.bringing || "Not decided yet"}</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** The RSVP section of an event page: buttons, potluck list, who's coming, and (admins) who hasn't answered. */
export function RsvpCard({ s, past }: { s: RsvpSummary; past: boolean }) {
  const toast = useToast();
  const [reminding, start] = useTransition();
  const [status, setStatus] = useState<RsvpStatus | null>(s.mine?.status ?? null);
  const taken = [...s.going, ...s.maybe].filter((p) => p.bringing).map((p) => p.bringing);
  return (
    <div className="space-y-5">
      {!past && (
        <div>
          <h2 className="mb-3 font-semibold">{status ? "Your RSVP" : "Are you coming?"}</h2>
          <RsvpButtons eventId={s.eventId} current={status} potluck={s.potluck} onDone={setStatus} />
          {s.potluck && status && status !== "no" && (
            <BringingBox key={status} eventId={s.eventId} status={status} initial={s.mine?.bringing ?? ""} taken={taken.filter((t) => t !== (s.mine?.bringing ?? ""))} />
          )}
        </div>
      )}
      <div className="grid gap-5 md:grid-cols-2">
        <PeopleList title={s.potluck ? "Going (and bringing)" : "Going"} people={s.going} showBringing={s.potluck} empty="No one yet. Be the first!" />
        <div className="space-y-5">
          <PeopleList title="Maybe" people={s.maybe} showBringing={s.potluck} />
          <PeopleList title="Can't go" people={s.no} />
          {s.waiting && (
            <div>
              <PeopleList title="Haven't answered" people={s.waiting} empty="Everyone has answered." />
              {!past && s.waiting.length > 0 && (
                <Button variant="secondary" size="sm" className="mt-2" disabled={reminding}
                  onClick={() => start(async () => { const r = await remindRsvpAction(s.eventId); toast.push(r.ok ? "success" : "error", r.ok ? r.message ?? "Sent." : r.error); })}>
                  <BellRing className="h-4 w-4" aria-hidden />Remind them
                </Button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
