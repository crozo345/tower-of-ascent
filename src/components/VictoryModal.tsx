import React from 'react';
import { Coins, Home, RotateCcw, Skull, Sparkles, Timer, Trophy } from 'lucide-react';
import type { Language, LeaderboardEntry, RunStats } from '../types/game';
import { CHARACTER_SKINS } from '../game/constants';
import { runnerPortraits } from '../game/CharacterMesh';
import { formatTimeMs, getBestEntriesForMode } from '../storage/persistence';
import { t } from '../i18n/translations';

interface VictoryModalProps {
  stats: RunStats;
  leaderboard: LeaderboardEntry[];
  language: Language;
  onPlayAgain: () => void;
  onMainMenu: () => void;
}

export const VictoryModal: React.FC<VictoryModalProps> = ({
  stats,
  leaderboard,
  language,
  onPlayAgain,
  onMainMenu,
}) => {
  const bestRuns = getBestEntriesForMode(leaderboard, stats.mode, 5);

  return (
    <div className="modal-backdrop">
      <div className="modal-card victory-card">
        <div className="victory-trophy-wrap">
          <Trophy size={48} className="accent-amber" />
        </div>

        {stats.isNewBest && (
          <div className="new-best-pill">
            <Sparkles size={15} />
            <span>{t(language, 'newBestBadge')}</span>
          </div>
        )}

        <h2>{t(language, 'victoryTitle')}</h2>
        <p className="victory-subtitle">{t(language, 'victorySubtitle')}</p>

        <div className="victory-stats-grid">
          <div className="victory-stat-box">
            <Timer size={18} className="accent-cyan" />
            <small>{t(language, 'finalTime')}</small>
            <strong className="mono-time">{formatTimeMs(stats.elapsedMs)}</strong>
          </div>

          <div className="victory-stat-box">
            <Skull size={18} className="accent-rose" />
            <small>{t(language, 'totalFalls')}</small>
            <strong>{stats.falls}</strong>
          </div>

          <div className="victory-stat-box">
            <Coins size={18} className="accent-amber" />
            <small>{t(language, 'coinsLabel')}</small>
            <strong className="mono-time">
              +{stats.coinsCollected} ({stats.walletCoins})
            </strong>
          </div>
        </div>

        {typeof stats.globalRank === 'number' && stats.globalRank > 0 && (
          <div className="stat-best-banner">
            <Trophy size={18} className="accent-amber" />
            <span>{t(language, 'globalRankLabel')}:</span>
            <strong className="mono-time">#{stats.globalRank}</strong>
          </div>
        )}

        {bestRuns.length > 0 && (
          <div className="victory-leaderboard">
            <h4>{t(language, 'bestTimes')}</h4>
            <ul className="records-list">
              {bestRuns.map((entry, idx) => {
                const charId = entry.characterId === 'girl' ? 'girl' : 'boy';
                const portrait = runnerPortraits[charId];
                const skin =
                  CHARACTER_SKINS.find((s) => s.id === entry.skinId) ?? CHARACTER_SKINS[0];
                return (
                  <li key={entry.id} className="record-row lb-entry-row">
                    <span className="record-rank">#{idx + 1}</span>
                    <span
                      className="lb-avatar-badge"
                      style={{ borderColor: skin.accent }}
                    >
                      {portrait ? (
                        <img src={portrait} alt={charId === 'girl' ? 'Maya' : 'Leo'} />
                      ) : (
                        <span>{charId === 'girl' ? 'M' : 'L'}</span>
                      )}
                    </span>
                    <span className="record-name">{entry.nickname}</span>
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
          </div>
        )}

        <div className="modal-btn-row">
          <button type="button" className="btn-primary" onClick={onPlayAgain}>
            <RotateCcw size={18} />
            <span>{t(language, 'playAgain')}</span>
          </button>

          <button type="button" className="btn-secondary" onClick={onMainMenu}>
            <Home size={18} />
            <span>{t(language, 'mainMenu')}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
