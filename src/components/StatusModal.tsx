import React from 'react';
import { HudSnapshot } from '../game/types';

interface StatusModalProps {
  hud: HudSnapshot;
  onResume: () => void;
  onRestart: () => void;
  onResetCamera: () => void;
  onNextLevel: () => void;
  onBackToTitle: () => void;
}

const StarIcon: React.FC<{ active: boolean }> = ({ active }) => (
  <svg viewBox="0 0 32 32" className="w-10 h-10" aria-hidden="true">
    <path
      d="M16 3l3.9 8 8.8 1.2-6.4 6.1 1.5 8.7L16 22.8 8.2 27l1.5-8.7-6.4-6.1 8.8-1.2z"
      fill={active ? '#ffca3a' : '#e4ddd2'}
      stroke="#2a3d52"
      strokeWidth="2.2"
      strokeLinejoin="round"
    />
  </svg>
);

export const StatusModal: React.FC<StatusModalProps> = ({
  hud,
  onResume,
  onRestart,
  onResetCamera,
  onNextLevel,
  onBackToTitle,
}) => {
  if (hud.phase === 'title' || hud.phase === 'playing') return null;

  const isPaused = hud.phase === 'paused';
  const isVictory = hud.phase === 'victory';
  const isEndless = hud.mode === 'endless';

  const heading = isPaused
    ? '指挥暂停'
    : isVictory
      ? hud.level === 100
        ? '100 关传奇达成！'
        : hud.isBossLevel
          ? `第 ${hud.level} 关节庆大关通关！`
          : `第 ${hud.level} 关畅通完成！`
      : isEndless
        ? '无尽值班结束'
        : hud.failReason === 'tram'
          ? '北侧铁轨发生刮蹭啦'
          : hud.failReason === 'jam'
            ? '路口堵车超时'
            : hud.failReason === 'pedestrian'
              ? '斑马线发生小擦碰啦'
              : '路口发生碰碰车啦';

  const subtitle = isPaused
    ? isEndless
      ? `无尽值班 · 第 ${hud.waveIndex} 波 · ${hud.themeNameZh}`
      : `第 ${hud.chapterIndex} 章 ${hud.chapterNameZh} · ${hud.titleZh}`
    : isVictory
      ? hud.level === 100
        ? '你已征服全部 100 关十章大巡回，接下来的无限大师关等你继续刷新传奇！'
        : hud.level % 10 === 0
          ? `恭喜完成第 ${hud.chapterIndex} 章「${hud.chapterNameZh}」，即将进入全新篇章！`
          : `所有小车顺利通过了${hud.titleZh}，准备好迎接下一关的新节奏吧！`
      : hud.failReason === 'tram'
        ? '复古有轨电车鸣铃进站时无法刹车，请提前清空北侧铁轨上的南北向车流哦。'
        : hud.failReason === 'jam'
          ? '有小车在红灯前等得太久失去耐心了，下次记得轮流放行并及时点击修好故障车哦。'
          : hud.failReason === 'pedestrian'
            ? '有举着小黄旗的行人正在过斑马线，按空格键可开启行人全绿相位安全礼让哦！'
            : '两辆不同方向的小车在路口碰在了一起，切换相位时请留出黄灯清空时间哦。';

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#182e44]/42"
      role="dialog"
      aria-modal="true"
      aria-label={heading}
    >
      <div className="w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-3xl bg-[#fffcf5] border-3 border-[#d8cbb8] p-5 sm:p-7 shadow-[0_12px_0_rgba(24,46,68,0.2)] text-center">
        {isVictory && (
          <div className="flex items-center justify-center gap-2 mb-3">
            {[1, 2, 3].map((n) => (
              <StarIcon key={n} active={n <= hud.stars} />
            ))}
          </div>
        )}

        <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#1e354d]">
          {heading}
        </h2>
        <p className="mt-2 text-sm font-semibold text-[#526d87] leading-relaxed">
          {subtitle}
        </p>

        {/* Bonus goal completion callout on campaign victory */}
        {isVictory && !isEndless && (
          <div
            className={`mt-3 inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-extrabold border ${
              hud.bonusGoalDone
                ? 'bg-[#ecfdf5] border-[#6ee7b7] text-[#065f46]'
                : 'bg-[#f4f7fa] border-[#dce6ef] text-[#5b748d]'
            }`}
          >
            <span>
              {hud.bonusGoalDone
                ? `✓ 额外目标达成：${hud.bonusGoalLabelZh} (+250)`
                : `额外目标：${hud.bonusGoalLabelZh} (${hud.bonusGoalProgress}/${hud.bonusGoalTarget})`}
            </span>
          </div>
        )}

        {/* 3 Clean Tabular Stat Tiles */}
        <div className="mt-4 grid grid-cols-3 gap-2.5">
          <div className="rounded-2xl bg-[#f2f6fa] border border-[#dce6ef] py-2.5 px-2">
            <div className="text-[11px] font-bold text-[#607b94]">
              {isEndless ? '累计疏导' : '疏导车辆'}
            </div>
            <div className="font-display text-xl font-bold text-[#1e354d] tabular-nums mt-0.5">
              {isEndless ? `${hud.cleared} 辆` : `${hud.cleared}/${hud.targetCars}`}
            </div>
          </div>
          <div className="rounded-2xl bg-[#f2f6fa] border border-[#dce6ef] py-2.5 px-2">
            <div className="text-[11px] font-bold text-[#607b94]">
              {isEndless ? '坚持波次' : '本关得分'}
            </div>
            <div className="font-display text-xl font-bold text-[#1d7f55] tabular-nums mt-0.5">
              {isEndless ? `第 ${hud.waveIndex} 波` : hud.score}
            </div>
          </div>
          <div className="rounded-2xl bg-[#f2f6fa] border border-[#dce6ef] py-2.5 px-2">
            <div className="text-[11px] font-bold text-[#607b94]">
              {isEndless ? '值班得分' : '最高连击'}
            </div>
            <div className="font-display text-xl font-bold text-[#d97706] tabular-nums mt-0.5">
              {isEndless ? hud.score : `x${hud.bestCombo}`}
            </div>
          </div>
        </div>

        {/* Action CTAs */}
        <div className="mt-6 flex flex-col gap-2.5">
          {isPaused && (
            <>
              <button
                type="button"
                onClick={onResume}
                className="w-full min-h-[48px] py-3 rounded-2xl bg-[#22b573] hover:bg-[#1ca065] text-white font-display text-lg font-bold border-2 border-[#168452] shadow-[0_4px_0_#157c4d] cursor-pointer"
              >
                继续指挥
              </button>
              <button
                type="button"
                onClick={() => {
                  onResetCamera();
                  onResume();
                }}
                className="sm:hidden w-full min-h-[44px] py-2.5 rounded-2xl bg-[#fff7e6] hover:bg-[#feebc8] text-[#8a4b08] font-bold text-sm border-2 border-[#e0a83b] cursor-pointer"
              >
                重置镜头视角
              </button>
            </>
          )}

          {isVictory && (
            <button
              type="button"
              data-start="true"
              onClick={onNextLevel}
              className="w-full py-3 rounded-2xl bg-[#22b573] hover:bg-[#1ca065] text-white font-display text-lg font-bold border-2 border-[#168452] shadow-[0_4px_0_#157c4d] cursor-pointer"
            >
              前往第 {hud.level + 1} 关
            </button>
          )}

          {!isVictory && !isPaused && (
            <button
              type="button"
              data-start="true"
              onClick={onRestart}
              className="w-full py-3 rounded-2xl bg-[#f25c54] hover:bg-[#dc4941] text-white font-display text-lg font-bold border-2 border-[#c23b34] shadow-[0_4px_0_#b5332d] cursor-pointer"
            >
              {isEndless ? '再次无尽值班' : '重新挑战本关'}
            </button>
          )}

          <div className="grid grid-cols-2 gap-2.5">
            {(isPaused || isVictory) && (
              <button
                type="button"
                onClick={onRestart}
                className="py-2.5 rounded-2xl bg-[#eef4f8] hover:bg-[#dfe9f2] text-[#243b53] font-bold text-sm border-2 border-[#cfdce8] cursor-pointer"
              >
                {isEndless ? '重新值班' : '重玩本关'}
              </button>
            )}
            <button
              type="button"
              onClick={onBackToTitle}
              className={`${
                !isPaused && !isVictory ? 'col-span-2' : ''
              } py-2.5 rounded-2xl bg-[#eef4f8] hover:bg-[#dfe9f2] text-[#243b53] font-bold text-sm border-2 border-[#cfdce8] cursor-pointer`}
            >
              返回主界面
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
