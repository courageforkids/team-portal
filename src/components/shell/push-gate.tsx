"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { BellRing, LogOut, RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { usePush } from "@/components/home/push-toggle";
import { savePushSubscriptionAction } from "@/server/push-actions";
import { signOutAction } from "@/app/(auth)/actions";

/**
 * Covers the portal until the member has phone notifications on for at least one device.
 * Shown again on every launch while they have none (including after a device's alerts expire).
 * Browsers that can't do notifications at all (in-app browsers, very old phones) can continue, since there's nothing to turn on.
 */
export function PushGate({ name, publicKey }: { name: string; publicKey: string }) {
  const first = name.split(" ")[0];
  const router = useRouter();
  const { state, enable } = usePush(publicKey);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [skipped, setSkipped] = useState(false);
  const resaved = useRef(false);

  // This device already has alerts on but the server lost track of it: save it again and let them in.
  useEffect(() => {
    if (state !== "on" || resaved.current) return;
    resaved.current = true;
    (async () => {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub && (await savePushSubscriptionAction(sub.toJSON())).ok) router.refresh();
    })().catch(() => {});
  }, [state, router]);

  if (skipped) return null;

  const turnOn = () => start(async () => {
    setError(null);
    try {
      const r = await enable();
      if (r.ok) router.refresh();
      else setError(r.error ?? "Notifications weren't allowed.");
    } catch { setError("Couldn't turn on notifications. Try again."); }
  });

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="push-gate-title"
      className="fixed inset-0 z-[55] flex items-center justify-center overflow-y-auto bg-bg/95 p-5 backdrop-blur">
      <div className="w-full max-w-sm rounded-2xl border border-line bg-surface p-6 text-center shadow-pop">
        <span className="mx-auto grid h-12 w-12 place-items-center rounded-xl bg-accent-soft text-accent-ink"><BellRing className="h-5 w-5" aria-hidden /></span>
        <h2 id="push-gate-title" className="mt-4 text-lg font-semibold text-fg">Turn on notifications, {first}</h2>
        <p className="mt-2 text-sm text-muted">
          Everyone on the team needs phone alerts on so nobody misses a task, a message in the team chat or a reminder. Then you&apos;re in.
        </p>

        <div className="mt-5 text-left text-sm">
          {state === "loading" && <p className="text-center text-muted">Checking this device…</p>}
          {(state === "off" || state === "on") && (
            <div className="flex justify-center">
              <Button disabled={pending || state === "on"} onClick={turnOn}><BellRing className="h-4 w-4" aria-hidden />Turn on notifications</Button>
            </div>
          )}
          {state === "install" && (
            <ol className="list-decimal space-y-1.5 rounded-xl bg-surface-2 p-4 pl-8 text-fg">
              <li>Tap the <b>Share</b> button at the bottom of Safari.</li>
              <li>Tap <b>Add to Home Screen</b>, then <b>Add</b>.</li>
              <li>Close Safari and open the portal from the new icon on your Home Screen.</li>
              <li>Tap <b>Turn on notifications</b> and choose <b>Allow</b>.</li>
            </ol>
          )}
          {state === "denied" && (
            <div className="space-y-3">
              <p className="rounded-xl bg-surface-2 p-4 text-fg">
                Notifications are blocked for the portal. On iPhone: <b>Settings → Notifications → Courage for Kids</b> → turn on <b>Allow Notifications</b>.
                On Android or a computer: tap the lock icon next to the address, then set <b>Notifications</b> to <b>Allow</b>.
              </p>
              <div className="flex justify-center">
                <Button variant="secondary" onClick={() => window.location.reload()}><RotateCw className="h-4 w-4" aria-hidden />I turned them on</Button>
              </div>
            </div>
          )}
          {state === "unsupported" && (
            <div className="space-y-3">
              <p className="rounded-xl bg-surface-2 p-4 text-fg">
                This browser can&apos;t do notifications. Open the portal on your phone (Safari from the Home Screen on iPhone, or Chrome on Android) and turn them on there.
              </p>
              <div className="flex justify-center">
                <Button variant="ghost" onClick={() => setSkipped(true)}>Continue for now</Button>
              </div>
            </div>
          )}
          {error && <p role="alert" className="mt-3 text-center text-bad">{error}</p>}
        </div>

        <form action={signOutAction} className="mt-6">
          <button className="inline-flex h-10 items-center gap-2 rounded-lg px-3 text-sm text-muted hover:bg-surface-2">
            <LogOut className="h-4 w-4" aria-hidden />Sign out
          </button>
        </form>
      </div>
    </div>
  );
}
