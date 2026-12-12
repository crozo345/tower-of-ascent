import React from 'react';
import { Volume2, VolumeX, Music, Wind, X } from 'lucide-react';
import type {
  AudioQuality,
  GameSettings,
  GraphicsQuality,
  TouchMode,
} from '../types/game';
import { CHARACTER_SKINS } from '../game/constants';
import { t } from '../i18n/translations';

interface SettingsModalProps {
  settings: GameSettings;
  nickname: string;
  onChangeNickname: (next: string) => void;
  onUpdate: (patch: Partial<GameSettings>) => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  nickname,
  onChangeNickname,
  onUpdate,
  onClose,
}) => {
  const lang = settings.language;

  const qualities: { value: GraphicsQuality; label: string }[] = [
    { value: 'ultra-low', label: lang === 'ar' ? 'أقل جدًا (أقصى FPS)' : 'Ultra-Low' },
    { value: 'low', label: t(lang, 'qualityLow') },
    { value: 'medium', label: t(lang, 'qualityMedium') },
    { value: 'high', label: t(lang, 'qualityHigh') },
  ];

  const touchOptions: { value: TouchMode; label: string }[] = [
    { value: 'auto', label: t(lang, 'touchAuto') },
    { value: 'on', label: t(lang, 'touchOn') },
    { value: 'off', label: t(lang, 'touchOff') },
  ];

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card settings-card"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <h2>{t(lang, 'settingsTitle')}</h2>
          <button
            type="button"
            className="icon-close-btn"
            onClick={onClose}
            aria-label={t(lang, 'close')}
          >
            <X size={20} />
          </button>
        </div>

        <div className="settings-list">
          {/* Player Alias (Non-PII Nickname for Hall of Fame) */}
          <div className="setting-row">
            <label htmlFor="player-alias-input">{t(lang, 'playerAliasLabel')}</label>
            <input
              id="player-alias-input"
              type="text"
              className="alias-input"
              maxLength={16}
              value={nickname}
              onChange={(e) => onChangeNickname(e.target.value)}
            />
          </div>

          {/* Language */}
          <div className="setting-row">
            <label>{t(lang, 'languageLabel')}</label>
            <div className="segmented-control">
              <button
                type="button"
                className={lang === 'ar' ? 'active' : ''}
                onClick={() => onUpdate({ language: 'ar' })}
              >
                العربية
              </button>
              <button
                type="button"
                className={lang === 'en' ? 'active' : ''}
                onClick={() => onUpdate({ language: 'en' })}
              >
                English
              </button>
            </div>
          </div>

          {/* Graphics Quality */}
          <div className="setting-row">
            <label>{t(lang, 'graphicsQuality')}</label>
            <div className="segmented-control">
              {qualities.map((q) => (
                <button
                  key={q.value}
                  type="button"
                  className={settings.quality === q.value ? 'active' : ''}
                  onClick={() => onUpdate({ quality: q.value })}
                >
                  {q.label}
                </button>
              ))}
            </div>
          </div>

          {/* Smart Auto-Performance FPS Governor */}
          <div className="setting-row">
            <label>
              {lang === 'ar'
                ? 'التحسين الذكي التلقائي للفريمات (Smart Auto-FPS)'
                : 'Smart Auto-Performance (Auto FPS)'}
            </label>
            <input
              type="checkbox"
              checked={settings.autoOptimize}
              onChange={(e) => onUpdate({ autoOptimize: e.target.checked })}
            />
          </div>

          {/* Mute All + Master Volume */}
          <div className="setting-row">
            <label className="setting-label-icon">
              {settings.muteAll ? <VolumeX size={16} /> : <Volume2 size={16} />}
              <span>{lang === 'ar' ? 'الصوت الرئيسي (Master)' : 'Master Volume'}</span>
            </label>
            <div className="setting-inline">
              <input
                type="checkbox"
                checked={!settings.muteAll}
                title={lang === 'ar' ? 'كتم كل الأصوات' : 'Toggle Mute All'}
                onChange={(e) => onUpdate({ muteAll: !e.target.checked })}
              />
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={settings.masterVolume}
                disabled={settings.muteAll}
                onChange={(e) =>
                  onUpdate({ masterVolume: Number(e.target.value) })
                }
              />
            </div>
          </div>

          {/* Sound Effects */}
          <div className="setting-row">
            <label className="setting-label-icon">
              {settings.sfxEnabled && !settings.muteAll ? <Volume2 size={16} /> : <VolumeX size={16} />}
              <span>{t(lang, 'soundEffects')}</span>
            </label>
            <div className="setting-inline">
              <input
                type="checkbox"
                checked={settings.sfxEnabled}
                onChange={(e) => onUpdate({ sfxEnabled: e.target.checked })}
              />
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={settings.sfxVolume}
                disabled={!settings.sfxEnabled || settings.muteAll}
                onChange={(e) =>
                  onUpdate({ sfxVolume: Number(e.target.value) })
                }
              />
            </div>
          </div>

          {/* Music */}
          <div className="setting-row">
            <label className="setting-label-icon">
              <Music size={16} />
              <span>{t(lang, 'music')}</span>
            </label>
            <div className="setting-inline">
              <input
                type="checkbox"
                checked={settings.musicEnabled}
                onChange={(e) => onUpdate({ musicEnabled: e.target.checked })}
              />
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={settings.musicVolume}
                disabled={!settings.musicEnabled || settings.muteAll}
                onChange={(e) =>
                  onUpdate({ musicVolume: Number(e.target.value) })
                }
              />
            </div>
          </div>

          {/* Ambient Sky Wind Volume */}
          <div className="setting-row">
            <label className="setting-label-icon">
              <Wind size={16} />
              <span>{lang === 'ar' ? 'الأجواء المحيطة (Ambient)' : 'Ambient Volume'}</span>
            </label>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.ambientVolume}
              disabled={settings.muteAll}
              onChange={(e) =>
                onUpdate({ ambientVolume: Number(e.target.value) })
              }
            />
          </div>

          {/* Audio Quality */}
          <div className="setting-row">
            <label>{lang === 'ar' ? 'جودة الصوت' : 'Audio Quality'}</label>
            <div className="segmented-control">
              {(['low', 'medium', 'high'] as AudioQuality[]).map((aq) => (
                <button
                  key={aq}
                  type="button"
                  className={settings.audioQuality === aq ? 'active' : ''}
                  onClick={() => onUpdate({ audioQuality: aq })}
                >
                  {aq === 'low'
                    ? t(lang, 'qualityLow')
                    : aq === 'medium'
                      ? t(lang, 'qualityMedium')
                      : t(lang, 'qualityHigh')}
                </button>
              ))}
            </div>
          </div>

          {/* Camera Sensitivity */}
          <div className="setting-row">
            <label>
              {t(lang, 'cameraSensitivity')} ({settings.cameraSensitivity.toFixed(1)}x)
            </label>
            <input
              type="range"
              min={0.4}
              max={2.2}
              step={0.1}
              value={settings.cameraSensitivity}
              onChange={(e) =>
                onUpdate({ cameraSensitivity: Number(e.target.value) })
              }
            />
          </div>

          {/* Invert Y */}
          <div className="setting-row">
            <label>{t(lang, 'invertY')}</label>
            <input
              type="checkbox"
              checked={settings.invertY}
              onChange={(e) => onUpdate({ invertY: e.target.checked })}
            />
          </div>

          {/* Touch Controls Visibility */}
          <div className="setting-row">
            <label>{t(lang, 'touchControls')}</label>
            <div className="segmented-control">
              {touchOptions.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  className={settings.touchMode === opt.value ? 'active' : ''}
                  onClick={() => onUpdate({ touchMode: opt.value })}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Playable Character (Boy / Girl) */}
          <div className="setting-row">
            <label>{t(lang, 'chooseCharacter')}</label>
            <div className="segmented-control">
              <button
                type="button"
                className={settings.characterId === 'boy' ? 'active' : ''}
                onClick={() => onUpdate({ characterId: 'boy' })}
              >
                {t(lang, 'boyName')}
              </button>
              <button
                type="button"
                className={settings.characterId === 'girl' ? 'active' : ''}
                onClick={() => onUpdate({ characterId: 'girl' })}
              >
                {t(lang, 'girlName')}
              </button>
            </div>
          </div>

          {/* Character Style (Halo Glow Color) */}
          <div className="setting-row">
            <label>{t(lang, 'characterStyle')}</label>
            <div className="skin-swatches">
              {CHARACTER_SKINS.map((skin) => (
                <button
                  key={skin.id}
                  type="button"
                  className={`skin-swatch ${settings.skinId === skin.id ? 'active' : ''}`}
                  style={{
                    background: `linear-gradient(135deg, ${skin.primary}, ${skin.accent})`,
                  }}
                  onClick={() => onUpdate({ skinId: skin.id })}
                  title={lang === 'ar' ? skin.nameAr : skin.nameEn}
                />
              ))}
            </div>
          </div>

          {/* Glow Halo */}
          <div className="setting-row">
            <label>{t(lang, 'glowHalo')}</label>
            <input
              type="checkbox"
              checked={settings.showHalo}
              onChange={(e) => onUpdate({ showHalo: e.target.checked })}
            />
          </div>
        </div>

        <button type="button" className="btn-primary full-width" onClick={onClose}>
          {t(lang, 'close')}
        </button>
      </div>
    </div>
  );
};
