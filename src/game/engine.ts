import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ChaseAudioEngine } from './audio';
import { CHARACTER_CLASSES } from './classes';
import {
  CELL_SIZE,
  GRID_COLS,
  GRID_ROWS,
  WALL_HEIGHT,
  gridToWorld,
  isWallCellInGrid,
} from './levelData';
import {
  type BarricadeVisual,
  type BreakerVisual,
  type HelipadZoneVisual,
  type MonsterRig,
  type SonarWaveVisual,
  type SupplyVisual,
  type TeammateAvatarRig,
  type TrapVisual,
  type WeaponViewmodels,
  animateMonsterRig,
  animateTeammateRig,
  buildBarricadeVisual,
  buildBreakerVisual,
  buildHelipadZoneVisual,
  buildMonsterRigByArchetype,
  buildSonarWaveVisual,
  buildSupplyVisual,
  buildTeammateAvatarRig,
  buildThemePropMesh,
  buildTrapVisual,
  buildWeaponViewmodels,
} from './models';
import {
  type HostWorldSyncPacket,
  type LobbyPeerMember,
  type PeerActionPacket,
  PeerCoopNetwork,
  type RemotePosePacket,
} from './peerNetwork';
import {
  WEAPONS,
  WEAPON_SLOT_ORDER,
  buildHudSnapshot,
  createEmptyInput,
  createInitialSimState,
  normalizeAngle,
  startExtractionCutscene,
  stepSimulation,
} from './simulation';
import { type MaterialLibrary, createMaterialLibrary } from './textures';
import { MAP_THEMES } from './themes';
import type {
  GamePhase,
  HudSnapshot,
  InputState,
  LobbyConfig,
  MonsterBehaviorState,
  WeaponId,
  WorldSimState,
} from './types';

export const DEFAULT_LOBBY_CONFIG: LobbyConfig = {
  classId: 'runner',
  themeChoice: 'cyber_lab',
  squadMode: 'bots',
  botCount: 2,
  stage: 1,
  playerName: 'OPERATIVE',
  roomCode: '',
  seed: 104729,
};

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

const HorrorPostShader = {
  uniforms: {
    tDiffuse: { value: null },
    aberration: { value: 0.002 },
    motionBlur: { value: 0.0 },
    hurtTint: { value: 0.0 },
    vignetteDarkness: { value: 0.65 },
    glitchStrength: { value: 0.0 },
    time: { value: 0.0 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float aberration;
    uniform float motionBlur;
    uniform float hurtTint;
    uniform float vignetteDarkness;
    uniform float glitchStrength;
    uniform float time;
    varying vec2 vUv;

    void main() {
      vec2 uv = vUv;
      if (glitchStrength > 0.01) {
        float slice = floor(uv.y * 28.0);
        float jitter = sin(slice * 19.3 + time * 42.0) * 0.016 * glitchStrength;
        uv.x = clamp(uv.x + jitter, 0.001, 0.999);
      }

      vec2 dir = uv - 0.5;
      float dist = length(dir);
      vec2 radial = dir * ((aberration + glitchStrength * 0.014) * (0.6 + dist * 2.2));

      float r = texture2D(tDiffuse, uv - radial).r;
      float g = texture2D(tDiffuse, uv).g;
      float b = texture2D(tDiffuse, uv + radial).b;
      vec3 col = vec3(r, g, b);

      if (motionBlur > 0.001) {
        vec2 stepUv = dir * motionBlur * 0.022;
        vec3 acc = col;
        acc += texture2D(tDiffuse, uv - stepUv * 0.5).rgb;
        acc += texture2D(tDiffuse, uv - stepUv).rgb;
        col = mix(col, acc / 3.0, clamp(dist * 1.4, 0.0, 0.85));
      }

      float vig = smoothstep(0.32, 0.96, dist);
      col *= 1.0 - vig * vignetteDarkness;
      col += vec3(0.48, 0.03, 0.03) * vig * hurtTint;

      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

interface ParticleSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  scale: number;
  gravity: number;
  r: number;
  g: number;
  b: number;
}

export interface NetworkUiState {
  status: string;
  roomCode: string;
  peerCount: number;
  members: LobbyPeerMember[];
}

const MAX_PARTICLES = 260;
const _dummyMat = new THREE.Matrix4();
const _dummyPos = new THREE.Vector3();
const _dummyQuat = new THREE.Quaternion();
const _dummyScale = new THREE.Vector3();
const _dummyColor = new THREE.Color();

export class SectorZeroEngine {
  private container: HTMLElement;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private composer: EffectComposer | null = null;
  private postPass: ShaderPass | null = null;
  private materials: MaterialLibrary | null = null;
  private audio = new ChaseAudioEngine();
  private network: PeerCoopNetwork;

  private lobbyConfig: LobbyConfig = { ...DEFAULT_LOBBY_CONFIG };
  private sim: WorldSimState;
  private worldRoot: THREE.Group;
  private monsterRigs = new Map<string, MonsterRig>();
  private weapons: WeaponViewmodels;
  private flashlight: THREE.SpotLight;
  private flashlightTarget: THREE.Object3D;
  private squadRigs = new Map<string, TeammateAvatarRig>();
  private sonarWave: SonarWaveVisual;

  private barricadeVisuals: BarricadeVisual[] = [];
  private trapVisuals: TrapVisual[] = [];
  private supplyVisuals: SupplyVisual[] = [];
  private breakerVisuals: BreakerVisual[] = [];
  private helipadVisual!: HelipadZoneVisual;
  private emergencyLights: Array<{ light: THREE.PointLight; baseIntensity: number; phase: number }> = [];
  private waterMesh: THREE.Mesh | null = null;
  private sparkOrigins: Array<{ x: number; y: number; z: number; timer: number }> = [];
  private gateOpenAnim = 0;

  private particleMesh: THREE.InstancedMesh;
  private particles: ParticleSlot[] = [];
  private particleCursor = 0;

  // Input state
  private keys = new Set<string>();
  private queuedSlide = false;
  private queuedAttack = false;
  private queuedInteract = false;
  private queuedSkill = false;
  private queuedFlashlightToggle = false;
  private queuedSpectateNext = false;
  private queuedWeapon: WeaponId | null = null;
  private pointerLocked = false;
  private isMouseDragging = false;
  private lastPointerX = 0;
  private lastPointerY = 0;

  private frameId = 0;
  private disposed = false;
  private lastTimeMs = performance.now();
  private hudEmitTimer = 0;
  private muzzleFlashTimer = 0;
  private titleClock = 0;
  private onHudUpdate: (snapshot: HudSnapshot) => void;
  private onNetworkUpdate?: (net: NetworkUiState) => void;
  private resizeObserver: ResizeObserver;

  constructor(
    container: HTMLElement,
    initialPhase: GamePhase,
    onHudUpdate: (snapshot: HudSnapshot) => void,
    onNetworkUpdate?: (net: NetworkUiState) => void,
  ) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.onNetworkUpdate = onNetworkUpdate;
    this.isSoftwareGl = detectSoftwareGl();

    this.sim = createInitialSimState(this.lobbyConfig);
    this.sim.phase = initialPhase;

    // 1. PeerJS WebRTC P2P Network
    this.network = new PeerCoopNetwork({
      onStatusChange: (status, roomCode, peerCount, members) => {
        this.onNetworkUpdate?.({ status, roomCode, peerCount, members });
        this.emitHud();
      },
      onRemoteStart: (seed, stage, themeId, members) => {
        this.lobbyConfig = { ...this.lobbyConfig, seed, stage, themeChoice: themeId };
        this.startGameInternal(true, members);
      },
      onRemotePose: (pkt) => this.applyRemotePose(pkt),
      onHostWorldSync: (pkt) => this.applyHostWorldSync(pkt),
      onRemoteAction: (pkt) => this.applyRemoteAction(pkt),
    });

    // 2. WebGL Renderer with ACES Filmic & software-WebGL guard
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.dataset.testid = 'game-canvas';
    container.appendChild(this.renderer.domElement);

    // 3. Scene & PMREM Environment
    this.scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.65;
    pmrem.dispose();

    this.worldRoot = new THREE.Group();
    this.scene.add(this.worldRoot);

    // 4. Camera + 7 Viewmodels + Tactical Flashlight
    const rect = container.getBoundingClientRect();
    const initW = Math.max(1, rect.width || window.innerWidth);
    const initH = Math.max(1, rect.height || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(76, initW / initH, 0.08, 125);
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.camera);

    this.weapons = buildWeaponViewmodels();
    this.camera.add(this.weapons.container);

    this.flashlight = new THREE.SpotLight(0xdceeff, 9.5, 38, Math.PI / 4.2, 0.56, 1.45);
    this.flashlight.position.set(0.18, -0.1, 0);
    this.flashlightTarget = new THREE.Object3D();
    this.flashlightTarget.position.set(0, -0.05, -10);
    this.camera.add(this.flashlight);
    this.camera.add(this.flashlightTarget);
    this.flashlight.target = this.flashlightTarget;

    // 5. Recon 3D Sonar Wave Ring
    this.sonarWave = buildSonarWaveVisual();
    this.scene.add(this.sonarWave.mesh);

    // 6. Pooled Zero-GC Instanced Particle System
    const pGeo = new THREE.BoxGeometry(0.06, 0.06, 0.06);
    const pMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.particleMesh = new THREE.InstancedMesh(pGeo, pMat, MAX_PARTICLES);
    this.particleMesh.frustumCulled = false;
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.scene.add(this.particleMesh);
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: -50,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        scale: 1,
        gravity: 0,
        r: 1,
        g: 1,
        b: 1,
      });
      _dummyMat.makeTranslation(0, -50, 0);
      this.particleMesh.setMatrixAt(i, _dummyMat);
      this.particleMesh.setColorAt(i, _dummyColor.setRGB(1, 1, 1));
    }

    // 7. Build procedural themed 3D world + Helipad + Multi-monster swarm
    this.rebuildWorldForCurrentSim();

    // 8. GPU Post-Processing (UnrealBloomPass + Chromatic Aberration + Glitch + Motion Blur)
    this.renderer.setSize(initW, initH);
    if (!this.isSoftwareGl) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      const bloom = new UnrealBloomPass(new THREE.Vector2(initW / 2, initH / 2), 0.58, 0.44, 0.72);
      this.composer.addPass(bloom);
      this.postPass = new ShaderPass(HorrorPostShader);
      this.composer.addPass(this.postPass);
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);

    this.syncBodyState();
    this.syncCameraAndVisuals(0.016);
    this.emitHud();
    this.renderOnce();

    this.lastTimeMs = performance.now();
    this.scheduleNextFrame();
  }

  private renderOnce(): void {
    if (this.composer && !this.isSoftwareGl) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  private disposeWorldRoot(): void {
    this.worldRoot.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.geometry?.dispose();
      }
    });
    while (this.worldRoot.children.length > 0) {
      this.worldRoot.remove(this.worldRoot.children[0]);
    }
    this.materials?.dispose();
    this.materials = null;
    this.monsterRigs.clear();
    this.barricadeVisuals = [];
    this.trapVisuals = [];
    this.supplyVisuals = [];
    this.breakerVisuals = [];
    this.emergencyLights = [];
    this.sparkOrigins = [];
    this.squadRigs.clear();
    this.waterMesh = null;
    this.gateOpenAnim = 0;
  }

  private rebuildWorldForCurrentSim(): void {
    this.disposeWorldRoot();

    const theme = MAP_THEMES[this.sim.map.themeId];
    this.scene.background = new THREE.Color(theme.bgHex);
    this.scene.fog = new THREE.FogExp2(theme.fogHex, theme.fogDensity);

    const mats = createMaterialLibrary(this.renderer, theme, this.isSoftwareGl);
    this.materials = mats;

    // 1. Lighting Rig
    const hemi = new THREE.HemisphereLight(theme.hemiSkyHex, theme.hemiGroundHex, theme.hemiIntensity);
    this.worldRoot.add(hemi);

    const dirKey = new THREE.DirectionalLight(theme.keyLightHex, theme.keyLightIntensity);
    dirKey.position.set(16, 28, 12);
    dirKey.castShadow = !this.isSoftwareGl;
    dirKey.shadow.mapSize.width = 1024;
    dirKey.shadow.mapSize.height = 1024;
    dirKey.shadow.camera.near = 2;
    dirKey.shadow.camera.far = 85;
    dirKey.shadow.camera.left = -34;
    dirKey.shadow.camera.right = 34;
    dirKey.shadow.camera.top = 34;
    dirKey.shadow.camera.bottom = -34;
    this.worldRoot.add(dirKey);

    const lampGeo = new THREE.BoxGeometry(1.5, 0.14, 0.36);
    const coneGeo = new THREE.CylinderGeometry(0.45, 2.5, WALL_HEIGHT - 0.3, 14, 1, true);

    for (let i = 0; i < this.sim.map.lightSpawns.length; i++) {
      const ls = this.sim.map.lightSpawns[i];
      const hex =
        ls.kind === 'primary'
          ? theme.primaryAccentHex
          : ls.kind === 'secondary'
            ? theme.secondaryAccentHex
            : theme.hazardAccentHex;
      const baseIntensity = ls.kind === 'primary' ? 18 : 15;
      const pt = new THREE.PointLight(hex, baseIntensity, 24, 1.65);
      pt.position.set(ls.x, 4.45, ls.z);
      this.worldRoot.add(pt);
      if (theme.flickerEmergencyLights) {
        this.emergencyLights.push({ light: pt, baseIntensity, phase: i * 1.9 });
      }

      const lamp = new THREE.Mesh(lampGeo, new THREE.MeshBasicMaterial({ color: hex }));
      lamp.position.set(ls.x, WALL_HEIGHT - 0.12, ls.z);
      this.worldRoot.add(lamp);

      const coneMat = new THREE.MeshBasicMaterial({
        color: hex,
        alphaMap: mats.lightShaftAlphaTex,
        transparent: true,
        opacity: 0.085,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const cone = new THREE.Mesh(coneGeo, coneMat);
      cone.position.set(ls.x, (WALL_HEIGHT - 0.3) / 2, ls.z);
      this.worldRoot.add(cone);

      this.sparkOrigins.push({ x: ls.x, y: WALL_HEIGHT - 0.4, z: ls.z, timer: Math.random() * 2.5 });
    }

    // 2. Floor, Ceiling, Water/Lava Channels
    const worldSize = GRID_COLS * CELL_SIZE;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(worldSize, worldSize), mats.floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.worldRoot.add(floor);

    if (mats.waterMat) {
      const water = new THREE.Mesh(new THREE.PlaneGeometry(worldSize, worldSize), mats.waterMat);
      water.rotation.x = -Math.PI / 2;
      water.position.y = 0.08;
      this.waterMesh = water;
      this.worldRoot.add(water);
    }

    if (mats.lavaMat) {
      const lavaStripGeo = new THREE.PlaneGeometry(1.2, worldSize - 10);
      for (const lx of [-4.2, 4.2]) {
        const strip = new THREE.Mesh(lavaStripGeo, mats.lavaMat);
        strip.rotation.x = -Math.PI / 2;
        strip.position.set(lx, 0.03, 0);
        this.worldRoot.add(strip);
      }
    }

    const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(worldSize, worldSize), mats.ceilingMat);
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.y = WALL_HEIGHT;
    this.worldRoot.add(ceiling);

    // 3. Instanced Procedural Walls
    const wallCells: Array<{ x: number; z: number }> = [];
    for (let r = 0; r < GRID_ROWS; r++) {
      for (let c = 0; c < GRID_COLS; c++) {
        if (isWallCellInGrid(this.sim.map.grid, c, r)) {
          wallCells.push(gridToWorld(c, r));
        }
      }
    }
    const wallGeo = new THREE.BoxGeometry(CELL_SIZE, WALL_HEIGHT, CELL_SIZE);
    const wallInst = new THREE.InstancedMesh(wallGeo, mats.wallMat, wallCells.length);
    wallInst.castShadow = !this.isSoftwareGl;
    wallInst.receiveShadow = true;
    wallCells.forEach((cell, idx) => {
      _dummyMat.makeTranslation(cell.x, WALL_HEIGHT / 2, cell.z);
      wallInst.setMatrixAt(idx, _dummyMat);
    });
    wallInst.computeBoundingSphere();
    this.worldRoot.add(wallInst);

    // 4. Overhead Steel Beams & Neon Signage
    const beamGeo = new THREE.BoxGeometry(worldSize - 6, 0.42, 0.38);
    for (const row of [2.5, 5.5, 10, 14.5, 17.5]) {
      const pos = gridToWorld(10, row);
      const beam = new THREE.Mesh(beamGeo, mats.darkSteelMat);
      beam.position.set(0, WALL_HEIGHT - 0.32, pos.z);
      this.worldRoot.add(beam);
    }

    const signGeo = new THREE.PlaneGeometry(3.8, 1.12);
    const signPlacements: Array<{ col: number; row: number; y: number; mat: THREE.MeshStandardMaterial }> = [
      { col: 10, row: 11.4, y: 4.35, mat: mats.neonSignMats.sector },
      { col: 6.5, row: 13.45, y: 3.4, mat: mats.neonSignMats.danger },
      { col: 13.5, row: 13.45, y: 3.4, mat: mats.neonSignMats.danger },
      { col: 10, row: 7.4, y: 4.35, mat: mats.neonSignMats.extract },
    ];
    for (const sp of signPlacements) {
      const p = gridToWorld(sp.col, sp.row);
      const sign = new THREE.Mesh(signGeo, sp.mat);
      sign.position.set(p.x, sp.y, p.z);
      this.worldRoot.add(sign);
    }

    // 5. Theme-Specific 3D Props
    for (const prop of this.sim.map.props) {
      this.worldRoot.add(buildThemePropMesh(prop, theme, mats.darkSteelMat));
    }

    // 6. Multi-Monster Swarm Rigs (3 to 6+ Distinct Archetypes!)
    for (const m of this.sim.monsters) {
      const rig = buildMonsterRigByArchetype(m.archetype, mats.contactShadowMat, m.disguiseKind);
      this.monsterRigs.set(m.id, rig);
      this.worldRoot.add(rig.root);
    }

    // 7. Interactive Barricades, Traps, Lootable Weapons/Supplies, Energy Nodes
    for (const b of this.sim.barricades) {
      const vis = buildBarricadeVisual(b, mats.hazardDoorMat, mats.darkSteelMat, mats.crateWoodMat);
      this.barricadeVisuals.push(vis);
      this.worldRoot.add(vis.group);
    }

    for (const tr of this.sim.traps) {
      const vis = buildTrapVisual(tr, mats.darkSteelMat);
      this.trapVisuals.push(vis);
      this.worldRoot.add(vis.group);
    }

    for (const s of this.sim.supplies) {
      const vis = buildSupplyVisual(s, mats.contactShadowMat);
      this.supplyVisuals.push(vis);
      this.worldRoot.add(vis.group);
    }

    for (const br of this.sim.breakers) {
      const vis = buildBreakerVisual(br, mats.darkSteelMat);
      this.breakerVisuals.push(vis);
      this.worldRoot.add(vis.group);
    }

    // 8. Outdoor Extraction Runway, Massive Containment Blast Door & 3D Rescue Helicopter!
    this.helipadVisual = buildHelipadZoneVisual(
      this.sim.map.helipad,
      mats.hazardDoorMat,
      mats.darkSteelMat,
      mats.neonSignMats.extract,
      mats.lightShaftAlphaTex,
    );
    this.worldRoot.add(this.helipadVisual.group);

    // 9. Squad Avatars & Ambient Particles
    this.ensureSquadRigs();
    this.seedAmbientParticles(theme.particleHex, theme.particleRise);
  }

  private ensureSquadRigs(): void {
    if (!this.materials) return;
    for (const mate of this.sim.squad) {
      if (!this.squadRigs.has(mate.id)) {
        const rig = buildTeammateAvatarRig(
          mate.id,
          mate.colorHex,
          this.materials.contactShadowMat,
          this.materials.lightShaftAlphaTex,
        );
        this.squadRigs.set(mate.id, rig);
        this.worldRoot.add(rig.root);
      }
    }
  }

  private seedAmbientParticles(hex: number, rise: boolean): void {
    _dummyColor.setHex(hex);
    for (let i = 0; i < 65; i++) {
      const p = this.particles[i];
      p.active = true;
      p.x = (Math.random() - 0.5) * 48;
      p.y = 0.4 + Math.random() * 4.4;
      p.z = (Math.random() - 0.5) * 48;
      p.vx = (Math.random() - 0.5) * 0.24;
      p.vy = rise ? 0.14 + Math.random() * 0.22 : -(0.08 + Math.random() * 0.14);
      p.vz = (Math.random() - 0.5) * 0.24;
      p.life = Math.random() * 8;
      p.maxLife = 8;
      p.scale = 0.6;
      p.gravity = 0;
      p.r = _dummyColor.r;
      p.g = _dummyColor.g;
      p.b = _dummyColor.b;
    }
    this.particleCursor = 65;
  }

  private spawnBurst(
    x: number,
    y: number,
    z: number,
    count: number,
    colorHex: number,
    speed: number,
    gravity: number,
    scale = 1.1,
  ): void {
    _dummyColor.setHex(colorHex);
    for (let i = 0; i < count; i++) {
      const idx = 65 + (this.particleCursor++ % (MAX_PARTICLES - 65));
      const p = this.particles[idx];
      p.active = true;
      p.x = x + (Math.random() - 0.5) * 0.35;
      p.y = y + (Math.random() - 0.5) * 0.35;
      p.z = z + (Math.random() - 0.5) * 0.35;
      const theta = Math.random() * Math.PI * 2;
      const spd = speed * (0.4 + Math.random() * 0.8);
      p.vx = Math.cos(theta) * spd;
      p.vy = (0.3 + Math.random() * 0.85) * speed;
      p.vz = Math.sin(theta) * spd;
      p.life = 0.38 + Math.random() * 0.5;
      p.maxLife = p.life;
      p.scale = scale * (0.6 + Math.random() * 0.7);
      p.gravity = gravity;
      p.r = _dummyColor.r;
      p.g = _dummyColor.g;
      p.b = _dummyColor.b;
    }
  }

  private updateParticles(dt: number): void {
    const theme = MAP_THEMES[this.sim.map.themeId];
    for (let i = 0; i < this.sparkOrigins.length; i++) {
      const sp = this.sparkOrigins[i];
      sp.timer -= dt;
      if (sp.timer <= 0) {
        sp.timer = (theme.flickerEmergencyLights ? 0.9 : 1.8) + Math.random() * 2.8;
        this.spawnBurst(sp.x, sp.y, sp.z, 7, theme.particleHex, 2.2, 7.2, 0.85);
      }
    }

    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) continue;

      p.life -= dt;
      if (i < 65) {
        if (p.life <= 0 || p.y > WALL_HEIGHT || p.y < 0.15) {
          p.y = theme.particleRise ? 0.25 : WALL_HEIGHT - 0.35;
          p.life = p.maxLife;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
      } else {
        if (p.life <= 0) {
          p.active = false;
          _dummyMat.makeTranslation(0, -50, 0);
          this.particleMesh.setMatrixAt(i, _dummyMat);
          continue;
        }
        p.vy -= p.gravity * dt;
        p.x += p.vx * dt;
        p.y = Math.max(0.04, p.y + p.vy * dt);
        p.z += p.vz * dt;
      }

      const lifeRatio = Math.max(0.05, p.life / p.maxLife);
      const s = i < 65 ? p.scale : p.scale * lifeRatio;
      _dummyPos.set(p.x, p.y, p.z);
      _dummyScale.set(s, s, s);
      _dummyMat.compose(_dummyPos, _dummyQuat, _dummyScale);
      this.particleMesh.setMatrixAt(i, _dummyMat);
      _dummyColor.setRGB(p.r, p.g, p.b);
      this.particleMesh.setColorAt(i, _dummyColor);
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
    if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
  }

  // ---- LOBBY & P2P MULTIPLAYER API ----

  public updateLobbyConfig(partial: Partial<LobbyConfig>): void {
    const prevTheme = this.lobbyConfig.themeChoice;
    const prevSeed = this.lobbyConfig.seed;
    const prevBots = this.lobbyConfig.botCount;
    const prevMode = this.lobbyConfig.squadMode;
    const prevStage = this.lobbyConfig.stage;
    this.lobbyConfig = { ...this.lobbyConfig, ...partial };
    this.network.updateLocalIdentity(this.lobbyConfig.playerName, this.lobbyConfig.classId);

    if (
      this.sim.phase === 'title' &&
      (partial.themeChoice !== prevTheme ||
        partial.seed !== prevSeed ||
        partial.botCount !== prevBots ||
        partial.squadMode !== prevMode ||
        partial.stage !== prevStage ||
        partial.classId !== undefined)
    ) {
      this.sim = createInitialSimState(this.lobbyConfig);
      this.sim.phase = 'title';
      this.rebuildWorldForCurrentSim();
      this.syncCameraAndVisuals(0.016);
      this.renderOnce();
      this.emitHud();
    }
  }

  public rerollSeed(): number {
    const nextSeed = Math.floor(10000 + Math.random() * 89999);
    this.updateLobbyConfig({ seed: nextSeed });
    return nextSeed;
  }

  public hostRoom(): string {
    return this.network.hostRoom(this.lobbyConfig.playerName, this.lobbyConfig.classId);
  }

  public joinRoom(code: string): void {
    this.network.joinRoom(code, this.lobbyConfig.playerName, this.lobbyConfig.classId);
  }

  public leaveRoom(): void {
    this.network.disconnect();
  }

  public startGame(freshSeed = false, overrideStage?: number): void {
    if (freshSeed) {
      this.lobbyConfig.seed = Math.floor(10000 + Math.random() * 89999);
    }
    if (overrideStage !== undefined) {
      this.lobbyConfig.stage = Math.max(1, overrideStage);
    }
    this.startGameInternal(false, this.network.getMembers());
  }

  private startGameInternal(fromRemoteHost: boolean, remoteMembers: LobbyPeerMember[]): void {
    this.audio.unlock();
    this.audio.setActive(true);
    this.sim = createInitialSimState(this.lobbyConfig);
    this.sim.phase = 'playing';

    const netInfo = this.network.getInfo();
    if (remoteMembers.length > 1) {
      for (const m of remoteMembers) {
        if (m.name === this.lobbyConfig.playerName && m.isHost === netInfo.isHost) continue;
        const cls = CHARACTER_CLASSES[m.classId];
        this.sim.squad.unshift({
          id: m.peerId,
          name: m.name,
          isBot: false,
          classId: m.classId,
          colorHex: m.colorHex,
          x: this.sim.map.playerSpawn.x + 1.5,
          z: this.sim.map.playerSpawn.z + 1.0,
          yaw: 0,
          vx: 0,
          vz: 0,
          hp: cls.maxHp,
          maxHp: cls.maxHp,
          status: 'alive',
          bleedoutTimer: 32,
          reviveProgress: 0,
          activeWeapon: 'unarmed',
          flashlightOn: true,
          isSprinting: false,
          gaitCycle: 0,
          shootCooldown: 0,
          targetNodeId: null,
          path: [],
          pathTimer: 0,
          skillActiveTimer: 0,
        });
      }
      this.sim.squad = this.sim.squad.slice(0, 3);
    }

    if (!fromRemoteHost && netInfo.isHost) {
      this.network.broadcastMatchStart(this.sim.map.seed, this.sim.stage, this.sim.map.themeId);
    }

    this.clearInputs();
    this.rebuildWorldForCurrentSim();
    this.syncBodyState();
    this.syncWorldEntitiesVisuals(0);
    this.syncCameraAndVisuals(0.016);
    this.renderOnce();
    this.emitHud();
    this.requestPointerLockSafe();
  }

  private applyRemotePose(pkt: RemotePosePacket): void {
    let mate = this.sim.squad.find((m) => m.id === pkt.peerId);
    if (!mate) {
      const cls = CHARACTER_CLASSES[pkt.classId];
      mate = {
        id: pkt.peerId,
        name: pkt.name,
        isBot: false,
        classId: pkt.classId,
        colorHex: 0x38bdf8,
        x: pkt.x,
        z: pkt.z,
        yaw: pkt.yaw,
        vx: 0,
        vz: 0,
        hp: pkt.hp,
        maxHp: cls.maxHp,
        status: pkt.status,
        bleedoutTimer: 32,
        reviveProgress: 0,
        activeWeapon: pkt.activeWeapon,
        flashlightOn: pkt.flashlightOn,
        isSprinting: pkt.isSprinting,
        gaitCycle: 0,
        shootCooldown: 0,
        targetNodeId: null,
        path: [],
        pathTimer: 0,
        skillActiveTimer: 0,
      };
      this.sim.squad.push(mate);
      this.ensureSquadRigs();
    } else {
      const dx = pkt.x - mate.x;
      const dz = pkt.z - mate.z;
      mate.vx = dx * 12;
      mate.vz = dz * 12;
      mate.x = pkt.x;
      mate.z = pkt.z;
      mate.yaw = pkt.yaw;
      mate.hp = pkt.hp;
      mate.maxHp = pkt.maxHp;
      mate.status = pkt.status;
      mate.activeWeapon = pkt.activeWeapon;
      mate.isSprinting = pkt.isSprinting;
      mate.flashlightOn = pkt.flashlightOn;
      mate.gaitCycle += Math.hypot(dx, dz) * 2.2;
    }
  }

  private applyHostWorldSync(pkt: HostWorldSyncPacket): void {
    if (this.sim.phase !== 'playing') return;
    for (const rm of pkt.monsters) {
      const local = this.sim.monsters.find((m) => m.id === rm.id);
      if (local) {
        local.x = THREE.MathUtils.lerp(local.x, rm.x, 0.45);
        local.z = THREE.MathUtils.lerp(local.z, rm.z, 0.45);
        local.yaw = rm.yaw;
        local.behavior = rm.behavior as MonsterBehaviorState;
        local.disguised = rm.disguised;
        local.overdrive = rm.overdrive;
      }
    }
    for (const br of pkt.breakers) {
      const local = this.sim.breakers.find((b) => b.id === br.id);
      if (local) local.activated = br.activated;
    }
    for (const bar of pkt.barricades) {
      const local = this.sim.barricades.find((b) => b.id === bar.id);
      if (local) {
        local.state = bar.state as typeof local.state;
        local.progress = bar.progress;
        local.hp = bar.hp;
      }
    }
    this.sim.extractionUnlocked = pkt.extractionUnlocked;
    if (pkt.cutsceneActive && !this.sim.cutscene.active) {
      startExtractionCutscene(this.sim);
    }
  }

  private applyRemoteAction(pkt: PeerActionPacket): void {
    if (pkt.action === 'breaker' && pkt.targetId) {
      const br = this.sim.breakers.find((b) => b.id === pkt.targetId);
      if (br) br.activated = true;
    } else if (pkt.action === 'barricade' && pkt.targetId) {
      const b = this.sim.barricades.find((bar) => bar.id === pkt.targetId);
      if (b && b.state === 'open') {
        b.state = 'closing';
        b.progress = 0.05;
      }
    }
  }

  public resumeGame(): void {
    if (this.sim.phase !== 'paused') return;
    this.audio.unlock();
    this.audio.setActive(true);
    this.sim.phase = 'playing';
    this.clearInputs();
    this.syncBodyState();
    this.emitHud();
    this.requestPointerLockSafe();
  }

  public pauseGame(): void {
    if (this.sim.phase !== 'playing') return;
    this.sim.phase = 'paused';
    this.audio.setActive(false);
    this.clearInputs();
    this.exitPointerLockSafe();
    this.syncBodyState();
    this.emitHud();
  }

  public returnToTitle(): void {
    this.audio.setActive(false);
    this.exitPointerLockSafe();
    this.sim = createInitialSimState(this.lobbyConfig);
    this.sim.phase = 'title';
    this.clearInputs();
    this.rebuildWorldForCurrentSim();
    this.syncBodyState();
    this.syncCameraAndVisuals(0.016);
    this.renderOnce();
    this.emitHud();
  }

  public toggleMute(): boolean {
    this.audio.unlock();
    const next = !this.audio.isMuted();
    this.audio.setMuted(next);
    return next;
  }

  public selectWeapon(id: WeaponId): void {
    if (this.sim.phase === 'playing') {
      this.queuedWeapon = id;
    }
  }

  public triggerSkill(): void {
    if (this.sim.phase === 'playing') {
      this.queuedSkill = true;
    }
  }

  public toggleFlashlight(): void {
    if (this.sim.phase === 'playing') {
      this.queuedFlashlightToggle = true;
    }
  }

  private clearInputs(): void {
    this.keys.clear();
    this.queuedSlide = false;
    this.queuedAttack = false;
    this.queuedInteract = false;
    this.queuedSkill = false;
    this.queuedFlashlightToggle = false;
    this.queuedSpectateNext = false;
    this.queuedWeapon = null;
    this.isMouseDragging = false;
  }

  private syncBodyState(): void {
    const mapped =
      this.sim.phase === 'victory' || this.sim.phase === 'defeat' ? 'gameover' : this.sim.phase;
    document.body.dataset.state = mapped;
  }

  private requestPointerLockSafe(): void {
    try {
      if (document.pointerLockElement !== this.renderer.domElement) {
        this.renderer.domElement.requestPointerLock?.();
      }
    } catch {
      // ignore in headless/iframe
    }
  }

  private exitPointerLockSafe(): void {
    try {
      if (document.pointerLockElement) {
        document.exitPointerLock?.();
      }
    } catch {
      // ignore
    }
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    const code = e.code;
    const activeTag = (document.activeElement as HTMLElement | null)?.tagName;
    if (activeTag === 'INPUT' || activeTag === 'TEXTAREA') return;

    if (this.sim.phase === 'title') {
      if (code === 'Enter' || code === 'Space') {
        e.preventDefault();
        this.startGame(false);
      }
      return;
    }

    if (code === 'KeyP' || code === 'Escape') {
      if (this.sim.phase === 'playing') {
        e.preventDefault();
        this.pauseGame();
        return;
      }
      if (this.sim.phase === 'paused') {
        e.preventDefault();
        this.resumeGame();
        return;
      }
    }

    if (code === 'KeyM') {
      this.toggleMute();
      return;
    }

    if (code === 'KeyR' && e.shiftKey && (this.sim.phase === 'playing' || this.sim.phase === 'paused')) {
      this.startGame(true);
      return;
    }

    if (this.sim.phase !== 'playing') return;

    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(code)) {
      e.preventDefault();
    }

    const wasHeld = this.keys.has(code);
    this.keys.add(code);

    if (!wasHeld) {
      if (code === 'ControlLeft' || code === 'ControlRight' || code === 'KeyV') {
        this.queuedSlide = true;
      }
      if (code === 'KeyF') {
        this.queuedFlashlightToggle = true;
      }
      if (code === 'KeyE') {
        this.queuedInteract = true;
      }
      if (code === 'KeyQ') {
        this.queuedSkill = true;
      }
      if (code === 'Tab') {
        this.queuedSpectateNext = true;
      }
      if (code === 'Space' || code === 'KeyJ') {
        this.queuedAttack = true;
      }
      if (code === 'Digit0') this.queuedWeapon = 'unarmed';
      if (code === 'Digit1') this.queuedWeapon = 'stun_pistol';
      if (code === 'Digit2') this.queuedWeapon = 'pulse_shotgun';
      if (code === 'Digit3') this.queuedWeapon = 'arc_smg';
      if (code === 'Digit4') this.queuedWeapon = 'cryo_rifle';
      if (code === 'Digit5') this.queuedWeapon = 'combat_blade';
      if (code === 'Digit6') this.queuedWeapon = 'plasma_katana';
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private onMouseDown = (e: MouseEvent): void => {
    if (this.sim.phase !== 'playing') return;
    if (e.target !== this.renderer.domElement) return;
    this.audio.unlock();
    if (e.button === 0) {
      this.queuedAttack = true;
      if (!this.pointerLocked) {
        this.requestPointerLockSafe();
        this.isMouseDragging = true;
        this.lastPointerX = e.clientX;
        this.lastPointerY = e.clientY;
      }
    }
  };

  private onMouseUp = (): void => {
    this.isMouseDragging = false;
  };

  private onMouseMove = (e: MouseEvent): void => {
    if (this.sim.phase !== 'playing') return;
    if (this.sim.player.status === 'dying' || this.sim.player.status === 'eliminated') return;
    let dx = 0;
    let dy = 0;
    if (this.pointerLocked) {
      dx = e.movementX;
      dy = e.movementY;
    } else if (this.isMouseDragging) {
      dx = e.clientX - this.lastPointerX;
      dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
    } else {
      return;
    }
    const sens = 0.0024;
    this.sim.player.yaw = normalizeAngle(this.sim.player.yaw - dx * sens);
    this.sim.player.pitch = THREE.MathUtils.clamp(this.sim.player.pitch - dy * sens, -1.15, 1.15);
  };

  private onWheel = (e: WheelEvent): void => {
    if (this.sim.phase !== 'playing') return;
    const owned = this.sim.player.ownedWeapons;
    if (owned.length === 0) return;
    const cur = owned.indexOf(this.sim.player.activeWeapon);
    const next = (cur + (e.deltaY > 0 ? 1 : -1) + owned.length) % owned.length;
    this.queuedWeapon = owned[next];
  };

  private onPointerLockChange = (): void => {
    this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
    this.emitHud();
  };

  private onBlurOrHide = (): void => {
    this.clearInputs();
  };

  private bindEvents(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('wheel', this.onWheel, { passive: true });
    window.addEventListener('blur', this.onBlurOrHide);
    document.addEventListener('visibilitychange', this.onBlurOrHide);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
  }

  private handleResize(): void {
    const rect = this.container.getBoundingClientRect();
    const w = Math.max(1, rect.width || window.innerWidth);
    const h = Math.max(1, rect.height || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    if (this.composer) this.composer.setSize(w, h);
    this.renderOnce();
  }

  private gatherInput(): InputState {
    const inp = createEmptyInput();
    inp.forward = this.keys.has('KeyW') || this.keys.has('ArrowUp');
    inp.backward = this.keys.has('KeyS') || this.keys.has('ArrowDown');
    inp.left = this.keys.has('KeyA');
    inp.right = this.keys.has('KeyD');
    inp.turnLeft = this.keys.has('ArrowLeft');
    inp.turnRight = this.keys.has('ArrowRight');
    inp.sprint = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    inp.escapeHeld = this.keys.has('KeyC');
    inp.interactHeld = this.keys.has('KeyE');
    inp.lookBackHeld = this.keys.has('KeyR') && !this.keys.has('ShiftLeft');
    inp.slidePressed = this.queuedSlide;
    inp.attackPressed = this.queuedAttack;
    inp.interactPressed = this.queuedInteract;
    inp.skillPressed = this.queuedSkill;
    inp.flashlightTogglePressed = this.queuedFlashlightToggle;
    inp.spectateNextPressed = this.queuedSpectateNext;
    inp.weaponSwitch = this.queuedWeapon;

    this.queuedSlide = false;
    this.queuedAttack = false;
    this.queuedInteract = false;
    this.queuedSkill = false;
    this.queuedFlashlightToggle = false;
    this.queuedSpectateNext = false;
    this.queuedWeapon = null;

    return inp;
  }

  private processVisualEvents(): void {
    for (let i = 0; i < this.sim.events.length; i++) {
      const ev = this.sim.events[i];
      if (ev.type === 'gunshot') {
        const isLocal =
          Math.hypot((ev.x ?? 0) - this.sim.player.x, (ev.z ?? 0) - this.sim.player.z) < 0.8;
        if (isLocal) {
          this.muzzleFlashTimer = ev.weapon === 'pulse_shotgun' ? 0.085 : 0.055;
        }
        const flashHex = ev.weapon === 'cryo_rifle' ? 0x7dd3fc : 0xffc864;
        this.spawnBurst(ev.x ?? this.sim.player.x, 1.45, ev.z ?? this.sim.player.z, 10, flashHex, 4.4, 5.0, 0.9);
      } else if (ev.type === 'skill_activate') {
        if (ev.classId === 'recon' || ev.classId === 'hacker') {
          this.sonarWave.active = true;
          this.sonarWave.radius = 1.0;
          this.sonarWave.mesh.position.set(this.sim.player.x, 0.25, this.sim.player.z);
          this.sonarWave.mesh.scale.set(1, 1, 1);
          this.sonarWave.mesh.visible = true;
          this.sonarWave.mat.color.setHex(ev.classId === 'hacker' ? 0xa78bfa : 0x38bdf8);
          this.sonarWave.mat.opacity = 0.9;
        }
        const burstHex =
          ev.classId === 'medic'
            ? 0x10b981
            : ev.classId === 'vanguard'
              ? 0xef4444
              : ev.classId === 'hacker'
                ? 0xa78bfa
                : 0x38bdf8;
        const fwdX = -Math.sin(this.sim.player.yaw);
        const fwdZ = -Math.cos(this.sim.player.yaw);
        this.spawnBurst(
          this.sim.player.x + fwdX * 2.2,
          0.35,
          this.sim.player.z + fwdZ * 2.2,
          14,
          burstHex,
          4.2,
          2.6,
          0.55,
        );
      } else if (ev.type === 'monster_hit' || ev.type === 'monster_stun') {
        this.spawnBurst(ev.x ?? 0, 1.8, ev.z ?? 0, 18, 0xdc2626, 4.2, 8.5, 1.3);
      } else if (ev.type === 'monster_parry') {
        this.spawnBurst(ev.x ?? 0, 1.7, ev.z ?? 0, 26, 0x38bdf8, 6.2, 6.0, 1.2);
      } else if (ev.type === 'phantom_blink') {
        this.spawnBurst(ev.x ?? 0, 1.5, ev.z ?? 0, 22, 0xa855f7, 4.6, 1.5, 1.2);
      } else if (ev.type === 'banshee_shriek') {
        this.spawnBurst(ev.x ?? 0, 1.8, ev.z ?? 0, 24, 0xe879f9, 6.5, 1.2, 1.25);
      } else if (ev.type === 'mimic_reveal') {
        this.spawnBurst(ev.x ?? 0, 1.2, ev.z ?? 0, 28, 0xf43f5e, 5.8, 7.0, 1.3);
      } else if (ev.type === 'player_eliminated') {
        // Dramatic neon shatter particle burst on elimination!
        const fwdX = -Math.sin(this.sim.player.yaw);
        const fwdZ = -Math.cos(this.sim.player.yaw);
        this.spawnBurst(
          this.sim.player.x + fwdX * 1.4,
          0.9,
          this.sim.player.z + fwdZ * 1.4,
          36,
          0xff1e44,
          5.2,
          4.5,
          1.15,
        );
      } else if (ev.type === 'cutscene_crush') {
        // Massive metallic spark + dust burst when blast door crushes pursuing Overdrive monsters!
        this.spawnBurst(ev.x ?? 0, 1.2, ev.z ?? 0, 52, 0xf59e0b, 8.5, 9.5, 1.5);
        this.spawnBurst(ev.x ?? 0, 0.8, ev.z ?? 0, 32, 0xdc2626, 6.5, 8.0, 1.4);
      } else if (ev.type === 'barricade_trigger') {
        const nearest = this.sim.barricades.find(
          (b) => Math.hypot(b.x - (ev.x ?? 0), b.z - (ev.z ?? 0)) < 1,
        );
        if (nearest) this.network.broadcastAction('barricade', nearest.id);
      } else if (ev.type === 'barricade_smash' || ev.type === 'barricade_break') {
        this.spawnBurst(ev.x ?? 0, 1.8, ev.z ?? 0, ev.type === 'barricade_break' ? 28 : 12, 0xf59e0b, 4.8, 9.5, 1.3);
      } else if (ev.type === 'trap_snap' || ev.type === 'trap_monster_snap') {
        this.spawnBurst(ev.x ?? 0, 0.35, ev.z ?? 0, 20, 0xef4444, 3.8, 8.0, 1.1);
      } else if (ev.type === 'supply_pickup') {
        this.spawnBurst(ev.x ?? 0, 0.6, ev.z ?? 0, 14, 0x22d3ee, 2.8, 2.0, 1.0);
      } else if (ev.type === 'breaker_activate') {
        this.spawnBurst(ev.x ?? 0, 1.5, ev.z ?? 0, 18, 0x10b981, 3.6, 4.0, 1.15);
        const nearest = this.sim.breakers.find(
          (b) => Math.hypot(b.x - (ev.x ?? 0), b.z - (ev.z ?? 0)) < 1,
        );
        if (nearest) this.network.broadcastAction('breaker', nearest.id);
      } else if (ev.type === 'player_revived') {
        this.spawnBurst(ev.x ?? 0, 1.0, ev.z ?? 0, 24, 0x10b981, 3.4, 2.0, 1.1);
      } else if (ev.type === 'victory' || ev.type === 'defeat') {
        this.audio.setActive(false);
        this.exitPointerLockSafe();
        this.syncBodyState();
        this.emitHud();
      }
    }
  }

  private syncWorldEntitiesVisuals(elapsed: number, dt = 0.016): void {
    // 1. Flickering emergency lights
    for (const em of this.emergencyLights) {
      const flicker = Math.sin(elapsed * 13 + em.phase) * Math.sin(elapsed * 29 + em.phase);
      em.light.intensity = flicker > -0.35 ? em.baseIntensity : em.baseIntensity * 0.22;
    }

    if (this.waterMesh) {
      this.waterMesh.position.y = 0.075 + Math.sin(elapsed * 2.2) * 0.012;
    }

    // 2. Expanding 3D Sonar / EMP Wave
    if (this.sonarWave.active) {
      this.sonarWave.radius += dt * 26;
      const s = this.sonarWave.radius;
      this.sonarWave.mesh.scale.set(s, s, 1);
      const fade = Math.max(0, 1 - s / 36);
      this.sonarWave.mat.opacity = fade * 0.85;
      if (fade <= 0.01) {
        this.sonarWave.active = false;
        this.sonarWave.mesh.visible = false;
      }
    }

    // 3. Multi-Monster Swarm Rigs
    const sonarActive = this.sim.player.sonarTimer > 0;
    for (const m of this.sim.monsters) {
      const rig = this.monsterRigs.get(m.id);
      if (rig) animateMonsterRig(rig, m, elapsed, sonarActive);
    }

    // 4. Squad Teammates & Bots (prevent near-plane camera clipping!)
    this.ensureSquadRigs();
    for (const mate of this.sim.squad) {
      const rig = this.squadRigs.get(mate.id);
      if (!rig) continue;
      animateTeammateRig(rig, mate, elapsed);
      if (this.sim.phase === 'playing' && this.sim.player.status === 'alive') {
        const camDist = Math.hypot(mate.x - this.camera.position.x, mate.z - this.camera.position.z);
        if (camDist < 0.95) {
          rig.root.visible = false;
        }
      }
    }

    // 5. Barricades
    for (let i = 0; i < this.sim.barricades.length; i++) {
      const b = this.sim.barricades[i];
      const v = this.barricadeVisuals[i];
      if (!v) continue;
      if (b.state === 'broken') {
        v.movingPart.visible = false;
        v.statusLightMat.color.setHex(0xef4444);
        v.statusLightMat.emissive.setHex(0xef4444);
      } else {
        v.movingPart.visible = true;
        if (b.kind === 'blast_door') {
          v.movingPart.position.y = THREE.MathUtils.lerp(3.85, 0, b.progress);
        } else {
          v.movingPart.rotation.z = -b.progress * (Math.PI * 0.49);
        }
        const col = b.state === 'open' ? 0x22d3ee : 0xf59e0b;
        v.statusLightMat.color.setHex(col);
        v.statusLightMat.emissive.setHex(col);
      }
    }

    // 6. Traps (Dynamically spawn visual if Weaver deployed new mines!)
    if (this.materials && this.trapVisuals.length < this.sim.traps.length) {
      for (let i = this.trapVisuals.length; i < this.sim.traps.length; i++) {
        const vis = buildTrapVisual(this.sim.traps[i], this.materials.darkSteelMat);
        this.trapVisuals.push(vis);
        this.worldRoot.add(vis.group);
      }
    }
    for (let i = 0; i < this.sim.traps.length; i++) {
      const tr = this.sim.traps[i];
      const v = this.trapVisuals[i];
      if (!v) continue;
      const blink = tr.armed ? 2.8 + Math.sin(elapsed * 9 + i) * 1.4 : 0.15;
      v.ledMat.emissiveIntensity = tr.triggered ? 5.5 : sonarActive ? 5.2 : blink;
      if (v.jawL && v.jawR) {
        const snapAngle = tr.triggered ? 1.12 : 0.08;
        v.jawL.rotation.x = Math.PI / 2 - snapAngle;
        v.jawR.rotation.x = Math.PI / 2 + snapAngle;
      }
      if (v.beamGroup) v.beamGroup.visible = tr.armed;
    }

    // 7. Supplies & Lootable Weapons
    for (let i = 0; i < this.sim.supplies.length; i++) {
      const s = this.sim.supplies[i];
      const v = this.supplyVisuals[i];
      if (!v) continue;
      v.group.visible = !s.collected;
      if (!s.collected) {
        v.bobGroup.position.y = 0.52 + Math.sin(elapsed * 3.1 + i * 1.3) * 0.1;
        v.bobGroup.rotation.y = elapsed * 1.45 + i;
      }
    }

    // 8. Energy Nodes
    for (let i = 0; i < this.sim.breakers.length; i++) {
      const br = this.sim.breakers[i];
      const v = this.breakerVisuals[i];
      if (!v) continue;
      const hex = br.activated ? 0x10b981 : 0xf59e0b;
      v.tubeMat.color.setHex(hex);
      v.tubeMat.emissive.setHex(hex);
      v.tubeMat.emissiveIntensity = br.activated ? 3.5 : 1.6 + Math.sin(elapsed * 6) * 0.8;
      v.lever.rotation.x = br.activated ? 0.65 : -0.55;
    }

    // 9. Outdoor Extraction Runway, Heavy Blast Gate, Crushing Containment Door & Rescue Helicopter!
    const hv = this.helipadVisual;
    if (hv) {
      const extHex = this.sim.extractionUnlocked ? 0x10b981 : 0xef4444;
      hv.gateBeaconMat.color.setHex(extHex);
      hv.gateBeaconMat.emissive.setHex(extHex);
      hv.gateFieldMat.color.setHex(extHex);
      hv.gateFieldMat.opacity = this.sim.extractionUnlocked ? 0.06 : 0.24;
      hv.gateLight.color.setHex(extHex);

      // Lift heavy Blast Gate door open smoothly when all nodes complete
      const targetOpen = this.sim.extractionUnlocked ? 1 : 0;
      this.gateOpenAnim += (targetOpen - this.gateOpenAnim) * Math.min(1, dt * 3.2);
      hv.gateDoorMesh.position.y = THREE.MathUtils.lerp(2.3, 6.8, this.gateOpenAnim);

      // Emergency Runway Strobes flash intense red during OVERDRIVE
      const strobeRed = this.sim.extractionUnlocked && Math.sin(elapsed * 16) > 0;
      hv.strobeMat.color.setHex(strobeRed ? 0xff1e1e : 0xf59e0b);
      hv.strobeMat.emissive.setHex(strobeRed ? 0xff1e1e : 0xf59e0b);
      hv.strobeMat.emissiveIntensity = this.sim.extractionUnlocked ? 5.2 : 2.2;

      // Massive Containment Blast Door slams down in slow-motion during Cutscene!
      hv.crushDoorMesh.position.y = THREE.MathUtils.lerp(6.8, 2.35, this.sim.cutscene.doorSlamProgress);

      // Rescue Helicopter spinning main + tail rotors & dynamic liftoff!
      const rotorSpeed = this.sim.extractionUnlocked || this.sim.cutscene.active ? 26 : 14;
      hv.mainRotor.rotation.y += dt * rotorSpeed;
      hv.tailRotor.rotation.x += dt * rotorSpeed * 1.4;
      hv.helicopterGroup.position.y = 0.1 + this.sim.cutscene.helicopterAltitude;
      hv.helicopterGroup.rotation.x = this.sim.cutscene.helicopterPitch;
    }
  }

  private syncCameraAndVisuals(dt: number): void {
    const { player } = this.sim;

    // 1. Title Screen Hero Showcase
    if (this.sim.phase === 'title') {
      this.titleClock += dt;
      this.weapons.container.visible = false;
      this.flashlight.intensity = 7.8;

      const t = this.titleClock;
      this.camera.position.set(
        -1.6 + Math.sin(t * 0.35) * 0.6,
        2.0 + Math.sin(t * 0.6) * 0.08,
        6.2 + Math.cos(t * 0.25) * 0.7,
      );

      if (this.sim.monsters[0]) {
        const m0 = this.sim.monsters[0];
        m0.gaitCycle += dt * 3.8;
        m0.x = 1.85 + Math.sin(t * 0.5) * 0.5;
        m0.z = -0.3 + Math.cos(t * 0.4) * 0.4;
        m0.yaw = -0.35 + Math.sin(t * 0.5) * 0.2;
        m0.behavior = 'CHARGING';
      }
      this.camera.lookAt(0.65, 1.85, -1.6);
      this.syncWorldEntitiesVisuals(t, dt);
      return;
    }

    // 2. Real-Time 3D Helicopter Extraction Cutscene Camera Choreography!
    if (this.sim.phase === 'extracting') {
      this.weapons.container.visible = false;
      this.flashlight.intensity = 4.0;
      const c = this.sim.cutscene;
      const hp = this.sim.map.helipad;

      const shake = this.sim.trauma * this.sim.trauma * 0.35;
      const sx = (Math.random() - 0.5) * shake;
      const sy = (Math.random() - 0.5) * shake;

      if (c.elapsed < 1.85) {
        // Dramatic slow-mo angle facing south toward the Containment Blast Door crushing charging monsters!
        this.camera.position.set(hp.helipadX + 2.4 + sx, 2.15 + sy, hp.crushDoorZ - 5.2);
        this.camera.lookAt(hp.helipadX, 1.65, hp.crushDoorZ + 0.9);
      } else {
        // Sweeping cinematic pullback tracking the Rescue Helicopter lifting off from the Helipad!
        const liftT = Math.min(1, (c.elapsed - 1.85) / 2.95);
        this.camera.position.set(
          hp.helipadX + 8.5 + liftT * 4.5 + sx,
          3.4 + liftT * 5.2 + sy,
          hp.helipadZ + 11.5 - liftT * 2.5,
        );
        this.camera.lookAt(hp.helipadX, 2.2 + c.helicopterAltitude, hp.helipadZ);
      }

      this.syncWorldEntitiesVisuals(this.sim.elapsed + c.elapsed, dt);
      return;
    }

    // 3. Spectate Camera Mode when player is eliminated while squadmates survive
    if (player.status === 'eliminated') {
      const living = this.sim.squad.filter((m) => m.status === 'alive' || m.status === 'downed');
      if (living.length > 0) {
        const target = living[player.spectateIndex % living.length];
        this.weapons.container.visible = false;
        this.flashlight.intensity = 5.0;
        const backX = Math.sin(target.yaw) * 3.2;
        const backZ = Math.cos(target.yaw) * 3.2;
        this.camera.position.set(target.x + backX, 2.35, target.z + backZ);
        this.camera.lookAt(target.x - backX * 0.6, 1.45, target.z - backZ * 0.6);
        this.syncWorldEntitiesVisuals(this.sim.elapsed, dt);
        return;
      }
    }

    // 4. First-Person Tactical Camera (with Flashlight Battery, Quick-Look Back [R], Death Tumble)
    this.weapons.container.visible = player.status === 'alive';

    // Tactical Flashlight intensity & low-battery flicker
    if (!player.flashlightOn || player.flashlightBattery <= 0) {
      this.flashlight.intensity = 0;
    } else if (player.flashlightBattery < 18) {
      const flicker = Math.sin(this.sim.elapsed * 38) > -0.25 ? 1 : 0.2;
      this.flashlight.intensity = 6.2 * flicker;
    } else {
      this.flashlight.intensity = player.status === 'downed' ? 5.0 : 9.8;
    }

    const speedMag = Math.hypot(player.vx, player.vz);
    const bobAmp =
      player.isSliding || player.trappedById || player.status !== 'alive'
        ? 0
        : Math.min(1, speedMag / 7) * (player.isSprinting ? 0.085 : 0.042);
    const bobY = Math.sin(player.headBobDist * 2.8) * bobAmp;
    const bobX = Math.cos(player.headBobDist * 1.4) * bobAmp * 0.55;

    const shakeAmt = this.sim.trauma * this.sim.trauma;
    const shakeX = (Math.random() - 0.5) * shakeAmt * 0.28;
    const shakeY = (Math.random() - 0.5) * shakeAmt * 0.28;
    const shakeRoll = (Math.random() - 0.5) * shakeAmt * 0.18;

    const targetFov = player.isSliding
      ? 92
      : player.isSprinting
        ? player.adrenalineTimer > 0
          ? 91
          : 86
        : player.trappedById
          ? 70
          : 76;
    this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 9, dt);
    this.camera.updateProjectionMatrix();

    // Quick-Look Back [R]: smooth 180-degree rear check without interrupting sprint direction!
    const lookBackOffset = player.lookBackBlend * Math.PI;

    this.camera.position.set(
      player.x + bobX + shakeX,
      player.cameraHeight + bobY + shakeY,
      player.z,
    );
    this.camera.rotation.set(
      player.pitch + shakeY * 0.45,
      player.yaw + lookBackOffset + shakeX * 0.3,
      player.cameraTilt + shakeRoll,
    );

    const allWeapons: WeaponId[] = ['unarmed', ...WEAPON_SLOT_ORDER];
    for (const key of allWeapons) {
      this.weapons.groups[key].visible = player.activeWeapon === key;
    }

    const animNorm =
      player.attackAnimDuration > 0 ? player.attackAnimTimer / player.attackAnimDuration : 0;
    const isMelee = WEAPONS[player.activeWeapon].isMelee;

    if (isMelee) {
      const slashSwing = Math.sin(animNorm * Math.PI);
      this.weapons.container.position.set(
        0.28 - slashSwing * 0.36 + bobX * 0.5,
        -0.24 - slashSwing * 0.08 + bobY * 0.5,
        -0.22 - slashSwing * 0.2,
      );
      this.weapons.container.rotation.set(
        -slashSwing * 0.85,
        slashSwing * 1.15,
        slashSwing * 0.9,
      );
    } else {
      const kick = animNorm * animNorm;
      this.weapons.container.position.set(
        0.26 + bobX * 0.45,
        -0.24 + bobY * 0.45 + kick * 0.04,
        -0.2 + kick * 0.14,
      );
      this.weapons.container.rotation.set(kick * 0.36, 0, player.isSliding ? -0.18 : 0);
    }

    if (this.muzzleFlashTimer > 0) {
      this.muzzleFlashTimer -= dt;
      this.weapons.muzzleFlash.visible = true;
      this.weapons.muzzleFlash.rotation.z = Math.random() * Math.PI;
      this.weapons.muzzleLight.intensity = 12;
    } else {
      this.weapons.muzzleFlash.visible = false;
      this.weapons.muzzleLight.intensity = 0;
    }

    this.syncWorldEntitiesVisuals(this.sim.elapsed, dt);

    if (this.postPass) {
      let nearestDist = 99;
      for (const m of this.sim.monsters) {
        if (m.disguised || m.behavior === 'CRUSHED') continue;
        nearestDist = Math.min(nearestDist, Math.hypot(m.x - player.x, m.z - player.z));
      }
      const threat = Math.max(0, Math.min(1, 1 - (nearestDist - 2.2) / 18));
      const glitch =
        player.status === 'dying'
          ? 1.0
          : Math.min(1, player.phantomGlitchTimer * 1.1);

      this.postPass.uniforms.aberration.value =
        0.0018 + threat * threat * 0.016 + (player.trappedById || player.status === 'downed' ? 0.01 : 0);
      this.postPass.uniforms.motionBlur.value = player.isSliding ? 1.0 : player.isSprinting ? 0.55 : 0.0;
      this.postPass.uniforms.hurtTint.value = Math.max(
        this.sim.hurtFlash,
        threat * 0.45,
        player.status === 'dying' ? 0.95 : player.trappedById || player.status === 'downed' ? 0.55 : 0,
      );
      this.postPass.uniforms.vignetteDarkness.value =
        0.58 + threat * 0.35 + (player.status === 'dying' ? 0.45 : player.trappedById ? 0.28 : 0);
      this.postPass.uniforms.glitchStrength.value = glitch;
      this.postPass.uniforms.time.value = this.sim.elapsed;
    }
  }

  private emitHud(): void {
    const net = this.network.getInfo();
    this.onHudUpdate(
      buildHudSnapshot(this.sim, this.pointerLocked, {
        roomCode: net.roomCode,
        peerCount: net.peerCount,
        networkStatus: net.networkStatus,
      }),
    );
  }

  private tick = (): void => {
    if (this.disposed) return;

    const now = performance.now();
    const rawDt = Math.min((now - this.lastTimeMs) / 1000, 0.05);
    this.lastTimeMs = now;

    if (this.sim.phase === 'playing' || this.sim.phase === 'extracting') {
      const input = this.sim.phase === 'playing' ? this.gatherInput() : createEmptyInput();
      stepSimulation(this.sim, input, rawDt);
      this.processVisualEvents();
      this.network.tickSync(rawDt, this.sim);

      let nearestDist = 99;
      for (const m of this.sim.monsters) {
        if (m.disguised || m.behavior === 'CRUSHED') continue;
        nearestDist = Math.min(nearestDist, Math.hypot(m.x - this.sim.player.x, m.z - this.sim.player.z));
      }
      const threat = Math.max(0, Math.min(1, 1 - (nearestDist - 2.2) / 18));

      this.audio.triggerEvents(
        this.sim.events,
        this.sim.player.x,
        this.sim.player.z,
        this.sim.player.yaw,
      );
      this.audio.update(
        rawDt,
        threat,
        this.sim.player.trappedById !== null || this.sim.player.status === 'downed',
        this.sim.player.stamina / this.sim.player.maxStamina,
        this.sim.extractionUnlocked && this.sim.phase === 'playing',
      );
    }

    this.syncCameraAndVisuals(rawDt);
    this.updateParticles(rawDt);
    this.renderOnce();

    this.hudEmitTimer += rawDt;
    if (this.hudEmitTimer >= 0.08) {
      this.hudEmitTimer = 0;
      this.emitHud();
    }

    this.scheduleNextFrame();
  };

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.frameId = window.setTimeout(cb, 90);
    }
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.resizeObserver.disconnect();
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('wheel', this.onWheel);
    window.removeEventListener('blur', this.onBlurOrHide);
    document.removeEventListener('visibilitychange', this.onBlurOrHide);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    this.exitPointerLockSafe();
    this.network.dispose();
    this.audio.dispose();
    this.disposeWorldRoot();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
