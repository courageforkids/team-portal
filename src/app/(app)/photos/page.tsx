import Link from "next/link";
import { and, desc, eq, gte, inArray, lte, sql } from "drizzle-orm";
import { Images } from "lucide-react";
import { db } from "@/db";
import { albums, events, files, users } from "@/db/schema";
import { requireUser } from "@/server/auth";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { NewAlbum, PhotoRule } from "@/components/photos/albums";
import { fmtDate } from "@/lib/dates";

export const metadata = { title: "Photos" };

export default async function PhotosPage() {
  await requireUser();
  const now = Date.now();
  const [list, recentEvents] = await Promise.all([
    db.select({ a: albums, by: users.name, eventTitle: events.title, eventAt: events.startsAt }).from(albums)
      .leftJoin(users, eq(users.id, albums.createdById)).leftJoin(events, eq(events.id, albums.eventId))
      .orderBy(desc(albums.createdAt)).limit(200),
    db.select({ id: events.id, title: events.title, startsAt: events.startsAt }).from(events)
      // Only team-wide events, since every member can see every album.
      .where(and(eq(events.visibility, "everyone"), gte(events.startsAt, new Date(now - 90 * 864e5)), lte(events.startsAt, new Date(now + 14 * 864e5))))
      .orderBy(desc(events.startsAt)).limit(40),
  ]);
  const ids = list.map((r) => r.a.id);
  // Count and newest photo (the cover) per album.
  const stats = ids.length ? await db.select({
    albumId: files.ownerId, n: sql<number>`count(*)::int`,
    cover: sql<string>`(array_agg(${files.id} order by ${files.createdAt} desc))[1]`,
  }).from(files).where(and(eq(files.ownerType, "album"), inArray(files.ownerId, ids))).groupBy(files.ownerId) : [];
  const byAlbum = new Map(stats.map((s) => [s.albumId, s]));

  return (
    <>
      <PageHeader title="Photos" description="Our team's memories, all in one place. Add yours from any event."
        actions={<NewAlbum events={recentEvents.map((e) => ({ id: e.id, label: `${e.title} · ${fmtDate(e.startsAt)}` }))} />} />
      <PhotoRule />
      {list.length === 0 ? (
        <div className="card"><EmptyState icon={Images} title="No albums yet">Start one for your next event and everyone can add their photos.</EmptyState></div>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {list.map(({ a, by, eventTitle, eventAt }) => {
            const s = byAlbum.get(a.id);
            return (
              <Link key={a.id} href={`/photos/${a.id}`} className="card group overflow-hidden transition hover:shadow-md">
                <div className="aspect-square bg-surface-2">
                  {s?.cover
                    // eslint-disable-next-line @next/next/no-img-element
                    ? <img src={`/api/files/${s.cover}?inline=1`} alt="" loading="lazy" className="h-full w-full object-cover transition group-hover:scale-[1.02]" />
                    : <div className="grid h-full place-items-center text-faint"><Images className="h-8 w-8" aria-hidden /></div>}
                </div>
                <div className="p-3">
                  <div className="truncate font-semibold">{a.title}</div>
                  <div className="truncate text-xs text-muted">
                    {s?.n ?? 0} {s?.n === 1 ? "photo" : "photos"}
                    {eventTitle ? ` · ${fmtDate(eventAt)}` : by ? ` · by ${by.split(" ")[0]}` : ""}
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </>
  );
}
