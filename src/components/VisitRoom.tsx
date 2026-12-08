"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { endVisit, saveVisitNote, sendVisitFile } from "@/server/visit";
import {
  buildAudioOnlyConstraints,
  buildMediaConstraints,
  deviceLabel,
  EMPTY_DEVICE_PREFS,
  isMissingDeviceError,
  mediaErrorMessage,
  mediaErrorName,
  parseDevicePrefs,
  serializeDevicePrefs,
  VISIT_DEVICE_STORAGE_KEY,
  type VisitDevicePrefs,
} from "@/lib/visit-devices";

type Role = "patient" | "clinician";
type ChatMessage = { id: string; mine: boolean; body: string; at: string };
type Signal = { id: string; kind: string; payload: string; at: string };
type Conn = "waiting" | "connecting" | "connected" | "reconnecting" | "ended";
type Stats = {
  rtt?: number;
  loss?: number;
  jitter?: number;
  kbps?: number;
  width?: number;
  height?: number;
};

type Props = {
  appointmentId: string;
  role: Role;
  otherName: string;
  startsAt: string;
  endsAt: string;
  serverNow: string;
  iceServers: RTCIceServer[];
  /** آیا سرور TURN تنظیم شده است؟ فقط برای نمایش هشدار فنی به متخصص. */
  hasTurn: boolean;
  tests: { slug: string; title: string; code: string }[];
};

const fa = (n: number) => n.toLocaleString("fa-IR");
const mmss = (sec: number) => {
  const s = Math.max(0, Math.floor(sec));
  return `${fa(Math.floor(s / 60)).padStart(2, "۰")}:${fa(s % 60).padStart(2, "۰")}`;
};
const rid = () => Math.random().toString(36).slice(2, 10);

const CONN_LABEL: Record<Conn, { text: string; style: string }> = {
  waiting: { text: "در انتظار ورود طرف مقابل", style: "bg-amber-100 text-amber-800" },
  connecting: { text: "در حال برقراری اتصال…", style: "bg-sky-100 text-sky-800" },
  connected: { text: "متصل", style: "bg-emerald-100 text-emerald-800" },
  reconnecting: { text: "اتصال ضعیف، در حال اتصال دوباره…", style: "bg-orange-100 text-orange-800" },
  ended: { text: "جلسه پایان یافت", style: "bg-slate-200 text-slate-700" },
};

const QUALITY_LABEL = { good: "خوب", fair: "متوسط", poor: "ضعیف" } as const;

/** ارزیابی ساده و شفاف کیفیت اتصال بر پایه‌ی RTT و افت بسته. */
function qualityOf(stats: Stats): keyof typeof QUALITY_LABEL {
  const rtt = stats.rtt ?? 0;
  const loss = stats.loss ?? 0;
  if (rtt > 400 || loss > 8) return "poor";
  if (rtt > 200 || loss > 3) return "fair";
  return "good";
}

type OpenedMedia = {
  stream: MediaStream;
  prefs: VisitDevicePrefs;
  video: boolean;
  relaxed: boolean;
};

/**
 * گرفتن جریان رسانه با تنزل تدریجی:
 * ۱) دستگاه‌های انتخاب‌شده
 * ۲) دستگاه‌های پیش‌فرض (اگر دستگاه انتخاب‌شده ناپدید شده باشد)
 * ۳) فقط صدا (اگر دوربینی وجود نداشته باشد)
 */
async function openVisitMedia(prefs: VisitDevicePrefs, audioOnly = false): Promise<OpenedMedia> {
  const relaxedPrefs: VisitDevicePrefs = { ...prefs, micId: "", camId: "" };
  const attempts: { prefs: VisitDevicePrefs; constraints: MediaStreamConstraints; video: boolean }[] = [];
  if (!audioOnly) {
    attempts.push({ prefs, constraints: buildMediaConstraints(prefs), video: true });
    if (relaxedPrefs.micId !== prefs.micId || relaxedPrefs.camId !== prefs.camId) {
      attempts.push({ prefs: relaxedPrefs, constraints: buildMediaConstraints(relaxedPrefs), video: true });
    }
  }
  attempts.push({ prefs: relaxedPrefs, constraints: buildAudioOnlyConstraints(relaxedPrefs), video: false });

  let lastError: unknown = null;
  for (const attempt of attempts) {
    try {
      const stream = await navigator.mediaDevices.getUserMedia(attempt.constraints);
      const relaxed = attempt.prefs.micId !== prefs.micId || attempt.prefs.camId !== prefs.camId;
      return { stream, prefs: attempt.prefs, video: attempt.video, relaxed };
    } catch (error) {
      lastError = error;
      const name = mediaErrorName(error);
      // خطای مجوز یا نبود کل دستگاه‌ها را تکرار نمی‌کنیم؛ فقط نبود/اشغال بودن دستگاه.
      if (!isMissingDeviceError(error) && name !== "NotReadableError") break;
    }
  }
  throw lastError ?? new Error("media-unavailable");
}

/** پیام‌های چت که لینک تست دارند قابل کلیک می‌شوند */
const FILE_RE = /^\[\[file:([a-z0-9]+)\|([a-z/]+)\|(.+)\]\]$/;

function ChatBody({ text }: { text: string }) {
  const file = FILE_RE.exec(text);
  if (file) {
    const [, id, mime, name] = file;
    const href = `/api/files/${id}`;
    return mime.startsWith("image/") ? (
      <a href={href} target="_blank" rel="noopener" className="block">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={href} alt={name} className="max-h-48 rounded-lg" />
      </a>
    ) : (
      <a href={href} target="_blank" rel="noopener" className="font-bold underline" dir="auto">
        📎 {name}
      </a>
    );
  }
  const parts = text.split(/(\/tests\/[a-z0-9-]+)/g);
  return (
    <>
      {parts.map((p, i) =>
        /^\/tests\/[a-z0-9-]+$/.test(p) ? (
          <Link key={i} href={p} target="_blank" className="font-bold underline">
            باز کردن تست
          </Link>
        ) : (
          <span key={i}>{p}</span>
        ),
      )}
    </>
  );
}

export default function VisitRoom(props: Props) {
  const { appointmentId, role, otherName, iceServers, hasTurn, tests } = props;
  const isClinician = role === "clinician";

  const [joined, setJoined] = useState(false);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [audioOnly, setAudioOnly] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [lowBandwidth, setLowBandwidth] = useState(false);
  const [conn, setConn] = useState<Conn>("waiting");
  const [otherOnline, setOtherOnline] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [note, setNote] = useState("");
  const [noteSaved, setNoteSaved] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [now, setNow] = useState(() => Date.now());
  const [stats, setStats] = useState<Stats | null>(null);
  const [unread, setUnread] = useState(0);
  const [tab, setTab] = useState<"chat" | "note">("chat");
  const [prefs, setPrefs] = useState<VisitDevicePrefs>({ ...EMPTY_DEVICE_PREFS });
  const [devices, setDevices] = useState<{ mics: MediaDeviceInfo[]; cams: MediaDeviceInfo[]; speakers: MediaDeviceInfo[] }>({
    mics: [],
    cams: [],
    speakers: [],
  });
  const [micLevel, setMicLevel] = useState(0);
  const [switching, setSwitching] = useState(false);
  const [canPickSpeaker, setCanPickSpeaker] = useState(false);

  const localVideo = useRef<HTMLVideoElement>(null);
  const remoteVideo = useRef<HTMLVideoElement>(null);
  const localStream = useRef<MediaStream | null>(null);
  const screenTrack = useRef<MediaStreamTrack | null>(null);
  const pc = useRef<RTCPeerConnection | null>(null);
  /** شناسه‌ی نسخه‌ی فعلی اتصال (هر offer یک شناسه‌ی تازه دارد) */
  const pcId = useRef<string | null>(null);
  const pendingIce = useRef<RTCIceCandidateInit[]>([]);
  /** کاندیدهایی که پیش از رسیدن offer همان نسخه رسیده‌اند. */
  const earlyIce = useRef(new Map<string, RTCIceCandidateInit[]>());
  const mySession = useRef(rid());
  const otherSession = useRef<string | null>(null);
  const seen = useRef(new Set<string>());
  const since = useRef(props.serverNow);
  const msgSince = useRef(new Date(0).toISOString());
  const ended = useRef(false);
  const chatBox = useRef<HTMLDivElement>(null);
  const tabRef = useRef(tab);
  tabRef.current = tab;
  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;
  const audioOnlyRef = useRef(audioOnly);
  audioOnlyRef.current = audioOnly;
  const audioCtx = useRef<AudioContext | null>(null);
  const meterRaf = useRef<number | null>(null);
  /** زمان آخرین offer برای جلوگیری از حلقه‌ی اتصال دوباره */
  const lastOfferAt = useRef(0);
  /** زمان ورود به وضعیت اتصال فعلی برای watchdog */
  const connSince = useRef(Date.now());

  const post = useCallback(
    (body: object) =>
      fetch(`/api/visit/${appointmentId}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      }).catch(() => null),
    [appointmentId],
  );
  const signal = useCallback((kind: string, payload: object) => post({ type: "signal", kind, payload: JSON.stringify(payload) }), [post]);

  // ساعت جلسه
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  // ───────────── دستگاه‌ها و پیش‌نمایش ─────────────
  const stopMeter = useCallback(() => {
    if (meterRaf.current !== null) cancelAnimationFrame(meterRaf.current);
    meterRaf.current = null;
    const ctx = audioCtx.current;
    audioCtx.current = null;
    void ctx?.close().catch(() => {});
    setMicLevel(0);
  }, []);

  const startMeter = useCallback(
    (stream: MediaStream) => {
      stopMeter();
      if (!stream.getAudioTracks().length || typeof AudioContext === "undefined") return;
      try {
        const ctx = new AudioContext();
        audioCtx.current = ctx;
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 512;
        analyser.smoothingTimeConstant = 0.6;
        source.connect(analyser);
        const data = new Uint8Array(analyser.fftSize);
        let last = 0;
        const tick = (time: number) => {
          if (time - last >= 120) {
            last = time;
            analyser.getByteTimeDomainData(data);
            let peak = 0;
            for (const value of data) {
              const delta = Math.abs(value - 128);
              if (delta > peak) peak = delta;
            }
            setMicLevel(Math.min(100, Math.round((peak / 128) * 100)));
          }
          meterRaf.current = requestAnimationFrame(tick);
        };
        meterRaf.current = requestAnimationFrame(tick);
        void ctx.resume().catch(() => {});
      } catch {
        // نمایش سطح صدا اختیاری است؛ نبود AudioContext مانع جلسه نمی‌شود.
      }
    },
    [stopMeter],
  );

  const refreshDevices = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      const list = await navigator.mediaDevices.enumerateDevices();
      setDevices({
        mics: list.filter((device) => device.kind === "audioinput"),
        cams: list.filter((device) => device.kind === "videoinput"),
        speakers: list.filter((device) => device.kind === "audiooutput"),
      });
      setCanPickSpeaker(typeof HTMLMediaElement !== "undefined" && "setSinkId" in HTMLMediaElement.prototype);
    } catch {
      // فهرست دستگاه‌ها اجباری نیست؛ پیش‌فرض مرورگر استفاده می‌شود.
    }
  }, []);

  const applySpeaker = useCallback(async (id: string) => {
    const element = remoteVideo.current;
    if (!element || typeof element.setSinkId !== "function") return;
    try {
      await element.setSinkId(id);
    } catch {
      // مرورگر از انتخاب خروجی صدا پشتیبانی نمی‌کند یا دستگاه ناپدید شده است.
    }
  }, []);

  const persistPrefs = useCallback((next: VisitDevicePrefs) => {
    try {
      window.localStorage.setItem(VISIT_DEVICE_STORAGE_KEY, serializeDevicePrefs(next));
    } catch {
      // حالت خصوصی مرورگر ممکن است localStorage را مسدود کند.
    }
  }, []);

  const replaceStream = useCallback(
    async (next: VisitDevicePrefs, forceAudioOnly = audioOnlyRef.current) => {
      setSwitching(true);
      setMediaError(null);
      try {
        const opened = await openVisitMedia(next, forceAudioOnly);
        localStream.current?.getTracks().forEach((track) => track.stop());
        localStream.current = opened.stream;
        setPrefs(opened.prefs);
        persistPrefs(opened.prefs);

        // اگر پیش از تغییر دستگاه وارد جلسه شده‌ایم، فرستنده‌ها را جایگزین می‌کنیم.
        if (pc.current) {
          for (const sender of pc.current.getSenders()) {
            const kind = sender.track?.kind;
            if (kind === "audio") {
              const track = opened.stream.getAudioTracks()[0];
              if (track) await sender.replaceTrack(track).catch(() => {});
            } else if (kind === "video" && !screenTrack.current) {
              const track = opened.stream.getVideoTracks()[0];
              if (track) await sender.replaceTrack(track).catch(() => {});
            }
          }
        }

        if (localVideo.current) localVideo.current.srcObject = opened.stream;
        startMeter(opened.stream);
        opened.stream.getAudioTracks().forEach((track) => (track.enabled = micOn));
        opened.stream.getVideoTracks().forEach((track) => (track.enabled = true));
        setCamOn(opened.video && opened.stream.getVideoTracks().length > 0);
        setMicOn(opened.stream.getAudioTracks().length > 0 ? micOn : false);
        if (!opened.video) {
          if (!forceAudioOnly) setMediaError("دوربین در دسترس نیست؛ جلسه به‌صورت صوتی برگزار می‌شود.");
        } else if (opened.relaxed) {
          setMediaError("دستگاه انتخاب‌شده در دسترس نبود؛ دستگاه پیش‌فرض استفاده شد.");
        }
        await refreshDevices();
      } catch (error) {
        setMediaError(mediaErrorMessage(error));
      } finally {
        setSwitching(false);
      }
    },
    [persistPrefs, refreshDevices, startMeter, micOn],
  );

  // پیش‌نمایش دوربین و میکروفون (اتاق انتظار)
  useEffect(() => {
    let cancelled = false;
    let stored: VisitDevicePrefs = { ...EMPTY_DEVICE_PREFS };
    try {
      stored = parseDevicePrefs(window.localStorage.getItem(VISIT_DEVICE_STORAGE_KEY));
    } catch {
      // دسترسی به localStorage ممکن نیست.
    }
    setPrefs(stored);
    void refreshDevices();

    (async () => {
      try {
        const opened = await openVisitMedia(stored);
        if (cancelled) {
          opened.stream.getTracks().forEach((track) => track.stop());
          return;
        }
        localStream.current = opened.stream;
        setPrefs(opened.prefs);
        if (localVideo.current) localVideo.current.srcObject = opened.stream;
        startMeter(opened.stream);
        setCamOn(opened.video && opened.stream.getVideoTracks().length > 0);
        setMicOn(opened.stream.getAudioTracks().length > 0);
        if (!opened.video) {
          setMediaError("دوربین در دسترس نیست؛ جلسه به‌صورت صوتی برگزار می‌شود.");
        } else if (opened.relaxed) {
          setMediaError("دستگاه انتخاب‌شده در دسترس نبود؛ دستگاه پیش‌فرض استفاده شد.");
        }
        void refreshDevices();
      } catch (error) {
        if (cancelled) return;
        setMicOn(false);
        setCamOn(false);
        setMediaError(mediaErrorMessage(error));
      }
    })();

    return () => {
      cancelled = true;
      stopMeter();
      localStream.current?.getTracks().forEach((track) => track.stop());
      localStream.current = null;
      screenTrack.current?.stop();
      pc.current?.close();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // اگر دستگاه جدیدی وصل/قطع شود، فهرست تازه می‌شود.
  useEffect(() => {
    const media = navigator.mediaDevices;
    if (!media?.addEventListener) return;
    const onChange = () => void refreshDevices();
    media.addEventListener("devicechange", onChange);
    return () => media.removeEventListener("devicechange", onChange);
  }, [refreshDevices]);

  // انتخاب خروجی صدا فقط پس از ورود به جلسه معنا دارد.
  useEffect(() => {
    if (!joined) return;
    const timer = window.setTimeout(() => void applySpeaker(prefsRef.current.speakerId), 60);
    return () => window.clearTimeout(timer);
  }, [joined, prefs.speakerId, applySpeaker]);

  const applyBandwidth = useCallback(async (low: boolean) => {
    const sender = pc.current?.getSenders().find((s) => s.track?.kind === "video");
    if (!sender) return;
    const params = sender.getParameters();
    if (!params.encodings?.length) params.encodings = [{}];
    params.encodings[0].maxBitrate = low ? 150_000 : 1_500_000;
    params.encodings[0].scaleResolutionDownBy = low ? 3 : 1;
    await sender.setParameters(params).catch(() => {});
  }, []);

  const newPeer = useCallback(
    (id: string) => {
      pc.current?.close();
      // کاندیدهای همان نسخه که پیش از offer رسیده‌اند، نگه داشته می‌شوند.
      pendingIce.current = earlyIce.current.get(id) ?? [];
      for (const key of earlyIce.current.keys()) {
        if (key !== id) earlyIce.current.delete(key);
      }
      earlyIce.current.delete(id);
      pcId.current = id;
      const peer = new RTCPeerConnection({ iceServers });
      pc.current = peer;
      const stream = localStream.current;
      if (stream) {
        for (const track of stream.getTracks()) {
          if (track.kind === "video" && screenTrack.current) peer.addTrack(screenTrack.current, stream);
          else peer.addTrack(track, stream);
        }
      }
      // اگر محلی دوربین یا میکروفون نداریم، باز هم دریافت تصویر و صدای طرف مقابل ممکن باشد
      if (!stream?.getAudioTracks().length) peer.addTransceiver("audio", { direction: "recvonly" });
      if (!stream?.getVideoTracks().length) peer.addTransceiver("video", { direction: "recvonly" });

      peer.ontrack = (e) => {
        if (remoteVideo.current && e.streams[0]) {
          remoteVideo.current.srcObject = e.streams[0];
          void applySpeaker(prefsRef.current.speakerId);
        }
      };
      peer.onicecandidate = (e) => {
        if (e.candidate) signal("ice", { pc: id, candidate: e.candidate.toJSON() });
      };
      peer.onconnectionstatechange = () => {
        if (pc.current !== peer || ended.current) return;
        const st = peer.connectionState;
        if (st === "connected") {
          setConn("connected");
          applyBandwidth(lowRef.current);
        } else if (st === "disconnected") {
          setConn("reconnecting");
        } else if (st === "failed") {
          setConn("reconnecting");
          // متخصص اتصال را از نو می‌سازد؛ مراجع درخواست مذاکره‌ی دوباره می‌فرستد.
          if (isClinician && Date.now() - lastOfferAt.current > 4000) {
            setTimeout(() => pc.current === peer && void makeOffer(), 1500);
          } else if (!isClinician) {
            void signal("hello", { session: mySession.current, retry: true });
          }
        }
      };
      peer.oniceconnectionstatechange = () => {
        if (pc.current !== peer || ended.current) return;
        if (peer.iceConnectionState === "failed" && !isClinician) {
          void signal("hello", { session: mySession.current, retry: true });
        }
      };
      return peer;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [iceServers, signal, isClinician, applyBandwidth, applySpeaker],
  );

  const lowRef = useRef(lowBandwidth);
  lowRef.current = lowBandwidth;

  const makeOffer = useCallback(async () => {
    const id = rid();
    const peer = newPeer(id);
    lastOfferAt.current = Date.now();
    setConn("connecting");
    const offer = await peer.createOffer();
    await peer.setLocalDescription(offer);
    signal("offer", { pc: id, sdp: peer.localDescription });
  }, [newPeer, signal]);

  const flushIce = async () => {
    const peer = pc.current;
    if (!peer?.remoteDescription) return;
    for (const c of pendingIce.current.splice(0)) await peer.addIceCandidate(c).catch(() => {});
  };

  const finishSession = useCallback(() => {
    if (ended.current) return;
    ended.current = true;
    setConn("ended");
    pc.current?.close();
    pendingIce.current = [];
    earlyIce.current.clear();
    localStream.current?.getTracks().forEach((track) => track.stop());
    screenTrack.current?.stop();
    stopMeter();
  }, [stopMeter]);

  const handleSignal = useCallback(
    async (s: Signal) => {
      if (ended.current) return;
      let data: {
        pc?: string;
        sdp?: RTCSessionDescriptionInit;
        candidate?: RTCIceCandidateInit;
        session?: string;
        retry?: boolean;
      } = {};
      try {
        data = JSON.parse(s.payload);
      } catch {}
      if (s.kind === "bye") {
        finishSession();
        return;
      }
      if (s.kind === "hello") {
        // ورود تازه‌ی طرف مقابل (یا بارگذاری دوباره‌ی صفحه‌اش): متخصص اتصال تازه پیشنهاد می‌دهد.
        if (data.session && data.session !== otherSession.current) {
          otherSession.current = data.session;
          if (isClinician) await makeOffer();
          return;
        }
        // درخواست بازیابی از طرف مراجع؛ با فاصله‌ی زمانی تا از حلقه جلوگیری شود.
        if (isClinician && data.retry && Date.now() - lastOfferAt.current > 8000) {
          await makeOffer();
        }
        return;
      }
      if (s.kind === "offer" && !isClinician && data.pc && data.sdp) {
        const peer = newPeer(data.pc);
        setConn("connecting");
        await peer.setRemoteDescription(data.sdp);
        await flushIce();
        const answer = await peer.createAnswer();
        await peer.setLocalDescription(answer);
        signal("answer", { pc: data.pc, sdp: peer.localDescription });
        return;
      }
      if (s.kind === "answer" && isClinician && data.pc === pcId.current && data.sdp && pc.current?.signalingState === "have-local-offer") {
        await pc.current.setRemoteDescription(data.sdp);
        await flushIce();
        return;
      }
      if (s.kind === "ice" && data.pc && data.candidate) {
        if (data.pc === pcId.current) {
          pendingIce.current.push(data.candidate);
          await flushIce();
        } else {
          // ممکن است کاندید پیش از offer در صف polling رسیده باشد.
          const list = earlyIce.current.get(data.pc) ?? [];
          if (list.length < 100) list.push(data.candidate);
          earlyIce.current.set(data.pc, list);
        }
      }
    },
    [finishSession, isClinician, makeOffer, newPeer, signal],
  );

  // polling سیگنال‌ها و پیام‌ها
  useEffect(() => {
    if (!joined) return;
    let stop = false;
    let busy = false;
    const tick = async () => {
      if (busy || stop || ended.current) return;
      busy = true;
      try {
        const res = await fetch(`/api/visit/${appointmentId}?since=${encodeURIComponent(since.current)}&msgSince=${encodeURIComponent(msgSince.current)}`, {
          cache: "no-store",
        });
        if (res.ok) {
          const data: { status: string; otherOnline: boolean; signals: Signal[]; messages: ChatMessage[] } = await res.json();
          setOtherOnline(data.otherOnline);
          if (data.status === "COMPLETED" || data.status === "CANCELLED") {
            finishSession();
          }
          for (const s of data.signals) {
            if (seen.current.has(s.id)) continue;
            seen.current.add(s.id);
            since.current = s.at;
            await handleSignal(s);
          }
          const fresh = data.messages.filter((m) => !seen.current.has(m.id));
          if (fresh.length) {
            fresh.forEach((m) => seen.current.add(m.id));
            msgSince.current = fresh[fresh.length - 1].at;
            setMessages((prev) => [...prev, ...fresh]);
            const fromOther = fresh.filter((m) => !m.mine).length;
            if (fromOther && tabRef.current !== "chat") setUnread((u) => u + fromOther);
          }
        }
      } finally {
        busy = false;
      }
    };
    tick();
    const t = setInterval(tick, 1000);
    // اعلام حضور هر ۵ ثانیه
    const hello = () => !ended.current && signal("hello", { session: mySession.current });
    hello();
    const h = setInterval(hello, 5000);
    return () => {
      stop = true;
      clearInterval(t);
      clearInterval(h);
    };
  }, [joined, appointmentId, handleSignal, signal, finishSession]);

  // ثبت زمان ورود به هر وضعیت برای watchdog اتصال.
  useEffect(() => {
    connSince.current = Date.now();
  }, [conn]);

  // اگر اتصال بیش از حد در حالت «در حال اتصال/قطع» بماند، یک‌بار دیگر تلاش می‌شود.
  useEffect(() => {
    if (!joined || conn === "connected" || conn === "ended") return;
    const timer = window.setInterval(() => {
      if (ended.current || !otherOnline) return;
      if (Date.now() - connSince.current < 12_000) return;
      if (Date.now() - lastOfferAt.current < 12_000) return;
      if (isClinician) void makeOffer();
      else void signal("hello", { session: mySession.current, retry: true });
    }, 4_000);
    return () => window.clearInterval(timer);
  }, [joined, conn, otherOnline, isClinician, makeOffer, signal]);

  // آمار اتصال: RTT، افت بسته، لرزش، نرخ بیت و اندازه‌ی تصویر.
  useEffect(() => {
    if (conn !== "connected") {
      setStats(null);
      return;
    }
    let previous: { bytes: number; at: number } | null = null;
    const timer = window.setInterval(async () => {
      const report = await pc.current?.getStats().catch(() => null);
      if (!report) return;
      let rtt: number | undefined;
      let lost = 0;
      let received = 0;
      let jitter = 0;
      let width: number | undefined;
      let height: number | undefined;
      let bytes = 0;
      let selectedPair: string | undefined;

      report.forEach((r) => {
        if (r.type === "transport" && typeof r.selectedCandidatePairId === "string") {
          selectedPair = r.selectedCandidatePairId;
        }
      });
      report.forEach((r) => {
        if (
          r.type === "candidate-pair" &&
          r.currentRoundTripTime != null &&
          (r.id === selectedPair || r.selected === true)
        ) {
          rtt = r.currentRoundTripTime * 1000;
        }
        if (r.type === "inbound-rtp") {
          lost += r.packetsLost ?? 0;
          received += r.packetsReceived ?? 0;
          if (r.kind === "audio" || r.kind === "video") {
            jitter = Math.max(jitter, (r.jitter ?? 0) * 1000);
          }
          if (r.kind === "video") {
            if (typeof r.frameWidth === "number") width = r.frameWidth;
            if (typeof r.frameHeight === "number") height = r.frameHeight;
          }
        }
        if ((r.type === "inbound-rtp" || r.type === "outbound-rtp") && r.kind === "video") {
          const value = r.type === "outbound-rtp" ? r.bytesSent : r.bytesReceived;
          if (typeof value === "number") bytes = Math.max(bytes, value);
        }
      });

      const at = performance.now();
      let kbps: number | undefined;
      if (previous && at > previous.at && bytes >= previous.bytes) {
        kbps = ((bytes - previous.bytes) * 8) / (at - previous.at);
      }
      previous = { bytes, at };
      setStats({
        rtt,
        loss: received + lost ? (lost / (received + lost)) * 100 : 0,
        jitter: jitter || undefined,
        kbps,
        width,
        height,
      });
    }, 3000);
    return () => window.clearInterval(timer);
  }, [conn]);

  useEffect(() => {
    chatBox.current?.scrollTo({ top: chatBox.current.scrollHeight });
  }, [messages, tab]);

  useEffect(() => {
    applyBandwidth(lowBandwidth);
  }, [lowBandwidth, applyBandwidth]);

  const toggleMic = () => {
    const tracks = localStream.current?.getAudioTracks() ?? [];
    if (!tracks.length) return;
    const next = !micOn;
    tracks.forEach((t) => (t.enabled = next));
    setMicOn(next);
  };
  const toggleCam = () => {
    const tracks = localStream.current?.getVideoTracks() ?? [];
    if (!tracks.length) return;
    const next = !camOn;
    tracks.forEach((t) => (t.enabled = next));
    setCamOn(next);
  };

  const chooseDevice = async (kind: "micId" | "camId", id: string) => {
    if (switching) return;
    await replaceStream({ ...prefsRef.current, [kind]: id });
  };

  const chooseSpeaker = (id: string) => {
    const next = { ...prefsRef.current, speakerId: id };
    setPrefs(next);
    persistPrefs(next);
    void applySpeaker(id);
  };

  const retryConnection = () => {
    if (ended.current) return;
    if (isClinician) void makeOffer();
    else void signal("hello", { session: mySession.current, retry: true });
  };

  const stopShare = useCallback(async () => {
    screenTrack.current?.stop();
    screenTrack.current = null;
    setSharing(false);
    const cam = localStream.current?.getVideoTracks()[0] ?? null;
    const sender = pc.current?.getSenders().find((s) => s.track?.kind === "video" || (!s.track && cam));
    await sender?.replaceTrack(cam).catch(() => {});
    if (localVideo.current) localVideo.current.srcObject = localStream.current;
  }, []);

  const toggleShare = async () => {
    if (sharing) return stopShare();
    try {
      const display = await navigator.mediaDevices.getDisplayMedia({ video: true });
      const track = display.getVideoTracks()[0];
      screenTrack.current = track;
      track.onended = () => stopShare();
      const sender = pc.current?.getSenders().find((s) => s.track?.kind === "video");
      if (sender) await sender.replaceTrack(track);
      else if (isClinician && pc.current) await makeOffer();
      if (localVideo.current) localVideo.current.srcObject = display;
      setSharing(true);
    } catch {}
  };

  const sendMessage = async (text: string) => {
    const body = text.trim();
    if (!body) return;
    setDraft("");
    await post({ type: "message", body });
  };

  const saveNote = async () => {
    if (!note.trim()) return;
    setNoteSaved("saving");
    const r = await saveVisitNote(appointmentId, note);
    setNoteSaved(r.ok ? "saved" : "error");
    if (r.ok) setNote("");
  };

  const start = new Date(props.startsAt).getTime();
  const end = new Date(props.endsAt).getTime();
  const elapsed = (now - start) / 1000;
  const remaining = (end - now) / 1000;

  /** ورود به جلسه؛ در حالت صوتی، رسانه از ابتدا فقط صدا گرفته می‌شود. */
  const joinVisit = async (audio: boolean) => {
    if (switching) return;
    if (audio) {
      setAudioOnly(true);
      await replaceStream(prefsRef.current, true);
    } else {
      setAudioOnly(false);
    }
    setJoined(true);
  };

  // ───────────── اتاق انتظار ─────────────
  if (!joined) {
    return (
      <div className="mx-auto grid max-w-5xl gap-6 lg:grid-cols-[1.15fr_1fr]">
        <div className="space-y-3">
          <div className="relative aspect-video overflow-hidden rounded-3xl bg-slate-900">
            <video ref={localVideo} autoPlay playsInline muted className="h-full w-full -scale-x-100 object-cover" />
            {!camOn && <div className="absolute inset-0 grid place-items-center text-sm text-slate-300">دوربین خاموش است</div>}
            <div className="absolute inset-x-0 bottom-3 flex justify-center gap-2">
              <button onClick={toggleMic} className={`rounded-full px-4 py-2 text-sm ${micOn ? "bg-white/90 text-slate-800" : "bg-rose-600 text-white"}`}>
                {micOn ? "🎙 میکروفون روشن" : "🔇 میکروفون خاموش"}
              </button>
              <button onClick={toggleCam} className={`rounded-full px-4 py-2 text-sm ${camOn ? "bg-white/90 text-slate-800" : "bg-rose-600 text-white"}`}>
                {camOn ? "📷 دوربین روشن" : "🚫 دوربین خاموش"}
              </button>
            </div>
          </div>

          <section className="rounded-3xl border border-slate-200 bg-white p-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-800">دستگاه‌ها</h2>
              {switching ? <span className="text-xs text-slate-400">در حال تغییر…</span> : null}
            </div>

            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="visit-mic" className="text-xs font-bold text-slate-600">
                  میکروفون
                </label>
                <select
                  id="visit-mic"
                  value={prefs.micId}
                  onChange={(event) => void chooseDevice("micId", event.target.value)}
                  disabled={switching}
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-brand-500 disabled:opacity-60"
                >
                  <option value="">میکروفون پیش‌فرض</option>
                  {devices.mics.map((device, index) => (
                    <option key={device.deviceId || `mic-${index}`} value={device.deviceId}>
                      {deviceLabel(device, index, "میکروفون")}
                    </option>
                  ))}
                </select>
                <div
                  role="meter"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={micLevel}
                  aria-label="سطح صدای میکروفون"
                  className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100"
                >
                  <div
                    className={`h-full rounded-full transition-all ${micLevel > 5 ? "bg-emerald-500" : "bg-slate-300"}`}
                    style={{ width: `${Math.max(3, micLevel)}%` }}
                  />
                </div>
                <p className="mt-1 text-[11px] leading-5 text-slate-500">
                  {!micOn
                    ? "میکروفون خاموش است."
                    : micLevel > 5
                      ? "صدا دریافت می‌شود."
                      : "چند کلمه صحبت کنید تا میکروفون آزمایش شود."}
                </p>
              </div>

              <div>
                <label htmlFor="visit-cam" className="text-xs font-bold text-slate-600">
                  دوربین
                </label>
                <select
                  id="visit-cam"
                  value={prefs.camId}
                  onChange={(event) => void chooseDevice("camId", event.target.value)}
                  disabled={switching}
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-brand-500 disabled:opacity-60"
                >
                  <option value="">دوربین پیش‌فرض</option>
                  {devices.cams.map((device, index) => (
                    <option key={device.deviceId || `cam-${index}`} value={device.deviceId}>
                      {deviceLabel(device, index, "دوربین")}
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-[11px] leading-5 text-slate-500">
                  {camOn ? "تصویر در پیش‌نمایش دیده می‌شود." : "دوربین خاموش است."}
                </p>
              </div>

              {canPickSpeaker && devices.speakers.length > 0 ? (
                <div className="sm:col-span-2">
                  <label htmlFor="visit-speaker" className="text-xs font-bold text-slate-600">
                    خروجی صدا
                  </label>
                  <select
                    id="visit-speaker"
                    value={prefs.speakerId}
                    onChange={(event) => chooseSpeaker(event.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-brand-500"
                  >
                    <option value="">خروجی پیش‌فرض</option>
                    {devices.speakers.map((device, index) => (
                      <option key={device.deviceId || `speaker-${index}`} value={device.deviceId}>
                        {deviceLabel(device, index, "خروجی")}
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}
            </div>
          </section>
        </div>

        <div className="rounded-3xl border border-slate-200 bg-white p-6">
          <p className="text-sm text-slate-500">اتاق انتظار</p>
          <h1 className="mt-1 text-xl font-extrabold">ویزیت با {otherName}</h1>
          <p className="mt-3 text-sm leading-7 text-slate-600">
            {remaining <= 0
              ? "زمان جلسه گذشته است."
              : elapsed < 0
                ? `جلسه ${mmss(-elapsed)} دیگر شروع می‌شود.`
                : "جلسه شروع شده است."}
          </p>
          {mediaError && <p className="mt-3 rounded-xl bg-amber-50 p-3 text-xs leading-6 text-amber-800">{mediaError}</p>}
          {isClinician && !hasTurn && (
            <p className="mt-3 rounded-xl bg-slate-50 p-3 text-xs leading-6 text-slate-500">
              سرور TURN تنظیم نشده است؛ در برخی شبکه‌های محدود (مثلاً بعضی اپراتورهای موبایل) ممکن است
              اتصال برقرار نشود.
            </p>
          )}
          <ul className="mt-4 space-y-1 text-xs leading-6 text-slate-500">
            <li>• در جای آرام و خصوصی بنشینید و از هدفون استفاده کنید.</li>
            <li>• اگر اینترنت ضعیف است، داخل جلسه «حالت اینترنت ضعیف» را روشن کنید.</li>
            <li>• جلسه ضبط نمی‌شود.</li>
          </ul>
          <div className="mt-4 rounded-xl bg-brand-50/70 p-3 text-xs leading-6 text-brand-800">
            این جلسه هم به‌صورت <strong>ویدیویی</strong> و هم <strong>فقط صوتی</strong> برگزار می‌شود. اگر دوربین یا اینترنت مناسب
            ندارید، با تماس صوتی وارد شوید.
          </div>
          <button
            onClick={() => void joinVisit(false)}
            disabled={switching}
            className="mt-4 w-full rounded-xl bg-emerald-600 py-3 font-bold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            🎥 ورود به جلسه (ویدیویی)
          </button>
          <button
            onClick={() => void joinVisit(true)}
            disabled={switching}
            className="mt-2 w-full rounded-xl border border-emerald-300 bg-white py-3 font-bold text-emerald-700 hover:bg-emerald-50 disabled:cursor-not-allowed disabled:opacity-60"
          >
            🎙 ورود با تماس صوتی
          </button>
          {switching && <p className="mt-2 text-center text-xs text-slate-400">در حال آماده‌سازی رسانه…</p>}
        </div>
      </div>
    );
  }

  // ───────────── پایان جلسه ─────────────
  if (conn === "ended") {
    return (
      <div className="mx-auto max-w-lg rounded-3xl border border-slate-200 bg-white p-8 text-center">
        <p className="text-4xl">🌿</p>
        <h1 className="mt-3 text-xl font-extrabold">جلسه پایان یافت</h1>
        <p className="mt-2 text-sm leading-7 text-slate-600">از اینکه وقت گذاشتید سپاسگزاریم.</p>
        <Link href={isClinician ? "/panel/appointments" : "/appointments"} className="mt-5 inline-block rounded-xl bg-brand-600 px-5 py-2 text-white">
          بازگشت به نوبت‌ها
        </Link>
      </div>
    );
  }

  const st = CONN_LABEL[conn === "waiting" && otherOnline ? "connecting" : conn];
  const q = stats ? qualityOf(stats) : "good";

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_22rem]">
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`rounded-full px-3 py-1 text-xs font-medium ${st.style}`} data-testid="conn">
              {st.text}
            </span>
            {audioOnly && (
              <span className="rounded-full bg-calm-50 px-3 py-1 text-xs font-medium text-calm-700" data-testid="audio-only">
                🎙 تماس صوتی
              </span>
            )}
            {stats && conn === "connected" && (
              <span className={`text-xs ${q === "poor" ? "text-rose-600" : q === "fair" ? "text-amber-600" : "text-emerald-700"}`}>
                کیفیت {QUALITY_LABEL[q]}
                {stats.rtt != null && ` · ${fa(Math.round(stats.rtt))}ms`}
                {stats.loss != null && stats.loss >= 0.1 && ` · ${fa(Math.round(stats.loss * 10) / 10)}٪ افت`}
                {stats.kbps != null && stats.kbps > 0 && ` · ${fa(Math.round(stats.kbps))}kbps`}
                {stats.width && stats.height ? ` · ${fa(stats.width)}×${fa(stats.height)}` : ""}
              </span>
            )}
            {conn === "reconnecting" && (
              <button
                onClick={retryConnection}
                className="rounded-full border border-orange-300 px-3 py-1 text-xs text-orange-700 hover:bg-orange-50"
              >
                تلاش دوباره
              </button>
            )}
          </div>
          <span className="font-mono text-slate-600" dir="ltr">
            {elapsed >= 0 ? mmss(elapsed) : `-${mmss(-elapsed)}`}
            {remaining > 0 && remaining < 5 * 60 && <span className="ms-2 text-orange-600">({mmss(remaining)} مانده)</span>}
          </span>
        </div>

        <div className="relative aspect-video overflow-hidden rounded-3xl bg-slate-900">
          <video ref={remoteVideo} autoPlay playsInline className="h-full w-full object-contain" data-testid="remote" />
          {conn !== "connected" && (
            <div className="absolute inset-0 grid place-items-center p-6 text-center text-slate-200">
              <div>
                <p className="text-lg font-bold">{otherName}</p>
                <p className="mt-2 text-sm text-slate-400">{otherOnline ? "در حال اتصال…" : "هنوز وارد جلسه نشده است"}</p>
                {conn === "reconnecting" && (
                  <p className="mt-2 text-xs leading-6 text-slate-500">
                    اگر ادامه داشت، «تلاش دوباره» را بزنید یا شبکه‌ی اینترنت را عوض کنید.
                  </p>
                )}
              </div>
            </div>
          )}
          <div className="absolute bottom-3 start-3 w-32 overflow-hidden rounded-2xl border-2 border-white/40 bg-slate-800 shadow-lg sm:w-48">
            <video
              ref={(el) => {
                localVideo.current = el;
                if (el && !el.srcObject) el.srcObject = sharing ? new MediaStream([screenTrack.current!]) : localStream.current;
              }}
              autoPlay
              playsInline
              muted
              className={`aspect-video w-full object-cover ${sharing ? "" : "-scale-x-100"}`}
            />
            {!camOn && !sharing && <div className="absolute inset-0 grid place-items-center text-xs text-slate-300">دوربین خاموش</div>}
          </div>
        </div>

        <div className="flex flex-wrap justify-center gap-2 text-sm">
          <button onClick={toggleMic} className={`rounded-full px-4 py-2 ${micOn ? "bg-white border border-slate-200" : "bg-rose-600 text-white"}`}>
            {micOn ? "🎙 قطع صدا" : "🔇 وصل صدا"}
          </button>
          {audioOnly ? (
            <button
              onClick={() => {
                setAudioOnly(false);
                void replaceStream(prefsRef.current, false);
              }}
              className="rounded-full border border-brand-200 bg-white px-4 py-2 text-brand-700 hover:bg-brand-50"
            >
              📷 افزودن تصویر
            </button>
          ) : (
            <button onClick={toggleCam} className={`rounded-full px-4 py-2 ${camOn ? "bg-white border border-slate-200" : "bg-rose-600 text-white"}`}>
              {camOn ? "📷 خاموش کردن دوربین" : "🚫 روشن کردن دوربین"}
            </button>
          )}
          {!audioOnly && typeof navigator !== "undefined" && "getDisplayMedia" in (navigator.mediaDevices ?? {}) && (
            <button onClick={toggleShare} className={`rounded-full px-4 py-2 ${sharing ? "bg-brand-600 text-white" : "bg-white border border-slate-200"}`}>
              {sharing ? "⏹ توقف اشتراک صفحه" : "🖥 اشتراک صفحه"}
            </button>
          )}
          <button
            onClick={() => setLowBandwidth(!lowBandwidth)}
            className={`rounded-full px-4 py-2 ${lowBandwidth ? "bg-amber-500 text-amber-900" : "bg-white border border-slate-200"}`}
          >
            {lowBandwidth ? "📶 حالت اینترنت ضعیف: روشن" : "📶 حالت اینترنت ضعیف"}
          </button>
          {isClinician ? (
            <form
              action={endVisit}
              onSubmit={(e) => {
                if (!confirm("جلسه پایان یابد؟")) e.preventDefault();
              }}
            >
              <input type="hidden" name="appointmentId" value={appointmentId} />
              <button className="rounded-full bg-rose-600 px-5 py-2 font-bold text-white">پایان جلسه</button>
            </form>
          ) : (
            <Link href="/appointments" className="rounded-full bg-rose-600 px-5 py-2 font-bold text-white">
              ترک جلسه
            </Link>
          )}
        </div>
      </section>

      <aside className="flex h-[32rem] flex-col rounded-3xl border border-slate-200 bg-white lg:h-auto lg:max-h-[42rem]">
        <div className="flex border-b border-slate-100 text-sm">
          <button
            onClick={() => {
              setTab("chat");
              setUnread(0);
            }}
            className={`flex-1 py-3 ${tab === "chat" ? "border-b-2 border-brand-600 font-bold text-brand-700" : "text-slate-500"}`}
          >
            گفتگو {unread > 0 && <span className="ms-1 rounded-full bg-rose-500 px-1.5 text-xs text-white">{fa(unread)}</span>}
          </button>
          {isClinician && (
            <button
              onClick={() => setTab("note")}
              className={`flex-1 py-3 ${tab === "note" ? "border-b-2 border-brand-600 font-bold text-brand-700" : "text-slate-500"}`}
            >
              یادداشت و تست
            </button>
          )}
        </div>

        {tab === "chat" ? (
          <>
            <div ref={chatBox} className="flex-1 space-y-2 overflow-y-auto p-4" data-testid="chat">
              {messages.length === 0 && <p className="text-center text-xs text-slate-400">پیامی رد و بدل نشده است.</p>}
              {messages.map((m) => (
                <div key={m.id} className={`flex ${m.mine ? "justify-start" : "justify-end"}`}>
                  <p
                    className={`max-w-[85%] whitespace-pre-line rounded-2xl px-3 py-2 text-sm leading-6 ${
                      m.mine ? "rounded-tr-sm bg-brand-600 text-white" : "rounded-tl-sm bg-surface text-slate-800"
                    }`}
                  >
                    <ChatBody text={m.body} />
                  </p>
                </div>
              ))}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendMessage(draft);
              }}
              className="flex gap-2 border-t border-slate-100 p-3"
            >
              <label title="ارسال تصویر یا PDF" className={`grid w-10 shrink-0 cursor-pointer place-items-center rounded-xl border border-slate-200 text-slate-500 hover:text-brand-600 ${uploading ? "opacity-50" : ""}`}>
                {uploading ? "…" : "📎"}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,application/pdf"
                  className="hidden"
                  data-testid="chat-file"
                  disabled={uploading}
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    e.target.value = "";
                    if (!f) return;
                    setUploading(true);
                    setFileError(null);
                    const fd = new FormData();
                    fd.set("file", f);
                    const r = await sendVisitFile(appointmentId, fd).catch(() => ({ error: "ارسال فایل انجام نشد." }));
                    setUploading(false);
                    if (r.error) setFileError(r.error);
                  }}
                />
              </label>
              <input
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                maxLength={2000}
                placeholder="پیام…"
                className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <button className="rounded-xl bg-brand-600 px-4 text-sm text-white">ارسال</button>
            </form>
            {fileError && <p className="px-3 pb-2 text-xs text-rose-600">{fileError}</p>}
          </>
        ) : (
          <div className="flex-1 space-y-5 overflow-y-auto p-4">
            <div>
              <h3 className="text-sm font-bold">یادداشت جلسه</h3>
              <p className="text-xs text-slate-400">در یادداشت‌های بالینی پرونده ذخیره می‌شود و مراجع آن را نمی‌بیند.</p>
              <textarea
                value={note}
                onChange={(e) => {
                  setNote(e.target.value);
                  setNoteSaved("idle");
                }}
                rows={7}
                className="mt-2 w-full rounded-xl border border-slate-200 p-3 text-sm leading-7"
              />
              <div className="mt-2 flex items-center gap-3">
                <button onClick={saveNote} disabled={noteSaved === "saving"} className="rounded-xl bg-brand-600 px-4 py-2 text-sm text-white">
                  ذخیره‌ی یادداشت
                </button>
                {noteSaved === "saved" && <span className="text-xs text-emerald-700">✓ ذخیره شد</span>}
                {noteSaved === "error" && <span className="text-xs text-rose-700">ذخیره نشد</span>}
              </div>
            </div>
            <div>
              <h3 className="text-sm font-bold">ارسال تست به مراجع</h3>
              <p className="text-xs text-slate-400">لینک تست در گفتگو فرستاده می‌شود و نتیجه در پرونده‌ی مراجع ثبت می‌شود.</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {tests.map((t) => (
                  <button
                    key={t.slug}
                    onClick={() => sendMessage(`لطفاً این تست را انجام دهید: ${t.title} (${t.code}) /tests/${t.slug}`)}
                    className="rounded-full border border-slate-200 px-3 py-1 text-xs hover:border-brand-400 hover:text-brand-700"
                  >
                    {t.code}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}
