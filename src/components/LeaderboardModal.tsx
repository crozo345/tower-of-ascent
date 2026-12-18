import React, { useState } from 'react';
import { Calendar, Check, Crown, Globe, Pencil, Trophy, WifiOff, X } from 'lucide-react';
import type {
  GameMode,
  Language,
  LeaderboardEntry,
  LeaderboardPeriod,
  LeaderboardSourceStatus,
} from '../types/game';
import { CHARACTER_SKINS } from '../game/constants';
import { runnerPortraits } from '../game/CharacterMesh';
import { formatTimeMs, getBestEntriesForMode } from '../storage/persistence';
import { t } from '../i18n/translations';

interface LeaderboardModalProps {
  entries: LeaderboardEntry[];
  weeklyEntries?: LeaderboardEntry[];
  status: LeaderboardSourceStatus;
  initialMode: GameMode;
  language: Language;
  currentPlayerId?: string;
  nickname?: string;
  onChangeNickname?: (next: string) => void;
  onModeChange?: (mode: GameMode) => void;
  onClose: () => void;
}

export const LeaderboardModal: React.FC<LeaderboardModalProps> = ({
  entries,
  weeklyEntries,
  status,
  initialMode,
  language,
  currentPlayerId,
  nickname,
  onChangeNickname,
  onModeChange,
  onClose,
}) => {
  const [tab, setTab] = useState<GameMode>(initialMode);
  const [period, setPeriod] = useState<LeaderboardPeriod>('weekly');
  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState(nickname ?? '');
  const [nameError, setNameError] = useState(false);
  const sourceList = period === 'weekly' && weeklyEntries ? weeklyEntries : entries;
  const runs = getBestEntriesForMode(sourceList, tab, 10, period);
  const isAr = language === 'ar';

  const handleSelectTab = (next: GameMode) => {
    setTab(next);
    onModeChange?.(next);
  };

  const handleSaveName = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = draftName.replace(/[^A-Za-z0-9_-]/g, '').trim().slice(0, 16);
    if (!/^[A-Za-z][A-Za-z0-9_-]{2,15}$/.test(cleaned)) {
      setNameError(true);
      return;
    }
    setNameError(false);
    onChangeNickname?.(cleaned);
    setEditingName(false);
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card crozo-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title-icon">
            <Trophy size={22} className="accent-amber" />
            <h2>{t(language, 'bestTimes')}</h2>
          </div>
          <button
            type="button"
            className="icon-close-btn"
            onClick={onClose}
            aria-label={t(language, 'close')}
          >
            <X size={20} />
          </button>
        </div>

        <div className={`lb-status-banner ${status === 'online' ? 'online' : 'offline'}`}>
          {status === 'online' ? <Globe size={15} /> : <WifiOff size={15} />}
          <span>
            {status === 'online'
              ? t(language, 'globalOnline')
              : t(language, 'globalOffline')}
          </span>
        </div>

        {/* Inline Player Identity & Display Name Bar */}
        {nickname && onChangeNickname && (
          <div className="lb-player-identity">
            {editingName ? (
              <form className="lb-name-form" onSubmit={handleSaveName}>
                <input
                  type="text"
                  className="alias-input"
                  value={draftName}
                  maxLength={16}
                  autoFocus
                  placeholder="Player1024"
                  onChange={(e) => {
                    setDraftName(e.target.value.replace(/[^A-Za-z0-9_-]/g, ''));
                    setNameError(false);
                  }}
                />
                <button type="submit" className="btn-primary lb-name-save" aria-label="Save">
                  <Check size={16} />
                </button>
                <button
                  type="button"
                  className="btn-ghost lb-name-cancel"
                  onClick={() => {
                    setEditingName(false);
                    setNameError(false);
                  }}
                  aria-label="Cancel"
                >
                  <X size={16} />
                </button>
              </form>
            ) : (
              <div className="lb-name-display">
                <span>
                  {isAr ? 'اسمك:' : 'Your Name:'} <strong>{nickname}</strong>
                </span>
                <button
                  type="button"
                  className="btn-ghost lb-name-edit-btn"
                  onClick={() => {
                    setDraftName(nickname);
                    setEditingName(true);
                  }}
                >
                  <Pencil size={13} /> {isAr ? 'تعديل' : 'Edit'}
                </button>
              </div>
            )}
            {nameError && (
              <small className="lb-name-err">
                {isAr ? '٣–١٦ حرفًا إنجليزيًا (يبدأ بحرف)' : '3–16 English chars (starts with A–Z)'}
              </small>
            )}
          </div>
        )}

        <div className="segmented-control lb-mode-tabs">
          <button
            type="button"
            className={period === 'weekly' ? 'active' : ''}
            onClick={() => setPeriod('weekly')}
          >
            <Calendar size={14} style={{ display: 'inline', verticalAlign: '-2px', marginInlineEnd: 5 }} />
            {isAr ? 'أفضل هذا الأسبوع' : 'This Week'}
          </button>
          <button
            type="button"
            className={period === 'alltime' ? 'active' : ''}
            onClick={() => setPeriod('alltime')}
          >
            <Trophy size={14} style={{ display: 'inline', verticalAlign: '-2px', marginInlineEnd: 5 }} />
            {isAr ? 'الأفضل في كل الأوقات' : 'All-Time'}
          </button>
        </div>

        <div className="segmented-control lb-mode-tabs">
          <button
            type="button"
            className={tab === 'checkpoint' ? 'active' : ''}
            onClick={() => handleSelectTab('checkpoint')}
          >
            {t(language, 'modeCheckpoint')}
          </button>
          <button
            type="button"
            className={tab === 'classic' ? 'active' : ''}
            onClick={() => handleSelectTab('classic')}
          >
            {t(language, 'modeClassic')}
          </button>
        </div>

        {runs.length === 0 ? (
          <p className="empty-records lb-empty">{t(language, 'noRecords')}</p>
        ) : (
          <ul className="records-list lb-list">
            {runs.map((entry, idx) => {
              const rank = idx + 1;
              const charId = entry.characterId === 'girl' ? 'girl' : 'boy';
              const portrait = runnerPortraits[charId];
              const skin =
                CHARACTER_SKINS.find((s) => s.id === entry.skinId) ?? CHARACTER_SKINS[0];
              const isMe = Boolean(currentPlayerId && entry.playerId === currentPlayerId);
              const rankClass =
                rank === 1 ? 'rank-gold' : rank === 2 ? 'rank-silver' : rank === 3 ? 'rank-bronze' : '';
              return (
                <li
                  key={entry.id}
                  className={`record-row lb-entry-row ${rankClass} ${isMe ? 'is-me' : ''}`}
                >
                  <span className={`record-rank ${rankClass}`}>
                    {rank === 1 ? <Crown size={15} /> : `#${rank}`}
                  </span>
                  <span
                    className="lb-avatar-badge"
                    style={{
                      borderColor: entry.outfit?.jacketColor || entry.outfit?.tshirtColor || skin.accent,
                      boxShadow: entry.showHalo !== false ? `0 0 8px ${entry.outfit?.jacketColor || skin.primary}` : 'none',
                    }}
                    title={charId === 'girl' ? 'Maya' : 'Leo'}
                  >
                    {portrait ? (
                      <img src={portrait} alt={charId === 'girl' ? 'Maya' : 'Leo'} />
                    ) : (
                      <span>{charId === 'girl' ? 'M' : 'L'}</span>
                    )}
                  </span>
                  <span className="record-name">
                    {entry.nickname}
                    {isMe && <em className="lb-you-pill">{isAr ? 'أنت' : 'YOU'}</em>}
                  </span>
                  <span className="record-time mono-time">
                    {formatTimeMs(entry.timeMs)}
                  </span>
                  <span className="record-falls">
                    {entry.falls} {t(language, 'fallsLabel')}
                  </span>
                </li>
              );
            })}
          </ul>
        )}

        <button type="button" className="btn-primary full-width" onClick={onClose}>
          {t(language, 'close')}
        </button>
      </div>
    </div>
  );
};
