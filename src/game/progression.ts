import { CHARACTER_CLASSES } from './classes';
import type { CharacterClassId, CreditBreakdown, ProgressionData } from './types';

const STORAGE_KEY = 'sector_zero_progression_v1';

export const DEFAULT_PROGRESSION: ProgressionData = {
  credits: 0,
  unlockedClasses: ['runner'],
  highestStage: 1,
  totalRuns: 0,
};

export function loadProgression(): ProgressionData {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return { ...DEFAULT_PROGRESSION, unlockedClasses: ['runner'] };
    }
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PROGRESSION, unlockedClasses: ['runner'] };
    const parsed = JSON.parse(raw) as Partial<ProgressionData>;
    const unlocked = new Set<CharacterClassId>(['runner']);
    if (Array.isArray(parsed.unlockedClasses)) {
      for (const id of parsed.unlockedClasses) {
        if (id in CHARACTER_CLASSES) unlocked.add(id);
      }
    }
    return {
      credits: typeof parsed.credits === 'number' && Number.isFinite(parsed.credits) ? Math.max(0, Math.floor(parsed.credits)) : 0,
      unlockedClasses: Array.from(unlocked),
      highestStage: typeof parsed.highestStage === 'number' ? Math.max(1, Math.floor(parsed.highestStage)) : 1,
      totalRuns: typeof parsed.totalRuns === 'number' ? Math.max(0, Math.floor(parsed.totalRuns)) : 0,
    };
  } catch {
    return { ...DEFAULT_PROGRESSION, unlockedClasses: ['runner'] };
  }
}

export function saveProgression(data: ProgressionData): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // ignore storage quota / private mode errors
  }
}

export function isClassUnlocked(prog: ProgressionData, classId: CharacterClassId): boolean {
  if (classId === 'runner') return true;
  return prog.unlockedClasses.includes(classId);
}

export function purchaseCharacterClass(
  prog: ProgressionData,
  classId: CharacterClassId,
): { ok: boolean; next: ProgressionData; reason?: string } {
  if (isClassUnlocked(prog, classId)) {
    return { ok: true, next: prog };
  }
  const spec = CHARACTER_CLASSES[classId];
  if (prog.credits < spec.cost) {
    return {
      ok: false,
      next: prog,
      reason: `Need $${spec.cost - prog.credits} more Credits`,
    };
  }
  const next: ProgressionData = {
    ...prog,
    credits: prog.credits - spec.cost,
    unlockedClasses: [...prog.unlockedClasses, classId],
  };
  saveProgression(next);
  return { ok: true, next };
}

export function calculateRunCredits(params: {
  survivalTime: number;
  breakersActivated: number;
  monsterStuns: number;
  revivesCompleted: number;
  stage: number;
  victory: boolean;
}): CreditBreakdown {
  const survivalBonus = Math.min(350, Math.floor(params.survivalTime * 3.5));
  const nodesBonus = params.breakersActivated * 120;
  const stunsBonus = params.monsterStuns * 45;
  const revivesBonus = params.revivesCompleted * 150;
  const stageClearBonus = params.victory ? 300 + params.stage * 150 : 0;
  const totalEarned =
    survivalBonus + nodesBonus + stunsBonus + revivesBonus + stageClearBonus;

  return {
    survivalBonus,
    nodesBonus,
    stunsBonus,
    revivesBonus,
    stageClearBonus,
    totalEarned,
  };
}

export function applyRunReward(
  prog: ProgressionData,
  creditsEarned: number,
  stageCleared: number | null,
): ProgressionData {
  const next: ProgressionData = {
    ...prog,
    credits: prog.credits + Math.max(0, Math.floor(creditsEarned)),
    highestStage: stageCleared ? Math.max(prog.highestStage, stageCleared + 1) : prog.highestStage,
    totalRuns: prog.totalRuns + 1,
  };
  saveProgression(next);
  return next;
}
