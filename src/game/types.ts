export type GamePhase =
  | 'title'
  | 'playing'
  | 'paused'
  | 'extracting'
  | 'victory'
  | 'defeat';

export type WeaponId =
  | 'unarmed'
  | 'stun_pistol'
  | 'pulse_shotgun'
  | 'arc_smg'
  | 'cryo_rifle'
  | 'combat_blade'
  | 'plasma_katana';

export type FirearmId = 'stun_pistol' | 'pulse_shotgun' | 'arc_smg' | 'cryo_rifle';

export type CharacterClassId =
  | 'runner'
  | 'engineer'
  | 'recon'
  | 'medic'
  | 'vanguard'
  | 'hacker';

export interface CharacterClassSpec {
  id: CharacterClassId;
  name: string;
  cost: number; // 0 for Runner, 500..2000 for others
  tagline: string;
  accentHex: string;
  maxHp: number;
  maxArmor: number;
  sprintMult: number;
  staminaRegenMult: number;
  slideDurationMult: number;
  trapEscapeMult: number;
  interactSpeedMult: number;
  reviveSpeedMult: number;
  barricadeStunRadius: number;
  barricadeStunDuration: number;
  knockbackResist: number;
  cheatDeath: boolean;
  skillName: string;
  skillDesc: string;
  skillCooldown: number;
  skillDuration: number;
}

export interface ProgressionData {
  credits: number;
  unlockedClasses: CharacterClassId[];
  highestStage: number;
  totalRuns: number;
}

export interface CreditBreakdown {
  survivalBonus: number;
  nodesBonus: number;
  stunsBonus: number;
  revivesBonus: number;
  stageClearBonus: number;
  totalEarned: number;
}

export type MapThemeId =
  | 'cyber_lab'
  | 'orbital_station'
  | 'flooded_metro'
  | 'cryo_vault'
  | 'geothermal_core'
  | 'server_megastructure';

export type FloorStyle =
  | 'wet_concrete'
  | 'grated_steel'
  | 'flooded_water'
  | 'cryo_ice'
  | 'geothermal_grate'
  | 'circuit_grid';

export type WallStyle =
  | 'circuit_panel'
  | 'orbital_steel'
  | 'metro_tile'
  | 'cryo_bulkhead'
  | 'foundry_plate'
  | 'server_rack';

export type PropStyle =
  | 'holo_console'
  | 'spark_panel'
  | 'metro_pillar'
  | 'stasis_pod'
  | 'lava_conduit'
  | 'server_tower';

export interface MapThemeSpec {
  id: MapThemeId;
  name: string;
  subtitle: string;
  bgHex: number;
  fogHex: number;
  fogDensity: number;
  hemiSkyHex: number;
  hemiGroundHex: number;
  hemiIntensity: number;
  keyLightHex: number;
  keyLightIntensity: number;
  primaryAccentHex: number;
  secondaryAccentHex: number;
  hazardAccentHex: number;
  primaryCss: string;
  secondaryCss: string;
  floorStyle: FloorStyle;
  wallStyle: WallStyle;
  propStyle: PropStyle;
  hasWaterPlane: boolean;
  hasLavaGlow: boolean;
  flickerEmergencyLights: boolean;
  particleHex: number;
  particleRise: boolean;
  signPrimary: [string, string];
  signCaution: [string, string];
  signExtract: [string, string];
}

export type SquadMode = 'bots' | 'solo' | 'host' | 'join';
export type LifeStatus = 'alive' | 'downed' | 'dying' | 'eliminated';

export interface LobbyConfig {
  classId: CharacterClassId;
  themeChoice: MapThemeId | 'random';
  squadMode: SquadMode;
  botCount: number; // 0..3
  stage: number; // 1+
  playerName: string;
  roomCode: string;
  seed: number;
}

export interface WeaponSpec {
  id: WeaponId;
  slot: 0 | 1 | 2 | 3 | 4 | 5 | 6;
  name: string;
  shortName: string;
  role: string;
  isMelee: boolean;
  stunDuration: number;
  slowDuration: number;
  knockback: number;
  cooldown: number;
  range: number;
  spread: number;
  maxMag: number;
  pickupAmmo: number;
  parryWindow: number;
}

export type SupplyKind =
  | 'medkit'
  | 'adrenaline'
  | 'battery'
  | 'ammo_crate'
  | 'weapon_stun_pistol'
  | 'weapon_pulse_shotgun'
  | 'weapon_arc_smg'
  | 'weapon_cryo_rifle'
  | 'weapon_combat_blade'
  | 'weapon_plasma_katana';

export interface SupplyItem {
  id: string;
  kind: SupplyKind;
  x: number;
  z: number;
  collected: boolean;
}

export type BarricadeKind = 'blast_door' | 'crate_rack';
export type BarricadeState = 'open' | 'closing' | 'closed' | 'broken';

export interface Barricade {
  id: string;
  kind: BarricadeKind;
  x: number;
  z: number;
  orientation: 'ns' | 'ew';
  width: number;
  state: BarricadeState;
  progress: number;
  hp: number;
  maxHp: number;
}

export type TrapKind = 'bear_trap' | 'snare_wire' | 'laser_spike' | 'stasis_mine';

export interface Trap {
  id: string;
  kind: TrapKind;
  x: number;
  z: number;
  radius: number;
  armed: boolean;
  triggered: boolean;
  rearmTimer: number;
  placedByWeaver?: boolean;
}

export interface PowerBreaker {
  id: string;
  label: string;
  x: number;
  z: number;
  facingYaw: number;
  activated: boolean;
  progress: number;
}

export interface ThemePropPlacement {
  id: string;
  x: number;
  z: number;
  rotY: number;
  style: PropStyle;
}

export interface HelipadLayout {
  gateX: number;
  gateZ: number;
  runwayStartZ: number;
  crushDoorZ: number; // Automated Massive Containment Blast Door / Collapsing Gantry threshold
  helipadX: number;
  helipadZ: number;
  helipadRadius: number;
  runwayHalfWidth: number;
}

export interface ProceduralMapData {
  seed: number;
  stage: number;
  themeId: MapThemeId;
  grid: string[];
  rows: number;
  cols: number;
  playerSpawn: { x: number; z: number; yaw: number };
  monsterSpawns: Array<{ x: number; z: number }>;
  helipad: HelipadLayout;
  barricades: Barricade[];
  traps: Trap[];
  supplies: SupplyItem[];
  breakers: PowerBreaker[];
  props: ThemePropPlacement[];
  lightSpawns: Array<{ x: number; z: number; kind: 'primary' | 'secondary' | 'hazard' }>;
}

export interface SquadMateState {
  id: string;
  name: string;
  isBot: boolean;
  classId: CharacterClassId;
  colorHex: number;
  x: number;
  z: number;
  yaw: number;
  vx: number;
  vz: number;
  hp: number;
  maxHp: number;
  status: LifeStatus;
  bleedoutTimer: number;
  reviveProgress: number;
  activeWeapon: WeaponId;
  flashlightOn: boolean;
  isSprinting: boolean;
  gaitCycle: number;
  shootCooldown: number;
  targetNodeId: string | null;
  path: Array<{ col: number; row: number }>;
  pathTimer: number;
  skillActiveTimer: number;
}

export type MonsterArchetype =
  | 'stalker'
  | 'juggernaut'
  | 'phantom'
  | 'weaver'
  | 'banshee'
  | 'mimic';

export type MonsterBehaviorState =
  | 'DISGUISED'
  | 'STALKING'
  | 'CHARGING'
  | 'OVERDRIVE'
  | 'LUNGE_TELEGRAPH'
  | 'ATTACKING'
  | 'SMASHING_BARRICADE'
  | 'STUNNED'
  | 'PARRIED'
  | 'TRAPPED'
  | 'CRUSHED';

export interface MonsterState {
  id: string;
  archetype: MonsterArchetype;
  name: string;
  x: number;
  z: number;
  yaw: number;
  vx: number;
  vz: number;
  behavior: MonsterBehaviorState;
  stateTimer: number;
  stunTimer: number;
  slowTimer: number;
  jammedTimer: number;
  attackCooldown: number;
  specialCooldown: number;
  targetBarricadeId: string | null;
  targetId: string;
  gaitCycle: number;
  hitFlashTimer: number;
  roarCooldown: number;
  rageLevel: number;
  overdrive: boolean;
  disguised: boolean;
  disguiseKind: 'loot_crate' | 'energy_node';
  path: Array<{ col: number; row: number }>;
  pathRecalcTimer: number;
}

export interface PlayerState {
  id: string;
  name: string;
  classId: CharacterClassId;
  status: LifeStatus;
  bleedoutTimer: number;
  reviveProgress: number;
  deathSequenceTimer: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
  pitch: number;
  hp: number;
  maxHp: number;
  armor: number;
  maxArmor: number;
  cheatDeathAvailable: boolean;
  stamina: number;
  maxStamina: number;
  adrenalineTimer: number;
  flashlightOn: boolean;
  flashlightBattery: number; // 0..100
  lookingBack: boolean;
  lookBackBlend: number; // 0..1
  bansheeSlowTimer: number;
  bansheeBlurTimer: number;
  phantomGlitchTimer: number;
  isSprinting: boolean;
  isSliding: boolean;
  slideTimer: number;
  slideCooldown: number;
  slideDirX: number;
  slideDirZ: number;
  headBobDist: number;
  cameraHeight: number;
  cameraTilt: number;
  activeWeapon: WeaponId;
  ownedWeapons: WeaponId[];
  ammo: Record<FirearmId, number>;
  weaponCooldown: number;
  attackAnimTimer: number;
  attackAnimDuration: number;
  parryActiveTimer: number;
  skillCooldownTimer: number;
  skillActiveTimer: number;
  sonarTimer: number;
  hackerJamTimer: number;
  trappedById: string | null;
  trapEscapeProgress: number;
  trapImmunityTimer: number;
  invulnerableTimer: number;
  distanceTraveled: number;
  spectateIndex: number;
}

export interface ExtractionCutsceneState {
  active: boolean;
  elapsed: number; // 0..4.8s
  doorSlamProgress: number; // 0..1 massive containment blast door slamming down
  monstersCrushed: boolean;
  helicopterAltitude: number; // 0 -> liftoff
  helicopterPitch: number;
}

export interface PromptInfo {
  kind: 'barricade' | 'breaker' | 'extraction' | 'trap_escape' | 'revive';
  label: string;
  keyHint: string;
  progress?: number;
}

export interface SimEvent {
  type:
    | 'gunshot'
    | 'melee_swing'
    | 'monster_hit'
    | 'monster_stun'
    | 'monster_parry'
    | 'monster_roar'
    | 'monster_step'
    | 'monster_telegraph'
    | 'juggernaut_stomp'
    | 'phantom_blink'
    | 'banshee_shriek'
    | 'mimic_reveal'
    | 'weaver_trap'
    | 'player_hurt'
    | 'player_downed'
    | 'player_eliminated'
    | 'player_revived'
    | 'player_step'
    | 'slide_start'
    | 'flashlight_toggle'
    | 'skill_activate'
    | 'barricade_trigger'
    | 'barricade_smash'
    | 'barricade_break'
    | 'trap_snap'
    | 'trap_monster_snap'
    | 'trap_struggle'
    | 'trap_escape'
    | 'supply_pickup'
    | 'breaker_activate'
    | 'extraction_open'
    | 'cutscene_start'
    | 'cutscene_crush'
    | 'helicopter_liftoff'
    | 'victory'
    | 'defeat';
  x?: number;
  z?: number;
  weapon?: WeaponId;
  supplyKind?: SupplyKind;
  classId?: CharacterClassId;
  archetype?: MonsterArchetype;
  intensity?: number;
}

export interface InputState {
  forward: boolean;
  backward: boolean;
  left: boolean;
  right: boolean;
  sprint: boolean;
  slidePressed: boolean;
  attackPressed: boolean;
  interactPressed: boolean;
  interactHeld: boolean;
  skillPressed: boolean;
  flashlightTogglePressed: boolean;
  lookBackHeld: boolean;
  spectateNextPressed: boolean;
  escapeHeld: boolean;
  turnLeft: boolean;
  turnRight: boolean;
  weaponSwitch: WeaponId | null;
}

export interface RunStatsSnapshot {
  stage: number;
  survivalTime: number;
  breakersActivated: number;
  totalBreakers: number;
  monsterStuns: number;
  barricadesUsed: number;
  trapsEscaped: number;
  revivesCompleted: number;
  distanceMeters: number;
  mapThemeName: string;
  mapSeed: number;
  className: string;
  outcome: 'victory' | 'defeat';
  credits: CreditBreakdown;
}

export interface SquadHudEntry {
  id: string;
  name: string;
  classId: CharacterClassId;
  isBot: boolean;
  hp: number;
  maxHp: number;
  status: LifeStatus;
  bleedoutTimer: number;
  reviveProgress: number;
  gridX: number;
  gridZ: number;
}

export interface MonsterRadarPing {
  id: string;
  archetype: MonsterArchetype;
  gridX: number;
  gridZ: number;
  disguised: boolean;
  overdrive: boolean;
  behavior: MonsterBehaviorState;
}

export interface HudSnapshot {
  phase: GamePhase;
  stage: number;
  classId: CharacterClassId;
  className: string;
  skillName: string;
  skillCooldown: number;
  skillMaxCooldown: number;
  skillActiveTimer: number;
  sonarActive: boolean;
  hackerJamActive: boolean;
  mapThemeId: MapThemeId;
  mapThemeName: string;
  mapSeed: number;
  grid: string[];
  extractionGridX: number;
  extractionGridZ: number;
  breakerMarkers: Array<{ id: string; gridX: number; gridZ: number; activated: boolean }>;
  trapMarkers: Array<{ id: string; gridX: number; gridZ: number; armed: boolean }>;
  supplyMarkers: Array<{ id: string; gridX: number; gridZ: number; collected: boolean }>;
  lifeStatus: LifeStatus;
  bleedoutTimer: number;
  reviveProgress: number;
  deathSequenceActive: boolean;
  spectateTargetName: string | null;
  squad: SquadHudEntry[];
  hp: number;
  maxHp: number;
  armor: number;
  maxArmor: number;
  cheatDeathAvailable: boolean;
  stamina: number;
  maxStamina: number;
  adrenalineTimer: number;
  flashlightOn: boolean;
  flashlightBattery: number;
  lookingBack: boolean;
  bansheeBlur: number;
  phantomGlitch: number;
  isSprinting: boolean;
  isSliding: boolean;
  activeWeapon: WeaponId;
  ownedWeapons: WeaponId[];
  ammo: Record<FirearmId, number>;
  threatProximity: number;
  nearestMonsterDistance: number;
  nearestMonsterArchetype: MonsterArchetype;
  nearestMonsterBehavior: MonsterBehaviorState;
  activeMonsterCount: number;
  overdriveActive: boolean;
  monsters: MonsterRadarPing[];
  breakersActivated: number;
  totalBreakers: number;
  extractionUnlocked: boolean;
  extractionDistance: number;
  cutsceneElapsed: number;
  cutsceneMonstersCrushed: boolean;
  trapped: boolean;
  trapEscapeProgress: number;
  prompt: PromptInfo | null;
  statusBanner: string | null;
  survivalTime: number;
  hurtFlash: number;
  parryFlash: number;
  pickupFlash: string | null;
  stats: RunStatsSnapshot | null;
  playerGridX: number;
  playerGridZ: number;
  playerYaw: number;
  pointerLocked: boolean;
  roomCode: string;
  peerCount: number;
  networkStatus: string;
}

export interface WorldSimState {
  phase: GamePhase;
  stage: number;
  map: ProceduralMapData;
  elapsed: number;
  graceTimer: number;
  hitstopTimer: number;
  trauma: number;
  hurtFlash: number;
  parryFlash: number;
  statusBanner: string | null;
  statusBannerTimer: number;
  pickupFlash: string | null;
  pickupFlashTimer: number;
  player: PlayerState;
  squad: SquadMateState[];
  monsters: MonsterState[];
  barricades: Barricade[];
  traps: Trap[];
  supplies: SupplyItem[];
  breakers: PowerBreaker[];
  extractionUnlocked: boolean;
  cutscene: ExtractionCutsceneState;
  monsterStuns: number;
  barricadesUsed: number;
  trapsEscaped: number;
  revivesCompleted: number;
  endStats: RunStatsSnapshot | null;
  events: SimEvent[];
}
