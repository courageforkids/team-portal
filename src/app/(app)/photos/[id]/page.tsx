import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, eq } from "drizzle-orm";
import { ArrowLeft, Images } from "lucide-react";
import { db } from "@/db";
import { albums, events, files, users } from "@/db/schema";
import { requireUser } from "@/server/auth";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { AlbumMenu, PhotoGrid, PhotoRule, PhotoUploader } from "@/components/photos/albums";
import { fmtDate } from "@/lib/dates";

export const metadata = { title: "Album" };

export default async function AlbumPage({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireUser();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const row = (await db.select({ a: albums, eventTitle: events.title, eventAt: events.startsAt, eventId: events.id }).from(albums)
    .leftJoin(events, eq(events.id, albums.eventId)).where(eq(albums.id, id)).limit(1))[0];
  if (!row) notFound();
  const { a } = row;
  const photos = await db.select({ id: files.id, filename: files.filename, by: files.uploadedById, byName: users.name, at: files.createdAt })
    .from(files).leftJoin(users, eq(users.id, files.uploadedById))
    .where(and(eq(files.ownerType, "album"), eq(files.ownerId, a.id))).orderBy(asc(files.createdAt));
  const isAdmin = me.role === "admin";
  const canManage = a.createdById === me.id || isAdmin;
  const canDeleteAlbum = isAdmin || (a.createdById === me.id && photos.every((p) => p.by === me.id));

  return (
    <>
      <Link href="/photos" className="mb-3 inline-flex items-center gap-1 text-sm text-muted hover:text-fg"><ArrowLeft className="h-4 w-4" aria-hidden />Photos</Link>
      <PageHeader title={a.title}
        description={<>
          {photos.length} {photos.length === 1 ? "photo" : "photos"}
          {row.eventId && <> · <Link className="underline" href={`/volunteer/events/${row.eventId}`}>{row.eventTitle}</Link>, {fmtDate(row.eventAt)}</>}
        </>}
        actions={<div className="flex gap-2"><PhotoUploader albumId={a.id} />{canManage && <AlbumMenu albumId={a.id} title={a.title} canDelete={canDeleteAlbum} />}</div>} />
      <PhotoRule />
      {photos.length === 0
        ? <div className="card"><EmptyState icon={Images} title="No photos yet">Be the first to add some. Pick as many as you like.</EmptyState></div>
        : <PhotoGrid photos={photos.map((p) => ({ id: p.id, filename: p.filename, byName: p.byName?.split(" ")[0] ?? "Someone", canDelete: p.by === me.id || isAdmin }))} />}
    </>
  );
}
