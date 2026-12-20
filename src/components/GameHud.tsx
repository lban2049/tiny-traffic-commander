import React, { useState } from 'react';
import { HudSnapshot } from '../game/types';

interface GameHudProps {
  hud: HudSnapshot;
  muted: boolean;
  onToggleIntersection: (intersectionId: string) => void;
  onAllStop: () => void;
  onToggleMute: () => void;
  onResetCamera: () => void;
  onRestart: () => void;
  onPause: () => void;
}

const HeartSocket: React.FC<{ filled: boolean }> = ({ filled }) => (
  <svg
    viewBox="0 0 24 24"
    className="w-5 h-5 sm:w-6 sm:h-6 shrink-0"
    aria-hidden="true"
  >
    <path
      d="M12 20.4l-1.45-1.32C5.4 14.36 2 11.28 2 7.5 2 4.42 4.42 2 7.5 2c1.74 0 3.41.81 4.5 2.09C13.09 2.81 14.76 2 16.5 2 19.58 2 22 4.42 22 7.5c0 3.78-3.4 6.86-8.55 11.54L12 20.4z"
      fill={filled ? '#f25c54' : '#e4ddd2'}
      stroke="#2a3d52"
      strokeWidth="2"
      strokeLinejoin="round"
    />
    {filled && (
      <path
        d="M7.5 5.8c-1.1 0-2 .9-2 2"
        stroke="#ffd6d4"
        strokeWidth="1.8"
        strokeLinecap="round"
        fill="none"
      />
    )}
  </svg>
);

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  muted,
  onToggleIntersection,
  onAllStop,
  onToggleMute,
  onResetCamera,
  onRestart,
  onPause,
}) => {
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const isEndless = hud.mode === 'endless';
  const progressPct = isEndless
    ? Math.min(100, Math.round(((hud.cleared % 12) / 12) * 100))
    : Math.min(100, Math.round((hud.cleared / Math.max(1, hud.targetCars)) * 100));

  const isAllWalkPhase =
    hud.intersections.length > 0 &&
    hud.intersections.every((i) => i.phase === 'all_red' && !i.transitioning);

  const isThreeGrid = hud.intersections.length === 3;
  const isFourGrid = hud.intersections.length >= 4;

  // Priority alert resolution (single crisp line)
  let alertText: string | null = null;
  let alertTone = 'text-[#56718a]';
  let alertTestId: string | undefined;

  if (hud.tramState !== 'idle') {
    alertText =
      hud.tramState === 'warning'
        ? '复古电车鸣铃进站中！请清空北侧铁轨'
        : '复古电车正在通过北侧铁轨！';
    alertTone = 'text-[#c92a2a]';
    alertTestId = 'tram-alert';
  } else if (hud.brokenCarsCount > 0) {
    alertText = `有 ${hud.brokenCarsCount} 辆故障车抛锚，点击修车 (+120)`;
    alertTone = 'text-[#d9480f]';
    alertTestId = 'breakdown-alert';
  } else if (hud.ambulanceActive) {
    alertText = '救护车接近中，请优先放行';
    alertTone = 'text-[#d9383a]';
  } else if (hud.crossingPedestrians > 0) {
    alertText = `斑马线有 ${hud.crossingPedestrians} 位行人过街，请注意礼让`;
    alertTone = 'text-[#c96a14]';
    alertTestId = 'pedestrian-alert';
  } else if (hud.isRushHour) {
    alertText = '车流高峰来袭，注意疏导节奏';
    alertTone = 'text-[#c96a14]';
  }

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between safe-area-hud">
      {/* Top Group: Compact Left Telemetry + Compact Right Utilities + Mobile-safe Wave Banner */}
      <div className="flex flex-col gap-1.5">
        <div className="flex items-start justify-between gap-2 sm:gap-3">
        {/* Top-Left World-Matched Cream Toy Plaque */}
        <div
          className="pointer-events-auto flex-1 min-w-0 max-w-[260px] sm:flex-initial sm:max-w-[390px] rounded-2xl bg-[#fffcf5]/95 border-2 border-[#d8cbb8] px-3 py-2 sm:px-4 sm:py-3 shadow-[0_5px_0_rgba(30,53,77,0.13)]"
          aria-label="关卡状态"
        >
          {/* Quiet metadata line */}
          <div className="flex items-center gap-1.5 text-[11px] sm:text-xs font-bold text-[#526d87] whitespace-nowrap overflow-hidden">
            <span className="text-[#1e354d] font-display shrink-0">
              {isEndless ? `无尽值班 · 第 ${hud.waveIndex} 波` : `第 ${hud.level} 关`}
            </span>
            {!isEndless && hud.isBossLevel && (
              <span className="px-1.5 py-0.2 rounded-md bg-[#fff3d1] border border-[#e0a83b] text-[#8a4b08] text-[10px] font-extrabold shrink-0">
                大关
              </span>
            )}
            <span aria-hidden="true">·</span>
            <span className="truncate">
              {isEndless ? hud.themeNameZh : hud.chapterNameZh}
            </span>
            {!isEndless && (
              <>
                <span aria-hidden="true" className="hidden sm:inline">
                  ·
                </span>
                <span className="hidden sm:inline truncate">{hud.titleZh}</span>
              </>
            )}
          </div>

          {/* Primary Readouts (Hero-to-Kicker hierarchy + tabular numerals) */}
          <div className="mt-1 flex items-end gap-3.5 sm:gap-5">
            <div>
              <div className="text-[10px] sm:text-[11px] font-extrabold tracking-wider text-[#647d96]">
                {isEndless ? '累计疏导' : '已疏导车辆'}
              </div>
              <div
                className="font-display text-2xl sm:text-3xl font-bold text-[#1e354d] leading-none tabular-nums"
                data-testid="cleared-count"
              >
                {hud.cleared}
                {!isEndless && (
                  <span className="text-sm sm:text-lg text-[#6a839c] font-semibold">
                    /{hud.targetCars}
                  </span>
                )}
              </div>
            </div>

            <div>
              <div className="text-[10px] sm:text-[11px] font-extrabold tracking-wider text-[#647d96]">
                得分
              </div>
              <div
                className="font-display text-2xl sm:text-3xl font-bold text-[#207d56] leading-none tabular-nums"
                data-testid="score-value"
              >
                {hud.score}
              </div>
            </div>

            {hud.combo >= 2 && (
              <div>
                <div className="text-[10px] sm:text-[11px] font-extrabold tracking-wider text-[#c46b1a]">
                  连击
                </div>
                <div className="font-display text-xl sm:text-2xl font-bold text-[#e67e22] leading-none tabular-nums">
                  x{hud.combo}
                </div>
              </div>
            )}
          </div>

          {/* Progress Bar + Shield Hearts Row */}
          <div className="mt-2 flex items-center justify-between gap-2.5">
            <div className="flex-1 h-2 sm:h-2.5 rounded-full bg-[#e6eef4] overflow-hidden border border-[#cbd9e6]">
              <div
                className={`h-full transition-transform duration-200 origin-left ${
                  isEndless ? 'bg-[#e0a83b]' : 'bg-[#22b573]'
                }`}
                style={{ transform: `scaleX(${progressPct / 100})` }}
              />
            </div>

            <div
              className="flex items-center gap-0.5 sm:gap-1"
              aria-label={`剩余安全值 ${hud.shields} / ${hud.maxShields}`}
              data-testid="shield-count"
            >
              {Array.from({ length: hud.maxShields }).map((_, i) => (
                <HeartSocket key={i} filled={i < hud.shields} />
              ))}
            </div>
          </div>

          {/* Active Rules + Bonus Goal (compact single line) */}
          {(hud.rules.length > 0 || !isEndless) && (
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10px] sm:text-[11px] font-bold">
              {hud.rules.slice(0, 3).map((r) => (
                <span
                  key={r.id}
                  className="px-1.5 py-0.5 rounded-md bg-[#eef4f8] border border-[#d0dde8] text-[#2c4a66]"
                >
                  {r.shortZh}
                </span>
              ))}
              {!isEndless && (
                <span
                  className={`truncate ${
                    hud.bonusGoalDone ? 'text-[#15803d]' : 'text-[#5b748d]'
                  }`}
                  data-testid="bonus-goal"
                >
                  {hud.bonusGoalDone ? '✓ ' : '目标: '}
                  {hud.bonusGoalLabelZh} ({hud.bonusGoalProgress}/{hud.bonusGoalTarget})
                </span>
              )}
            </div>
          )}

          {/* Live active event callout */}
          {alertText && (
            <div
              className={`mt-1 text-[11px] sm:text-xs font-extrabold ${alertTone}`}
              data-testid={alertTestId}
            >
              {alertText}
            </div>
          )}
        </div>

        {/* Top-Right Compact Utility Icon Buttons (2 large touch targets on mobile; all 4 on desktop) */}
        <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            aria-label={muted ? '开启音效 (M)' : '静音 (M)'}
            title={muted ? '开启音效 [M]' : '静音 [M]'}
            className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-[#fffcf5]/95 border-2 border-[#d8cbb8] shadow-[0_4px_0_rgba(30,53,77,0.13)] flex items-center justify-center text-[#243b53] hover:bg-[#f4efe4] active:translate-y-0.5 cursor-pointer"
          >
            <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" fill="#d8e9f5" />
              {muted ? (
                <>
                  <line x1="22" y1="9" x2="16" y2="15" />
                  <line x1="16" y1="9" x2="22" y2="15" />
                </>
              ) : (
                <>
                  <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                  <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
                </>
              )}
            </svg>
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onResetCamera();
            }}
            aria-label="重置镜头视角 (C)"
            title="重置视角 [C]"
            className="hidden sm:flex w-11 h-11 rounded-xl bg-[#fffcf5]/95 border-2 border-[#d8cbb8] shadow-[0_4px_0_rgba(30,53,77,0.13)] items-center justify-center text-[#243b53] hover:bg-[#f4efe4] active:translate-y-0.5 cursor-pointer"
          >
            <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
              <path d="M3 3v5h5" />
            </svg>
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onRestart();
            }}
            aria-label="重开本关 (R)"
            title="重开本关 [R]"
            className="hidden sm:flex w-11 h-11 rounded-xl bg-[#fffcf5]/95 border-2 border-[#d8cbb8] shadow-[0_4px_0_rgba(30,53,77,0.13)] items-center justify-center text-[#243b53] hover:bg-[#f4efe4] active:translate-y-0.5 cursor-pointer"
          >
            <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
              <path d="M3 3v5h5" />
              <path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16" />
              <path d="M16 16h5v5" />
            </svg>
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onPause();
            }}
            aria-label="暂停游戏 (P)"
            title="暂停 [P]"
            className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-[#fffcf5]/95 border-2 border-[#d8cbb8] shadow-[0_4px_0_rgba(30,53,77,0.13)] flex items-center justify-center text-[#243b53] hover:bg-[#f4efe4] active:translate-y-0.5 cursor-pointer"
          >
            <svg viewBox="0 0 24 24" className="w-5 h-5" fill="currentColor">
              <rect x="6" y="4" width="4.5" height="16" rx="1.5" />
              <rect x="13.5" y="4" width="4.5" height="16" rx="1.5" />
            </svg>
          </button>
        </div>
        </div>

        {/* Non-blocking Wave / Event Banner (top-center on desktop, tucked directly below top bar on mobile) */}
        {hud.waveBannerZh && (
          <div className="self-center sm:fixed sm:top-5 sm:left-1/2 sm:-translate-x-1/2 pointer-events-none">
            <div
              data-testid="wave-banner"
              className="rounded-2xl bg-[#fff7e2] border-2 border-[#e0a83b] px-4 py-1.5 text-xs sm:text-sm font-extrabold text-[#783f04] shadow-[0_4px_0_rgba(120,63,4,0.15)] whitespace-nowrap"
            >
              {hud.waveBannerZh}
            </div>
          </div>
        )}
      </div>

      {/* Bottom Center Unified Collapsible Intersection Signal Phase Dock */}
      <div className="flex flex-col items-center">
        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            setDockCollapsed((v) => !v);
          }}
          aria-expanded={!dockCollapsed}
          aria-label={dockCollapsed ? '展开路口信号灯控制' : '收起路口信号灯控制'}
          className="pointer-events-auto mb-1 px-3 py-1 rounded-t-xl bg-[#fffcf5]/94 border-2 border-b-0 border-[#d8cbb8] text-xs font-bold text-[#46627d] hover:text-[#1e354d] cursor-pointer whitespace-nowrap"
        >
          {dockCollapsed ? '▴ 展开路口信号灯' : '▾ 收起控制条'}
        </button>

        {!dockCollapsed && (
          <div
            className={`pointer-events-auto rounded-2xl bg-[#fffcf5]/96 border-2 border-[#d8cbb8] px-2 py-2 sm:px-3 sm:py-2 shadow-[0_6px_0_rgba(30,53,77,0.15)] ${
              isThreeGrid || isFourGrid
                ? 'grid grid-cols-2 w-full max-w-[368px] gap-1.5 sm:flex sm:flex-nowrap sm:w-auto sm:max-w-[98vw] sm:items-center sm:gap-2'
                : 'flex flex-nowrap items-center justify-center gap-1.5 sm:gap-2 max-w-[98vw]'
            }`}
            role="toolbar"
            aria-label="路口红绿灯相位控制"
          >
            {hud.intersections.map((inter) => {
              const isYellow = inter.transitioning;
              const isWalk = inter.phase === 'all_red' && !isYellow;
              const isEw = inter.phase === 'ew' && !isYellow;
              const isNs = inter.phase === 'ns' && !isYellow;

              const phaseLabel = isYellow
                ? '黄灯清空'
                : isWalk
                  ? '行人全绿'
                  : isEw
                    ? '东西绿灯'
                    : '南北绿灯';

              const shortPhase = isYellow
                ? '黄灯'
                : isWalk
                  ? '行人'
                  : isEw
                    ? '东西'
                    : '南北';

              const shortLabel = inter.label.replace('路口', '').replace('口', '');

              const waitDetail =
                inter.pedestrianCrossing > 0
                  ? `过街中(${inter.pedestrianCrossing})`
                  : inter.ewWaiting > 0 || inter.nsWaiting > 0
                    ? `东西 ${inter.ewWaiting} · 南北 ${inter.nsWaiting}`
                    : inter.pedestrianWaiting > 0
                      ? `待过街 ${inter.pedestrianWaiting}人`
                      : '点击切换相位';

              const waitDetailMobile =
                inter.pedestrianCrossing > 0
                  ? `过街 ${inter.pedestrianCrossing}人`
                  : inter.ewWaiting > 0 || inter.nsWaiting > 0
                    ? `东${inter.ewWaiting} · 南${inter.nsWaiting}`
                    : inter.pedestrianWaiting > 0
                      ? `待过街 ${inter.pedestrianWaiting}人`
                      : '畅通';

              const cardStyle = isYellow
                ? 'bg-[#fffbeb] border-[#f59e0b] text-[#92400e]'
                : isWalk
                  ? 'bg-[#ecfdf5] border-[#10b981] text-[#065f46]'
                  : inter.urgentAxis !== null
                    ? 'bg-[#fff1f0] border-[#ef4444] text-[#991b1b]'
                    : isEw
                      ? 'bg-[#e8f8ef] border-[#22b573] text-[#145c3b]'
                      : 'bg-[#eaf4ff] border-[#3b82f6] text-[#1e40af]';

              return (
                <button
                  key={inter.id}
                  type="button"
                  tabIndex={-1}
                  data-testid={`intersection-btn-${inter.index}`}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onToggleIntersection(inter.id);
                  }}
                  aria-label={`切换 ${inter.index} 号${inter.label}信号灯相位，当前${phaseLabel}`}
                  className={`min-h-[46px] flex items-center justify-center sm:justify-start gap-1.5 sm:gap-2 px-2.5 py-1.5 sm:px-3 sm:py-1.5 rounded-xl border-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 active:translate-y-0.5 ${cardStyle}`}
                >
                  {/* Realistic 3-Color Miniature Traffic Lamp Icon */}
                  <span
                    className="flex flex-col gap-0.5 bg-[#222f40] p-1 rounded-md shrink-0"
                    aria-hidden="true"
                  >
                    <span
                      className={`block w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full ${
                        isWalk ? 'bg-[#ff4d4f]' : 'bg-[#4f2c2e]'
                      }`}
                    />
                    <span
                      className={`block w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full ${
                        isYellow ? 'bg-[#fbbf24]' : 'bg-[#4f4222]'
                      }`}
                    />
                    <span
                      className={`block w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full ${
                        isEw || isNs ? 'bg-[#22c55e]' : 'bg-[#214531]'
                      }`}
                    />
                  </span>

                  <span className="text-left leading-tight">
                    <span className="flex items-center gap-1 text-xs sm:text-[13px] font-extrabold">
                      <span className="sm:hidden">
                        [{inter.index}]{shortLabel} {shortPhase}
                      </span>
                      <span className="hidden sm:inline">
                        [{inter.index}] {inter.label}
                      </span>
                      <span className="hidden sm:inline opacity-95">{phaseLabel}</span>
                      {(isEw || isNs) && (
                        <svg
                          viewBox="0 0 16 16"
                          className="w-3 h-3 shrink-0 hidden md:inline-block"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2.2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          aria-hidden="true"
                        >
                          {isEw ? (
                            <>
                              <path d="M2 8h12" />
                              <path d="M5 5L2 8l3 3" />
                              <path d="M11 5l3 3-3 3" />
                            </>
                          ) : (
                            <>
                              <path d="M8 2v12" />
                              <path d="M5 5l3-3 3 3" />
                              <path d="M5 11l3 3 3-3" />
                            </>
                          )}
                        </svg>
                      )}
                    </span>
                    <span className="block sm:hidden text-[10px] font-bold opacity-80 tabular-nums mt-0.5">
                      {waitDetailMobile}
                    </span>
                    <span className="hidden sm:block text-[11px] font-bold opacity-80 tabular-nums mt-0.5">
                      {waitDetail}
                    </span>
                  </span>
                </button>
              );
            })}

            <div
              className={`w-px h-8 bg-[#dfd5c5] shrink-0 ${
                isThreeGrid || isFourGrid ? 'hidden sm:block' : ''
              }`}
              aria-hidden="true"
            />

            <button
              type="button"
              tabIndex={-1}
              data-testid="all-walk-btn"
              onClick={(e) => {
                e.currentTarget.blur();
                onAllStop();
              }}
              aria-pressed={isAllWalkPhase}
              aria-label="全红行人专属过街相位 (Space)"
              className={`min-h-[46px] px-3 py-2 sm:px-3.5 rounded-xl border-2 font-bold text-xs sm:text-sm cursor-pointer whitespace-nowrap shrink-0 active:translate-y-0.5 transition-colors ${
                isFourGrid ? 'col-span-2 sm:col-span-1' : ''
              } ${
                isAllWalkPhase
                  ? 'bg-[#10b981] hover:bg-[#059669] text-white border-[#047857]'
                  : 'bg-[#f25c54] hover:bg-[#dc4941] text-white border-[#c23b34]'
              }`}
            >
              <span className="sm:hidden">
                {isAllWalkPhase
                  ? '行人通行中'
                  : isFourGrid
                    ? '行人全绿 · 全路口停车礼让'
                    : '行人全绿'}
              </span>
              <span className="hidden sm:inline">
                {isAllWalkPhase ? '行人通行中 [Space]' : '行人全绿 [Space]'}
              </span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
