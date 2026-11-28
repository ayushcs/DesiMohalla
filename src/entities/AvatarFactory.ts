import * as THREE from "three";
import { GLTFLoader, type GLTF } from "three/addons/loaders/GLTFLoader.js";
import * as SkeletonUtils from "three/addons/utils/SkeletonUtils.js";

export type AvatarGender = "male" | "female";

export interface AvatarRig {
  mesh: THREE.Group;
  mixer: THREE.AnimationMixer | null;
  idleAction: THREE.AnimationAction | null;
  walkAction: THREE.AnimationAction | null;
  limbs: {
    leftArm: THREE.Group;
    rightArm: THREE.Group;
    leftLeg: THREE.Group;
    rightLeg: THREE.Group;
  } | null;
  labelHeight: number;
}

const loader = new GLTFLoader();
const cachedGltf: Record<AvatarGender, GLTF | null> = { male: null, female: null };
let preloadPromise: Promise<void> | null = null;

async function tryLoadFirst(urls: string[]): Promise<GLTF | null> {
  for (const url of urls) {
    try {
      return await loader.loadAsync(url);
    } catch {
      // try next
    }
  }
  return null;
}

export function preloadAvatarModel(): Promise<void> {
  if (!preloadPromise) {
    preloadPromise = Promise.all([
      tryLoadFirst(["./models/male.glb", "./models/player.glb"]).then(
        (g) => (cachedGltf.male = g)
      ),
      tryLoadFirst(["./models/female.glb", "./models/player.glb"]).then(
        (g) => (cachedGltf.female = g)
      )
    ]).then(() => {});
  }
  return preloadPromise;
}

function makeBlobShadow(): THREE.Mesh {
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.38, 16),
    new THREE.MeshBasicMaterial({
      color: 0x000000,
      transparent: true,
      opacity: 0.28,
      depthWrite: false
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  return shadow;
}

function buildProceduralAvatar(outfitColorHex: string, gender: AvatarGender): AvatarRig {
  const root = new THREE.Group();
  root.add(makeBlobShadow());

  const isFemale = gender === "female";
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xe0a97b, roughness: 0.7 });
  const hairMat = new THREE.MeshStandardMaterial({
    color: isFemale ? 0x291711 : 0x1c1917,
    roughness: 0.85
  });
  const kurtaMat = new THREE.MeshStandardMaterial({ color: outfitColorHex, roughness: 0.65 });
  const pantMat = new THREE.MeshStandardMaterial({
    color: isFemale ? 0xf8fafc : 0x1e293b,
    roughness: 0.8
  });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 });

  // Torso (Kurta / Kurti)
  const torso = new THREE.Mesh(
    new THREE.BoxGeometry(isFemale ? 0.46 : 0.54, isFemale ? 0.78 : 0.72, 0.26),
    kurtaMat
  );
  torso.position.y = 1.02;
  torso.castShadow = true;
  root.add(torso);

  // Female Dupatta sash
  if (isFemale) {
    const dupattaMat = new THREE.MeshStandardMaterial({ color: 0xfde047, roughness: 0.7 });
    const sash = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.76, 0.3), dupattaMat);
    sash.position.set(0.14, 1.04, 0);
    sash.rotation.z = 0.28;
    root.add(sash);
  }

  // Head
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 14), skinMat);
  head.position.y = 1.58;
  head.castShadow = true;
  root.add(head);

  // Hair cap + Female bun
  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.238, 14, 14, 0, Math.PI * 2, 0, Math.PI * 0.58),
    hairMat
  );
  hair.position.y = 1.61;
  root.add(hair);

  if (isFemale) {
    const bun = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 10), hairMat);
    bun.position.set(0, 1.54, -0.22);
    root.add(bun);
  }

  function makeLimb(w: number, h: number, d: number, mat: THREE.Material, yOffset: number): THREE.Group {
    const pivot = new THREE.Group();
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.y = yOffset;
    m.castShadow = true;
    pivot.add(m);
    return pivot;
  }

  const armX = isFemale ? 0.31 : 0.36;
  const leftArm = makeLimb(0.14, 0.54, 0.14, kurtaMat, -0.24);
  leftArm.position.set(-armX, 1.32, 0);
  root.add(leftArm);

  const rightArm = makeLimb(0.14, 0.54, 0.14, kurtaMat, -0.24);
  rightArm.position.set(armX, 1.32, 0);
  root.add(rightArm);

  const leftLeg = makeLimb(0.18, 0.6, 0.18, pantMat, -0.3);
  leftLeg.position.set(-0.13, 0.66, 0);
  const shoeL = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.11, 0.25), shoeMat);
  shoeL.position.set(0, -0.6, 0.04);
  leftLeg.add(shoeL);
  root.add(leftLeg);

  const rightLeg = makeLimb(0.18, 0.6, 0.18, pantMat, -0.3);
  rightLeg.position.set(0.13, 0.66, 0);
  const shoeR = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.11, 0.25), shoeMat);
  shoeR.position.set(0, -0.6, 0.04);
  rightLeg.add(shoeR);
  root.add(rightLeg);

  return {
    mesh: root,
    mixer: null,
    idleAction: null,
    walkAction: null,
    limbs: { leftArm, rightArm, leftLeg, rightLeg },
    labelHeight: 2.15
  };
}

export function createAvatarRig(outfitColorHex: string, gender: AvatarGender = "male"): AvatarRig {
  const gltf = cachedGltf[gender];
  if (!gltf) {
    return buildProceduralAvatar(outfitColorHex, gender);
  }

  const wrapper = new THREE.Group();
  wrapper.add(makeBlobShadow());

  const model = SkeletonUtils.clone(gltf.scene);
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model);
  const size = new THREE.Vector3();
  box.getSize(size);
  const scale = 1.82 / Math.max(size.y, 0.001);
  model.scale.setScalar(scale);

  model.updateMatrixWorld(true);
  const scaledBox = new THREE.Box3().setFromObject(model);
  model.position.y -= scaledBox.min.y;
  model.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      obj.castShadow = true;
    }
  });
  wrapper.add(model);

  let mixer: THREE.AnimationMixer | null = null;
  let idleAction: THREE.AnimationAction | null = null;
  let walkAction: THREE.AnimationAction | null = null;

  if (gltf.animations.length > 0) {
    mixer = new THREE.AnimationMixer(model);
    const clips = gltf.animations;
    const walkClip = clips.find((c) => /walk|run|move/i.test(c.name)) || clips[0];
    const idleClip = clips.find((c) => /idle|stand|breath/i.test(c.name)) || null;
    if (walkClip) walkAction = mixer.clipAction(walkClip);
    if (idleClip && idleClip !== walkClip) {
      idleAction = mixer.clipAction(idleClip);
      idleAction.play();
    } else if (walkAction) {
      walkAction.play();
      walkAction.paused = true;
    }
  }

  return {
    mesh: wrapper,
    mixer,
    idleAction,
    walkAction,
    limbs: null,
    labelHeight: 2.2
  };
}
