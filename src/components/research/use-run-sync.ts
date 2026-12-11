"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ResearchClientEvent } from "@/lib/research-events";

export type SyncStatus = "idle" | "saving" | "offline" | "done";
export type InputKind = "keyboard" | "touch" | "mouse" | "unknown";

export function detectDeviceType(): "desktop" | "tablet" | "mobile" {
  if (typeof navigator === "undefined") return "desktop";
  const ua = navigator.userAgent;
  if (/iPad|Tablet/i.test(ua) || (/Android/i.test(ua) && !/Mobile/i.test(ua))) return "tablet";
  if (/Mobi|Android|iPhone/i.test(ua)) return "mobile";
  return "desktop";
}

export function makeEventId(prefix: string) {
  const random =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}-${random}`;
}

export function useRunSync(runId: string) {
  const [status, setStatus] = useState<SyncStatus>("idle");
  const [pending, setPending] = useState(0);
  const queueRef = useRef<ResearchClientEvent[]>([]);
  const flushingRef = useRef(false);
  const doneRef = useRef(false);
  const deviceRef = useRef<"desktop" | "tablet" | "mobile">("desktop");
  const inputRef = useRef<InputKind>("unknown");

  useEffect(() => {
    deviceRef.current = detectDeviceType();
  }, []);

  const noteInput = useCallback((kind: InputKind) => {
    if (inputRef.current === "unknown" || inputRef.current === kind) inputRef.current = kind;
    else inputRef.current = kind;
  }, []);

  const flush = useCallback(async (): Promise<boolean> => {
    if (flushingRef.current) return true;
    if (!queueRef.current.length) return true;
    flushingRef.current = true;
    setStatus("saving");
    const batch = queueRef.current.slice(0, 100);
    try {
      const response = await fetch(`/api/research/runs/${runId}/events`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          events: batch,
          meta: { deviceType: deviceRef.current, inputType: inputRef.current },
        }),
      });
      if (!response.ok) throw new Error("sync failed");
      const ids = new Set(batch.map((event) => event.clientEventId));
      queueRef.current = queueRef.current.filter((event) => !ids.has(event.clientEventId));
      setPending(queueRef.current.length);
      setStatus("idle");
      return true;
    } catch {
      setStatus("offline");
      return false;
    } finally {
      flushingRef.current = false;
    }
  }, [runId]);

  const send = useCallback(
    (event: ResearchClientEvent) => {
      if (doneRef.current) return;
      queueRef.current.push(event);
      setPending(queueRef.current.length);
      if (queueRef.current.length >= 12) void flush();
    },
    [flush],
  );

  useEffect(() => {
    const timer = window.setInterval(() => {
      void flush();
    }, 2500);
    return () => window.clearInterval(timer);
  }, [flush]);

  const complete = useCallback(async (): Promise<{ ok: boolean; error?: string }> => {
    const flushed = await flush();
    if (!flushed) return { ok: false, error: "offline" };
    try {
      const response = await fetch(`/api/research/runs/${runId}/complete`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ meta: { deviceType: deviceRef.current, inputType: inputRef.current } }),
      });
      const body = (await response.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!response.ok || !body.ok) return { ok: false, error: body.error ?? "failed" };
      doneRef.current = true;
      setStatus("done");
      return { ok: true };
    } catch {
      setStatus("offline");
      return { ok: false, error: "offline" };
    }
  }, [flush, runId]);

  const abandon = useCallback(
    (reason: string) => {
      if (doneRef.current) return;
      const url = `/api/research/runs/${runId}/abandon`;
      const body = JSON.stringify({ reason });
      if (typeof navigator !== "undefined" && "sendBeacon" in navigator) {
        navigator.sendBeacon(url, new Blob([body], { type: "application/json" }));
      } else {
        void fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true });
      }
    },
    [runId],
  );

  useEffect(() => {
    const onPageHide = () => {
      if (doneRef.current) return;
      void flush();
      abandon("بستن یا ترک صفحه در حین اجرا");
    };
    window.addEventListener("pagehide", onPageHide);
    return () => window.removeEventListener("pagehide", onPageHide);
  }, [abandon, flush]);

  return { send, flush, complete, abandon, noteInput, status, pending };
}
