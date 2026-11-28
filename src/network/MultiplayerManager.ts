import {
  onChildAdded,
  onChildChanged,
  onChildRemoved,
  onDisconnect,
  onValue,
  ref,
  remove,
  set,
  update,
  type Database,
  type DatabaseReference
} from "firebase/database";
import type { PlayerSyncData } from "../entities/PlayerEntity";

export interface MultiplayerCallbacks {
  onStatusChange: (state: "online" | "offline", label: string) => void;
  onRemoteJoin: (id: string, data: PlayerSyncData) => void;
  onRemoteUpdate: (id: string, data: PlayerSyncData) => void;
  onRemoteLeave: (id: string) => void;
}

const ROOM_ID = "mohalla-1";
const SYNC_INTERVAL_MS = 85;

export class MultiplayerManager {
  private db: Database | null;
  private myId: string;
  private callbacks: MultiplayerCallbacks;
  private myPlayerRef: DatabaseReference | null = null;
  private online = false;
  private lastSyncTime = 0;
  private serverTimeOffset = 0;
  private unsubs: (() => void)[] = [];

  constructor(db: Database | null, myId: string, callbacks: MultiplayerCallbacks) {
    this.db = db;
    this.myId = myId;
    this.callbacks = callbacks;
  }

  getSyncedNowMs(): number {
    return Date.now() + this.serverTimeOffset;
  }

  isOnline(): boolean {
    return this.online;
  }

  connect(initialData: PlayerSyncData): void {
    if (!this.db) {
      this.callbacks.onStatusChange("offline", "Solo Mode (No Firebase)");
      return;
    }

    const db = this.db;
    this.unsubs.push(
      onValue(ref(db, ".info/serverTimeOffset"), (snap) => {
        const val = snap.val();
        if (typeof val === "number") this.serverTimeOffset = val;
      })
    );

    this.unsubs.push(
      onValue(ref(db, ".info/connected"), (snap) => {
        if (snap.val() === true) {
          this.online = true;
          this.callbacks.onStatusChange("online", "Online");

          this.myPlayerRef = ref(db, `rooms/${ROOM_ID}/players/${this.myId}`);
          onDisconnect(this.myPlayerRef).remove();
          set(this.myPlayerRef, {
            name: initialData.name,
            gender: initialData.gender,
            color: initialData.color,
            x: Number(initialData.x.toFixed(2)),
            y: Number(initialData.y.toFixed(2)),
            z: Number(initialData.z.toFixed(2)),
            rotY: Number(initialData.rotY.toFixed(2)),
            walking: false,
            chat: "",
            chatTime: 0,
            lastSeen: Date.now()
          }).catch((err) => {
            console.error("RTDB write error:", err);
            this.callbacks.onStatusChange("offline", "Check RTDB Rules");
          });
        } else {
          this.online = false;
          this.callbacks.onStatusChange("offline", "Connecting...");
        }
      })
    );

    const playersRef = ref(db, `rooms/${ROOM_ID}/players`);
    this.unsubs.push(
      onChildAdded(playersRef, (snap) => {
        const id = snap.key;
        const data = snap.val() as PlayerSyncData | null;
        if (!id || id === this.myId || !data) return;
        this.callbacks.onRemoteJoin(id, data);
      })
    );

    this.unsubs.push(
      onChildChanged(playersRef, (snap) => {
        const id = snap.key;
        const data = snap.val() as PlayerSyncData | null;
        if (!id || id === this.myId || !data) return;
        this.callbacks.onRemoteUpdate(id, data);
      })
    );

    this.unsubs.push(
      onChildRemoved(playersRef, (snap) => {
        const id = snap.key;
        if (!id || id === this.myId) return;
        this.callbacks.onRemoteLeave(id);
      })
    );

    window.addEventListener("beforeunload", () => {
      if (this.myPlayerRef) remove(this.myPlayerRef);
    });
  }

  disconnect(): void {
    this.online = false;
    for (const unsub of this.unsubs) {
      try {
        unsub();
      } catch {
        // ignore
      }
    }
    this.unsubs = [];
    if (this.myPlayerRef) {
      remove(this.myPlayerRef).catch(() => {});
      this.myPlayerRef = null;
    }
  }

  syncState(data: Pick<PlayerSyncData, "x" | "y" | "z" | "rotY" | "walking">, force = false): void {
    if (!this.online || !this.myPlayerRef) return;
    const now = performance.now();
    if (!force && now - this.lastSyncTime < SYNC_INTERVAL_MS) return;
    this.lastSyncTime = now;

    update(this.myPlayerRef, {
      x: Number(data.x.toFixed(2)),
      y: Number(data.y.toFixed(2)),
      z: Number(data.z.toFixed(2)),
      rotY: Number(data.rotY.toFixed(2)),
      walking: data.walking,
      lastSeen: Date.now()
    }).catch(() => {});
  }

  sendChat(text: string, timestamp: number): void {
    if (!this.online || !this.myPlayerRef) return;
    update(this.myPlayerRef, { chat: text, chatTime: timestamp }).catch(() => {});
  }
}
