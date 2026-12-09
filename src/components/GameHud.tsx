import {
  AlertTriangle,
  Eye,
  Flashlight,
  Heart,
  Pause,
  Radio,
  Shield,
  Skull,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { WEAPONS, WEAPON_SLOT_ORDER, isFirearm } from '../game/simulation';
import type { HudSnapshot, WeaponId } from '../game/types';

interface GameHudProps {
  hud: HudSnapshot;
  muted: boolean;
  onToggleMute: () => void;
  onPause: () => void;
  onSelectWeapon: (w: WeaponId) => void;
  onTriggerSkill: () => void;
  onToggleFlashlight: () => void;
}

export function GameHud({
  hud,
  muted,
  onToggleMute,
  onPause,
  onSelectWeapon,
  onTriggerSkill,
  onToggleFlashlight,
}: GameHudProps) {
  const isCutscene = hud.phase === 'extracting';
  const hpPct = Math.max(0, Math.min(100, (hud.hp / Math.max(1, hud.maxHp)) * 100));
  const armorPct =
    hud.maxArmor > 0 ? Math.max(0, Math.min(100, (hud.armor / hud.maxArmor) * 100)) : 0;
  const stamPct = Math.max(0, Math.min(100, (hud.stamina / Math.max(1, hud.maxStamina)) * 100));
  const skillReady = hud.skillCooldown <= 0.05;
  const activeSpec = WEAPONS[hud.activeWeapon];

  return (
    <div className="fixed inset-0 z-10 pointer-events-none select-none overflow-hidden">
      {/* Danger / Hurt Crimson Vignette */}
      {(hud.hurtFlash > 0.02 || hud.threatProximity > 0.45 || hud.deathSequenceActive) && (
        <div
          className="absolute inset-0 transition-opacity duration-100"
          style={{
            boxShadow: `inset 0 0 ${110 + hud.threatProximity * 90}px rgba(220, 20, 35, ${Math.min(
              0.88,
              Math.max(hud.hurtFlash * 0.7, hud.threatProximity * 0.45, hud.deathSequenceActive ? 0.85 : 0),
            )})`,
          }}
        />
      )}

      {/* Phantom RGB Glitch Scanlines */}
      {(hud.phantomGlitch > 0.05 || hud.deathSequenceActive) && (
        <div
          className="absolute inset-0"
          style={{
            backgroundImage:
              'repeating-linear-gradient(0deg, rgba(168,85,247,0.14) 0px, rgba(168,85,247,0.14) 2px, transparent 2px, transparent 6px)',
            opacity: hud.deathSequenceActive ? 0.8 : hud.phantomGlitch * 0.7,
          }}
        />
      )}

      {/* Banshee Sonic Distortion Tint */}
      {hud.bansheeBlur > 0.05 && (
        <div
          className="absolute inset-0"
          style={{
            backgroundColor: `rgba(217, 70, 239, ${hud.bansheeBlur * 0.16})`,
            boxShadow: `inset 0 0 120px rgba(192, 38, 211, ${hud.bansheeBlur * 0.55})`,
          }}
        />
      )}

      {/* Parry Flash Border */}
      {hud.parryFlash > 0.05 && (
        <div
          className="absolute inset-0"
          style={{
            boxShadow: `inset 0 0 90px rgba(56, 189, 248, ${hud.parryFlash * 0.65})`,
          }}
        />
      )}

      {/* CINEMATIC HELICOPTER EXTRACTION CUTSCENE LETTERBOX */}
      {isCutscene && (
        <>
          <div className="absolute top-0 inset-x-0 h-14 bg-black flex items-center justify-center border-b border-amber-500/40">
            <span className="text-xs font-mono font-black tracking-[0.26em] text-amber-400 uppercase">
              {hud.cutsceneMonstersCrushed
                ? 'PURSUERS CRUSHED // RESCUE HELICOPTER LIFTING OFF'
                : 'CONTAINMENT BLAST DOOR ENGAGED — SLOW-MOTION IMPACT'}
            </span>
          </div>
          <div className="absolute bottom-0 inset-x-0 h-14 bg-black flex items-center justify-center border-t border-amber-500/40">
            <span className="text-[11px] font-mono tracking-[0.2em] text-zinc-300 uppercase">
              STAGE {hud.stage} EXTRACTION SEQUENCE · {hud.mapThemeName}
            </span>
          </div>
        </>
      )}

      {/* DRAMATIC ELIMINATION / DEATH SEQUENCE OVERLAY */}
      {hud.deathSequenceActive && (
        <div className="absolute inset-0 flex items-center justify-center">
          <div
            className="rounded-xl border-2 border-red-500 px-8 py-5 text-center shadow-2xl"
            style={{ backgroundColor: 'rgba(12, 4, 8, 0.88)' }}
          >
            <Skull className="w-10 h-10 text-red-500 mx-auto mb-2" />
            <div className="text-2xl font-black tracking-[0.25em] text-red-500">
              SIGNAL LOST // ELIMINATED
            </div>
            <div className="text-xs font-mono text-zinc-300 mt-1 tracking-widest">
              VITAL TELEMETRY TERMINATED
            </div>
          </div>
        </div>
      )}

      {/* NORMAL ACTIVE GAMEPLAY HUD */}
      {!isCutscene && (
        <>
          {/* TOP-LEFT: Objective, Stage, & Swarm Threat Readout */}
          <div className="absolute top-3 left-3 flex flex-col gap-2">
            <div
              className="rounded-lg border border-zinc-700/80 px-3 py-2 text-zinc-100"
              style={{ backgroundColor: 'rgba(8, 11, 16, 0.84)' }}
            >
              <div className="flex items-center gap-2 text-[10px] font-mono uppercase tracking-wider text-zinc-400">
                <span className="font-bold text-amber-400">STAGE {hud.stage}</span>
                <span>·</span>
                <span className="text-cyan-300">{hud.mapThemeName}</span>
                <span>·</span>
                <span className="tabular-nums">{Math.floor(hud.survivalTime)}s</span>
              </div>

              {hud.extractionUnlocked ? (
                <div className="mt-1 flex items-center gap-2 text-xs font-black tracking-wide text-emerald-400">
                  <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
                  RUNWAY OPEN! SPRINT TO HELIPAD ({hud.extractionDistance}m)
                </div>
              ) : (
                <div className="mt-1 flex items-center gap-2 text-xs font-bold text-zinc-100">
                  <Zap className="w-3.5 h-3.5 text-amber-400" />
                  Energy Nodes:
                  <span className="font-mono font-black text-amber-300 tabular-nums">
                    {hud.breakersActivated} / {hud.totalBreakers}
                  </span>
                </div>
              )}

              <div className="mt-1 flex items-center gap-2 text-[10px] font-mono">
                <span
                  className={`font-bold uppercase ${
                    hud.overdriveActive
                      ? 'text-red-400'
                      : hud.nearestMonsterDistance < 10
                        ? 'text-orange-400'
                        : 'text-zinc-400'
                  }`}
                >
                  {hud.overdriveActive ? 'OVERDRIVE SWARM' : `${hud.activeMonsterCount} PURSUERS`}
                </span>
                <span className="text-zinc-600">|</span>
                <span className="text-zinc-300 uppercase">
                  Nearest: {hud.nearestMonsterArchetype} ({hud.nearestMonsterDistance}m)
                </span>
              </div>
            </div>

            {/* Squad Teammates / AI Bots Status */}
            {hud.squad.length > 0 && (
              <div className="flex flex-col gap-1">
                {hud.squad.map((m) => (
                  <div
                    key={m.id}
                    className="flex items-center justify-between gap-2 rounded border border-zinc-800 px-2.5 py-1 text-[10px] font-mono"
                    style={{ backgroundColor: 'rgba(8, 11, 16, 0.8)' }}
                  >
                    <span className="font-bold text-zinc-200 truncate max-w-[90px]">
                      {m.name}
                    </span>
                    {m.status === 'downed' ? (
                      <span className="text-red-400 font-black">
                        DOWNED {Math.ceil(m.bleedoutTimer)}s [E]
                      </span>
                    ) : m.status === 'eliminated' ? (
                      <span className="text-zinc-500">LOST</span>
                    ) : (
                      <div className="flex items-center gap-1.5">
                        <div className="w-14 h-1.5 rounded bg-zinc-800 overflow-hidden">
                          <div
                            className="h-full bg-emerald-400"
                            style={{ width: `${Math.max(0, (m.hp / Math.max(1, m.maxHp)) * 100)}%` }}
                          />
                        </div>
                        <span className="text-zinc-400 tabular-nums w-6 text-right">{m.hp}</span>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* TOP-CENTER: Urgent Status Banner / Pickup Flash / Spectate Banner */}
          <div className="absolute top-3 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1.5 max-w-lg text-center">
            {hud.statusBanner && (
              <div
                className="rounded-md border border-red-500/70 px-4 py-1.5 text-xs font-black tracking-wider text-white shadow-lg"
                style={{ backgroundColor: 'rgba(18, 8, 12, 0.9)' }}
              >
                {hud.statusBanner}
              </div>
            )}
            {hud.pickupFlash && (
              <div
                className="rounded border border-cyan-400/70 px-3 py-1 text-[11px] font-mono font-bold text-cyan-200"
                style={{ backgroundColor: 'rgba(8, 18, 26, 0.9)' }}
              >
                + {hud.pickupFlash}
              </div>
            )}
            {hud.lookingBack && (
              <div
                className="flex items-center gap-1.5 rounded border border-amber-400/80 px-3 py-0.5 text-[10px] font-mono font-black text-amber-300"
                style={{ backgroundColor: 'rgba(20, 14, 6, 0.88)' }}
              >
                <Eye className="w-3.5 h-3.5" /> QUICK-LOOK REAR VIEW [R]
              </div>
            )}
            {hud.lifeStatus === 'eliminated' && hud.spectateTargetName && (
              <div
                className="rounded border border-cyan-400/70 px-3.5 py-1 text-xs font-mono font-bold text-cyan-200"
                style={{ backgroundColor: 'rgba(8, 14, 22, 0.9)' }}
              >
                SPECTATING: {hud.spectateTargetName} — PRESS [TAB] TO SWITCH
              </div>
            )}
          </div>

          {/* TOP-RIGHT: Multi-Monster Sector Radar + Audio/Pause Controls */}
          <div className="absolute top-3 right-3 flex flex-col items-end gap-2">
            <div className="flex items-center gap-1.5 pointer-events-auto">
              {hud.roomCode && (
                <div
                  className="flex items-center gap-1 rounded border border-emerald-500/50 px-2 py-1 text-[10px] font-mono font-bold text-emerald-300"
                  style={{ backgroundColor: 'rgba(8, 16, 14, 0.88)' }}
                >
                  <Radio className="w-3 h-3" /> {hud.roomCode}
                </div>
              )}
              <button
                type="button"
                onClick={onToggleMute}
                aria-label="Toggle Mute"
                className="rounded border border-zinc-700 bg-zinc-900/90 p-1.5 text-zinc-200 hover:border-zinc-500 cursor-pointer"
              >
                {muted ? <VolumeX className="w-4 h-4 text-red-400" /> : <Volume2 className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={onPause}
                aria-label="Pause"
                className="rounded border border-zinc-700 bg-zinc-900/90 p-1.5 text-zinc-200 hover:border-zinc-500 cursor-pointer"
              >
                <Pause className="w-4 h-4" />
              </button>
            </div>

            {/* Compact Sector Radar */}
            <div
              className={`rounded-lg border p-1.5 ${
                hud.sonarActive ? 'border-cyan-400' : 'border-zinc-700/80'
              }`}
              style={{ backgroundColor: 'rgba(6, 10, 15, 0.86)' }}
            >
              <svg width="108" height="108" viewBox="0 0 21 21" className="block">
                {hud.grid.map((row, r) =>
                  row.split('').map((ch, c) =>
                    ch === '#' ? (
                      <rect key={`${r}-${c}`} x={c} y={r} width={1} height={1} fill="#253041" />
                    ) : null,
                  ),
                )}
                {/* North Helipad Gate Marker */}
                <rect
                  x={hud.extractionGridX - 1}
                  y={0}
                  width={3}
                  height={1.1}
                  fill={hud.extractionUnlocked ? '#10b981' : '#ef4444'}
                />
                {/* Energy Nodes */}
                {hud.breakerMarkers.map((b) => (
                  <circle
                    key={b.id}
                    cx={b.gridX + 0.5}
                    cy={b.gridZ + 0.5}
                    r={0.55}
                    fill={b.activated ? '#10b981' : '#f59e0b'}
                  />
                ))}
                {/* Sonar reveals Armed Traps & Uncollected Supplies */}
                {hud.sonarActive &&
                  hud.trapMarkers
                    .filter((t) => t.armed)
                    .map((t) => (
                      <rect
                        key={t.id}
                        x={t.gridX + 0.2}
                        y={t.gridZ + 0.2}
                        width={0.6}
                        height={0.6}
                        fill="#facc15"
                      />
                    ))}
                {hud.sonarActive &&
                  hud.supplyMarkers
                    .filter((s) => !s.collected)
                    .map((s) => (
                      <circle
                        key={s.id}
                        cx={s.gridX + 0.5}
                        cy={s.gridZ + 0.5}
                        r={0.35}
                        fill="#38bdf8"
                      />
                    ))}
                {/* Squadmates */}
                {hud.squad
                  .filter((m) => m.status !== 'eliminated')
                  .map((m) => (
                    <circle
                      key={m.id}
                      cx={m.gridX + 0.5}
                      cy={m.gridZ + 0.5}
                      r={0.48}
                      fill={m.status === 'downed' ? '#ef4444' : '#34d399'}
                    />
                  ))}
                {/* Multi-Monster Radar Pings */}
                {hud.monsters.map((m) => {
                  const show =
                    hud.sonarActive ||
                    (!m.disguised && Math.hypot(m.gridX - hud.playerGridX, m.gridZ - hud.playerGridZ) < 8);
                  if (!show) return null;
                  return (
                    <circle
                      key={m.id}
                      cx={m.gridX + 0.5}
                      cy={m.gridZ + 0.5}
                      r={0.58}
                      fill={m.overdrive ? '#ff1e1e' : '#f43f5e'}
                    />
                  );
                })}
                {/* Local Player */}
                <circle
                  cx={hud.playerGridX + 0.5}
                  cy={Math.max(0.5, hud.playerGridZ + 0.5)}
                  r={0.62}
                  fill="#ffffff"
                />
              </svg>
              <div className="mt-1 flex items-center justify-between text-[9px] font-mono text-zinc-400">
                <span>{hud.sonarActive ? 'SONAR ACTIVE' : 'RADAR'}</span>
                <span className="text-emerald-400">N: HELIPAD</span>
              </div>
            </div>
          </div>

          {/* CENTER: Reticle, Context Prompt, or HOLD [C] Trap Escape Ring */}
          {hud.lifeStatus === 'alive' && (
            <div className="absolute inset-0 flex items-center justify-center">
              {hud.trapped ? (
                <div
                  className="flex flex-col items-center rounded-xl border-2 border-red-500 px-6 py-4 shadow-2xl"
                  style={{ backgroundColor: 'rgba(16, 4, 6, 0.9)' }}
                >
                  <svg width="78" height="78" viewBox="0 0 80 80">
                    <circle
                      cx="40"
                      cy="40"
                      r="32"
                      fill="none"
                      stroke="#3f1d24"
                      strokeWidth="7"
                    />
                    <circle
                      cx="40"
                      cy="40"
                      r="32"
                      fill="none"
                      stroke="#ef4444"
                      strokeWidth="7"
                      strokeDasharray={201}
                      strokeDashoffset={201 * (1 - hud.trapEscapeProgress)}
                      strokeLinecap="round"
                      transform="rotate(-90 40 40)"
                    />
                    <text
                      x="40"
                      y="46"
                      textAnchor="middle"
                      fill="#ffffff"
                      fontSize="22"
                      fontWeight="900"
                      fontFamily="monospace"
                    >
                      C
                    </text>
                  </svg>
                  <div className="mt-2 text-xs font-black tracking-[0.2em] text-red-400 uppercase">
                    HOLD [C] TO BREAK FREE
                  </div>
                </div>
              ) : (
                <>
                  {/* Tactical Crosshair */}
                  <div className="relative w-5 h-5 flex items-center justify-center">
                    <div className="w-1 h-1 rounded-full bg-white/90" />
                    <div className="absolute top-0 w-0.5 h-1.5 bg-cyan-300/80" />
                    <div className="absolute bottom-0 w-0.5 h-1.5 bg-cyan-300/80" />
                    <div className="absolute left-0 h-0.5 w-1.5 bg-cyan-300/80" />
                    <div className="absolute right-0 h-0.5 w-1.5 bg-cyan-300/80" />
                  </div>

                  {/* Context Prompt below reticle */}
                  {hud.prompt && (
                    <div
                      className="absolute mt-24 flex flex-col items-center rounded-md border border-cyan-400/70 px-3.5 py-1.5"
                      style={{ backgroundColor: 'rgba(8, 12, 18, 0.88)' }}
                    >
                      <div className="flex items-center gap-2 text-xs font-bold text-white">
                        <span className="rounded bg-cyan-500 px-1.5 py-0.5 text-[10px] font-black text-zinc-950">
                          {hud.prompt.keyHint}
                        </span>
                        <span>{hud.prompt.label}</span>
                      </div>
                      {hud.prompt.progress !== undefined && hud.prompt.progress > 0 && (
                        <div className="mt-1 w-36 h-1.5 rounded bg-zinc-800 overflow-hidden">
                          <div
                            className="h-full bg-emerald-400"
                            style={{ width: `${Math.min(100, hud.prompt.progress * 100)}%` }}
                          />
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {/* BOTTOM-LEFT: Vitals, Armor, Stamina, Flashlight Battery, & Class Skill [Q] */}
          <div className="absolute bottom-3 left-3 flex items-end gap-2">
            <div
              className="w-60 rounded-lg border border-zinc-700/80 p-2.5 text-zinc-100"
              style={{ backgroundColor: 'rgba(8, 11, 16, 0.86)' }}
            >
              {/* HP Bar */}
              <div className="flex items-center justify-between text-[10px] font-mono mb-0.5">
                <span className="flex items-center gap-1 font-bold text-red-400">
                  <Heart className="w-3 h-3 fill-current" /> HP
                  {hud.cheatDeathAvailable && (
                    <span className="ml-1 rounded bg-emerald-900/90 px-1 text-[9px] text-emerald-300">
                      1-UP
                    </span>
                  )}
                </span>
                <span className="font-bold tabular-nums">
                  {hud.hp}/{hud.maxHp}
                </span>
              </div>
              <div className="w-full h-2 rounded bg-zinc-800 overflow-hidden">
                <div
                  className={`h-full transition-all ${hpPct < 30 ? 'bg-red-500' : 'bg-emerald-500'}`}
                  style={{ width: `${hpPct}%` }}
                />
              </div>

              {/* Armor Shield Bar (Vanguard / Engineer / Hacker) */}
              {hud.maxArmor > 0 && (
                <div className="mt-1.5">
                  <div className="flex items-center justify-between text-[10px] font-mono mb-0.5">
                    <span className="flex items-center gap-1 text-sky-400 font-bold">
                      <Shield className="w-3 h-3" /> ARMOR
                    </span>
                    <span className="tabular-nums text-sky-300">
                      {hud.armor}/{hud.maxArmor}
                    </span>
                  </div>
                  <div className="w-full h-1.5 rounded bg-zinc-800 overflow-hidden">
                    <div className="h-full bg-sky-400" style={{ width: `${armorPct}%` }} />
                  </div>
                </div>
              )}

              {/* Stamina Bar */}
              <div className="mt-1.5 flex items-center justify-between text-[10px] font-mono mb-0.5">
                <span className="text-cyan-400 font-bold">
                  {hud.adrenalineTimer > 0 ? 'ADRENALINE' : 'STAMINA'}
                </span>
                <span className="tabular-nums">{hud.stamina}%</span>
              </div>
              <div className="w-full h-1.5 rounded bg-zinc-800 overflow-hidden">
                <div
                  className={`h-full ${hud.adrenalineTimer > 0 ? 'bg-amber-400' : 'bg-cyan-400'}`}
                  style={{ width: `${stamPct}%` }}
                />
              </div>

              {/* Flashlight [F] Battery Gauge */}
              <div className="mt-2 pt-1.5 border-t border-zinc-800 flex items-center justify-between gap-2 pointer-events-auto">
                <button
                  type="button"
                  onClick={onToggleFlashlight}
                  className={`flex items-center gap-1 text-[10px] font-mono font-bold cursor-pointer ${
                    hud.flashlightOn ? 'text-amber-300' : 'text-zinc-500'
                  }`}
                >
                  <Flashlight className="w-3 h-3" />
                  [F] {hud.flashlightOn ? 'ON' : 'OFF'}
                </button>
                <div className="flex-1 h-1.5 rounded bg-zinc-800 overflow-hidden">
                  <div
                    className={`h-full ${
                      hud.flashlightBattery < 20 ? 'bg-red-500' : 'bg-amber-400'
                    }`}
                    style={{ width: `${hud.flashlightBattery}%` }}
                  />
                </div>
                <span className="text-[10px] font-mono text-amber-300 tabular-nums w-8 text-right">
                  {hud.flashlightBattery}%
                </span>
              </div>
            </div>

            {/* Active Class Skill [Q] Tile */}
            <button
              type="button"
              onClick={onTriggerSkill}
              className={`pointer-events-auto rounded-lg border px-3 py-2 text-left transition cursor-pointer ${
                skillReady
                  ? 'border-cyan-400 bg-cyan-950/80 text-white hover:bg-cyan-900/80'
                  : 'border-zinc-700 bg-zinc-900/85 text-zinc-400'
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
                <span className="rounded bg-zinc-950 px-1.5 py-0.5 font-black text-cyan-300">
                  Q
                </span>
                <span className="font-bold uppercase">{hud.className}</span>
              </div>
              <div className="mt-1 text-xs font-extrabold">{hud.skillName}</div>
              <div className="text-[10px] font-mono text-cyan-300">
                {skillReady ? 'READY' : `${Math.ceil(hud.skillCooldown)}s`}
              </div>
            </button>
          </div>

          {/* BOTTOM-RIGHT: Scavenged Lootable Weapon Loadout (Start Empty-Handed!) */}
          <div className="absolute bottom-3 right-3 flex flex-col items-end gap-1.5">
            <div
              className="rounded-lg border border-zinc-700/80 px-3 py-1.5 text-right"
              style={{ backgroundColor: 'rgba(8, 11, 16, 0.86)' }}
            >
              <div className="text-xs font-black tracking-wider text-white uppercase">
                {activeSpec.name}
              </div>
              <div className="text-[10px] font-mono text-amber-300">
                {isFirearm(hud.activeWeapon)
                  ? `AMMO: ${hud.ammo[hud.activeWeapon]} CELLS`
                  : hud.activeWeapon === 'unarmed'
                    ? 'EMPTY HANDS — SCAVENGE GLOWING WEAPONS'
                    : 'MELEE · PARRY & DISARM TRAPS'}
              </div>
            </div>

            <div className="flex items-center gap-1 pointer-events-auto">
              {WEAPON_SLOT_ORDER.map((wId, idx) => {
                const owned = hud.ownedWeapons.includes(wId);
                const active = hud.activeWeapon === wId;
                const spec = WEAPONS[wId];
                return (
                  <button
                    key={wId}
                    type="button"
                    disabled={!owned}
                    onClick={() => owned && onSelectWeapon(wId)}
                    className={`rounded border px-2 py-1 text-[10px] font-mono transition ${
                      active
                        ? 'border-cyan-400 bg-cyan-950/90 text-white cursor-pointer'
                        : owned
                          ? 'border-zinc-700 bg-zinc-900/90 text-zinc-200 hover:border-zinc-500 cursor-pointer'
                          : 'border-zinc-800/80 bg-zinc-950/75 text-zinc-600'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="font-bold">[{idx + 1}]</span>
                      {owned && isFirearm(wId) && (
                        <span className="text-amber-300 font-bold tabular-nums">
                          {hud.ammo[wId]}
                        </span>
                      )}
                    </div>
                    <div className="text-[9px] font-bold mt-0.5">{spec.shortName}</div>
                  </button>
                );
              })}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
