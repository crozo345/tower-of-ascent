import React from 'react';
import { Home, Play, RotateCcw, Settings } from 'lucide-react';
import type { Language } from '../types/game';
import { t } from '../i18n/translations';

interface PauseModalProps {
  language: Language;
  onResume: () => void;
  onRestart: () => void;
  onSettings: () => void;
  onMainMenu: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  language,
  onResume,
  onRestart,
  onSettings,
  onMainMenu,
}) => {
  return (
    <div className="modal-backdrop">
      <div className="modal-card pause-card">
        <h2>{t(language, 'pausedTitle')}</h2>

        <div className="modal-btn-stack">
          <button type="button" className="btn-primary" onClick={onResume}>
            <Play size={18} fill="currentColor" />
            <span>{t(language, 'resume')}</span>
          </button>

          <button type="button" className="btn-secondary" onClick={onRestart}>
            <RotateCcw size={18} />
            <span>{t(language, 'restart')}</span>
          </button>

          <button type="button" className="btn-secondary" onClick={onSettings}>
            <Settings size={18} />
            <span>{t(language, 'settings')}</span>
          </button>

          <button type="button" className="btn-ghost" onClick={onMainMenu}>
            <Home size={18} />
            <span>{t(language, 'mainMenu')}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
