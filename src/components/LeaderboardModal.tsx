import React, { useState } from 'react';
import { Globe, Trophy, WifiOff, X } from 'lucide-react';
import type {
  GameMode,
  Language,
  LeaderboardEntry,
  LeaderboardSourceStatus,
} from '../types/game';
import { formatTimeMs, getBestEntriesForMode } from '../storage/persistence';
import { t } from '../i18n/translations';

interface LeaderboardModalProps {
  entries: LeaderboardEntry[];
  status: LeaderboardSourceStatus;
  initialMode: GameMode;
  language: Language;
  onModeChange?: (mode: GameMode) => void;
  onClose: () => void;
}

export const LeaderboardModal: React.FC<LeaderboardModalProps> = ({
  entries,
  status,
  initialMode,
  language,
  onModeChange,
  onClose,
}) => {
  const [tab, setTab] = useState<GameMode>(initialMode);
  const runs = getBestEntriesForMode(entries, tab, 10);

  const handleSelectTab = (next: GameMode) => {
    setTab(next);
    onModeChange?.(next);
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
            {runs.map((entry, idx) => (
              <li key={entry.id} className="record-row">
                <span className="record-rank">#{idx + 1}</span>
                <span className="record-name">{entry.nickname}</span>
                <span className="record-time mono-time">
                  {formatTimeMs(entry.timeMs)}
                </span>
                <span className="record-falls">
                  {entry.falls} {t(language, 'fallsLabel')}
                </span>
              </li>
            ))}
          </ul>
        )}

        <button type="button" className="btn-primary full-width" onClick={onClose}>
          {t(language, 'close')}
        </button>
      </div>
    </div>
  );
};
