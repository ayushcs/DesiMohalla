import {
  onChildAdded,
  onDisconnect,
  push,
  ref,
  remove,
  set,
  type Database
} from "firebase/database";
import type { PlayerEntity } from "../entities/PlayerEntity";

const ROOM_ID = "mohalla-1";
const MAX_HEAR_DISTANCE = 24;
const RTC_CONFIG: RTCConfiguration = {
  iceServers: [{ urls: "stun:stun.l.google.com:19302" }]
};

interface PeerEntry {
  pc: RTCPeerConnection;
  audioEl: HTMLAudioElement;
  gainNode: GainNode | null;
}

interface SignalPayload {
  from: string;
  type: "offer" | "answer" | "candidate";
  sdp?: RTCSessionDescriptionInit;
  candidate?: RTCIceCandidateInit;
}

export class VoiceChatManager {
  private db: Database | null;
  private myId: string;
  private peers = new Map<string, PeerEntry>();
  private localStream: MediaStream | null = null;
  private audioCtx: AudioContext | null = null;
  private speakerEnabled = false;
  private micEnabled = false;
  private listeningStarted = false;

  constructor(db: Database | null, myId: string) {
    this.db = db;
    this.myId = myId;
  }

  isSpeakerEnabled(): boolean {
    return this.speakerEnabled;
  }

  isMicEnabled(): boolean {
    return this.micEnabled;
  }

  dispose(): void {
    this.micEnabled = false;
    this.speakerEnabled = false;
    this.localStream?.getTracks().forEach((t) => t.stop());
    this.localStream = null;
    for (const id of Array.from(this.peers.keys())) {
      this.removePeer(id);
    }
    if (this.audioCtx) {
      this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }
  }

  private ensureAudioContext(): void {
    if (!this.audioCtx) {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.audioCtx = new Ctx();
    }
    if (this.audioCtx.state === "suspended") {
      this.audioCtx.resume().catch(() => {});
    }
  }

  toggleSpeaker(): boolean {
    this.speakerEnabled = !this.speakerEnabled;
    if (this.speakerEnabled) {
      this.ensureAudioContext();
      this.startSignalingListener();
    }
    for (const peer of this.peers.values()) {
      peer.audioEl.muted = !this.speakerEnabled;
      if (this.speakerEnabled) {
        peer.audioEl.play().catch(() => {});
      }
    }
    return this.speakerEnabled;
  }

  async toggleMic(remotePeerIds: string[]): Promise<boolean> {
    if (this.micEnabled) {
      this.micEnabled = false;
      this.localStream?.getTracks().forEach((t) => (t.enabled = false));
      return false;
    }

    try {
      this.ensureAudioContext();
      this.startSignalingListener();
      if (!this.localStream) {
        this.localStream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
          video: false
        });
      } else {
        this.localStream.getTracks().forEach((t) => (t.enabled = true));
      }
      this.micEnabled = true;

      // Initiate WebRTC connections with existing peers
      for (const peerId of remotePeerIds) {
        await this.ensurePeer(peerId, true);
      }
      return true;
    } catch (err) {
      console.warn("Microphone permission denied or unavailable:", err);
      this.micEnabled = false;
      return false;
    }
  }

  private startSignalingListener(): void {
    if (!this.db || this.listeningStarted) return;
    this.listeningStarted = true;

    const inboxRef = ref(this.db, `rooms/${ROOM_ID}/voiceSignal/${this.myId}`);
    onDisconnect(inboxRef).remove();

    onChildAdded(inboxRef, async (snap) => {
      const payload = snap.val() as SignalPayload | null;
      remove(snap.ref).catch(() => {});
      if (!payload || !payload.from || payload.from === this.myId) return;

      const peer = await this.ensurePeer(payload.from, false);
      if (payload.type === "offer" && payload.sdp) {
        await peer.pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
        const answer = await peer.pc.createAnswer();
        await peer.pc.setLocalDescription(answer);
        this.sendSignal(payload.from, {
          from: this.myId,
          type: "answer",
          sdp: answer
        });
      } else if (payload.type === "answer" && payload.sdp) {
        if (peer.pc.signalingState === "have-local-offer") {
          await peer.pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
        }
      } else if (payload.type === "candidate" && payload.candidate) {
        await peer.pc.addIceCandidate(new RTCIceCandidate(payload.candidate)).catch(() => {});
      }
    });
  }

  private sendSignal(toId: string, payload: SignalPayload): void {
    if (!this.db) return;
    const targetRef = push(ref(this.db, `rooms/${ROOM_ID}/voiceSignal/${toId}`));
    set(targetRef, payload).catch(() => {});
  }

  private async ensurePeer(peerId: string, initiator: boolean): Promise<PeerEntry> {
    const existing = this.peers.get(peerId);
    if (existing) {
      if (this.localStream) {
        const senders = existing.pc.getSenders();
        for (const track of this.localStream.getAudioTracks()) {
          if (!senders.some((s) => s.track === track)) {
            existing.pc.addTrack(track, this.localStream);
          }
        }
      }
      return existing;
    }

    const pc = new RTCPeerConnection(RTC_CONFIG);
    const audioEl = new Audio();
    audioEl.autoplay = true;
    audioEl.muted = !this.speakerEnabled;

    const entry: PeerEntry = { pc, audioEl, gainNode: null };
    this.peers.set(peerId, entry);

    if (this.localStream) {
      for (const track of this.localStream.getAudioTracks()) {
        pc.addTrack(track, this.localStream);
      }
    }

    pc.onicecandidate = (ev) => {
      if (ev.candidate) {
        this.sendSignal(peerId, {
          from: this.myId,
          type: "candidate",
          candidate: ev.candidate.toJSON()
        });
      }
    };

    pc.ontrack = (ev) => {
      const stream = ev.streams[0];
      if (!stream) return;
      audioEl.srcObject = stream;
      if (this.speakerEnabled) {
        audioEl.play().catch(() => {});
      }
      if (this.audioCtx) {
        try {
          const src = this.audioCtx.createMediaStreamSource(stream);
          const gain = this.audioCtx.createGain();
          src.connect(gain);
          gain.connect(this.audioCtx.destination);
          entry.gainNode = gain;
          audioEl.muted = true; // Output handled via GainNode
        } catch {
          // Fallback to plain audioEl volume
        }
      }
    };

    if (initiator) {
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      this.sendSignal(peerId, {
        from: this.myId,
        type: "offer",
        sdp: offer
      });
    }

    return entry;
  }

  removePeer(peerId: string): void {
    const entry = this.peers.get(peerId);
    if (!entry) return;
    entry.pc.close();
    entry.audioEl.srcObject = null;
    this.peers.delete(peerId);
  }

  /** Adjusts remote peer volume smoothly based on 3D distance in the Mohalla. */
  updateProximity(localPlayer: PlayerEntity, allPlayers: Map<string, PlayerEntity>): void {
    const myPos = localPlayer.rig.mesh.position;
    for (const [peerId, entry] of this.peers.entries()) {
      const remote = allPlayers.get(peerId);
      if (!remote) continue;

      if (!this.speakerEnabled) {
        if (entry.gainNode) entry.gainNode.gain.value = 0;
        entry.audioEl.volume = 0;
        remote.setSpeaking(false);
        continue;
      }

      const dist = myPos.distanceTo(remote.rig.mesh.position);
      const vol = Math.max(0, Math.min(1, 1 - dist / MAX_HEAR_DISTANCE));
      if (entry.gainNode) {
        entry.gainNode.gain.value = vol;
      } else {
        entry.audioEl.volume = vol;
      }
      remote.setSpeaking(vol > 0.15);
    }
  }
}
