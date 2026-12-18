import React from 'react';
import { Globe, ShieldCheck, Shirt, X } from 'lucide-react';
import type { Language } from '../types/game';
import type { OnboardingTipId } from '../storage/persistence';

interface OnboardingGuideProps {
  tip: OnboardingTipId;
  stepIndex: number;
  totalSteps: number;
  lang: Language;
  onTryNow: (tip: OnboardingTipId) => void;
  onNext: () => void;
  onDismiss: () => void;
}

export const OnboardingGuide: React.FC<OnboardingGuideProps> = ({
  tip,
  stepIndex,
  totalSteps,
  lang,
  onTryNow,
  onNext,
  onDismiss,
}) => {
  const ar = lang === 'ar';

  const content: Record<
    OnboardingTipId,
    { icon: typeof Shirt; titleEn: string; titleAr: string; bodyEn: string; bodyAr: string; ctaEn: string; ctaAr: string }
  > = {
    customize: {
      icon: Shirt,
      titleEn: 'Customize Your Hero for Free',
      titleAr: 'خصّص شخصيتك مجانًا',
      bodyEn: 'Mix and match free T-shirts, jackets, shorts, pants, and shoes anytime from the Customize button.',
      bodyAr: 'غيّر التيشيرت، الجاكيت، الشورت، البنطلون، والأحذية بألوان متعددة مجانًا بالكامل من زر التخصيص.',
      ctaEn: 'Customize Now',
      ctaAr: 'جرّب التخصيص',
    },
    language: {
      icon: Globe,
      titleEn: 'Change Language in Settings',
      titleAr: 'تغيير اللغة من الإعدادات',
      bodyEn: 'Open Settings (gear icon) anytime to switch between English and Arabic and adjust controls.',
      bodyAr: 'افتح الإعدادات في الأعلى في أي وقت للتبديل بين العربية والإنجليزية وضبط التحكم.',
      ctaEn: 'Open Settings',
      ctaAr: 'فتح الإعدادات',
    },
    account: {
      icon: ShieldCheck,
      titleEn: 'Save & Recover Your Progress',
      titleAr: 'احفظ واستعد تقدّمك',
      bodyEn: 'Register or sign in to keep your outfit, coins, and level across devices — or keep playing freely as a guest.',
      bodyAr: 'سجّل حسابًا مجانيًا لحفظ زيّك ومستواك وعملاتك على أي جهاز — أو استمر باللعب كضيف بحرية.',
      ctaEn: 'Account Options',
      ctaAr: 'خيارات الحساب',
    },
  };

  const cur = content[tip];
  const Icon = cur.icon;

  return (
    <aside
      className="onboard-card"
      role="region"
      aria-label={ar ? 'نصائح البداية' : 'Quick Tips'}
      dir={ar ? 'rtl' : 'ltr'}
    >
      <div className="onboard-head">
        <span className="onboard-step-tag">
          {ar ? `نصيحة ${stepIndex + 1} من ${totalSteps}` : `Quick Tip ${stepIndex + 1} of ${totalSteps}`}
        </span>
        <button
          type="button"
          className="onboard-dismiss"
          aria-label={ar ? 'إخفاء النصائح' : 'Dismiss tips'}
          onClick={onDismiss}
        >
          <X size={16} />
        </button>
      </div>

      <div className="onboard-body">
        <div className="onboard-icon">
          <Icon size={20} />
        </div>
        <div>
          <strong>{ar ? cur.titleAr : cur.titleEn}</strong>
          <p>{ar ? cur.bodyAr : cur.bodyEn}</p>
        </div>
      </div>

      <div className="onboard-foot">
        <div className="onboard-dots" aria-hidden="true">
          {Array.from({ length: totalSteps }).map((_, i) => (
            <span key={i} className={i === stepIndex ? 'active' : ''} />
          ))}
        </div>
        <div className="onboard-actions">
          <button type="button" className="onboard-btn-try" onClick={() => onTryNow(tip)}>
            {ar ? cur.ctaAr : cur.ctaEn}
          </button>
          <button type="button" className="onboard-btn-next" onClick={onNext}>
            {stepIndex + 1 < totalSteps ? (ar ? 'التالي' : 'Next') : ar ? 'فهمت' : 'Got it'}
          </button>
        </div>
      </div>
    </aside>
  );
};
