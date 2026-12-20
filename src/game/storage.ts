import { SavedProgress } from './types';

const STORAGE_KEY = 'cozy_crossings_progress_v1';

const DEFAULT_PROGRESS: SavedProgress = {
  highestUnlockedLevel: 1,
  bestScoreByLevel: {},
  starsByLevel: {},
  totalCarsGuided: 0,
  endlessBestCars: 0,
  endlessBestScore: 0,
};

export function loadProgress(): SavedProgress {
  if (typeof window === 'undefined') return { ...DEFAULT_PROGRESS };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PROGRESS };
    const parsed = JSON.parse(raw) as Partial<SavedProgress>;
    return {
      highestUnlockedLevel: Math.max(1, Number(parsed.highestUnlockedLevel) || 1),
      bestScoreByLevel: parsed.bestScoreByLevel ?? {},
      starsByLevel: parsed.starsByLevel ?? {},
      totalCarsGuided: Number(parsed.totalCarsGuided) || 0,
      endlessBestCars: Number(parsed.endlessBestCars) || 0,
      endlessBestScore: Number(parsed.endlessBestScore) || 0,
    };
  } catch {
    return { ...DEFAULT_PROGRESS };
  }
}

export function saveLevelVictory(
  prev: SavedProgress,
  level: number,
  score: number,
  stars: number,
  clearedCars: number,
): SavedProgress {
  const next: SavedProgress = {
    ...prev,
    highestUnlockedLevel: Math.max(prev.highestUnlockedLevel, level + 1),
    bestScoreByLevel: {
      ...prev.bestScoreByLevel,
      [level]: Math.max(prev.bestScoreByLevel[level] ?? 0, Math.round(score)),
    },
    starsByLevel: {
      ...prev.starsByLevel,
      [level]: Math.max(prev.starsByLevel[level] ?? 0, stars),
    },
    totalCarsGuided: prev.totalCarsGuided + clearedCars,
  };
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors in restricted sandboxes
  }
  return next;
}

export function saveEndlessResult(
  prev: SavedProgress,
  clearedCars: number,
  score: number,
): SavedProgress {
  const next: SavedProgress = {
    ...prev,
    totalCarsGuided: prev.totalCarsGuided + clearedCars,
    endlessBestCars: Math.max(prev.endlessBestCars, clearedCars),
    endlessBestScore: Math.max(prev.endlessBestScore, Math.round(score)),
  };
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  return next;
}
