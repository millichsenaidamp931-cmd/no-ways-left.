import Peer, { type DataConnection } from 'peerjs';
import type {
  CharacterClassId,
  LifeStatus,
  MapThemeId,
  MonsterBehaviorState,
  WeaponId,
  WorldSimState,
} from './types';

export interface LobbyPeerMember {
  peerId: string;
  name: string;
  classId: CharacterClassId;
  colorHex: number;
  isHost: boolean;
}

export interface RemotePosePacket {
  type: 'pose';
  peerId: string;
  name: string;
  classId: CharacterClassId;
  x: number;
  z: number;
  yaw: number;
  hp: number;
  maxHp: number;
  status: LifeStatus;
  activeWeapon: WeaponId;
  isSprinting: boolean;
  flashlightOn: boolean;
}

export interface HostWorldSyncPacket {
  type: 'world_sync';
  monsters: Array<{
    id: string;
    x: number;
    z: number;
    yaw: number;
    behavior: MonsterBehaviorState;
    disguised: boolean;
    overdrive: boolean;
  }>;
  breakers: Array<{ id: string; activated: boolean }>;
  barricades: Array<{ id: string; state: string; progress: number; hp: number }>;
  extractionUnlocked: boolean;
  cutsceneActive: boolean;
}

export interface LobbyRosterPacket {
  type: 'roster';
  members: LobbyPeerMember[];
  seed: number;
  themeId: MapThemeId | 'random';
}

export interface MatchStartPacket {
  type: 'start_match';
  seed: number;
  stage: number;
  themeId: MapThemeId;
  members: LobbyPeerMember[];
}

export interface PeerActionPacket {
  type: 'action';
  action: 'breaker' | 'barricade' | 'revive_tick' | 'skill';
  targetId?: string;
  peerId: string;
}

export type NetPacket =
  | RemotePosePacket
  | HostWorldSyncPacket
  | LobbyRosterPacket
  | MatchStartPacket
  | PeerActionPacket
  | { type: 'hello'; name: string; classId: CharacterClassId };

export interface PeerNetworkCallbacks {
  onStatusChange: (status: string, roomCode: string, peerCount: number, members: LobbyPeerMember[]) => void;
  onRemoteStart: (seed: number, stage: number, themeId: MapThemeId, members: LobbyPeerMember[]) => void;
  onRemotePose: (pkt: RemotePosePacket) => void;
  onHostWorldSync: (pkt: HostWorldSyncPacket) => void;
  onRemoteAction: (pkt: PeerActionPacket) => void;
}

const ROOM_PREFIX = 'SECTOR0-';
const PEER_COLORS = [0x38bdf8, 0x10b981, 0xf59e0b, 0xe879f9];

export function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 4; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

/**
 * Real PeerJS WebRTC P2P Co-op Room Manager (up to 4 players).
 * Syncs player avatars, flashlights, barricades, multi-monster swarms, and helicopter extraction.
 */
export class PeerCoopNetwork {
  private peer: Peer | null = null;
  private connections = new Map<string, DataConnection>();
  private members: LobbyPeerMember[] = [];
  private isHost = false;
  private roomCode = '';
  private status = 'Offline / Local Squad';
  private localName = 'OPERATIVE';
  private localClass: CharacterClassId = 'runner';
  private callbacks: PeerNetworkCallbacks;
  private syncTimer = 0;

  constructor(callbacks: PeerNetworkCallbacks) {
    this.callbacks = callbacks;
  }

  public getInfo(): { roomCode: string; peerCount: number; networkStatus: string; isHost: boolean } {
    return {
      roomCode: this.roomCode,
      peerCount: this.connections.size,
      networkStatus: this.status,
      isHost: this.isHost,
    };
  }

  public getMembers(): LobbyPeerMember[] {
    return this.members;
  }

  public updateLocalIdentity(name: string, classId: CharacterClassId): void {
    this.localName = name || 'OPERATIVE';
    this.localClass = classId;
    if (this.peer?.id) {
      const me = this.members.find((m) => m.peerId === this.peer?.id);
      if (me) {
        me.name = this.localName;
        me.classId = this.localClass;
      }
      if (this.isHost) {
        this.broadcast({ type: 'roster', members: this.members, seed: 0, themeId: 'random' });
      } else {
        this.broadcast({ type: 'hello', name: this.localName, classId: this.localClass });
      }
      this.emitStatus();
    }
  }

  public hostRoom(name: string, classId: CharacterClassId): string {
    this.disconnect();
    this.isHost = true;
    this.localName = name || 'HOST-01';
    this.localClass = classId;
    this.roomCode = generateRoomCode();
    this.status = `Opening room ${this.roomCode}...`;
    this.emitStatus();

    try {
      const peerId = `${ROOM_PREFIX}${this.roomCode}`;
      const peer = new Peer(peerId, { debug: 0 });
      this.peer = peer;

      peer.on('open', (id) => {
        this.status = `Hosting ${this.roomCode} (WebRTC Ready)`;
        this.members = [
          {
            peerId: id,
            name: this.localName,
            classId: this.localClass,
            colorHex: PEER_COLORS[0],
            isHost: true,
          },
        ];
        this.emitStatus();
      });

      peer.on('connection', (conn) => {
        if (this.connections.size >= 3) {
          conn.close();
          return;
        }
        this.attachConnection(conn);
      });

      peer.on('error', (err) => {
        this.status = `P2P Offline (${err.type || 'signaling unavailable'}) — AI Bots active`;
        this.emitStatus();
      });
    } catch {
      this.status = 'WebRTC unavailable — AI Bots active';
      this.emitStatus();
    }

    return this.roomCode;
  }

  public joinRoom(code: string, name: string, classId: CharacterClassId): void {
    const clean = code.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (clean.length < 3) {
      this.status = 'Enter a valid 4-character Room Code';
      this.emitStatus();
      return;
    }

    this.disconnect();
    this.isHost = false;
    this.localName = name || 'GUEST-02';
    this.localClass = classId;
    this.roomCode = clean;
    this.status = `Connecting to ${clean}...`;
    this.emitStatus();

    try {
      const peer = new Peer({ debug: 0 });
      this.peer = peer;

      peer.on('open', () => {
        const hostId = `${ROOM_PREFIX}${clean}`;
        const conn = peer.connect(hostId, { reliable: false });
        this.attachConnection(conn);
      });

      peer.on('error', (err) => {
        this.status = `Room ${clean} unreachable (${err.type || 'offline'})`;
        this.emitStatus();
      });
    } catch {
      this.status = 'WebRTC join failed — try Solo + AI Bots';
      this.emitStatus();
    }
  }

  private attachConnection(conn: DataConnection): void {
    conn.on('open', () => {
      this.connections.set(conn.peer, conn);
      if (this.isHost) {
        this.status = `Hosting ${this.roomCode} (${this.connections.size + 1}/4)`;
      } else {
        this.status = `Connected to Room ${this.roomCode}`;
        conn.send({ type: 'hello', name: this.localName, classId: this.localClass } satisfies NetPacket);
      }
      this.emitStatus();
    });

    conn.on('data', (raw) => {
      const pkt = raw as NetPacket;
      if (!pkt || typeof pkt !== 'object') return;

      if (pkt.type === 'hello' && this.isHost) {
        const existing = this.members.find((m) => m.peerId === conn.peer);
        if (existing) {
          existing.name = pkt.name;
          existing.classId = pkt.classId;
        } else if (this.members.length < 4) {
          this.members.push({
            peerId: conn.peer,
            name: pkt.name,
            classId: pkt.classId,
            colorHex: PEER_COLORS[this.members.length % PEER_COLORS.length],
            isHost: false,
          });
        }
        this.broadcast({ type: 'roster', members: this.members, seed: 0, themeId: 'random' });
        this.emitStatus();
      } else if (pkt.type === 'roster' && !this.isHost) {
        this.members = pkt.members;
        this.emitStatus();
      } else if (pkt.type === 'start_match' && !this.isHost) {
        this.members = pkt.members;
        this.callbacks.onRemoteStart(pkt.seed, pkt.stage, pkt.themeId, pkt.members);
      } else if (pkt.type === 'pose') {
        this.callbacks.onRemotePose(pkt);
      } else if (pkt.type === 'world_sync' && !this.isHost) {
        this.callbacks.onHostWorldSync(pkt);
      } else if (pkt.type === 'action') {
        this.callbacks.onRemoteAction(pkt);
      }
    });

    conn.on('close', () => {
      this.connections.delete(conn.peer);
      this.members = this.members.filter((m) => m.peerId !== conn.peer);
      if (this.isHost) {
        this.status = `Hosting ${this.roomCode} (${this.connections.size + 1}/4)`;
        this.broadcast({ type: 'roster', members: this.members, seed: 0, themeId: 'random' });
      } else {
        this.status = 'Disconnected from host';
      }
      this.emitStatus();
    });
  }

  public broadcastMatchStart(seed: number, stage: number, themeId: MapThemeId): void {
    if (!this.isHost || this.connections.size === 0) return;
    this.broadcast({
      type: 'start_match',
      seed,
      stage,
      themeId,
      members: this.members,
    });
  }

  public broadcastAction(action: PeerActionPacket['action'], targetId?: string): void {
    if (this.connections.size === 0 || !this.peer?.id) return;
    this.broadcast({
      type: 'action',
      action,
      targetId,
      peerId: this.peer.id,
    });
  }

  public tickSync(dt: number, sim: WorldSimState): void {
    if (this.connections.size === 0 || !this.peer?.id) return;
    this.syncTimer += dt;
    if (this.syncTimer < 0.06) return;
    this.syncTimer = 0;

    const p = sim.player;
    this.broadcast({
      type: 'pose',
      peerId: this.peer.id,
      name: p.name,
      classId: p.classId,
      x: p.x,
      z: p.z,
      yaw: p.yaw,
      hp: p.hp,
      maxHp: p.maxHp,
      status: p.status,
      activeWeapon: p.activeWeapon,
      isSprinting: p.isSprinting,
      flashlightOn: p.status === 'alive' && p.flashlightOn,
    });

    if (this.isHost) {
      this.broadcast({
        type: 'world_sync',
        monsters: sim.monsters.map((m) => ({
          id: m.id,
          x: m.x,
          z: m.z,
          yaw: m.yaw,
          behavior: m.behavior,
          disguised: m.disguised,
          overdrive: m.overdrive,
        })),
        breakers: sim.breakers.map((b) => ({ id: b.id, activated: b.activated })),
        barricades: sim.barricades.map((b) => ({
          id: b.id,
          state: b.state,
          progress: b.progress,
          hp: b.hp,
        })),
        extractionUnlocked: sim.extractionUnlocked,
        cutsceneActive: sim.cutscene.active,
      });
    }
  }

  private broadcast(pkt: NetPacket): void {
    for (const conn of this.connections.values()) {
      if (conn.open) {
        try {
          conn.send(pkt);
        } catch {
          // ignore
        }
      }
    }
  }

  private emitStatus(): void {
    this.callbacks.onStatusChange(this.status, this.roomCode, this.connections.size, [...this.members]);
  }

  public disconnect(): void {
    for (const conn of this.connections.values()) {
      try {
        conn.close();
      } catch {
        // ignore
      }
    }
    this.connections.clear();
    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {
        // ignore
      }
      this.peer = null;
    }
    this.members = [];
    this.roomCode = '';
    this.isHost = false;
    this.status = 'Offline / Local Squad';
    this.emitStatus();
  }

  public dispose(): void {
    this.disconnect();
  }
}
