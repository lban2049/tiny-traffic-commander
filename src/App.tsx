import { useCallback, useEffect, useRef, useState } from 'react';
import { GameHud } from './components/GameHud';
import { StatusModal } from './components/StatusModal';
import { TitleScreen } from './components/TitleScreen';
import { cozyAudio } from './game/audio';
import { generateLevel } from './game/levelGenerator';
import { loadProgress, saveEndlessResult, saveLevelVictory } from './game/storage';
import { TrafficScene } from './game/TrafficScene';
import { GameMode, HudSnapshot, SavedProgress } from './game/types';

function resolveIntersectionLabel(total: number, idx: number): string {
  if (total === 1) return '中心路口';
  if (total === 2) return idx === 0 ? '西侧路口' : '东侧路口';
  if (total === 3) return ['西北口', '东北口', '东南口'][idx] ?? `${idx + 1}号口`;
  if (total === 4) return ['西北口', '东北口', '西南口', '东南口'][idx] ?? `${idx + 1}号口`;
  return `${idx + 1}号路口`;
}

function makeInitialHud(
  level: number,
  autostart: boolean,
  bestScore: number,
  mode: GameMode,
): HudSnapshot {
  const cfg = generateLevel(level, mode);
  return {
    phase: autostart ? 'playing' : 'title',
    mode: cfg.mode,
    level: cfg.level,
    chapterIndex: cfg.chapter.index,
    chapterNameZh: cfg.chapter.nameZh,
    isBossLevel: cfg.isBossLevel,
    titleZh: cfg.titleZh,
    themeNameZh: cfg.theme.nameZh,
    modifierZh: cfg.modifierZh,
    rules: cfg.rules,
    weather: cfg.weather,
    waveIndex: 1,
    waveTotal: cfg.mode === 'endless' ? 999 : cfg.isBossLevel ? 4 : 3,
    waveBannerZh: null,
    tramState: 'idle',
    brokenCarsCount: 0,
    greenWaveCount: 0,
    repairsCount: 0,
    vipEscorted: 0,
    bonusGoalLabelZh: cfg.bonusGoal.labelZh,
    bonusGoalProgress: 0,
    bonusGoalTarget: cfg.bonusGoal.target,
    bonusGoalDone: false,
    cleared: 0,
    targetCars: cfg.targetCars,
    score: 0,
    bestScore,
    combo: 0,
    bestCombo: 0,
    shields: cfg.maxShields,
    maxShields: cfg.maxShields,
    elapsedSec: 0,
    stars: 0,
    isRushHour: false,
    activeCars: 0,
    ambulanceActive: false,
    crossingPedestrians: 0,
    waitingPedestrians: 0,
    pedestriansGuided: 0,
    intersections: cfg.intersections.map((box, idx) => {
      const initialPhase = idx % 2 === 0 ? 'ew' : 'ns';
      return {
        id: box.id,
        index: idx + 1,
        label: resolveIntersectionLabel(cfg.intersections.length, idx),
        x: box.x,
        z: box.z,
        halfSize: box.halfSize,
        phase: initialPhase,
        targetPhase: initialPhase,
        transitioning: false,
        yellowTimer: 0,
        ewWaiting: 0,
        nsWaiting: 0,
        urgentAxis: null,
        pedestrianWaiting: 0,
        pedestrianCrossing: 0,
        pulseTimer: 0,
      };
    }),
    gates: cfg.gates.map((g) => {
      const axis = Math.abs(g.dirX) > 0.5 ? 'ew' : 'ns';
      const intIdx = Math.max(
        0,
        cfg.intersections.findIndex((b) => b.id === g.intersectionId),
      );
      const initialPhase = intIdx % 2 === 0 ? 'ew' : 'ns';
      const isGreen = axis === initialPhase;
      return {
        id: g.id,
        index: g.index,
        label: g.label,
        intersectionId: g.intersectionId,
        axis,
        signal: isGreen ? 'green' : 'red',
        isGreen,
        pedGreen: !isGreen,
        waitingCount: 0,
        urgentWaiting: false,
        pedestrianCrossing: false,
        pedestrianWaiting: false,
        toggleAnim: isGreen ? 1 : 0,
        pulseTimer: 0,
      };
    }),
    failReason: null,
  };
}

function getInitialQueryParams(): {
  autostart: boolean;
  urlLevel: number | null;
  urlMode: GameMode;
} {
  if (typeof window === 'undefined') {
    return { autostart: false, urlLevel: null, urlMode: 'campaign' };
  }
  const params = new URLSearchParams(window.location.search);
  const autostart = params.get('autostart') === '1';
  const rawLevel = Number(params.get('level'));
  const urlLevel =
    Number.isFinite(rawLevel) && rawLevel >= 1 ? Math.floor(rawLevel) : null;
  const urlMode: GameMode =
    params.get('mode') === 'endless' ? 'endless' : 'campaign';
  return { autostart, urlLevel, urlMode };
}

export default function App() {
  const initialQuery = useRef(getInitialQueryParams()).current;
  const [progress, setProgress] = useState<SavedProgress>(() => loadProgress());
  const [selectedLevel, setSelectedLevel] = useState<number>(
    () => initialQuery.urlLevel ?? loadProgress().highestUnlockedLevel,
  );
  const [hud, setHud] = useState<HudSnapshot>(() => {
    const saved = loadProgress();
    const lvl = initialQuery.urlLevel ?? saved.highestUnlockedLevel;
    return makeInitialHud(
      lvl,
      initialQuery.autostart,
      initialQuery.urlMode === 'endless'
        ? saved.endlessBestScore
        : saved.bestScoreByLevel[lvl] ?? 0,
      initialQuery.urlMode,
    );
  });
  const [muted, setMuted] = useState(false);

  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<TrafficScene | null>(null);
  const progressRef = useRef<SavedProgress>(progress);
  progressRef.current = progress;
  const hudPhaseRef = useRef(hud.phase);
  hudPhaseRef.current = hud.phase;
  const hudModeRef = useRef<GameMode>(hud.mode);
  hudModeRef.current = hud.mode;
  const selectedLevelRef = useRef(selectedLevel);
  selectedLevelRef.current = selectedLevel;

  // Mirror game state to document.body.dataset for clean accessibility & verification
  useEffect(() => {
    const bodyState = hud.phase === 'victory' ? 'gameover' : hud.phase;
    document.body.dataset.state = bodyState;
    document.body.dataset.level = String(hud.level);
    document.body.dataset.mode = hud.mode;
    if (hud.phase === 'victory') document.body.dataset.outcome = 'victory';
    else if (hud.phase === 'gameover') document.body.dataset.outcome = 'defeat';
    else delete document.body.dataset.outcome;
  }, [hud.phase, hud.level, hud.mode]);

  // Mount Three.js TrafficScene ONCE for rock-solid WebGL lifecycle
  useEffect(() => {
    const container = canvasMountRef.current;
    if (!container) return;

    const initialLvl =
      initialQuery.urlLevel ?? progressRef.current.highestUnlockedLevel;
    const initialMode = initialQuery.urlMode;
    const initialBest =
      initialMode === 'endless'
        ? progressRef.current.endlessBestScore
        : progressRef.current.bestScoreByLevel[initialLvl] ?? 0;

    const scene = new TrafficScene(
      container,
      initialLvl,
      initialBest,
      {
        onHudUpdate: (snapshot) => {
          setHud(snapshot);
        },
        onLevelComplete: (snapshot) => {
          const updated = saveLevelVictory(
            progressRef.current,
            snapshot.level,
            snapshot.score,
            snapshot.stars,
            snapshot.cleared,
          );
          progressRef.current = updated;
          setProgress(updated);
        },
        onEndlessGameOver: (snapshot) => {
          const updated = saveEndlessResult(
            progressRef.current,
            snapshot.cleared,
            snapshot.score,
          );
          progressRef.current = updated;
          setProgress(updated);
        },
      },
      initialQuery.autostart ? 'playing' : 'title',
      initialMode,
    );
    sceneRef.current = scene;

    return () => {
      scene.dispose();
      sceneRef.current = null;
    };
  }, [initialQuery]);

  const handleStart = useCallback(() => {
    cozyAudio.unlock();
    const lvl = selectedLevelRef.current;
    const best = progressRef.current.bestScoreByLevel[lvl] ?? 0;
    document.body.dataset.state = 'playing';
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    sceneRef.current?.loadLevel(lvl, 'playing', best, 'campaign');
  }, []);

  const handleStartEndless = useCallback(() => {
    cozyAudio.unlock();
    const best = progressRef.current.endlessBestScore;
    document.body.dataset.state = 'playing';
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    sceneRef.current?.loadLevel(1, 'playing', best, 'endless');
  }, []);

  const handleSelectLevel = useCallback((lvl: number) => {
    const clamped = Math.max(
      1,
      Math.min(progressRef.current.highestUnlockedLevel, lvl),
    );
    setSelectedLevel(clamped);
    const best = progressRef.current.bestScoreByLevel[clamped] ?? 0;
    sceneRef.current?.loadLevel(clamped, 'title', best, 'campaign');
  }, []);

  const handleNextLevel = useCallback(() => {
    cozyAudio.unlock();
    const nextLvl = (sceneRef.current?.sim.config.level ?? selectedLevelRef.current) + 1;
    setSelectedLevel(nextLvl);
    const best = progressRef.current.bestScoreByLevel[nextLvl] ?? 0;
    document.body.dataset.state = 'playing';
    sceneRef.current?.loadLevel(nextLvl, 'playing', best, 'campaign');
  }, []);

  const handleRestart = useCallback(() => {
    cozyAudio.unlock();
    const mode = hudModeRef.current;
    const lvl =
      mode === 'endless'
        ? 1
        : sceneRef.current?.sim.config.level ?? selectedLevelRef.current;
    const best =
      mode === 'endless'
        ? progressRef.current.endlessBestScore
        : progressRef.current.bestScoreByLevel[lvl] ?? 0;
    document.body.dataset.state = 'playing';
    sceneRef.current?.loadLevel(lvl, 'playing', best, mode);
  }, []);

  const handlePauseToggle = useCallback(() => {
    const phase = hudPhaseRef.current;
    if (phase === 'playing') {
      sceneRef.current?.setPhase('paused');
    } else if (phase === 'paused') {
      sceneRef.current?.setPhase('playing');
    }
  }, []);

  const handleBackToTitle = useCallback(() => {
    const lvl =
      hudModeRef.current === 'endless'
        ? selectedLevelRef.current
        : sceneRef.current?.sim.config.level ?? selectedLevelRef.current;
    setSelectedLevel(lvl);
    const best = progressRef.current.bestScoreByLevel[lvl] ?? 0;
    sceneRef.current?.loadLevel(lvl, 'title', best, 'campaign');
  }, []);

  const handleToggleMute = useCallback(() => {
    const next = cozyAudio.toggleMute();
    setMuted(next);
  }, []);

  const handleToggleIntersection = useCallback((intersectionId: string) => {
    sceneRef.current?.toggleIntersectionPhase(intersectionId);
  }, []);

  const handleAllStop = useCallback(() => {
    sceneRef.current?.setAllGatesRed();
  }, []);

  const handleResetCamera = useCallback(() => {
    sceneRef.current?.resetCamera();
  }, []);

  // Unified window keyboard controls
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const phase = hudPhaseRef.current;

      if (phase === 'title') {
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          handleStart();
        }
        return;
      }

      if (phase === 'victory') {
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          handleNextLevel();
        }
        return;
      }

      if (phase === 'gameover') {
        if (e.code === 'Enter' || e.code === 'Space' || e.code === 'KeyR') {
          e.preventDefault();
          handleRestart();
        }
        return;
      }

      if (e.code === 'Escape' || e.code === 'KeyP') {
        e.preventDefault();
        handlePauseToggle();
        return;
      }

      if (phase !== 'playing') return;

      if (e.code === 'Space') {
        e.preventDefault();
        handleAllStop();
      } else if (e.code === 'KeyR') {
        e.preventDefault();
        handleRestart();
      } else if (e.code === 'KeyM') {
        e.preventDefault();
        handleToggleMute();
      } else if (e.code === 'KeyC') {
        e.preventDefault();
        handleResetCamera();
      } else if (e.key >= '1' && e.key <= '6') {
        e.preventDefault();
        sceneRef.current?.toggleIntersectionByIndex(Number(e.key));
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    handleStart,
    handleNextLevel,
    handleRestart,
    handlePauseToggle,
    handleAllStop,
    handleToggleMute,
    handleResetCamera,
  ]);

  return (
    <main className="relative w-full h-full overflow-hidden select-none">
      {/* Dedicated isolated WebGL canvas container */}
      <div
        ref={canvasMountRef}
        className="absolute inset-0 w-full h-full"
        aria-label="3D 微缩城市交通场景"
      />

      {hud.phase === 'title' && (
        <TitleScreen
          selectedLevel={selectedLevel}
          progress={progress}
          onSelectLevel={handleSelectLevel}
          onStart={handleStart}
          onStartEndless={handleStartEndless}
        />
      )}

      {hud.phase !== 'title' && (
        <GameHud
          hud={hud}
          muted={muted}
          onToggleIntersection={handleToggleIntersection}
          onAllStop={handleAllStop}
          onToggleMute={handleToggleMute}
          onResetCamera={handleResetCamera}
          onRestart={handleRestart}
          onPause={handlePauseToggle}
        />
      )}

      <StatusModal
        hud={hud}
        onResume={handlePauseToggle}
        onRestart={handleRestart}
        onResetCamera={handleResetCamera}
        onNextLevel={handleNextLevel}
        onBackToTitle={handleBackToTitle}
      />
    </main>
  );
}
