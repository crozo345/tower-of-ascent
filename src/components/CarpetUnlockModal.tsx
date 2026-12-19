import React from 'react';
import { Sparkles, Trophy, CheckCircle2 } from 'lucide-react';
import { ItemPreview3D } from '../social/ItemPreview3D';

interface CarpetUnlockModalProps {
  ar: boolean;
  onContinue: () => void;
}

/**
 * First-time Tower Completion Reward Celebration Modal:
 * Displays "Tower Completed!" + "You unlocked the Golden Carpet!" with the ACTUAL 3D Golden Carpet model
 * and a clean non-blocking Continue button. Never repeats once unlocked.
 */
export const CarpetUnlockModal: React.FC<CarpetUnlockModalProps> = ({
  ar,
  onContinue,
}) => {
  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="carpet-unlock-title"
      style={{ zIndex: 95 }}
      onClick={(e) => e.stopPropagation()}
    >
      <div
        className="modal-card"
        style={{
          maxWidth: '430px',
          width: 'min(92vw, 430px)',
          display: 'grid',
          gap: '14px',
          textAlign: 'center',
          padding: '24px 22px',
          background:
            'linear-gradient(165deg, rgba(16, 40, 84, 0.97) 0%, rgba(12, 26, 58, 0.98) 100%)',
          border: '2px solid rgba(250, 204, 21, 0.72)',
          boxShadow:
            '0 22px 54px rgba(0, 0, 0, 0.65), 0 0 32px rgba(250, 204, 21, 0.25)',
        }}
      >
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '8px',
            margin: '0 auto',
            padding: '5px 14px',
            borderRadius: '999px',
            background: 'rgba(250, 204, 21, 0.16)',
            border: '1px solid rgba(250, 204, 21, 0.5)',
            color: '#fde047',
            fontWeight: 900,
            fontSize: '0.78rem',
            letterSpacing: '0.06em',
            textTransform: 'uppercase',
          }}
        >
          <Trophy size={15} />
          <span>{ar ? 'مكافأة قمة البرج' : 'SUMMIT REWARD'}</span>
          <Sparkles size={14} />
        </div>

        <h2
          id="carpet-unlock-title"
          style={{
            margin: 0,
            fontSize: '1.65rem',
            fontWeight: 900,
            color: '#ffffff',
            textShadow: '0 2px 12px rgba(250, 204, 21, 0.35)',
          }}
        >
          {ar ? 'تم إكمال البرج!' : 'Tower Completed!'}
        </h2>

        <p
          style={{
            margin: 0,
            fontSize: '1.02rem',
            fontWeight: 800,
            color: '#fde047',
          }}
        >
          {ar
            ? 'لقد فتحت السجادة الذهبية!'
            : 'You unlocked the Golden Carpet!'}
        </p>

        {/* Actual 3D Golden Carpet Model Showcase */}
        <div
          style={{
            height: '188px',
            borderRadius: '14px',
            background:
              'radial-gradient(circle at 50% 45%, rgba(250, 204, 21, 0.22) 0%, rgba(14, 34, 72, 0.72) 72%)',
            border: '1px solid rgba(250, 204, 21, 0.35)',
            overflow: 'hidden',
            position: 'relative',
          }}
        >
          <ItemPreview3D item="carpet" accentColor="#facc15" />
          <span
            style={{
              position: 'absolute',
              bottom: '8px',
              left: '50%',
              transform: 'translateX(-50%)',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
              padding: '3px 10px',
              borderRadius: '999px',
              background: 'rgba(12, 26, 58, 0.84)',
              border: '1px solid rgba(56, 189, 248, 0.45)',
              color: '#e0f2fe',
              fontSize: '0.72rem',
              fontWeight: 800,
              whiteSpace: 'nowrap',
            }}
          >
            <CheckCircle2 size={13} style={{ color: '#34d399' }} />
            {ar ? 'محفوظة للأبد في حقيبتك' : 'Saved permanently in your Inventory'}
          </span>
        </div>

        <button
          type="button"
          className="btn-primary"
          onClick={onContinue}
          style={{
            marginTop: '4px',
            padding: '12px 22px',
            fontSize: '1rem',
            fontWeight: 900,
            background: 'linear-gradient(135deg, #facc15 0%, #f59e0b 100%)',
            color: '#0f172a',
            border: 'none',
            borderRadius: '12px',
            cursor: 'pointer',
            boxShadow: '0 8px 20px rgba(245, 158, 11, 0.38)',
          }}
        >
          {ar ? 'متابعة' : 'Continue'}
        </button>
      </div>
    </div>
  );
};
