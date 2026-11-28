import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { CollisionWorld } from "./Collision";

export interface MohallaWorldHandles {
  setNightMode: (night: boolean) => void;
  isNight: () => boolean;
  propsReady: Promise<void>;
}

function createSignTexture(title: string, subtitle: string, bgHex: string, textHex: string): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 160;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = textHex;
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, canvas.width - 16, canvas.height - 16);

  ctx.fillStyle = textHex;
  ctx.font = "bold 46px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(title, canvas.width / 2, 62);

  ctx.font = "600 25px system-ui, sans-serif";
  ctx.fillText(subtitle, canvas.width / 2, 114);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createWindowEmissiveTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fde68a";
  ctx.fillRect(4, 4, 24, 24);
  ctx.fillRect(36, 4, 24, 24);
  ctx.fillRect(4, 36, 24, 24);
  ctx.fillRect(36, 36, 24, 24);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildMohallaWorld(
  scene: THREE.Scene,
  collision: CollisionWorld,
  isMobile: boolean
): MohallaWorldHandles {
  let nightMode = false;

  scene.background = new THREE.Color(0x87ceeb);
  scene.fog = new THREE.Fog(0x87ceeb, 48, 145);

  const hemiLight = new THREE.HemisphereLight(0xfffbeb, 0x475569, 0.9);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xfff7ed, 1.35);
  sunLight.position.set(34, 52, 28);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(isMobile ? 512 : 1024, isMobile ? 512 : 1024);
  sunLight.shadow.camera.near = 5;
  sunLight.shadow.camera.far = 160;
  const shadowExtent = 68;
  sunLight.shadow.camera.left = -shadowExtent;
  sunLight.shadow.camera.right = shadowExtent;
  sunLight.shadow.camera.top = shadowExtent;
  sunLight.shadow.camera.bottom = -shadowExtent;
  sunLight.shadow.bias = -0.0006;
  scene.add(sunLight);

  // Night Stars
  const starsGeo = new THREE.BufferGeometry();
  const starPositions: number[] = [];
  for (let i = 0; i < 320; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.random() * Math.PI * 0.44;
    const r = 130;
    starPositions.push(
      r * Math.sin(phi) * Math.cos(theta),
      r * Math.cos(phi) + 10,
      r * Math.sin(phi) * Math.sin(theta)
    );
  }
  starsGeo.setAttribute("position", new THREE.Float32BufferAttribute(starPositions, 3));
  const starsMat = new THREE.PointsMaterial({ color: 0xffffff, size: 0.9, transparent: true, opacity: 0 });
  scene.add(new THREE.Points(starsGeo, starsMat));

  // Shared Materials
  const outerDirtMat = new THREE.MeshStandardMaterial({ color: 0xb89f7d, roughness: 0.96 });
  const pavedMohallaMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.9 });
  const roadMat = new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.92 });
  const chowkMat = new THREE.MeshStandardMaterial({ color: 0xd6b88d, roughness: 0.88 });
  const chabutraMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.85 });
  const brickWallMat = new THREE.MeshStandardMaterial({ color: 0x9a3412, roughness: 0.88 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.85 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.85 });
  const gateIronMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.5, roughness: 0.45 });
  const gateFrameMat = new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.8 });
  const windowEmissiveTex = createWindowEmissiveTexture();
  const windowMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    emissive: new THREE.Color(0xfde68a),
    emissiveMap: windowEmissiveTex,
    emissiveIntensity: 0,
    roughness: 0.4
  });

  // Base earthy Mohalla ground (spacious 220x220)
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(220, 220), outerDirtMat);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  // Spacious Paved Mohalla Courtyard Blocks (4 quadrants)
  const blockPads: [number, number][] = [
    [-34, -34],
    [34, -34],
    [-34, 34],
    [34, 34]
  ];
  blockPads.forEach(([px, pz]) => {
    const pad = new THREE.Mesh(new THREE.BoxGeometry(52, 0.08, 52), pavedMohallaMat);
    pad.position.set(px, 0.04, pz);
    pad.receiveShadow = true;
    scene.add(pad);
  });

  // Dedicated Green Park in SW quadrant (-34, 34)
  const parkLawn = new THREE.Mesh(
    new THREE.PlaneGeometry(22, 22),
    new THREE.MeshStandardMaterial({ color: 0x4d7c47, roughness: 0.95 })
  );
  parkLawn.rotation.x = -Math.PI / 2;
  parkLawn.position.set(-34, 0.09, 34);
  parkLawn.receiveShadow = true;
  scene.add(parkLawn);

  // Wider Main Galis (11m wide, 128m long)
  const galiH = new THREE.Mesh(new THREE.PlaneGeometry(128, 11), roadMat);
  galiH.rotation.x = -Math.PI / 2;
  galiH.position.y = 0.05;
  galiH.receiveShadow = true;
  scene.add(galiH);

  const galiV = new THREE.Mesh(new THREE.PlaneGeometry(11, 128), roadMat);
  galiV.rotation.x = -Math.PI / 2;
  galiV.position.y = 0.055;
  galiV.receiveShadow = true;
  scene.add(galiV);

  // Central Mohalla Chowk
  const chowk = new THREE.Mesh(new THREE.CylinderGeometry(13.5, 13.8, 0.12, 32), chowkMat);
  chowk.position.set(0, 0.06, 0);
  chowk.receiveShadow = true;
  scene.add(chowk);
  collision.addFloor(-13.5, 13.5, -13.5, 13.5, 0.12);

  // Peepal Tree Chabutra
  const chabutra = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.45, 5.8), chabutraMat);
  chabutra.position.set(0, 0.34, 0);
  chabutra.castShadow = true;
  chabutra.receiveShadow = true;
  scene.add(chabutra);
  collision.addFloor(-2.9, 2.9, -2.9, 2.9, 0.56);
  collision.addBox(0, 0, 1.2, 1.2, 4.5, 0.56);

  const peepalTrunk = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.58, 3.6, 8), woodMat);
  peepalTrunk.position.set(0, 2.35, 0);
  peepalTrunk.castShadow = true;
  scene.add(peepalTrunk);

  const leafMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.85 });
  const crownOffsets: [number, number, number, number][] = [
    [0, 4.8, 0, 2.7],
    [-1.4, 4.3, 0.8, 1.9],
    [1.4, 4.4, -0.7, 1.9],
    [0.3, 4.3, 1.3, 1.7]
  ];
  crownOffsets.forEach(([cx, cy, cz, r]) => {
    const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), leafMat);
    crown.position.set(cx, cy, cz);
    crown.castShadow = true;
    scene.add(crown);
  });

  function addGateToFace(
    group: THREE.Group,
    w: number,
    d: number,
    face: "south" | "north" | "east" | "west",
    isShopShutter: boolean
  ) {
    const gateGroup = new THREE.Group();
    const gateW = isShopShutter ? 2.6 : 1.8;
    const gateH = isShopShutter ? 2.2 : 2.3;

    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(gateW + 0.24, gateH + 0.14, 0.16),
      gateFrameMat
    );
    frame.position.y = gateH / 2;
    gateGroup.add(frame);

    if (isShopShutter) {
      const shutter = new THREE.Mesh(
        new THREE.BoxGeometry(gateW, gateH, 0.18),
        new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.4, roughness: 0.5 })
      );
      shutter.position.y = gateH / 2;
      gateGroup.add(shutter);
    } else {
      const panel = new THREE.Mesh(new THREE.BoxGeometry(gateW, gateH, 0.18), woodMat);
      panel.position.y = gateH / 2;
      gateGroup.add(panel);

      for (let bx = -gateW * 0.35; bx <= gateW * 0.35; bx += 0.28) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.06, gateH - 0.2, 0.22), gateIronMat);
        bar.position.set(bx, gateH / 2, 0);
        gateGroup.add(bar);
      }
      const handleL = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 8), gateIronMat);
      handleL.position.set(-0.14, 1.05, 0.12);
      const handleR = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 8), gateIronMat);
      handleR.position.set(0.14, 1.05, 0.12);
      gateGroup.add(handleL, handleR);
    }

    if (face === "south") gateGroup.position.set(0, 0.08, d / 2 + 0.04);
    else if (face === "north") {
      gateGroup.rotation.y = Math.PI;
      gateGroup.position.set(0, 0.08, -d / 2 - 0.04);
    } else if (face === "east") {
      gateGroup.rotation.y = Math.PI / 2;
      gateGroup.position.set(w / 2 + 0.04, 0.08, 0);
    } else {
      gateGroup.rotation.y = -Math.PI / 2;
      gateGroup.position.set(-w / 2 - 0.04, 0.08, 0);
    }
    group.add(gateGroup);
  }

  function addMohallaBuilding(opts: {
    x: number;
    z: number;
    w: number;
    d: number;
    h: number;
    wallColor: number;
    accentColor: number;
    signTitle?: string;
    signSub?: string;
    gateFace?: "south" | "north" | "east" | "west";
    isShop?: boolean;
    withWalkableRoof?: boolean;
  }) {
    const group = new THREE.Group();
    const wallMat = new THREE.MeshStandardMaterial({ color: opts.wallColor, roughness: 0.82 });
    const accentMat = new THREE.MeshStandardMaterial({ color: opts.accentColor, roughness: 0.7 });

    const body = new THREE.Mesh(new THREE.BoxGeometry(opts.w, opts.h, opts.d), wallMat);
    body.position.y = opts.h / 2;
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    const parapet = new THREE.Mesh(new THREE.BoxGeometry(opts.w + 0.3, 0.45, opts.d + 0.3), accentMat);
    parapet.position.y = opts.h + 0.15;
    parapet.castShadow = true;
    group.add(parapet);

    const tank = new THREE.Mesh(
      new THREE.CylinderGeometry(0.55, 0.55, 1.1, 10),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.6 })
    );
    tank.position.set(-opts.w * 0.25, opts.h + 0.75, -opts.d * 0.25);
    tank.castShadow = true;
    group.add(tank);

    const winPositions = [-opts.w * 0.28, opts.w * 0.28];
    winPositions.forEach((wx) => {
      const winFront = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 1.05), windowMat);
      winFront.position.set(wx, opts.h * 0.65, opts.d / 2 + 0.02);
      group.add(winFront);

      const winBack = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 1.05), windowMat);
      winBack.rotation.y = Math.PI;
      winBack.position.set(wx, opts.h * 0.65, -opts.d / 2 - 0.02);
      group.add(winBack);
    });

    const face = opts.gateFace ?? "south";
    addGateToFace(group, opts.w, opts.d, face, Boolean(opts.isShop));

    if (opts.signTitle) {
      const signTex = createSignTexture(opts.signTitle, opts.signSub ?? "", "#fef3c7", "#9a3412");
      const signMesh = new THREE.Mesh(
        new THREE.BoxGeometry(Math.min(opts.w * 0.78, 5.2), 1.15, 0.14),
        new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.5 })
      );
      const awning = new THREE.Mesh(
        new THREE.BoxGeometry(Math.min(opts.w * 0.85, 5.8), 0.14, 1.6),
        accentMat
      );
      if (face === "south") {
        signMesh.position.set(0, 3.3, opts.d / 2 + 0.1);
        awning.position.set(0, 2.5, opts.d / 2 + 0.8);
      } else if (face === "north") {
        signMesh.rotation.y = Math.PI;
        signMesh.position.set(0, 3.3, -opts.d / 2 - 0.1);
        awning.position.set(0, 2.5, -opts.d / 2 - 0.8);
      } else if (face === "east") {
        signMesh.rotation.y = Math.PI / 2;
        signMesh.position.set(opts.w / 2 + 0.1, 3.3, 0);
        awning.rotation.y = Math.PI / 2;
        awning.position.set(opts.w / 2 + 0.8, 2.5, 0);
      } else {
        signMesh.rotation.y = -Math.PI / 2;
        signMesh.position.set(-opts.w / 2 - 0.1, 3.3, 0);
        awning.rotation.y = Math.PI / 2;
        awning.position.set(-opts.w / 2 - 0.8, 2.5, 0);
      }
      group.add(signMesh, awning);
    }

    group.position.set(opts.x, 0, opts.z);
    scene.add(group);
    collision.addBox(opts.x, opts.z, opts.w, opts.d, opts.h, 0);

    if (opts.withWalkableRoof) {
      collision.addFloor(
        opts.x - opts.w / 2,
        opts.x + opts.w / 2,
        opts.z - opts.d / 2,
        opts.z + opts.d / 2,
        opts.h + 0.2
      );
      const steps = 8;
      const stepH = (opts.h + 0.2) / steps;
      const stepD = 0.75;
      const stairX = opts.x + opts.w / 2 + 0.75;
      for (let i = 0; i < steps; i++) {
        const sy = (i + 1) * stepH;
        const sz = opts.z - opts.d / 2 + i * stepD + stepD / 2;
        const stepMesh = new THREE.Mesh(new THREE.BoxGeometry(1.4, sy, stepD), roofMat);
        stepMesh.position.set(stairX, sy / 2, sz);
        stepMesh.castShadow = true;
        stepMesh.receiveShadow = true;
        scene.add(stepMesh);
        collision.addFloor(stairX - 0.7, stairX + 0.7, sz - stepD / 2, sz + stepD / 2, sy);
      }
    }
  }

  // Spaciously spaced inner & outer Mohalla Buildings
  addMohallaBuilding({
    x: -20,
    z: -20,
    w: 9.5,
    d: 8.5,
    h: 4.4,
    wallColor: 0xfde68a,
    accentColor: 0xdc2626,
    signTitle: "SHARMA KIRANA",
    signSub: "Atta • Dal • Chai • Recharge",
    gateFace: "south",
    isShop: true,
    withWalkableRoof: true
  });

  addMohallaBuilding({
    x: 20,
    z: -21,
    w: 10,
    d: 8.5,
    h: 7.2,
    wallColor: 0xfed7aa,
    accentColor: 0xea580c,
    signTitle: "GUPTA NIWAS",
    signSub: "House No. 42",
    gateFace: "south"
  });

  addMohallaBuilding({
    x: -18,
    z: 18,
    w: 9,
    d: 9,
    h: 5.5,
    wallColor: 0xbae6fd,
    accentColor: 0x0284c7,
    signTitle: "DESI DAIRY",
    signSub: "Taaza Doodh • Lassi • Paneer",
    gateFace: "north",
    isShop: true
  });

  addMohallaBuilding({
    x: 20,
    z: 20,
    w: 9.5,
    d: 8.5,
    h: 6.4,
    wallColor: 0xfbcfe8,
    accentColor: 0xdb2777,
    signTitle: "RANGILA BAZAAR",
    signSub: "Kapde • Tailors • Jutti",
    gateFace: "north",
    isShop: true
  });

  // Outer Mohalla houses (spaced out at ±44)
  addMohallaBuilding({ x: -44, z: -20, w: 9, d: 8.5, h: 4.8, wallColor: 0xd9f99d, accentColor: 0x16a34a, gateFace: "south" });
  addMohallaBuilding({ x: 44, z: -21, w: 9, d: 8.5, h: 5.2, wallColor: 0xe9d5ff, accentColor: 0x9333ea, gateFace: "south" });
  addMohallaBuilding({ x: -46, z: 18, w: 9, d: 8.5, h: 4.6, wallColor: 0xfef08a, accentColor: 0xca8a04, gateFace: "north" });
  addMohallaBuilding({ x: 44, z: 20, w: 9, d: 8.5, h: 5.8, wallColor: 0xfecaca, accentColor: 0xb91c1c, gateFace: "north" });

  // Brick Compound Boundary Walls at ±63
  const boundarySegments: [number, number, number, number][] = [
    [0, -63, 126, 0.9],
    [0, 63, 126, 0.9],
    [-63, 0, 0.9, 126],
    [63, 0, 0.9, 126]
  ];
  boundarySegments.forEach(([bx, bz, bw, bd]) => {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(bw, 2.0, bd), brickWallMat);
    wall.position.set(bx, 1.0, bz);
    wall.castShadow = true;
    wall.receiveShadow = true;
    scene.add(wall);
  });

  // Raju Chai Tapri (NE edge of Chowk, clear of roads)
  const tapriGroup = new THREE.Group();
  const tapriCounter = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.0, 1.3), woodMat);
  tapriCounter.position.y = 0.5;
  tapriCounter.castShadow = true;
  tapriGroup.add(tapriCounter);

  const tapriCanopy = new THREE.Mesh(
    new THREE.BoxGeometry(3.8, 0.14, 2.2),
    new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.7 })
  );
  tapriCanopy.position.y = 2.6;
  tapriCanopy.castShadow = true;
  tapriGroup.add(tapriCanopy);

  [
    [-1.6, -0.8],
    [1.6, -0.8],
    [-1.6, 0.8],
    [1.6, 0.8]
  ].forEach(([px, pz]) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.6, 6), woodMat);
    post.position.set(px, 1.3, pz);
    tapriGroup.add(post);
  });

  const chaiSign = new THREE.Mesh(
    new THREE.PlaneGeometry(3.0, 0.85),
    new THREE.MeshStandardMaterial({
      map: createSignTexture("RAJU CHAI TAPRI", "Cutting Chai ₹10 • Bun Maska", "#7c2d12", "#fef3c7"),
      roughness: 0.5
    })
  );
  chaiSign.position.set(0, 2.25, 1.12);
  tapriGroup.add(chaiSign);
  tapriGroup.position.set(10.5, 0, -10.5);
  scene.add(tapriGroup);
  collision.addBox(10.5, -10.5, 3.6, 1.8, 2.6, 0);

  // Parked Auto-Rickshaw near Chowk (-10.5, 10.5)
  const autoGroup = new THREE.Group();
  const autoGreen = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.6 });
  const autoYellow = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.5 });
  const autoBase = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.8, 2.4), autoGreen);
  autoBase.position.y = 0.65;
  autoBase.castShadow = true;
  const autoHood = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.85, 2.1), autoYellow);
  autoHood.position.set(0, 1.45, -0.1);
  autoHood.castShadow = true;
  autoGroup.add(autoBase, autoHood);
  autoGroup.position.set(-10.5, 0, 10.5);
  autoGroup.rotation.y = 0.45;
  scene.add(autoGroup);
  collision.addBox(-10.5, 10.5, 2.0, 2.4, 2.0, 0);

  // Instanced Neem Trees (carefully placed with ZERO overlap with posters/houses/fight)
  const treeCoords: [number, number][] = [
    [-32, -9],
    [32, -9],
    [-32, 9],
    [32, 9],
    [-9, -32],
    [9, -32],
    [-9, 32],
    [9, 32]
  ];
  const trunkInst = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.22, 0.32, 2.2, 7),
    woodMat,
    treeCoords.length
  );
  const crownInst = new THREE.InstancedMesh(
    new THREE.DodecahedronGeometry(1.5, 0),
    leafMat,
    treeCoords.length
  );
  trunkInst.castShadow = true;
  crownInst.castShadow = true;
  const dummy = new THREE.Object3D();
  treeCoords.forEach(([tx, tz], idx) => {
    dummy.position.set(tx, 1.1, tz);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(tx, 2.9, tz);
    dummy.updateMatrix();
    crownInst.setMatrixAt(idx, dummy.matrix);

    collision.addBox(tx, tz, 1.0, 1.0, 3.5, 0);
  });
  scene.add(trunkInst, crownInst);

  // Streetlamps along wider galis
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.5, roughness: 0.4 });
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: new THREE.Color(0xfde047),
    emissiveIntensity: 0
  });
  const lampSpots: [number, number][] = [
    [-6.5, -12],
    [6.5, -12],
    [-6.5, 12],
    [6.5, 12],
    [-26, -6.5],
    [26, -6.5],
    [-26, 6.5],
    [26, 6.5]
  ];
  const lampLights: THREE.PointLight[] = [];

  lampSpots.forEach(([lx, lz], idx) => {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 4.4, 7), poleMat);
    pole.position.set(lx, 2.2, lz);
    scene.add(pole);

    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 10), bulbMat);
    bulb.position.set(lx, 4.5, lz);
    scene.add(bulb);

    collision.addBox(lx, lz, 0.4, 0.4, 4.4, 0);

    if (idx < 4) {
      const pLight = new THREE.PointLight(0xfde047, 0, 22, 1.5);
      pLight.position.set(lx, 4.2, lz);
      scene.add(pLight);
      lampLights.push(pLight);
    }
  });

  // Cleanly placed Mohalla Wall Posters (mounted directly on house/compound walls, zero overlap!)
  const poster1 = new THREE.Mesh(
    new THREE.PlaneGeometry(3.4, 1.15),
    new THREE.MeshStandardMaterial({
      map: createSignTexture("YAHAN KOODA MANA HAI", "(Phir bhi sab phenkte hain!)", "#fee2e2", "#991b1b"),
      roughness: 0.6
    })
  );
  poster1.position.set(32, 2.3, -16.6); // On Gupta/Outer courtyard wall area? Wait: mounted on Gupta Niwas East Wall!
  poster1.rotation.y = Math.PI / 2;
  poster1.position.set(25.1, 2.2, -21);
  scene.add(poster1);

  const poster2 = new THREE.Mesh(
    new THREE.PlaneGeometry(3.2, 1.1),
    new THREE.MeshStandardMaterial({
      map: createSignTexture("SHARMA JI KA BETA", "Scored 99.9% • Tumhara Kya Hua?", "#e0f2fe", "#075985"),
      roughness: 0.6
    })
  );
  poster2.rotation.y = -Math.PI / 2;
  poster2.position.set(-24.9, 2.4, -20);
  scene.add(poster2);

  // Funny @mr_devil_aking Photo Posters & Laapata Billboards across the Mohalla
  interface PosterSpec {
    headline: string;
    line1: string;
    line2: string;
    line3?: string;
    bg: string;
    accent: string;
    isLaapata?: boolean;
  }

  function makeDevilPosterMaterial(cfg: PosterSpec) {
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 256;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = cfg.bg;
    ctx.fillRect(0, 0, 512, 256);
    ctx.strokeStyle = cfg.accent;
    ctx.lineWidth = 10;
    ctx.strokeRect(6, 6, 500, 244);

    if (cfg.isLaapata) {
      ctx.fillStyle = cfg.accent;
      ctx.fillRect(198, 18, 294, 42);
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 23px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(cfg.headline, 345, 47);
    } else {
      ctx.fillStyle = cfg.accent;
      ctx.font = "bold 22px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(cfg.headline, 348, 56);
    }

    ctx.fillStyle = "#0f172a";
    ctx.font = "bold 23px system-ui, sans-serif";
    ctx.fillText(cfg.line1, 348, cfg.isLaapata ? 96 : 118);
    ctx.font = "600 19px system-ui, sans-serif";
    ctx.fillText(cfg.line2, 348, cfg.isLaapata ? 134 : 162);
    if (cfg.line3) {
      ctx.fillStyle = cfg.accent;
      ctx.font = "bold 18px system-ui, sans-serif";
      ctx.fillText(cfg.line3, 348, cfg.isLaapata ? 204 : 206);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return {
      tex,
      ctx,
      cfg,
      mat: new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55, side: THREE.DoubleSide })
    };
  }

  const wallPosterSpots: {
    x: number;
    y: number;
    z: number;
    rotY: number;
    spec: PosterSpec;
  }[] = [
    {
      x: -15.15,
      y: 2.3,
      z: -20.0,
      rotY: Math.PI / 2,
      spec: {
        headline: "MOHALLA KA ASLI HERO!",
        line1: "Follow @mr_devil_aking",
        line2: "on Insta (warna chai band!)",
        bg: "#fef08a",
        accent: "#b91c1c"
      }
    },
    {
      x: 14.9,
      y: 2.5,
      z: -21.0,
      rotY: -Math.PI / 2,
      spec: {
        headline: "SHARMA JI KA BETA? NAHI!",
        line1: "Follow @mr_devil_aking",
        line2: "on Instagram for VIP swag!",
        bg: "#dbeafe",
        accent: "#1d4ed8"
      }
    },
    {
      x: -13.4,
      y: 2.4,
      z: 18.0,
      rotY: Math.PI / 2,
      spec: {
        headline: "FREE KI ADVICE CHAHIYE?",
        line1: "Follow @mr_devil_aking",
        line2: "on Insta — 100% Desi Vibes!",
        bg: "#fce7f3",
        accent: "#be185d"
      }
    },
    {
      x: 15.15,
      y: 2.4,
      z: 20.0,
      rotY: -Math.PI / 2,
      spec: {
        headline: "WIFI PASSWORD CHAHIYE?",
        line1: "Pehle @mr_devil_aking ko",
        line2: "Insta pe follow karo! 😂",
        bg: "#dcfce7",
        accent: "#15803d"
      }
    },
    {
      x: 12.0,
      y: 1.15,
      z: -62.45,
      rotY: 0,
      spec: {
        headline: "CHUGLI AUNTY BREAKING NEWS",
        line1: "@mr_devil_aking ka swag",
        line2: "sabse tez! Follow on Insta!",
        bg: "#ffedd5",
        accent: "#c2410c"
      }
    },
    {
      x: -12.0,
      y: 1.15,
      z: 62.45,
      rotY: Math.PI,
      spec: {
        headline: "AAJ KA SU-VICHAR:",
        line1: "Follow @mr_devil_aking",
        line2: "warna bhains peeche padegi!",
        bg: "#f3e8ff",
        accent: "#7e22ce"
      }
    },
    {
      x: -62.45,
      y: 1.15,
      z: 12.0,
      rotY: Math.PI / 2,
      spec: {
        headline: "AALOO ₹20/KG, SWAG FREE!",
        line1: "Insta: @mr_devil_aking",
        line2: "Follow karo warna kachra phekunga!",
        bg: "#fef9c3",
        accent: "#854d0e"
      }
    },
    {
      x: 62.45,
      y: 1.15,
      z: -12.0,
      rotY: -Math.PI / 2,
      spec: {
        headline: "PARK MEIN POLICE AAYI!",
        line1: "Bhaago aur @mr_devil_aking",
        line2: "ko Insta pe follow karo!",
        bg: "#e0f2fe",
        accent: "#0369a1"
      }
    }
  ];

  const billboardSpots: {
    x: number;
    z: number;
    rotY: number;
    spec: PosterSpec;
  }[] = [
    {
      x: 11.5,
      z: 7.5,
      rotY: -Math.PI / 4,
      spec: {
        headline: "LAAPATA! (MISSING)",
        line1: "Naam: @mr_devil_aking",
        line2: "Chai Tapri pe udhaar maangte dikhe!",
        line3: "Inaam: 1 Cutting Chai + Follow!",
        bg: "#fef2f2",
        accent: "#dc2626",
        isLaapata: true
      }
    },
    {
      x: -24.0,
      z: -6.8,
      rotY: 0,
      spec: {
        headline: "LAAPATA! DHOONDH KE LAO!",
        line1: "Insta: @mr_devil_aking",
        line2: "Bina WiFi ke ghar se bhaag gaye!",
        line3: "Inaam: 2 Samosa (extra chutney)",
        bg: "#fffbeb",
        accent: "#b45309",
        isLaapata: true
      }
    },
    {
      x: 7.2,
      z: 26.0,
      rotY: -Math.PI / 2,
      spec: {
        headline: "SAVDHAAN! LAAPATA HERO!",
        line1: "@mr_devil_aking (Insta)",
        line2: "Bandar ne chashma chheen liya!",
        line3: "Follow karo warna gobar milega!",
        bg: "#fef2f2",
        accent: "#991b1b",
        isLaapata: true
      }
    }
  ];

  const allPosterEntries: ReturnType<typeof makeDevilPosterMaterial>[] = [];
  const devilPosterGeo = new THREE.PlaneGeometry(3.2, 1.6);

  wallPosterSpots.forEach((spot) => {
    const entry = makeDevilPosterMaterial(spot.spec);
    allPosterEntries.push(entry);
    const mesh = new THREE.Mesh(devilPosterGeo, entry.mat);
    mesh.position.set(spot.x, spot.y, spot.z);
    mesh.rotation.y = spot.rotY;
    scene.add(mesh);
  });

  const billboardGeo = new THREE.BoxGeometry(4.2, 2.1, 0.14);
  billboardSpots.forEach((spot) => {
    const entry = makeDevilPosterMaterial(spot.spec);
    allPosterEntries.push(entry);
    const bbGroup = new THREE.Group();
    const board = new THREE.Mesh(billboardGeo, entry.mat);
    board.position.y = 2.85;
    board.castShadow = true;
    bbGroup.add(board);

    [-1.5, 1.5].forEach((px) => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 2.8, 7), poleMat);
      post.position.set(px, 1.4, 0);
      bbGroup.add(post);
    });

    bbGroup.position.set(spot.x, 0, spot.z);
    bbGroup.rotation.y = spot.rotY;
    scene.add(bbGroup);
    collision.addBox(spot.x, spot.z, 1.2, 1.2, 3.8, 0);
  });

  const devilImg = new Image();
  devilImg.src = "./images/devil_aking.jpg";
  devilImg.onload = () => {
    allPosterEntries.forEach(({ tex, ctx, cfg }) => {
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(20, 22, 166, 212, 14);
      ctx.clip();
      ctx.drawImage(devilImg, 20, 22, 166, 212);
      ctx.restore();
      ctx.strokeStyle = cfg.accent;
      ctx.lineWidth = 5;
      ctx.strokeRect(20, 22, 166, 212);
      tex.needsUpdate = true;
    });
  };

  // Uploaded Mayapuri Welcome & "These Two Guys" Billboards everywhere
  const texLoader = new THREE.TextureLoader();
  const bannerUrls = [
    "./images/banner_mayapuri_1.jpg",
    "./images/banner_devs.jpg",
    "./images/banner_mayapuri_2.jpg"
  ];
  const bannerMats = bannerUrls.map((url) => {
    const tex = texLoader.load(url);
    tex.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5, side: THREE.DoubleSide });
  });

  const promoBillboardSpots: { x: number; z: number; rotY: number; matIdx: number }[] = [
    { x: -11.5, z: -7.5, rotY: Math.PI / 4, matIdx: 2 },   // Chowk NW corner (Ayush / DevilAking)
    { x: 7.5, z: -18.0, rotY: 0, matIdx: 1 },              // North Gali (Designed & Developed by These Two Guys)
    { x: -7.5, z: 18.0, rotY: Math.PI, matIdx: 0 },        // South Gali (Mayapuri Welcome 1)
    { x: 22.0, z: 6.8, rotY: Math.PI, matIdx: 1 },         // East Gali (These Two Guys)
    { x: -22.0, z: 6.8, rotY: Math.PI, matIdx: 2 },        // West Gali (Mayapuri Welcome 2)
    { x: -7.5, z: -42.0, rotY: Math.PI / 2, matIdx: 0 },   // Far North Gali
    { x: 7.5, z: 42.0, rotY: -Math.PI / 2, matIdx: 1 },    // Far South Gali
    { x: -42.0, z: -6.8, rotY: 0, matIdx: 2 },             // Far West Gali
    { x: 42.0, z: -6.8, rotY: 0, matIdx: 0 }               // Far East Gali
  ];

  const promoBoardGeo = new THREE.BoxGeometry(4.8, 2.7, 0.16);
  promoBillboardSpots.forEach((spot) => {
    const bbGroup = new THREE.Group();
    const board = new THREE.Mesh(promoBoardGeo, bannerMats[spot.matIdx]);
    board.position.y = 3.1;
    board.castShadow = true;
    bbGroup.add(board);

    [-1.8, 1.8].forEach((px) => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 3.0, 7), poleMat);
      post.position.set(px, 1.5, 0);
      bbGroup.add(post);
    });

    bbGroup.position.set(spot.x, 0, spot.z);
    bbGroup.rotation.y = spot.rotY;
    scene.add(bbGroup);
    collision.addBox(spot.x, spot.z, 1.2, 1.2, 4.2, 0);
  });

  // Mount banners on outer Mohalla building walls as well
  const wallBannerGeo = new THREE.PlaneGeometry(4.6, 2.6);
  const wallBannerSpots: { x: number; y: number; z: number; rotY: number; matIdx: number }[] = [
    { x: -44.0, y: 2.6, z: -15.68, rotY: 0, matIdx: 0 },
    { x: 44.0, y: 2.6, z: -16.68, rotY: 0, matIdx: 1 },
    { x: -46.0, y: 2.6, z: 13.68, rotY: Math.PI, matIdx: 2 },
    { x: 44.0, y: 2.6, z: 15.68, rotY: Math.PI, matIdx: 1 }
  ];
  wallBannerSpots.forEach((spot) => {
    const mesh = new THREE.Mesh(wallBannerGeo, bannerMats[spot.matIdx]);
    mesh.position.set(spot.x, spot.y, spot.z);
    mesh.rotation.y = spot.rotY;
    scene.add(mesh);
  });

  // Load Static .glb Props (tracked in propsReady for the loading screen)
  const propLoader = new GLTFLoader();
  const propPromises: Promise<void>[] = [];

  function placeProp(opts: {
    file: string;
    x: number;
    z: number;
    y?: number;
    rotY?: number;
    targetHeight: number;
    collider?: [number, number, number];
    castShadow?: boolean;
  }) {
    if (opts.collider) {
      collision.addBox(opts.x, opts.z, opts.collider[0], opts.collider[1], opts.collider[2], opts.y ?? 0);
    }
    const p = propLoader
      .loadAsync(`./models/props/${opts.file}`)
      .then((gltf) => {
        const obj = gltf.scene;
        obj.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(obj);
        const size = new THREE.Vector3();
        box.getSize(size);
        const scale = opts.targetHeight / Math.max(size.y, 0.01);
        obj.scale.setScalar(scale);

        obj.updateMatrixWorld(true);
        const scaledBox = new THREE.Box3().setFromObject(obj);
        const center = new THREE.Vector3();
        scaledBox.getCenter(center);

        obj.position.set(opts.x - center.x, (opts.y ?? 0) - scaledBox.min.y, opts.z - center.z);
        if (opts.rotY) obj.rotation.y = opts.rotY;
        const shouldCast = Boolean(opts.castShadow);
        obj.traverse((child) => {
          if ((child as THREE.Mesh).isMesh) {
            child.castShadow = shouldCast;
            child.receiveShadow = true;
          }
        });
        scene.add(obj);
      })
      .catch(() => {});
    propPromises.push(p);
  }

  // Police Car near Park Chase & Lathi Scene (clear of trees & NPCs)
  placeProp({ file: "Police Car.glb", x: -16, z: 38, rotY: 0.35, targetHeight: 1.55, collider: [2.2, 4.2, 1.6], castShadow: true });
  // Motorcycle outside Sharma Kirana
  placeProp({ file: "Motorcycle.glb", x: -13.5, z: -15.0, rotY: -0.65, targetHeight: 1.1, collider: [1.0, 2.0, 1.1] });
  // ATM near Gupta Niwas
  placeProp({ file: "ATM.glb", x: 13.5, z: -16.5, rotY: 0, targetHeight: 2.0, collider: [1.0, 1.0, 2.0], castShadow: true });
  // Park & Chowk Benches
  placeProp({ file: "Bench.glb", x: -34, z: 22.5, rotY: 0, targetHeight: 0.85, collider: [1.8, 0.8, 0.9] });
  placeProp({ file: "Bench.glb", x: 8.0, z: -7.5, rotY: -0.78, targetHeight: 0.85, collider: [1.8, 0.8, 0.9] });
  // Neighbour Garbage Fight Dumpster, Trash Can & Bags (at x=30..36, z=-18..-15, zero tree overlap!)
  placeProp({ file: "Dumpster.glb", x: 32.0, z: -21.0, rotY: 0, targetHeight: 1.35, collider: [1.8, 1.2, 1.4], castShadow: true });
  placeProp({ file: "Trash Can.glb", x: 27.5, z: -21.0, rotY: 0, targetHeight: 0.95, collider: [0.7, 0.7, 1.0] });
  placeProp({ file: "trah bag grey.glb", x: 28.0, z: -16.2, rotY: 0.4, targetHeight: 0.55 });
  placeProp({ file: "trah bag grey.glb", x: 36.2, z: -16.5, rotY: 1.2, targetHeight: 0.55 });
  placeProp({ file: "trah bag grey.glb", x: 32.0, z: -18.0, rotY: 2.1, targetHeight: 0.5 });
  // Power Box, Flower Pots, AC & Rooftop Washing Line
  placeProp({ file: "Power Box.glb", x: -12.5, z: 14.0, rotY: Math.PI / 2, targetHeight: 1.5, collider: [0.9, 0.9, 1.5] });
  placeProp({ file: "Flower Pot.glb", x: 15.5, z: -16.0, targetHeight: 0.7 });
  placeProp({ file: "Flower Pot.glb", x: 16.0, z: 15.0, targetHeight: 0.7 });
  placeProp({ file: "Air conditioner.glb", x: 23.5, z: -16.6, y: 3.1, targetHeight: 0.65 });
  placeProp({ file: "Washing Line.glb", x: -20.0, z: -20.0, y: 4.6, rotY: 0.2, targetHeight: 1.5 });

  function setNightMode(night: boolean): void {
    nightMode = night;
    if (night) {
      (scene.background as THREE.Color).setHex(0x0b1120);
      if (scene.fog) scene.fog.color.setHex(0x0b1120);
      hemiLight.color.setHex(0x334155);
      hemiLight.groundColor.setHex(0x0f172a);
      hemiLight.intensity = 0.45;
      sunLight.color.setHex(0x93c5fd);
      sunLight.intensity = 0.35;
      starsMat.opacity = 0.9;
      windowMat.emissiveIntensity = 1.25;
      bulbMat.emissiveIntensity = 2.0;
      lampLights.forEach((l) => (l.intensity = 4.2));
    } else {
      (scene.background as THREE.Color).setHex(0x87ceeb);
      if (scene.fog) scene.fog.color.setHex(0x87ceeb);
      hemiLight.color.setHex(0xfffbeb);
      hemiLight.groundColor.setHex(0x475569);
      hemiLight.intensity = 0.9;
      sunLight.color.setHex(0xfff7ed);
      sunLight.intensity = 1.35;
      starsMat.opacity = 0;
      windowMat.emissiveIntensity = 0;
      bulbMat.emissiveIntensity = 0;
      lampLights.forEach((l) => (l.intensity = 0));
    }
  }

  return {
    setNightMode,
    isNight: () => nightMode,
    propsReady: Promise.all(propPromises).then(() => {})
  };
}
