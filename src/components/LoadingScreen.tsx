import React from 'react';
import { Crown } from 'lucide-react';

interface LoadingScreenProps {
  progress: number; // 0..100
  stageLabel: string;
  fadingOut: boolean;
}

/**
 * Commercial Pre-Launch Loading Screen.
 * Reserves the official CROZO STUDIOS & TOWER OF ASCENT branding cleanly for loading/menu.
 */
export const LoadingScreen: React.FC<LoadingScreenProps> = ({
  progress,
  stageLabel,
  fadingOut,
}) => {
  const clamped = Math.max(0, Math.min(100, Math.round(progress)));

  return (
    <div className={`loading-screen ${fadingOut ? 'fade-out' : ''}`} dir="ltr">
      <div className="loading-card">
        <div className="crozo-studio-badge loading-studio">
          <Crown size={18} className="crozo-red-icon" fill="currentColor" />
          <span className="crozo-brand-white">CROZO</span>
          <span className="crozo-brand-red">STUDIOS</span>
        </div>

        <h1 className="loading-logo">
          TOWER <span>OF ASCENT</span>
        </h1>
        <p className="loading-subtitle">3D VERTICAL PARKOUR EXPERIENCE</p>

        <div className="loading-bar-track" role="progressbar" aria-valuenow={clamped} aria-valuemin={0} aria-valuemax={100}>
          <div className="loading-bar-fill" style={{ width: `${clamped}%` }} />
        </div>

        <div className="loading-meta">
          <span>{stageLabel}</span>
          <strong className="mono-time">{clamped}%</strong>
        </div>
      </div>
    </div>
  );
};
