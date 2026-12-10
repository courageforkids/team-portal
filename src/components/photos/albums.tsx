"use client";
/* eslint-disable @next/next/no-img-element -- album photos come from /api/files, which checks access on every request */
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, Download, ImagePlus, Loader2, Pencil, ShieldAlert, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmAction } from "@/components/ui/confirm";
import { Dialog } from "@/components/ui/dialog";
import { ActionForm, Field, Input, Select, SubmitButton } from "@/components/ui/form";
import { useToast } from "@/components/ui/toaster";
import { createAlbumAction, deleteAlbumAction, deletePhotoAction, renameAlbumAction, uploadPhotoAction } from "@/server/album-actions";

/** Courage for Kids never posts pictures of the kids it serves or of hospital visits. */
export function PhotoRule() {
  return (
    <p className="mb-5 flex items-start gap-2 rounded-xl bg-warn-soft px-4 py-3 text-sm text-fg-2">
      <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-warn" aria-hidden />
      <span>Team photos only. Please don&apos;t add photos of patients, families or hospital visits.</span>
    </p>
  );
}

export function NewAlbum({ events }: { events: { id: string; label: string }[] }) {
  const [open, setOpen] = useState(false);
  const titleRef = useRef<HTMLInputElement>(null);
  return (
    <>
      <Button onClick={() => setOpen(true)}><ImagePlus className="h-4 w-4" aria-hidden />New album</Button>
      <Dialog open={open} onClose={() => setOpen(false)} title="New album" description="Everyone on the team can see it and add photos.">
        <ActionForm action={createAlbumAction} onSuccess={() => setOpen(false)} className="space-y-4">
          {events.length > 0 && (
            <Field label="From an event (optional)" htmlFor="album-event">
              <Select id="album-event" name="eventId" defaultValue=""
                onChange={(e) => {
                  const t = titleRef.current;
                  if (t && !t.value && e.target.value) t.value = e.target.selectedOptions[0].text.split(" · ")[0];
                }}>
                <option value="">No event</option>
                {events.map((e) => <option key={e.id} value={e.id}>{e.label}</option>)}
              </Select>
            </Field>
          )}
          <Field label="Album name" htmlFor="album-title" required>
            <Input ref={titleRef} id="album-title" name="title" maxLength={80} placeholder="Christmas Party 2026" required />
          </Field>
          <div className="flex justify-end"><SubmitButton pendingText="Creating…">Create album</SubmitButton></div>
        </ActionForm>
      </Dialog>
    </>
  );
}

const MAX_SIDE = 2048;
const DIRECT_OK = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
const DIRECT_MAX = 4 * 1024 * 1024; // stays under the hosting limit for one request

/** Shrinks a phone photo to a JPEG no bigger than 2048px (also turns iPhone HEIC into JPEG where the browser can read it). */
async function shrink(file: File): Promise<File | null> {
  if (file.type === "image/gif" && file.size <= DIRECT_MAX) return file; // keep animations
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
    if (scale === 1 && file.size <= 1.5 * 1024 * 1024 && DIRECT_OK.has(file.type)) { bmp.close(); return file; }
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    bmp.close();
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.85));
    if (!blob) throw new Error("encode failed");
    return new File([blob], file.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" });
  } catch {
    return DIRECT_OK.has(file.type) && file.size <= DIRECT_MAX ? file : null;
  }
}

export function PhotoUploader({ albumId }: { albumId: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const toast = useToast();
  const router = useRouter();

  async function upload(list: File[]) {
    if (!list.length) return;
    let added = 0;
    const failed: string[] = [];
    setProgress({ done: 0, total: list.length });
    for (const [i, f] of list.entries()) {
      const small = await shrink(f);
      if (!small) failed.push(f.name);
      else {
        const fd = new FormData();
        fd.append("albumId", albumId);
        fd.append("photo", small);
        const r = await uploadPhotoAction(fd).catch(() => ({ ok: false as const, error: "Upload failed." }));
        if (r.ok) added++; else failed.push(f.name);
        if (!r.ok && /a lot of photos/.test(r.error)) { toast.push("error", r.error); break; }
      }
      setProgress({ done: i + 1, total: list.length });
      if ((i + 1) % 6 === 0) router.refresh(); // show photos as they land on big uploads
    }
    setProgress(null);
    if (input.current) input.current.value = "";
    if (added) toast.push("success", added === 1 ? "Photo added. Thanks!" : `${added} photos added. Thanks!`);
    if (failed.length) toast.push("error", failed.length === 1 ? `"${failed[0]}" couldn't be added. Try a JPEG or PNG.` : `${failed.length} photos couldn't be added. Try JPEG or PNG.`);
    router.refresh();
  }

  return (
    <>
      <input ref={input} type="file" accept="image/*" multiple className="sr-only" id="album-upload" aria-label="Choose photos"
        onChange={(e) => upload(Array.from(e.target.files ?? []))} />
      <Button disabled={!!progress} onClick={() => input.current?.click()}>
        {progress
          ? <><Loader2 className="h-4 w-4 animate-spin" aria-hidden />Adding {Math.min(progress.done + 1, progress.total)} of {progress.total}…</>
          : <><ImagePlus className="h-4 w-4" aria-hidden />Add photos</>}
      </Button>
    </>
  );
}

export function AlbumMenu({ albumId, title, canDelete }: { albumId: string; title: string; canDelete: boolean }) {
  const [pending, start] = useTransition();
  const toast = useToast();
  const router = useRouter();
  return (
    <>
      <Button variant="secondary" disabled={pending} aria-label="Rename album" onClick={() => {
        const t = window.prompt("Album name", title);
        if (t && t.trim() !== title) start(async () => { const r = await renameAlbumAction(albumId, t); toast.push(r.ok ? "success" : "error", r.ok ? r.message ?? "" : r.error); router.refresh(); });
      }}><Pencil className="h-4 w-4" aria-hidden /></Button>
      {canDelete && (
        <ConfirmAction trigger={<><Trash2 className="h-4 w-4" aria-hidden /><span className="sr-only">Delete album</span></>} triggerSize="md"
          title="Delete this album?" description="The album and all of its photos will be removed for everyone." confirmLabel="Delete album"
          action={async () => { const r = await deleteAlbumAction(albumId); if (r.ok) router.push("/photos"); return r; }} />
      )}
    </>
  );
}

type Photo = { id: string; filename: string; byName: string; canDelete: boolean };

export function PhotoGrid({ photos }: { photos: Photo[] }) {
  const [open, setOpen] = useState<number | null>(null);
  const [pending, start] = useTransition();
  const toast = useToast();
  const router = useRouter();
  const n = photos.length;
  const go = useCallback((d: number) => setOpen((i) => (i === null ? i : (i + d + n) % n)), [n]);
  useEffect(() => {
    if (open === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(null);
      if (e.key === "ArrowRight") go(1);
      if (e.key === "ArrowLeft") go(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, go]);
  useEffect(() => { if (open !== null && open >= n) setOpen(n ? n - 1 : null); }, [open, n]);
  const cur = open !== null ? photos[open] : null;

  return (
    <>
      <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4 sm:gap-2 lg:grid-cols-5">
        {photos.map((p, i) => (
          <button key={p.id} type="button" onClick={() => setOpen(i)} aria-label={`Open photo ${i + 1} from ${p.byName}`}
            className="aspect-square overflow-hidden rounded-lg bg-surface-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--brand)]">
            <img src={`/api/files/${p.id}?inline=1`} alt="" loading="lazy" className="h-full w-full object-cover transition hover:scale-[1.03]" />
          </button>
        ))}
      </div>
      {cur && (
        <div role="dialog" aria-modal="true" aria-label={`Photo ${open! + 1} of ${n}`} className="fixed inset-0 z-50 flex flex-col bg-black/90 text-white"
          onClick={(e) => { if (e.target === e.currentTarget) setOpen(null); }}>
          <div className="flex items-center gap-2 p-3 text-sm">
            <span className="text-white/80">{open! + 1} / {n} · from {cur.byName}</span>
            <span className="ml-auto flex items-center gap-1">
              <a href={`/api/files/${cur.id}`} className="rounded-lg p-2 hover:bg-white/10" aria-label="Download photo"><Download className="h-5 w-5" /></a>
              {cur.canDelete && (
                <button type="button" disabled={pending} className="rounded-lg p-2 hover:bg-white/10" aria-label="Delete photo"
                  onClick={() => { if (window.confirm("Remove this photo from the album?")) start(async () => { const r = await deletePhotoAction(cur.id); toast.push(r.ok ? "success" : "error", r.ok ? r.message ?? "" : r.error); router.refresh(); }); }}>
                  <Trash2 className="h-5 w-5" />
                </button>
              )}
              <button type="button" className="rounded-lg p-2 hover:bg-white/10" aria-label="Close" onClick={() => setOpen(null)}><X className="h-5 w-5" /></button>
            </span>
          </div>
          <div className="relative flex min-h-0 flex-1 items-center justify-center px-2 pb-6" onClick={(e) => { if (e.target === e.currentTarget) setOpen(null); }}>
            <img key={cur.id} src={`/api/files/${cur.id}?inline=1`} alt={`Photo from ${cur.byName}`} className="max-h-full max-w-full rounded-md object-contain" />
            {n > 1 && <>
              <button type="button" onClick={() => go(-1)} aria-label="Previous photo" className="absolute left-2 top-1/2 -translate-y-1/2 rounded-full bg-black/40 p-2 hover:bg-black/60"><ChevronLeft className="h-6 w-6" /></button>
              <button type="button" onClick={() => go(1)} aria-label="Next photo" className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full bg-black/40 p-2 hover:bg-black/60"><ChevronRight className="h-6 w-6" /></button>
            </>}
          </div>
        </div>
      )}
    </>
  );
}
