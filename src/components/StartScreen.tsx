import React from 'react';
import {
  BarChart3,
  Coins,
  Crown,
  Flag,
  Flame,
  Globe,
  Maximize2,
  Play,
  Settings,
  Shirt,
  Trophy,
  User,
  UserCheck,
  Check,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  CharacterId,
  GameMode,
  GameSettings,
} from '../types/game';
import type { AuthSession, OnboardingTipId } from '../storage/persistence';
import { t } from '../i18n/translations';
import { runnerPortraits } from '../game/CharacterMesh';

interface StartScreenProps {
  settings: GameSettings;
  walletCoins: number;
  isTransitioning: boolean;
  authSession: AuthSession | null;
  highlightTarget?: OnboardingTipId | null;
  onStart: () => void;
  onOnline?: () => void;
  onOpenCustomize: () => void;
  onOpenAccount?: () => void;
  onOpenSettings: () => void;
  onOpenStats: () => void;
  onOpenLeaderboard: () => void;
  onToggleFullscreen: () => void;
  onUpdateSettings: (patch: Partial<GameSettings>) => void;
}

const BoyAvatarSvg: React.FC = () => (
  <svg viewBox="0 0 64 64" className="char-avatar-svg" aria-hidden="true">
    {/* Layered chestnut-brown spiky hair */}
    <path
      d="M16 26 C14 14 22 8 32 9 C42 8 50 14 48 26 L45 20 L40 22 L35 16 L29 21 L24 16 L19 22 Z"
      fill="#8c4716"
    />
    <path
      d="M19 18 L24 11 L30 17 L35 10 L41 17 L45 13 L46 24 L18 24 Z"
      fill="#b86522"
    />
    {/* Rounded stylized face */}
    <rect x="20" y="18" width="24" height="22" rx="9" fill="#f2f0ec" />
    {/* Hair bangs over forehead */}
    <path d="M18 22 C22 15 42 15 46 22 L43 18 L36 21 L32 16 L28 21 L21 18 Z" fill="#8c4716" />
    {/* Eyes & smile */}
    <ellipse cx="27" cy="28" rx="2.1" ry="3.2" fill="#111827" />
    <ellipse cx="37" cy="28" rx="2.1" ry="3.2" fill="#111827" />
    <path d="M26 34 Q32 39 38 34" stroke="#111827" strokeWidth="2.4" fill="none" strokeLinecap="round" />
    {/* Black jacket + Vibrant blue tee */}
    <rect x="15" y="42" width="34" height="20" rx="6" fill="#14171f" />
    <rect x="26" y="42" width="12" height="20" fill="#1d7cd6" />
    {/* White hands */}
    <rect x="11" y="51" width="6" height="9" rx="3" fill="#f2f0ec" />
    <rect x="47" y="51" width="6" height="9" rx="3" fill="#f2f0ec" />
  </svg>
);

const GirlAvatarSvg: React.FC = () => (
  <svg viewBox="0 0 64 64" className="char-avatar-svg" aria-hidden="true">
    {/* Lush swirled auburn top bun + coral hairband */}
    <ellipse cx="32" cy="10" rx="8.5" ry="6.2" fill="#d44510" />
    <path d="M25 10 Q32 4 39 10" fill="#f26a26" />
    <rect x="24" y="14" width="16" height="3.2" rx="1.6" fill="#fb7185" />
    {/* Soft flowing curved auburn waves framing cheeks */}
    <path
      d="M14 25 C14 14 50 14 50 25 C51 35 49 44 44 43 C42 42 43 34 43 25 L21 25 C21 34 22 42 20 43 C15 44 13 35 14 25 Z"
      fill="#c43b0c"
    />
    <path
      d="M16 26 C15 34 16 40 19 41 C18 35 18 30 19 25 Z M48 26 C49 34 48 40 45 41 C46 35 46 30 45 25 Z"
      fill="#f26a26"
    />
    {/* Rounded face with rosy cheeks & lashes */}
    <rect x="20" y="19" width="24" height="22" rx="9" fill="#f5f1ec" />
    <circle cx="24" cy="33" r="2.6" fill="#f472b6" opacity="0.35" />
    <circle cx="40" cy="33" r="2.6" fill="#f472b6" opacity="0.35" />
    {/* Soft sweeping front bangs */}
    <path d="M18 24 C22 15 42 15 46 24 Q38 19 32 22 Q26 19 18 24 Z" fill="#f26a26" />
    {/* Expressive eyes with sparkle & smile */}
    <ellipse cx="27" cy="29" rx="2.2" ry="3.3" fill="#0f172a" />
    <ellipse cx="37" cy="29" rx="2.2" ry="3.3" fill="#0f172a" />
    <circle cx="26.2" cy="27.6" r="0.9" fill="#ffffff" />
    <circle cx="36.2" cy="27.6" r="0.9" fill="#ffffff" />
    <path d="M26 35 Q32 40 38 35" stroke="#111827" strokeWidth="2.3" fill="none" strokeLinecap="round" />
    {/* Blue denim jacket + cream striped top */}
    <rect x="16" y="42" width="32" height="20" rx="6" fill="#145fa1" />
    <rect x="25" y="42" width="14" height="20" fill="#f2f0ec" />
    <line x1="25" y1="47" x2="39" y2="47" stroke="#cfccc6" strokeWidth="2" />
    <line x1="25" y1="53" x2="39" y2="53" stroke="#cfccc6" strokeWidth="2" />
    <line x1="25" y1="59" x2="39" y2="59" stroke="#cfccc6" strokeWidth="2" />
    <rect x="11" y="51" width="6" height="9" rx="3" fill="#f5f1ec" />
    <rect x="47" y="51" width="6" height="9" rx="3" fill="#f5f1ec" />
  </svg>
);

export const StartScreen: React.FC<StartScreenProps> = ({
  settings,
  walletCoins,
  isTransitioning,
  authSession,
  highlightTarget,
  onStart,
  onOnline,
  onOpenCustomize,
  onOpenAccount,
  onOpenSettings,
  onOpenStats,
  onOpenLeaderboard,
  onToggleFullscreen,
  onUpdateSettings,
}) => {
  const lang = settings.language;
  const isMuted = !settings.sfxEnabled && !settings.musicEnabled;

  const toggleSoundQuick = () => {
    const enable = isMuted;
    onUpdateSettings({ sfxEnabled: enable, musicEnabled: enable });
  };

  const toggleLanguage = () => {
    onUpdateSettings({ language: lang === 'ar' ? 'en' : 'ar' });
  };

  const selectCharacter = (characterId: CharacterId) => {
    onUpdateSettings({ characterId });
  };

  const selectMode = (gameMode: GameMode) => {
    onUpdateSettings({ gameMode });
  };

  return (
    <div
      className={`crozo-start-layer ${isTransitioning ? 'transitioning-out' : ''}`}
      dir="ltr"
    >
      {/* Top Bar: CROZO STUDIOS (left) + Quick Utility Circles (right) */}
      <header className="crozo-topbar">
        <div className="crozo-studio-badge">
          <Crown size={18} className="crozo-red-icon" fill="currentColor" />
          <span className="crozo-brand-white">CROZO</span>
          <span className="crozo-brand-red">STUDIOS</span>
        </div>

        <div className="crozo-top-icons">
          <div className="crozo-wallet-pill" title={t(lang, 'walletLabel')}>
            <Coins size={16} className="accent-amber" />
            <span className="mono-time">{walletCoins}</span>
          </div>

          {onOpenAccount && (
            <button
              type="button"
              className={`crozo-account-btn ${authSession ? 'signed-in' : ''} ${highlightTarget === 'account' ? 'onboard-highlight' : ''}`}
              onClick={onOpenAccount}
              title={authSession ? authSession.username : lang === 'ar' ? 'تسجيل الدخول / حساب' : 'Sign In / Save Progress'}
            >
              {authSession ? <UserCheck size={16} /> : <User size={16} />}
              <span>{authSession ? authSession.username : lang === 'ar' ? 'حسابي' : 'Account'}</span>
            </button>
          )}

          <button
            type="button"
            className="crozo-circle-btn"
            onClick={toggleSoundQuick}
            title={isMuted ? 'Unmute Audio' : 'Mute Audio'}
            aria-label={isMuted ? 'Unmute Audio' : 'Mute Audio'}
          >
            {isMuted ? <VolumeX size={18} /> : <Volume2 size={18} />}
          </button>

          <button
            type="button"
            className="crozo-circle-btn"
            onClick={onToggleFullscreen}
            title={t(lang, 'fullscreenBtn')}
            aria-label={t(lang, 'fullscreenBtn')}
          >
            <Maximize2 size={17} />
          </button>

          <button
            type="button"
            className={`crozo-circle-btn ${highlightTarget === 'language' ? 'onboard-highlight' : ''}`}
            onClick={onOpenSettings}
            title={t(lang, 'settings')}
            aria-label={t(lang, 'settings')}
          >
            <Settings size={18} />
          </button>

          <button
            type="button"
            className="crozo-circle-btn crozo-lang-circle"
            onClick={toggleLanguage}
            title="Toggle Language"
            aria-label="Toggle Language"
          >
            <Globe size={16} />
            <span>{lang === 'ar' ? 'EN' : 'ع'}</span>
          </button>
        </div>
      </header>

      {/* Left-Upper Hero Logo & Compact Boy/Girl Selector (Leaves the Live 3D Tower Wide Open!) */}
      <section className="crozo-hero-cluster">
        <div className="crozo-logo-block">
          <svg className="flight-crest" viewBox="0 0 280 75" aria-hidden="true">
            <g fill="#ffcf44" stroke="#153664" strokeWidth="4" strokeLinejoin="round">
              <path d="M123 31 L28 17 Q36 36 59 38 L45 38 Q58 55 80 55 L70 55 Q82 68 130 66Z"/>
              <path d="M157 31 L252 17 Q244 36 221 38 L235 38 Q222 55 200 55 L210 55 Q198 68 150 66Z"/>
              <circle cx="140" cy="43" r="29" fill="#1264ab" stroke="#fff1a9"/>
              <path d="M140 1 L150 32 176 41 150 50 140 73 130 50 104 41 130 32Z"/>
            </g><path fill="#fffde8" d="M140 11L144 38 162 41 140 45 136 41Z"/>
          </svg>
          <h1 className="crozo-game-logo">
            <span className="logo-top-word">TOWER</span>
            <span className="logo-bottom-row">
              <span className="logo-of">OF</span>
              <span className="logo-ascent">ASCENT</span>
            </span>
          </h1>
        </div>

        {/* Playable Boy & Girl Character Selector */}
        <div className="crozo-selector-panel" dir={lang === 'ar' ? 'rtl' : 'ltr'}>
          <div className="selector-header-row">
            <span className="selector-label">{t(lang, 'chooseCharacter')}</span>
            <div className="mini-mode-pills">
              <button
                type="button"
                className={`mini-mode-pill ${settings.gameMode === 'checkpoint' ? 'active' : ''}`}
                onClick={() => selectMode('checkpoint')}
                title={t(lang, 'modeCheckpointDesc')}
              >
                <Flag size={12} />
                <span>{t(lang, 'modeCheckpoint')}</span>
              </button>
              <button
                type="button"
                className={`mini-mode-pill ${settings.gameMode === 'classic' ? 'active' : ''}`}
                onClick={() => selectMode('classic')}
                title={t(lang, 'modeClassicDesc')}
              >
                <Flame size={12} />
                <span>{t(lang, 'modeClassic')}</span>
              </button>
            </div>
          </div>

          <div className="char-select-grid">
            <button
              type="button"
              className={`char-select-card ${settings.characterId === 'boy' ? 'selected' : ''}`}
              onClick={() => selectCharacter('boy')}
              aria-pressed={settings.characterId === 'boy'}
            >
              {runnerPortraits.boy ? <img className="char-avatar-svg" alt="" src={runnerPortraits.boy} /> : <BoyAvatarSvg />}
              <div className="char-card-text">
                <strong>{lang==='ar'?'ليو':'Leo'}</strong>
                {settings.characterId==='boy' && <Check size={18}/>}
              </div>
            </button>

            <button
              type="button"
              className={`char-select-card ${settings.characterId === 'girl' ? 'selected' : ''}`}
              onClick={() => selectCharacter('girl')}
              aria-pressed={settings.characterId === 'girl'}
            >
              {runnerPortraits.girl ? <img className="char-avatar-svg" alt="" src={runnerPortraits.girl} /> : <GirlAvatarSvg />}
              <div className="char-card-text">
                <strong>{lang==='ar'?'مايا':'Maya'}</strong>
                {settings.characterId==='girl' && <Check size={18}/>}
              </div>
            </button>
          </div>
        </div>
      <div className="crozo-cta-dock">
        <div className="crozo-start-wrap">
          <div className="chevron-wings left" aria-hidden="true">
            <span />
            <span />
            <span />
          </div>

          <button
            type="button"
            className="crozo-start-btn"
            onClick={onStart}
            disabled={isTransitioning}
          >
            <Play size={22} fill="currentColor" />
            <span>{onOnline ? (lang==='ar'?'سباق فردي':'SOLO RACE') : t(lang, 'startBtn')}</span>
          </button>

          <div className="chevron-wings right" aria-hidden="true">
            <span />
            <span />
            <span />
          </div>
        </div>

        {onOnline && (
          <button type="button" className="join-world" onClick={onOnline} disabled={isTransitioning}>
            <Globe size={20} />
            <span>{lang==='ar'?'اللعب الحر • أونلاين':'ONLINE FREE PLAY'}</span>
          </button>
        )}
        <div className="crozo-secondary-row">
          <button
            type="button"
            className={`crozo-customize-btn ${highlightTarget === 'customize' ? 'onboard-highlight' : ''}`}
            onClick={onOpenCustomize}
            disabled={isTransitioning}
          >
            <Shirt size={19} />
            <span>{lang === 'ar' ? 'تخصيص' : 'CUSTOMIZE'}</span>
          </button>

          <button
            type="button"
            className="crozo-hex-btn red-rim"
            onClick={onOpenStats}
          >
            <BarChart3 size={20} />
            <span>{t(lang, 'statsBtn')}</span>
          </button>

          <button
            type="button"
            className="crozo-hex-btn purple-rim"
            onClick={onOpenLeaderboard}
          >
            <Trophy size={20} className="accent-amber" />
            <span>{t(lang, 'leaderboardBtn')}</span>
          </button>
        </div>
      </div>
      </section>
    </div>
  );
};
