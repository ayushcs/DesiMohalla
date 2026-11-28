import * as THREE from "three";
import { createAvatarRig, type AvatarGender, type AvatarRig } from "./AvatarFactory";

export interface PlayerSyncData {
  name: string;
  gender: AvatarGender;
  color: string;
  x: number;
  y: number;
  z: number;
  rotY: number;
  walking: boolean;
  chat?: string;
  chatTime?: number;
}

const CHAT_DURATION_MS = 6500;
const tempProj = new THREE.Vector3();

export function lerpAngle(a: number, b: number, t: number): number {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

export class PlayerEntity {
  readonly id: string;
  readonly isLocal: boolean;
  readonly name: string;
  readonly color: string;
  readonly rig: AvatarRig;

  targetX: number;
  targetY: number;
  targetZ: number;
  targetRotY: number;
  walking: boolean;
  velocityY = 0;
  grounded = true;
  private walkCycle = 0;

  private labelWrap: HTMLDivElement;
  private bubbleEl: HTMLDivElement;
  private nameEl: HTMLDivElement;
  private lastChatTime = 0;
  private chatTimer: number | null = null;
  private lastLabelVis = "";
  private lastLabelTx = "";

  constructor(
    id: string,
    data: PlayerSyncData,
    isLocal: boolean,
    scene: THREE.Scene,
    labelsLayer: HTMLElement
  ) {
    this.id = id;
    this.isLocal = isLocal;
    this.name = data.name || "Player";
    this.color = data.color || "#f59e0b";
    this.targetX = data.x || 0;
    this.targetY = data.y || 0;
    this.targetZ = data.z || 0;
    this.targetRotY = data.rotY || 0;
    this.walking = Boolean(data.walking);

    this.rig = createAvatarRig(this.color, data.gender || "male");
    this.rig.mesh.position.set(this.targetX, this.targetY, this.targetZ);
    this.rig.mesh.rotation.y = this.targetRotY;
    scene.add(this.rig.mesh);

    this.labelWrap = document.createElement("div");
    this.labelWrap.className = "player-label-wrap";

    this.bubbleEl = document.createElement("div");
    this.bubbleEl.className = "chat-bubble hidden";

    this.nameEl = document.createElement("div");
    this.nameEl.className = "name-tag" + (isLocal ? " is-me" : "");
    this.nameEl.textContent = this.name;

    this.labelWrap.appendChild(this.bubbleEl);
    this.labelWrap.appendChild(this.nameEl);
    labelsLayer.appendChild(this.labelWrap);

    if (data.chat && data.chatTime) {
      this.showChatBubble(data.chat, data.chatTime);
    }
  }

  setSpeaking(speaking: boolean): void {
    this.nameEl.classList.toggle("is-speaking", speaking);
  }

  showChatBubble(text: string, timestamp: number): void {
    if (!text || !timestamp || timestamp <= this.lastChatTime) return;
    if (Date.now() - timestamp > CHAT_DURATION_MS + 4000) return;

    this.lastChatTime = timestamp;
    this.bubbleEl.textContent = text;
    this.bubbleEl.classList.remove("hidden");
    this.bubbleEl.style.animation = "none";
    void this.bubbleEl.offsetWidth;
    this.bubbleEl.style.animation = "";

    if (this.chatTimer) window.clearTimeout(this.chatTimer);
    this.chatTimer = window.setTimeout(() => {
      this.bubbleEl.classList.add("hidden");
    }, CHAT_DURATION_MS);
  }

  updateAnimation(dt: number): void {
    if (!this.isLocal) {
      const pos = this.rig.mesh.position;
      const alpha = Math.min(1, dt * 11);
      pos.x += (this.targetX - pos.x) * alpha;
      pos.y += (this.targetY - pos.y) * alpha;
      pos.z += (this.targetZ - pos.z) * alpha;
      this.rig.mesh.rotation.y = lerpAngle(
        this.rig.mesh.rotation.y,
        this.targetRotY,
        Math.min(1, dt * 12)
      );
    }

    const av = this.rig;
    if (av.mixer) {
      av.mixer.update(dt);
      if (av.walkAction && av.idleAction) {
        if (this.walking) {
          if (!av.walkAction.isRunning()) {
            av.idleAction.fadeOut(0.18);
            av.walkAction.reset().fadeIn(0.18).play();
          }
        } else if (!av.idleAction.isRunning()) {
          av.walkAction.fadeOut(0.18);
          av.idleAction.reset().fadeIn(0.18).play();
        }
      } else if (av.walkAction) {
        av.walkAction.paused = !this.walking;
      }
      return;
    }

    if (av.limbs) {
      if (this.walking) {
        this.walkCycle += dt * 10;
        const swing = Math.sin(this.walkCycle) * 0.65;
        av.limbs.leftLeg.rotation.x = swing;
        av.limbs.rightLeg.rotation.x = -swing;
        av.limbs.leftArm.rotation.x = -swing * 0.75;
        av.limbs.rightArm.rotation.x = swing * 0.75;
      } else {
        av.limbs.leftLeg.rotation.x *= 0.82;
        av.limbs.rightLeg.rotation.x *= 0.82;
        av.limbs.leftArm.rotation.x *= 0.82;
        av.limbs.rightArm.rotation.x *= 0.82;
      }
    }
  }

  updateLabel(camera: THREE.Camera, viewWidth: number, viewHeight: number): void {
    tempProj.copy(this.rig.mesh.position);
    tempProj.y += this.rig.labelHeight;
    tempProj.project(camera);

    if (tempProj.z > 1) {
      if (this.lastLabelVis !== "none") {
        this.labelWrap.style.display = "none";
        this.lastLabelVis = "none";
      }
      return;
    }

    const x = Math.round((tempProj.x * 0.5 + 0.5) * viewWidth);
    const y = Math.round((-tempProj.y * 0.5 + 0.5) * viewHeight);
    if (this.lastLabelVis !== "flex") {
      this.labelWrap.style.display = "flex";
      this.lastLabelVis = "flex";
    }
    const tx = `translate(-50%, -100%) translate(${x}px, ${y}px)`;
    if (this.lastLabelTx !== tx) {
      this.labelWrap.style.transform = tx;
      this.lastLabelTx = tx;
    }
  }

  dispose(scene: THREE.Scene): void {
    scene.remove(this.rig.mesh);
    this.labelWrap.remove();
    if (this.chatTimer) window.clearTimeout(this.chatTimer);
  }
}
