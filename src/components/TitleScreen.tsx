import React, { useMemo } from 'react';
import { generateLevel } from '../game/levelGenerator';
import { SavedProgress } from '../game/types';

interface TitleScreenProps {
  selectedLevel: number;
  progress: SavedProgress;
  onSelectLevel: (level: number) => void;
  onStart: () => void;
  onStartEndless: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  selectedLevel,
  progress,
  onSelectLevel,
  onStart,
  onStartEndless,
}) => {
  const maxUnlocked = progress.highestUnlockedLevel;
  const canStepPrev = selectedLevel > 1;
  const canStepNext = selectedLevel < maxUnlocked;
  const canJumpPrev = selectedLevel > 10;
  const canJumpNext = selectedLevel + 10 <= maxUnlocked;
  const selectedStars = progress.starsByLevel[selectedLevel] ?? 0;

  const preview = useMemo(() => generateLevel(selectedLevel, 'campaign'), [selectedLevel]);

  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between safe-area-hud sm:p-8">
      {/* Top-left negative-space Title Emblem Lockup */}
      <div className="flex flex-col items-start max-w-lg pointer-events-auto">
        <div className="flex items-center gap-3.5">
          {/* Custom inline SVG Miniature Traffic Light Emblem */}
          <svg
            viewBox="0 0 64 64"
            className="w-14 h-14 sm:w-16 sm:h-16 shrink-0 drop-shadow-md"
            aria-hidden="true"
          >
            <rect
              x="16"
              y="6"
              width="32"
              height="48"
              rx="12"
              fill="#2a3647"
              stroke="#ffffff"
              strokeWidth="4"
            />
            <rect x="28" y="52" width="8" height="9" rx="3" fill="#475569" />
            <circle cx="32" cy="18" r="6" fill="#ff595e" />
            <circle cx="30.5" cy="16.5" r="2" fill="#ffd6d8" />
            <circle cx="32" cy="31" r="6" fill="#ffca3a" />
            <circle cx="30.5" cy="29.5" r="2" fill="#fff3c4" />
            <circle cx="32" cy="44" r="6" fill="#22c55e" />
            <circle cx="30.5" cy="42.5" r="2" fill="#bbf7d0" />
          </svg>

          <div>
            <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-[#1e354d] hud-title-stroke leading-none">
              小城指挥官
            </h1>
            <p className="mt-1 text-xs sm:text-base font-bold text-[#355675] hud-text-stroke">
              Cozy Crossings · 100 关十章巡回 · 无限进阶
            </p>
          </div>
        </div>

        {/* Quiet chapter & active rule preview for selected level */}
        <div className="mt-2.5 pl-1 flex flex-wrap items-center gap-1.5 text-xs sm:text-sm font-bold text-[#2b4966] hud-text-stroke">
          <span>
            第 {preview.chapter.index} 章 · {preview.chapter.nameZh}
          </span>
          <span aria-hidden="true">·</span>
          <span>{preview.titleZh}</span>
          {preview.isBossLevel && (
            <span className="px-2 py-0.5 rounded-lg bg-[#fff3d1] border border-[#e0a83b] text-[#8a4b08] text-[11px] font-extrabold shadow-xs">
              节庆大关
            </span>
          )}
          {preview.rules.slice(0, 3).map((r) => (
            <span
              key={r.id}
              className="px-2 py-0.5 rounded-lg bg-[#fffcf5] border border-[#d6c9b5] text-[#355370] text-[11px] font-extrabold"
            >
              {r.shortZh}
            </span>
          ))}
        </div>
      </div>

      {/* Bottom-center calm negative-space CTA + 100-level chapter stepper + Endless Shift */}
      <div className="flex flex-col items-center gap-3 pb-1">
        <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2.5 sm:gap-3">
          {/* Level Selector Stepper (single-level & 10-level chapter jump) */}
          <div
            className="flex items-center gap-1 rounded-2xl bg-[#fffcf5]/96 border-2 border-[#d8cbb8] px-2 py-1.5 shadow-[0_6px_0_rgba(30,53,77,0.14)]"
            aria-label="选择关卡"
          >
            {maxUnlocked > 10 && (
              <button
                type="button"
                onClick={() => onSelectLevel(Math.max(1, selectedLevel - 10))}
                disabled={!canJumpPrev}
                aria-label="上一章"
                className="w-8 h-9 rounded-xl font-bold text-base text-[#29435c] bg-[#eef4f8] hover:bg-[#dfe9f2] disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                «
              </button>
            )}
            <button
              type="button"
              onClick={() => onSelectLevel(selectedLevel - 1)}
              disabled={!canStepPrev}
              aria-label="上一关"
              className="w-9 h-9 rounded-xl font-bold text-lg text-[#29435c] bg-[#eef4f8] hover:bg-[#dfe9f2] disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              ‹
            </button>
            <div className="px-2.5 text-center min-w-[118px]">
              <div className="font-display text-base font-bold text-[#1e354d] tabular-nums leading-tight">
                {selectedLevel <= 100
                  ? `第 ${selectedLevel} / 100 关`
                  : `第 ${selectedLevel} 关 · 无限`}
              </div>
              <div className="text-[11px] font-semibold text-[#5b748d] tabular-nums">
                {selectedStars > 0
                  ? '★'.repeat(selectedStars) + '☆'.repeat(3 - selectedStars)
                  : `已解锁 ${maxUnlocked} 关`}
              </div>
            </div>
            <button
              type="button"
              onClick={() => onSelectLevel(selectedLevel + 1)}
              disabled={!canStepNext}
              aria-label="下一关"
              className="w-9 h-9 rounded-xl font-bold text-lg text-[#29435c] bg-[#eef4f8] hover:bg-[#dfe9f2] disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              ›
            </button>
            {maxUnlocked > 10 && (
              <button
                type="button"
                onClick={() => onSelectLevel(Math.min(maxUnlocked, selectedLevel + 10))}
                disabled={!canJumpNext}
                aria-label="下一章"
                className="w-8 h-9 rounded-xl font-bold text-base text-[#29435c] bg-[#eef4f8] hover:bg-[#dfe9f2] disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                »
              </button>
            )}
          </div>

          {/* Primary Campaign Start CTA */}
          <button
            type="button"
            data-start="true"
            onClick={onStart}
            className="min-h-[48px] px-6 sm:px-8 py-3 sm:py-3.5 rounded-2xl bg-[#22b573] hover:bg-[#1ca065] active:translate-y-0.5 text-white font-display text-lg sm:text-xl font-bold tracking-wide border-2 border-[#168452] shadow-[0_6px_0_#157c4d] transition-transform cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-3 focus-visible:outline-[#1e354d]"
          >
            开始指挥交通
          </button>

          {/* Secondary Parallel Endless Shift CTA */}
          <button
            type="button"
            data-testid="endless-start-btn"
            onClick={onStartEndless}
            className="min-h-[48px] px-4 sm:px-5 py-3 sm:py-3.5 rounded-2xl bg-[#fff7e6] hover:bg-[#feebc8] active:translate-y-0.5 text-[#8a4b08] font-display text-base sm:text-lg font-bold border-2 border-[#e0a83b] shadow-[0_6px_0_rgba(138,75,8,0.2)] transition-transform cursor-pointer whitespace-nowrap shrink-0"
          >
            无尽值班
            {progress.endlessBestCars > 0 && (
              <span className="ml-1.5 text-xs font-extrabold opacity-80 tabular-nums">
                最高{progress.endlessBestCars}辆
              </span>
            )}
          </button>
        </div>

        {/* Single flat borderless inline control hint (touch-native on mobile, keyboard+mouse on desktop) */}
        <p className="text-[11px] sm:text-sm font-bold text-[#355370] text-center hud-text-stroke leading-snug px-2">
          <span className="sm:hidden">
            点击路口或下方按钮切灯 · 点击小车加速或修车 · 单指旋转 · 双指缩放
          </span>
          <span className="hidden sm:inline">
            点击路口或按 1-4 切换红绿灯 · 空格键行人全绿 · 点击小车吹哨加速 / 抢修故障车 · 拖动旋转镜头
          </span>
        </p>
      </div>
    </div>
  );
};
