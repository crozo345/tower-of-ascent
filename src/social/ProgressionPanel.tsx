import React, { useEffect, useState } from 'react';
import {
  Award,
  Check,
  Clock,
  Coins,
  Crown,
  Flame,
  Hand,
  Lock,
  Sparkles,
  Target,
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

function missionIcon(id: MissionId) {
  if (id === 'daily_coins_10') return Coins;
  if (id === 'daily_slap_3') return Hand;
  if (id === 'daily_fire_zone') return Flame;
  if (id === 'daily_tower_win') return Crown;
  return Target;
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

  const xpPct = Math.max(2, Math.min(100, Math.round((data.xpIntoLevel / Math.max(1, data.xpForNextLevel)) * 100)));
  const activeTitleDef = TITLE_MAP.get(data.activeTitle) ?? TITLES[0];
  const claimableMissions = data.missions.filter((m) => m.completed && !m.claimed).length;
  const claimableAchs = data.achievements.filter((a) => a.unlocked && !a.claimed).length;
  const unlockedAchSet = new Set(data.achievements.filter((a) => a.unlocked).map((a) => a.id));

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        className="modal-card prog-modal"
        dir={ar ? 'rtl' : 'ltr'}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <h2 style={{ display: 'flex', alignItems: 'center', gap: 8, margin: 0 }}>
            <Award size={22} className="modal-title-icon" />
            <span>{ar ? 'التقدّم والمهام' : 'Progression & Missions'}</span>
          </h2>
          <button aria-label={ar ? 'إغلاق' : 'Close'} className="icon-close-btn" onClick={onClose}>
            <X />
          </button>
        </div>

        {/* Hero Level & Animated XP Banner */}
        <div className="prog-hero">
          <div className="prog-lv-badge">
            <small>{ar ? 'المستوى' : 'LEVEL'}</small>
            <strong>{data.level}</strong>
          </div>
          <div className="prog-hero-info">
            <div className="prog-hero-top">
              <div className="prog-title-row">
                <h3 className="prog-player-name">{playerName || 'Player'}</h3>
                <span
                  className="prog-active-title"
                  style={{
                    color: activeTitleDef.color,
                    background: `${activeTitleDef.color}22`,
                    border: `1px solid ${activeTitleDef.color}66`,
                  }}
                >
                  {ar ? activeTitleDef.labelAr : activeTitleDef.labelEn}
                </span>
              </div>
              <span className="prog-xp-nums">
                {data.xpIntoLevel} / {data.xpForNextLevel} XP ({xpPct}%)
              </span>
            </div>
            <div className="prog-xp-track">
              <div className="prog-xp-fill" style={{ width: `${xpPct}%` }} />
            </div>
          </div>
        </div>

        {/* Vibrant Navigation Tabs */}
        <div className="prog-tabs" role="tablist">
          <button type="button" role="tab" aria-selected={tab === 'missions'} className={tab === 'missions' ? 'active' : ''} onClick={() => setTab('missions')}>
            <Target size={15} /> {ar ? 'المهام اليومية' : 'Missions'}
            {claimableMissions > 0 && <span className="prog-tab-count">{claimableMissions}</span>}
          </button>
          <button type="button" role="tab" aria-selected={tab === 'achievements'} className={tab === 'achievements' ? 'active' : ''} onClick={() => setTab('achievements')}>
            <Trophy size={15} /> {ar ? 'الإنجازات' : 'Achievements'}
            {claimableAchs > 0 && <span className="prog-tab-count">{claimableAchs}</span>}
          </button>
          <button type="button" role="tab" aria-selected={tab === 'rewards'} className={tab === 'rewards' ? 'active' : ''} onClick={() => setTab('rewards')}>
            <Crown size={15} /> {ar ? 'المكافآت' : 'Rewards'}
          </button>
          <button type="button" role="tab" aria-selected={tab === 'career'} className={tab === 'career' ? 'active' : ''} onClick={() => setTab('career')}>
            <Sparkles size={15} /> {ar ? 'مسيرتي' : 'Career'}
          </button>
        </div>

        <div className="prog-body">
          {tab === 'missions' && (
            <>
              <div className="prog-reset-row">
                <span>{ar ? 'أكمل المهام اليومية لجمع XP وعملات!' : 'Complete daily objectives for XP & coins!'}</span>
                <span className="prog-reset-pill">
                  <Clock size={12} /> {ar ? 'تجديد بعد' : 'Resets in'} {formatCountdown(resetLeft)}
                </span>
              </div>
              <div className="prog-grid">
                {data.missions.map((st) => {
                  const def = MISSION_MAP.get(st.id);
                  if (!def) return null;
                  const Icon = missionIcon(st.id);
                  const rar = RARITY_STYLE[def.rarity];
                  const pct = Math.min(100, Math.round((st.progress / Math.max(1, st.target)) * 100));
                  const canClaim = st.completed && !st.claimed;
                  return (
                    <div
                      key={st.id}
                      className={`prog-card ${canClaim ? 'ready' : ''} ${st.claimed ? 'claimed' : ''}`}
                    >
                      <div className="prog-card-head">
                        <div className="prog-card-icon" style={{ background: `linear-gradient(135deg, ${def.accent}, #1e293b)` }}>
                          <Icon size={21} />
                        </div>
                        <div className="prog-card-title">
                          <strong style={{ color: def.accent }}>{ar ? def.titleAr : def.titleEn}</strong>
                          <small>{ar ? def.descAr : def.descEn}</small>
                        </div>
                        <span
                          className="prog-rarity-tag"
                          style={{ color: rar.color, background: `${rar.color}22`, border: `1px solid ${rar.color}55` }}
                        >
                          {ar ? rar.labelAr : rar.labelEn}
                        </span>
                      </div>
                      <div className="prog-bar-wrap">
                        <div className="prog-bar">
                          <span style={{ width: `${pct}%`, background: `linear-gradient(90deg, ${def.accent}, #fde047)` }} />
                        </div>
                        <span className="prog-bar-num">
                          {st.progress}/{st.target}
                        </span>
                      </div>
                      <div className="prog-card-foot">
                        <div className="prog-rewards">
                          <span className="prog-reward-chip xp">+{def.xpReward} XP</span>
                          <span className="prog-reward-chip coins">
                            <Coins size={11} /> +{def.coinReward}
                          </span>
                        </div>
                        {canClaim ? (
                          <button type="button" className="prog-claim-btn" onClick={() => onClaimMission(st.id)}>
                            {ar ? 'استلام!' : 'CLAIM!'}
                          </button>
                        ) : st.claimed ? (
                          <span className="prog-state-chip done">
                            <Check size={12} /> {ar ? 'مُستلم' : 'Claimed'}
                          </span>
                        ) : (
                          <span className="prog-state-chip">{pct}%</span>
                        )}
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
                    className={`prog-card rarity-${def.rarity} ${canClaim ? 'ready' : ''} ${claimed ? 'claimed' : ''}`}
                  >
                    <div className="prog-card-head">
                      <div className="prog-card-icon" style={{ background: `linear-gradient(135deg, ${rar.color}, #1e1b4b)` }}>
                        <Icon size={21} />
                      </div>
                      <div className="prog-card-title">
                        <strong style={{ color: rar.color }}>{ar ? def.titleAr : def.titleEn}</strong>
                        <small>{ar ? def.descAr : def.descEn}</small>
                      </div>
                      <span
                        className="prog-rarity-tag"
                        style={{ color: rar.color, background: `${rar.color}22`, border: `1px solid ${rar.color}55` }}
                      >
                        {ar ? rar.labelAr : rar.labelEn}
                      </span>
                    </div>
                    <div className="prog-bar-wrap">
                      <div className="prog-bar">
                        <span style={{ width: `${unlocked ? 100 : pct}%`, background: `linear-gradient(90deg, ${rar.color}, #fff7ed)` }} />
                      </div>
                      <span className="prog-bar-num">
                        {unlocked ? `${def.target}/${def.target}` : `${progress}/${def.target}`}
                      </span>
                    </div>
                    <div className="prog-card-foot">
                      <div className="prog-rewards">
                        <span className="prog-reward-chip xp">+{def.xpReward} XP</span>
                        <span className="prog-reward-chip coins">
                          <Coins size={11} /> +{def.coinReward}
                        </span>
                      </div>
                      {canClaim ? (
                        <button type="button" className="prog-claim-btn" onClick={() => onClaimAchievement(def.id)}>
                          {ar ? 'استلام!' : 'CLAIM!'}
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
                <Crown size={15} style={{ color: '#fde047' }} /> {ar ? 'الألقاب (تظهر داخل اللعبة)' : 'Player Titles'}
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
                          <strong style={{ color: t.color }}>{ar ? t.labelAr : t.labelEn}</strong>
                          <small>{ar ? t.reqAr : t.reqEn}</small>
                        </div>
                        <span
                          className="prog-rarity-tag"
                          style={{ color: rar.color, background: `${rar.color}22`, border: `1px solid ${rar.color}55` }}
                        >
                          {ar ? rar.labelAr : rar.labelEn}
                        </span>
                      </div>
                      <div className="prog-card-foot">
                        {unlocked ? (
                          <button
                            type="button"
                            className={active ? 'btn-secondary' : 'btn-primary'}
                            style={{ padding: '6px 14px', fontSize: '0.78rem', width: '100%' }}
                            disabled={active}
                            onClick={() => onSetTitle(t.id)}
                          >
                            {active ? (ar ? 'مُفعّل حاليًا' : 'Equipped') : ar ? 'تفعيل اللقب' : 'Equip Title'}
                          </button>
                        ) : (
                          <span className="prog-state-chip" style={{ width: '100%', textAlign: 'center' }}>
                            <Lock size={11} /> {ar ? t.reqAr : t.reqEn}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              <h4 className="prog-section-title" style={{ marginTop: 8 }}>
                <Sparkles size={15} style={{ color: '#38bdf8' }} /> {ar ? 'أزياء المستوى' : 'Level Milestone Skins'}
              </h4>
              <div className="prog-grid">
                {SKIN_MILESTONES.map((sk) => {
                  const unlocked = data.level >= sk.unlockLevel || Boolean(sk.unlockAch && unlockedAchSet.has(sk.unlockAch));
                  return (
                    <div key={sk.skinId} className={`prog-card ${unlocked ? 'claimed' : ''}`}>
                      <div className="prog-card-head">
                        <div className="prog-skin-swatch" style={{ background: `linear-gradient(135deg, ${sk.color}, #0f172a)` }} />
                        <div className="prog-card-title">
                          <strong style={{ color: sk.color }}>{ar ? sk.nameAr : sk.nameEn}</strong>
                          <small>
                            {ar ? `يُفتح عند المستوى ${sk.unlockLevel}` : `Unlock at Level ${sk.unlockLevel}`}
                          </small>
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
                <strong style={{ color: '#38bdf8' }}>{formatTime(data.bestTimeSec)}</strong>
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
                <strong style={{ color: '#a78bfa' }}>{data.maxFloor}/10</strong>
                <span>{ar ? 'أعلى طابق' : 'Highest Floor'}</span>
              </div>
              <div className="prog-stat-box">
                <strong style={{ color: '#fb923c' }}>{data.totalCheckpoints}</strong>
                <span>{ar ? 'نقاط الحفظ' : 'Checkpoints'}</span>
              </div>
              <div className="prog-stat-box">
                <strong style={{ color: '#fde047' }}>{data.xp}</strong>
                <span>{ar ? 'إجمالي XP' : 'Total XP'}</span>
              </div>
              <div className="prog-stat-box">
                <strong style={{ color: data.visitedFire ? '#34d399' : '#94a3b8' }}>
                  {data.visitedFire ? '✓' : '—'}
                </strong>
                <span>{ar ? 'بركان النار' : 'Fire Volcano'}</span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
});
