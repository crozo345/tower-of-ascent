import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Coins,
  Crosshair,
  Eye,
  Flag,
  Maximize2,
  Music,
  Pause,
  RotateCcw,
  Skull,
  Timer,
  AlertTriangle,
  ArrowUpCircle,
  Trophy,
  CheckCircle2,
  VolumeX,
} from 'lucide-react';
import type {
  GameMode,
  HudSnapshot,
  Language,
  ToastNotice,
} from '../types/game';
import { FLOOR_METAS, TOTAL_FLOORS } from '../game/constants';
import { formatTimeMs } from '../storage/persistence';
import { t } from '../i18n/translations';

const REVERSED_FLOOR_METAS = [...FLOOR_METAS].reverse();

interface HUDProps {
  online?:boolean;
  hud: HudSnapshot;
  mode: GameMode;
  language: Language;
  toast: ToastNotice | null;
  showTouchControls: boolean;
  musicEnabled?: boolean;
  onPause: () => void;
  onRespawn: () => void;
  onResetCamera: () => void;
  onTogglePov: () => void;
  onToggleShiftLock: () => void;
  onToggleMusic: () => void;
  onToggleFullscreen: () => void;
  onToggleDevFly?: () => void;
}

export const HUD: React.FC<HUDProps> = React.memo(({
  online,
  hud,
  mode,
  language,
  toast,
  showTouchControls,
  musicEnabled = true,
  onPause,
  onRespawn,
  onResetCamera,
  onTogglePov,
  onToggleShiftLock,
  onToggleMusic,
  onToggleFullscreen,
  onToggleDevFly,
}) => {
  const prevFloorRef = useRef<number>(0);
  const [floorBanner, setFloorBanner] = useState<{
    key: number;
    index: number;
    name: string;
    subtitle: string;
    color: string;
  } | null>(null);

  // Trigger sleek animated Floor Arrival Banner whenever climbing into a new floor!
  useEffect(() => {
    setFloorBanner(null);
    if (hud.currentFloor >= 1 && hud.currentFloor !== prevFloorRef.current) {
      const meta = FLOOR_METAS[hud.currentFloor - 1];
      if (meta && hud.currentFloor > prevFloorRef.current) {
        setFloorBanner({
          key: Date.now(),
          index: meta.index,
          name: language === 'ar' ? meta.nameAr : meta.nameEn,
          subtitle: language === 'ar' ? meta.subtitleAr : meta.subtitleEn,
          color: meta.accentColor,
        });
        const timer = window.setTimeout(() => setFloorBanner(null), 2400);
        prevFloorRef.current = hud.currentFloor;
        return () => clearTimeout(timer);
      }
    }
    prevFloorRef.current = hud.currentFloor;
    return undefined;
  }, [hud.currentFloor, language]);

  const currentMeta =
    hud.currentFloor >= 1 && hud.currentFloor <= TOTAL_FLOORS
      ? FLOOR_METAS[hud.currentFloor - 1]
      : null;

  const floorTitle = currentMeta
    ? `${t(language, 'floorLabel')} ${hud.currentFloor} / ${TOTAL_FLOORS}`
    : t(language, 'lobbyLabel');

  const floorName = currentMeta
    ? language === 'ar'
      ? currentMeta.nameAr
      : currentMeta.nameEn
    : '';

  return (
    <div className="hud-root">
      {/* Top Bar */}
      <div className="hud-top-bar">
        {/* Floor Pill */}
        <div
          className="hud-card hud-floor-pill"
          style={{
            borderColor: currentMeta ? currentMeta.accentColor : '#38bdf8',
          }}
        >
          <span
            className="floor-dot"
            style={{
              backgroundColor: currentMeta ? currentMeta.accentColor : '#38bdf8',
            }}
          />
          <div className="hud-floor-text">
            <strong>{floorTitle}</strong>
            {floorName && <small>{floorName}</small>}
          </div>
        </div>

        {/* Center Timer (Solo) + Coins + Falls + Checkpoint */}
        <div className="hud-center-stats">
          {!online && (
            <div className="hud-card hud-timer-pill">
              <Timer size={16} className="accent-cyan" />
              <span className="mono-time">{formatTimeMs(hud.elapsedMs)}</span>
            </div>
          )}

          <div className="hud-card hud-coins-pill" title={`${t(language, 'walletLabel')}: ${hud.walletCoins}`}>
            {hud.coinsCollected > 0 && <span className="coin-pop" key={hud.coinsCollected} aria-hidden="true">+1</span>}
            <Coins size={16} className="accent-amber" />
            <span className="mono-time">
              {online?hud.walletCoins:hud.coinsCollected}
              {!online&&<small> ({hud.walletCoins})</small>}
            </span>
          </div>

          <div className="hud-card hud-falls-pill">
            <Skull size={16} className="accent-rose" />
            <span>
              {t(language, 'fallsLabel')}: <strong>{hud.falls}</strong>
            </span>
          </div>

          {mode === 'checkpoint' && hud.checkpointFloor > 0 && (
            <div className="hud-card hud-cp-pill">
              <Flag size={15} className="accent-emerald" />
              <span>CP {hud.checkpointFloor}</span>
            </div>
          )}
        </div>

        {/* Quick Actions */}
        <div className="hud-actions">
          {import.meta.env.DEV && onToggleDevFly && (
            <button
              type="button"
              className={`hud-icon-btn hud-pov-btn ${hud.devFlyActive ? 'active' : ''}`}
              onClick={onToggleDevFly}
              title="Developer Fly Mode (F) — Dev Only"
              style={{
                borderColor: hud.devFlyActive ? '#fbbf24' : 'rgba(251,191,36,0.45)',
                color: hud.devFlyActive ? '#fef08a' : '#fbbf24',
                width: 'auto',
                padding: '0 10px',
                fontWeight: 800,
                fontSize: '0.72rem',
                letterSpacing: '0.04em',
              }}
            >
              {hud.devFlyActive ? 'FLY ON (F)' : 'DEV FLY'}
            </button>
          )}
          <button
            type="button"
            className={`hud-icon-btn hud-pov-btn ${hud.shiftLock ? 'active' : ''}`}
            onClick={onToggleShiftLock}
            title={language === 'ar' ? 'قفل الكاميرا Shift Lock (زر Ctrl)' : 'Shift Lock (Ctrl)'}
            aria-label="Shift Lock"
            aria-pressed={Boolean(hud.shiftLock)}
          >
            <Crosshair size={16} />
            <span className="pov-tag">SL</span>
          </button>
          <button
            type="button"
            className={`hud-icon-btn ${musicEnabled ? 'active' : ''}`}
            onClick={onToggleMusic}
            title={language === 'ar' ? (musicEnabled ? 'إيقاف الموسيقى' : 'تشغيل الموسيقى') : (musicEnabled ? 'Mute Music' : 'Play Music')}
            aria-label="Toggle Music"
            aria-pressed={musicEnabled}
          >
            {musicEnabled ? <Music size={17} /> : <VolumeX size={17} />}
          </button>
          <button
            type="button"
            className={`hud-icon-btn hud-pov-btn ${hud.isFirstPerson ? 'active' : ''}`}
            onClick={onTogglePov}
            title={t(language, 'togglePovBtn')}
            aria-label={t(language, 'togglePovBtn')}
            aria-pressed={hud.isFirstPerson}
          >
            <Eye size={16} />
            <span className="pov-tag">{hud.isFirstPerson ? '1P' : '3P'}</span>
          </button>
          <button
            type="button"
            className="hud-icon-btn"
            onClick={onResetCamera}
            title={t(language, 'resetCamBtn')}
            aria-label={t(language, 'resetCamBtn')}
          >
            <Camera size={18} />
          </button>
          <button
            type="button"
            className="hud-icon-btn"
            onClick={onRespawn}
            title={t(language, 'respawnBtn')}
            aria-label={t(language, 'respawnBtn')}
          >
            <RotateCcw size={18} />
          </button>
          <button
            type="button"
            className="hud-icon-btn"
            onClick={onToggleFullscreen}
            title={t(language, 'fullscreenBtn')}
            aria-label={t(language, 'fullscreenBtn')}
          >
            <Maximize2 size={17} />
          </button>
          <button
            type="button"
            className="hud-icon-btn hud-pause-btn"
            onClick={onPause}
            title={t(language, 'pauseBtn')}
            aria-label={t(language, 'pauseBtn')}
          >
            <Pause size={18} />
          </button>
        </div>
      </div>

      {/* Animated New Floor Arrival Banner */}
      {floorBanner && (
        <div
          key={floorBanner.key}
          className="floor-arrival-banner"
          style={{ borderColor: floorBanner.color }}
        >
          <span
            className="floor-arrival-tag"
            style={{ backgroundColor: floorBanner.color }}
          >
            {t(language, 'floorLabel')} {floorBanner.index}
          </span>
          <strong>{floorBanner.name}</strong>
          <small>{floorBanner.subtitle}</small>
        </div>
      )}

      {/* Subtle Center Crosshair Dot in First-Person Mode or Classic Shift Lock Reticle */}
      {hud.shiftLock && !hud.isFirstPerson ? (
        <div className="shiftlock-reticle" aria-hidden="true" />
      ) : (
        hud.isFirstPerson && <div className="fp-crosshair" aria-hidden="true" />
      )}

      {/* Climbing Ladder Active Status Badge */}
      {hud.isClimbing && (
        <div className="hud-climb-pill">
          <ArrowUpCircle size={18} className="accent-cyan" />
          <span>{t(language, 'climbingLadder')}</span>
        </div>
      )}

      {/* Temporary Developer-Only Fly Mode Banner */}
      {import.meta.env.DEV && hud.devFlyActive && (
        <div
          className="hud-climb-pill"
          style={{
            borderColor: '#fbbf24',
            color: '#fef08a',
            background: 'rgba(15, 23, 42, 0.88)',
          }}
        >
          <span>DEV FLY ACTIVE — Space ↑ · C / Ctrl ↓ · Shift Fast · F Land</span>
        </div>
      )}

      {/* Vertical Tower Altitude Bar */}
      <div className="tower-progress-rail" aria-label="Tower Progress">
        <div className="tower-progress-summit"><Trophy size={17}/></div>
        <div className="tower-progress-segments">
          {REVERSED_FLOOR_METAS.map((fm) => (
            <div
              key={fm.index}
              className={`tower-segment ${
                hud.currentFloor === fm.index ? 'current' : ''
              }`}
              style={{ backgroundColor: fm.platformColor }}
              title={`${t(language, 'floorLabel')} ${fm.index}`}
            />
          ))}
          <div
            className="tower-player-marker"
            style={{
              bottom: `${Math.min(100, Math.max(0, hud.altitudeProgress * 100))}%`,
            }}
          />
        </div>
        <div className="tower-progress-pct">
          {Math.round(hud.altitudeProgress * 100)}%
        </div>
      </div>

      {/* Toast Banner */}
      {toast && (
        <div key={toast.id} role="status" className={`hud-toast toast-${toast.tone}`}>
          {toast.tone === 'success' ? <CheckCircle2 size={22}/> : toast.tone === 'info' ? <RotateCcw size={22}/> : <AlertTriangle size={22}/>}
          {toast.text}
        </div>
      )}

      {/* Bottom Controls Hint (Desktop) */}
      {!showTouchControls && (
        <div className="hud-bottom-hint">
          <span>
            {hud.pointerLocked
              ? t(language, 'pointerLockActive')
              : t(language, 'controlsDesktop')}
          </span>
          <span className="fps-badge">{hud.fps} FPS</span>
        </div>
      )}

      {/* WebGL Context Lost Recovery Overlay */}
      {hud.webglLost && (
        <div className="modal-backdrop">
          <div className="modal-card">
            <AlertTriangle size={42} className="accent-amber" />
            <h2>{t(language, 'webglLostTitle')}</h2>
            <p>{t(language, 'webglLostDesc')}</p>
            <button
              type="button"
              className="btn-primary"
              onClick={() => window.location.reload()}
            >
              {t(language, 'reloadPage')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
});
