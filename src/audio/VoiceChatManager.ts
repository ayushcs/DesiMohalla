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
  iceServers: [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" }
  ]
};

interface PeerEntry {
  pc: RTCPeerConnection;
  audioEl: HTMLAudioElement;
  pendingCandidates: RTCIceCandidateInit[];
  makingOffer: boolean;
  ignoreOffer: boolean;
}

interface SignalPayload {
  from: string;
  type: "offer" | "answer" | "candidate";
  sdp?: { type: RTCSdpType; sdp?: string };
  candidate?: RTCIceCandidateInit;
}

export class VoiceChatManager {
  private db: Database | null;
  private myId: string;
  private peers = new Map<string, PeerEntry>();
  private localStream: MediaStream | null = null;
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
  }

  toggleSpeaker(): boolean {
    this.speakerEnabled = !this.speakerEnabled;
    if (this.speakerEnabled) {
      this.startSignalingListener();
    }
    for (const peer of this.peers.values()) {
      peer.audioEl.muted = !this.speakerEnabled;
      if (this.speakerEnabled && peer.audioEl.srcObject) {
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

    if (!navigator.mediaDevices?.getUserMedia) {
      console.warn("getUserMedia is not available in this browser/context.");
      return false;
    }

    try {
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

  /** Called when a remote player joins. */
  async connectToPeer(peerId: string): Promise<void> {
    if (!this.micEnabled && !this.speakerEnabled) return;
    this.startSignalingListener();
    if (this.micEnabled) {
      await this.ensurePeer(peerId, true);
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
      const polite = this.myId < payload.from;

      try {
        if (payload.type === "offer" && payload.sdp) {
          const offerCollision = peer.makingOffer || peer.pc.signalingState !== "stable";
          peer.ignoreOffer = !polite && offerCollision;
          if (peer.ignoreOffer) return;

          if (offerCollision) {
            await Promise.all([
              peer.pc.setLocalDescription({ type: "rollback" }),
              peer.pc.setRemoteDescription(new RTCSessionDescription(payload.sdp))
            ]);
          } else {
            await peer.pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
          }

          await this.flushCandidates(peer);
          const answer = await peer.pc.createAnswer();
          await peer.pc.setLocalDescription(answer);
          this.sendSignal(payload.from, {
            from: this.myId,
            type: "answer",
            sdp: { type: answer.type, sdp: answer.sdp }
          });
        } else if (payload.type === "answer" && payload.sdp) {
          if (peer.pc.signalingState === "have-local-offer") {
            await peer.pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
            await this.flushCandidates(peer);
          }
        } else if (payload.type === "candidate" && payload.candidate) {
          if (peer.pc.remoteDescription) {
            await peer.pc.addIceCandidate(new RTCIceCandidate(payload.candidate)).catch(() => {});
          } else {
            peer.pendingCandidates.push(payload.candidate);
          }
        }
      } catch (err) {
        if (!peer.ignoreOffer) {
          console.warn("WebRTC signaling error:", err);
        }
      }
    });
  }

  private async flushCandidates(peer: PeerEntry): Promise<void> {
    while (peer.pendingCandidates.length > 0) {
      const cand = peer.pendingCandidates.shift()!;
      await peer.pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
    }
  }

  private sendSignal(toId: string, payload: SignalPayload): void {
    if (!this.db) return;
    const targetRef = push(ref(this.db, `rooms/${ROOM_ID}/voiceSignal/${toId}`));
    set(targetRef, payload).catch((err) => {
      console.warn("Voice signal write failed:", err);
    });
  }

  private async sendOffer(peerId: string, entry: PeerEntry): Promise<void> {
    if (entry.makingOffer) return;
    try {
      entry.makingOffer = true;
      const offer = await entry.pc.createOffer();
      if (entry.pc.signalingState !== "stable") return;
      await entry.pc.setLocalDescription(offer);
      this.sendSignal(peerId, {
        from: this.myId,
        type: "offer",
        sdp: { type: offer.type, sdp: offer.sdp }
      });
    } catch (err) {
      console.warn("Offer creation failed:", err);
    } finally {
      entry.makingOffer = false;
    }
  }

  private async ensurePeer(peerId: string, initiator: boolean): Promise<PeerEntry> {
    const existing = this.peers.get(peerId);
    if (existing) {
      let addedTrack = false;
      if (this.localStream) {
        const senders = existing.pc.getSenders();
        for (const track of this.localStream.getAudioTracks()) {
          if (!senders.some((s) => s.track === track)) {
            existing.pc.addTrack(track, this.localStream);
            addedTrack = true;
          }
        }
      }
      if (initiator && addedTrack) {
        await this.sendOffer(peerId, existing);
      }
      return existing;
    }

    const pc = new RTCPeerConnection(RTC_CONFIG);
    const audioEl = new Audio();
    audioEl.autoplay = true;
    audioEl.setAttribute("playsinline", "");
    audioEl.muted = !this.speakerEnabled;
    audioEl.style.display = "none";
    document.body.appendChild(audioEl);

    const entry: PeerEntry = {
      pc,
      audioEl,
      pendingCandidates: [],
      makingOffer: false,
      ignoreOffer: false
    };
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

    pc.oniceconnectionstatechange = () => {
      if (pc.iceConnectionState === "failed") {
        pc.restartIce();
        if (this.micEnabled) {
          this.sendOffer(peerId, entry);
        }
      }
    };

    pc.ontrack = (ev) => {
      const stream = ev.streams[0];
      if (!stream) return;
      audioEl.srcObject = stream;
      audioEl.muted = !this.speakerEnabled;
      if (this.speakerEnabled) {
        audioEl.play().catch(() => {});
      }
    };

    if (initiator) {
      await this.sendOffer(peerId, entry);
    }

    return entry;
  }

  removePeer(peerId: string): void {
    const entry = this.peers.get(peerId);
    if (!entry) return;
    entry.pc.close();
    entry.audioEl.srcObject = null;
    entry.audioEl.remove();
    this.peers.delete(peerId);
  }

  /** Adjusts remote peer volume smoothly based on 3D distance in the Mohalla. */
  updateProximity(localPlayer: PlayerEntity, allPlayers: Map<string, PlayerEntity>): void {
    const myPos = localPlayer.rig.mesh.position;
    for (const [peerId, entry] of this.peers.entries()) {
      const remote = allPlayers.get(peerId);
      if (!remote) continue;

      if (!this.speakerEnabled) {
        entry.audioEl.volume = 0;
        remote.setSpeaking(false);
        continue;
      }

      const dist = myPos.distanceTo(remote.rig.mesh.position);
      const vol = Math.max(0, Math.min(1, 1 - dist / MAX_HEAR_DISTANCE));
      entry.audioEl.volume = vol;
      remote.setSpeaking(vol > 0.15);
    }
  }
}
