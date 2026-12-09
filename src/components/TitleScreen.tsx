import { useState } from 'react';
import {
  Bot,
  Coins,
  Dices,
  Lock,
  Play,
  Radio,
  Shield,
  ShoppingBag,
  Users,
  Wifi,
} from 'lucide-react';
import { CHARACTER_CLASS_LIST, CHARACTER_CLASSES } from '../game/classes';
import type { NetworkUiState } from '../game/engine';
import { isClassUnlocked } from '../game/progression';
import { MAP_THEME_LIST } from '../game/themes';
import type { CharacterClassId, LobbyConfig, MapThemeId, ProgressionData } from '../game/types';

interface TitleScreenProps {
  lobby: LobbyConfig;
  progression: ProgressionData;
  network: NetworkUiState;
  shopNotice: string | null;
  onUpdateLobby: (partial: Partial<LobbyConfig>) => void;
  onPurchaseClass: (classId: CharacterClassId) => void;
  onRerollSeed: () => void;
  onHostRoom: () => void;
  onJoinRoom: (code: string) => void;
  onLeaveRoom: () => void;
  onStart: () => void;
}

export function TitleScreen({
  lobby,
  progression,
  network,
  shopNotice,
  onUpdateLobby,
  onPurchaseClass,
  onRerollSeed,
  onHostRoom,
  onJoinRoom,
  onLeaveRoom,
  onStart,
}: TitleScreenProps) {
  const [joinInput, setJoinInput] = useState('');
  const activeClass = CHARACTER_CLASSES[lobby.classId];
  const monsterCountPreview = Math.min(7, 3 + (lobby.stage - 1));

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between p-4 select-none pointer-events-none">
      {/* Main Left-Anchored Lobby & Class Shop Column */}
      <div
        className="w-full max-w-[540px] rounded-xl border border-zinc-700/80 p-3.5 text-zinc-100 shadow-2xl pointer-events-auto"
        style={{ backgroundColor: 'rgba(8, 11, 16, 0.91)' }}
      >
        {/* Top Row: Emblem + Credits Balance + Stage Selector */}
        <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-zinc-800">
          <div className="flex items-center gap-2.5">
            <svg width="36" height="36" viewBox="0 0 40 40" className="shrink-0">
              <polygon
                points="20,2 37,11 37,29 20,38 3,29 3,11"
                fill="#140c10"
                stroke="#ef4444"
                strokeWidth="2.4"
              />
              <path
                d="M12 14 L28 14 L12 26 L28 26"
                fill="none"
                stroke="#f8fafc"
                strokeWidth="2.8"
                strokeLinecap="square"
              />
              <circle cx="20" cy="20" r="3" fill="#22d3ee" />
            </svg>
            <div>
              <h1 className="text-lg font-black tracking-[0.18em] text-white leading-none">
                SECTOR ZERO
              </h1>
              <p className="text-[10px] font-mono uppercase tracking-[0.14em] text-red-400 mt-0.5">
                CO-OP ROGUELIKE SURVIVAL CHASE
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Stage Selector */}
            <div className="flex items-center gap-1 rounded-md border border-zinc-700 bg-zinc-900 px-2 py-1">
              <span className="text-[10px] font-mono uppercase text-zinc-400">STG</span>
              <button
                type="button"
                onClick={() => onUpdateLobby({ stage: Math.max(1, lobby.stage - 1) })}
                className="px-1 text-xs font-bold text-zinc-300 hover:text-white cursor-pointer"
              >
                -
              </button>
              <span className="text-xs font-black text-amber-400 tabular-nums w-3 text-center">
                {lobby.stage}
              </span>
              <button
                type="button"
                onClick={() =>
                  onUpdateLobby({ stage: Math.min(Math.max(5, progression.highestStage), lobby.stage + 1) })
                }
                className="px-1 text-xs font-bold text-zinc-300 hover:text-white cursor-pointer"
              >
                +
              </button>
            </div>

            {/* Persistent Credits Balance */}
            <div
              data-testid="credits-balance"
              className="flex items-center gap-1.5 rounded-md border border-amber-500/50 bg-amber-950/50 px-2.5 py-1"
            >
              <Coins className="w-3.5 h-3.5 text-amber-400" />
              <span className="text-xs font-black font-mono text-amber-300 tabular-nums">
                ${progression.credits.toLocaleString()}
              </span>
            </div>
          </div>
        </div>

        {/* CLASS SHOP (Only Runner is FREE; 5 Classes Unlockable with Credits) */}
        <div className="mt-2.5">
          <div className="flex items-center justify-between mb-1.5">
            <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-zinc-300">
              <ShoppingBag className="w-3.5 h-3.5 text-cyan-400" />
              Class Shop &amp; Operative Loadout
            </span>
            {shopNotice ? (
              <span className="text-[10px] font-mono font-bold text-amber-400">{shopNotice}</span>
            ) : (
              <span className="text-[10px] font-mono text-zinc-400">
                Earn Credits ($) every run to unlock
              </span>
            )}
          </div>

          <div className="grid grid-cols-3 gap-1.5">
            {CHARACTER_CLASS_LIST.map((cls) => {
              const unlocked = isClassUnlocked(progression, cls.id);
              const selected = lobby.classId === cls.id;
              const canAfford = progression.credits >= cls.cost;

              return (
                <button
                  key={cls.id}
                  type="button"
                  data-testid={`class-card-${cls.id}`}
                  onClick={() => {
                    if (unlocked) {
                      onUpdateLobby({ classId: cls.id });
                    } else {
                      onPurchaseClass(cls.id);
                    }
                  }}
                  className={`relative rounded-lg border px-2 py-1.5 text-left transition cursor-pointer ${
                    selected
                      ? 'border-cyan-400 bg-cyan-950/45 text-white'
                      : unlocked
                        ? 'border-zinc-700/90 bg-zinc-900/90 text-zinc-200 hover:border-zinc-500'
                        : canAfford
                          ? 'border-amber-500/70 bg-amber-950/30 text-amber-100 hover:border-amber-400'
                          : 'border-zinc-800 bg-zinc-950/90 text-zinc-500 hover:border-zinc-700'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-extrabold tracking-wide truncate">{cls.name}</span>
                    {unlocked ? (
                      <span
                        className="text-[9px] font-mono font-bold uppercase px-1 py-0.5 rounded"
                        style={{
                          color: cls.accentHex,
                          backgroundColor: 'rgba(15, 23, 42, 0.9)',
                        }}
                      >
                        {cls.cost === 0 ? 'FREE' : 'OWNED'}
                      </span>
                    ) : (
                      <span
                        className={`flex items-center gap-0.5 text-[9px] font-mono font-bold px-1 py-0.5 rounded ${
                          canAfford
                            ? 'bg-amber-500 text-zinc-950'
                            : 'bg-zinc-800 text-zinc-400'
                        }`}
                      >
                        <Lock className="w-2.5 h-2.5" />${cls.cost}
                      </span>
                    )}
                  </div>
                  <div className="text-[9.5px] leading-tight text-zinc-400 mt-0.5 truncate">
                    [Q] {cls.skillName}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Active Class Perk Summary */}
          <div className="mt-1.5 rounded-md border border-zinc-800 bg-zinc-900/80 px-2.5 py-1.5 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[11px] font-bold text-cyan-300 truncate">
                {activeClass.name} — {activeClass.skillName}
              </div>
              <div className="text-[10px] text-zinc-400 truncate">{activeClass.tagline}</div>
            </div>
            <div className="shrink-0 text-right font-mono text-[10px] text-zinc-300">
              <div>HP {activeClass.maxHp}</div>
              {activeClass.maxArmor > 0 && (
                <div className="text-red-400 flex items-center justify-end gap-0.5">
                  <Shield className="w-2.5 h-2.5" />+{activeClass.maxArmor}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* 6 PROCEDURAL MAPS */}
        <div className="mt-2.5">
          <div className="flex items-center justify-between mb-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-300">
              6 Procedural Sectors + Outdoor Helipad
            </span>
            <button
              type="button"
              onClick={onRerollSeed}
              className="flex items-center gap-1 text-[10px] font-mono text-cyan-400 hover:text-cyan-300 cursor-pointer"
            >
              <Dices className="w-3 h-3" />
              SEED #{lobby.seed}
            </button>
          </div>
          <div className="grid grid-cols-4 gap-1">
            <button
              type="button"
              onClick={() => onUpdateLobby({ themeChoice: 'random' })}
              className={`rounded border px-1.5 py-1 text-[10px] font-bold cursor-pointer ${
                lobby.themeChoice === 'random'
                  ? 'border-amber-400 bg-amber-950/50 text-amber-200'
                  : 'border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Random
            </button>
            {MAP_THEME_LIST.map((t) => {
              const active = lobby.themeChoice === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onUpdateLobby({ themeChoice: t.id as MapThemeId })}
                  className={`rounded border px-1.5 py-1 text-[10px] font-bold truncate cursor-pointer ${
                    active
                      ? 'border-cyan-400 bg-cyan-950/50 text-white'
                      : 'border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {t.name.replace('Abandoned ', '').replace('Haunted ', '')}
                </button>
              );
            })}
          </div>
        </div>

        {/* SQUAD MODE: AI BOTS OR PEERJS WEBRTC P2P CO-OP */}
        <div className="mt-2.5 rounded-lg border border-zinc-800 bg-zinc-950/80 p-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => onUpdateLobby({ squadMode: 'bots', botCount: Math.max(1, lobby.botCount) })}
                className={`flex items-center gap-1 rounded px-2 py-1 text-[10px] font-bold cursor-pointer ${
                  lobby.squadMode === 'bots'
                    ? 'bg-cyan-600 text-white'
                    : 'bg-zinc-900 text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Bot className="w-3 h-3" /> AI Squad
              </button>
              <button
                type="button"
                onClick={() => onUpdateLobby({ squadMode: 'solo', botCount: 0 })}
                className={`flex items-center gap-1 rounded px-2 py-1 text-[10px] font-bold cursor-pointer ${
                  lobby.squadMode === 'solo'
                    ? 'bg-red-600 text-white'
                    : 'bg-zinc-900 text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Solo
              </button>
              <button
                type="button"
                onClick={() => {
                  onUpdateLobby({ squadMode: 'host' });
                  onHostRoom();
                }}
                className={`flex items-center gap-1 rounded px-2 py-1 text-[10px] font-bold cursor-pointer ${
                  lobby.squadMode === 'host'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-zinc-900 text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Radio className="w-3 h-3" /> Host P2P
              </button>
            </div>

            {lobby.squadMode === 'bots' && (
              <div className="flex items-center gap-1 text-[10px] font-mono text-zinc-300">
                <Users className="w-3 h-3 text-cyan-400" />
                {[1, 2, 3].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => onUpdateLobby({ botCount: n })}
                    className={`w-5 h-5 rounded text-[10px] font-bold cursor-pointer ${
                      lobby.botCount === n
                        ? 'bg-cyan-500 text-zinc-950'
                        : 'bg-zinc-800 text-zinc-400 hover:text-white'
                    }`}
                  >
                    {n}
                  </button>
                ))}
                <span className="text-zinc-500 ml-0.5">BOTS</span>
              </div>
            )}

            {lobby.squadMode !== 'bots' && (
              <div className="flex items-center gap-1">
                <input
                  type="text"
                  maxLength={6}
                  value={joinInput}
                  onChange={(e) => setJoinInput(e.target.value.toUpperCase())}
                  placeholder="CODE"
                  className="w-16 rounded border border-zinc-700 bg-zinc-900 px-1.5 py-0.5 text-[10px] font-mono uppercase text-white placeholder-zinc-500"
                />
                <button
                  type="button"
                  onClick={() => {
                    onUpdateLobby({ squadMode: 'join' });
                    onJoinRoom(joinInput);
                  }}
                  className="rounded bg-zinc-800 px-2 py-0.5 text-[10px] font-bold text-cyan-300 hover:bg-zinc-700 cursor-pointer"
                >
                  Join
                </button>
                {network.roomCode && (
                  <button
                    type="button"
                    onClick={onLeaveRoom}
                    className="rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] text-red-400 hover:bg-zinc-700 cursor-pointer"
                  >
                    Leave
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="mt-1.5 flex items-center justify-between text-[10px] font-mono text-zinc-400">
            <span className="flex items-center gap-1 truncate">
              <Wifi className="w-3 h-3 text-emerald-400 shrink-0" />
              {network.roomCode ? `ROOM ${network.roomCode} · ${network.status}` : network.status}
            </span>
            <span className="text-red-400 font-bold shrink-0">
              {monsterCountPreview} BUFFED PURSUERS
            </span>
          </div>
        </div>

        {/* DEPLOY BUTTON */}
        <button
          type="button"
          data-start="true"
          onClick={onStart}
          className="mt-3 w-full flex items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-red-600 via-orange-600 to-red-600 hover:from-red-500 hover:to-orange-500 py-2.5 text-sm font-black uppercase tracking-[0.16em] text-white shadow-lg shadow-red-950/60 transition cursor-pointer"
        >
          <Play className="w-4 h-4 fill-current" />
          Deploy Stage {lobby.stage} ({activeClass.name})
        </button>
      </div>

      {/* Bottom Compact Tactical Controls Strip */}
      <div
        className="w-fit rounded-lg border border-zinc-800 px-3 py-1.5 text-[10.5px] font-mono text-zinc-300 pointer-events-auto"
        style={{ backgroundColor: 'rgba(8, 11, 16, 0.86)' }}
      >
        <span className="text-cyan-400 font-bold">WASD</span> Move
        <span className="mx-1.5 text-zinc-600">|</span>
        <span className="text-cyan-400 font-bold">SHIFT</span> Sprint
        <span className="mx-1.5 text-zinc-600">|</span>
        <span className="text-cyan-400 font-bold">CTRL/V</span> Slide
        <span className="mx-1.5 text-zinc-600">|</span>
        <span className="text-amber-400 font-bold">F</span> Flashlight
        <span className="mx-1.5 text-zinc-600">|</span>
        <span className="text-amber-400 font-bold">HOLD R</span> Look Back
        <span className="mx-1.5 text-zinc-600">|</span>
        <span className="text-emerald-400 font-bold">E</span> Interact/Revive
        <span className="mx-1.5 text-zinc-600">|</span>
        <span className="text-red-400 font-bold">HOLD C</span> Escape Trap
        <span className="mx-1.5 text-zinc-600">|</span>
        <span className="text-violet-400 font-bold">Q</span> Skill
        <span className="mx-1.5 text-zinc-600">|</span>
        <span className="text-zinc-200 font-bold">1-6</span> Weapons
      </div>
    </div>
  );
}
