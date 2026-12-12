import React from 'react';
import { BarChart3, Mountain, PlayCircle, Skull, Timer, Trophy, X } from 'lucide-react';
import type { Language, LifetimeStats } from '../types/game';
import { TOTAL_FLOORS } from '../game/constants';
import { formatTimeMs } from '../storage/persistence';
import { t } from '../i18n/translations';

interface StatsModalProps {
  stats: LifetimeStats;
  language: Language;
  onClose: () => void;
}

export const StatsModal: React.FC<StatsModalProps> = ({
  stats,
  language,
  onClose,
}) => {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card crozo-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title-icon">
            <BarChart3 size={22} className="crozo-red-icon" />
            <h2>{t(language, 'statsTitle')}</h2>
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

        <div className="stats-modal-grid">
          <div className="stat-tile">
            <PlayCircle size={20} className="accent-cyan" />
            <small>{t(language, 'runsStarted')}</small>
            <strong>{stats.runsStarted}</strong>
          </div>

          <div className="stat-tile">
            <Trophy size={20} className="accent-amber" />
            <small>{t(language, 'runsCompleted')}</small>
            <strong>{stats.runsCompleted}</strong>
          </div>

          <div className="stat-tile">
            <Mountain size={20} className="accent-emerald" />
            <small>{t(language, 'highestFloor')}</small>
            <strong>
              {stats.highestFloorReached} / {TOTAL_FLOORS}
            </strong>
          </div>

          <div className="stat-tile">
            <Skull size={20} className="accent-rose" />
            <small>{t(language, 'totalFalls')}</small>
            <strong>{stats.totalFalls}</strong>
          </div>
        </div>

        <div className="stat-best-banner">
          <Timer size={20} className="accent-amber" />
          <span>{t(language, 'bestTime')}:</span>
          <strong className="mono-time">
            {stats.bestTimeMs !== null ? formatTimeMs(stats.bestTimeMs) : '--:--.--'}
          </strong>
        </div>

        <button type="button" className="btn-primary full-width" onClick={onClose}>
          {t(language, 'close')}
        </button>
      </div>
    </div>
  );
};
