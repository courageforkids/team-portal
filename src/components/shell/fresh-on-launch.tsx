"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";

/**
 * On a cold app launch the service worker shows the last saved copy of the page instantly (see public/sw.js)
 * and tags it with <meta name="cfk-from-cache">. When this page is that saved copy, fetch the latest data
 * so it updates in place. Also follows notification taps that arrive while the app is open.
 */
export function FreshOnLaunch() {
  const router = useRouter();
  useEffect(() => {
    if (document.querySelector('meta[name="cfk-from-cache"]')) router.refresh();
    // Tapping a phone notification while the app is already open: the service worker asks us to go to that item.
    if (!("serviceWorker" in navigator)) return;
    const onMsg = (e: MessageEvent) => {
      const d = e.data as { type?: string; href?: string } | null;
      if (d?.type === "cfk-open" && typeof d.href === "string" && d.href.startsWith("/")) router.push(d.href);
    };
    navigator.serviceWorker.addEventListener("message", onMsg);
    return () => navigator.serviceWorker.removeEventListener("message", onMsg);
  }, [router]);
  return null;
}
