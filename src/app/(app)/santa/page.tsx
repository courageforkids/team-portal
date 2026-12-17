import { desc, eq, ne } from "drizzle-orm";
import { Gift, Lock } from "lucide-react";
import { db } from "@/db";
import { santaExchanges, santaParticipants, users } from "@/db/schema";
import { requireUser } from "@/server/auth";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { NewSantaForm, SetMatchForm, WishlistForm } from "@/components/santa/santa-forms";
import { ClearMatchButton, DrawSantaButton, EndSantaButton, JoinSantaButton, LeaveSantaButton, UndoDrawButton } from "@/components/santa/santa-buttons";

export const metadata = { title: "Secret Santa" };

const URL_RE = /(https?:\/\/[^\s<>"]+)/g;
function Wishlist({ text }: { text: string }) {
  if (!text.trim()) return <p className="text-sm text-muted">No wishlist yet. Check back soon, or go with something fun.</p>;
  return (
    <ul className="space-y-1.5 text-[15px] text-fg">
      {text.split("\n").map((l) => l.trim()).filter(Boolean).map((line, i) => (
        <li key={i} className="flex gap-2"><span aria-hidden className="text-muted">•</span>
          <span className="min-w-0 break-words">{line.split(URL_RE).map((part, j) => j % 2 === 1
            ? <a key={j} href={part} target="_blank" rel="noopener noreferrer nofollow" className="text-brand-ink underline">{part.replace(/^https?:\/\/(www\.)?/, "").slice(0, 60)}</a>
            : part)}</span>
        </li>
      ))}
    </ul>
  );
}

function fmtDay(ymd: string) {
  return new Date(ymd + "T12:00:00Z").toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" });
}

export default async function SantaPage() {
  const me = await requireUser();
  const isAdmin = me.role === "admin";
  const ex = (await db.select().from(santaExchanges).where(ne(santaExchanges.status, "closed")).orderBy(desc(santaExchanges.createdAt)).limit(1))[0];

  if (!ex) {
    return (
      <>
        <PageHeader title="Secret Santa" description="A team gift swap with wishlists. Everyone gets one teammate to surprise." />
        {isAdmin
          ? <Card className="p-5 sm:p-6"><CardHeader title="Start a Secret Santa" description="People join and add wishlists. When you're ready, draw names and everyone sees only their own match." /><NewSantaForm /></Card>
          : <div className="card"><EmptyState icon={Gift} title="No Secret Santa right now">When one starts, you'll be able to join and add your wishlist here.</EmptyState></div>}
      </>
    );
  }

  const rows = await db.select({ p: santaParticipants, name: users.name }).from(santaParticipants)
    .innerJoin(users, eq(users.id, santaParticipants.userId)).where(eq(santaParticipants.exchangeId, ex.id)).orderBy(users.name);
  const mine = rows.find((r) => r.p.userId === me.id);
  const recipient = mine?.p.recipientId ? rows.find((r) => r.p.userId === mine.p.recipientId) : undefined;
  const nameOf = (id: string) => rows.find((r) => r.p.userId === id)?.name ?? "Someone";
  const locks = rows.filter((r) => r.p.lockedRecipientId);
  const details = [ex.budget && `Limit ${ex.budget}`, ex.exchangeOn && `Swap on ${fmtDay(ex.exchangeOn)}`].filter(Boolean).join(" · ");

  return (
    <>
      <PageHeader title={ex.title} eyebrow="Secret Santa" description={details || "A team gift swap with wishlists."}
        actions={mine ? (ex.status === "open" && <LeaveSantaButton id={ex.id} />) : (ex.status === "open" && <JoinSantaButton id={ex.id} />)} />

      {ex.notes && <Card className="mb-4 p-5"><p className="whitespace-pre-wrap text-sm text-fg-2">{ex.notes}</p></Card>}

      <div className="grid gap-4 lg:grid-cols-2">
        {mine && ex.status === "drawn" && recipient && (
          <Card className="p-5 sm:p-6 lg:col-span-2 border-brand">
            <div className="eyebrow mb-1">Your match · keep it secret</div>
            <h2 className="text-2xl font-bold tracking-tight text-fg">🎁 You&apos;re getting a gift for {recipient.name}</h2>
            <h3 className="mt-4 mb-2 text-sm font-semibold text-fg">{recipient.name.split(" ")[0]}&apos;s wishlist</h3>
            <Wishlist text={recipient.p.wishlist} />
          </Card>
        )}

        {mine && (
          <Card className="p-5 sm:p-6">
            <WishlistForm exchangeId={ex.id} wishlist={mine.p.wishlist} />
          </Card>
        )}

        {!mine && ex.status === "open" && (
          <Card className="p-5 sm:p-6"><EmptyState icon={Gift} compact title="Want in?">Join, add a wishlist, and you&apos;ll get your match when names are drawn.</EmptyState></Card>
        )}
        {!mine && ex.status === "drawn" && (
          <Card className="p-5 sm:p-6"><EmptyState icon={Gift} compact title="Names have been drawn">Sign-ups are closed for this one.</EmptyState></Card>
        )}

        <Card className="p-5 sm:p-6">
          <CardHeader title={`Who's in (${rows.length})`} description={ex.status === "open" ? "Names get drawn once everyone's joined." : "Names are drawn. Matches are private."} />
          {rows.length ? <ul className="flex flex-wrap gap-2">{rows.map((r) => <li key={r.p.userId} className="rounded-full bg-surface-2 px-3 py-1 text-sm text-fg">{r.name.split(" ")[0]}{r.p.wishlist.trim() ? " ✓" : ""}</li>)}</ul>
            : <p className="text-sm text-muted">Nobody yet.</p>}
          <p className="mt-3 text-xs text-muted">✓ means they&apos;ve added a wishlist.</p>
        </Card>
      </div>

      {isAdmin && (
        <Card className="mt-6 p-5 sm:p-6">
          <CardHeader title="Run it" description="Only administrators see this. You won't see anyone's match except your own." />
          {ex.status === "open" && (
            <>
              <h3 className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-fg"><Lock className="h-4 w-4" aria-hidden /> Set matches (optional)</h3>
              <p className="mb-3 text-sm text-muted">Choose who gets whom ahead of time. Everyone else is drawn at random.</p>
              {locks.length > 0 && (
                <ul className="mb-4 divide-y divide-line rounded-lg border border-line">
                  {locks.map((r) => <li key={r.p.userId} className="flex items-center justify-between gap-2 px-3 py-2 text-sm"><span>{r.name} → {nameOf(r.p.lockedRecipientId!)}</span><ClearMatchButton id={ex.id} giverId={r.p.userId} /></li>)}
                </ul>
              )}
              {rows.length >= 2 && <SetMatchForm exchangeId={ex.id} people={rows.map((r) => ({ id: r.p.userId, name: r.name }))} />}
            </>
          )}
          <div className="mt-5 flex flex-wrap gap-2">
            {ex.status === "open" && (rows.length >= 3 ? <DrawSantaButton id={ex.id} count={rows.length} /> : <p className="text-sm text-muted">You need at least 3 people to draw names.</p>)}
            {ex.status === "drawn" && <UndoDrawButton id={ex.id} />}
            <EndSantaButton id={ex.id} />
          </div>
        </Card>
      )}
    </>
  );
}
