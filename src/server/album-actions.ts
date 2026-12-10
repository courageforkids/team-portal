"use server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { albums, events, files } from "@/db/schema";
import type { ActionResult } from "@/lib/action";
import { actionUser, AuthError } from "./auth";
import { audit } from "./audit";
import { rateLimit } from "./rate-limit";
import { safe, str, UserError } from "./safe-action";
import { deleteStored, prepareUploads, storePrepared } from "./storage";

const uuid = z.string().uuid();
/** Album photos must show in every browser, so HEIC and other formats are turned into JPEG on the phone first. */
const PHOTO_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);

export async function createAlbumAction(_: unknown, fd: FormData): Promise<ActionResult<{ id: string }>> {
  return safe(async () => {
    const me = await actionUser();
    const title = str(fd, "title").slice(0, 80);
    if (title.length < 2) throw new UserError("Give the album a name, like \"Christmas Party 2026\".");
    const rawEvent = str(fd, "eventId");
    const eventId = rawEvent && uuid.safeParse(rawEvent).success ? rawEvent : null;
    if (eventId && !(await db.select({ id: events.id }).from(events).where(and(eq(events.id, eventId), eq(events.visibility, "everyone"))).limit(1))[0]) throw new UserError("That event no longer exists.");
    if (!(await rateLimit(`album:${me.id}`, 20, 3600))) throw new UserError("That's a lot of new albums! Try again in a bit.");
    const [a] = await db.insert(albums).values({ title, eventId, createdById: me.id }).returning({ id: albums.id });
    return { ok: true, message: "Album created. Add some photos!", data: { id: a.id }, redirectTo: `/photos/${a.id}` };
  });
}

export async function renameAlbumAction(albumId: string, title: string): Promise<ActionResult> {
  return safe(async () => {
    const me = await actionUser();
    const a = await findAlbum(albumId);
    if (a.createdById !== me.id && me.role !== "admin") throw new AuthError();
    const t = title.trim().slice(0, 80);
    if (t.length < 2) throw new UserError("Give the album a name.");
    await db.update(albums).set({ title: t }).where(eq(albums.id, a.id));
    return { ok: true, message: "Album renamed." };
  });
}

/** One photo per call: phones resize first, and one at a time keeps every request small. */
export async function uploadPhotoAction(fd: FormData): Promise<ActionResult<{ id: string }>> {
  return safe(async () => {
    const me = await actionUser();
    const a = await findAlbum(str(fd, "albumId"));
    const file = fd.get("photo");
    if (!(file instanceof File) || file.size === 0) throw new UserError("Pick a photo to add.");
    if (!(await rateLimit(`photo:${me.id}`, 400, 3600))) throw new UserError("That's a lot of photos in an hour! Take a short break and try again.");
    const prepared = await prepareUploads([file]);
    if (!prepared.every((p) => PHOTO_TYPES.has(p.mime))) throw new UserError(`"${file.name}" isn't a photo this album can show. Try a JPEG or PNG.`);
    const [row] = await storePrepared(prepared, { type: "album", id: a.id }, me.id);
    return { ok: true, data: { id: row.id } };
  });
}

export async function deletePhotoAction(fileId: string): Promise<ActionResult> {
  return safe(async () => {
    const me = await actionUser();
    const f = (await db.select().from(files).where(and(eq(files.id, uuid.parse(fileId)), eq(files.ownerType, "album"))).limit(1))[0];
    if (!f) throw new UserError("That photo was already removed.");
    if (f.uploadedById !== me.id && me.role !== "admin") throw new AuthError();
    await db.delete(files).where(eq(files.id, f.id));
    await deleteStored(f.storageKey).catch(() => {});
    if (f.uploadedById !== me.id) await audit(me.id, "photo.remove", "album", f.ownerId ?? undefined, { file: f.filename });
    return { ok: true, message: "Photo removed." };
  });
}

export async function deleteAlbumAction(albumId: string): Promise<ActionResult> {
  return safe(async () => {
    const me = await actionUser();
    const a = await findAlbum(albumId);
    const photos = await db.select({ id: files.id, key: files.storageKey, by: files.uploadedById }).from(files).where(and(eq(files.ownerType, "album"), eq(files.ownerId, a.id)));
    // Members can delete their own album only while it holds nothing but their photos, so nobody else's pictures vanish.
    if (me.role !== "admin" && (a.createdById !== me.id || photos.some((p) => p.by !== me.id))) throw new AuthError();
    await db.delete(files).where(and(eq(files.ownerType, "album"), eq(files.ownerId, a.id)));
    await db.delete(albums).where(eq(albums.id, a.id));
    await Promise.all(photos.map((p) => deleteStored(p.key).catch(() => {})));
    if (a.createdById !== me.id) await audit(me.id, "album.remove", "album", a.id, { title: a.title, photos: photos.length });
    return { ok: true, message: "Album deleted." };
  });
}

async function findAlbum(id: string) {
  if (!uuid.safeParse(id).success) throw new UserError("That album no longer exists.");
  const a = (await db.select().from(albums).where(eq(albums.id, id)).limit(1))[0];
  if (!a) throw new UserError("That album no longer exists.");
  return a;
}
