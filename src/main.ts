import "./style.css";
import * as THREE from "three";
import { ensureAnonymousUser, initFirebase } from "./config/firebase";
import { CollisionWorld } from "./world/Collision";
import { buildMohallaWorld } from "./world/MohallaWorld";
import { NpcManager } from "./world/NpcManager";
import { preloadAvatarModel, type AvatarGender } from "./entities/AvatarFactory";
import { lerpAngle, PlayerEntity, type PlayerSyncData } from "./entities/PlayerEntity";
import { InputManager } from "./controls/InputManager";
import { MultiplayerManager } from "./network/MultiplayerManager";
import { VoiceChatManager } from "./audio/VoiceChatManager";
import { AmbientAudio } from "./audio/AmbientAudio";

const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || window.innerWidth < 768;

// DOM References
const canvasContainer = document.getElementById("canvas-container")!;
const labelsLayer = document.getElementById("labels-layer")!;
const joinOverlay = document.getElementById("join-overlay")!;
const nameInput = document.getElementById("player-name") as HTMLInputElement;
const btnMale = document.getElementById("btn-male") as HTMLButtonElement;
const btnFemale = document.getElementById("btn-female") as HTMLButtonElement;
const colorDots = document.querySelectorAll<HTMLButtonElement>(".color-dot");
const btnEnter = document.getElementById("btn-enter") as HTMLButtonElement;
const joinError = document.getElementById("join-error")!;

const hud = document.getElementById("hud")!;
const statusPill = document.getElementById("connection-status")!;
const statusText = document.getElementById("status-text")!;
const onlineCountEl = document.getElementById("online-count")!;
const btnSpeaker = document.getElementById("btn-speaker") as HTMLButtonElement;
const btnMic = document.getElementById("btn-mic") as HTMLButtonElement;
const btnDayNight = document.getElementById("btn-day-night") as HTMLButtonElement;
const btnFullscreen = document.getElementById("btn-fullscreen") as HTMLButtonElement;
const btnExit = document.getElementById("btn-exit") as HTMLButtonElement;
const minimapCanvas = document.getElementById("minimap") as HTMLCanvasElement;
const minimapCtx = minimapCanvas.getContext("2d")!;

const chatForm = document.getElementById("chat-form") as HTMLFormElement;
const chatInput = document.getElementById("chat-input") as HTMLInputElement;
const joystickZone = document.getElementById("joystick-zone")!;
const joystickBase = document.getElementById("joystick-base")!;
const joystickStick = document.getElementById("joystick-stick")!;
const btnJump = document.getElementById("btn-jump")!;

// Three.js Scene & Mobile-Optimized Renderer
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.1, 200);
camera.position.set(0, 12, 22);

const renderer = new THREE.WebGLRenderer({
  antialias: !isMobile,
  powerPreference: "high-performance"
});
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, isMobile ? 1.25 : 1.5));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
canvasContainer.appendChild(renderer.domElement);

// World, Collisions, NPCs & Ambient Audio
const collision = new CollisionWorld(61);
const worldHandles = buildMohallaWorld(scene, collision, isMobile);
const npcManager = new NpcManager(scene, labelsLayer, collision);
const ambientAudio = new AmbientAudio();

// Loading Screen Management
const loadingScreen = document.getElementById("loading-screen")!;
const loaderBarFill = document.getElementById("loader-bar-fill") as HTMLDivElement;
const loaderStatus = document.getElementById("loader-status")!;

THREE.DefaultLoadingManager.onProgress = (_url, loaded, total) => {
  const pct = Math.min(95, Math.round((loaded / Math.max(total, 1)) * 90) + 10);
  loaderBarFill.style.width = `${pct}%`;
  loaderStatus.textContent = `Loading Mohalla assets (${loaded}/${total})...`;
};

const avatarReadyPromise = preloadAvatarModel();
Promise.all([worldHandles.propsReady, avatarReadyPromise]).then(() => {
  loaderBarFill.style.width = "100%";
  loaderStatus.textContent = "Mohalla Taiyaar Hai!";
  window.setTimeout(() => {
    loadingScreen.classList.add("fade-out");
  }, 250);
});

// Game State
let selectedGender: AvatarGender = "male";
let selectedColor = "#f59e0b";
let hasJoined = false;
let myId = "";
let localPlayer: PlayerEntity | null = null;
const players = new Map<string, PlayerEntity>();
let knockbackVelX = 0;
let knockbackVelZ = 0;

let multiplayer: MultiplayerManager | null = null;
let voiceChat: VoiceChatManager | null = null;

function updateOnlineCount(): void {
  onlineCountEl.textContent = String(Math.max(1, players.size));
}

function setConnectionBadge(state: "online" | "offline", label: string): void {
  statusPill.classList.remove("online", "offline");
  statusPill.classList.add(state);
  statusText.textContent = label;
}

// Input Manager
const input = new InputManager(
  renderer.domElement,
  joystickZone,
  joystickBase,
  joystickStick,
  btnJump,
  () => hasJoined,
  () => document.activeElement === chatInput || document.activeElement === nameInput,
  () => chatInput.focus()
);

// Gender Picker
btnMale.addEventListener("click", () => {
  selectedGender = "male";
  btnMale.classList.add("selected");
  btnFemale.classList.remove("selected");
});

btnFemale.addEventListener("click", () => {
  selectedGender = "female";
  btnFemale.classList.add("selected");
  btnMale.classList.remove("selected");
});

// Color Picker
colorDots.forEach((dot) => {
  dot.addEventListener("click", () => {
    colorDots.forEach((d) => d.classList.remove("selected"));
    dot.classList.add("selected");
    selectedColor = dot.dataset.color || "#f59e0b";
  });
});

// Day/Night Toggle
btnDayNight.addEventListener("click", () => {
  const nextNight = !worldHandles.isNight();
  worldHandles.setNightMode(nextNight);
  btnDayNight.textContent = nextNight ? "☀️ Day" : "🌙 Night";
});

// Fullscreen Toggle (works on Android/Desktop native fullscreen + iOS pseudo-fullscreen)
function getFullscreenElement(): Element | null {
  const doc = document as Document & { webkitFullscreenElement?: Element | null };
  return document.fullscreenElement ?? doc.webkitFullscreenElement ?? null;
}

const docEl = document.documentElement as HTMLElement & {
  webkitRequestFullscreen?: () => Promise<void>;
};
const canNativeFullscreen = Boolean(docEl.requestFullscreen || docEl.webkitRequestFullscreen);

function updateFullscreenButton(): void {
  const isFs = Boolean(getFullscreenElement()) || document.body.classList.contains("pseudo-fullscreen");
  btnFullscreen.classList.toggle("active", isFs);
  btnFullscreen.textContent = isFs ? "⛶ Exit Full" : "⛶ Full";
}

btnFullscreen.addEventListener("click", () => {
  const doc = document as Document & { webkitExitFullscreen?: () => Promise<void> };
  if (canNativeFullscreen) {
    if (getFullscreenElement()) {
      if (document.exitFullscreen) document.exitFullscreen().catch(() => {});
      else doc.webkitExitFullscreen?.();
    } else {
      if (docEl.requestFullscreen) docEl.requestFullscreen().catch(() => {});
      else docEl.webkitRequestFullscreen?.();
    }
  } else {
    document.body.classList.toggle("pseudo-fullscreen");
    window.scrollTo(0, 1);
    updateFullscreenButton();
  }
});

document.addEventListener("fullscreenchange", updateFullscreenButton);
document.addEventListener("webkitfullscreenchange", updateFullscreenButton);

// Exit Game back to Join Screen
function handleExit(): void {
  hasJoined = false;
  multiplayer?.disconnect();
  multiplayer = null;
  voiceChat?.dispose();
  voiceChat = null;

  players.forEach((entity) => entity.dispose(scene));
  players.clear();
  localPlayer = null;
  knockbackVelX = 0;
  knockbackVelZ = 0;

  ambientAudio.setEnabled(false);
  btnSpeaker.classList.remove("active");
  btnSpeaker.textContent = "🔊 Speaker Off";
  btnMic.classList.remove("active");
  btnMic.textContent = "🎙️ Mic Off";
  setConnectionBadge("offline", "Solo Mode");
  updateOnlineCount();

  if (getFullscreenElement() && document.exitFullscreen) {
    document.exitFullscreen().catch(() => {});
  }

  hud.classList.add("hidden");
  joinOverlay.classList.remove("hidden");
  btnEnter.disabled = false;
  btnEnter.textContent = "Mohalla Mein Aao";
}

btnExit.addEventListener("click", handleExit);

// Join Flow
async function handleJoin(): Promise<void> {
  const name = nameInput.value.trim();
  if (!name) {
    joinError.textContent = "Please enter your name first.";
    nameInput.focus();
    return;
  }

  ambientAudio.unlock();
  ambientAudio.setEnabled(true);
  btnSpeaker.classList.add("active");
  btnSpeaker.textContent = "🔊 Speaker On";
  joinError.textContent = "";
  btnEnter.disabled = true;
  btnEnter.textContent = "Entering Mohalla...";

  const firebase = initFirebase();
  const [authResult] = await Promise.all([
    ensureAnonymousUser(firebase.auth),
    avatarReadyPromise
  ]);
  myId = authResult.uid;

  if (authResult.authError) {
    setConnectionBadge("offline", `Auth: ${authResult.authError}`);
  }

  const angle = Math.random() * Math.PI * 2;
  const spawnX = Math.cos(angle) * 6.5;
  const spawnZ = Math.sin(angle) * 6.5;
  const spawnY = collision.getFloorHeight(spawnX, spawnZ, 0.5);

  const initialData: PlayerSyncData = {
    name,
    gender: selectedGender,
    color: selectedColor,
    x: spawnX,
    y: spawnY,
    z: spawnZ,
    rotY: 0,
    walking: false
  };

  localPlayer = new PlayerEntity(myId, initialData, true, scene, labelsLayer);
  players.set(myId, localPlayer);
  updateOnlineCount();

  multiplayer = new MultiplayerManager(firebase.db, myId, {
    onStatusChange: setConnectionBadge,
    onRemoteJoin: (id, data) => {
      if (players.has(id)) return;
      const remote = new PlayerEntity(id, data, false, scene, labelsLayer);
      players.set(id, remote);
      updateOnlineCount();
      voiceChat?.connectToPeer(id);
    },
    onRemoteUpdate: (id, data) => {
      const remote = players.get(id);
      if (!remote) return;
      remote.targetX = data.x ?? remote.targetX;
      remote.targetY = data.y ?? remote.targetY;
      remote.targetZ = data.z ?? remote.targetZ;
      remote.targetRotY = data.rotY ?? remote.targetRotY;
      remote.walking = Boolean(data.walking);
      if (data.chat && data.chatTime) {
        remote.showChatBubble(data.chat, data.chatTime);
      }
    },
    onRemoteLeave: (id) => {
      const remote = players.get(id);
      if (remote) {
        remote.dispose(scene);
        players.delete(id);
        updateOnlineCount();
      }
      voiceChat?.removePeer(id);
    }
  });
  multiplayer.connect(initialData);

  voiceChat = new VoiceChatManager(firebase.db, myId);
  const speakerOn = voiceChat.toggleSpeaker();
  ambientAudio.setEnabled(speakerOn);
  btnSpeaker.classList.toggle("active", speakerOn);
  btnSpeaker.textContent = speakerOn ? "🔊 Speaker On" : "🔊 Speaker Off";

  hasJoined = true;
  joinOverlay.classList.add("hidden");
  hud.classList.remove("hidden");
}

btnEnter.addEventListener("click", handleJoin);
nameInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") handleJoin();
});

// Chat
chatForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const msg = chatInput.value.trim();
  chatInput.value = "";
  chatInput.blur();
  if (!msg || !hasJoined || !localPlayer) return;

  const now = Date.now();
  localPlayer.showChatBubble(msg, now);
  multiplayer?.sendChat(msg, now);
});

// Voice & Ambient Speaker HUD Buttons
[btnSpeaker, btnMic, btnDayNight, btnFullscreen, btnExit].forEach((btn) => {
  btn.addEventListener("pointerdown", (e) => e.stopPropagation());
});

btnSpeaker.addEventListener("click", () => {
  ambientAudio.unlock();
  if (!voiceChat) return;
  const on = voiceChat.toggleSpeaker();
  ambientAudio.setEnabled(on);
  btnSpeaker.classList.toggle("active", on);
  btnSpeaker.textContent = on ? "🔊 Speaker On" : "🔊 Speaker Off";
});

btnMic.addEventListener("click", async () => {
  if (!voiceChat) return;
  const wasOn = voiceChat.isMicEnabled();
  const remoteIds = Array.from(players.keys()).filter((id) => id !== myId);
  const on = await voiceChat.toggleMic(remoteIds);
  btnMic.classList.toggle("active", on);
  btnMic.textContent = on ? "🎙️ Mic On" : "🎙️ Mic Off";
  localPlayer?.setSpeaking(on);
  if (!wasOn && !on) {
    localPlayer?.showChatBubble("Mic blocked! Allow mic in browser.", Date.now());
  }
});

// Pre-rendered static minimap background
const MINIMAP_SIZE = minimapCanvas.width;
const MINIMAP_WORLD_HALF = 64;
const minimapBg = document.createElement("canvas");
minimapBg.width = MINIMAP_SIZE;
minimapBg.height = MINIMAP_SIZE;
(() => {
  const bgCtx = minimapBg.getContext("2d")!;
  const half = MINIMAP_SIZE / 2;
  const roadW = (11 / (MINIMAP_WORLD_HALF * 2)) * MINIMAP_SIZE;
  bgCtx.fillStyle = "#1e293b";
  bgCtx.fillRect(0, 0, MINIMAP_SIZE, MINIMAP_SIZE);
  // Roads
  bgCtx.fillStyle = "#475569";
  bgCtx.fillRect(0, half - roadW / 2, MINIMAP_SIZE, roadW);
  bgCtx.fillRect(half - roadW / 2, 0, roadW, MINIMAP_SIZE);
  // Chowk circle
  bgCtx.fillStyle = "#92400e";
  bgCtx.beginPath();
  bgCtx.arc(half, half, (13.5 / (MINIMAP_WORLD_HALF * 2)) * MINIMAP_SIZE, 0, Math.PI * 2);
  bgCtx.fill();
})();

function drawMinimapPointer(x: number, z: number, rotY: number, color: string, size: number): void {
  const mx = ((x + MINIMAP_WORLD_HALF) / (MINIMAP_WORLD_HALF * 2)) * MINIMAP_SIZE;
  const my = ((z + MINIMAP_WORLD_HALF) / (MINIMAP_WORLD_HALF * 2)) * MINIMAP_SIZE;
  const fx = Math.sin(rotY);
  const fy = Math.cos(rotY);
  const px = -fy;
  const py = fx;

  minimapCtx.fillStyle = color;
  minimapCtx.beginPath();
  minimapCtx.moveTo(mx + fx * size * 1.4, my + fy * size * 1.4);
  minimapCtx.lineTo(mx - fx * size * 0.8 + px * size * 0.85, my - fy * size * 0.8 + py * size * 0.85);
  minimapCtx.lineTo(mx - fx * size * 0.4, my - fy * size * 0.4);
  minimapCtx.lineTo(mx - fx * size * 0.8 - px * size * 0.85, my - fy * size * 0.8 - py * size * 0.85);
  minimapCtx.closePath();
  minimapCtx.fill();
}

function updateMinimap(): void {
  minimapCtx.drawImage(minimapBg, 0, 0);
  players.forEach((entity) => {
    if (entity.isLocal) return;
    const p = entity.rig.mesh.position;
    drawMinimapPointer(p.x, p.z, entity.rig.mesh.rotation.y, "#ef4444", 4.5);
  });
  if (localPlayer) {
    const p = localPlayer.rig.mesh.position;
    drawMinimapPointer(p.x, p.z, localPlayer.rig.mesh.rotation.y, "#ffffff", 5.2);
  }
}

// Pre-allocated vectors for zero GC pressure
const clock = new THREE.Clock();
const desiredCamPos = new THREE.Vector3();
const lookTarget = new THREE.Vector3();
const idleTarget = new THREE.Vector3(0, 0, 0);

function animate(): void {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const vw = window.innerWidth;
  const vh = window.innerHeight;

  const syncedNow = multiplayer ? multiplayer.getSyncedNowMs() : Date.now();
  const playerRefPos = localPlayer ? localPlayer.rig.mesh.position : idleTarget;
  const npcInteract = npcManager.update(dt, syncedNow, playerRefPos, camera, vw, vh, ambientAudio);

  if (!hasJoined || !localPlayer) {
    const t = clock.elapsedTime * 0.14;
    camera.position.set(Math.cos(t) * 24, 13, Math.sin(t) * 24);
    camera.lookAt(0, 2, 0);
  } else {
    const pos = localPlayer.rig.mesh.position;

    // Apply solid push-out & knockback from animals/cart
    if (npcInteract.pushX !== 0 && !collision.collides(pos.x + npcInteract.pushX, pos.z, pos.y)) {
      pos.x += npcInteract.pushX;
    }
    if (npcInteract.pushZ !== 0 && !collision.collides(pos.x, pos.z + npcInteract.pushZ, pos.y)) {
      pos.z += npcInteract.pushZ;
    }
    if (npcInteract.attackedBy) {
      knockbackVelX = npcInteract.knockbackX;
      knockbackVelZ = npcInteract.knockbackZ;
      localPlayer.velocityY = Math.max(localPlayer.velocityY, 4.2);
      localPlayer.grounded = false;
      localPlayer.showChatBubble(npcInteract.attackedBy, Date.now());
    }

    if (Math.abs(knockbackVelX) > 0.05 || Math.abs(knockbackVelZ) > 0.05) {
      const kx = knockbackVelX * dt;
      const kz = knockbackVelZ * dt;
      if (!collision.collides(pos.x + kx, pos.z, pos.y)) pos.x += kx;
      if (!collision.collides(pos.x, pos.z + kz, pos.y)) pos.z += kz;
      knockbackVelX *= 0.86;
      knockbackVelZ *= 0.86;
    }

    const { x: rawX, z: rawZ, sprint } = input.getMoveAxes();
    const len = Math.hypot(rawX, rawZ);
    const wasWalking = localPlayer.walking;

    if (len > 0.08) {
      const mx = rawX / Math.max(len, 1);
      const mz = rawZ / Math.max(len, 1);
      const speed = sprint ? 8.8 : 5.6;
      const sinY = Math.sin(input.camYaw);
      const cosY = Math.cos(input.camYaw);

      const worldDX = (mx * cosY + mz * sinY) * speed * dt;
      const worldDZ = (-mx * sinY + mz * cosY) * speed * dt;

      if (!collision.collides(pos.x + worldDX, pos.z, pos.y)) pos.x += worldDX;
      if (!collision.collides(pos.x, pos.z + worldDZ, pos.y)) pos.z += worldDZ;

      const targetAngle = Math.atan2(worldDX, worldDZ);
      localPlayer.rig.mesh.rotation.y = lerpAngle(
        localPlayer.rig.mesh.rotation.y,
        targetAngle,
        0.22
      );
      localPlayer.walking = true;
    } else {
      localPlayer.walking = false;
    }

    // Jump & Gravity
    if (input.consumeJump() && localPlayer.grounded) {
      localPlayer.velocityY = 7.4;
      localPlayer.grounded = false;
    }

    localPlayer.velocityY -= 20 * dt;
    pos.y += localPlayer.velocityY * dt;

    const floorY = collision.getFloorHeight(pos.x, pos.z, pos.y);
    if (pos.y <= floorY) {
      pos.y = floorY;
      localPlayer.velocityY = 0;
      localPlayer.grounded = true;
    } else {
      localPlayer.grounded = false;
    }

    if (localPlayer.walking || !localPlayer.grounded || wasWalking) {
      multiplayer?.syncState(
        {
          x: pos.x,
          y: pos.y,
          z: pos.z,
          rotY: localPlayer.rig.mesh.rotation.y,
          walking: localPlayer.walking
        },
        wasWalking && !localPlayer.walking
      );
    }

    desiredCamPos.set(
      pos.x + Math.sin(input.camYaw) * Math.cos(input.camPitch) * input.camDistance,
      pos.y + 1.5 + Math.sin(input.camPitch) * input.camDistance,
      pos.z + Math.cos(input.camYaw) * Math.cos(input.camPitch) * input.camDistance
    );
    camera.position.lerp(desiredCamPos, 0.16);
    lookTarget.set(pos.x, pos.y + 1.4, pos.z);
    camera.lookAt(lookTarget);

    players.forEach((entity) => {
      entity.updateAnimation(dt);
      entity.updateLabel(camera, vw, vh);
    });

    voiceChat?.updateProximity(localPlayer, players);
    updateMinimap();
  }

  renderer.render(scene, camera);
}

animate();

window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});
