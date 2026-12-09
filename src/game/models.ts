import * as THREE from 'three';
import type {
  Barricade,
  HelipadLayout,
  MapThemeSpec,
  MonsterArchetype,
  MonsterState,
  PowerBreaker,
  SquadMateState,
  SupplyItem,
  ThemePropPlacement,
  Trap,
  WeaponId,
} from './types';

export interface MonsterRig {
  archetype: MonsterArchetype;
  root: THREE.Group;
  bodyPivot: THREE.Group;
  disguiseGroup: THREE.Group | null;
  headGroup: THREE.Group;
  jawL: THREE.Mesh;
  jawR: THREE.Mesh;
  armL: THREE.Group;
  armR: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
  coreMesh: THREE.Mesh;
  coreMat: THREE.MeshStandardMaterial;
  eyeMat: THREE.MeshStandardMaterial;
  chitinMat: THREE.MeshStandardMaterial;
  monsterLight: THREE.PointLight;
  sonarBeacon: THREE.Mesh;
}

const ARCHETYPE_PALETTE: Record<
  MonsterArchetype,
  {
    chitin: number;
    sinew: number;
    core: number;
    eye: number;
    scale: number;
    lightColor: number;
    translucent?: boolean;
  }
> = {
  stalker: {
    chitin: 0x1a171c,
    sinew: 0x3b1318,
    core: 0xff1e1e,
    eye: 0xff4522,
    scale: 1.0,
    lightColor: 0xff2a1a,
  },
  juggernaut: {
    chitin: 0x262124,
    sinew: 0x4b1d12,
    core: 0xff6a00,
    eye: 0xffaa00,
    scale: 1.38,
    lightColor: 0xff7700,
  },
  phantom: {
    chitin: 0x1e1635,
    sinew: 0x3b1d68,
    core: 0xa855f7,
    eye: 0x38bdf8,
    scale: 1.08,
    lightColor: 0xa855f7,
    translucent: true,
  },
  weaver: {
    chitin: 0x17241a,
    sinew: 0x2f3c16,
    core: 0xa3e635,
    eye: 0xfacc15,
    scale: 0.92,
    lightColor: 0x84cc16,
  },
  banshee: {
    chitin: 0x231b2c,
    sinew: 0x4c1d4c,
    core: 0xe879f9,
    eye: 0x67e8f9,
    scale: 1.12,
    lightColor: 0xe879f9,
  },
  mimic: {
    chitin: 0x261218,
    sinew: 0x5c1424,
    core: 0xf43f5e,
    eye: 0xfbbf24,
    scale: 1.05,
    lightColor: 0xf43f5e,
  },
};

/**
 * Builds distinct multi-part 3D rigs for all 6 buffed pursuer archetypes:
 * Stalker, Juggernaut, Phantom, Weaver, Banshee, and Mimic (with Loot/Node disguise!).
 */
export function buildMonsterRigByArchetype(
  archetype: MonsterArchetype,
  contactShadowMat: THREE.MeshBasicMaterial,
  disguiseKind: 'loot_crate' | 'energy_node' = 'loot_crate',
): MonsterRig {
  const pal = ARCHETYPE_PALETTE[archetype];
  const root = new THREE.Group();

  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(1.35 * pal.scale, 20),
    contactShadowMat,
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  root.add(shadow);

  const chitinMat = new THREE.MeshStandardMaterial({
    color: pal.chitin,
    roughness: pal.translucent ? 0.18 : 0.3,
    metalness: archetype === 'juggernaut' ? 0.65 : 0.25,
    emissive: 0x000000,
    transparent: Boolean(pal.translucent),
    opacity: pal.translucent ? 0.68 : 1.0,
  });

  const sinewMat = new THREE.MeshStandardMaterial({
    color: pal.sinew,
    roughness: 0.44,
    metalness: 0.12,
    transparent: Boolean(pal.translucent),
    opacity: pal.translucent ? 0.72 : 1.0,
  });

  const boneMat = new THREE.MeshStandardMaterial({
    color: archetype === 'juggernaut' ? 0x525a66 : 0xa89b8c,
    roughness: archetype === 'juggernaut' ? 0.32 : 0.76,
    metalness: archetype === 'juggernaut' ? 0.85 : 0.08,
  });

  const coreMat = new THREE.MeshStandardMaterial({
    color: pal.core,
    emissive: pal.core,
    emissiveIntensity: 3.2,
    roughness: 0.18,
  });

  const eyeMat = new THREE.MeshStandardMaterial({
    color: pal.eye,
    emissive: pal.eye,
    emissiveIntensity: 4.5,
    roughness: 0.1,
  });

  const bodyPivot = new THREE.Group();
  bodyPivot.position.y = 1.38 * pal.scale;
  bodyPivot.scale.setScalar(pal.scale);
  root.add(bodyPivot);

  const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.26, 0.45, 10), chitinMat);
  pelvis.position.y = -0.05;
  bodyPivot.add(pelvis);

  const torso = new THREE.Mesh(new THREE.DodecahedronGeometry(0.56, 1), chitinMat);
  torso.scale.set(archetype === 'juggernaut' ? 1.4 : 1.08, 1.15, archetype === 'weaver' ? 1.3 : 0.92);
  torso.position.set(0, 0.56, 0.14);
  torso.castShadow = true;
  bodyPivot.add(torso);

  const coreMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 1), coreMat);
  coreMesh.position.set(0, 0.52, 0.48);
  bodyPivot.add(coreMesh);

  // Archetype-distinct silhouette ornaments
  if (archetype === 'juggernaut') {
    // Colossal armored battering-ram shoulder plates & furnace vents
    const ramGeo = new THREE.BoxGeometry(0.46, 0.42, 0.62);
    const ramL = new THREE.Mesh(ramGeo, boneMat);
    ramL.position.set(-0.82, 0.95, 0.18);
    const ramR = ramL.clone();
    ramR.position.x = 0.82;
    bodyPivot.add(ramL, ramR);
  } else if (archetype === 'banshee') {
    // Resonant sonic halo crown around gaunt head
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.04, 6, 18), coreMat);
    halo.position.set(0, 1.32, 0.25);
    bodyPivot.add(halo);
  } else if (archetype === 'weaver') {
    // Glowing acid-mine sac + 4 extra arachnid legs!
    const sac = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 10), coreMat);
    sac.position.set(0, 0.45, -0.58);
    bodyPivot.add(sac);
    const spGeo = new THREE.CylinderGeometry(0.05, 0.03, 1.35, 6);
    for (const side of [-1, 1]) {
      for (const zOff of [-0.15, -0.45]) {
        const spLeg = new THREE.Mesh(spGeo, chitinMat);
        spLeg.position.set(side * 0.78, 0.15, zOff);
        spLeg.rotation.z = side * 0.72;
        bodyPivot.add(spLeg);
      }
    }
  } else if (archetype === 'phantom') {
    // Floating translucent cloak rings
    for (let i = 0; i < 3; i++) {
      const wisp = new THREE.Mesh(new THREE.TorusGeometry(0.42 + i * 0.12, 0.03, 6, 16), coreMat);
      wisp.rotation.x = Math.PI / 2;
      wisp.position.y = -0.35 - i * 0.25;
      bodyPivot.add(wisp);
    }
  } else {
    // Stalker & Mimic ribcage arches + dorsal spines
    for (let i = 0; i < 3; i++) {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(0.46 - i * 0.05, 0.045, 6, 14, Math.PI * 1.25), boneMat);
      rib.position.set(0, 0.74 - i * 0.18, 0.22);
      rib.rotation.x = Math.PI * 0.55;
      bodyPivot.add(rib);
    }
    for (let i = 0; i < 4; i++) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.42 - i * 0.04, 6), boneMat);
      spike.position.set(0, 1.05 - i * 0.17, -0.26 - i * 0.03);
      spike.rotation.x = -0.85;
      bodyPivot.add(spike);
    }
  }

  // Head & Jaws
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.16, 0.42);
  bodyPivot.add(headGroup);

  const cranium = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.44, 0.62), chitinMat);
  cranium.position.set(0, 0.08, 0.1);
  headGroup.add(cranium);

  for (const [ex, ey, ez] of [
    [-0.13, 0.14, 0.41],
    [0.13, 0.14, 0.41],
    [-0.08, 0.04, 0.42],
    [0.08, 0.04, 0.42],
  ]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 8), eyeMat);
    eye.scale.set(1.5, 0.65, 0.8);
    eye.position.set(ex, ey, ez);
    headGroup.add(eye);
  }

  const jawGeo = new THREE.ConeGeometry(0.11, 0.46, 5);
  const jawL = new THREE.Mesh(jawGeo, boneMat);
  jawL.position.set(-0.15, -0.14, 0.34);
  jawL.rotation.set(Math.PI * 0.42, 0, -0.35);
  headGroup.add(jawL);

  const jawR = new THREE.Mesh(jawGeo, boneMat);
  jawR.position.set(0.15, -0.14, 0.34);
  jawR.rotation.set(Math.PI * 0.42, 0, 0.35);
  headGroup.add(jawR);

  // Arms
  const buildArm = (side: -1 | 1): THREE.Group => {
    const arm = new THREE.Group();
    arm.position.set(side * (archetype === 'juggernaut' ? 0.78 : 0.64), 0.84, 0.15);
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.11, 0.78, 8), sinewMat);
    upper.position.set(side * 0.06, -0.38, 0.12);
    upper.rotation.x = -0.32;
    arm.add(upper);
    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.08, 0.86, 8), chitinMat);
    forearm.position.set(side * 0.08, -0.96, 0.42);
    forearm.rotation.x = -0.68;
    arm.add(forearm);
    for (let c = -1; c <= 1; c++) {
      const claw = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.42, 5), boneMat);
      claw.position.set(side * 0.08 + c * 0.07, -1.42, 0.78);
      claw.rotation.x = Math.PI * 0.72;
      arm.add(claw);
    }
    return arm;
  };
  const armL = buildArm(-1);
  const armR = buildArm(1);
  bodyPivot.add(armL, armR);

  // Legs
  const buildLeg = (side: -1 | 1): THREE.Group => {
    const leg = new THREE.Group();
    leg.position.set(side * 0.34 * pal.scale, 1.32 * pal.scale, 0);
    leg.scale.setScalar(pal.scale);
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.12, 0.76, 8), chitinMat);
    thigh.position.set(0, -0.32, 0.14);
    thigh.rotation.x = -0.36;
    leg.add(thigh);
    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.08, 0.84, 8), sinewMat);
    shin.position.set(0, -0.94, 0.04);
    shin.rotation.x = 0.25;
    leg.add(shin);
    return leg;
  };
  const legL = buildLeg(-1);
  const legR = buildLeg(1);
  root.add(legL, legR);

  // Mimic Disguise Visual (looks like a tempting glowing Loot Crate or Energy Node!)
  let disguiseGroup: THREE.Group | null = null;
  if (archetype === 'mimic') {
    disguiseGroup = new THREE.Group();
    if (disguiseKind === 'energy_node') {
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(1.12, 2.05, 0.6),
        new THREE.MeshStandardMaterial({ color: 0x38424d, roughness: 0.4, metalness: 0.8 }),
      );
      box.position.y = 1.025;
      const glow = new THREE.Mesh(
        new THREE.CylinderGeometry(0.07, 0.07, 0.76, 10),
        new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 3.0 }),
      );
      glow.position.set(0, 1.5, 0.33);
      disguiseGroup.add(box, glow);
    } else {
      const crate = new THREE.Mesh(
        new THREE.BoxGeometry(0.68, 0.42, 0.46),
        new THREE.MeshStandardMaterial({ color: 0x263240, roughness: 0.45, metalness: 0.5 }),
      );
      crate.position.y = 0.42;
      const band = new THREE.Mesh(
        new THREE.BoxGeometry(0.7, 0.1, 0.48),
        new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 2.8 }),
      );
      band.position.y = 0.42;
      disguiseGroup.add(crate, band);
    }
    disguiseGroup.visible = false;
    root.add(disguiseGroup);
  }

  // Recon [Q] Wall-Penetrating Sonar Highlight Beacon
  const sonarBeacon = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.62, 0),
    new THREE.MeshBasicMaterial({
      color: 0xff2244,
      wireframe: true,
      depthTest: false,
      transparent: true,
      opacity: 0.85,
    }),
  );
  sonarBeacon.position.y = 1.8 * pal.scale;
  sonarBeacon.renderOrder = 999;
  sonarBeacon.visible = false;
  root.add(sonarBeacon);

  const monsterLight = new THREE.PointLight(pal.lightColor, 5.2, 11, 2);
  monsterLight.position.set(0, 2.0 * pal.scale, 0.65);
  root.add(monsterLight);

  return {
    archetype,
    root,
    bodyPivot,
    disguiseGroup,
    headGroup,
    jawL,
    jawR,
    armL,
    armR,
    legL,
    legR,
    coreMesh,
    coreMat,
    eyeMat,
    chitinMat,
    monsterLight,
    sonarBeacon,
  };
}

export function animateMonsterRig(
  rig: MonsterRig,
  m: MonsterState,
  elapsed: number,
  sonarActive = false,
): void {
  rig.root.position.set(m.x, 0, m.z);
  rig.root.rotation.y = m.yaw;
  rig.sonarBeacon.visible = sonarActive && m.behavior !== 'CRUSHED';
  if (rig.sonarBeacon.visible) {
    rig.sonarBeacon.rotation.y = elapsed * 3.5;
  }

  // Crushed flat beneath the massive Containment Blast Door!
  if (m.behavior === 'CRUSHED') {
    rig.bodyPivot.visible = true;
    rig.legL.visible = true;
    rig.legR.visible = true;
    if (rig.disguiseGroup) rig.disguiseGroup.visible = false;
    rig.root.scale.set(1.25, 0.14, 1.25);
    rig.monsterLight.intensity = 1.2;
    return;
  }
  rig.root.scale.set(1, 1, 1);

  // Disguised Mimic
  if (m.disguised && rig.disguiseGroup) {
    rig.disguiseGroup.visible = true;
    rig.disguiseGroup.position.y = Math.sin(elapsed * 3.2) * 0.08;
    rig.disguiseGroup.rotation.y = elapsed * 1.1;
    rig.bodyPivot.visible = false;
    rig.legL.visible = false;
    rig.legR.visible = false;
    rig.monsterLight.intensity = 1.6;
    return;
  }

  if (rig.disguiseGroup) rig.disguiseGroup.visible = false;
  rig.bodyPivot.visible = true;
  rig.legL.visible = true;
  rig.legR.visible = true;

  const pal = ARCHETYPE_PALETTE[rig.archetype];
  const isStunned = m.behavior === 'STUNNED' || m.behavior === 'PARRIED' || m.behavior === 'TRAPPED';
  const isTelegraph = m.behavior === 'LUNGE_TELEGRAPH';
  const isSmashing = m.behavior === 'SMASHING_BARRICADE';
  const isCharging = m.behavior === 'CHARGING' || m.behavior === 'ATTACKING' || m.behavior === 'OVERDRIVE';

  const stride = Math.sin(m.gaitCycle);
  const floatOffset = rig.archetype === 'phantom' ? 0.38 + Math.sin(elapsed * 4.5) * 0.16 : 0;
  const bob = Math.abs(Math.cos(m.gaitCycle)) * (isCharging ? 0.18 : 0.09);

  if (isStunned) {
    rig.bodyPivot.position.y = (1.22 + floatOffset) * pal.scale;
    rig.bodyPivot.rotation.x = -0.35 + Math.sin(elapsed * 22) * 0.06;
    rig.bodyPivot.rotation.z = Math.sin(elapsed * 16) * 0.15;
    rig.armL.rotation.x = -1.1;
    rig.armR.rotation.x = -1.1;
  } else if (isTelegraph) {
    rig.bodyPivot.position.y = (1.12 + floatOffset) * pal.scale;
    rig.bodyPivot.rotation.x = 0.42;
    rig.bodyPivot.rotation.z = Math.sin(elapsed * 45) * 0.05;
    rig.armL.rotation.x = -1.55;
    rig.armR.rotation.x = -1.55;
    rig.jawL.rotation.z = -0.95;
    rig.jawR.rotation.z = 0.95;
  } else if (isSmashing) {
    const slam = Math.sin(elapsed * 11);
    rig.bodyPivot.position.y = (1.38 + Math.max(0, slam) * 0.18) * pal.scale;
    rig.bodyPivot.rotation.x = 0.25 - slam * 0.35;
    rig.armL.rotation.x = -1.2 + slam * 1.1;
    rig.armR.rotation.x = -1.2 + slam * 1.1;
  } else {
    const lean = m.overdrive ? 0.46 : isCharging ? 0.36 : 0.18;
    rig.bodyPivot.position.y = (1.36 + bob + floatOffset) * pal.scale;
    rig.bodyPivot.rotation.x = lean;
    rig.bodyPivot.rotation.z = stride * 0.08;
    rig.legL.rotation.x = stride * (isCharging ? 0.72 : 0.46);
    rig.legR.rotation.x = -stride * (isCharging ? 0.72 : 0.46);
    rig.armL.rotation.x = -stride * (isCharging ? 0.85 : 0.5) - (isCharging ? 0.5 : 0.15);
    rig.armR.rotation.x = stride * (isCharging ? 0.85 : 0.5) - (isCharging ? 0.5 : 0.15);
    const jawFlare = isCharging ? 0.68 : 0.38 + Math.sin(elapsed * 5) * 0.1;
    rig.jawL.rotation.z = -jawFlare;
    rig.jawR.rotation.z = jawFlare;
  }

  // Emissive visual feedback: Hit flash, Cryo Frost chill, Hacker EMP Jam, or Overdrive Rage
  if (m.hitFlashTimer > 0) {
    rig.chitinMat.emissive.setHex(0xffffff);
    rig.chitinMat.emissiveIntensity = 1.6;
  } else if (m.jammedTimer > 0) {
    rig.chitinMat.emissive.setHex(0x8b5cf6);
    rig.chitinMat.emissiveIntensity = 0.9 + Math.sin(elapsed * 30) * 0.4;
  } else if (m.slowTimer > 0) {
    rig.chitinMat.emissive.setHex(0x38bdf8);
    rig.chitinMat.emissiveIntensity = 1.05;
  } else if (m.overdrive) {
    rig.chitinMat.emissive.setHex(0x991108);
    rig.chitinMat.emissiveIntensity = 0.65 + Math.sin(elapsed * 18) * 0.3;
  } else {
    rig.chitinMat.emissive.setHex(0x000000);
    rig.chitinMat.emissiveIntensity = 0;
  }

  rig.coreMat.emissiveIntensity = m.overdrive ? 6.2 : 3.0 + Math.sin(elapsed * 8) * 1.1;
  rig.coreMesh.rotation.y = elapsed * 2.5;
  rig.monsterLight.intensity = m.overdrive ? 9.5 : isCharging ? 6.8 : 4.5;
}

export interface WeaponViewmodels {
  container: THREE.Group;
  groups: Record<WeaponId, THREE.Group>;
  muzzleFlash: THREE.Mesh;
  muzzleLight: THREE.PointLight;
}

export function buildWeaponViewmodels(): WeaponViewmodels {
  const container = new THREE.Group();

  const gunmetal = new THREE.MeshStandardMaterial({ color: 0x262c34, roughness: 0.28, metalness: 0.88 });
  const darkPolymer = new THREE.MeshStandardMaterial({ color: 0x16191e, roughness: 0.72, metalness: 0.18 });
  const chromeBlade = new THREE.MeshStandardMaterial({ color: 0xd4dde8, roughness: 0.16, metalness: 0.96 });
  const cyanGlow = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 3.0 });
  const cryoGlow = new THREE.MeshStandardMaterial({ color: 0xbae6fd, emissive: 0x38bdf8, emissiveIntensity: 3.6 });
  const amberGlow = new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 2.8 });
  const redGlow = new THREE.MeshStandardMaterial({ color: 0xff2222, emissive: 0xff1111, emissiveIntensity: 3.5 });

  // 0. Unarmed (Empty Armored Tactical Hands)
  const unarmed = new THREE.Group();
  const handR = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, 0.2), darkPolymer);
  handR.position.set(0.06, -0.08, -0.22);
  handR.rotation.set(0.25, -0.2, 0.15);
  const cuffR = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.09, 0.06), cyanGlow);
  cuffR.position.set(0.07, -0.11, -0.1);
  const handL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, 0.2), darkPolymer);
  handL.position.set(-0.56, -0.1, -0.26);
  handL.rotation.set(0.3, 0.25, -0.15);
  unarmed.add(handR, cuffR, handL);

  // 1. Stun Pistol
  const stun_pistol = new THREE.Group();
  const pSlide = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.062, 0.28), gunmetal);
  pSlide.position.set(0, 0.03, -0.21);
  const pGrip = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.14, 0.075), darkPolymer);
  pGrip.position.set(0, -0.09, -0.09);
  pGrip.rotation.x = 0.22;
  const pCoil = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.22, 10), cyanGlow);
  pCoil.rotation.x = Math.PI / 2;
  pCoil.position.set(0, 0.026, -0.43);
  stun_pistol.add(pSlide, pGrip, pCoil);

  // 2. Pulse Shotgun
  const pulse_shotgun = new THREE.Group();
  const sgRec = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.098, 0.36), gunmetal);
  sgRec.position.set(0, 0.005, -0.16);
  const sgBar = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.027, 0.68, 12), gunmetal);
  sgBar.rotation.x = Math.PI / 2;
  sgBar.position.set(0, 0.032, -0.58);
  const sgPump = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.25, 10), darkPolymer);
  sgPump.rotation.x = Math.PI / 2;
  sgPump.position.set(0, -0.018, -0.49);
  const sgCore = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.024, 0.26), amberGlow);
  sgCore.position.set(0, 0.016, -0.18);
  const sgSight = new THREE.Mesh(new THREE.SphereGeometry(0.008, 6, 6), redGlow);
  sgSight.position.set(0, 0.075, -0.15);
  pulse_shotgun.add(sgRec, sgBar, sgPump, sgCore, sgSight);

  // 3. Arc SMG
  const arc_smg = new THREE.Group();
  const smgBody = new THREE.Mesh(new THREE.BoxGeometry(0.064, 0.09, 0.34), gunmetal);
  smgBody.position.set(0, 0.01, -0.2);
  const smgBar = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.32, 10), darkPolymer);
  smgBar.rotation.x = Math.PI / 2;
  smgBar.position.set(0, 0.02, -0.48);
  const smgMag = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.2, 0.055), darkPolymer);
  smgMag.position.set(0, -0.12, -0.24);
  smgMag.rotation.x = -0.18;
  const smgRail = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.016, 0.34), cyanGlow);
  smgRail.position.set(0, 0.062, -0.26);
  arc_smg.add(smgBody, smgBar, smgMag, smgRail);

  // 4. Cryo Rifle
  const cryo_rifle = new THREE.Group();
  const crBody = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.11, 0.44), gunmetal);
  crBody.position.set(0, 0.008, -0.22);
  const crTank = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.28, 12), cryoGlow);
  crTank.rotation.x = Math.PI / 2;
  crTank.position.set(0, 0.032, -0.52);
  const crNozzle = new THREE.Mesh(new THREE.ConeGeometry(0.044, 0.16, 8), gunmetal);
  crNozzle.rotation.x = -Math.PI / 2;
  crNozzle.position.set(0, 0.032, -0.72);
  cryo_rifle.add(crBody, crTank, crNozzle);

  // 5. Combat Blade
  const combat_blade = new THREE.Group();
  const kHilt = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.025, 0.16, 8), darkPolymer);
  kHilt.position.set(0, -0.08, -0.18);
  kHilt.rotation.x = -0.35;
  const kGuard = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.018, 0.032), gunmetal);
  kGuard.position.set(0, 0.0, -0.21);
  kGuard.rotation.x = -0.35;
  const kBlade = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.28, 0.052), chromeBlade);
  kBlade.position.set(0, 0.14, -0.27);
  kBlade.rotation.x = -0.35;
  combat_blade.add(kHilt, kGuard, kBlade);

  // 6. Plasma Katana
  const plasma_katana = new THREE.Group();
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xc29338, roughness: 0.26, metalness: 0.92 });
  const katHilt = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.02, 0.26, 8), darkPolymer);
  katHilt.position.set(0, -0.13, -0.14);
  katHilt.rotation.x = -0.45;
  const katTsuba = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.012, 12), brassMat);
  katTsuba.position.set(0, -0.01, -0.21);
  katTsuba.rotation.x = -0.45;
  const seg1 = new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.58, 0.034), chromeBlade);
  seg1.position.set(0, 0.28, -0.36);
  seg1.rotation.x = -0.48;
  const edge = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.6, 0.01), cyanGlow);
  edge.position.set(0, 0.29, -0.38);
  edge.rotation.x = -0.48;
  plasma_katana.add(katHilt, katTsuba, seg1, edge);
  plasma_katana.rotation.set(0.08, 0.18, 0.22);
  plasma_katana.position.set(0.04, -0.04, 0.05);

  const muzzleMat = new THREE.MeshBasicMaterial({
    color: 0x7dd3fc,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const muzzleFlash = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), muzzleMat);
  muzzleFlash.scale.set(0.9, 0.9, 2.2);
  muzzleFlash.position.set(0, 0.02, -0.88);
  muzzleFlash.visible = false;

  const muzzleLight = new THREE.PointLight(0x7dd3fc, 0, 12, 2);
  muzzleLight.position.set(0, 0.05, -0.8);

  container.add(
    unarmed,
    stun_pistol,
    pulse_shotgun,
    arc_smg,
    cryo_rifle,
    combat_blade,
    plasma_katana,
    muzzleFlash,
    muzzleLight,
  );
  container.position.set(0.28, -0.25, -0.22);

  return {
    container,
    groups: {
      unarmed,
      stun_pistol,
      pulse_shotgun,
      arc_smg,
      cryo_rifle,
      combat_blade,
      plasma_katana,
    },
    muzzleFlash,
    muzzleLight,
  };
}

export interface BarricadeVisual {
  id: string;
  group: THREE.Group;
  movingPart: THREE.Group;
  statusLightMat: THREE.MeshStandardMaterial;
  kind: Barricade['kind'];
}

export function buildBarricadeVisual(
  b: Barricade,
  hazardMat: THREE.MeshStandardMaterial,
  steelMat: THREE.MeshStandardMaterial,
  crateMat: THREE.MeshStandardMaterial,
): BarricadeVisual {
  const group = new THREE.Group();
  group.position.set(b.x, 0, b.z);
  if (b.orientation === 'ns') group.rotation.y = Math.PI / 2;

  const statusLightMat = new THREE.MeshStandardMaterial({
    color: 0x22d3ee,
    emissive: 0x06b6d4,
    emissiveIntensity: 2.5,
  });

  const movingPart = new THREE.Group();

  if (b.kind === 'blast_door') {
    const jambGeo = new THREE.BoxGeometry(0.45, 5.2, 0.72);
    const jambL = new THREE.Mesh(jambGeo, steelMat);
    jambL.position.set(-b.width * 0.5 - 0.15, 2.6, 0);
    const jambR = new THREE.Mesh(jambGeo, steelMat);
    jambR.position.set(b.width * 0.5 + 0.15, 2.6, 0);
    const header = new THREE.Mesh(new THREE.BoxGeometry(b.width + 0.8, 0.65, 0.8), steelMat);
    header.position.set(0, 4.95, 0);
    const beacon = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.16, 0.88), statusLightMat);
    beacon.position.set(0, 4.55, 0);
    group.add(jambL, jambR, header, beacon);

    const doorSlab = new THREE.Mesh(new THREE.BoxGeometry(b.width, 4.1, 0.36), hazardMat);
    doorSlab.position.set(0, 2.05, 0);
    movingPart.add(doorSlab);
    movingPart.position.y = 3.85;
    group.add(movingPart);
  } else {
    const pivotOffsetX = -b.width * 0.44;
    movingPart.position.set(pivotOffsetX, 0, 0);
    const frameH = b.width * 0.92;
    const postGeo = new THREE.BoxGeometry(0.14, frameH, 0.14);
    for (const px of [-0.45, 0.45]) {
      for (const pz of [-0.4, 0.4]) {
        const post = new THREE.Mesh(postGeo, steelMat);
        post.position.set(px, frameH / 2, pz);
        movingPart.add(post);
      }
    }
    for (let i = 0; i < 3; i++) {
      const crate = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.05, 0.92), crateMat);
      crate.position.set(0, 0.68 + i * 1.35, 0);
      movingPart.add(crate);
    }
    const beacon = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.22), statusLightMat);
    beacon.position.set(0.45, 1.8, 0.46);
    movingPart.add(beacon);
    group.add(movingPart);
  }

  return { id: b.id, group, movingPart, statusLightMat, kind: b.kind };
}

export interface TrapVisual {
  id: string;
  group: THREE.Group;
  jawL?: THREE.Mesh;
  jawR?: THREE.Mesh;
  beamGroup?: THREE.Group;
  ledMat: THREE.MeshStandardMaterial;
  kind: Trap['kind'];
}

export function buildTrapVisual(tr: Trap, steelMat: THREE.MeshStandardMaterial): TrapVisual {
  const group = new THREE.Group();
  group.position.set(tr.x, 0, tr.z);

  const ledColor = tr.kind === 'stasis_mine' ? 0xa3e635 : 0xff2222;
  const ledMat = new THREE.MeshStandardMaterial({
    color: ledColor,
    emissive: ledColor,
    emissiveIntensity: 3.4,
  });

  if (tr.kind === 'stasis_mine') {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.65, 0.14, 6), steelMat);
    base.position.y = 0.07;
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 8), ledMat);
    dome.position.y = 0.14;
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.7, 0.88, 16),
      new THREE.MeshBasicMaterial({ color: 0xa3e635, transparent: true, opacity: 0.55, side: THREE.DoubleSide }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.03;
    group.add(base, dome, ring);
    return { id: tr.id, group, ledMat, kind: tr.kind };
  }

  if (tr.kind === 'bear_trap') {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.74, 0.08, 16), steelMat);
    base.position.y = 0.04;
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.11, 12), ledMat);
    plate.position.y = 0.06;
    const jawGeo = new THREE.TorusGeometry(0.54, 0.07, 6, 14, Math.PI);
    const jawL = new THREE.Mesh(jawGeo, steelMat);
    jawL.position.set(0, 0.08, 0);
    jawL.rotation.x = Math.PI / 2;
    const jawR = new THREE.Mesh(jawGeo, steelMat);
    jawR.position.set(0, 0.08, 0);
    jawR.rotation.x = Math.PI / 2;
    jawR.rotation.z = Math.PI;
    group.add(base, plate, jawL, jawR);
    return { id: tr.id, group, jawL, jawR, ledMat, kind: tr.kind };
  }

  const pylonGeo = new THREE.CylinderGeometry(0.1, 0.14, 1.05, 8);
  const pL = new THREE.Mesh(pylonGeo, steelMat);
  pL.position.set(-1.1, 0.52, 0);
  const pR = new THREE.Mesh(pylonGeo, steelMat);
  pR.position.set(1.1, 0.52, 0);
  const capL = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), ledMat);
  capL.position.set(-1.1, 1.08, 0);
  const capR = capL.clone();
  capR.position.x = 1.1;

  const beamGroup = new THREE.Group();
  const beamMat = new THREE.MeshBasicMaterial({
    color: tr.kind === 'laser_spike' ? 0xff2233 : 0xf97316,
    transparent: true,
    opacity: 0.85,
  });
  const heights = tr.kind === 'laser_spike' ? [0.22, 0.55, 0.88] : [0.68, 0.92];
  for (const h of heights) {
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 2.2, 6), beamMat);
    beam.rotation.z = Math.PI / 2;
    beam.position.y = h;
    beamGroup.add(beam);
  }
  group.add(pL, pR, capL, capR, beamGroup);
  return { id: tr.id, group, beamGroup, ledMat, kind: tr.kind };
}

export interface SupplyVisual {
  id: string;
  group: THREE.Group;
  bobGroup: THREE.Group;
}

export function buildSupplyVisual(
  s: SupplyItem,
  contactShadowMat: THREE.MeshBasicMaterial,
): SupplyVisual {
  const group = new THREE.Group();
  group.position.set(s.x, 0, s.z);

  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.55, 16), contactShadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  group.add(shadow);

  const bobGroup = new THREE.Group();
  bobGroup.position.y = 0.52;
  group.add(bobGroup);

  const isWeapon = s.kind.startsWith('weapon_');

  if (isWeapon) {
    const accent =
      s.kind === 'weapon_cryo_rifle'
        ? 0x38bdf8
        : s.kind === 'weapon_pulse_shotgun'
          ? 0xf59e0b
          : s.kind === 'weapon_plasma_katana'
            ? 0xe879f9
            : 0x22d3ee;

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.45, 0.58, 20),
      new THREE.MeshBasicMaterial({ color: accent, side: THREE.DoubleSide, transparent: true, opacity: 0.72 }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.05;
    group.add(ring);

    const gunMat = new THREE.MeshStandardMaterial({ color: 0x28303c, roughness: 0.3, metalness: 0.85 });
    const glowMat = new THREE.MeshStandardMaterial({ color: accent, emissive: accent, emissiveIntensity: 3.0 });

    if (s.kind === 'weapon_combat_blade' || s.kind === 'weapon_plasma_katana') {
      const len = s.kind === 'weapon_plasma_katana' ? 1.05 : 0.58;
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.1, len), glowMat);
      const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.24, 8), gunMat);
      hilt.rotation.x = Math.PI / 2;
      hilt.position.z = len * 0.5 + 0.12;
      bobGroup.add(blade, hilt);
    } else {
      const bodyLen = s.kind === 'weapon_stun_pistol' ? 0.42 : 0.85;
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.18, bodyLen), gunMat);
      const core = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, bodyLen * 0.65), glowMat);
      const grip = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.22, 0.12), gunMat);
      grip.position.set(0, -0.15, bodyLen * 0.22);
      bobGroup.add(body, core, grip);
    }
    return { id: s.id, group, bobGroup };
  }

  if (s.kind === 'medkit') {
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(0.52, 0.36, 0.24),
      new THREE.MeshStandardMaterial({ color: 0xeaf0f6, roughness: 0.32, metalness: 0.15 }),
    );
    const crossMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 2.2 });
    const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.075, 0.26), crossMat);
    const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.24, 0.26), crossMat);
    bobGroup.add(box, crossH, crossV);
  } else if (s.kind === 'adrenaline') {
    const capMat = new THREE.MeshStandardMaterial({ color: 0x262d36, roughness: 0.3, metalness: 0.85 });
    const glowMat = new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x06b6d4, emissiveIntensity: 3.2 });
    const vial = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.42, 12), glowMat);
    const capT = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.09, 12), capMat);
    capT.position.y = 0.24;
    bobGroup.rotation.z = 0.35;
    bobGroup.add(vial, capT);
  } else if (s.kind === 'battery') {
    const cell = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.14, 0.38, 12),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xeab308, emissiveIntensity: 2.8 }),
    );
    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.16, 0.07, 12),
      new THREE.MeshStandardMaterial({ color: 0x1e242c, roughness: 0.3, metalness: 0.85 }),
    );
    cap.position.y = 0.2;
    bobGroup.add(cell, cap);
  } else {
    // Ammo crate
    const crate = new THREE.Mesh(
      new THREE.BoxGeometry(0.56, 0.32, 0.36),
      new THREE.MeshStandardMaterial({ color: 0x3b231e, roughness: 0.55, metalness: 0.45 }),
    );
    const band = new THREE.Mesh(
      new THREE.BoxGeometry(0.58, 0.08, 0.38),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 2.6 }),
    );
    bobGroup.add(crate, band);
  }

  return { id: s.id, group, bobGroup };
}

export interface BreakerVisual {
  id: string;
  group: THREE.Group;
  lever: THREE.Mesh;
  tubeMat: THREE.MeshStandardMaterial;
}

export function buildBreakerVisual(
  br: PowerBreaker,
  steelMat: THREE.MeshStandardMaterial,
): BreakerVisual {
  const group = new THREE.Group();
  group.position.set(br.x, 0, br.z);
  group.rotation.y = br.facingYaw;

  const consoleBody = new THREE.Mesh(new THREE.BoxGeometry(1.15, 2.1, 0.62), steelMat);
  consoleBody.position.y = 1.05;

  const tubeMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xf59e0b,
    emissiveIntensity: 2.6,
    roughness: 0.2,
  });

  const bar1 = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.72, 10), tubeMat);
  bar1.position.set(-0.28, 1.55, 0.33);
  const bar2 = bar1.clone();
  bar2.position.x = 0.28;

  const lever = new THREE.Mesh(
    new THREE.BoxGeometry(0.36, 0.09, 0.26),
    new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.4, metalness: 0.4 }),
  );
  lever.position.set(0, 1.12, 0.38);
  lever.rotation.x = -0.55;

  group.add(consoleBody, bar1, bar2, lever);
  return { id: br.id, group, lever, tubeMat };
}

export interface HelipadZoneVisual {
  group: THREE.Group;
  gateDoorMesh: THREE.Mesh;
  gateFieldMat: THREE.MeshBasicMaterial;
  gateBeaconMat: THREE.MeshStandardMaterial;
  gateLight: THREE.PointLight;
  crushDoorMesh: THREE.Mesh;
  strobeMat: THREE.MeshStandardMaterial;
  helicopterGroup: THREE.Group;
  mainRotor: THREE.Group;
  tailRotor: THREE.Group;
  heliSpotlight: THREE.PointLight;
}

/**
 * Builds the Outdoor/Rooftop Extraction Runway, Heavy Blast Gate,
 * Massive Automated Containment Blast Door (crushes pursuing monsters!),
 * Illuminated 'H' Helipad, and Multi-Part 3D Rescue Helicopter.
 */
export function buildHelipadZoneVisual(
  helipad: HelipadLayout,
  hazardMat: THREE.MeshStandardMaterial,
  steelMat: THREE.MeshStandardMaterial,
  signMat: THREE.MeshStandardMaterial,
  lightShaftAlphaTex: THREE.CanvasTexture,
): HelipadZoneVisual {
  const group = new THREE.Group();

  // 1. North Extraction Heavy Blast Gate Arch at gateZ
  const gateGroup = new THREE.Group();
  gateGroup.position.set(helipad.gateX, 0, helipad.gateZ);
  const pGeo = new THREE.BoxGeometry(0.9, 5.4, 1.1);
  const pL = new THREE.Mesh(pGeo, steelMat);
  pL.position.set(-4.6, 2.7, 0);
  const pR = new THREE.Mesh(pGeo, steelMat);
  pR.position.set(4.6, 2.7, 0);
  const arch = new THREE.Mesh(new THREE.BoxGeometry(10.2, 1.0, 1.2), steelMat);
  arch.position.set(0, 5.1, 0);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 1.2), signMat);
  sign.position.set(0, 5.05, 0.65);

  const gateBeaconMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xef4444,
    emissiveIntensity: 3.2,
  });
  const stripL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 4.4, 0.18), gateBeaconMat);
  stripL.position.set(-4.0, 2.2, 0.55);
  const stripR = stripL.clone();
  stripR.position.x = 4.0;

  // Heavy sliding Blast Gate door that lifts open when all nodes are activated
  const gateDoorMesh = new THREE.Mesh(new THREE.BoxGeometry(8.4, 4.6, 0.45), hazardMat);
  gateDoorMesh.position.set(0, 2.3, 0);

  const gateFieldMat = new THREE.MeshBasicMaterial({
    color: 0xef4444,
    transparent: true,
    opacity: 0.25,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const field = new THREE.Mesh(new THREE.PlaneGeometry(8.2, 4.5), gateFieldMat);
  field.position.set(0, 2.25, 0.35);

  const gateLight = new THREE.PointLight(0xff3333, 7.5, 18, 2);
  gateLight.position.set(0, 3.8, 1.4);

  gateGroup.add(pL, pR, arch, sign, stripL, stripR, gateDoorMesh, field, gateLight);
  group.add(gateGroup);

  // 2. Outdoor Extraction Runway Deck & Illuminated Side Guardrails
  const runwayLen = Math.abs(helipad.helipadZ - helipad.gateZ) + 10;
  const runwayDeck = new THREE.Mesh(
    new THREE.BoxGeometry(helipad.runwayHalfWidth * 2 + 1.2, 0.4, runwayLen),
    new THREE.MeshStandardMaterial({ color: 0x1c2129, roughness: 0.48, metalness: 0.55 }),
  );
  runwayDeck.position.set(helipad.gateX, -0.2, helipad.gateZ - runwayLen * 0.5 + 1.0);
  group.add(runwayDeck);

  const strobeMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xf59e0b,
    emissiveIntensity: 3.0,
  });

  // Runway guardrails + emergency strobe posts
  for (const side of [-1, 1]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.35, 1.15, runwayLen - 8), steelMat);
    rail.position.set(side * (helipad.runwayHalfWidth + 0.25), 0.58, helipad.gateZ - (runwayLen - 8) * 0.5);
    group.add(rail);

    for (let z = helipad.gateZ - 3.5; z >= helipad.helipadZ + 5.5; z -= 4.5) {
      const beacon = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.26, 0.26), strobeMat);
      beacon.position.set(side * (helipad.runwayHalfWidth + 0.25), 1.32, z);
      group.add(beacon);
    }
  }

  // 3. Massive Automated Containment Blast Door / Collapsing Gantry at crushDoorZ
  const gantryGroup = new THREE.Group();
  gantryGroup.position.set(helipad.gateX, 0, helipad.crushDoorZ);
  const gPillarL = new THREE.Mesh(new THREE.BoxGeometry(1.1, 6.2, 1.3), steelMat);
  gPillarL.position.set(-helipad.runwayHalfWidth - 0.3, 3.1, 0);
  const gPillarR = gPillarL.clone();
  gPillarR.position.x = helipad.runwayHalfWidth + 0.3;
  const gHeader = new THREE.Mesh(new THREE.BoxGeometry(helipad.runwayHalfWidth * 2 + 1.8, 1.2, 1.4), steelMat);
  gHeader.position.set(0, 5.8, 0);

  // This massive armored steel slab slams down from y=5.0 -> y=2.3 during the cutscene to crush pursuing monsters!
  const crushDoorMesh = new THREE.Mesh(
    new THREE.BoxGeometry(helipad.runwayHalfWidth * 2 + 0.2, 4.8, 0.72),
    hazardMat,
  );
  crushDoorMesh.position.set(0, 6.8, 0);
  gantryGroup.add(gPillarL, gPillarR, gHeader, crushDoorMesh);
  group.add(gantryGroup);

  // 4. Illuminated Circular Rescue Helipad with bold 'H' Marking
  const padGroup = new THREE.Group();
  padGroup.position.set(helipad.helipadX, 0, helipad.helipadZ);

  const padBase = new THREE.Mesh(
    new THREE.CylinderGeometry(helipad.helipadRadius + 1.8, helipad.helipadRadius + 2.2, 0.5, 28),
    new THREE.MeshStandardMaterial({ color: 0x222933, roughness: 0.45, metalness: 0.55 }),
  );
  padBase.position.y = -0.22;
  padGroup.add(padBase);

  const padRingMat = new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide });
  const padRing = new THREE.Mesh(new THREE.RingGeometry(4.1, 4.55, 32), padRingMat);
  padRing.rotation.x = -Math.PI / 2;
  padRing.position.y = 0.05;
  padGroup.add(padRing);

  // Bold 'H' Helipad Landing Symbol
  const hMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
  const hLeft = new THREE.Mesh(new THREE.PlaneGeometry(0.65, 3.8), hMat);
  hLeft.rotation.x = -Math.PI / 2;
  hLeft.position.set(-1.15, 0.06, 0);
  const hRight = hLeft.clone();
  hRight.position.x = 1.15;
  const hBar = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 0.65), hMat);
  hBar.rotation.x = -Math.PI / 2;
  hBar.position.set(0, 0.06, 0);
  padGroup.add(hLeft, hRight, hBar);

  // Perimeter glowing helipad landing lights
  const padLightMat = new THREE.MeshStandardMaterial({
    color: 0x10b981,
    emissive: 0x10b981,
    emissiveIntensity: 3.4,
  });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.24, 8), padLightMat);
    lamp.position.set(Math.cos(a) * 5.2, 0.14, Math.sin(a) * 5.2);
    padGroup.add(lamp);
  }
  group.add(padGroup);

  // 5. Detailed Multi-Part 3D Rescue Helicopter!
  const helicopterGroup = new THREE.Group();
  helicopterGroup.position.set(helipad.helipadX, 0.1, helipad.helipadZ);
  helicopterGroup.rotation.y = Math.PI * 0.2;

  const hullMat = new THREE.MeshStandardMaterial({ color: 0x26313d, roughness: 0.36, metalness: 0.72 });
  const rescueStripeMat = new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xea580c, emissiveIntensity: 0.8, roughness: 0.35 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 1.4, roughness: 0.12, metalness: 0.85 });
  const navRedMat = new THREE.MeshStandardMaterial({ color: 0xff2222, emissive: 0xff1111, emissiveIntensity: 4.5 });
  const navGreenMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x16a34a, emissiveIntensity: 4.5 });

  // Main Fuselage & Rescue Stripe
  const fuselage = new THREE.Mesh(new THREE.BoxGeometry(2.35, 1.85, 5.2), hullMat);
  fuselage.position.set(0, 1.55, 0);
  const nose = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.45, 1.7), glassMat);
  nose.position.set(0, 1.4, 2.95);
  nose.rotation.x = 0.22;
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.42, 0.32, 4.8), rescueStripeMat);
  stripe.position.set(0, 1.45, 0);

  // Engine Turbine Cowling
  const turbine = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.65, 2.4), steelMat);
  turbine.position.set(0, 2.75, 0.1);

  // Tail Boom & Vertical Stabilizer Fin
  const tailBoom = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.52, 5.0, 8), hullMat);
  tailBoom.rotation.x = Math.PI / 2;
  tailBoom.position.set(0, 1.85, -4.8);
  const tailFin = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.8, 1.15), rescueStripeMat);
  tailFin.position.set(0, 2.35, -7.1);

  // Landing Skids
  for (const sx of [-1.25, 1.25]) {
    const skid = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 5.4, 8), steelMat);
    skid.rotation.x = Math.PI / 2;
    skid.position.set(sx, 0.18, 0.3);
    const strutF = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.0, 6), steelMat);
    strutF.position.set(sx * 0.85, 0.62, 1.5);
    strutF.rotation.z = sx > 0 ? -0.35 : 0.35;
    const strutB = strutF.clone();
    strutB.position.z = -1.2;
    helicopterGroup.add(skid, strutF, strutB);
  }

  // Nav Strobes (Red Port / Green Starboard)
  const navL = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), navRedMat);
  navL.position.set(-1.32, 1.65, 1.2);
  const navR = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), navGreenMat);
  navR.position.set(1.32, 1.65, 1.2);

  // Sweeping Volumetric Spotlight Cone under nose
  const beamGeo = new THREE.CylinderGeometry(0.2, 2.6, 12, 14, 1, true);
  beamGeo.translate(0, -6, 0);
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xe0f7ff,
    alphaMap: lightShaftAlphaTex,
    transparent: true,
    opacity: 0.22,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const searchBeam = new THREE.Mesh(beamGeo, beamMat);
  searchBeam.position.set(0, 1.0, 3.5);
  searchBeam.rotation.x = 0.72;

  const heliSpotlight = new THREE.PointLight(0xe0f7ff, 12, 26, 1.6);
  heliSpotlight.position.set(0, 3.2, 3.6);

  // Main 4-Blade Spinning Rotor
  const mainRotor = new THREE.Group();
  mainRotor.position.set(0, 3.32, 0.1);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.55, 8), steelMat);
  mainRotor.add(mast);
  const bladeMat = new THREE.MeshStandardMaterial({ color: 0x151920, roughness: 0.35, metalness: 0.7 });
  for (let i = 0; i < 4; i++) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.05, 5.2), bladeMat);
    blade.rotation.y = (i * Math.PI) / 2;
    blade.position.y = 0.2;
    mainRotor.add(blade);
  }

  // Spinning Tail Rotor
  const tailRotor = new THREE.Group();
  tailRotor.position.set(0.24, 2.45, -7.2);
  for (let i = 0; i < 2; i++) {
    const tb = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.6, 0.18), bladeMat);
    tb.rotation.x = (i * Math.PI) / 2;
    tailRotor.add(tb);
  }

  helicopterGroup.add(
    fuselage,
    nose,
    stripe,
    turbine,
    tailBoom,
    tailFin,
    navL,
    navR,
    searchBeam,
    heliSpotlight,
    mainRotor,
    tailRotor,
  );
  group.add(helicopterGroup);

  return {
    group,
    gateDoorMesh,
    gateFieldMat,
    gateBeaconMat,
    gateLight,
    crushDoorMesh,
    strobeMat,
    helicopterGroup,
    mainRotor,
    tailRotor,
    heliSpotlight,
  };
}

export interface TeammateAvatarRig {
  id: string;
  root: THREE.Group;
  bodyGroup: THREE.Group;
  legL: THREE.Mesh;
  legR: THREE.Mesh;
  armR: THREE.Group;
  visorMat: THREE.MeshStandardMaterial;
  flashlightCone: THREE.Mesh;
  downedRing: THREE.Mesh;
}

export function buildTeammateAvatarRig(
  id: string,
  accentHex: number,
  contactShadowMat: THREE.MeshBasicMaterial,
  lightShaftAlphaTex: THREE.CanvasTexture,
): TeammateAvatarRig {
  const root = new THREE.Group();

  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.65, 16), contactShadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  root.add(shadow);

  const armorMat = new THREE.MeshStandardMaterial({ color: 0x1e2530, roughness: 0.42, metalness: 0.65 });
  const trimMat = new THREE.MeshStandardMaterial({ color: accentHex, emissive: accentHex, emissiveIntensity: 0.9 });
  const visorMat = new THREE.MeshStandardMaterial({ color: accentHex, emissive: accentHex, emissiveIntensity: 2.8 });

  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const legGeo = new THREE.CylinderGeometry(0.11, 0.09, 0.82, 8);
  const legL = new THREE.Mesh(legGeo, armorMat);
  legL.position.set(-0.15, 0.42, 0);
  const legR = new THREE.Mesh(legGeo, armorMat);
  legR.position.set(0.15, 0.42, 0);
  bodyGroup.add(legL, legR);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.68, 0.3), armorMat);
  torso.position.set(0, 1.16, 0);
  const chestStrip = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.12, 0.32), trimMat);
  chestStrip.position.set(0, 1.24, 0);
  const backpack = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.44, 0.18), armorMat);
  backpack.position.set(0, 1.18, 0.22);
  bodyGroup.add(torso, chestStrip, backpack);

  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), armorMat);
  helmet.position.set(0, 1.66, 0);
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.09, 0.14), visorMat);
  visor.position.set(0, 1.67, -0.15);
  bodyGroup.add(helmet, visor);

  const armR = new THREE.Group();
  armR.position.set(0.32, 1.32, -0.05);
  const rifle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.11, 0.65), armorMat);
  rifle.position.set(-0.04, -0.16, -0.42);

  const coneGeo = new THREE.CylinderGeometry(0.06, 1.1, 6.2, 12, 1, true);
  coneGeo.translate(0, -3.1, 0);
  coneGeo.rotateX(-Math.PI / 2);
  const coneMat = new THREE.MeshBasicMaterial({
    color: 0xd8f3ff,
    alphaMap: lightShaftAlphaTex,
    transparent: true,
    opacity: 0.16,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const flashlightCone = new THREE.Mesh(coneGeo, coneMat);
  flashlightCone.position.set(-0.04, -0.14, -0.75);

  armR.add(rifle, flashlightCone);
  bodyGroup.add(armR);

  const downedRing = new THREE.Mesh(
    new THREE.RingGeometry(0.72, 0.95, 24),
    new THREE.MeshBasicMaterial({ color: 0xef4444, side: THREE.DoubleSide, transparent: true, opacity: 0.85 }),
  );
  downedRing.rotation.x = -Math.PI / 2;
  downedRing.position.y = 0.06;
  downedRing.visible = false;
  root.add(downedRing);

  return { id, root, bodyGroup, legL, legR, armR, visorMat, flashlightCone, downedRing };
}

export function animateTeammateRig(
  rig: TeammateAvatarRig,
  mate: SquadMateState,
  elapsed: number,
): void {
  if (mate.status === 'eliminated') {
    rig.root.visible = false;
    return;
  }
  rig.root.visible = true;
  rig.root.position.set(mate.x, 0, mate.z);
  rig.root.rotation.y = mate.yaw;

  if (mate.status === 'downed') {
    rig.bodyGroup.position.y = -0.78;
    rig.bodyGroup.rotation.x = -0.95;
    rig.flashlightCone.visible = false;
    rig.downedRing.visible = true;
    const pulse = 1 + Math.sin(elapsed * 8) * 0.12;
    rig.downedRing.scale.set(pulse, pulse, 1);
    (rig.downedRing.material as THREE.MeshBasicMaterial).color.setHex(
      mate.reviveProgress > 0.05 ? 0x10b981 : 0xef4444,
    );
    return;
  }

  rig.downedRing.visible = false;
  rig.flashlightCone.visible = mate.flashlightOn;
  const speed = Math.hypot(mate.vx, mate.vz);
  const stride = speed > 0.3 ? Math.sin(mate.gaitCycle) : 0;
  rig.bodyGroup.position.y = Math.abs(stride) * 0.06;
  rig.bodyGroup.rotation.x = mate.isSprinting ? -0.14 : 0;
  rig.legL.rotation.x = stride * 0.65;
  rig.legR.rotation.x = -stride * 0.65;
  rig.armR.rotation.x = Math.sin(elapsed * 2.5) * 0.03;
}

export function buildThemePropMesh(
  prop: ThemePropPlacement,
  theme: MapThemeSpec,
  steelMat: THREE.MeshStandardMaterial,
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(prop.x, 0, prop.z);
  g.rotation.y = prop.rotY;

  const primaryGlow = new THREE.MeshStandardMaterial({
    color: theme.primaryAccentHex,
    emissive: theme.primaryAccentHex,
    emissiveIntensity: 2.6,
  });
  const secondaryGlow = new THREE.MeshStandardMaterial({
    color: theme.secondaryAccentHex,
    emissive: theme.secondaryAccentHex,
    emissiveIntensity: 2.4,
  });

  switch (prop.style) {
    case 'holo_console': {
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.05, 0.62), steelMat);
      base.position.y = 0.525;
      const screen = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.52, 0.06), primaryGlow);
      screen.position.set(0, 1.38, 0.06);
      screen.rotation.x = -0.25;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.025, 6, 16), secondaryGlow);
      ring.position.set(0, 2.02, 0);
      g.add(base, screen, ring);
      break;
    }
    case 'spark_panel': {
      const cab = new THREE.Mesh(new THREE.BoxGeometry(0.88, 2.1, 0.48), steelMat);
      cab.position.y = 1.05;
      const strobe = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.22, 10), primaryGlow);
      strobe.position.set(0, 2.22, 0);
      g.add(cab, strobe);
      break;
    }
    case 'metro_pillar': {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.5, 5.2, 8), steelMat);
      col.position.y = 2.6;
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.49, 0.49, 0.26, 8), secondaryGlow);
      band.position.y = 1.65;
      g.add(col, band);
      break;
    }
    case 'stasis_pod': {
      const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.62, 0.4, 14), steelMat);
      ped.position.y = 0.2;
      const glass = new THREE.Mesh(
        new THREE.CylinderGeometry(0.46, 0.46, 2.35, 14),
        new THREE.MeshStandardMaterial({ color: 0xbae6fd, emissive: 0x0ea5e9, emissiveIntensity: 0.75, transparent: true, opacity: 0.42 }),
      );
      glass.position.y = 1.52;
      const core = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 1.65, 10), primaryGlow);
      core.position.y = 1.52;
      g.add(ped, glass, core);
      break;
    }
    case 'lava_conduit': {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.64, 0.55, 10), steelMat);
      base.position.y = 0.28;
      const core = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 4.6, 10), primaryGlow);
      core.position.y = 2.6;
      g.add(base, core);
      break;
    }
    case 'server_tower': {
      const rack = new THREE.Mesh(new THREE.BoxGeometry(0.92, 4.4, 0.72), steelMat);
      rack.position.y = 2.2;
      g.add(rack);
      for (let i = 0; i < 6; i++) {
        const led = new THREE.Mesh(
          new THREE.BoxGeometry(0.68, 0.07, 0.76),
          i % 2 === 0 ? primaryGlow : secondaryGlow,
        );
        led.position.y = 0.75 + i * 0.62;
        g.add(led);
      }
      break;
    }
  }
  return g;
}

export interface SonarWaveVisual {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  active: boolean;
  radius: number;
}

export function buildSonarWaveVisual(): SonarWaveVisual {
  const mat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const mesh = new THREE.Mesh(new THREE.RingGeometry(0.85, 1.0, 36), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.22;
  mesh.visible = false;
  return { mesh, mat, active: false, radius: 1 };
}
