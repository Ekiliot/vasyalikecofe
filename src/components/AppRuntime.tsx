"use client";

import { useEffect } from "react";

export default function AppRuntime() {
  useEffect(() => {
    if ("serviceWorker" in navigator) {
      if (process.env.NODE_ENV === "production") {
        navigator.serviceWorker
          .register("/sw.js", { scope: "/", updateViaCache: "none" })
          .catch(() => {});
      } else {
        navigator.serviceWorker
          .getRegistrations()
          .then((regs) => regs.forEach((r) => r.unregister()))
          .catch(() => {});
        if ("caches" in window) {
          caches
            .keys()
            .then((keys) => keys.forEach((k) => caches.delete(k)))
            .catch(() => {});
        }
      }
    }

    if (navigator.storage && navigator.storage.persist) {
      navigator.storage.persist().catch(() => {});
    }

    const preventGesture = (e: Event) => {
      e.preventDefault();
    };

    const preventMultiTouch = (e: TouchEvent) => {
      if (e.touches.length > 1) {
        e.preventDefault();
      }
    };

    const preventWheelZoom = (e: WheelEvent) => {
      if (e.ctrlKey) {
        e.preventDefault();
      }
    };

    let lastTouchEnd = 0;
    const preventDoubleTap = (e: TouchEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "BUTTON")) {
        return;
      }
      const now = Date.now();
      if (now - lastTouchEnd <= 300) {
        e.preventDefault();
      }
      lastTouchEnd = now;
    };

    const opts = { passive: false, capture: true } as const;
    window.addEventListener("gesturestart", preventGesture, opts);
    window.addEventListener("gesturechange", preventGesture, opts);
    window.addEventListener("gestureend", preventGesture, opts);
    document.addEventListener("touchstart", preventMultiTouch, opts);
    document.addEventListener("touchmove", preventMultiTouch, opts);
    document.addEventListener("touchend", preventDoubleTap, { passive: false });
    window.addEventListener("wheel", preventWheelZoom, { passive: false });

    return () => {
      window.removeEventListener("gesturestart", preventGesture, true);
      window.removeEventListener("gesturechange", preventGesture, true);
      window.removeEventListener("gestureend", preventGesture, true);
      document.removeEventListener("touchstart", preventMultiTouch, true);
      document.removeEventListener("touchmove", preventMultiTouch, true);
      document.removeEventListener("touchend", preventDoubleTap);
      window.removeEventListener("wheel", preventWheelZoom);
    };
  }, []);

  return null;
}
