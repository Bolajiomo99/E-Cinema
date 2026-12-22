"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Avatar from "./Avatar";
import { IconPhone, IconVideo } from "./icons";
import { iceServers, ringer, type Signal } from "./Call";

// Group voice and video calls. Every browser in the call connects straight to every other one
// (a mesh, at most 6 people), so the audio and video never pass through our server; the
// Messages websocket only carries the setup messages, each addressed to one member with "to".

export type GroupSignal = Signal & { group: true; to?: string };
type Phase = "idle" | "incoming" | "live" | "ended";
type Remote = { id: string; name: string; stream: MediaStream | null };
type Link = { pc: RTCPeerConnection; pending: RTCIceCandidateInit[] };

const RING_MS = 45_000;
const MAX_OTHERS = 5;
const ENDED: Record<string, string> = {
  end: "You left the call",
  empty: "Everyone left the call",
  noanswer: "No one joined",
  media: "Allow the microphone (and camera for video) to call",
};

export function useGroupCall(send: (data: object) => void) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [conv, setConv] = useState<{ id: string; name: string; caller?: string } | null>(null);
  const [video, setVideo] = useState(false);
  const [muted, setMuted] = useState(false);
  const [camOff, setCamOff] = useState(false);
  const [reason, setReason] = useState("");
  const [local, setLocal] = useState<MediaStream | null>(null);
  const [remotes, setRemotes] = useState<Remote[]>([]);

  const links = useRef(new Map<string, Link>());
  const stream = useRef<MediaStream | null>(null);
  const convRef = useRef<typeof conv>(null);
  const phaseRef = useRef<Phase>("idle");
  const joined = useRef(false); // someone else has been in the call at least once
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ring = useRef(ringer());
  const names = useRef<(id: string) => string>(() => "A friend");
  useEffect(() => { phaseRef.current = phase; convRef.current = conv; }, [phase, conv]);

  const signal = useCallback((id: string, s: Omit<GroupSignal, "group">) => send({ type: "call", conversationId: id, call: { ...s, group: true } }), [send]);

  const cleanup = useCallback((why: string) => {
    ring.current.stop();
    if (timer.current) clearTimeout(timer.current);
    links.current.forEach((l) => l.pc.close());
    links.current.clear();
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    joined.current = false;
    setLocal(null);
    setRemotes([]);
    setMuted(false);
    setCamOff(false);
    setReason(ENDED[why] ?? ENDED.end);
    setPhase("ended"); phaseRef.current = "ended";
    timer.current = setTimeout(() => { setPhase("idle"); setConv(null); }, 2500);
  }, []);

  const drop = useCallback((id: string) => {
    links.current.get(id)?.pc.close();
    links.current.delete(id);
    setRemotes((r) => r.filter((x) => x.id !== id));
    if (joined.current && links.current.size === 0 && phaseRef.current === "live") cleanup("empty");
  }, [cleanup]);

  const media = async (withVideo: boolean) => {
    const s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true }, video: withVideo ? { width: { ideal: 640 }, height: { ideal: 360 }, facingMode: "user" } : false });
    stream.current = s;
    setLocal(s);
    return s;
  };

  // One connection per other member.
  const link = useCallback(async (id: string) => {
    const c = convRef.current;
    const s = stream.current;
    if (!c || !s) return null;
    const have = links.current.get(id);
    if (have) return have;
    if (links.current.size >= MAX_OTHERS) return null;
    const pc = new RTCPeerConnection({ iceServers: await iceServers() });
    const l: Link = { pc, pending: [] };
    links.current.set(id, l);
    joined.current = true;
    if (timer.current) clearTimeout(timer.current);
    s.getTracks().forEach((t) => pc.addTrack(t, s));
    setRemotes((r) => (r.some((x) => x.id === id) ? r : [...r, { id, name: names.current(id), stream: null }]));
    pc.onicecandidate = (e) => { if (e.candidate) signal(c.id, { kind: "ice", to: id, candidate: e.candidate.toJSON() }); };
    pc.ontrack = (e) => setRemotes((r) => r.map((x) => (x.id === id ? { ...x, stream: e.streams[0] ?? new MediaStream([e.track]) } : x)));
    pc.onconnectionstatechange = () => { if (pc.connectionState === "failed" || pc.connectionState === "closed") drop(id); };
    return l;
  }, [signal, drop]);

  const flush = async (l: Link) => {
    if (!l.pc.remoteDescription) return;
    for (const cand of l.pending.splice(0)) await l.pc.addIceCandidate(cand).catch(() => undefined);
  };

  // Whoever is already in the call sends the offer to whoever arrives.
  const offerTo = useCallback(async (id: string) => {
    const c = convRef.current;
    const l = await link(id);
    if (!c || !l) return;
    const offer = await l.pc.createOffer();
    await l.pc.setLocalDescription(offer);
    signal(c.id, { kind: "offer", to: id, sdp: l.pc.localDescription!.toJSON() });
  }, [link, signal]);

  const start = useCallback(async (id: string, name: string, withVideo: boolean, who: (id: string) => string) => {
    if (phaseRef.current !== "idle" && phaseRef.current !== "ended") return;
    if (timer.current) clearTimeout(timer.current);
    names.current = who;
    const c = { id, name };
    setConv(c); convRef.current = c;
    setVideo(withVideo);
    setPhase("live"); phaseRef.current = "live";
    try {
      await media(withVideo);
    } catch {
      return cleanup("media");
    }
    signal(id, { kind: "ring", video: withVideo });
    timer.current = setTimeout(() => { if (!joined.current && phaseRef.current === "live") { signal(id, { kind: "leave" }); cleanup("noanswer"); } }, RING_MS);
  }, [signal, cleanup]);

  const accept = useCallback(async () => {
    const c = convRef.current;
    if (!c || phaseRef.current !== "incoming") return;
    ring.current.stop();
    if (timer.current) clearTimeout(timer.current);
    try {
      await media(video);
    } catch {
      return cleanup("media");
    }
    setPhase("live"); phaseRef.current = "live";
    signal(c.id, { kind: "join", video });
  }, [video, signal, cleanup]);

  const hangUp = useCallback(() => {
    const c = convRef.current;
    if (!c) return;
    if (phaseRef.current === "live") signal(c.id, { kind: "leave" });
    if (phaseRef.current === "incoming") { ring.current.stop(); if (timer.current) clearTimeout(timer.current); setPhase("idle"); phaseRef.current = "idle"; setConv(null); convRef.current = null; return; }
    cleanup("end");
  }, [signal, cleanup]);

  const onSignal = useCallback(async (id: string, from: string, s: GroupSignal, who: (id: string) => string) => {
    const c = convRef.current;
    const ph = phaseRef.current;
    if (!from) return;
    if (s.kind === "ring" || s.kind === "join") {
      if (ph === "live" && c?.id === id) return offerTo(from); // someone arrived: connect to them
      if (s.kind === "ring" && (ph === "idle" || ph === "ended")) {
        if (timer.current) clearTimeout(timer.current);
        names.current = who;
        const nc = { id, name: who(""), caller: who(from) };
        setConv(nc); convRef.current = nc;
        setVideo(!!s.video);
        setPhase("incoming"); phaseRef.current = "incoming";
        ring.current.start();
        timer.current = setTimeout(() => { if (phaseRef.current === "incoming") { ring.current.stop(); setPhase("idle"); phaseRef.current = "idle"; setConv(null); convRef.current = null; } }, RING_MS);
      }
      return;
    }
    if (!c || c.id !== id || ph !== "live") return;
    switch (s.kind) {
      case "offer": {
        const l = await link(from);
        if (!l || !s.sdp) return;
        await l.pc.setRemoteDescription(s.sdp);
        await flush(l);
        const answer = await l.pc.createAnswer();
        await l.pc.setLocalDescription(answer);
        signal(id, { kind: "answer", to: from, sdp: l.pc.localDescription!.toJSON() });
        break;
      }
      case "answer": {
        const l = links.current.get(from);
        if (l && s.sdp) { await l.pc.setRemoteDescription(s.sdp); await flush(l); }
        break;
      }
      case "ice": {
        const l = links.current.get(from);
        if (!l || !s.candidate) return;
        if (l.pc.remoteDescription) await l.pc.addIceCandidate(s.candidate).catch(() => undefined);
        else l.pending.push(s.candidate);
        break;
      }
      case "leave": case "end":
        drop(from);
        break;
    }
  }, [offerTo, link, signal, drop]);

  // Leaving the page leaves the call.
  useEffect(() => {
    const bye = () => { const c = convRef.current; if (c && phaseRef.current === "live") signal(c.id, { kind: "leave" }); };
    const r = ring.current;
    window.addEventListener("pagehide", bye);
    return () => { window.removeEventListener("pagehide", bye); bye(); r.stop(); };
  }, [signal]);

  const toggleMute = () => { stream.current?.getAudioTracks().forEach((t) => (t.enabled = muted)); setMuted(!muted); };
  const toggleCam = () => { stream.current?.getVideoTracks().forEach((t) => (t.enabled = camOff)); setCamOff(!camOff); };

  return { phase, conv, video, muted, camOff, reason, local, remotes, start, accept, hangUp, onSignal, toggleMute, toggleCam };
}

export type GroupCallState = ReturnType<typeof useGroupCall>;

function Tile({ id, name, stream, video, self, off }: { id: string; name: string; stream: MediaStream | null; video: boolean; self?: boolean; off?: boolean }) {
  const v = useRef<HTMLVideoElement>(null);
  const a = useRef<HTMLAudioElement>(null);
  useEffect(() => { if (v.current) v.current.srcObject = stream; if (a.current) a.current.srcObject = stream; }, [stream, video]);
  const showVideo = video && stream && !off;
  return (
    <div className="gcall-tile">
      {showVideo ? <video ref={v} autoPlay playsInline muted={self} className={self ? "self" : undefined} /> : <Avatar id={id} name={name} size={72} />}
      {!self && !showVideo && <audio ref={a} autoPlay />}
      <span>{self ? "You" : name}{!stream && !self ? " · connecting…" : ""}</span>
    </div>
  );
}

const IconMic = ({ off }: { off: boolean }) => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" />{off && <path d="M4 4l16 16" />}</svg>
);
const IconHang = () => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><path d="M12 9c-2.6 0-5.1.6-7.3 1.8-.7.4-1 1.2-.8 2l.6 2c.2.7 1 1.1 1.7.9l2.6-.8c.6-.2 1-.8.9-1.4l-.2-1.4c1.6-.5 3.4-.5 5 0l-.2 1.4c-.1.6.3 1.2.9 1.4l2.6.8c.7.2 1.5-.2 1.7-.9l.6-2c.2-.8-.1-1.6-.8-2C17.1 9.6 14.6 9 12 9z" /></svg>
);

export function GroupCallOverlay({ call, me }: { call: GroupCallState; me: { id: string; name: string } }) {
  const { phase, conv, video, muted, camOff, reason, local, remotes } = call;
  if (phase === "idle" || !conv) return null;
  return (
    <div className={`call gcall ${phase}`} role="dialog" aria-modal="true" aria-label={`Group call in ${conv.name}`}>
      <div className="call-who">
        <strong>{conv.name}</strong>
        <span aria-live="polite">
          {phase === "incoming" ? `${conv.caller ?? "A friend"} started a ${video ? "video" : "voice"} call`
            : phase === "ended" ? reason
              : remotes.length ? `${remotes.length + 1} in the call` : "Waiting for others to join…"}
        </span>
      </div>
      {phase === "live" && (
        <div className={`gcall-grid n${remotes.length + 1}`}>
          <Tile id={me.id} name={me.name} stream={local} video={video} self off={camOff} />
          {remotes.map((r) => <Tile key={r.id} id={r.id} name={r.name} stream={r.stream} video={video} />)}
        </div>
      )}
      {phase !== "ended" && (
        <div className="call-bar">
          {phase === "incoming" ? (
            <>
              <button type="button" className="call-btn end" onClick={call.hangUp} aria-label="Not now"><IconHang /></button>
              <button type="button" className="call-btn go" onClick={() => void call.accept()} aria-label="Join the call">{video ? <IconVideo /> : <IconPhone />}</button>
            </>
          ) : (
            <>
              <button type="button" className={`call-btn ${muted ? "on" : ""}`} onClick={call.toggleMute} aria-pressed={muted} aria-label={muted ? "Unmute" : "Mute"}><IconMic off={muted} /></button>
              {video && <button type="button" className={`call-btn ${camOff ? "on" : ""}`} onClick={call.toggleCam} aria-pressed={camOff} aria-label={camOff ? "Turn camera on" : "Turn camera off"}><IconVideo /></button>}
              <button type="button" className="call-btn end" onClick={call.hangUp} aria-label="Leave call"><IconHang /></button>
            </>
          )}
        </div>
      )}
      {phase !== "ended" && <p className="call-note">Up to 6 people. Calls go straight between your devices and are encrypted end to end.</p>}
    </div>
  );
}
