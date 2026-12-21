import * as THREE from 'three';
import type { AritaEmotion } from '../robotics/commands';
import {
  CHASSIS_MATERIALS,
  type ChassisMaterialId,
  type SimulationAction,
} from '../robotics/physics';
import {
  createBrushedMetalTexture,
  createCarbonFiberTexture,
  createVisorDisplayController,
} from './textures';

export interface AritaRobotRig {
  root: THREE.Group;
  setMaterial: (materialId: ChassisMaterialId) => void;
  setHeightScale: (heightM: number) => void;
  setXRay: (enabled: boolean) => void;
  updateAnimation: (params: {
    dt: number;
    time: number;
    action: SimulationAction;
    actionVariant?: string;
    degraded: boolean;
    loadPct: number;
    speaking: boolean;
    lipAmplitude: number;
    strideHz: number;
    jumpApexM: number;
    emotion?: AritaEmotion;
    onJumpImpact?: () => void;
  }) => void;
  triggerJump: () => void;
  getHeadWorldPosition: (out: THREE.Vector3) => THREE.Vector3;
  dispose: () => void;
}

interface AttachedNervePulse {
  mesh: THREE.Mesh;
  curve: THREE.CatmullRomCurve3;
  offset: number;
  speed: number;
}

const _tmpVec = new THREE.Vector3();

/** Builds the composite articulated SuperARITA 3D humanoid robot with sculpted PBR armor, curved visor, internal QDD actuators, and limb-locked X-Ray neural conduits. */
export function buildAritaRobot(initialMaterial: ChassisMaterialId): AritaRobotRig {
  const root = new THREE.Group();
  root.name = 'SuperARITA_Root';

  const brushedTex = createBrushedMetalTexture(256);
  const carbonTex = createCarbonFiberTexture(128);
  const visor = createVisorDisplayController();

  const armorMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(CHASSIS_MATERIALS[initialMaterial].armorHex),
    metalness: CHASSIS_MATERIALS[initialMaterial].metalness,
    roughness: CHASSIS_MATERIALS[initialMaterial].roughness,
    clearcoat: CHASSIS_MATERIALS[initialMaterial].clearcoat,
    clearcoatRoughness: 0.22,
    bumpMap: brushedTex,
    bumpScale: 0.003,
  });

  const secondaryMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#192130'),
    map: carbonTex,
    metalness: 0.38,
    roughness: 0.42,
    clearcoat: 0.34,
  });

  const darkFrameMat = new THREE.MeshStandardMaterial({
    color: '#0d1320',
    metalness: 0.45,
    roughness: 0.62,
  });

  const darkRubberMat = new THREE.MeshStandardMaterial({
    color: '#0d111a',
    metalness: 0.08,
    roughness: 0.9,
  });

  const energyMat = new THREE.MeshStandardMaterial({
    color: '#06b6d4',
    emissive: '#06b6d4',
    emissiveIntensity: 2.0,
    roughness: 0.16,
    metalness: 0.15,
    toneMapped: false,
  });

  const visorGlassMat = new THREE.MeshPhysicalMaterial({
    map: visor.texture,
    emissiveMap: visor.texture,
    emissive: new THREE.Color('#ffffff'),
    emissiveIntensity: 1.35,
    roughness: 0.08,
    metalness: 0.1,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
  });

  const boneMat = new THREE.MeshStandardMaterial({
    color: '#64748b',
    metalness: 0.86,
    roughness: 0.28,
  });

  const qddHousingMat = new THREE.MeshStandardMaterial({
    color: '#1e293b',
    metalness: 0.9,
    roughness: 0.26,
  });

  const qddCopperMat = new THREE.MeshStandardMaterial({
    color: '#d97706',
    emissive: '#b45309',
    emissiveIntensity: 0.48,
    metalness: 0.95,
    roughness: 0.22,
  });

  const xrayShellMat = new THREE.MeshPhysicalMaterial({
    color: '#0ea5e9',
    emissive: '#0284c7',
    emissiveIntensity: 0.24,
    transparent: true,
    opacity: 0.13,
    roughness: 0.18,
    metalness: 0.1,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const nerveLineMat = new THREE.MeshBasicMaterial({
    color: '#22d3ee',
    transparent: true,
    opacity: 0.78,
    toneMapped: false,
  });

  const nervePulseMat = new THREE.MeshBasicMaterial({
    color: '#a5f3fc',
    toneMapped: false,
  });

  const shellMeshes: Array<{ mesh: THREE.Mesh; orig: THREE.Material }> = [];
  const registerShell = (mesh: THREE.Mesh, orig: THREE.Material = armorMat) => {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    shellMeshes.push({ mesh, orig });
    return mesh;
  };

  const nerveGroups: THREE.Group[] = [];
  const nervePulses: AttachedNervePulse[] = [];
  const pulseGeo = new THREE.SphereGeometry(0.011, 10, 10);

  const attachNervePath = (parent: THREE.Object3D, points: THREE.Vector3[], speed = 0.55) => {
    const grp = new THREE.Group();
    grp.visible = false;
    const curve = new THREE.CatmullRomCurve3(points);
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 18, 0.0048, 8, false), nerveLineMat);
    grp.add(tube);
    for (let i = 0; i < 2; i++) {
      const m = new THREE.Mesh(pulseGeo, nervePulseMat);
      grp.add(m);
      nervePulses.push({ mesh: m, curve, offset: i * 0.5, speed });
    }
    parent.add(grp);
    nerveGroups.push(grp);
  };

  const buildQddActuator = (radius: number, width: number, axis: 'x' | 'y' | 'z' = 'x') => {
    const grp = new THREE.Group();
    const housing = new THREE.Mesh(
      new THREE.CylinderGeometry(radius, radius, width, 24),
      qddHousingMat
    );
    const coil = new THREE.Mesh(
      new THREE.TorusGeometry(radius * 0.76, radius * 0.13, 12, 24),
      qddCopperMat
    );
    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.54, radius * 0.54, width * 1.08, 18),
      energyMat
    );
    if (axis === 'x') {
      housing.rotation.z = Math.PI / 2;
      coil.rotation.y = Math.PI / 2;
      cap.rotation.z = Math.PI / 2;
    } else if (axis === 'z') {
      housing.rotation.x = Math.PI / 2;
      cap.rotation.x = Math.PI / 2;
    }
    grp.add(housing, coil, cap);
    return grp;
  };

  const NOMINAL_HEIGHT = 1.78;
  const pelvis = new THREE.Group();
  pelvis.position.set(0, 0.94, 0);
  root.add(pelvis);

  // --- SCULPTED PELVIS ---
  const pelvisShape = new THREE.Shape();
  pelvisShape.moveTo(-0.135, 0.065);
  pelvisShape.lineTo(0.135, 0.065);
  pelvisShape.lineTo(0.115, -0.045);
  pelvisShape.lineTo(0.055, -0.08);
  pelvisShape.lineTo(-0.055, -0.08);
  pelvisShape.lineTo(-0.115, -0.045);
  pelvisShape.closePath();
  const pelvisGeo = new THREE.ExtrudeGeometry(pelvisShape, {
    depth: 0.155,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.016,
    bevelSegments: 3,
  });
  pelvisGeo.center();
  const pelvisShell = registerShell(new THREE.Mesh(pelvisGeo, armorMat));
  pelvis.add(pelvisShell);

  const pelvisBelt = registerShell(
    new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.118, 0.04, 24), secondaryMat),
    secondaryMat
  );
  pelvisBelt.scale.set(1.22, 1, 0.8);
  pelvisBelt.position.set(0, 0.072, 0);
  pelvis.add(pelvisBelt);

  const pelvisGlowL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.01, 0.012), energyMat);
  pelvisGlowL.position.set(-0.065, -0.005, 0.098);
  pelvisGlowL.rotation.z = 0.22;
  const pelvisGlowR = pelvisGlowL.clone();
  pelvisGlowR.position.x = 0.065;
  pelvisGlowR.rotation.z = -0.22;
  pelvis.add(pelvisGlowL, pelvisGlowR);

  const hipAxle = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.34, 14), boneMat);
  hipAxle.rotation.z = Math.PI / 2;
  pelvis.add(hipAxle);

  // --- SPINE, ABDOMEN & WAIST HYDRAULICS ---
  const spine = new THREE.Group();
  spine.position.set(0, 0.07, 0);
  pelvis.add(spine);

  const abdomenCore = registerShell(
    new THREE.Mesh(new THREE.CylinderGeometry(0.132, 0.105, 0.25, 22), secondaryMat),
    secondaryMat
  );
  abdomenCore.position.set(0, 0.12, 0);
  abdomenCore.scale.set(1.16, 1, 0.78);
  spine.add(abdomenCore);

  // Segmented carbon ab plates
  for (let i = 0; i < 3; i++) {
    const seg = registerShell(
      new THREE.Mesh(
        new THREE.CylinderGeometry(0.124 + i * 0.008, 0.116 + i * 0.008, 0.045, 20),
        armorMat
      )
    );
    seg.scale.set(1.15, 1, 0.8);
    seg.position.set(0, 0.055 + i * 0.058, 0.008);
    spine.add(seg);
  }

  // Side hydraulic struts bridging pelvis to ribcage
  for (const side of [-1, 1]) {
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.24, 10), qddCopperMat);
    strut.position.set(side * 0.125, 0.115, 0.01);
    strut.rotation.z = -side * 0.14;
    spine.add(strut);
  }

  // Internal spine & ribs (tucked cleanly inside torso cavity for X-Ray)
  const spineBone = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.022, 0.52, 12), boneMat);
  spineBone.position.set(0, 0.28, -0.025);
  spine.add(spineBone);
  for (let i = 0; i < 4; i++) {
    const rib = new THREE.Mesh(
      new THREE.TorusGeometry(0.092 + i * 0.008, 0.0085, 8, 22, Math.PI * 1.44),
      boneMat
    );
    rib.rotation.x = Math.PI / 2;
    rib.rotation.z = -Math.PI * 0.22;
    rib.position.set(0, 0.23 + i * 0.058, -0.016);
    rib.scale.set(1.06, 0.62, 1);
    spine.add(rib);
  }

  attachNervePath(
    spine,
    [
      new THREE.Vector3(0, 0.36, 0.02),
      new THREE.Vector3(0, 0.18, -0.01),
      new THREE.Vector3(0, 0.0, 0.0),
    ],
    0.52
  );

  // --- SCULPTED CHEST ARMOR ---
  const chestGroup = new THREE.Group();
  chestGroup.position.set(0, 0.36, 0);
  spine.add(chestGroup);

  const torsoShape = new THREE.Shape();
  torsoShape.moveTo(-0.145, -0.12);
  torsoShape.lineTo(0.145, -0.12);
  torsoShape.lineTo(0.215, 0.075);
  torsoShape.lineTo(0.135, 0.145);
  torsoShape.lineTo(-0.135, 0.145);
  torsoShape.lineTo(-0.215, 0.075);
  torsoShape.closePath();

  const torsoGeo = new THREE.ExtrudeGeometry(torsoShape, {
    depth: 0.175,
    bevelEnabled: true,
    bevelThickness: 0.032,
    bevelSize: 0.022,
    bevelSegments: 4,
  });
  torsoGeo.center();
  const torsoShell = registerShell(new THREE.Mesh(torsoGeo, armorMat));
  chestGroup.add(torsoShell);

  // Inner dark pectoral trim
  const chestCoreFrame = registerShell(
    new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.16, 0.04), secondaryMat),
    secondaryMat
  );
  chestCoreFrame.position.set(0, 0.015, 0.115);
  chestGroup.add(chestCoreFrame);

  // Dorsal battery pack & cooling fins
  const backpack = registerShell(
    new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.28, 0.095), secondaryMat),
    secondaryMat
  );
  backpack.position.set(0, -0.01, -0.145);
  chestGroup.add(backpack);
  for (let i = -2; i <= 2; i++) {
    const fin = registerShell(new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.22, 0.03), armorMat));
    fin.position.set(i * 0.046, -0.01, -0.195);
    chestGroup.add(fin);
  }

  // Central Energy Core (Reactor)
  const coreHousing = new THREE.Mesh(
    new THREE.CylinderGeometry(0.068, 0.076, 0.036, 28),
    qddHousingMat
  );
  coreHousing.rotation.x = Math.PI / 2;
  coreHousing.position.set(0, 0.022, 0.13);
  chestGroup.add(coreHousing);

  const coreRing = new THREE.Mesh(new THREE.TorusGeometry(0.049, 0.008, 14, 32), energyMat);
  coreRing.position.set(0, 0.022, 0.15);
  chestGroup.add(coreRing);

  const coreOrb = new THREE.Mesh(new THREE.OctahedronGeometry(0.03, 1), energyMat);
  coreOrb.position.set(0, 0.022, 0.145);
  chestGroup.add(coreOrb);

  // Collar cyan accent strips
  for (const side of [-1, 1]) {
    const collar = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.011, 0.02), energyMat);
    collar.position.set(side * 0.125, 0.132, 0.088);
    collar.rotation.z = side * 0.26;
    chestGroup.add(collar);
  }

  // --- NECK & SLEEK HELMET / CURVED VISOR ---
  const neck = new THREE.Group();
  neck.position.set(0, 0.145, 0);
  chestGroup.add(neck);

  const neckCollar = registerShell(
    new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.088, 0.045, 22), secondaryMat),
    secondaryMat
  );
  neckCollar.position.set(0, 0.015, 0);
  neck.add(neckCollar);

  const neckCore = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.052, 0.105, 16), boneMat);
  neckCore.position.set(0, 0.055, 0);
  neck.add(neckCore);

  for (const side of [-1, 1]) {
    const piston = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.012, 0.1, 10), qddCopperMat);
    piston.position.set(side * 0.048, 0.052, 0.012);
    piston.rotation.z = side * 0.16;
    neck.add(piston);
  }

  attachNervePath(
    neck,
    [
      new THREE.Vector3(0, -0.02, 0),
      new THREE.Vector3(0, 0.08, 0),
      new THREE.Vector3(0, 0.19, 0.01),
    ],
    0.65
  );

  const head = new THREE.Group();
  head.position.set(0, 0.115, 0.008);
  neck.add(head);

  // Outer sleek ovoid helmet
  const cranium = registerShell(new THREE.Mesh(new THREE.SphereGeometry(0.112, 32, 24), armorMat));
  cranium.scale.set(0.9, 1.1, 1.06);
  cranium.position.set(0, 0.092, 0);
  head.add(cranium);

  // Dark inner recess frame around visor (eliminates any sphere/visor edge Z-fighting!)
  const visorBezelGeo = new THREE.SphereGeometry(
    0.1145,
    32,
    22,
    -0.82 + Math.PI / 2,
    1.64,
    Math.PI * 0.3,
    Math.PI * 0.44
  );
  const visorBezel = new THREE.Mesh(visorBezelGeo, darkFrameMat);
  visorBezel.scale.set(0.9, 1.1, 1.065);
  visorBezel.position.set(0, 0.092, 0.004);
  head.add(visorBezel);

  // Spherical-patch optical visor sitting cleanly 0.003m proud of dark bezel
  const visorGeo = new THREE.SphereGeometry(
    0.1165,
    32,
    20,
    -0.72 + Math.PI / 2,
    1.44,
    Math.PI * 0.33,
    Math.PI * 0.36
  );
  const visorMesh = new THREE.Mesh(visorGeo, visorGlassMat);
  visorMesh.scale.set(0.9, 1.1, 1.068);
  visorMesh.position.set(0, 0.092, 0.007);
  head.add(visorMesh);

  // Sleek chin guard tucked cleanly underneath helmet
  const chin = registerShell(
    new THREE.Mesh(new THREE.SphereGeometry(0.068, 22, 16), secondaryMat),
    secondaryMat
  );
  chin.scale.set(0.95, 0.65, 1.12);
  chin.position.set(0, 0.015, 0.042);
  head.add(chin);

  // Ear sensor pods
  for (const side of [-1, 1]) {
    const pod = registerShell(
      new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.04, 0.026, 20), qddHousingMat),
      secondaryMat
    );
    pod.rotation.z = Math.PI / 2;
    pod.position.set(side * 0.102, 0.088, -0.005);
    head.add(pod);
    const podRing = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.004, 8, 20), energyMat);
    podRing.rotation.y = Math.PI / 2;
    podRing.position.set(side * 0.117, 0.088, -0.005);
    head.add(podRing);
  }

  // Head neural core (X-Ray)
  const brainNode = new THREE.Mesh(new THREE.OctahedronGeometry(0.044, 1), energyMat);
  brainNode.position.set(0, 0.105, -0.01);
  head.add(brainNode);

  // --- ARMS (L / R) ---
  const buildArm = (side: -1 | 1) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.242, 0.088, 0);
    chestGroup.add(shoulder);

    shoulder.add(buildQddActuator(0.056, 0.072, 'x'));

    // Layered pauldron armor
    const pauldron = registerShell(
      new THREE.Mesh(
        new THREE.SphereGeometry(0.074, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.6),
        armorMat
      )
    );
    pauldron.position.set(side * 0.018, 0.018, 0);
    pauldron.rotation.z = -side * 0.45;
    shoulder.add(pauldron);

    const upperBone = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.016, 0.27, 10), boneMat);
    upperBone.position.set(side * 0.022, -0.145, 0);
    shoulder.add(upperBone);

    const upperArmor = registerShell(
      new THREE.Mesh(new THREE.CapsuleGeometry(0.043, 0.15, 8, 18), armorMat)
    );
    upperArmor.position.set(side * 0.022, -0.145, 0);
    upperArmor.scale.set(0.95, 1, 1.05);
    shoulder.add(upperArmor);

    attachNervePath(
      shoulder,
      [
        new THREE.Vector3(-side * 0.06, 0.02, 0),
        new THREE.Vector3(side * 0.022, -0.02, 0),
        new THREE.Vector3(side * 0.022, -0.28, 0),
      ],
      0.58
    );

    const elbow = new THREE.Group();
    elbow.position.set(side * 0.022, -0.285, 0);
    shoulder.add(elbow);

    elbow.add(buildQddActuator(0.039, 0.06, 'x'));

    const foreBone = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.014, 0.24, 10), boneMat);
    foreBone.position.set(0, -0.135, 0);
    elbow.add(foreBone);

    const foreShell = registerShell(
      new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.031, 0.22, 18), secondaryMat),
      secondaryMat
    );
    foreShell.position.set(0, -0.135, 0);
    elbow.add(foreShell);

    const wristStrip = new THREE.Mesh(new THREE.TorusGeometry(0.033, 0.0045, 8, 18), energyMat);
    wristStrip.rotation.x = Math.PI / 2;
    wristStrip.position.set(0, -0.225, 0);
    elbow.add(wristStrip);

    attachNervePath(
      elbow,
      [new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -0.12, 0), new THREE.Vector3(0, -0.24, 0)],
      0.62
    );

    const hand = new THREE.Group();
    hand.position.set(0, -0.265, 0);
    elbow.add(hand);
    const palm = registerShell(
      new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.072, 0.062), armorMat)
    );
    palm.position.set(0, -0.02, 0);
    hand.add(palm);

    for (let f = 0; f < 3; f++) {
      const finger = registerShell(
        new THREE.Mesh(new THREE.BoxGeometry(0.013, 0.052, 0.013), darkRubberMat),
        darkRubberMat
      );
      finger.position.set(0, -0.072, -0.019 + f * 0.019);
      finger.rotation.z = side * -0.18;
      hand.add(finger);
    }

    return { shoulder, elbow, hand };
  };

  const armL = buildArm(-1);
  const armR = buildArm(1);

  // --- LEGS (L / R) ---
  const buildLeg = (side: -1 | 1) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.124, -0.04, 0);
    pelvis.add(hip);

    hip.add(buildQddActuator(0.066, 0.088, 'x'));

    const femur = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.023, 0.42, 12), boneMat);
    femur.position.set(0, -0.21, 0);
    hip.add(femur);

    // Sculpted athletic thigh armor (tapered capsule + dark inner muscle)
    const thighShell = registerShell(
      new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.058, 0.34, 20), armorMat)
    );
    thighShell.position.set(0, -0.205, 0.008);
    thighShell.scale.set(0.92, 1, 1.06);
    hip.add(thighShell);

    const thighInner = registerShell(
      new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.05, 0.36, 16), secondaryMat),
      secondaryMat
    );
    thighInner.position.set(-side * 0.012, -0.21, -0.012);
    hip.add(thighInner);

    const thighStripe = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.24, 0.014), energyMat);
    thighStripe.position.set(side * 0.068, -0.205, 0.016);
    hip.add(thighStripe);

    attachNervePath(
      hip,
      [
        new THREE.Vector3(-side * 0.04, 0.02, 0),
        new THREE.Vector3(0, -0.1, 0.01),
        new THREE.Vector3(0, -0.42, 0),
      ],
      0.48
    );

    // Knee
    const knee = new THREE.Group();
    knee.position.set(0, -0.43, 0);
    hip.add(knee);

    knee.add(buildQddActuator(0.056, 0.095, 'x'));

    const kneeCap = registerShell(
      new THREE.Mesh(new THREE.CapsuleGeometry(0.04, 0.045, 6, 14), armorMat)
    );
    kneeCap.position.set(0, 0.006, 0.058);
    kneeCap.scale.set(1.0, 1, 0.65);
    knee.add(kneeCap);

    // Shin
    const tibia = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.02, 0.39, 12), boneMat);
    tibia.position.set(0, -0.2, 0);
    knee.add(tibia);

    const calf = registerShell(
      new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.042, 0.33, 20), armorMat)
    );
    calf.position.set(0, -0.195, 0.005);
    calf.scale.set(0.92, 1, 1.15);
    knee.add(calf);

    const shinStripe = new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.2, 0.012), energyMat);
    shinStripe.position.set(side * 0.051, -0.19, 0.014);
    knee.add(shinStripe);

    const calfRearPiston = new THREE.Mesh(
      new THREE.CylinderGeometry(0.014, 0.014, 0.28, 10),
      qddCopperMat
    );
    calfRearPiston.position.set(0, -0.17, -0.058);
    knee.add(calfRearPiston);

    attachNervePath(
      knee,
      [
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0, -0.2, 0.005),
        new THREE.Vector3(0, -0.4, 0),
      ],
      0.56
    );

    // Ankle & Grounded Foot (bottom flush at y = 0)
    const ankle = new THREE.Group();
    ankle.position.set(0, -0.41, 0);
    knee.add(ankle);

    ankle.add(buildQddActuator(0.036, 0.072, 'x'));

    const footShape = new THREE.Shape();
    footShape.moveTo(-0.048, -0.075);
    footShape.lineTo(0.048, -0.075);
    footShape.lineTo(0.056, 0.095);
    footShape.lineTo(0.036, 0.145);
    footShape.lineTo(-0.036, 0.145);
    footShape.lineTo(-0.056, 0.095);
    footShape.closePath();

    const footGeo = new THREE.ExtrudeGeometry(footShape, {
      depth: 0.032,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.006,
      bevelSegments: 2,
    });
    footGeo.rotateX(Math.PI / 2);
    const footArmor = registerShell(new THREE.Mesh(footGeo, armorMat));
    footArmor.position.set(0, -0.012, 0.012);
    ankle.add(footArmor);

    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.114, 0.014, 0.236), darkRubberMat);
    sole.position.set(0, -0.053, 0.044);
    ankle.add(sole);

    return { hip, knee, ankle };
  };

  const legL = buildLeg(-1);
  const legR = buildLeg(1);

  // Shockwave ring on jump landing
  const shockRingMat = new THREE.MeshBasicMaterial({
    color: '#22d3ee',
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
    toneMapped: false,
  });
  const shockRing = new THREE.Mesh(new THREE.RingGeometry(0.22, 0.28, 48), shockRingMat);
  shockRing.rotation.x = -Math.PI / 2;
  shockRing.position.y = 0.02;
  root.add(shockRing);

  let xrayEnabled = false;
  let jumpTimer = -1;
  let fallTimer = 0;
  let standupTimer = 0;
  let lastActionKey = '';
  let impactFired = false;
  let shockProgress = -1;
  let blinkCooldown = 2.6;
  let blinkTimer = 0;

  function setMaterial(materialId: ChassisMaterialId) {
    const spec = CHASSIS_MATERIALS[materialId];
    armorMat.color.set(spec.armorHex);
    armorMat.metalness = spec.metalness;
    armorMat.roughness = spec.roughness;
    armorMat.clearcoat = spec.clearcoat;
    armorMat.needsUpdate = true;
  }

  function setHeightScale(heightM: number) {
    root.scale.setScalar(heightM / NOMINAL_HEIGHT);
  }

  function setXRay(enabled: boolean) {
    xrayEnabled = enabled;
    for (const g of nerveGroups) g.visible = enabled;
    for (const item of shellMeshes) {
      item.mesh.material = enabled ? xrayShellMat : item.orig;
      item.mesh.castShadow = !enabled;
    }
  }

  function triggerJump() {
    jumpTimer = 0;
    impactFired = false;
  }

  function updateAnimation(params: {
    dt: number;
    time: number;
    action: SimulationAction;
    actionVariant?: string;
    degraded: boolean;
    loadPct: number;
    speaking: boolean;
    lipAmplitude: number;
    strideHz: number;
    jumpApexM: number;
    emotion?: AritaEmotion;
    onJumpImpact?: () => void;
  }) {
    const {
      dt,
      time,
      action,
      actionVariant,
      degraded,
      loadPct,
      speaking,
      lipAmplitude,
      strideHz,
      jumpApexM,
      emotion = 'neutral',
      onJumpImpact,
    } = params;

    const pulseRate = degraded ? 4.5 : 1.5 + (loadPct / 100) * 5.0;
    const pulse = 0.5 + 0.5 * Math.sin(time * pulseRate);
    if (degraded) {
      energyMat.color.set('#f59e0b');
      energyMat.emissive.set('#f43f5e');
      energyMat.emissiveIntensity = 0.8 + pulse * 1.4;
      nerveLineMat.color.set('#f59e0b');
      nervePulseMat.color.set('#fbbf24');
    } else if (loadPct > 76) {
      energyMat.color.set('#06b6d4');
      energyMat.emissive.set('#f59e0b');
      energyMat.emissiveIntensity = 1.4 + pulse * 1.4;
      nerveLineMat.color.set('#fbbf24');
      nervePulseMat.color.set('#fde68a');
    } else {
      energyMat.color.set('#06b6d4');
      energyMat.emissive.set('#06b6d4');
      energyMat.emissiveIntensity = 1.3 + pulse * 1.2 + (speaking ? 0.5 : 0);
      nerveLineMat.color.set('#22d3ee');
      nervePulseMat.color.set('#a5f3fc');
    }

    blinkCooldown -= dt;
    if (blinkCooldown <= 0) {
      blinkTimer = 0.14;
      blinkCooldown = 2.8 + Math.random() * 2.8;
    }
    let blinkAmt = 0;
    if (blinkTimer > 0) {
      blinkTimer = Math.max(0, blinkTimer - dt);
      blinkAmt = Math.sin((blinkTimer / 0.14) * Math.PI);
    }
    visor.update({ time, lipAmplitude, degraded, speaking, blink: blinkAmt, loadPct });

    qddCopperMat.emissiveIntensity = degraded ? 0.08 : 0.3 + (loadPct / 100) * 1.1;
    coreOrb.rotation.y += dt * (degraded ? 0.2 : 1.4);

    const actionKey = `${action}:${actionVariant ?? ''}`;
    if (actionKey !== lastActionKey) {
      lastActionKey = actionKey;
      if (action === 'fall') fallTimer = 0;
      if (action === 'standup') standupTimer = 0;
    }

    const dampK =
      1 - Math.exp(-(action === 'fall' || action === 'recover' ? 12 : 9) * Math.min(dt, 0.05));
    let targetPelvisY = 0.94;
    let targetPelvisX = 0;
    let targetPelvisRotX = 0;
    let targetPelvisRotZ = 0;
    let targetSpineX = 0;
    let targetSpineY = 0;
    let targetSpineZ = 0;
    let targetHeadX = 0;
    let targetHeadY = 0;
    let targetHeadZ = 0;
    let targetHipLX = 0,
      targetHipRX = 0;
    let targetHipLZ = 0.03,
      targetHipRZ = -0.03;
    let targetKneeLX = 0,
      targetKneeRX = 0;
    let targetAnkleLX = 0,
      targetAnkleRX = 0;
    let targetShoulderLX = 0,
      targetShoulderRX = 0;
    let targetShoulderLZ = 0.13,
      targetShoulderRZ = -0.13;
    let targetElbowLX = -0.2,
      targetElbowRX = -0.2;

    if (degraded || action === 'fault') {
      targetPelvisY = 0.88;
      targetSpineX = 0.16;
      targetHeadX = 0.22;
      targetHipLX = -0.18;
      targetHipRX = -0.18;
      targetKneeLX = 0.34;
      targetKneeRX = 0.34;
      targetAnkleLX = -0.16;
      targetAnkleRX = -0.16;
      targetShoulderLX = 0.08;
      targetShoulderRX = 0.08;
      targetShoulderLZ = 0.06;
      targetShoulderRZ = -0.06;
      targetElbowLX = -0.1;
      targetElbowRX = -0.1;
    } else if (action === 'jump' && jumpTimer >= 0) {
      jumpTimer += dt;
      const isDrop = actionVariant === 'drop1m';
      const totalDuration = isDrop ? 1.65 : 1.45;
      if (jumpTimer < 0.32) {
        const p = jumpTimer / 0.32;
        const s = Math.sin(p * Math.PI * 0.5);
        targetPelvisY = 0.94 - s * (isDrop ? 0.28 : 0.22);
        targetSpineX = s * 0.24;
        targetHipLX = targetHipRX = -s * 0.58;
        targetKneeLX = targetKneeRX = s * (isDrop ? 1.24 : 1.12);
        targetAnkleLX = targetAnkleRX = -s * 0.54;
        targetShoulderLX = targetShoulderRX = s * 0.65;
        targetElbowLX = targetElbowRX = -0.45;
      } else if (jumpTimer < 0.92) {
        const p = (jumpTimer - 0.32) / 0.6;
        const arc = Math.sin(p * Math.PI);
        targetPelvisY = 0.94 + arc * Math.max(0.28, jumpApexM);
        targetSpineX = 0.06 - arc * 0.1;
        targetHipLX = targetHipRX = -arc * 0.28;
        targetKneeLX = targetKneeRX = arc * 0.52;
        targetAnkleLX = targetAnkleRX = arc * 0.25;
        targetShoulderLX = targetShoulderRX = -arc * 1.1;
        targetShoulderLZ = 0.28;
        targetShoulderRZ = -0.28;
        targetElbowLX = targetElbowRX = -0.55;
      } else if (jumpTimer < totalDuration) {
        if (!impactFired) {
          impactFired = true;
          shockProgress = 0;
          onJumpImpact?.();
        }
        const p = (jumpTimer - 0.92) / (totalDuration - 0.92);
        const abs = Math.sin((1 - p) * Math.PI * 0.5) * (1 - p * 0.5);
        targetPelvisY = 0.94 - abs * (isDrop ? 0.34 : 0.26);
        targetSpineX = abs * (isDrop ? 0.38 : 0.28);
        targetHipLX = targetHipRX = -abs * (isDrop ? 0.78 : 0.62);
        targetKneeLX = targetKneeRX = abs * (isDrop ? 1.42 : 1.22);
        targetAnkleLX = targetAnkleRX = -abs * 0.6;
        targetShoulderLX = targetShoulderRX = -abs * 0.45;
      } else {
        jumpTimer = -1;
      }
    } else if (action === 'walk') {
      const isJog = actionVariant === 'jog';
      const omega = time * strideHz * Math.PI * 2;
      const stride = Math.sin(omega);
      const liftL = Math.max(0, Math.cos(omega));
      const liftR = Math.max(0, -Math.cos(omega));

      targetPelvisY = (isJog ? 0.91 : 0.925) + Math.abs(Math.sin(omega)) * (isJog ? 0.055 : 0.032);
      targetSpineX = isJog ? 0.16 : 0.08;
      targetSpineY = -stride * (isJog ? 0.16 : 0.11);
      targetHeadY = stride * 0.06;

      targetHipLZ = 0;
      targetHipRZ = 0;
      targetHipLX = stride * (isJog ? 0.62 : 0.48);
      targetHipRX = -stride * (isJog ? 0.62 : 0.48);
      targetKneeLX = liftL * (isJog ? 0.9 : 0.68) + 0.06;
      targetKneeRX = liftR * (isJog ? 0.9 : 0.68) + 0.06;
      targetAnkleLX = -targetHipLX * 0.32 - targetKneeLX * 0.25;
      targetAnkleRX = -targetHipRX * 0.32 - targetKneeRX * 0.25;

      targetShoulderLX = -stride * (isJog ? 0.72 : 0.54);
      targetShoulderRX = stride * (isJog ? 0.72 : 0.54);
      targetElbowLX = (isJog ? -1.15 : -0.45) - Math.max(0, stride) * 0.35;
      targetElbowRX = (isJog ? -1.15 : -0.45) - Math.max(0, -stride) * 0.35;
    } else if (action === 'dance') {
      const bpm = actionVariant === 'energy' ? 148 : actionVariant === 'soft' ? 96 : 122;
      const amp = actionVariant === 'energy' ? 1.24 : actionVariant === 'soft' ? 0.78 : 1.0;
      const beat = time * (bpm / 60) * Math.PI;
      const sway = Math.sin(beat * 0.5) * amp;
      const bounce = Math.abs(Math.sin(beat)) * amp;
      targetPelvisY = 0.9 + bounce * 0.045;
      targetPelvisX = sway * 0.06;
      targetSpineY = sway * 0.22;
      targetSpineZ = -sway * 0.1;
      targetSpineX = -0.04 + bounce * 0.06;
      targetHeadY = -sway * 0.16;
      targetHipLZ = sway * 0.1;
      targetHipRZ = sway * 0.1;
      targetHipLX = -0.16 * bounce + sway * 0.14;
      targetHipRX = -0.16 * bounce - sway * 0.14;
      targetKneeLX = 0.32 * bounce + 0.05;
      targetKneeRX = 0.32 * bounce + 0.05;
      targetAnkleLX = -0.16 * bounce;
      targetAnkleRX = -0.16 * bounce;
      targetShoulderLX = -1.1 + Math.sin(beat) * 0.7 * amp;
      targetShoulderRX = -1.1 - Math.sin(beat) * 0.7 * amp;
      targetShoulderLZ = 0.52 + Math.cos(beat * 0.5) * 0.28;
      targetShoulderRZ = -0.52 + Math.cos(beat * 0.5) * 0.28;
      targetElbowLX = -0.7 + Math.cos(beat * 1.5) * 0.38;
      targetElbowRX = -0.7 - Math.cos(beat * 1.5) * 0.38;
    } else if (action === 'climb') {
      const climbRate = actionVariant === 'fast' ? 3.55 : actionVariant === 'overhang' ? 2.1 : 2.4;
      const isOverhang = actionVariant === 'overhang';
      const cyc = time * climbRate;
      const phaseL = Math.sin(cyc);
      const phaseR = -phaseL;
      targetPelvisY = 0.98 + Math.sin(cyc * 2) * 0.085;
      targetPelvisRotX = isOverhang ? -0.32 : 0;
      targetSpineX = isOverhang ? 0.26 : 0.14;
      targetSpineY = phaseL * 0.12;
      targetHeadX = isOverhang ? -0.46 : -0.32;
      targetShoulderLX = -2.3 + phaseL * 0.6;
      targetShoulderRX = -2.3 + phaseR * 0.6;
      targetShoulderLZ = 0.24;
      targetShoulderRZ = -0.24;
      targetElbowLX = -0.52 - Math.max(0, -phaseL) * 0.5;
      targetElbowRX = -0.52 - Math.max(0, -phaseR) * 0.5;
      targetHipLX = -0.66 - Math.max(0, phaseR) * 0.62;
      targetHipRX = -0.66 - Math.max(0, phaseL) * 0.62;
      targetKneeLX = 0.92 + Math.max(0, phaseR) * 0.62;
      targetKneeRX = 0.92 + Math.max(0, phaseL) * 0.62;
      targetAnkleLX = -0.22;
      targetAnkleRX = -0.22;
    } else if (action === 'fall') {
      fallTimer += dt;
      const settle = 1 - Math.exp(-fallTimer * 6.5);
      if (actionVariant === 'lateral') {
        targetPelvisY = THREE.MathUtils.lerp(0.94, 0.28, settle);
        targetPelvisRotZ = settle * -1.32;
        targetSpineZ = settle * 0.24;
        targetShoulderLZ = -0.95 * settle;
        targetShoulderRZ = 0.22 * settle;
        targetElbowLX = -0.6 * settle;
        targetHipLZ = -0.14 * settle;
        targetHipLX = -0.32 * settle;
        targetKneeLX = 0.68 * settle;
        targetKneeRX = 0.42 * settle;
      } else if (actionVariant === 'back_tuck') {
        targetPelvisY = THREE.MathUtils.lerp(0.94, 0.24, settle);
        targetPelvisRotX = settle * -1.34;
        targetSpineX = settle * 0.36;
        targetHeadX = settle * 0.45;
        targetHipLX = targetHipRX = -0.78 * settle;
        targetKneeLX = targetKneeRX = 1.25 * settle;
        targetShoulderLX = targetShoulderRX = -1.25 * settle;
        targetShoulderLZ = -0.25 * settle;
        targetShoulderRZ = 0.25 * settle;
        targetElbowLX = targetElbowRX = -0.85 * settle;
      } else {
        targetPelvisY = THREE.MathUtils.lerp(0.94, 0.3, settle);
        targetPelvisRotX = settle * 1.28;
        targetSpineX = settle * 0.45;
        targetHeadX = settle * 0.32;
        targetShoulderLX = targetShoulderRX = -1.35 * settle;
        targetShoulderLZ = -0.2 * settle;
        targetShoulderRZ = 0.2 * settle;
        targetElbowLX = targetElbowRX = -0.92 * settle;
        targetHipLX = targetHipRX = -0.65 * settle;
        targetKneeLX = targetKneeRX = 1.18 * settle;
      }
    } else if (action === 'standup') {
      const dur = actionVariant === 'assisted' ? 0.9 : actionVariant === 'prone' ? 1.4 : 1.2;
      standupTimer = (standupTimer + dt) % (dur + 1.1);
      const rise = Math.min(1, standupTimer / dur);
      const smooth = rise * rise * (3 - 2 * rise);
      if (actionVariant === 'prone') {
        targetPelvisY = THREE.MathUtils.lerp(0.28, 0.94, smooth);
        targetPelvisRotX = (1 - smooth) * 1.18;
        targetSpineX = (1 - smooth) * 0.38;
        targetHipLX = targetHipRX = -(1 - smooth) * 0.95;
        targetKneeLX = targetKneeRX = (1 - smooth) * 1.35;
        targetShoulderLX = targetShoulderRX = -(1 - smooth) * 1.25;
        targetElbowLX = targetElbowRX = -(1 - smooth) * 0.85;
      } else {
        targetPelvisY = THREE.MathUtils.lerp(0.26, 0.94, smooth);
        targetPelvisRotX = (1 - smooth) * -1.16;
        targetSpineX = Math.sin(smooth * Math.PI) * 0.42;
        targetHipLX = targetHipRX = -(1 - smooth) * 0.82;
        targetKneeLX = targetKneeRX = (1 - smooth) * 1.28;
        targetShoulderLX = targetShoulderRX = -Math.sin(smooth * Math.PI) * 1.2;
        targetElbowLX = targetElbowRX = -0.45;
      }
    } else if (action === 'balance') {
      if (actionVariant === 'unipodal') {
        const sway = Math.sin(time * 2.1) * 0.08;
        targetPelvisY = 0.95;
        targetPelvisRotZ = sway * 0.7;
        targetSpineZ = -sway * 1.1;
        targetHipRX = -0.92;
        targetKneeRX = 1.48;
        targetAnkleRX = -0.35;
        targetHipLZ = -0.04;
        targetShoulderLZ = -1.05;
        targetShoulderRZ = 1.05;
        targetElbowLX = targetElbowRX = -0.22;
      } else if (actionVariant === 'perturbation') {
        const sway = Math.sin(time * 3.4) * 0.24;
        targetPelvisY = 0.88;
        targetPelvisX = sway * 0.26;
        targetPelvisRotZ = -sway * 0.42;
        targetSpineZ = sway * 0.55;
        targetHeadZ = -sway * 0.35;
        targetHipLX = targetHipRX = -0.38;
        targetHipLZ = -0.14;
        targetHipRZ = 0.14;
        targetKneeLX = targetKneeRX = 0.72;
        targetAnkleLX = targetAnkleRX = -0.34;
        targetShoulderLZ = -0.78 + sway * 0.4;
        targetShoulderRZ = 0.78 + sway * 0.4;
        targetElbowLX = targetElbowRX = -0.42;
      } else {
        const cyc = 0.5 + 0.5 * Math.sin(time * 1.35);
        targetPelvisY = 0.94 - cyc * 0.27;
        targetSpineX = cyc * 0.32;
        targetHeadX = -cyc * 0.16;
        targetHipLX = targetHipRX = -cyc * 0.9;
        targetKneeLX = targetKneeRX = cyc * 1.48;
        targetAnkleLX = targetAnkleRX = -cyc * 0.58;
        targetShoulderLX = targetShoulderRX = -cyc * 1.12;
        targetShoulderLZ = -0.14;
        targetShoulderRZ = 0.14;
        targetElbowLX = targetElbowRX = -0.28;
      }
    } else if (action === 'recover') {
      const pulse = 0.45 + 0.55 * Math.abs(Math.sin(time * 2.8));
      if (actionVariant === 'push_side') {
        targetPelvisY = 0.87 - pulse * 0.06;
        targetPelvisX = pulse * 0.16;
        targetPelvisRotZ = -pulse * 0.22;
        targetSpineZ = pulse * 0.32;
        targetHipLZ = -0.14 - pulse * 0.22;
        targetHipRZ = 0.14 + pulse * 0.28;
        targetKneeLX = 0.38 + pulse * 0.28;
        targetKneeRX = 0.28 + pulse * 0.42;
        targetShoulderLZ = -0.92;
        targetShoulderRZ = 0.92;
        targetElbowLX = targetElbowRX = -0.38;
      } else if (actionVariant === 'trip') {
        targetPelvisY = 0.84 - pulse * 0.09;
        targetPelvisRotX = 0.22 * pulse;
        targetSpineX = 0.34 + pulse * 0.2;
        targetHipLX = -0.82 * pulse;
        targetHipRX = 0.46 * pulse;
        targetKneeLX = 1.18 * pulse + 0.15;
        targetKneeRX = 0.24;
        targetShoulderLX = -1.15 * pulse;
        targetShoulderRX = -0.58 * pulse;
        targetShoulderLZ = -0.24;
        targetShoulderRZ = 0.24;
        targetElbowLX = targetElbowRX = -0.78;
      } else {
        targetPelvisY = 0.89 - pulse * 0.06;
        targetPelvisRotX = 0.14 * pulse;
        targetSpineX = 0.28 * pulse;
        targetHipLX = -0.62 * pulse;
        targetHipRX = 0.42 * pulse;
        targetKneeLX = 0.95 * pulse + 0.08;
        targetKneeRX = 0.22;
        targetShoulderLX = -0.85 * pulse;
        targetShoulderRX = -0.85 * pulse;
        targetShoulderLZ = -0.22;
        targetShoulderRZ = 0.22;
        targetElbowLX = targetElbowRX = -0.55;
      }
    } else {
      const breathe = Math.sin(time * 1.6);
      targetPelvisY = 0.94 + breathe * 0.008;
      targetSpineX = breathe * 0.015;
      targetHeadY = Math.sin(time * 0.55) * 0.06;
      targetHeadX = (speaking ? Math.sin(time * 3.8) * 0.04 : 0) + breathe * 0.016;
      if (emotion === 'curious') {
        targetHeadZ = 0.08 + Math.sin(time * 0.8) * 0.015;
      } else if (emotion === 'happy') {
        targetHeadX -= 0.04;
        targetHeadZ = -0.04 + Math.sin(time * 1.4) * 0.015;
      } else if (emotion === 'focused') {
        targetHeadX += 0.04;
      } else if (emotion === 'alert') {
        targetHeadX -= 0.02;
        targetHeadY = Math.sin(time * 1.8) * 0.09;
      }
      targetShoulderLZ = 0.14 + breathe * 0.01;
      targetShoulderRZ = -0.14 - breathe * 0.01;
      if (speaking) {
        targetElbowLX = -0.34 + Math.sin(time * 2.9) * 0.06;
        targetElbowRX = -0.38 + Math.cos(time * 2.4) * 0.07;
      }
    }

    pelvis.position.x = THREE.MathUtils.lerp(pelvis.position.x, targetPelvisX, dampK);
    pelvis.position.y = THREE.MathUtils.lerp(pelvis.position.y, targetPelvisY, dampK);
    pelvis.rotation.x = THREE.MathUtils.lerp(pelvis.rotation.x, targetPelvisRotX, dampK);
    pelvis.rotation.z = THREE.MathUtils.lerp(pelvis.rotation.z, targetPelvisRotZ, dampK);
    spine.rotation.x = THREE.MathUtils.lerp(spine.rotation.x, targetSpineX, dampK);
    spine.rotation.y = THREE.MathUtils.lerp(spine.rotation.y, targetSpineY, dampK);
    spine.rotation.z = THREE.MathUtils.lerp(spine.rotation.z, targetSpineZ, dampK);
    head.rotation.x = THREE.MathUtils.lerp(head.rotation.x, targetHeadX, dampK);
    head.rotation.y = THREE.MathUtils.lerp(head.rotation.y, targetHeadY, dampK);
    head.rotation.z = THREE.MathUtils.lerp(head.rotation.z, targetHeadZ, dampK);

    legL.hip.rotation.x = THREE.MathUtils.lerp(legL.hip.rotation.x, targetHipLX, dampK);
    legR.hip.rotation.x = THREE.MathUtils.lerp(legR.hip.rotation.x, targetHipRX, dampK);
    legL.hip.rotation.z = THREE.MathUtils.lerp(legL.hip.rotation.z, targetHipLZ, dampK);
    legR.hip.rotation.z = THREE.MathUtils.lerp(legR.hip.rotation.z, targetHipRZ, dampK);
    legL.knee.rotation.x = THREE.MathUtils.lerp(legL.knee.rotation.x, targetKneeLX, dampK);
    legR.knee.rotation.x = THREE.MathUtils.lerp(legR.knee.rotation.x, targetKneeRX, dampK);
    legL.ankle.rotation.x = THREE.MathUtils.lerp(legL.ankle.rotation.x, targetAnkleLX, dampK);
    legR.ankle.rotation.x = THREE.MathUtils.lerp(legR.ankle.rotation.x, targetAnkleRX, dampK);

    armL.shoulder.rotation.x = THREE.MathUtils.lerp(
      armL.shoulder.rotation.x,
      targetShoulderLX,
      dampK
    );
    armR.shoulder.rotation.x = THREE.MathUtils.lerp(
      armR.shoulder.rotation.x,
      targetShoulderRX,
      dampK
    );
    armL.shoulder.rotation.z = THREE.MathUtils.lerp(
      armL.shoulder.rotation.z,
      targetShoulderLZ,
      dampK
    );
    armR.shoulder.rotation.z = THREE.MathUtils.lerp(
      armR.shoulder.rotation.z,
      targetShoulderRZ,
      dampK
    );
    armL.elbow.rotation.x = THREE.MathUtils.lerp(armL.elbow.rotation.x, targetElbowLX, dampK);
    armR.elbow.rotation.x = THREE.MathUtils.lerp(armR.elbow.rotation.x, targetElbowRX, dampK);

    if (xrayEnabled) {
      const speedMult = degraded ? 0.25 : 0.7 + (loadPct / 100) * 1.4;
      for (const p of nervePulses) {
        const u = (time * p.speed * speedMult + p.offset) % 1;
        p.curve.getPoint(u, _tmpVec);
        p.mesh.position.copy(_tmpVec);
      }
    }

    if (shockProgress >= 0) {
      shockProgress += dt * 1.45;
      if (shockProgress >= 1) {
        shockProgress = -1;
        shockRingMat.opacity = 0;
      } else {
        shockRing.scale.setScalar(1 + shockProgress * 4.5);
        shockRingMat.opacity = (1 - shockProgress) * 0.72;
      }
    }
  }

  function getHeadWorldPosition(out: THREE.Vector3): THREE.Vector3 {
    head.updateWorldMatrix(true, false);
    out.set(0, 0.092, 0.02).applyMatrix4(head.matrixWorld);
    return out;
  }

  function dispose() {
    visor.dispose();
    brushedTex.dispose();
    carbonTex.dispose();
    root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        (obj as THREE.Mesh).geometry?.dispose();
      }
    });
    armorMat.dispose();
    secondaryMat.dispose();
    darkFrameMat.dispose();
    darkRubberMat.dispose();
    energyMat.dispose();
    visorGlassMat.dispose();
    boneMat.dispose();
    qddHousingMat.dispose();
    qddCopperMat.dispose();
    xrayShellMat.dispose();
    nerveLineMat.dispose();
    nervePulseMat.dispose();
    shockRingMat.dispose();
  }

  return {
    root,
    setMaterial,
    setHeightScale,
    setXRay,
    updateAnimation,
    triggerJump,
    getHeadWorldPosition,
    dispose,
  };
}
