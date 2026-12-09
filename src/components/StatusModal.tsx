import { Coins, Play, RotateCcw, ShoppingBag, Skull, Trophy } from 'lucide-react';
import type { HudSnapshot, ProgressionData } from '../game/types';

interface StatusModalProps {
  hud: HudSnapshot;
  progression: ProgressionData;
  onResume: () => void;
  onRestart: () => void;
  onNextStage: () => void;
  onReturnTitle: () => void;
}

export function StatusModal({
  hud,
  progression,
  onResume,
  onRestart,
  onNextStage,
  onReturnTitle,
}: StatusModalProps) {
  if (hud.phase !== 'paused' && hud.phase !== 'victory' && hud.phase !== 'defeat') {
    return null;
  }

  if (hud.phase === 'paused') {
    return (
      <div
        className="fixed inset-0 z-30 flex items-center justify-center p-4"
        style={{ backgroundColor: 'rgba(5, 8, 12, 0.82)' }}
      >
        <div className="w-full max-w-sm rounded-xl border border-zinc-700 bg-zinc-950 p-6 text-zinc-100 shadow-2xl">
          <h2 className="text-xl font-black tracking-[0.18em] text-white uppercase">PAUSED</h2>
          <p className="text-xs font-mono text-zinc-400 mt-1">
            Stage {hud.stage} · {hud.mapThemeName} · {hud.className}
          </p>

          <div className="mt-5 flex flex-col gap-2">
            <button
              type="button"
              onClick={onResume}
              className="flex items-center justify-center gap-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 py-2.5 text-sm font-black uppercase tracking-wider text-white cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" /> Resume Chase
            </button>
            <button
              type="button"
              onClick={onRestart}
              className="flex items-center justify-center gap-2 rounded-lg border border-zinc-700 bg-zinc-900 hover:bg-zinc-800 py-2 text-xs font-bold uppercase tracking-wider text-zinc-200 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Restart Stage {hud.stage}
            </button>
            <button
              type="button"
              onClick={onReturnTitle}
              className="flex items-center justify-center gap-2 rounded-lg border border-zinc-800 bg-zinc-950 hover:bg-zinc-900 py-2 text-xs font-bold uppercase tracking-wider text-zinc-400 cursor-pointer"
            >
              <ShoppingBag className="w-3.5 h-3.5" /> Class Shop &amp; Lobby
            </button>
          </div>
        </div>
      </div>
    );
  }

  const isVictory = hud.phase === 'victory';
  const stats = hud.stats;
  const credits = stats?.credits;

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(5, 7, 11, 0.88)' }}
    >
      <div
        className={`w-full max-w-md rounded-xl border-2 p-6 text-zinc-100 shadow-2xl ${
          isVictory ? 'border-emerald-500/80 bg-zinc-950' : 'border-red-600/80 bg-zinc-950'
        }`}
      >
        <div className="flex items-center gap-3">
          {isVictory ? (
            <Trophy className="w-9 h-9 text-amber-400 shrink-0" />
          ) : (
            <Skull className="w-9 h-9 text-red-500 shrink-0" />
          )}
          <div>
            <h2
              className={`text-xl font-black tracking-[0.16em] uppercase ${
                isVictory ? 'text-emerald-400' : 'text-red-500'
              }`}
            >
              {isVictory ? `STAGE ${stats?.stage ?? hud.stage} CLEARED` : 'SIGNAL LOST // ELIMINATED'}
            </h2>
            <p className="text-xs font-mono text-zinc-400">
              {stats?.mapThemeName ?? hud.mapThemeName} · {stats?.className ?? hud.className} ·{' '}
              {Math.round(stats?.survivalTime ?? hud.survivalTime)}s
            </p>
          </div>
        </div>

        {/* Credits Earned Breakdown */}
        {credits && (
          <div className="mt-4 rounded-lg border border-amber-500/40 bg-amber-950/20 p-3.5 font-mono text-xs">
            <div className="flex items-center justify-between text-amber-300 font-black pb-2 border-b border-amber-500/25">
              <span className="flex items-center gap-1.5">
                <Coins className="w-4 h-4" /> CREDITS EARNED
              </span>
              <span className="text-base tabular-nums">+${credits.totalEarned.toLocaleString()}</span>
            </div>

            <div className="mt-2 space-y-1 text-[11px] text-zinc-300">
              <div className="flex justify-between">
                <span>Survival Bonus</span>
                <span className="text-amber-200 tabular-nums">+${credits.survivalBonus}</span>
              </div>
              <div className="flex justify-between">
                <span>
                  Energy Nodes ({stats?.breakersActivated}/{stats?.totalBreakers})
                </span>
                <span className="text-amber-200 tabular-nums">+${credits.nodesBonus}</span>
              </div>
              <div className="flex justify-between">
                <span>Pursuers Stunned ({stats?.monsterStuns ?? 0})</span>
                <span className="text-amber-200 tabular-nums">+${credits.stunsBonus}</span>
              </div>
              <div className="flex justify-between">
                <span>Teammates Revived ({stats?.revivesCompleted ?? 0})</span>
                <span className="text-amber-200 tabular-nums">+${credits.revivesBonus}</span>
              </div>
              {credits.stageClearBonus > 0 && (
                <div className="flex justify-between text-emerald-300 font-bold">
                  <span>Helicopter Extraction Clear Bonus</span>
                  <span className="tabular-nums">+${credits.stageClearBonus}</span>
                </div>
              )}
            </div>

            <div className="mt-2.5 pt-2 border-t border-amber-500/25 flex items-center justify-between text-xs font-bold text-white">
              <span>TOTAL BANK BALANCE</span>
              <span className="text-amber-400 tabular-nums">
                ${progression.credits.toLocaleString()}
              </span>
            </div>
          </div>
        )}

        {/* Action Buttons */}
        <div className="mt-5 flex flex-col gap-2">
          {isVictory ? (
            <button
              type="button"
              onClick={onNextStage}
              className="flex items-center justify-center gap-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 py-2.5 text-sm font-black uppercase tracking-wider text-white cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" /> Deploy Stage {(stats?.stage ?? hud.stage) + 1}
            </button>
          ) : (
            <button
              type="button"
              onClick={onRestart}
              className="flex items-center justify-center gap-2 rounded-lg bg-red-600 hover:bg-red-500 py-2.5 text-sm font-black uppercase tracking-wider text-white cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" /> Retry Stage {stats?.stage ?? hud.stage}
            </button>
          )}

          <button
            type="button"
            onClick={onReturnTitle}
            className="flex items-center justify-center gap-2 rounded-lg border border-amber-500/50 bg-zinc-900 hover:bg-zinc-800 py-2 text-xs font-bold uppercase tracking-wider text-amber-300 cursor-pointer"
          >
            <ShoppingBag className="w-4 h-4" /> Open Class Shop (${progression.credits.toLocaleString()})
          </button>
        </div>
      </div>
    </div>
  );
}
