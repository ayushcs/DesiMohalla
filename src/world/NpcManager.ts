import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import type { AmbientAudio, SoundKey } from "../audio/AmbientAudio";
import type { CollisionWorld } from "./Collision";

type NpcKind = "cow" | "buffalo" | "dog" | "cat" | "goat" | "monkey" | "rooster" | "vendor" | "chase_couple" | "chase_police";

interface WaypointNpc {
  kind: NpcKind;
  group: THREE.Group;
  waypoints: [number, number][];
  segLens?: number[];
  totalLen?: number;
  speed: number;
  phaseOffset: number;
  radius: number;
  aggressive: boolean;
  chargeCooldownUntil: number;
  mixer?: THREE.AnimationMixer;
  limbs?: THREE.Object3D[];
  rightArm?: THREE.Group;
  labelEl?: HTMLDivElement;
  lines?: string[];
  pitch?: number;
}

interface FighterNpc {
  group: THREE.Group;
  rightArm: THREE.Group;
  labelEl: HTMLDivElement;
  basePos: THREE.Vector3;
  targetHousePos: THREE.Vector3;
  lines: string[];
  pitch: number;
}

interface GarbageProjectile {
  mesh: THREE.Mesh;
  start: THREE.Vector3;
  end: THREE.Vector3;
  progress: number;
  active: boolean;
}

export interface PlayerInteractionResult {
  pushX: number;
  pushZ: number;
  knockbackX: number;
  knockbackZ: number;
  attackedBy: string | null;
}

function createVendorSignTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 320;
  c.height = 96;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#fef08a";
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.strokeStyle = "#854d0e";
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, c.width - 8, c.height - 8);
  ctx.fillStyle = "#713f12";
  ctx.font = "bold 30px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("TAAZA AALOO ₹20/kg", c.width / 2, c.height / 2);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildProceduralCow(): { group: THREE.Group; limbs: THREE.Object3D[] } {
  const group = new THREE.Group();
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.85 });
  const spotMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85 });
  const hornMat = new THREE.MeshStandardMaterial({ color: 0xd6d3d1, roughness: 0.6 });
  const noseMat = new THREE.MeshStandardMaterial({ color: 0xfda4af, roughness: 0.7 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.68, 1.35), whiteMat);
  body.position.y = 0.82;
  body.castShadow = true;
  group.add(body);

  const patch = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.36, 0.45), spotMat);
  patch.position.set(0, 0.9, -0.15);
  group.add(patch);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.44, 0.48), whiteMat);
  head.position.set(0, 1.05, 0.82);
  head.castShadow = true;
  group.add(head);

  const snout = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.22, 0.16), noseMat);
  snout.position.set(0, 0.95, 1.08);
  group.add(snout);

  [-0.18, 0.18].forEach((hx) => {
    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.24, 6), hornMat);
    horn.position.set(hx, 1.34, 0.8);
    horn.rotation.z = hx < 0 ? 0.35 : -0.35;
    group.add(horn);
  });

  const limbs: THREE.Object3D[] = [];
  [
    [-0.22, 0.45],
    [0.22, 0.45],
    [-0.22, -0.45],
    [0.22, -0.45]
  ].forEach(([lx, lz]) => {
    const pivot = new THREE.Group();
    pivot.position.set(lx, 0.52, lz);
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.52, 0.16), whiteMat);
    leg.position.y = -0.26;
    leg.castShadow = true;
    pivot.add(leg);
    group.add(pivot);
    limbs.push(pivot);
  });

  return { group, limbs };
}

function buildProceduralDog(furColor: number): { group: THREE.Group; limbs: THREE.Object3D[] } {
  const group = new THREE.Group();
  const furMat = new THREE.MeshStandardMaterial({ color: furColor, roughness: 0.88 });
  const earMat = new THREE.MeshStandardMaterial({ color: 0x292524, roughness: 0.9 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.34, 0.78), furMat);
  body.position.y = 0.46;
  body.castShadow = true;
  group.add(body);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.28, 0.32), furMat);
  head.position.set(0, 0.66, 0.44);
  head.castShadow = true;
  group.add(head);

  [-0.12, 0.12].forEach((ex) => {
    const ear = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 0.08), earMat);
    ear.position.set(ex, 0.82, 0.4);
    group.add(ear);
  });

  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.24, 0.08), furMat);
  tail.position.set(0, 0.64, -0.42);
  tail.rotation.x = -0.5;
  group.add(tail);

  const limbs: THREE.Object3D[] = [];
  [
    [-0.12, 0.26],
    [0.12, 0.26],
    [-0.12, -0.26],
    [0.12, -0.26]
  ].forEach(([lx, lz]) => {
    const pivot = new THREE.Group();
    pivot.position.set(lx, 0.3, lz);
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.3, 0.1), furMat);
    leg.position.y = -0.15;
    leg.castShadow = true;
    pivot.add(leg);
    group.add(pivot);
    limbs.push(pivot);
  });

  return { group, limbs };
}

function buildProceduralGoat(): { group: THREE.Group; limbs: THREE.Object3D[] } {
  const group = new THREE.Group();
  const coatMat = new THREE.MeshStandardMaterial({ color: 0xd6d3d1, roughness: 0.9 });
  const hornMat = new THREE.MeshStandardMaterial({ color: 0x44403c, roughness: 0.7 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.85), coatMat);
  body.position.y = 0.56;
  body.castShadow = true;
  group.add(body);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, 0.34), coatMat);
  head.position.set(0, 0.82, 0.5);
  group.add(head);

  [-0.08, 0.08].forEach((hx) => {
    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.2, 5), hornMat);
    horn.position.set(hx, 1.02, 0.46);
    horn.rotation.x = -0.3;
    group.add(horn);
  });

  const limbs: THREE.Object3D[] = [];
  [
    [-0.14, 0.28],
    [0.14, 0.28],
    [-0.14, -0.28],
    [0.14, -0.28]
  ].forEach(([lx, lz]) => {
    const pivot = new THREE.Group();
    pivot.position.set(lx, 0.38, lz);
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.38, 0.1), coatMat);
    leg.position.y = -0.19;
    leg.castShadow = true;
    pivot.add(leg);
    group.add(pivot);
    limbs.push(pivot);
  });

  return { group, limbs };
}

function buildProceduralBuffalo(): { group: THREE.Group; limbs: THREE.Object3D[] } {
  const group = new THREE.Group();
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.9 });
  const hornMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.7 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.76, 1.5), darkMat);
  body.position.y = 0.86;
  body.castShadow = true;
  group.add(body);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.46, 0.52), darkMat);
  head.position.set(0, 1.04, 0.88);
  head.castShadow = true;
  group.add(head);

  [-0.26, 0.26].forEach((hx) => {
    const horn = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.08, 0.1), hornMat);
    horn.position.set(hx, 1.24, 0.8);
    horn.rotation.z = hx < 0 ? -0.45 : 0.45;
    group.add(horn);
  });

  const limbs: THREE.Object3D[] = [];
  [
    [-0.26, 0.5],
    [0.26, 0.5],
    [-0.26, -0.5],
    [0.26, -0.5]
  ].forEach(([lx, lz]) => {
    const pivot = new THREE.Group();
    pivot.position.set(lx, 0.54, lz);
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.54, 0.18), darkMat);
    leg.position.y = -0.27;
    leg.castShadow = true;
    pivot.add(leg);
    group.add(pivot);
    limbs.push(pivot);
  });

  return { group, limbs };
}

function buildProceduralMonkey(): { group: THREE.Group; limbs: THREE.Object3D[] } {
  const group = new THREE.Group();
  const furMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.85 });
  const faceMat = new THREE.MeshStandardMaterial({ color: 0xfdba74, roughness: 0.75 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.38, 0.46), furMat);
  body.position.y = 0.44;
  body.castShadow = true;
  group.add(body);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 10), faceMat);
  head.position.set(0, 0.68, 0.24);
  group.add(head);

  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.45, 0.06), furMat);
  tail.position.set(0, 0.65, -0.32);
  tail.rotation.x = -0.7;
  group.add(tail);

  const limbs: THREE.Object3D[] = [];
  [
    [-0.12, 0.16],
    [0.12, 0.16],
    [-0.12, -0.16],
    [0.12, -0.16]
  ].forEach(([lx, lz]) => {
    const pivot = new THREE.Group();
    pivot.position.set(lx, 0.3, lz);
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.3, 0.09), furMat);
    leg.position.y = -0.15;
    pivot.add(leg);
    group.add(pivot);
    limbs.push(pivot);
  });

  return { group, limbs };
}

function buildProceduralRooster(): { group: THREE.Group; limbs: THREE.Object3D[] } {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.85 });
  const combMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.7 });
  const beakMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.6 });

  const body = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 10), bodyMat);
  body.scale.set(0.9, 0.9, 1.25);
  body.position.y = 0.32;
  body.castShadow = true;
  group.add(body);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), bodyMat);
  head.position.set(0, 0.5, 0.18);
  group.add(head);

  const comb = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.09, 0.12), combMat);
  comb.position.set(0, 0.61, 0.18);
  group.add(comb);

  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.1, 5), beakMat);
  beak.rotation.x = Math.PI / 2;
  beak.position.set(0, 0.49, 0.3);
  group.add(beak);

  const limbs: THREE.Object3D[] = [];
  [-0.07, 0.07].forEach((lx) => {
    const pivot = new THREE.Group();
    pivot.position.set(lx, 0.2, 0);
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.2, 0.04), beakMat);
    leg.position.y = -0.1;
    pivot.add(leg);
    group.add(pivot);
    limbs.push(pivot);
  });

  return { group, limbs };
}

function buildProceduralCat(): { group: THREE.Group; limbs: THREE.Object3D[] } {
  const group = new THREE.Group();
  const furMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.85 });
  const earMat = new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.8 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.48), furMat);
  body.position.y = 0.28;
  body.castShadow = true;
  group.add(body);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.2, 0.22), furMat);
  head.position.set(0, 0.42, 0.28);
  group.add(head);

  [-0.07, 0.07].forEach((ex) => {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.1, 4), earMat);
    ear.position.set(ex, 0.56, 0.27);
    group.add(ear);
  });

  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.28, 0.05), furMat);
  tail.position.set(0, 0.44, -0.26);
  tail.rotation.x = -0.35;
  group.add(tail);

  const limbs: THREE.Object3D[] = [];
  [
    [-0.08, 0.16],
    [0.08, 0.16],
    [-0.08, -0.16],
    [0.08, -0.16]
  ].forEach(([lx, lz]) => {
    const pivot = new THREE.Group();
    pivot.position.set(lx, 0.18, lz);
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.18, 0.06), furMat);
    leg.position.y = -0.09;
    pivot.add(leg);
    group.add(pivot);
    limbs.push(pivot);
  });

  return { group, limbs };
}

function buildChugliAunty(sareeHex: number): { group: THREE.Group; rightArm: THREE.Group; head: THREE.Mesh } {
  const group = new THREE.Group();
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xd99b66, roughness: 0.75 });
  const sareeMat = new THREE.MeshStandardMaterial({ color: sareeHex, roughness: 0.7 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.85 });

  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.32, 0.85, 10), sareeMat);
  skirt.position.y = 0.43;
  skirt.castShadow = true;
  group.add(skirt);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.52, 0.24), sareeMat);
  torso.position.y = 1.08;
  torso.castShadow = true;
  group.add(torso);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 12), skinMat);
  head.position.y = 1.54;
  head.castShadow = true;
  group.add(head);

  const bun = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), hairMat);
  bun.position.set(0, 1.52, -0.2);
  group.add(bun);

  const leftArm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.46, 0.12), sareeMat);
  leftArm.position.set(-0.28, 1.08, 0);
  group.add(leftArm);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.28, 1.26, 0);
  const armMesh = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.46, 0.12), sareeMat);
  armMesh.position.y = -0.2;
  rightArm.add(armMesh);
  group.add(rightArm);

  return { group, rightArm, head };
}

function buildPoliceNpc(): { group: THREE.Group; rightArm: THREE.Group; limbs: THREE.Object3D[] } {
  const group = new THREE.Group();
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xd99b66, roughness: 0.75 });
  const khakiMat = new THREE.MeshStandardMaterial({ color: 0xb49a67, roughness: 0.8 });
  const capMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.7 });
  const lathiMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.75 });
  const bootMat = new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.7 });

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.7, 0.28), khakiMat);
  torso.position.y = 1.02;
  torso.castShadow = true;
  group.add(torso);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.21, 12, 12), skinMat);
  head.position.y = 1.56;
  head.castShadow = true;
  group.add(head);

  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.12, 10), capMat);
  cap.position.y = 1.74;
  group.add(cap);

  const leftArm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.52, 0.14), khakiMat);
  leftArm.position.set(-0.36, 1.08, 0);
  group.add(leftArm);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.36, 1.3, 0);
  const armMesh = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.52, 0.14), khakiMat);
  armMesh.position.y = -0.22;
  rightArm.add(armMesh);

  // Wooden Lathi
  const lathi = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.15, 6), lathiMat);
  lathi.position.set(0, -0.58, 0.32);
  lathi.rotation.x = Math.PI / 2.4;
  rightArm.add(lathi);
  group.add(rightArm);

  const limbs: THREE.Object3D[] = [];
  [-0.14, 0.14].forEach((lx) => {
    const pivot = new THREE.Group();
    pivot.position.set(lx, 0.68, 0);
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.56, 0.18), khakiMat);
    leg.position.y = -0.28;
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.14, 0.24), bootMat);
    boot.position.set(0, -0.6, 0.03);
    pivot.add(leg, boot);
    group.add(pivot);
    limbs.push(pivot);
  });

  return { group, rightArm, limbs };
}

function buildAalooThelaVendor(): { group: THREE.Group; limbs: THREE.Object3D[] } {
  const group = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.85 });
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 });
  const potatoMat = new THREE.MeshStandardMaterial({ color: 0xc29b61, roughness: 0.9 });
  const sackMat = new THREE.MeshStandardMaterial({ color: 0xd6b88d, roughness: 0.95 });

  const cart = new THREE.Group();
  cart.position.set(0, 0, 1.05);

  const bed = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.14, 1.7), woodMat);
  bed.position.y = 0.72;
  bed.castShadow = true;
  cart.add(bed);

  const rim = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.22, 1.76), woodMat);
  rim.position.y = 0.82;
  cart.add(rim);

  [
    [-0.68, 0.62],
    [0.68, 0.62],
    [-0.68, -0.62],
    [0.68, -0.62]
  ].forEach(([wx, wz]) => {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.1, 12), wheelMat);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(wx, 0.32, wz);
    wheel.castShadow = true;
    cart.add(wheel);
  });

  const sack = new THREE.Mesh(new THREE.DodecahedronGeometry(0.38, 0), sackMat);
  sack.scale.set(1.2, 0.8, 1.2);
  sack.position.set(-0.25, 1.02, -0.3);
  cart.add(sack);

  for (let i = 0; i < 14; i++) {
    const aaloo = new THREE.Mesh(new THREE.DodecahedronGeometry(0.11, 0), potatoMat);
    aaloo.position.set(
      Math.sin(i * 2.1) * 0.38 + 0.1,
      0.98 + (i % 3) * 0.08,
      Math.cos(i * 1.7) * 0.45 + 0.15
    );
    cart.add(aaloo);
  }

  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(1.25, 0.38),
    new THREE.MeshStandardMaterial({ map: createVendorSignTexture(), side: THREE.DoubleSide })
  );
  sign.position.set(0, 1.4, 0.86);
  cart.add(sign);
  group.add(cart);

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xd99b66, roughness: 0.75 });
  const kurtaMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.8 });
  const dhotiMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85 });
  const gamchaMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.8 });

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.65, 0.28), kurtaMat);
  torso.position.y = 1.02;
  torso.castShadow = true;
  group.add(torso);

  const gamcha = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.5, 0.32), gamchaMat);
  gamcha.position.set(0.14, 1.08, 0);
  group.add(gamcha);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 12), skinMat);
  head.position.y = 1.54;
  head.castShadow = true;
  group.add(head);

  const legL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.64, 0.18), dhotiMat);
  legL.position.set(-0.14, 0.32, 0);
  const legR = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.64, 0.18), dhotiMat);
  legR.position.set(0.14, 0.32, 0);
  group.add(legL, legR);

  return { group, limbs: [legL, legR] };
}

function buildFighterNpc(shirtHex: number): { group: THREE.Group; rightArm: THREE.Group } {
  const group = new THREE.Group();
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xd99b66, roughness: 0.75 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: shirtHex, roughness: 0.7 });
  const pantMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.8 });

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.68, 0.26), shirtMat);
  torso.position.y = 1.02;
  torso.castShadow = true;
  group.add(torso);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.21, 12, 12), skinMat);
  head.position.y = 1.56;
  head.castShadow = true;
  group.add(head);

  const leftArm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.52, 0.14), shirtMat);
  leftArm.position.set(-0.34, 1.08, 0);
  group.add(leftArm);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.34, 1.3, 0);
  const armMesh = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.52, 0.14), shirtMat);
  armMesh.position.y = -0.22;
  rightArm.add(armMesh);
  group.add(rightArm);

  const legs = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.66, 0.22), pantMat);
  legs.position.y = 0.33;
  group.add(legs);

  return { group, rightArm };
}

interface StaticFunnyNpc {
  group: THREE.Group;
  rightArm: THREE.Group;
  head?: THREE.Mesh;
  labelEl: HTMLDivElement;
  pos: THREE.Vector3;
  lines: string[];
  pitch: number;
  kind: "aunty" | "yoga" | "cricket" | "police_beat" | "caught_boy" | "caught_girl";
}

interface PoopPile {
  mesh: THREE.Group;
  x: number;
  z: number;
  expiresAt: number;
}

const POPUP_RANGE = 22;
const tempProjVec = new THREE.Vector3();
const fightThrowOffset = new THREE.Vector3(0, 1.35, 0);

function updateProjectedLabel(
  labelEl: HTMLDivElement,
  x: number,
  y: number,
  z: number,
  camera: THREE.Camera,
  viewWidth: number,
  viewHeight: number
): void {
  tempProjVec.set(x, y, z);
  tempProjVec.project(camera);
  if (tempProjVec.z > 1) {
    if (labelEl.dataset.vis !== "0") {
      labelEl.style.display = "none";
      labelEl.dataset.vis = "0";
    }
    return;
  }
  const sx = Math.round((tempProjVec.x * 0.5 + 0.5) * viewWidth);
  const sy = Math.round((-tempProjVec.y * 0.5 + 0.5) * viewHeight);
  if (labelEl.dataset.vis !== "1") {
    labelEl.style.display = "flex";
    labelEl.dataset.vis = "1";
  }
  const tx = `translate(-50%, -100%) translate(${sx}px, ${sy}px)`;
  if (labelEl.dataset.tx !== tx) {
    labelEl.style.transform = tx;
    labelEl.dataset.tx = tx;
  }
}

function hideProjectedLabel(labelEl: HTMLDivElement): void {
  if (labelEl.dataset.vis !== "0") {
    labelEl.style.display = "none";
    labelEl.dataset.vis = "0";
  }
}

export class NpcManager {
  private npcs: WaypointNpc[] = [];
  private fighters: FighterNpc[] = [];
  private funnyNpcs: StaticFunnyNpc[] = [];
  private projectiles: GarbageProjectile[] = [];
  private poopPiles: PoopPile[] = [];
  private collision: CollisionWorld;
  private loader = new GLTFLoader();
  private fightTimer = 0;
  private funnyTimer = 0;
  private nextPoopAt = 0;
  private lastSlipAt = 0;
  private activeThrower = 0;
  private activeFunnyIdx = 0;

  constructor(scene: THREE.Scene, labelsLayer: HTMLElement, collision: CollisionWorld) {
    this.collision = collision;
    // 1. Cow #1 (clean Chowk & West Gali lanes)
    const cow1 = buildProceduralCow();
    scene.add(cow1.group);
    this.npcs.push({
      kind: "cow",
      group: cow1.group,
      limbs: cow1.limbs,
      waypoints: [
        [-7, -7],
        [-28, -2],
        [-28, 3],
        [-7, 7],
        [7, 7],
        [7, -7]
      ],
      speed: 1.5,
      phaseOffset: 0,
      radius: 1.05,
      aggressive: true,
      chargeCooldownUntil: 0
    });

    // 2. Cow #2 (South & East Gali lanes)
    const cow2 = buildProceduralCow();
    scene.add(cow2.group);
    this.npcs.push({
      kind: "cow",
      group: cow2.group,
      limbs: cow2.limbs,
      waypoints: [
        [28, 2.5],
        [8, 2.5],
        [2.5, 28],
        [-2.5, 28],
        [-2.5, 8],
        [28, -2.5]
      ],
      speed: 1.35,
      phaseOffset: 18,
      radius: 1.05,
      aggressive: false,
      chargeCooldownUntil: 0
    });

    // 3. Stray Dog #1 (SW Gali)
    const dog1 = buildProceduralDog(0xd97706);
    scene.add(dog1.group);
    this.npcs.push({
      kind: "dog",
      group: dog1.group,
      limbs: dog1.limbs,
      waypoints: [
        [-14, 4],
        [-30, 4],
        [-30, -3],
        [-14, -3]
      ],
      speed: 2.3,
      phaseOffset: 4,
      radius: 0.72,
      aggressive: true,
      chargeCooldownUntil: 0
    });

    // 4. Stray Dog #2 (North Gali)
    const dog2 = buildProceduralDog(0x57534e);
    scene.add(dog2.group);
    this.npcs.push({
      kind: "dog",
      group: dog2.group,
      limbs: dog2.limbs,
      waypoints: [
        [3.5, -14],
        [3.5, -36],
        [-3.5, -36],
        [-3.5, -14]
      ],
      speed: 2.1,
      phaseOffset: 12,
      radius: 0.72,
      aggressive: true,
      chargeCooldownUntil: 0
    });

    // 5. Goat near Desi Dairy (clear courtyard)
    const goat = buildProceduralGoat();
    scene.add(goat.group);
    this.npcs.push({
      kind: "goat",
      group: goat.group,
      limbs: goat.limbs,
      waypoints: [
        [-12, 18],
        [-12, 26],
        [-24, 26],
        [-24, 24]
      ],
      speed: 1.4,
      phaseOffset: 9,
      radius: 0.75,
      aggressive: false,
      chargeCooldownUntil: 0
    });

    // 6. Buffalo (Bhains) on East Gali
    const buffalo = buildProceduralBuffalo();
    scene.add(buffalo.group);
    this.npcs.push({
      kind: "buffalo",
      group: buffalo.group,
      limbs: buffalo.limbs,
      waypoints: [
        [36, 0],
        [14, 0],
        [14, -4],
        [36, -4]
      ],
      speed: 1.0,
      phaseOffset: 5,
      radius: 1.15,
      aggressive: true,
      chargeCooldownUntil: 0
    });

    // 7. Mischievous Monkey near Sharma Kirana (clear lane)
    const monkey = buildProceduralMonkey();
    scene.add(monkey.group);
    this.npcs.push({
      kind: "monkey",
      group: monkey.group,
      limbs: monkey.limbs,
      waypoints: [
        [-13, -12],
        [-28, -12],
        [-28, -4],
        [-13, -4]
      ],
      speed: 2.7,
      phaseOffset: 2,
      radius: 0.6,
      aggressive: true,
      chargeCooldownUntil: 0
    });

    // 8. Rooster (Murga) strutting near Chai Tapri
    const rooster = buildProceduralRooster();
    scene.add(rooster.group);
    this.npcs.push({
      kind: "rooster",
      group: rooster.group,
      limbs: rooster.limbs,
      waypoints: [
        [7, -7.5],
        [13, -7.5],
        [13, -13],
        [7, -13]
      ],
      speed: 1.6,
      phaseOffset: 11,
      radius: 0.5,
      aggressive: false,
      chargeCooldownUntil: 0
    });

    // 8b. Mohalla Cat near Desi Dairy / Chowk
    const cat = buildProceduralCat();
    scene.add(cat.group);
    this.npcs.push({
      kind: "cat",
      group: cat.group,
      limbs: cat.limbs,
      waypoints: [
        [-11, 14],
        [-16, 14],
        [-16, 11],
        [-11, 11]
      ],
      speed: 1.5,
      phaseOffset: 3,
      radius: 0.45,
      aggressive: false,
      chargeCooldownUntil: 0
    });

    // 9. Sabziwala with Aaloo Thela (wide main Gali lanes)
    const vendor = buildAalooThelaVendor();
    scene.add(vendor.group);
    this.npcs.push({
      kind: "vendor",
      group: vendor.group,
      limbs: vendor.limbs,
      waypoints: [
        [-42, 2.2],
        [-10, 2.2],
        [-2.2, -38],
        [2.2, -38],
        [2.2, 2.2],
        [42, 2.2],
        [42, -2.2],
        [-42, -2.2]
      ],
      speed: 1.9,
      phaseOffset: 7,
      radius: 1.35,
      aggressive: false,
      chargeCooldownUntil: 0
    });

    // 10. Neighbour Garbage Fight Scene (moved to open courtyard x=29..35, z=-17, zero overlap!)
    this.setupNeighbourFight(scene, labelsLayer);

    // 11. Chugli Aunties + Yoga Uncle + Cricket Kid + Park Couples & Police
    this.setupFunnyMohallaNpcs(scene, labelsLayer);

    // Pool of 6 animal poop (gobar) piles
    const poopMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.95 });
    for (let i = 0; i < 6; i++) {
      const g = new THREE.Group();
      const b1 = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.34, 0.14, 8), poopMat);
      b1.position.y = 0.07;
      const b2 = new THREE.Mesh(new THREE.SphereGeometry(0.16, 7, 6), poopMat);
      b2.position.y = 0.15;
      g.add(b1, b2);
      g.visible = false;
      scene.add(g);
      this.poopPiles.push({ mesh: g, x: 0, z: 0, expiresAt: 0 });
    }

    // Optional: upgrade cow if user drops public/models/cow.glb
    this.tryUpgradeCowModel(cow1, cow2);
  }

  private setupNeighbourFight(scene: THREE.Scene, labelsLayer: HTMLElement): void {
    const configs: {
      pos: [number, number];
      lookAt: [number, number];
      targetHouse: [number, number];
      shirt: number;
      lines: string[];
      pitch: number;
    }[] = [
      {
        pos: [29.0, -17.0],
        lookAt: [35.0, -17.0],
        targetHouse: [38.0, -18.5],
        shirt: 0xef4444,
        lines: [
          "Kachra mere ghar ke bahar kyun phenka?!",
          "Yeh lo apna kachra wapas!",
          "Roz ka tamasha hai tumhara!",
          "Kal bhi kela ka chhilka yahan tha!"
        ],
        pitch: 0.9
      },
      {
        pos: [35.0, -17.0],
        lookAt: [29.0, -17.0],
        targetHouse: [26.0, -18.5],
        shirt: 0x3b82f6,
        lines: [
          "Mainne nahi phenka, hawa se aaya!",
          "Mere gate pe mat phenko!",
          "Abhi police bulata hoon!",
          "Tumhari bhains bhi yahin gobar karti hai!"
        ],
        pitch: 1.15
      },
      {
        pos: [32.0, -14.5],
        lookAt: [32.0, -17.0],
        targetHouse: [29.0, -17.0],
        shirt: 0x10b981,
        lines: [
          "Arre dono chup karo bhai!",
          "Kachra dustbin mein daalo!",
          "Puri mohalla dekh rahi hai!"
        ],
        pitch: 1.05
      }
    ];

    configs.forEach((cfg) => {
      const rig = buildFighterNpc(cfg.shirt);
      rig.group.position.set(cfg.pos[0], 0, cfg.pos[1]);
      rig.group.lookAt(cfg.lookAt[0], 0, cfg.lookAt[1]);
      scene.add(rig.group);
      this.collision.addBox(cfg.pos[0], cfg.pos[1], 0.85, 0.85, 1.8, 0);

      const labelEl = document.createElement("div");
      labelEl.className = "player-label-wrap";
      const bubble = document.createElement("div");
      bubble.className = "chat-bubble hidden";
      labelEl.appendChild(bubble);
      labelsLayer.appendChild(labelEl);

      this.fighters.push({
        group: rig.group,
        rightArm: rig.rightArm,
        labelEl,
        basePos: new THREE.Vector3(cfg.pos[0], 0, cfg.pos[1]),
        targetHousePos: new THREE.Vector3(cfg.targetHouse[0], 0.4, cfg.targetHouse[1]),
        lines: cfg.lines,
        pitch: cfg.pitch
      });
    });

    // Pool of 3 garbage bags/peels
    const garbageMat = new THREE.MeshStandardMaterial({ color: 0x3f6212, roughness: 0.9 });
    for (let i = 0; i < 3; i++) {
      const mesh = new THREE.Mesh(new THREE.DodecahedronGeometry(0.2, 0), garbageMat);
      mesh.visible = false;
      scene.add(mesh);
      this.projectiles.push({
        mesh,
        start: new THREE.Vector3(),
        end: new THREE.Vector3(),
        progress: 0,
        active: false
      });
    }
  }

  private setupFunnyMohallaNpcs(scene: THREE.Scene, labelsLayer: HTMLElement): void {
    // 3 Chugli Aunties in a tight gossip circle near Desi Dairy (-9, 13)
    const auntyConfigs: {
      pos: [number, number];
      lookAt: [number, number];
      saree: number;
      lines: string[];
      pitch: number;
    }[] = [
      {
        pos: [-8.8, 12.6],
        lookAt: [-7.8, 13.4],
        saree: 0xec4899,
        lines: [
          "Hahaha! Behen suna tumne?!",
          "Sharma ji ke bete ka rishta toot gaya!",
          "Shhh, koi sun lega! Hihihi!"
        ],
        pitch: 1.35
      },
      {
        pos: [-7.4, 12.8],
        lookAt: [-8.4, 13.4],
        saree: 0x14b8a6,
        lines: [
          "Haan behen! Mainne khud dekha!",
          "Kal raat ko 11 baje aaya tha!",
          "Hahaha! Kisi ko mat batana!"
        ],
        pitch: 1.25
      },
      {
        pos: [-8.1, 14.1],
        lookAt: [-8.1, 12.7],
        saree: 0xf59e0b,
        lines: [
          "Arre sach mein?! Hahaha!",
          "Puri gali mein khabar phail gayi!",
          "Chalo chai peete hain aur baat karein!"
        ],
        pitch: 1.4
      }
    ];

    auntyConfigs.forEach((cfg) => {
      const rig = buildChugliAunty(cfg.saree);
      rig.group.position.set(cfg.pos[0], 0, cfg.pos[1]);
      rig.group.lookAt(cfg.lookAt[0], 0, cfg.lookAt[1]);
      scene.add(rig.group);

      const labelEl = document.createElement("div");
      labelEl.className = "player-label-wrap";
      const bubble = document.createElement("div");
      bubble.className = "chat-bubble hidden";
      labelEl.appendChild(bubble);
      labelsLayer.appendChild(labelEl);

      this.funnyNpcs.push({
        group: rig.group,
        rightArm: rig.rightArm,
        head: rig.head,
        labelEl,
        pos: new THREE.Vector3(cfg.pos[0], 0, cfg.pos[1]),
        lines: cfg.lines,
        pitch: cfg.pitch,
        kind: "aunty"
      });
      this.collision.addBox(cfg.pos[0], cfg.pos[1], 0.85, 0.85, 1.8, 0);
    });

    // Laughing-Club Yoga Uncle in Park (-30, 29)
    const uncleRig = buildFighterNpc(0xf8fafc);
    uncleRig.group.position.set(-30, 0, 29);
    uncleRig.group.lookAt(0, 0, 0);
    scene.add(uncleRig.group);
    this.collision.addBox(-30, 29, 0.85, 0.85, 1.8, 0);
    const uncleLabel = document.createElement("div");
    uncleLabel.className = "player-label-wrap";
    const uBubble = document.createElement("div");
    uBubble.className = "chat-bubble hidden";
    uncleLabel.appendChild(uBubble);
    labelsLayer.appendChild(uncleLabel);
    this.funnyNpcs.push({
      group: uncleRig.group,
      rightArm: uncleRig.rightArm,
      labelEl: uncleLabel,
      pos: new THREE.Vector3(-30, 0, 29),
      lines: [
        "Hahaha Hoho! Haso sehat ke liye!",
        "Subah utho, yoga karo!",
        "Bolo Tara Rara!"
      ],
      pitch: 0.85,
      kind: "yoga"
    });

    // Gully Cricket Kid near Chowk (9.5, 12.5)
    const kidRig = buildFighterNpc(0x2563eb);
    kidRig.group.scale.setScalar(0.82);
    kidRig.group.position.set(9.5, 0, 12.5);
    kidRig.group.lookAt(0, 0, 0);
    const bat = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, 0.72, 0.04),
      new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.7 })
    );
    bat.position.set(0, -0.55, 0.12);
    kidRig.rightArm.add(bat);
    scene.add(kidRig.group);
    this.collision.addBox(9.5, 12.5, 0.8, 0.8, 1.6, 0);

    const kidLabel = document.createElement("div");
    kidLabel.className = "player-label-wrap";
    const kBubble = document.createElement("div");
    kBubble.className = "chat-bubble hidden";
    kidLabel.appendChild(kBubble);
    labelsLayer.appendChild(kidLabel);
    this.funnyNpcs.push({
      group: kidRig.group,
      rightArm: kidRig.rightArm,
      labelEl: kidLabel,
      pos: new THREE.Vector3(9.5, 0, 12.5),
      lines: [
        "Out nahi hai! Trial ball tha!",
        "Mera bat hai toh meri batting!",
        "Uncle ball wapas dedo please!"
      ],
      pitch: 1.45,
      kind: "cricket"
    });

    // Park Couple #1 Running Scared from Police around the Park (-34, 34)
    const parkLoop: [number, number][] = [
      [-40, 28],
      [-28, 28],
      [-28, 40],
      [-40, 40]
    ];

    const boyRun = buildFighterNpc(0x0ea5e9);
    scene.add(boyRun.group);
    const boyLabel = document.createElement("div");
    boyLabel.className = "player-label-wrap";
    boyLabel.innerHTML = `<div class="chat-bubble hidden"></div>`;
    labelsLayer.appendChild(boyLabel);
    this.npcs.push({
      kind: "chase_couple",
      group: boyRun.group,
      rightArm: boyRun.rightArm,
      waypoints: parkLoop,
      speed: 3.8,
      phaseOffset: 2.2,
      radius: 0.55,
      aggressive: false,
      chargeCooldownUntil: 0,
      labelEl: boyLabel,
      lines: ["Bhaago! Police aa gayi!", "Mummy ko mat batana!", "Tez bhaago yaar!"],
      pitch: 1.25
    });

    const girlRun = buildChugliAunty(0xf43f5e);
    scene.add(girlRun.group);
    const girlLabel = document.createElement("div");
    girlLabel.className = "player-label-wrap";
    girlLabel.innerHTML = `<div class="chat-bubble hidden"></div>`;
    labelsLayer.appendChild(girlLabel);
    this.npcs.push({
      kind: "chase_couple",
      group: girlRun.group,
      rightArm: girlRun.rightArm,
      waypoints: parkLoop,
      speed: 3.8,
      phaseOffset: 2.5,
      radius: 0.55,
      aggressive: false,
      chargeCooldownUntil: 0,
      labelEl: girlLabel,
      lines: ["Arey bachaao! Police peeche hai!", "Tumne kaha tha safe hai!"],
      pitch: 1.45
    });

    const policeChase = buildPoliceNpc();
    scene.add(policeChase.group);
    const polChaseLabel = document.createElement("div");
    polChaseLabel.className = "player-label-wrap";
    polChaseLabel.innerHTML = `<div class="chat-bubble hidden"></div>`;
    labelsLayer.appendChild(polChaseLabel);
    this.npcs.push({
      kind: "chase_police",
      group: policeChase.group,
      limbs: policeChase.limbs,
      rightArm: policeChase.rightArm,
      waypoints: parkLoop,
      speed: 3.8,
      phaseOffset: 1.1,
      radius: 0.65,
      aggressive: false,
      chargeCooldownUntil: 0,
      labelEl: polChaseLabel,
      lines: ["Ruko! ID card dikhao!", "Park mein romance band karo!", "Aaj thane chalo dono!"],
      pitch: 0.85
    });

    // Park Couple #2 Caught! Police beating with Lathi (-22, 36)
    const polBeat = buildPoliceNpc();
    polBeat.group.position.set(-22, 0, 35.5);
    polBeat.group.lookAt(-22, 0, 37.0);
    scene.add(polBeat.group);
    this.collision.addBox(-22, 35.5, 0.85, 0.85, 1.8, 0);
    const pbLabel = document.createElement("div");
    pbLabel.className = "player-label-wrap";
    pbLabel.innerHTML = `<div class="chat-bubble hidden"></div>`;
    labelsLayer.appendChild(pbLabel);
    this.funnyNpcs.push({
      group: polBeat.group,
      rightArm: polBeat.rightArm,
      labelEl: pbLabel,
      pos: new THREE.Vector3(-22, 0, 35.5),
      lines: ["Yeh lo lathi! Padhai likhai karo!", "Abhi ghar phone lagata hoon!", "Park mein romance karoge?!"],
      pitch: 0.82,
      kind: "police_beat"
    });

    const caughtBoy = buildFighterNpc(0x8b5cf6);
    caughtBoy.group.position.set(-22, 0, 37.0);
    caughtBoy.group.lookAt(-22, 0, 35.5);
    scene.add(caughtBoy.group);
    this.collision.addBox(-22, 37.0, 0.85, 0.85, 1.8, 0);
    const cbLabel = document.createElement("div");
    cbLabel.className = "player-label-wrap";
    cbLabel.innerHTML = `<div class="chat-bubble hidden"></div>`;
    labelsLayer.appendChild(cbLabel);
    this.funnyNpcs.push({
      group: caughtBoy.group,
      rightArm: caughtBoy.rightArm,
      labelEl: cbLabel,
      pos: new THREE.Vector3(-22, 0, 37.0),
      lines: ["Sorry sir! Ab nahi aaunga!", "Aaaah! Sir lag gayi!", "Chhod do sir please!"],
      pitch: 1.2,
      kind: "caught_boy"
    });

    const caughtGirl = buildChugliAunty(0xa855f7);
    caughtGirl.group.position.set(-20.4, 0, 36.4);
    caughtGirl.group.lookAt(-22, 0, 36.2);
    scene.add(caughtGirl.group);
    this.collision.addBox(-20.4, 36.4, 0.85, 0.85, 1.8, 0);
    const cgLabel = document.createElement("div");
    cgLabel.className = "player-label-wrap";
    cgLabel.innerHTML = `<div class="chat-bubble hidden"></div>`;
    labelsLayer.appendChild(cgLabel);
    this.funnyNpcs.push({
      group: caughtGirl.group,
      rightArm: caughtGirl.rightArm,
      labelEl: cgLabel,
      pos: new THREE.Vector3(-20.4, 0, 36.4),
      lines: ["Sir chhod do, mera bhai hai woh!", "Sir hum toh notes share kar rahe the!"],
      pitch: 1.4,
      kind: "caught_girl"
    });
  }

  private async tryUpgradeCowModel(cow1: { group: THREE.Group }, cow2: { group: THREE.Group }): Promise<void> {
    try {
      const gltf = await this.loader.loadAsync("./models/cow.glb");
      [cow1, cow2].forEach((cow, idx) => {
        cow.group.clear();
        const clone = gltf.scene.clone(true);
        clone.scale.setScalar(1.0);
        cow.group.add(clone);
        if (gltf.animations.length > 0 && this.npcs[idx]) {
          const mixer = new THREE.AnimationMixer(clone);
          const walkClip = gltf.animations.find((c) => /walk/i.test(c.name)) || gltf.animations[0];
          mixer.clipAction(walkClip).play();
          this.npcs[idx].mixer = mixer;
          this.npcs[idx].limbs = undefined;
        }
      });
    } catch {
      // Procedural cow remains active
    }
  }

  update(
    dt: number,
    syncedNowMs: number,
    playerPos: THREE.Vector3,
    camera: THREE.Camera,
    viewWidth: number,
    viewHeight: number,
    audio: AmbientAudio
  ): PlayerInteractionResult {
    const tSec = syncedNowMs / 1000;
    const result: PlayerInteractionResult = {
      pushX: 0,
      pushZ: 0,
      knockbackX: 0,
      knockbackZ: 0,
      attackedBy: null
    };

    const soundVols: Record<SoundKey, number> = {
      cow: 0,
      dog: 0,
      cat: 0,
      goat: 0,
      monkey: 0,
      rooster: 0,
      sabji_wala: 0,
      fart: 0,
      yeah_boy: 0,
      police_beat: 0,
      couple_run: 0
    };
    const HEAR_RADIUS = 7.5;

    // 1. Update Roaming Animals & Sabziwala
    for (const npc of this.npcs) {
      const pts = npc.waypoints;
      if (!npc.segLens || npc.totalLen === undefined) {
        const lens: number[] = [];
        let sum = 0;
        for (let i = 0; i < pts.length; i++) {
          const [x1, z1] = pts[i];
          const [x2, z2] = pts[(i + 1) % pts.length];
          const len = Math.hypot(x2 - x1, z2 - z1);
          lens.push(len);
          sum += len;
        }
        npc.segLens = lens;
        npc.totalLen = sum;
      }
      const segLens = npc.segLens;
      const totalLen = npc.totalLen;

      let dist = ((tSec + npc.phaseOffset) * npc.speed) % totalLen;
      let segIdx = 0;
      while (segIdx < segLens.length - 1 && dist > segLens[segIdx]) {
        dist -= segLens[segIdx];
        segIdx++;
      }

      const [x1, z1] = pts[segIdx];
      const [x2, z2] = pts[(segIdx + 1) % pts.length];
      const alpha = segLens[segIdx] > 0 ? dist / segLens[segIdx] : 0;

      let x = x1 + (x2 - x1) * alpha;
      let z = z1 + (z2 - z1) * alpha;
      const yaw = Math.atan2(x2 - x1, z2 - z1);

      // Keep animals & chase NPCs out of static colliders
      if (this.collision.collides(x, z, 0, npc.radius * 0.75)) {
        const perpX = Math.cos(yaw) * 1.4;
        const perpZ = -Math.sin(yaw) * 1.4;
        if (!this.collision.collides(x + perpX, z + perpZ, 0, npc.radius * 0.75)) {
          x += perpX;
          z += perpZ;
        } else if (!this.collision.collides(x - perpX, z - perpZ, 0, npc.radius * 0.75)) {
          x -= perpX;
          z -= perpZ;
        }
      }

      npc.group.position.set(x, 0, z);
      npc.group.rotation.y = yaw;

      // Occasional Cow/Buffalo Poop (Gobar) drop!
      if ((npc.kind === "cow" || npc.kind === "buffalo") && syncedNowMs > this.nextPoopAt) {
        this.nextPoopAt = syncedNowMs + 14000;
        const pile = this.poopPiles.find((p) => syncedNowMs > p.expiresAt) || this.poopPiles[0];
        if (pile) {
          pile.x = x;
          pile.z = z;
          pile.expiresAt = syncedNowMs + 25000;
          pile.mesh.position.set(x, 0.04, z);
          pile.mesh.visible = true;
        }
      }

      if (npc.mixer) {
        npc.mixer.update(dt);
      } else if (npc.limbs) {
        const swing = Math.sin(tSec * (npc.kind.startsWith("chase") ? 11 : 5.5) + npc.phaseOffset) * 0.55;
        npc.limbs.forEach((limb, idx) => {
          limb.rotation.x = idx % 2 === 0 ? swing : -swing;
        });
      }
      if (npc.kind === "chase_couple" && npc.rightArm) {
        npc.rightArm.rotation.x = -2.2 + Math.sin(tSec * 12) * 0.4;
      } else if (npc.kind === "chase_police" && npc.rightArm) {
        npc.rightArm.rotation.x = -1.1 + Math.sin(tSec * 9) * 0.6;
      }

      // Dynamic collision + proximity sounds + occasional animal attack!
      const dx = playerPos.x - x;
      const dz = playerPos.z - z;
      const pDist = Math.hypot(dx, dz);

      // Project label for chase NPCs ONLY when player is within POPUP_RANGE
      if (npc.labelEl && npc.lines) {
        if (pDist > POPUP_RANGE) {
          hideProjectedLabel(npc.labelEl);
        } else {
          const bubble = npc.labelEl.firstElementChild as HTMLDivElement;
          if (Math.floor(tSec * 0.4 + npc.phaseOffset) % 2 === 0) {
            const lineIdx = Math.floor(tSec * 0.35 + npc.phaseOffset) % npc.lines.length;
            const nextLine = npc.lines[lineIdx];
            if (bubble.textContent !== nextLine) {
              bubble.textContent = nextLine;
            }
            bubble.classList.remove("hidden");
          }
          updateProjectedLabel(npc.labelEl, x, 2.05, z, camera, viewWidth, viewHeight);
        }
      }

      // Proximity audio (audible only within 7.5m, fades out when walking away)
      if (pDist < HEAR_RADIUS) {
        const vol = Math.pow(1 - pDist / HEAR_RADIUS, 1.5);
        if ((npc.kind === "cow" || npc.kind === "buffalo") && vol > soundVols.cow) soundVols.cow = vol;
        else if (npc.kind === "dog" && vol > soundVols.dog) soundVols.dog = vol;
        else if (npc.kind === "cat" && vol > soundVols.cat) soundVols.cat = vol;
        else if (npc.kind === "goat" && vol > soundVols.goat) soundVols.goat = vol;
        else if (npc.kind === "monkey" && vol > soundVols.monkey) soundVols.monkey = vol;
        else if (npc.kind === "rooster" && vol > soundVols.rooster) soundVols.rooster = vol;
        else if (npc.kind === "vendor" && vol > soundVols.sabji_wala) soundVols.sabji_wala = vol;
        else if ((npc.kind === "chase_couple" || npc.kind === "chase_police") && vol > soundVols.couple_run) {
          soundVols.couple_run = vol;
        }
      }

      // Solid body push-out (prevents walking inside animals or cart)
      const minSep = npc.radius + 0.42;
      if (pDist < minSep && pDist > 0.001) {
        const nx = dx / pDist;
        const nz = dz / pDist;
        const overlap = minSep - pDist;
        result.pushX += nx * overlap;
        result.pushZ += nz * overlap;

        // Aggressive animal charge/attack!
        if (npc.aggressive && syncedNowMs > npc.chargeCooldownUntil) {
          npc.chargeCooldownUntil = syncedNowMs + 5000;
          result.knockbackX += nx * 7.5;
          result.knockbackZ += nz * 7.5;
          if (npc.kind === "dog") {
            result.attackedBy = "Kutta peeche pad gaya!";
            audio.playBurst("dog", 0.9);
          } else if (npc.kind === "monkey") {
            result.attackedBy = "Bandar ne chashma chheen liya!";
            audio.playBurst("monkey", 0.9);
          } else if (npc.kind === "buffalo") {
            result.attackedBy = "Bhains ne dhakka maar diya!";
            audio.playBurst("cow", 0.9);
          } else {
            result.attackedBy = "Cow ne takkar maar di!";
            audio.playBurst("cow", 0.9);
          }
        }
      }
    }

    audio.updateSound("cow", soundVols.cow, 3500);
    audio.updateSound("dog", soundVols.dog, 2800);
    audio.updateSound("cat", soundVols.cat, 3200);
    audio.updateSound("goat", soundVols.goat, 3500);
    audio.updateSound("monkey", soundVols.monkey, 3000);
    audio.updateSound("rooster", soundVols.rooster, 4500);
    audio.updateSound("sabji_wala", soundVols.sabji_wala, 4000);
    audio.updateSound("couple_run", soundVols.couple_run, 4200);

    // 2. Update Neighbour Garbage Fight
    this.fightTimer += dt;
    if (this.fightTimer > 2.4) {
      this.fightTimer = 0;
      const f = this.fighters[this.activeThrower % this.fighters.length];
      const line = f.lines[Math.floor(Math.random() * f.lines.length)];
      const bubble = f.labelEl.firstElementChild as HTMLDivElement;
      bubble.textContent = line;
      bubble.classList.remove("hidden");

      // Throw garbage projectile if one of the first two neighbours
      if (this.activeThrower % this.fighters.length < 2) {
        const proj = this.projectiles.find((p) => !p.active);
        if (proj) {
          proj.active = true;
          proj.progress = 0;
          proj.start.copy(f.basePos).add(fightThrowOffset);
          proj.end.copy(f.targetHousePos);
          proj.mesh.visible = true;
        }
      }

      this.activeThrower++;
    }

    // Animate fighting arms & label projection (only when player is within POPUP_RANGE)
    this.fighters.forEach((f, idx) => {
      f.rightArm.rotation.x = -Math.abs(Math.sin(tSec * 6 + idx)) * 1.4;
      const fDist = playerPos.distanceTo(f.basePos);
      if (fDist < 8.5) {
        const fVol = Math.pow(1 - fDist / 8.5, 1.5);
        if (fVol > soundVols.yeah_boy) soundVols.yeah_boy = fVol;
      }
      if (fDist > POPUP_RANGE) {
        hideProjectedLabel(f.labelEl);
        return;
      }
      updateProjectedLabel(f.labelEl, f.basePos.x, f.basePos.y + 2.1, f.basePos.z, camera, viewWidth, viewHeight);
    });
    audio.updateSound("yeah_boy", soundVols.yeah_boy, 4500);

    // Animate flying garbage arcs
    for (const p of this.projectiles) {
      if (!p.active) continue;
      p.progress += dt * 1.1;
      if (p.progress >= 1) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      p.mesh.position.lerpVectors(p.start, p.end, p.progress);
      p.mesh.position.y += Math.sin(p.progress * Math.PI) * 2.2;
      p.mesh.rotation.x += dt * 6;
      p.mesh.rotation.y += dt * 5;
    }

    // 3. Update Chugli Aunties, Yoga Uncle & Gully Cricket Kid
    this.funnyTimer += dt;
    if (this.funnyTimer > 2.7 && this.funnyNpcs.length > 0) {
      this.funnyTimer = 0;
      const npc = this.funnyNpcs[this.activeFunnyIdx % this.funnyNpcs.length];
      const line = npc.lines[Math.floor(Math.random() * npc.lines.length)];
      const bubble = npc.labelEl.firstElementChild as HTMLDivElement;
      bubble.textContent = line;
      bubble.classList.remove("hidden");
      this.activeFunnyIdx++;
    }

    this.funnyNpcs.forEach((npc, idx) => {
      if (npc.kind === "aunty") {
        // Laughing & gossiping bob + hand gesture
        npc.rightArm.rotation.x = -0.6 - Math.abs(Math.sin(tSec * 5 + idx)) * 0.7;
        if (npc.head) npc.head.rotation.z = Math.sin(tSec * 7 + idx) * 0.14;
        npc.group.position.y = Math.abs(Math.sin(tSec * 8 + idx)) * 0.05;
      } else if (npc.kind === "yoga") {
        // Jumping-jack / laughing yoga
        npc.rightArm.rotation.z = Math.abs(Math.sin(tSec * 4)) * 2.3;
        npc.group.position.y = Math.abs(Math.sin(tSec * 4)) * 0.12;
      } else if (npc.kind === "police_beat") {
        // Swinging lathi down repeatedly
        npc.rightArm.rotation.x = -1.6 + Math.abs(Math.sin(tSec * 6.5)) * 1.8;
      } else if (npc.kind === "caught_boy") {
        // Ducking & shielding head
        npc.group.scale.y = 0.78 + Math.abs(Math.sin(tSec * 6.5)) * 0.12;
        npc.rightArm.rotation.x = -2.3;
      } else if (npc.kind === "caught_girl") {
        // Pleading with hands
        npc.rightArm.rotation.x = -1.0 + Math.sin(tSec * 5) * 0.35;
      } else {
        // Cricket bat swing
        npc.rightArm.rotation.x = -0.4 + Math.sin(tSec * 4.5) * 1.1;
      }

      const nDist = playerPos.distanceTo(npc.pos);
      if (npc.kind === "police_beat" && nDist < 8.5) {
        const pVol = Math.pow(1 - nDist / 8.5, 1.5);
        if (pVol > soundVols.police_beat) soundVols.police_beat = pVol;
      }

      if (nDist > POPUP_RANGE) {
        hideProjectedLabel(npc.labelEl);
        return;
      }
      updateProjectedLabel(npc.labelEl, npc.pos.x, npc.pos.y + 2.05, npc.pos.z, camera, viewWidth, viewHeight);
    });
    audio.updateSound("police_beat", soundVols.police_beat, 4500);

    // 4. Check Animal Poop (Gobar) expiry & player slip!
    for (const p of this.poopPiles) {
      if (!p.mesh.visible) continue;
      if (syncedNowMs > p.expiresAt) {
        p.mesh.visible = false;
        continue;
      }
      if (
        syncedNowMs > this.lastSlipAt &&
        Math.hypot(playerPos.x - p.x, playerPos.z - p.z) < 0.75 &&
        playerPos.y < 0.35
      ) {
        this.lastSlipAt = syncedNowMs + 4000;
        p.mesh.visible = false;
        audio.playBurst("fart", 0.9);
        result.attackedBy = "Chhee! Gobar pe pair pad gaya!";
        result.knockbackX += (Math.random() - 0.5) * 4;
        result.knockbackZ += (Math.random() - 0.5) * 4;
      }
    }

    return result;
  }
}
