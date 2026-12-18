import React, { useEffect, useState } from 'react';
import {
  Check,
  Clock,
  Coins,
  Flame,
  Gift,
  Hand,
  Lock,
  Mountain,
  RefreshCw,
  Sparkles,
  Star,
  Target,
  TrendingUp,
  Trophy,
  X,
  Zap,
} from 'lucide-react';
import {
  ACHIEVEMENTS,
  MISSION_MAP,
  RARITY_STYLE,
  SKIN_MILESTONES,
  TITLES,
  TITLE_MAP,
  type AchievementId,
  type MissionId,
  type ProgressionSnapshot,
  type TitleId,
} from './progression';
import './progression.css';

type ProgTab = 'missions' | 'achievements' | 'rewards' | 'career';

function formatCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function formatTime(sec: number | null): string {
  if (sec === null || !Number.isFinite(sec)) return '—';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

function missionVisual(id: MissionId): {
  Icon: typeof Target;
  bg: string;
  tint: string;
  bar: string;
} {
  if (id === 'daily_coins_10') {
    return { Icon: Coins, bg: 'linear-gradient(145deg,#fbbf24,#b45309)', tint: 'tint-gold', bar: '#f59e0b' };
  }
  if (id === 'daily_cp_3' || id === 'daily_floor_5') {
    return { Icon: TrendingUp, bg: 'linear-gradient(145deg,#38bdf8,#1d4ed8)', tint: 'tint-blue', bar: '#3b82f6' };
  }
  if (id === 'daily_slap_3') {
    return { Icon: Hand, bg: 'linear-gradient(145deg,#f472b6,#be185d)', tint: 'tint-pink', bar: '#ec4899' };
  }
  if (id === 'daily_fire_zone') {
    return { Icon: Flame, bg: 'linear-gradient(145deg,#fb923c,#c2410c)', tint: 'tint-orange', bar: '#f97316' };
  }
  return { Icon: Mountain, bg: 'linear-gradient(145deg,#34d399,#047857)', tint: 'tint-green', bar: '#10b981' };
}

function achIcon(id: AchievementId) {
  if (id === 'ach_first_coin' || id === 'ach_coin_hunter') return Coins;
  if (id === 'ach_slap_starter' || id === 'ach_slap_master') return Hand;
  if (id === 'ach_explorer') return Flame;
  if (id === 'ach_speedrunner') return Zap;
  if (id === 'ach_no_falls') return Sparkles;
  return Trophy;
}

export const ProgressionPanel = React.memo(function ProgressionPanel({
  data,
  playerName,
  ar,
  onClose,
  onClaimMission,
  onClaimAchievement,
  onSetTitle,
}: {
  data: ProgressionSnapshot;
  playerName: string;
  ar: boolean;
  onClose: () => void;
  onClaimMission: (missionId: MissionId) => void;
  onClaimAchievement: (achId: AchievementId) => void;
  onSetTitle: (titleId: TitleId) => void;
}) {
  const [tab, setTab] = useState<ProgTab>('missions');
  const [resetLeft, setResetLeft] = useState(data.nextResetMs);

  useEffect(() => {
    setResetLeft(data.nextResetMs);
    const tick = window.setInterval(() => {
      setResetLeft((prev) => Math.max(0, prev - 1000));
    }, 1000);
    return () => window.clearInterval(tick);
  }, [data.nextResetMs, data.day]);

  const rawPct = Math.round((data.xpIntoLevel / Math.max(1, data.xpForNextLevel)) * 100);
  const xpPct = Math.max(0, Math.min(100, rawPct));
  const activeTitleDef = TITLE_MAP.get(data.activeTitle) ?? TITLES[0];
  const claimableMissions = data.missions.filter((m) => m.completed && !m.claimed).length;
  const claimableAchs = data.achievements.filter((a) => a.unlocked && !a.claimed).length;
  const unlockedAchSet = new Set(data.achievements.filter((a) => a.unlocked).map((a) => a.id));

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="prog-modal-wrap"
        dir={ar ? 'rtl' : 'ltr'}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Elevated Red Header Ribbon (no crown logo!) */}
        <div className="prog-ribbon">
          <TrendingUp size={22} strokeWidth={2.8} />
          <h2>{ar ? 'التقدّم والمهام' : 'Progression & Missions'}</h2>
        </div>

        {/* Circular Red Close Button */}
        <button
          type="button"
          aria-label={ar ? 'إغلاق' : 'Close'}
          className="prog-close-btn"
          onClick={onClose}
        >
          <X size={22} strokeWidth={3} />
        </button>

        <div role="dialog" aria-modal="true" className="modal-card prog-modal">
          {/* Hero Level & XP Banner */}
          <div className="prog-hero">
            <div className="prog-lv-badge">
              <small>{ar ? 'المستوى' : 'LEVEL'}</small>
              <strong>{data.level}</strong>
            </div>
            <div className="prog-hero-info">
              <div className="prog-hero-top">
                <div className="prog-title-row">
                  <h3 className="prog-player-name">{playerName || 'Player'}</h3>
                  <span className="prog-active-title">
                    {ar ? activeTitleDef.labelAr : activeTitleDef.labelEn}
                  </span>
                </div>
                <span className="prog-xp-nums">
                  {data.xpIntoLevel} / {data.xpForNextLevel} XP{' '}
                  <span className="prog-xp-pct">({xpPct}%)</span>
                </span>
              </div>
              <div className="prog-xp-track">
                <div className="prog-xp-fill" style={{ width: `${xpPct}%` }}>
                  {xpPct > 0 && <span className="prog-xp-knob" />}
                </div>
              </div>
            </div>
          </div>

          {/* 4 Tactile Pill Navigation Tabs */}
          <div className="prog-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'missions'}
              className={tab === 'missions' ? 'active' : ''}
              onClick={() => setTab('missions')}
            >
              <Target size={16} /> {ar ? 'المهام' : 'Missions'}
              {claimableMissions > 0 && <span className="prog-tab-count">{claimableMissions}</span>}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'achievements'}
              className={tab === 'achievements' ? 'active' : ''}
              onClick={() => setTab('achievements')}
            >
              <Trophy size={16} /> {ar ? 'الإنجازات' : 'Achievements'}
              {claimableAchs > 0 && <span className="prog-tab-count">{claimableAchs}</span>}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'rewards'}
              className={tab === 'rewards' ? 'active' : ''}
              onClick={() => setTab('rewards')}
            >
              <Gift size={16} /> {ar ? 'المكافآت' : 'Rewards'}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'career'}
              className={tab === 'career' ? 'active' : ''}
              onClick={() => setTab('career')}
            >
              <Star size={16} /> {ar ? 'مسيرتي' : 'Career'}
            </button>
          </div>

          <div className="prog-body">
            {tab === 'missions' && (
              <>
                <div className="prog-reset-row">
                  <span className="prog-obj-label">
                    <Clock size={14} style={{ color: '#ef4444' }} />
                    {ar ? 'أكمل المهام اليومية لجمع XP وعملات!' : 'Complete daily objectives for XP & coins!'}
                  </span>
                  <span className="prog-reset-pill">
                    <RefreshCw size={12} style={{ color: '#60a5fa' }} />
                    {ar ? 'تجديد بعد' : 'Resets in'} <strong>{formatCountdown(resetLeft)}</strong>
                  </span>
                </div>

                <div className="prog-mission-grid">
                  {data.missions.map((st) => {
                    const def = MISSION_MAP.get(st.id);
                    if (!def) return null;
                    const vis = missionVisual(st.id);
                    const Icon = vis.Icon;
                    const rar = RARITY_STYLE[def.rarity];
                    const pct = Math.min(100, Math.round((st.progress / Math.max(1, st.target)) * 100));
                    const canClaim = st.completed && !st.claimed;
                    return (
                      <div
                        key={st.id}
                        className={`prog-card ${vis.tint} ${canClaim ? 'ready' : ''} ${st.claimed ? 'claimed' : ''}`}
                      >
                        <div className="prog-card-head">
                          <div className="prog-card-icon" style={{ background: vis.bg }}>
                            <Icon size={28} strokeWidth={2.3} />
                          </div>
                          <div className="prog-card-title">
                            <div className="prog-card-title-top">
                              <strong>{ar ? def.titleAr : def.titleEn}</strong>
                              <span
                                className="prog-rarity-tag"
                                style={{
                                  color: rar.color,
                                  background: `${rar.color}20`,
                                  border: `1px solid ${rar.color}55`,
                                }}
                              >
                                {ar ? rar.labelAr : rar.labelEn}
                              </span>
                            </div>
                            <small>{ar ? def.descAr : def.descEn}</small>
                          </div>
                        </div>

                        <div className="prog-bar-wrap">
                          <div className="prog-bar">
                            <span style={{ width: `${pct}%`, background: vis.bar }} />
                          </div>
                          <span className="prog-bar-num">
                            {st.progress}/{st.target}
                          </span>
                        </div>

                        <div className="prog-card-foot">
                          <div className="prog-rewards">
                            <span className="prog-reward-chip xp">
                              <Star size={12} fill="currentColor" /> +{def.xpReward} XP
                            </span>
                            <span className="prog-reward-chip coins">
                              <Coins size={12} /> +{def.coinReward}
                            </span>
                          </div>
                          {canClaim ? (
                            <button type="button" className="prog-claim-btn" onClick={() => onClaimMission(st.id)}>
                              {ar ? 'استلام' : 'Claim'}
                            </button>
                          ) : st.claimed ? (
                            <span className="prog-state-chip done">
                              <Check size={12} /> {ar ? 'مُستلم' : 'Claimed'}
                            </span>
                          ) : null}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}

            {tab === 'achievements' && (
              <div className="prog-grid">
                {ACHIEVEMENTS.map((def) => {
                  const st = data.achievements.find((a) => a.id === def.id);
                  const progress = st?.progress ?? 0;
                  const unlocked = Boolean(st?.unlocked);
                  const claimed = Boolean(st?.claimed);
                  const canClaim = unlocked && !claimed;
                  const rar = RARITY_STYLE[def.rarity];
                  const Icon = achIcon(def.id);
                  const pct = Math.min(100, Math.round((progress / Math.max(1, def.target)) * 100));
                  return (
                    <div
                      key={def.id}
                      className={`prog-card ${canClaim ? 'ready' : ''} ${claimed ? 'claimed' : ''}`}
                    >
                      <div className="prog-card-head">
                        <div className="prog-card-icon" style={{ background: `linear-gradient(145deg, ${rar.color}, #1e2438)` }}>
                          <Icon size={24} />
                        </div>
                        <div className="prog-card-title">
                          <div className="prog-card-title-top">
                            <strong>{ar ? def.titleAr : def.titleEn}</strong>
                            <span
                              className="prog-rarity-tag"
                              style={{ color: rar.color, background: `${rar.color}20`, border: `1px solid ${rar.color}55` }}
                            >
                              {ar ? rar.labelAr : rar.labelEn}
                            </span>
                          </div>
                          <small>{ar ? def.descAr : def.descEn}</small>
                        </div>
                      </div>

                      <div className="prog-bar-wrap">
                        <div className="prog-bar">
                          <span style={{ width: `${unlocked ? 100 : pct}%`, background: rar.color }} />
                        </div>
                        <span className="prog-bar-num">
                          {unlocked ? `${def.target}/${def.target}` : `${progress}/${def.target}`}
                        </span>
                      </div>

                      <div className="prog-card-foot">
                        <div className="prog-rewards">
                          <span className="prog-reward-chip xp">
                            <Star size={12} fill="currentColor" /> +{def.xpReward} XP
                          </span>
                          <span className="prog-reward-chip coins">
                            <Coins size={12} /> +{def.coinReward}
                          </span>
                        </div>
                        {canClaim ? (
                          <button type="button" className="prog-claim-btn" onClick={() => onClaimAchievement(def.id)}>
                            {ar ? 'استلام' : 'Claim'}
                          </button>
                        ) : claimed ? (
                          <span className="prog-state-chip done">
                            <Check size={12} /> {ar ? 'مفتوح' : 'Claimed'}
                          </span>
                        ) : (
                          <span className="prog-state-chip">
                            <Lock size={11} /> {ar ? 'مغلق' : 'Locked'}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {tab === 'rewards' && (
              <>
                <h4 className="prog-section-title">
                  <Star size={15} style={{ color: '#ef4444' }} /> {ar ? 'الألقاب (تظهر داخل اللعبة)' : 'Player Titles'}
                </h4>
                <div className="prog-grid">
                  {TITLES.map((t) => {
                    const unlocked = data.unlockedTitles.includes(t.id);
                    const active = data.activeTitle === t.id;
                    const rar = RARITY_STYLE[t.rarity];
                    return (
                      <div key={t.id} className={`prog-card ${active ? 'ready' : ''}`}>
                        <div className="prog-card-head">
                          <div className="prog-card-title">
                            <div className="prog-card-title-top">
                              <strong style={{ color: t.color }}>{ar ? t.labelAr : t.labelEn}</strong>
                              <span
                                className="prog-rarity-tag"
                                style={{ color: rar.color, background: `${rar.color}20`, border: `1px solid ${rar.color}55` }}
                              >
                                {ar ? rar.labelAr : rar.labelEn}
                              </span>
                            </div>
                            <small>{ar ? t.reqAr : t.reqEn}</small>
                          </div>
                        </div>
                        <div className="prog-card-foot">
                          {unlocked ? (
                            <button
                              type="button"
                              className={active ? 'btn-secondary' : 'prog-claim-btn'}
                              style={{ padding: '6px 14px', fontSize: '0.78rem', width: '100%' }}
                              disabled={active}
                              onClick={() => onSetTitle(t.id)}
                            >
                              {active ? (ar ? 'مُفعّل حاليًا' : 'Equipped') : ar ? 'تفعيل اللقب' : 'Equip Title'}
                            </button>
                          ) : (
                            <span className="prog-state-chip" style={{ width: '100%', justifyContent: 'center' }}>
                              <Lock size={11} /> {ar ? t.reqAr : t.reqEn}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <h4 className="prog-section-title" style={{ marginTop: 8 }}>
                  <Sparkles size={15} style={{ color: '#60a5fa' }} /> {ar ? 'أزياء المستوى' : 'Level Milestone Skins'}
                </h4>
                <div className="prog-grid">
                  {SKIN_MILESTONES.map((sk) => {
                    const unlocked = data.level >= sk.unlockLevel || Boolean(sk.unlockAch && unlockedAchSet.has(sk.unlockAch));
                    return (
                      <div key={sk.skinId} className={`prog-card ${unlocked ? 'claimed' : ''}`}>
                        <div className="prog-card-head" style={{ alignItems: 'center' }}>
                          <div className="prog-skin-swatch" style={{ background: `linear-gradient(135deg, ${sk.color}, #15192a)` }} />
                          <div className="prog-card-title">
                            <strong>{ar ? sk.nameAr : sk.nameEn}</strong>
                            <small>{ar ? `يُفتح عند المستوى ${sk.unlockLevel}` : `Unlock at Level ${sk.unlockLevel}`}</small>
                          </div>
                          <span className={`prog-state-chip ${unlocked ? 'done' : ''}`}>
                            {unlocked ? (ar ? 'مفتوح' : 'Unlocked') : `LV.${sk.unlockLevel}`}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}

            {tab === 'career' && (
              <div className="prog-career-grid">
                <div className="prog-stat-box">
                  <strong style={{ color: '#34d399' }}>{data.totalWins}</strong>
                  <span>{ar ? 'مرات الفوز' : 'Tower Wins'}</span>
                </div>
                <div className="prog-stat-box">
                  <strong style={{ color: '#60a5fa' }}>{formatTime(data.bestTimeSec)}</strong>
                  <span>{ar ? 'أفضل زمن' : 'Personal Best'}</span>
                </div>
                <div className="prog-stat-box">
                  <strong style={{ color: '#fbbf24' }}>{data.totalCoinsCollected}</strong>
                  <span>{ar ? 'إجمالي العملات' : 'Total Coins'}</span>
                </div>
                <div className="prog-stat-box">
                  <strong style={{ color: '#f472b6' }}>{data.totalSlaps}</strong>
                  <span>{ar ? 'إجمالي الصفعات' : 'Total Slaps'}</span>
                </div>
                <div className="prog-stat-box">
                  <strong style={{ color: '#f87171' }}>{data.maxFloor}/10</strong>
                  <span>{ar ? 'أعلى طابق' : 'Highest Floor'}</span>
                </div>
                <div className="prog-stat-box">
                  <strong style={{ color: '#fb923c' }}>{data.totalCheckpoints}</strong>
                  <span>{ar ? 'نقاط الحفظ' : 'Checkpoints'}</span>
                </div>
                <div className="prog-stat-box">
                  <strong style={{ color: '#e2e8f0' }}>{data.xp}</strong>
                  <span>{ar ? 'إجمالي XP' : 'Total XP'}</span>
                </div>
                <div className="prog-stat-box">
                  <strong style={{ color: data.visitedFire ? '#34d399' : '#64748b' }}>
                    {data.visitedFire ? '✓' : '—'}
                  </strong>
                  <span>{ar ? 'بركان النار' : 'Fire Volcano'}</span>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
});
