import React, { useEffect, useState } from 'react';
import { Maximize, RotateCw, Smartphone } from 'lucide-react';
import type { GamePhase, Language } from '../types/game';

interface MobileLandscapeOverlayProps {
  isTouchDevice: boolean;
  language: Language;
  phase: GamePhase;
  onEnterFullscreenLandscape: () => void;
}

/**
 * Guides mobile phone players to rotate into Landscape mode and enter Fullscreen
 * for optimal wide-field visibility and non-overlapping touch controls.
 */
export const MobileLandscapeOverlay: React.FC<MobileLandscapeOverlayProps> = ({
  isTouchDevice,
  language,
  phase,
  onEnterFullscreenLandscape,
}) => {
  const [isPortrait, setIsPortrait] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? window.innerHeight > window.innerWidth && window.innerWidth < 920
      : false
  );
  const [isFullscreen, setIsFullscreen] = useState<boolean>(() =>
    typeof document !== 'undefined' ? Boolean(document.fullscreenElement) : false
  );
  const [dismissedPortrait, setDismissedPortrait] = useState(false);
  const [dismissedFsPill, setDismissedFsPill] = useState(false);

  useEffect(() => {
    const checkViewport = () => {
      const portrait = window.innerHeight > window.innerWidth && window.innerWidth < 920;
      setIsPortrait(portrait);
      // If the user rotated cleanly to landscape, reset portrait dismissal so future portrait returns prompt again
      if (!portrait) {
        setDismissedPortrait(false);
      }
    };
    const checkFs = () => {
      const fs = Boolean(
        document.fullscreenElement ||
          (document as Document & { webkitFullscreenElement?: Element })
            .webkitFullscreenElement
      );
      setIsFullscreen(fs);
    };

    checkViewport();
    checkFs();
    window.addEventListener('resize', checkViewport);
    window.addEventListener('orientationchange', checkViewport);
    document.addEventListener('fullscreenchange', checkFs);
    document.addEventListener('webkitfullscreenchange', checkFs);
    return () => {
      window.removeEventListener('resize', checkViewport);
      window.removeEventListener('orientationchange', checkViewport);
      document.removeEventListener('fullscreenchange', checkFs);
      document.removeEventListener('webkitfullscreenchange', checkFs);
    };
  }, []);

  if (!isTouchDevice) return null;

  const isAr = language === 'ar';
  const canFullscreen =
    typeof document !== 'undefined' &&
    Boolean(
      document.documentElement.requestFullscreen ||
        (
          document.documentElement as HTMLElement & {
            webkitRequestFullscreen?: () => Promise<void>;
          }
        ).webkitRequestFullscreen
    );

  // 1. Portrait Mode Prompt Overlay (animated rotating phone + 1-tap Fullscreen & Landscape!)
  if (isPortrait && !dismissedPortrait) {
    return (
      <div className="rotate-overlay" role="dialog" aria-modal="true">
        <div className="rotate-card">
          <div className="rotate-phone-stage" aria-hidden="true">
            <div className="rotate-phone-icon">
              <Smartphone size={52} />
            </div>
            <RotateCw size={24} className="rotate-arrow-badge" />
          </div>

          <h2 className="rotate-title">
            {isAr ? 'أدِر هاتفك بالعرض للعب بملء الشاشة' : 'Rotate Phone to Landscape'}
          </h2>
          <p className="rotate-subtitle">
            {isAr
              ? 'لأفضل رؤية للبرج وتجربة تحكم احترافية بملء الشاشة على الهواتف، يُرجى تدوير الهاتف إلى الوضع الأفقي.'
              : 'For the best full-screen view and responsive mobile controls, please rotate your phone horizontally.'}
          </p>

          <button
            type="button"
            className="btn-primary rotate-action-btn"
            onClick={() => {
              onEnterFullscreenLandscape();
            }}
          >
            <Maximize size={18} />
            <span>
              {isAr ? 'تشغيل بملء الشاشة وبالعرض' : 'Play Fullscreen & Landscape'}
            </span>
          </button>

          <button
            type="button"
            className="rotate-skip-btn"
            onClick={() => setDismissedPortrait(true)}
          >
            {isAr ? 'المتابعة بالوضع الحالي' : 'Continue anyway'}
          </button>
        </div>
      </div>
    );
  }

  // 2. Compact 1-tap Fullscreen Chip in Mobile Landscape when not yet in Fullscreen
  if (!isPortrait && !isFullscreen && canFullscreen && !dismissedFsPill && phase === 'playing') {
    return (
      <div className="mobile-fs-chip">
        <button
          type="button"
          className="mobile-fs-chip-btn"
          onClick={onEnterFullscreenLandscape}
        >
          <Maximize size={14} />
          <span>{isAr ? 'ملء الشاشة' : 'Fullscreen'}</span>
        </button>
        <button
          type="button"
          className="mobile-fs-chip-close"
          aria-label={isAr ? 'إخفاء' : 'Dismiss'}
          onClick={() => setDismissedFsPill(true)}
        >
          ×
        </button>
      </div>
    );
  }

  return null;
};
