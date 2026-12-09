import { CHARACTER_CLASSES } from './classes';
import {
  CELL_SIZE,
  findGridPath,
  generateProceduralMap,
  gridToWorld,
  hasLineOfSight,
  resolveWorldCollision,
  worldToGrid,
} from './levelData';
import { calculateRunCredits } from './progression';
import { MAP_THEMES } from './themes';
import type {
  CharacterClassId,
  FirearmId,
  HudSnapshot,
  InputState,
  LobbyConfig,
  MonsterArchetype,
  MonsterState,
  PlayerState,
  PromptInfo,
  SquadMateState,
  SupplyKind,
  WeaponId,
  WeaponSpec,
  WorldSimState,
} from './types';

export const WEAPONS: Record<WeaponId, WeaponSpec> = {
  unarmed: {
    id: 'unarmed',
    slot: 0,
    name: 'Empty Hands',
    shortName: 'UNARMED',
    role: 'Scavenge glowing weapons across the sector',
    isMelee: true,
    stunDuration: 0.45,
    slowDuration: 0,
    knockback: 3.4,
    cooldown: 0.55,
    range: 2.15,
    spread: 0,
    maxMag: 0,
    pickupAmmo: 0,
    parryWindow: 0.14,
  },
  stun_pistol: {
    id: 'stun_pistol',
    slot: 1,
    name: 'Stun Pistol',
    shortName: 'PISTOL',
    role: 'Precision arc stun sidearm (limited cells)',
    isMelee: false,
    stunDuration: 2.1,
    slowDuration: 0,
    knockback: 5.8,
    cooldown: 0.36,
    range: 26,
    spread: 0.03,
    maxMag: 10,
    pickupAmmo: 6,
    parryWindow: 0,
  },
  pulse_shotgun: {
    id: 'pulse_shotgun',
    slot: 2,
    name: 'Pulse Shotgun',
    shortName: 'SHOTGUN',
    role: 'Heavy knockback blast & stagger (scarce shells)',
    isMelee: false,
    stunDuration: 3.1,
    slowDuration: 0,
    knockback: 11.4,
    cooldown: 0.88,
    range: 16,
    spread: 0.22,
    maxMag: 6,
    pickupAmmo: 4,
    parryWindow: 0,
  },
  arc_smg: {
    id: 'arc_smg',
    slot: 3,
    name: 'Arc SMG',
    shortName: 'ARC SMG',
    role: 'Rapid stagger bursts to check swarms',
    isMelee: false,
    stunDuration: 0.95,
    slowDuration: 0,
    knockback: 3.4,
    cooldown: 0.14,
    range: 22,
    spread: 0.08,
    maxMag: 24,
    pickupAmmo: 16,
    parryWindow: 0,
  },
  cryo_rifle: {
    id: 'cryo_rifle',
    slot: 4,
    name: 'Cryo Rifle',
    shortName: 'CRYO',
    role: 'Freezes & heavily slows buffed pursuers',
    isMelee: false,
    stunDuration: 1.35,
    slowDuration: 5.0,
    knockback: 4.8,
    cooldown: 0.62,
    range: 28,
    spread: 0.02,
    maxMag: 8,
    pickupAmmo: 5,
    parryWindow: 0,
  },
  combat_blade: {
    id: 'combat_blade',
    slot: 5,
    name: 'Combat Blade',
    shortName: 'BLADE',
    role: 'Fast melee parry & instant trap disarm',
    isMelee: true,
    stunDuration: 1.25,
    slowDuration: 0,
    knockback: 5.0,
    cooldown: 0.36,
    range: 2.7,
    spread: 0,
    maxMag: 0,
    pickupAmmo: 0,
    parryWindow: 0.32,
  },
  plasma_katana: {
    id: 'plasma_katana',
    slot: 6,
    name: 'Plasma Katana',
    shortName: 'KATANA',
    role: 'Wide arc parry, heavy pushback & trap slice',
    isMelee: true,
    stunDuration: 2.25,
    slowDuration: 0,
    knockback: 8.4,
    cooldown: 0.48,
    range: 3.6,
    spread: 0,
    maxMag: 0,
    pickupAmmo: 0,
    parryWindow: 0.44,
  },
};

export const WEAPON_SLOT_ORDER: readonly WeaponId[] = [
  'stun_pistol',
  'pulse_shotgun',
  'arc_smg',
  'cryo_rifle',
  'combat_blade',
  'plasma_katana',
];

export function isFirearm(w: WeaponId): w is FirearmId {
  return w === 'stun_pistol' || w === 'pulse_shotgun' || w === 'arc_smg' || w === 'cryo_rifle';
}

interface MonsterArchetypeSpec {
  archetype: MonsterArchetype;
  name: string;
  stalkSpeed: number;
  chargeSpeed: number;
  overdriveSpeed: number;
  detectRange: number;
  lungeRange: number;
  damage: number;
  stunResist: number; // multiplier on stun duration (lower = more resistant)
  specialCooldown: number;
  shattersBarricadeInstantly: boolean;
}

export const MONSTER_SPECS: Record<MonsterArchetype, MonsterArchetypeSpec> = {
  stalker: {
    archetype: 'stalker',
    name: 'Stalker',
    stalkSpeed: 5.5,
    chargeSpeed: 7.9,
    overdriveSpeed: 9.2,
    detectRange: 21,
    lungeRange: 3.5,
    damage: 34,
    stunResist: 0.9,
    specialCooldown: 5.5,
    shattersBarricadeInstantly: false,
  },
  juggernaut: {
    archetype: 'juggernaut',
    name: 'Juggernaut',
    stalkSpeed: 4.1,
    chargeSpeed: 6.1,
    overdriveSpeed: 7.5,
    detectRange: 20,
    lungeRange: 3.2,
    damage: 52,
    stunResist: 0.42,
    specialCooldown: 7.0,
    shattersBarricadeInstantly: true,
  },
  phantom: {
    archetype: 'phantom',
    name: 'Phantom',
    stalkSpeed: 5.0,
    chargeSpeed: 6.9,
    overdriveSpeed: 8.3,
    detectRange: 23,
    lungeRange: 3.0,
    damage: 32,
    stunResist: 0.82,
    specialCooldown: 6.5,
    shattersBarricadeInstantly: false,
  },
  weaver: {
    archetype: 'weaver',
    name: 'Weaver',
    stalkSpeed: 5.3,
    chargeSpeed: 7.1,
    overdriveSpeed: 8.4,
    detectRange: 20,
    lungeRange: 2.9,
    damage: 28,
    stunResist: 0.9,
    specialCooldown: 8.2,
    shattersBarricadeInstantly: false,
  },
  banshee: {
    archetype: 'banshee',
    name: 'Banshee',
    stalkSpeed: 4.9,
    chargeSpeed: 6.8,
    overdriveSpeed: 8.2,
    detectRange: 25,
    lungeRange: 3.0,
    damage: 30,
    stunResist: 0.85,
    specialCooldown: 9.2,
    shattersBarricadeInstantly: false,
  },
  mimic: {
    archetype: 'mimic',
    name: 'Mimic',
    stalkSpeed: 5.2,
    chargeSpeed: 7.6,
    overdriveSpeed: 8.8,
    detectRange: 19,
    lungeRange: 3.4,
    damage: 42,
    stunResist: 0.82,
    specialCooldown: 7.5,
    shattersBarricadeInstantly: false,
  },
};

const ARCHETYPE_ROSTER: readonly MonsterArchetype[] = [
  'stalker',
  'juggernaut',
  'phantom',
  'weaver',
  'banshee',
  'mimic',
  'stalker',
];

const PLAYER_RADIUS = 0.46;
const MONSTER_RADIUS = 0.62;
const WALK_SPEED = 5.4;
const SPRINT_SPEED = 8.4;
const CRAWL_SPEED = 1.9;
const SLIDE_SPEED = 11.4;
const STAND_EYE_HEIGHT = 1.65;
const SLIDE_EYE_HEIGHT = 0.78;
const DOWNED_EYE_HEIGHT = 0.56;
const BLEEDOUT_SECONDS = 32;
const DEATH_SEQUENCE_SECONDS = 1.8;
const CUTSCENE_DURATION = 4.8;

const BOT_PROFILES: Array<{ name: string; classId: CharacterClassId; colorHex: number }> = [
  { name: 'VEX-01', classId: 'medic', colorHex: 0x10b981 },
  { name: 'KORA-7', classId: 'vanguard', colorHex: 0xef4444 },
  { name: 'NYX-9', classId: 'engineer', colorHex: 0xf59e0b },
];

export function createEmptyInput(): InputState {
  return {
    forward: false,
    backward: false,
    left: false,
    right: false,
    sprint: false,
    slidePressed: false,
    attackPressed: false,
    interactPressed: false,
    interactHeld: false,
    skillPressed: false,
    flashlightTogglePressed: false,
    lookBackHeld: false,
    spectateNextPressed: false,
    escapeHeld: false,
    turnLeft: false,
    turnRight: false,
    weaponSwitch: null,
  };
}

export function normalizeAngle(a: number): number {
  let r = a % (Math.PI * 2);
  if (r > Math.PI) r -= Math.PI * 2;
  if (r < -Math.PI) r += Math.PI * 2;
  return r;
}

export function getForwardVector(yaw: number): { x: number; z: number } {
  return { x: -Math.sin(yaw), z: -Math.cos(yaw) };
}

export function getRightVector(yaw: number): { x: number; z: number } {
  return { x: Math.cos(yaw), z: -Math.sin(yaw) };
}

function createMonsterEntity(
  id: string,
  archetype: MonsterArchetype,
  x: number,
  z: number,
  idx: number,
): MonsterState {
  const spec = MONSTER_SPECS[archetype];
  const isMimic = archetype === 'mimic';
  return {
    id,
    archetype,
    name: spec.name,
    x,
    z,
    yaw: Math.PI,
    vx: 0,
    vz: 0,
    behavior: isMimic ? 'DISGUISED' : 'STALKING',
    stateTimer: 0,
    stunTimer: 0,
    slowTimer: 0,
    jammedTimer: 0,
    attackCooldown: 0,
    specialCooldown: 2.5 + idx * 1.1,
    targetBarricadeId: null,
    targetId: 'local',
    gaitCycle: idx * 1.4,
    hitFlashTimer: 0,
    roarCooldown: 2.0 + idx * 1.5,
    rageLevel: 0,
    overdrive: false,
    disguised: isMimic,
    disguiseKind: idx % 2 === 0 ? 'loot_crate' : 'energy_node',
    path: [],
    pathRecalcTimer: idx * 0.12,
  };
}

export function createInitialSimState(
  config: Partial<LobbyConfig> = {},
  options?: { monsterArchetypes?: MonsterArchetype[] },
): WorldSimState {
  const classId: CharacterClassId = config.classId ?? 'runner';
  const cls = CHARACTER_CLASSES[classId];
  const seed = config.seed ?? 104729;
  const stage = Math.max(1, config.stage ?? 1);
  const themeChoice = config.themeChoice ?? 'cyber_lab';
  const squadMode = config.squadMode ?? 'bots';
  const botCount =
    squadMode === 'solo' ? 0 : Math.max(0, Math.min(3, config.botCount ?? 2));

  const map = generateProceduralMap(seed, themeChoice, stage);

  const squad: SquadMateState[] = [];
  if (squadMode === 'bots' || squadMode === 'host') {
    for (let i = 0; i < botCount; i++) {
      const profile = BOT_PROFILES[i % BOT_PROFILES.length];
      const botCls = CHARACTER_CLASSES[profile.classId];
      const offsetX = (i - (botCount - 1) / 2) * 1.5;
      squad.push({
        id: `bot_${i + 1}`,
        name: profile.name,
        isBot: true,
        classId: profile.classId,
        colorHex: profile.colorHex,
        x: map.playerSpawn.x + offsetX,
        z: map.playerSpawn.z + 1.15,
        yaw: 0,
        vx: 0,
        vz: 0,
        hp: botCls.maxHp,
        maxHp: botCls.maxHp,
        status: 'alive',
        bleedoutTimer: BLEEDOUT_SECONDS,
        reviveProgress: 0,
        activeWeapon: 'stun_pistol',
        flashlightOn: true,
        isSprinting: false,
        gaitCycle: i * 1.2,
        shootCooldown: 0,
        targetNodeId: null,
        path: [],
        pathTimer: 0,
        skillActiveTimer: 0,
      });
    }
  }

  // Spawn 3 to 6+ distinct monsters scaling up with each cleared stage
  const desiredArchetypes: MonsterArchetype[] =
    options?.monsterArchetypes ??
    ARCHETYPE_ROSTER.slice(0, Math.min(7, 3 + (stage - 1)));

  const monsters: MonsterState[] = desiredArchetypes.map((arch, idx) => {
    const sp = map.monsterSpawns[idx % map.monsterSpawns.length];
    return createMonsterEntity(`mon_${idx + 1}`, arch, sp.x, sp.z, idx);
  });

  const player: PlayerState = {
    id: 'local',
    name: config.playerName || 'OPERATIVE',
    classId,
    status: 'alive',
    bleedoutTimer: BLEEDOUT_SECONDS,
    reviveProgress: 0,
    deathSequenceTimer: 0,
    x: map.playerSpawn.x,
    y: 0,
    z: map.playerSpawn.z,
    vx: 0,
    vz: 0,
    yaw: map.playerSpawn.yaw,
    pitch: 0,
    hp: cls.maxHp,
    maxHp: cls.maxHp,
    armor: cls.maxArmor,
    maxArmor: cls.maxArmor,
    cheatDeathAvailable: cls.cheatDeath,
    stamina: 100,
    maxStamina: 100,
    adrenalineTimer: 0,
    flashlightOn: true,
    flashlightBattery: 100,
    lookingBack: false,
    lookBackBlend: 0,
    bansheeSlowTimer: 0,
    bansheeBlurTimer: 0,
    phantomGlitchTimer: 0,
    isSprinting: false,
    isSliding: false,
    slideTimer: 0,
    slideCooldown: 0,
    slideDirX: 0,
    slideDirZ: -1,
    headBobDist: 0,
    cameraHeight: STAND_EYE_HEIGHT,
    cameraTilt: 0,
    activeWeapon: 'unarmed', // Start EMPTY-HANDED — scavenge glowing weapons!
    ownedWeapons: [],
    ammo: {
      stun_pistol: 0,
      pulse_shotgun: 0,
      arc_smg: 0,
      cryo_rifle: 0,
    },
    weaponCooldown: 0,
    attackAnimTimer: 0,
    attackAnimDuration: 0.28,
    parryActiveTimer: 0,
    skillCooldownTimer: 0,
    skillActiveTimer: 0,
    sonarTimer: 0,
    hackerJamTimer: 0,
    trappedById: null,
    trapEscapeProgress: 0,
    trapImmunityTimer: 0,
    invulnerableTimer: 0,
    distanceTraveled: 0,
    spectateIndex: 0,
  };

  return {
    phase: 'title',
    stage,
    map,
    elapsed: 0,
    graceTimer: 2.2,
    hitstopTimer: 0,
    trauma: 0,
    hurtFlash: 0,
    parryFlash: 0,
    statusBanner: null,
    statusBannerTimer: 0,
    pickupFlash: null,
    pickupFlashTimer: 0,
    player,
    squad,
    monsters,
    barricades: map.barricades.map((b) => ({ ...b })),
    traps: map.traps.map((t) => ({ ...t })),
    supplies: map.supplies.map((s) => ({ ...s })),
    breakers: map.breakers.map((b) => ({ ...b })),
    extractionUnlocked: false,
    cutscene: {
      active: false,
      elapsed: 0,
      doorSlamProgress: 0,
      monstersCrushed: false,
      helicopterAltitude: 0,
      helicopterPitch: 0,
    },
    monsterStuns: 0,
    barricadesUsed: 0,
    trapsEscaped: 0,
    revivesCompleted: 0,
    endStats: null,
    events: [],
  };
}

export function setBanner(sim: WorldSimState, text: string, duration = 3.2): void {
  sim.statusBanner = text;
  sim.statusBannerTimer = duration;
}

export function applyLookDelta(sim: WorldSimState, dx: number, dy: number): void {
  if (sim.phase !== 'playing') return;
  if (sim.player.status === 'dying' || sim.player.status === 'eliminated') return;
  const sens = 0.0023;
  sim.player.yaw = normalizeAngle(sim.player.yaw - dx * sens);
  sim.player.pitch = Math.max(-1.05, Math.min(1.05, sim.player.pitch - dy * sens));
}

function getLivingSquadmates(sim: WorldSimState): SquadMateState[] {
  return sim.squad.filter((m) => m.status === 'alive' || m.status === 'downed');
}

function hasAnyLivingTeammate(sim: WorldSimState): boolean {
  return sim.squad.some((m) => m.status === 'alive');
}

function finishRun(sim: WorldSimState, outcome: 'victory' | 'defeat'): void {
  if (sim.phase === 'victory' || sim.phase === 'defeat') return;
  sim.phase = outcome;
  sim.cutscene.active = false;
  const breakersActivated = sim.breakers.filter((b) => b.activated).length;
  const credits = calculateRunCredits({
    survivalTime: sim.elapsed,
    breakersActivated,
    monsterStuns: sim.monsterStuns,
    revivesCompleted: sim.revivesCompleted,
    stage: sim.stage,
    victory: outcome === 'victory',
  });
  sim.endStats = {
    stage: sim.stage,
    survivalTime: sim.elapsed,
    breakersActivated,
    totalBreakers: sim.breakers.length,
    monsterStuns: sim.monsterStuns,
    barricadesUsed: sim.barricadesUsed,
    trapsEscaped: sim.trapsEscaped,
    revivesCompleted: sim.revivesCompleted,
    distanceMeters: Math.round(sim.player.distanceTraveled),
    mapThemeName: MAP_THEMES[sim.map.themeId].name,
    mapSeed: sim.map.seed,
    className: CHARACTER_CLASSES[sim.player.classId].name,
    outcome,
    credits,
  };
  sim.events.push({ type: outcome });
}

function triggerEliminationSequence(sim: WorldSimState): void {
  const p = sim.player;
  if (p.status === 'dying' || p.status === 'eliminated') return;
  p.status = 'dying';
  p.deathSequenceTimer = DEATH_SEQUENCE_SECONDS;
  p.trappedById = null;
  p.hp = 0;
  p.vx = 0;
  p.vz = 0;
  sim.trauma = 1.0;
  sim.hurtFlash = 1.0;
  sim.events.push({ type: 'player_eliminated', x: p.x, z: p.z, intensity: 1 });
  setBanner(sim, 'SIGNAL LOST // ELIMINATED', 4.0);
}

export function damagePlayer(
  sim: WorldSimState,
  amount: number,
  knockX = 0,
  knockZ = 0,
): void {
  const p = sim.player;
  const cls = CHARACTER_CLASSES[p.classId];
  if (p.status === 'dying' || p.status === 'eliminated') return;
  if (p.invulnerableTimer > 0) return;

  let remaining = amount;
  if (p.armor > 0) {
    const absorbed = Math.min(p.armor, remaining * 0.72);
    p.armor = Math.max(0, p.armor - absorbed);
    remaining -= absorbed;
  }

  p.hp = Math.max(0, p.hp - remaining);
  p.invulnerableTimer = 0.65;
  sim.hurtFlash = 1.0;
  sim.trauma = Math.min(1, sim.trauma + 0.65);

  const knockScale = 1 - cls.knockbackResist;
  if (knockX !== 0 || knockZ !== 0) {
    p.vx += knockX * knockScale;
    p.vz += knockZ * knockScale;
  }

  sim.events.push({ type: 'player_hurt', x: p.x, z: p.z, intensity: 1 });

  // Medic passive: survive 1 lethal hit with a temporary adrenaline burst!
  if (p.hp <= 0 && p.status === 'alive' && p.cheatDeathAvailable) {
    p.cheatDeathAvailable = false;
    p.hp = 26;
    p.adrenalineTimer = Math.max(p.adrenalineTimer, 4.2);
    p.invulnerableTimer = 1.6;
    p.stamina = p.maxStamina;
    sim.parryFlash = 0.8;
    setBanner(sim, 'MEDIC ADRENALINE SURGE — LETHAL HIT SURVIVED!', 3.2);
    return;
  }

  if (p.hp <= 0) {
    if (p.status === 'alive' && hasAnyLivingTeammate(sim)) {
      p.status = 'downed';
      p.bleedoutTimer = BLEEDOUT_SECONDS;
      p.reviveProgress = 0;
      p.trappedById = null;
      sim.events.push({ type: 'player_downed', x: p.x, z: p.z });
      setBanner(sim, 'YOU ARE DOWNED! CRAWL TO COVER — TEAMMATES CAN REVIVE [E]', 4.5);
    } else {
      triggerEliminationSequence(sim);
    }
  }
}

export function startExtractionCutscene(sim: WorldSimState): void {
  if (sim.phase === 'extracting' || sim.phase === 'victory') return;
  sim.phase = 'extracting';
  sim.cutscene = {
    active: true,
    elapsed: 0,
    doorSlamProgress: 0,
    monstersCrushed: false,
    helicopterAltitude: 0,
    helicopterPitch: 0,
  };
  sim.events.push({
    type: 'cutscene_start',
    x: sim.map.helipad.helipadX,
    z: sim.map.helipad.crushDoorZ,
  });
  setBanner(sim, 'CONTAINMENT BLAST DOOR ENGAGING — HOLD ON!', 3.5);
}

function stepExtractionCutscene(sim: WorldSimState, dt: number): void {
  const c = sim.cutscene;
  const prevElapsed = c.elapsed;
  c.elapsed += dt;
  sim.trauma = Math.max(0, sim.trauma - dt * 0.9);
  sim.hurtFlash = Math.max(0, sim.hurtFlash - dt * 2.0);

  const helipad = sim.map.helipad;

  // Phase A (0.0 -> 1.8s): Slow-motion blast door slams down, crushing pursuing Overdrive monsters!
  c.doorSlamProgress = Math.min(1, Math.pow(Math.min(1, c.elapsed / 1.35), 1.8));

  // Pull up to 4 nearest monsters right to the crushing threshold so the player sees them smashed
  const crushLimit = Math.min(4, sim.monsters.length);
  for (let i = 0; i < crushLimit; i++) {
    const m = sim.monsters[i];
    if (m.behavior === 'CRUSHED') continue;
    const laneX = (i - (crushLimit - 1) / 2) * 1.9;
    const targetZ = helipad.crushDoorZ + 0.85;
    m.x += (laneX - m.x) * Math.min(1, dt * 3.8);
    m.z += (targetZ - m.z) * Math.min(1, dt * 3.8);
    m.yaw = Math.atan2(-(laneX - m.x), -(targetZ - m.z));
    m.gaitCycle += dt * 4.5;
  }

  if (!c.monstersCrushed && c.elapsed >= 1.25) {
    c.monstersCrushed = true;
    sim.trauma = 1.0;
    for (let i = 0; i < crushLimit; i++) {
      sim.monsters[i].behavior = 'CRUSHED';
      sim.monsters[i].vx = 0;
      sim.monsters[i].vz = 0;
    }
    sim.events.push({
      type: 'cutscene_crush',
      x: helipad.helipadX,
      z: helipad.crushDoorZ,
      intensity: 1,
    });
    setBanner(sim, 'PURSUERS CRUSHED — RESCUE HELICOPTER LIFTING OFF!', 3.5);
  }

  // Phase B (1.8s -> 4.8s): Rescue helicopter lifts off from helipad
  if (prevElapsed < 1.8 && c.elapsed >= 1.8) {
    sim.events.push({
      type: 'helicopter_liftoff',
      x: helipad.helipadX,
      z: helipad.helipadZ,
      intensity: 1,
    });
  }

  if (c.elapsed >= 1.8) {
    const liftT = Math.min(1, (c.elapsed - 1.8) / (CUTSCENE_DURATION - 1.8));
    c.helicopterAltitude = liftT * liftT * 19.5;
    c.helicopterPitch = -liftT * 0.14;
  }

  if (c.elapsed >= CUTSCENE_DURATION) {
    finishRun(sim, 'victory');
  }
}

export function triggerClassSkill(sim: WorldSimState): boolean {
  const p = sim.player;
  if (p.status !== 'alive' || p.skillCooldownTimer > 0) return false;
  const cls = CHARACTER_CLASSES[p.classId];
  p.skillCooldownTimer = cls.skillCooldown;
  p.skillActiveTimer = cls.skillDuration;

  sim.events.push({
    type: 'skill_activate',
    x: p.x,
    z: p.z,
    classId: p.classId,
  });

  if (p.classId === 'runner') {
    p.adrenalineTimer = Math.max(p.adrenalineTimer, cls.skillDuration);
    p.stamina = p.maxStamina;
    setBanner(sim, 'OVERDRIVE DASH ENGAGED — MAX VELOCITY', 2.4);
  } else if (p.classId === 'engineer') {
    let fixed = 0;
    for (const b of sim.barricades) {
      if (Math.hypot(b.x - p.x, b.z - p.z) < 11.5) {
        if (b.state === 'open' || b.state === 'broken') {
          b.state = 'closed';
          b.progress = 1;
          b.hp = b.maxHp;
          fixed++;
        } else if (b.state === 'closed') {
          b.hp = b.maxHp;
          fixed++;
        }
      }
    }
    let disarmed = 0;
    for (const t of sim.traps) {
      if (t.armed && Math.hypot(t.x - p.x, t.z - p.z) < 6.5) {
        t.armed = false;
        t.rearmTimer = 24;
        disarmed++;
      }
    }
    setBanner(
      sim,
      `FORTIFY PULSE — ${fixed} BARRICADES LOCKED, ${disarmed} TRAPS DISARMED`,
      2.6,
    );
  } else if (p.classId === 'recon') {
    p.sonarTimer = cls.skillDuration;
    for (const m of sim.monsters) {
      if (m.disguised && Math.hypot(m.x - p.x, m.z - p.z) < 26) {
        revealMimic(sim, m, 'SONAR');
      }
    }
    setBanner(sim, 'SONAR PULSE — LOOT, TRAPS & PURSUERS TAGGED THROUGH WALLS', 2.8);
  } else if (p.classId === 'medic') {
    p.hp = Math.min(p.maxHp, p.hp + 42);
    for (const mate of sim.squad) {
      if (mate.status === 'alive') {
        mate.hp = Math.min(mate.maxHp, mate.hp + 42);
      } else if (mate.status === 'downed' && Math.hypot(mate.x - p.x, mate.z - p.z) < 9.0) {
        mate.reviveProgress = Math.min(1, mate.reviveProgress + 0.65);
      }
    }
    setBanner(sim, 'NANITE STIM — SQUAD VITALITY RESTORED', 2.4);
  } else if (p.classId === 'vanguard') {
    let hitCount = 0;
    for (const m of sim.monsters) {
      if (m.behavior === 'CRUSHED') continue;
      const dist = Math.hypot(m.x - p.x, m.z - p.z);
      if (dist < 8.5) {
        const dx = (m.x - p.x) / Math.max(0.1, dist);
        const dz = (m.z - p.z) / Math.max(0.1, dist);
        if (m.disguised) revealMimic(sim, m, 'SHOCKWAVE');
        stunMonster(sim, m, 3.0, dx * 11, dz * 11, false);
        hitCount++;
      }
    }
    sim.trauma = Math.min(1, sim.trauma + 0.55);
    setBanner(
      sim,
      hitCount > 0
        ? `CONCUSSION SLAM — ${hitCount} PURSUER${hitCount > 1 ? 'S' : ''} STAGGERED!`
        : 'CONCUSSION SLAM DEPLOYED',
      2.4,
    );
  } else if (p.classId === 'hacker') {
    p.hackerJamTimer = cls.skillDuration;
    let trapsDisabled = 0;
    for (const t of sim.traps) {
      if (t.armed && Math.hypot(t.x - p.x, t.z - p.z) < 14.5) {
        t.armed = false;
        t.triggered = false;
        t.rearmTimer = 28;
        trapsDisabled++;
      }
    }
    let jammedEntities = 0;
    for (const m of sim.monsters) {
      if (m.behavior === 'CRUSHED') continue;
      const dist = Math.hypot(m.x - p.x, m.z - p.z);
      if (dist < 22 && (m.archetype === 'phantom' || m.archetype === 'mimic')) {
        if (m.disguised) revealMimic(sim, m, 'EMP');
        m.jammedTimer = Math.max(m.jammedTimer, cls.skillDuration);
        m.slowTimer = Math.max(m.slowTimer, cls.skillDuration);
        jammedEntities++;
      } else if (dist < 14) {
        m.slowTimer = Math.max(m.slowTimer, 3.2);
      }
    }
    setBanner(
      sim,
      `EMP OVERRIDE — ${trapsDisabled} TRAPS DISABLED, ${jammedEntities} ANOMALIES JAMMED`,
      2.8,
    );
  }

  return true;
}

function revealMimic(sim: WorldSimState, m: MonsterState, source: string): void {
  if (!m.disguised) return;
  m.disguised = false;
  m.behavior = sim.extractionUnlocked ? 'OVERDRIVE' : 'CHARGING';
  m.hitFlashTimer = 0.25;
  sim.events.push({
    type: 'mimic_reveal',
    x: m.x,
    z: m.z,
    archetype: 'mimic',
    intensity: 1,
  });
  if (source === 'AMBUSH') {
    setBanner(sim, 'AMBUSH! MIMIC TRANSFORMED!', 2.4);
  }
}

export function stunMonster(
  sim: WorldSimState,
  m: MonsterState,
  baseDuration: number,
  knockX: number,
  knockZ: number,
  isParry: boolean,
): void {
  if (m.behavior === 'CRUSHED') return;
  const spec = MONSTER_SPECS[m.archetype];
  const effectiveDuration = Math.max(0.45, baseDuration * spec.stunResist);
  const wasAlreadyStunned = m.behavior === 'STUNNED' || m.behavior === 'PARRIED';

  m.behavior = isParry ? 'PARRIED' : 'STUNNED';
  m.stunTimer = Math.max(m.stunTimer, effectiveDuration);
  m.hitFlashTimer = 0.28;
  const knockMult = m.archetype === 'juggernaut' ? 0.45 : 1.0;
  m.vx = knockX * knockMult;
  m.vz = knockZ * knockMult;

  if (!wasAlreadyStunned) {
    sim.monsterStuns += 1;
  }
  if (isParry) {
    sim.parryFlash = 0.9;
    sim.hitstopTimer = 0.06;
    sim.events.push({ type: 'monster_parry', x: m.x, z: m.z, archetype: m.archetype });
    setBanner(sim, `PARRIED ${spec.name.toUpperCase()}!`, 1.8);
  } else {
    sim.events.push({ type: 'monster_stun', x: m.x, z: m.z, archetype: m.archetype });
  }
}

function triggerPlayerAttack(sim: WorldSimState): void {
  const p = sim.player;
  if (p.status !== 'alive' || p.trappedById || p.weaponCooldown > 0) return;

  const spec = WEAPONS[p.activeWeapon];

  if (!spec.isMelee && isFirearm(p.activeWeapon)) {
    if (p.ammo[p.activeWeapon] <= 0) {
      setBanner(sim, `${spec.name.toUpperCase()} EMPTY — SCAVENGE AMMO OR SWITCH WEAPON`, 1.8);
      return;
    }
    p.ammo[p.activeWeapon] -= 1;
    p.weaponCooldown = spec.cooldown;
    p.attackAnimDuration = Math.min(0.28, spec.cooldown * 0.85);
    p.attackAnimTimer = p.attackAnimDuration;
    sim.trauma = Math.min(1, sim.trauma + (p.activeWeapon === 'pulse_shotgun' ? 0.34 : 0.14));
    sim.events.push({ type: 'gunshot', x: p.x, z: p.z, weapon: p.activeWeapon });

    const fwd = getForwardVector(p.yaw);
    const maxCos = Math.cos(p.activeWeapon === 'pulse_shotgun' ? 0.34 : 0.16);

    // Check all active monsters in aim cone
    let bestHits = 0;
    for (const m of sim.monsters) {
      if (m.behavior === 'CRUSHED') continue;
      const dx = m.x - p.x;
      const dz = m.z - p.z;
      const dist = Math.hypot(dx, dz);
      if (dist > spec.range) continue;

      const dot = (dx * fwd.x + dz * fwd.z) / Math.max(0.001, dist);
      if (dot < maxCos) continue;
      if (!hasLineOfSight(sim.map.grid, p.x, p.z, m.x, m.z, sim.barricades, sim.extractionUnlocked)) {
        continue;
      }

      if (m.disguised) revealMimic(sim, m, 'GUNFIRE');

      const falloff = p.activeWeapon === 'pulse_shotgun' ? Math.max(0.5, 1 - dist / spec.range) : 1;
      const nx = dx / Math.max(0.001, dist);
      const nz = dz / Math.max(0.001, dist);

      if (spec.slowDuration > 0) {
        m.slowTimer = Math.max(m.slowTimer, spec.slowDuration);
      }
      sim.events.push({ type: 'monster_hit', x: m.x, z: m.z, weapon: p.activeWeapon });
      stunMonster(sim, m, spec.stunDuration * falloff, nx * spec.knockback * falloff, nz * spec.knockback * falloff, false);
      bestHits++;
      if (p.activeWeapon !== 'pulse_shotgun') break; // Only shotgun penetrates multiple close targets
    }

    if (bestHits > 0 && p.activeWeapon === 'cryo_rifle') {
      setBanner(sim, 'CRYO LOCK — PURSUER CHILLED & SLOWED', 1.6);
    }
    return;
  }

  // Melee / Unarmed Shove
  p.weaponCooldown = spec.cooldown;
  p.attackAnimDuration = spec.cooldown * 0.85;
  p.attackAnimTimer = p.attackAnimDuration;
  p.parryActiveTimer = spec.parryWindow;
  sim.events.push({ type: 'melee_swing', x: p.x, z: p.z, weapon: p.activeWeapon });

  const fwd = getForwardVector(p.yaw);

  // Blades can slash & disarm nearby armed traps!
  if (p.activeWeapon === 'combat_blade' || p.activeWeapon === 'plasma_katana') {
    for (const t of sim.traps) {
      if (!t.armed) continue;
      const dx = t.x - p.x;
      const dz = t.z - p.z;
      const dist = Math.hypot(dx, dz);
      if (dist <= spec.range + 0.45) {
        const dot = (dx * fwd.x + dz * fwd.z) / Math.max(0.001, dist);
        if (dot > 0.3) {
          t.armed = false;
          t.rearmTimer = 25;
          setBanner(sim, 'TRAP SLASHED & DISARMED', 1.6);
          break;
        }
      }
    }
  }

  // Hit / Parry monsters in melee arc
  for (const m of sim.monsters) {
    if (m.behavior === 'CRUSHED') continue;
    const dx = m.x - p.x;
    const dz = m.z - p.z;
    const dist = Math.hypot(dx, dz);
    if (dist > spec.range + 0.55) continue;
    const dot = (dx * fwd.x + dz * fwd.z) / Math.max(0.001, dist);
    if (dot < 0.15) continue;

    if (m.disguised) revealMimic(sim, m, 'MELEE');

    const nx = dx / Math.max(0.001, dist);
    const nz = dz / Math.max(0.001, dist);
    const isParry =
      (p.activeWeapon === 'combat_blade' || p.activeWeapon === 'plasma_katana') &&
      (m.behavior === 'LUNGE_TELEGRAPH' || m.behavior === 'ATTACKING');

    stunMonster(
      sim,
      m,
      isParry ? spec.stunDuration + 1.4 : spec.stunDuration,
      nx * spec.knockback * (isParry ? 1.45 : 1),
      nz * spec.knockback * (isParry ? 1.45 : 1),
      isParry,
    );
  }
}

export function findNearestPrompt(sim: WorldSimState): PromptInfo | null {
  const p = sim.player;
  if (p.status !== 'alive') return null;

  if (p.trappedById) {
    return {
      kind: 'trap_escape',
      label: 'HOLD [C] TO BREAK FREE',
      keyHint: 'C',
      progress: p.trapEscapeProgress,
    };
  }

  for (const mate of sim.squad) {
    if (mate.status === 'downed' && Math.hypot(mate.x - p.x, mate.z - p.z) < 2.8) {
      return {
        kind: 'revive',
        label: `REVIVE ${mate.name}`,
        keyHint: 'E',
        progress: mate.reviveProgress,
      };
    }
  }

  for (const brk of sim.breakers) {
    if (!brk.activated && Math.hypot(brk.x - p.x, brk.z - p.z) < 2.75) {
      return {
        kind: 'breaker',
        label: `ACTIVATE ${brk.label.toUpperCase()}`,
        keyHint: 'E',
        progress: brk.progress,
      };
    }
  }

  for (const bar of sim.barricades) {
    if (bar.state === 'open' && Math.hypot(bar.x - p.x, bar.z - p.z) < 3.4) {
      return {
        kind: 'barricade',
        label: bar.kind === 'blast_door' ? 'SLAM BLAST DOOR' : 'TOPPLES CRATE RACK',
        keyHint: 'E',
      };
    }
  }

  if (sim.extractionUnlocked) {
    const dGate = Math.hypot(sim.map.helipad.gateX - p.x, sim.map.helipad.gateZ - p.z);
    if (dGate < 8.5 && p.z > sim.map.helipad.crushDoorZ) {
      return {
        kind: 'extraction',
        label: 'SPRINT DOWN RUNWAY TO HELIPAD!',
        keyHint: 'SHIFT',
      };
    }
  }

  return null;
}

function handleInteract(sim: WorldSimState, input: InputState, dt: number): void {
  const p = sim.player;
  if (p.status !== 'alive' || p.trappedById) return;
  const cls = CHARACTER_CLASSES[p.classId];

  // Hold [E] to revive downed squadmate
  if (input.interactHeld) {
    for (const mate of sim.squad) {
      if (mate.status === 'downed' && Math.hypot(mate.x - p.x, mate.z - p.z) < 2.8) {
        mate.reviveProgress = Math.min(1, mate.reviveProgress + dt * 0.48 * cls.reviveSpeedMult);
        if (mate.reviveProgress >= 1) {
          mate.status = 'alive';
          mate.hp = Math.round(mate.maxHp * 0.65);
          mate.reviveProgress = 0;
          mate.bleedoutTimer = BLEEDOUT_SECONDS;
          sim.revivesCompleted += 1;
          sim.events.push({ type: 'player_revived', x: mate.x, z: mate.z });
          setBanner(sim, `${mate.name} REVIVED! (+$150 BONUS)`, 2.6);
        }
        return;
      }
    }
  }

  // Activate nearby Energy Node (Tap or Hold [E])
  if (input.interactPressed || input.interactHeld) {
    for (const brk of sim.breakers) {
      if (!brk.activated && Math.hypot(brk.x - p.x, brk.z - p.z) < 2.85) {
        if (input.interactPressed) {
          brk.progress = Math.min(1, brk.progress + 0.55 * cls.interactSpeedMult);
        } else {
          brk.progress = Math.min(1, brk.progress + dt * 1.15 * cls.interactSpeedMult);
        }
        if (brk.progress >= 1) {
          activateBreaker(sim, brk.id, p.name);
        }
        return;
      }
    }
  }

  // Tap [E] to slam barricade
  if (input.interactPressed) {
    for (const bar of sim.barricades) {
      if (bar.state === 'open' && Math.hypot(bar.x - p.x, bar.z - p.z) < 3.5) {
        bar.state = 'closing';
        bar.progress = 0;
        sim.barricadesUsed += 1;
        sim.trauma = Math.min(1, sim.trauma + 0.25);
        sim.events.push({ type: 'barricade_trigger', x: bar.x, z: bar.z });

        // Vanguard / Engineer heavy barricade slam shockwave stuns monsters near the barricade!
        if (cls.barricadeStunRadius > 0) {
          let stunned = 0;
          for (const m of sim.monsters) {
            if (m.behavior === 'CRUSHED') continue;
            const d = Math.hypot(m.x - bar.x, m.z - bar.z);
            if (d <= cls.barricadeStunRadius) {
              const nx = (m.x - bar.x) / Math.max(0.1, d);
              const nz = (m.z - bar.z) / Math.max(0.1, d);
              stunMonster(sim, m, cls.barricadeStunDuration, nx * 8.5, nz * 8.5, false);
              stunned++;
            }
          }
          if (stunned > 0) {
            setBanner(sim, `HEAVY BARRICADE SLAM STUNNED ${stunned} PURSUER${stunned > 1 ? 'S' : ''}!`, 2.2);
          }
        }
        return;
      }
    }
  }
}

export function activateBreaker(sim: WorldSimState, breakerId: string, actorName: string): void {
  const brk = sim.breakers.find((b) => b.id === breakerId);
  if (!brk || brk.activated) return;
  brk.activated = true;
  brk.progress = 1;
  sim.events.push({ type: 'breaker_activate', x: brk.x, z: brk.z });

  const doneCount = sim.breakers.filter((b) => b.activated).length;
  if (doneCount >= sim.breakers.length && !sim.extractionUnlocked) {
    sim.extractionUnlocked = true;
    // ALL active monsters enter aggressive OVERDRIVE during the final escape!
    for (const m of sim.monsters) {
      if (m.behavior === 'CRUSHED') continue;
      m.overdrive = true;
      m.disguised = false;
      m.rageLevel = 1.0;
      if (m.behavior !== 'STUNNED' && m.behavior !== 'PARRIED' && m.behavior !== 'TRAPPED') {
        m.behavior = 'OVERDRIVE';
      }
    }
    sim.trauma = Math.min(1, sim.trauma + 0.5);
    sim.events.push({
      type: 'extraction_open',
      x: sim.map.helipad.gateX,
      z: sim.map.helipad.gateZ,
    });
    setBanner(
      sim,
      'EXTRACTION GATE OPEN! MONSTERS IN OVERDRIVE — SPRINT TO THE HELIPAD!',
      5.5,
    );
  } else {
    setBanner(
      sim,
      `${actorName} ACTIVATED ${brk.label.toUpperCase()} (${doneCount}/${sim.breakers.length})`,
      3.0,
    );
  }
}

function equipWeaponIfOwned(p: PlayerState, w: WeaponId): void {
  if (w === 'unarmed' || p.ownedWeapons.includes(w)) {
    p.activeWeapon = w;
  }
}

function collectSupplyItem(sim: WorldSimState, kind: SupplyKind, x: number, z: number): void {
  const p = sim.player;
  sim.events.push({ type: 'supply_pickup', x, z, supplyKind: kind });

  const grantWeapon = (w: WeaponId, label: string) => {
    const isNew = !p.ownedWeapons.includes(w);
    if (isNew) {
      p.ownedWeapons.push(w);
      p.ownedWeapons.sort((a, b) => WEAPONS[a].slot - WEAPONS[b].slot);
    }
    if (isFirearm(w)) {
      const spec = WEAPONS[w];
      p.ammo[w] = Math.min(spec.maxMag * 2, p.ammo[w] + spec.pickupAmmo);
    }
    if (p.activeWeapon === 'unarmed' || isNew) {
      p.activeWeapon = w;
    }
    sim.pickupFlash = isNew ? `ACQUIRED ${label}` : `${label} AMMO`;
    sim.pickupFlashTimer = 2.0;
  };

  switch (kind) {
    case 'medkit':
      p.hp = Math.min(p.maxHp, p.hp + 45);
      sim.pickupFlash = '+45 HP MEDKIT';
      sim.pickupFlashTimer = 1.8;
      break;
    case 'adrenaline':
      p.adrenalineTimer = Math.max(p.adrenalineTimer, 6.5);
      p.stamina = p.maxStamina;
      sim.pickupFlash = 'ADRENALINE SURGE';
      sim.pickupFlashTimer = 1.8;
      break;
    case 'battery':
      p.flashlightBattery = Math.min(100, p.flashlightBattery + 55);
      sim.pickupFlash = '+55% FLASHLIGHT BATTERY';
      sim.pickupFlashTimer = 1.8;
      break;
    case 'ammo_crate': {
      let refilled = false;
      for (const w of p.ownedWeapons) {
        if (isFirearm(w)) {
          const spec = WEAPONS[w];
          p.ammo[w] = Math.min(spec.maxMag * 2, p.ammo[w] + Math.max(2, Math.ceil(spec.pickupAmmo * 0.65)));
          refilled = true;
        }
      }
      if (!refilled) {
        p.ammo.stun_pistol = Math.min(12, p.ammo.stun_pistol + 4);
      }
      sim.pickupFlash = 'SCARCE AMMO RESUPPLY';
      sim.pickupFlashTimer = 1.8;
      break;
    }
    case 'weapon_stun_pistol':
      grantWeapon('stun_pistol', 'STUN PISTOL');
      break;
    case 'weapon_pulse_shotgun':
      grantWeapon('pulse_shotgun', 'PULSE SHOTGUN');
      break;
    case 'weapon_arc_smg':
      grantWeapon('arc_smg', 'ARC SMG');
      break;
    case 'weapon_cryo_rifle':
      grantWeapon('cryo_rifle', 'CRYO RIFLE');
      break;
    case 'weapon_combat_blade':
      grantWeapon('combat_blade', 'COMBAT BLADE');
      break;
    case 'weapon_plasma_katana':
      grantWeapon('plasma_katana', 'PLASMA KATANA');
      break;
  }
}

function stepPlayer(sim: WorldSimState, input: InputState, dt: number): void {
  const p = sim.player;
  const cls = CHARACTER_CLASSES[p.classId];

  // Dramatic Death Sequence (slow-motion camera tumble to floor)
  if (p.status === 'dying') {
    p.deathSequenceTimer = Math.max(0, p.deathSequenceTimer - dt);
    const t = 1 - p.deathSequenceTimer / DEATH_SEQUENCE_SECONDS;
    p.cameraHeight = STAND_EYE_HEIGHT + (0.28 - STAND_EYE_HEIGHT) * Math.min(1, t * 1.45);
    p.cameraTilt = 0.68 * Math.min(1, t * 1.35);
    p.pitch = Math.max(-0.5, p.pitch - dt * 0.45);
    if (p.deathSequenceTimer <= 0) {
      p.status = 'eliminated';
      if (hasAnyLivingTeammate(sim)) {
        setBanner(sim, 'SIGNAL LOST — SPECTATING SQUAD ([TAB] TO SWITCH)', 5.0);
      } else {
        finishRun(sim, 'defeat');
      }
    }
    return;
  }

  if (p.status === 'eliminated') {
    if (input.spectateNextPressed) {
      const living = getLivingSquadmates(sim);
      if (living.length > 0) {
        p.spectateIndex = (p.spectateIndex + 1) % living.length;
      }
    }
    if (!hasAnyLivingTeammate(sim)) {
      finishRun(sim, 'defeat');
    }
    return;
  }

  // Cooldowns & status timers
  p.weaponCooldown = Math.max(0, p.weaponCooldown - dt);
  p.attackAnimTimer = Math.max(0, p.attackAnimTimer - dt);
  p.parryActiveTimer = Math.max(0, p.parryActiveTimer - dt);
  p.slideCooldown = Math.max(0, p.slideCooldown - dt);
  p.trapImmunityTimer = Math.max(0, p.trapImmunityTimer - dt);
  p.invulnerableTimer = Math.max(0, p.invulnerableTimer - dt);
  p.adrenalineTimer = Math.max(0, p.adrenalineTimer - dt);
  p.skillCooldownTimer = Math.max(0, p.skillCooldownTimer - dt);
  p.skillActiveTimer = Math.max(0, p.skillActiveTimer - dt);
  p.sonarTimer = Math.max(0, p.sonarTimer - dt);
  p.hackerJamTimer = Math.max(0, p.hackerJamTimer - dt);
  p.bansheeSlowTimer = Math.max(0, p.bansheeSlowTimer - dt);
  p.bansheeBlurTimer = Math.max(0, p.bansheeBlurTimer - dt);
  p.phantomGlitchTimer = Math.max(0, p.phantomGlitchTimer - dt);

  // Flashlight Toggle [F] & Battery Drain
  if (input.flashlightTogglePressed) {
    if (p.flashlightBattery > 0) {
      p.flashlightOn = !p.flashlightOn;
      sim.events.push({ type: 'flashlight_toggle', x: p.x, z: p.z });
    } else {
      p.flashlightOn = false;
      setBanner(sim, 'FLASHLIGHT BATTERY DEPLETED — FIND A BATTERY CELL', 2.0);
    }
  }
  if (p.flashlightOn) {
    p.flashlightBattery = Math.max(0, p.flashlightBattery - dt * 1.85);
    if (p.flashlightBattery <= 0) {
      p.flashlightOn = false;
      setBanner(sim, 'FLASHLIGHT BATTERY DEPLETED!', 2.2);
    }
  }

  // Quick-Look Back [R]
  p.lookingBack = input.lookBackHeld;
  const targetLook = p.lookingBack ? 1 : 0;
  p.lookBackBlend += (targetLook - p.lookBackBlend) * Math.min(1, dt * 14);

  // Keyboard turning support
  if (input.turnLeft) p.yaw = normalizeAngle(p.yaw + dt * 2.1);
  if (input.turnRight) p.yaw = normalizeAngle(p.yaw - dt * 2.1);

  if (input.weaponSwitch) {
    equipWeaponIfOwned(p, input.weaponSwitch);
  }
  if (input.skillPressed) {
    triggerClassSkill(sim);
  }
  if (input.attackPressed) {
    triggerPlayerAttack(sim);
  }

  // Downed Bleedout & Crawl
  if (p.status === 'downed') {
    p.bleedoutTimer -= dt;
    if (p.bleedoutTimer <= 0) {
      triggerEliminationSequence(sim);
      return;
    }
    const fwd = getForwardVector(p.yaw);
    const right = getRightVector(p.yaw);
    let ix = 0;
    let iz = 0;
    if (input.forward) { ix += fwd.x; iz += fwd.z; }
    if (input.backward) { ix -= fwd.x; iz -= fwd.z; }
    if (input.right) { ix += right.x; iz += right.z; }
    if (input.left) { ix -= right.x; iz -= right.z; }
    const len = Math.hypot(ix, iz);
    if (len > 0.001) {
      ix /= len;
      iz /= len;
    }
    const nextX = p.x + ix * CRAWL_SPEED * dt;
    const nextZ = p.z + iz * CRAWL_SPEED * dt;
    const col = resolveWorldCollision(
      sim.map.grid,
      nextX,
      nextZ,
      PLAYER_RADIUS,
      sim.barricades,
      true,
      sim.extractionUnlocked,
      sim.map.helipad,
    );
    p.x = col.x;
    p.z = col.z;
    p.cameraHeight += (DOWNED_EYE_HEIGHT - p.cameraHeight) * Math.min(1, dt * 10);
    p.cameraTilt += (0.14 - p.cameraTilt) * Math.min(1, dt * 8);
    return;
  }

  // Trapped: Immobilized — HOLD [C] TO BREAK FREE
  if (p.trappedById) {
    p.isSprinting = false;
    p.isSliding = false;
    p.vx *= Math.max(0, 1 - dt * 12);
    p.vz *= Math.max(0, 1 - dt * 12);

    if (input.escapeHeld) {
      const prevStep = Math.floor(p.trapEscapeProgress * 5);
      p.trapEscapeProgress = Math.min(1, p.trapEscapeProgress + dt * 0.62 * cls.trapEscapeMult);
      const nextStep = Math.floor(p.trapEscapeProgress * 5);
      if (nextStep > prevStep) {
        sim.events.push({ type: 'trap_struggle', x: p.x, z: p.z });
      }
      sim.trauma = Math.min(1, sim.trauma + dt * 0.35);
      if (p.trapEscapeProgress >= 1) {
        const trap = sim.traps.find((t) => t.id === p.trappedById);
        if (trap) {
          trap.armed = false;
          trap.triggered = false;
          trap.rearmTimer = 18;
        }
        p.trappedById = null;
        p.trapEscapeProgress = 0;
        p.trapImmunityTimer = 2.0;
        sim.trapsEscaped += 1;
        sim.events.push({ type: 'trap_escape', x: p.x, z: p.z });
        setBanner(sim, 'BROKE FREE — RUN!', 2.0);
      }
    } else {
      p.trapEscapeProgress = Math.max(0, p.trapEscapeProgress - dt * 0.2);
    }
    return;
  }

  // Movement & Parkour
  const fwd = getForwardVector(p.yaw);
  const right = getRightVector(p.yaw);
  let moveX = 0;
  let moveZ = 0;
  if (input.forward) { moveX += fwd.x; moveZ += fwd.z; }
  if (input.backward) { moveX -= fwd.x; moveZ -= fwd.z; }
  if (input.right) { moveX += right.x; moveZ += right.z; }
  if (input.left) { moveX -= right.x; moveZ -= right.z; }
  const moveLen = Math.hypot(moveX, moveZ);
  if (moveLen > 0.001) {
    moveX /= moveLen;
    moveZ /= moveLen;
  }

  const wantsSprint = input.sprint && moveLen > 0.01 && (p.stamina > 4 || p.adrenalineTimer > 0);
  p.isSprinting = wantsSprint && !p.isSliding;

  if (input.slidePressed && !p.isSliding && p.slideCooldown <= 0 && moveLen > 0.01 && p.stamina >= 14) {
    p.isSliding = true;
    p.slideTimer = 0.56 * cls.slideDurationMult;
    p.slideCooldown = 1.05;
    p.slideDirX = moveX;
    p.slideDirZ = moveZ;
    if (p.adrenalineTimer <= 0) {
      p.stamina = Math.max(0, p.stamina - 16);
    }
    sim.events.push({ type: 'slide_start', x: p.x, z: p.z });
  }

  const bansheeMult = p.bansheeSlowTimer > 0 ? 0.64 : 1.0;
  const adrenMult = p.adrenalineTimer > 0 ? 1.24 : 1.0;

  let targetVx = 0;
  let targetVz = 0;

  if (p.isSliding) {
    p.slideTimer -= dt;
    const speed = SLIDE_SPEED * cls.sprintMult * bansheeMult;
    targetVx = p.slideDirX * speed;
    targetVz = p.slideDirZ * speed;
    if (p.slideTimer <= 0) {
      p.isSliding = false;
    }
  } else {
    const baseSpeed = p.isSprinting ? SPRINT_SPEED * cls.sprintMult : WALK_SPEED;
    const speed = baseSpeed * adrenMult * bansheeMult;
    targetVx = moveX * speed;
    targetVz = moveZ * speed;
  }

  if (p.isSprinting && p.adrenalineTimer <= 0) {
    p.stamina = Math.max(0, p.stamina - dt * 19.5);
  } else if (!p.isSliding) {
    p.stamina = Math.min(p.maxStamina, p.stamina + dt * 21.5 * cls.staminaRegenMult);
  }

  const accel = p.isSliding ? 14 : 11;
  p.vx += (targetVx - p.vx) * Math.min(1, dt * accel);
  p.vz += (targetVz - p.vz) * Math.min(1, dt * accel);

  const prevX = p.x;
  const prevZ = p.z;
  const resolved = resolveWorldCollision(
    sim.map.grid,
    p.x + p.vx * dt,
    p.z + p.vz * dt,
    PLAYER_RADIUS,
    sim.barricades,
    true,
    sim.extractionUnlocked,
    sim.map.helipad,
  );
  p.x = resolved.x;
  p.z = resolved.z;

  const moved = Math.hypot(p.x - prevX, p.z - prevZ);
  p.distanceTraveled += moved;

  // Head-bob & footsteps
  const prevStepPhase = Math.floor(p.headBobDist / 2.25);
  if (!p.isSliding && moved > 0.002) {
    p.headBobDist += moved;
  }
  const nextStepPhase = Math.floor(p.headBobDist / 2.25);
  if (!p.isSliding && nextStepPhase > prevStepPhase) {
    sim.events.push({ type: 'player_step', x: p.x, z: p.z, intensity: p.isSprinting ? 1 : 0.6 });
  }

  const targetEye = p.isSliding ? SLIDE_EYE_HEIGHT : STAND_EYE_HEIGHT;
  p.cameraHeight += (targetEye - p.cameraHeight) * Math.min(1, dt * 12);

  const strafeTilt = (input.left ? 0.045 : 0) + (input.right ? -0.045 : 0);
  const targetTilt = p.isSliding ? 0.14 : strafeTilt;
  p.cameraTilt += (targetTilt - p.cameraTilt) * Math.min(1, dt * 10);

  // Scavenge glowing supplies & weapons
  for (const sup of sim.supplies) {
    if (sup.collected) continue;
    if (Math.hypot(sup.x - p.x, sup.z - p.z) < 1.38) {
      sup.collected = true;
      collectSupplyItem(sim, sup.kind, sup.x, sup.z);
    }
  }

  // Trigger Armed Floor Traps
  if (p.trapImmunityTimer <= 0) {
    for (const t of sim.traps) {
      if (!t.armed) continue;
      if (Math.hypot(t.x - p.x, t.z - p.z) < t.radius) {
        t.triggered = true;
        t.armed = false;
        p.trappedById = t.id;
        p.trapEscapeProgress = 0;
        p.isSliding = false;
        damagePlayer(sim, 14);
        sim.events.push({ type: 'trap_snap', x: t.x, z: t.z });
        setBanner(sim, 'CAUGHT IN TRAP — HOLD [C] TO BREAK FREE!', 3.2);
        break;
      }
    }
  }

  // Interact with Barricades / Breakers / Downed Teammates
  handleInteract(sim, input, dt);

  // Check Extraction Runway Blast Door Threshold -> Launch Helicopter Cutscene!
  if (sim.extractionUnlocked && p.z <= sim.map.helipad.crushDoorZ + 1.4) {
    startExtractionCutscene(sim);
  }
}

function stepBots(sim: WorldSimState, dt: number): void {
  for (const bot of sim.squad) {
    if (!bot.isBot) continue;

    if (bot.status === 'eliminated') continue;
    if (bot.status === 'downed') {
      bot.bleedoutTimer -= dt;
      if (bot.bleedoutTimer <= 0) {
        bot.status = 'eliminated';
      }
      continue;
    }

    bot.shootCooldown = Math.max(0, bot.shootCooldown - dt);
    bot.skillActiveTimer = Math.max(0, bot.skillActiveTimer - dt);

    const cls = CHARACTER_CLASSES[bot.classId];

    // Priority 1: Revive downed local player
    if (sim.player.status === 'downed') {
      const dp = Math.hypot(sim.player.x - bot.x, sim.player.z - bot.z);
      if (dp < 2.5) {
        sim.player.reviveProgress = Math.min(1, sim.player.reviveProgress + dt * 0.45 * cls.reviveSpeedMult);
        if (sim.player.reviveProgress >= 1) {
          sim.player.status = 'alive';
          sim.player.hp = Math.round(sim.player.maxHp * 0.65);
          sim.player.reviveProgress = 0;
          sim.player.bleedoutTimer = BLEEDOUT_SECONDS;
          sim.revivesCompleted += 1;
          sim.events.push({ type: 'player_revived', x: sim.player.x, z: sim.player.z });
          setBanner(sim, `${bot.name} REVIVED YOU!`, 2.6);
        }
        continue;
      }
    }

    // Shoot at nearest visible active monster within 12m
    if (bot.shootCooldown <= 0) {
      let nearestM: MonsterState | null = null;
      let nearestDist = 12.5;
      for (const m of sim.monsters) {
        if (m.disguised || m.behavior === 'CRUSHED' || m.behavior === 'STUNNED') continue;
        const d = Math.hypot(m.x - bot.x, m.z - bot.z);
        if (d < nearestDist && hasLineOfSight(sim.map.grid, bot.x, bot.z, m.x, m.z, sim.barricades, sim.extractionUnlocked)) {
          nearestDist = d;
          nearestM = m;
        }
      }
      if (nearestM) {
        bot.shootCooldown = 5.0;
        const nx = (nearestM.x - bot.x) / Math.max(0.1, nearestDist);
        const nz = (nearestM.z - bot.z) / Math.max(0.1, nearestDist);
        sim.events.push({ type: 'gunshot', x: bot.x, z: bot.z, weapon: 'stun_pistol' });
        stunMonster(sim, nearestM, 1.4, nx * 4.5, nz * 4.5, false);
      }
    }

    // Choose Goal: Revive Player -> Sprint to Helipad when Extraction Open -> Activate Nearest Node -> Follow Player
    let goalX = sim.player.x;
    let goalZ = sim.player.z;

    if (sim.player.status === 'downed') {
      goalX = sim.player.x;
      goalZ = sim.player.z;
    } else if (sim.extractionUnlocked) {
      goalX = sim.map.helipad.helipadX;
      goalZ = sim.map.helipad.helipadZ + 4.0;
    } else {
      const nextNode = sim.breakers.find((b) => !b.activated);
      if (nextNode) {
        goalX = nextNode.x;
        goalZ = nextNode.z;
        if (Math.hypot(nextNode.x - bot.x, nextNode.z - bot.z) < 2.2) {
          nextNode.progress = Math.min(1, nextNode.progress + dt * 0.42 * cls.interactSpeedMult);
          if (nextNode.progress >= 1) {
            activateBreaker(sim, nextNode.id, bot.name);
          }
          continue;
        }
      }
    }

    // Bot pathing
    let stepTargetX = goalX;
    let stepTargetZ = goalZ;

    // On runway, sprint straight north!
    if (sim.extractionUnlocked && bot.z < sim.map.helipad.gateZ + 2.0) {
      stepTargetX = sim.map.helipad.helipadX;
      stepTargetZ = sim.map.helipad.helipadZ;
    } else {
      bot.pathTimer -= dt;
      if (bot.pathTimer <= 0) {
        bot.pathTimer = 0.65;
        const bc = worldToGrid(bot.x, bot.z);
        const gc = sim.extractionUnlocked
          ? { col: 10, row: 0 }
          : worldToGrid(goalX, goalZ);
        bot.path = findGridPath(sim.map.grid, bc.col, bc.row, gc.col, gc.row);
      }
      if (bot.path.length > 0) {
        const wp = gridToWorld(bot.path[0].col, bot.path[0].row);
        if (Math.hypot(wp.x - bot.x, wp.z - bot.z) < 1.25) {
          bot.path.shift();
        }
        if (bot.path.length > 0) {
          const wp2 = gridToWorld(bot.path[0].col, bot.path[0].row);
          stepTargetX = wp2.x;
          stepTargetZ = wp2.z;
        }
      }
    }

    const dx = stepTargetX - bot.x;
    const dz = stepTargetZ - bot.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 0.35) {
      const speed = (sim.extractionUnlocked ? 7.6 : 5.5) * cls.sprintMult;
      bot.isSprinting = sim.extractionUnlocked || dist > 6;
      bot.vx = (dx / dist) * speed;
      bot.vz = (dz / dist) * speed;
      bot.yaw = Math.atan2(-bot.vx, -bot.vz);
      const res = resolveWorldCollision(
        sim.map.grid,
        bot.x + bot.vx * dt,
        bot.z + bot.vz * dt,
        PLAYER_RADIUS,
        sim.barricades,
        true,
        sim.extractionUnlocked,
        sim.map.helipad,
      );
      bot.x = res.x;
      bot.z = res.z;

      // Keep living bots at a comfortable flank distance so they never clip into the player's FPS camera
      if (sim.player.status === 'alive') {
        const pdx = bot.x - sim.player.x;
        const pdz = bot.z - sim.player.z;
        const pDist = Math.hypot(pdx, pdz);
        if (pDist < 1.35 && pDist > 0.001) {
          const push = (1.35 - pDist) * 0.6;
          bot.x += (pdx / pDist) * push;
          bot.z += (pdz / pDist) * push;
        }
      }
      bot.gaitCycle += speed * dt * 1.4;
    }

    // If player is spectating and a bot reaches the crush door on the runway, trigger helicopter extraction!
    if (sim.extractionUnlocked && sim.player.status === 'eliminated' && bot.z <= sim.map.helipad.crushDoorZ + 1.5) {
      startExtractionCutscene(sim);
      return;
    }
  }
}

function stepSingleMonster(sim: WorldSimState, m: MonsterState, dt: number): void {
  if (m.behavior === 'CRUSHED') return;

  const spec = MONSTER_SPECS[m.archetype];
  const stageScale = 1 + (sim.stage - 1) * 0.055;

  m.hitFlashTimer = Math.max(0, m.hitFlashTimer - dt);
  m.attackCooldown = Math.max(0, m.attackCooldown - dt);
  m.specialCooldown = Math.max(0, m.specialCooldown - dt);
  m.roarCooldown = Math.max(0, m.roarCooldown - dt);
  m.slowTimer = Math.max(0, m.slowTimer - dt);
  m.jammedTimer = Math.max(0, m.jammedTimer - dt);

  // Pick nearest living target (local player or living bot)
  let targetX = sim.player.x;
  let targetZ = sim.player.z;
  let targetIsPlayer = true;
  let targetBot: SquadMateState | null = null;
  let bestDist = sim.player.status === 'alive' || sim.player.status === 'downed'
    ? Math.hypot(sim.player.x - m.x, sim.player.z - m.z)
    : Infinity;

  for (const mate of sim.squad) {
    if (mate.status !== 'alive') continue;
    const d = Math.hypot(mate.x - m.x, mate.z - m.z);
    if (d + 1.5 < bestDist) {
      bestDist = d;
      targetX = mate.x;
      targetZ = mate.z;
      targetIsPlayer = false;
      targetBot = mate;
    }
  }

  // Disguised Mimic behavior: waits like a glowing Loot Crate / Energy Node until target is close!
  if (m.disguised) {
    if (bestDist < 4.9 || sim.extractionUnlocked) {
      revealMimic(sim, m, 'AMBUSH');
      const nx = (targetX - m.x) / Math.max(0.1, bestDist);
      const nz = (targetZ - m.z) / Math.max(0.1, bestDist);
      m.vx = nx * 9.5;
      m.vz = nz * 9.5;
    }
    return;
  }

  // Stunned / Parried / Trapped states
  if (m.behavior === 'STUNNED' || m.behavior === 'PARRIED' || m.behavior === 'TRAPPED') {
    m.stunTimer -= dt;
    m.vx *= Math.max(0, 1 - dt * 6);
    m.vz *= Math.max(0, 1 - dt * 6);
    const col = resolveWorldCollision(
      sim.map.grid,
      m.x + m.vx * dt,
      m.z + m.vz * dt,
      MONSTER_RADIUS,
      sim.barricades,
      true,
      sim.extractionUnlocked,
      sim.map.helipad,
    );
    m.x = col.x;
    m.z = col.z;
    if (m.stunTimer <= 0) {
      m.behavior = m.overdrive ? 'OVERDRIVE' : 'CHARGING';
    }
    return;
  }

  // Check if monster steps onto an armed floor trap (lure monsters into traps!)
  if (m.archetype !== 'weaver') {
    for (const t of sim.traps) {
      if (!t.armed) continue;
      if (Math.hypot(t.x - m.x, t.z - m.z) < t.radius + 0.15) {
        t.armed = false;
        t.triggered = true;
        t.rearmTimer = 18;
        m.behavior = 'TRAPPED';
        m.stunTimer = 3.8 * spec.stunResist;
        m.vx = 0;
        m.vz = 0;
        sim.monsterStuns += 1;
        sim.events.push({ type: 'trap_monster_snap', x: t.x, z: t.z, archetype: m.archetype });
        setBanner(sim, `${spec.name.toUpperCase()} SNARED IN FLOOR TRAP!`, 2.2);
        return;
      }
    }
  }

  // Barricade Smashing
  if (m.behavior === 'SMASHING_BARRICADE') {
    const bar = sim.barricades.find((b) => b.id === m.targetBarricadeId);
    if (!bar || bar.state === 'broken' || bar.state === 'open') {
      m.targetBarricadeId = null;
      m.behavior = m.overdrive ? 'OVERDRIVE' : 'CHARGING';
      return;
    }
    m.stateTimer -= dt;
    if (m.stateTimer <= 0) {
      m.stateTimer = 0.72;
      if (spec.shattersBarricadeInstantly) {
        bar.hp = 0;
      } else {
        bar.hp = Math.max(0, bar.hp - 48);
      }
      sim.events.push({ type: 'barricade_smash', x: bar.x, z: bar.z, archetype: m.archetype });
      if (bar.hp <= 0) {
        bar.state = 'broken';
        bar.progress = 0;
        m.targetBarricadeId = null;
        m.behavior = m.overdrive ? 'OVERDRIVE' : 'CHARGING';
        sim.trauma = Math.min(1, sim.trauma + 0.45);
        sim.events.push({ type: 'barricade_break', x: bar.x, z: bar.z, archetype: m.archetype });
        if (spec.shattersBarricadeInstantly) {
          setBanner(sim, 'JUGGERNAUT SHATTERED A BARRICADE!', 2.2);
        }
      }
    }
    return;
  }

  // Lunge Telegraph -> Attack
  if (m.behavior === 'LUNGE_TELEGRAPH') {
    m.stateTimer -= dt;
    if (m.stateTimer <= 0) {
      m.behavior = 'ATTACKING';
      m.stateTimer = 0.24;
      const dx = targetX - m.x;
      const dz = targetZ - m.z;
      const d = Math.hypot(dx, dz);
      if (d < spec.lungeRange + 0.7) {
        if (targetIsPlayer && sim.player.status === 'alive') {
          if (sim.player.parryActiveTimer > 0) {
            const nx = -dx / Math.max(0.1, d);
            const nz = -dz / Math.max(0.1, d);
            stunMonster(sim, m, 3.2, nx * 9.5, nz * 9.5, true);
            return;
          }
          damagePlayer(sim, spec.damage, (dx / Math.max(0.1, d)) * 6.5, (dz / Math.max(0.1, d)) * 6.5);
        } else if (targetBot && targetBot.status === 'alive') {
          targetBot.hp = Math.max(0, targetBot.hp - spec.damage * 0.75);
          if (targetBot.hp <= 0) {
            targetBot.status = 'downed';
            targetBot.bleedoutTimer = BLEEDOUT_SECONDS;
            setBanner(sim, `${targetBot.name} IS DOWN! HOLD [E] TO REVIVE`, 3.4);
          }
        }
      }
      m.attackCooldown = 1.1;
    }
    return;
  }

  if (m.behavior === 'ATTACKING') {
    m.stateTimer -= dt;
    if (m.stateTimer <= 0) {
      m.behavior = m.overdrive ? 'OVERDRIVE' : 'CHARGING';
    }
    return;
  }

  // Grace period at match start
  if (sim.graceTimer > 0) return;

  // Detection & Archetype Specials
  const canSee = hasLineOfSight(sim.map.grid, m.x, m.z, targetX, targetZ, sim.barricades, sim.extractionUnlocked);
  if (m.overdrive) {
    m.behavior = 'OVERDRIVE';
  } else if (canSee && bestDist <= spec.detectRange) {
    m.behavior = 'CHARGING';
    m.rageLevel = Math.min(1, m.rageLevel + dt * 0.35);
    if (m.roarCooldown <= 0 && bestDist < 16) {
      m.roarCooldown = 8.5;
      sim.events.push({ type: 'monster_roar', x: m.x, z: m.z, archetype: m.archetype });
    }
  } else if (bestDist < 11) {
    m.behavior = 'CHARGING';
  } else if (m.behavior !== 'CHARGING') {
    m.behavior = 'STALKING';
  }

  // Archetype Special Abilities
  const playerDist = Math.hypot(sim.player.x - m.x, sim.player.z - m.z);

  // PHANTOM: Passive flashlight battery drain & HUD glitch within 10m + Phase Teleport!
  if (m.archetype === 'phantom' && m.jammedTimer <= 0) {
    if (sim.player.status === 'alive' && playerDist < 10.5) {
      sim.player.phantomGlitchTimer = Math.max(sim.player.phantomGlitchTimer, 0.35);
      if (sim.player.flashlightOn) {
        sim.player.flashlightBattery = Math.max(0, sim.player.flashlightBattery - dt * 5.2);
      }
    }
    if (m.specialCooldown <= 0 && bestDist > 6.5 && bestDist < 22) {
      m.specialCooldown = spec.specialCooldown;
      const dirX = (targetX - m.x) / Math.max(0.1, bestDist);
      const dirZ = (targetZ - m.z) / Math.max(0.1, bestDist);
      const blinkDist = Math.min(6.5, bestDist - 3.6);
      const candX = m.x + dirX * blinkDist;
      const candZ = m.z + dirZ * blinkDist;
      const col = resolveWorldCollision(
        sim.map.grid,
        candX,
        candZ,
        MONSTER_RADIUS,
        sim.barricades,
        false,
        sim.extractionUnlocked,
        sim.map.helipad,
      );
      m.x = col.x;
      m.z = col.z;
      sim.player.phantomGlitchTimer = Math.max(sim.player.phantomGlitchTimer, 1.3);
      sim.events.push({ type: 'phantom_blink', x: m.x, z: m.z, archetype: 'phantom' });
    }
  }

  // WEAVER: Deploys glowing stasis_mine floor traps across chokepoints!
  if (m.archetype === 'weaver' && m.specialCooldown <= 0 && sim.traps.length < 13) {
    m.specialCooldown = spec.specialCooldown;
    const tooClose = sim.traps.some((t) => Math.hypot(t.x - m.x, t.z - m.z) < 2.6);
    if (!tooClose && m.z > sim.map.helipad.gateZ + 2.0) {
      sim.traps.push({
        id: `weaver_trap_${sim.traps.length + 1}`,
        kind: 'stasis_mine',
        x: m.x,
        z: m.z,
        radius: 1.08,
        armed: true,
        triggered: false,
        rearmTimer: 0,
        placedByWeaver: true,
      });
      sim.events.push({ type: 'weaver_trap', x: m.x, z: m.z, archetype: 'weaver' });
    }
  }

  // BANSHEE: Piercing sonic shockwave blurs vision, slows player, alerts ALL monsters to swarm!
  if (m.archetype === 'banshee' && m.specialCooldown <= 0 && sim.player.status === 'alive' && playerDist < 12.5) {
    m.specialCooldown = spec.specialCooldown;
    sim.player.bansheeBlurTimer = Math.max(sim.player.bansheeBlurTimer, 3.2);
    sim.player.bansheeSlowTimer = Math.max(sim.player.bansheeSlowTimer, 2.8);
    sim.trauma = Math.min(1, sim.trauma + 0.52);
    for (const ally of sim.monsters) {
      if (ally.behavior !== 'CRUSHED' && !ally.disguised) {
        ally.rageLevel = 1;
        if (ally.behavior === 'STALKING') ally.behavior = 'CHARGING';
      }
    }
    sim.events.push({ type: 'banshee_shriek', x: m.x, z: m.z, archetype: 'banshee', intensity: 1 });
    setBanner(sim, 'BANSHEE SHRIEK — VISION BLURRED & SWARM ALERTED!', 2.8);
  }

  // Initiate Lunge if within strike range
  if (bestDist <= spec.lungeRange && m.attackCooldown <= 0 && canSee) {
    m.behavior = 'LUNGE_TELEGRAPH';
    m.stateTimer = 0.28;
    sim.events.push({ type: 'monster_telegraph', x: m.x, z: m.z, archetype: m.archetype });
    return;
  }

  // Pathfinding & Flanking movement
  let steerX = targetX;
  let steerZ = targetZ;

  // On the outdoor runway, pursue directly north!
  if (sim.extractionUnlocked && targetZ < sim.map.helipad.gateZ + 1.0 && m.z < sim.map.helipad.gateZ + 2.5) {
    steerX = targetX;
    steerZ = targetZ;
  } else {
    m.pathRecalcTimer -= dt;
    if (m.pathRecalcTimer <= 0) {
      m.pathRecalcTimer = m.overdrive ? 0.25 : 0.42;
      const mc = worldToGrid(m.x, m.z);
      const tc = targetZ < sim.map.helipad.gateZ + 1.0
        ? { col: 10, row: 0 }
        : worldToGrid(targetX, targetZ);
      m.path = findGridPath(sim.map.grid, mc.col, mc.row, tc.col, tc.row);
    }
    if (m.path.length > 0) {
      const wp = gridToWorld(m.path[0].col, m.path[0].row);
      if (Math.hypot(wp.x - m.x, wp.z - m.z) < 1.35) {
        m.path.shift();
      }
      if (m.path.length > 0) {
        const wp2 = gridToWorld(m.path[0].col, m.path[0].row);
        steerX = wp2.x;
        steerZ = wp2.z;
      }
    }
  }

  const dx = steerX - m.x;
  const dz = steerZ - m.z;
  const d = Math.hypot(dx, dz);

  let baseSpeed = spec.stalkSpeed;
  if (m.behavior === 'OVERDRIVE') baseSpeed = spec.overdriveSpeed;
  else if (m.behavior === 'CHARGING') baseSpeed = spec.chargeSpeed;

  const slowMult = m.jammedTimer > 0 ? 0.38 : m.slowTimer > 0 ? 0.46 : 1.0;
  const speed = baseSpeed * stageScale * slowMult;

  if (d > 0.05) {
    m.vx = (dx / d) * speed;
    m.vz = (dz / d) * speed;
    const targetYaw = Math.atan2(-m.vx, -m.vz);
    m.yaw = normalizeAngle(m.yaw + normalizeAngle(targetYaw - m.yaw) * Math.min(1, dt * 8.5));
  }

  const col = resolveWorldCollision(
    sim.map.grid,
    m.x + m.vx * dt,
    m.z + m.vz * dt,
    MONSTER_RADIUS,
    sim.barricades,
    true,
    sim.extractionUnlocked,
    sim.map.helipad,
  );
  m.x = col.x;
  m.z = col.z;

  if (col.hitBarricadeId) {
    m.behavior = 'SMASHING_BARRICADE';
    m.targetBarricadeId = col.hitBarricadeId;
    m.stateTimer = spec.shattersBarricadeInstantly ? 0.16 : 0.42;
    return;
  }

  // Heavy Footsteps (Juggernaut violently shakes camera nearby!)
  const prevStep = Math.floor(m.gaitCycle / Math.PI);
  m.gaitCycle += speed * dt * 1.15;
  const nextStep = Math.floor(m.gaitCycle / Math.PI);
  if (nextStep > prevStep) {
    if (m.archetype === 'juggernaut' && playerDist < 16) {
      const shake = Math.max(0, 1 - playerDist / 16) * 0.42;
      sim.trauma = Math.min(1, sim.trauma + shake);
      sim.events.push({ type: 'juggernaut_stomp', x: m.x, z: m.z, archetype: 'juggernaut', intensity: shake });
    } else if (playerDist < 18) {
      sim.events.push({ type: 'monster_step', x: m.x, z: m.z, archetype: m.archetype });
    }
  }
}

export function stepSimulation(sim: WorldSimState, input: InputState, rawDt: number): void {
  sim.events.length = 0;

  if (sim.phase === 'extracting') {
    const dt = Math.min(0.05, Math.max(0, rawDt));
    stepExtractionCutscene(sim, dt);
    return;
  }

  if (sim.phase !== 'playing') return;

  const baseDt = Math.min(0.05, Math.max(0, rawDt));
  // Slow-motion dramatic death sequence!
  const dt = sim.player.status === 'dying' ? baseDt * 0.28 : baseDt;

  if (sim.hitstopTimer > 0) {
    sim.hitstopTimer = Math.max(0, sim.hitstopTimer - baseDt);
    return;
  }

  sim.elapsed += dt;
  sim.graceTimer = Math.max(0, sim.graceTimer - dt);
  sim.trauma = Math.max(0, sim.trauma - baseDt * 1.15);
  sim.hurtFlash = Math.max(0, sim.hurtFlash - baseDt * 1.9);
  sim.parryFlash = Math.max(0, sim.parryFlash - baseDt * 2.4);

  if (sim.statusBannerTimer > 0) {
    sim.statusBannerTimer -= baseDt;
    if (sim.statusBannerTimer <= 0) sim.statusBanner = null;
  }
  if (sim.pickupFlashTimer > 0) {
    sim.pickupFlashTimer -= baseDt;
    if (sim.pickupFlashTimer <= 0) sim.pickupFlash = null;
  }

  // Barricade closing animation
  for (const bar of sim.barricades) {
    if (bar.state === 'closing') {
      bar.progress = Math.min(1, bar.progress + dt * 3.8);
      if (bar.progress >= 1) {
        bar.state = 'closed';
      }
    }
  }

  // Trap re-arm timers
  for (const t of sim.traps) {
    if (!t.armed && t.rearmTimer > 0) {
      t.rearmTimer -= dt;
      if (t.rearmTimer <= 0) {
        t.armed = true;
        t.triggered = false;
      }
    }
  }

  // Step Player (pass real baseDt during dying so 1.8s timer runs in wall time)
  stepPlayer(sim, input, sim.player.status === 'dying' ? baseDt : dt);
  if (sim.phase !== 'playing') return;

  stepBots(sim, dt);
  if (sim.phase !== 'playing') return;

  for (const m of sim.monsters) {
    stepSingleMonster(sim, m, dt);
    if (sim.phase !== 'playing') return;
  }
}

export function buildHudSnapshot(
  sim: WorldSimState,
  pointerLocked: boolean,
  netInfo?: { roomCode?: string; peerCount?: number; networkStatus?: string },
): HudSnapshot {
  const p = sim.player;
  const cls = CHARACTER_CLASSES[p.classId];

  // Nearest active (undisguised, non-crushed) monster
  let nearestDist = 99;
  let nearestMonster = sim.monsters[0];
  let activeMonsterCount = 0;

  for (const m of sim.monsters) {
    if (m.behavior === 'CRUSHED') continue;
    activeMonsterCount++;
    const d = Math.hypot(m.x - p.x, m.z - p.z);
    if (!m.disguised && d < nearestDist) {
      nearestDist = d;
      nearestMonster = m;
    }
  }

  const threatProximity = Math.max(0, Math.min(1, 1 - (nearestDist - 2.2) / 18.0));

  const pGrid = worldToGrid(p.x, p.z);
  const exGrid = worldToGrid(sim.map.helipad.gateX, sim.map.helipad.gateZ);
  const extractionDistance = Math.hypot(
    sim.map.helipad.helipadX - p.x,
    sim.map.helipad.helipadZ - p.z,
  );

  const livingMates = getLivingSquadmates(sim);
  const spectateTarget =
    p.status === 'eliminated' && livingMates.length > 0
      ? livingMates[p.spectateIndex % livingMates.length]
      : null;

  return {
    phase: sim.phase,
    stage: sim.stage,
    classId: p.classId,
    className: cls.name,
    skillName: cls.skillName,
    skillCooldown: p.skillCooldownTimer,
    skillMaxCooldown: cls.skillCooldown,
    skillActiveTimer: p.skillActiveTimer,
    sonarActive: p.sonarTimer > 0,
    hackerJamActive: p.hackerJamTimer > 0,
    mapThemeId: sim.map.themeId,
    mapThemeName: MAP_THEMES[sim.map.themeId].name,
    mapSeed: sim.map.seed,
    grid: sim.map.grid,
    extractionGridX: exGrid.col,
    extractionGridZ: exGrid.row,
    breakerMarkers: sim.breakers.map((b) => {
      const g = worldToGrid(b.x, b.z);
      return { id: b.id, gridX: g.col, gridZ: g.row, activated: b.activated };
    }),
    trapMarkers: sim.traps.map((t) => {
      const g = worldToGrid(t.x, t.z);
      return { id: t.id, gridX: g.col, gridZ: g.row, armed: t.armed };
    }),
    supplyMarkers: sim.supplies.map((s) => {
      const g = worldToGrid(s.x, s.z);
      return { id: s.id, gridX: g.col, gridZ: g.row, collected: s.collected };
    }),
    lifeStatus: p.status,
    bleedoutTimer: p.bleedoutTimer,
    reviveProgress: p.reviveProgress,
    deathSequenceActive: p.status === 'dying',
    spectateTargetName: spectateTarget ? spectateTarget.name : null,
    squad: sim.squad.map((m) => {
      const g = worldToGrid(m.x, m.z);
      return {
        id: m.id,
        name: m.name,
        classId: m.classId,
        isBot: m.isBot,
        hp: Math.round(m.hp),
        maxHp: m.maxHp,
        status: m.status,
        bleedoutTimer: m.bleedoutTimer,
        reviveProgress: m.reviveProgress,
        gridX: g.col,
        gridZ: g.row,
      };
    }),
    hp: Math.round(p.hp),
    maxHp: p.maxHp,
    armor: Math.round(p.armor),
    maxArmor: p.maxArmor,
    cheatDeathAvailable: p.cheatDeathAvailable,
    stamina: Math.round(p.stamina),
    maxStamina: p.maxStamina,
    adrenalineTimer: p.adrenalineTimer,
    flashlightOn: p.flashlightOn,
    flashlightBattery: Math.round(p.flashlightBattery),
    lookingBack: p.lookingBack,
    bansheeBlur: Math.min(1, p.bansheeBlurTimer / 2.2),
    phantomGlitch: Math.min(1, p.phantomGlitchTimer / 1.0),
    isSprinting: p.isSprinting,
    isSliding: p.isSliding,
    activeWeapon: p.activeWeapon,
    ownedWeapons: [...p.ownedWeapons],
    ammo: { ...p.ammo },
    threatProximity,
    nearestMonsterDistance: Math.round(nearestDist * 10) / 10,
    nearestMonsterArchetype: nearestMonster ? nearestMonster.archetype : 'stalker',
    nearestMonsterBehavior: nearestMonster ? nearestMonster.behavior : 'STALKING',
    activeMonsterCount,
    overdriveActive: sim.extractionUnlocked,
    monsters: sim.monsters
      .filter((m) => m.behavior !== 'CRUSHED')
      .map((m) => {
        const g = worldToGrid(m.x, m.z);
        return {
          id: m.id,
          archetype: m.archetype,
          gridX: g.col,
          gridZ: g.row,
          disguised: m.disguised,
          overdrive: m.overdrive,
          behavior: m.behavior,
        };
      }),
    breakersActivated: sim.breakers.filter((b) => b.activated).length,
    totalBreakers: sim.breakers.length,
    extractionUnlocked: sim.extractionUnlocked,
    extractionDistance: Math.round(extractionDistance),
    cutsceneElapsed: sim.cutscene.elapsed,
    cutsceneMonstersCrushed: sim.cutscene.monstersCrushed,
    trapped: p.trappedById !== null,
    trapEscapeProgress: p.trapEscapeProgress,
    prompt: findNearestPrompt(sim),
    statusBanner: sim.statusBanner,
    survivalTime: sim.elapsed,
    hurtFlash: sim.hurtFlash,
    parryFlash: sim.parryFlash,
    pickupFlash: sim.pickupFlash,
    stats: sim.endStats,
    playerGridX: pGrid.col,
    playerGridZ: pGrid.row,
    playerYaw: p.yaw,
    pointerLocked,
    roomCode: netInfo?.roomCode ?? '',
    peerCount: netInfo?.peerCount ?? 0,
    networkStatus: netInfo?.networkStatus ?? 'OFFLINE',
  };
}

export { CELL_SIZE };
