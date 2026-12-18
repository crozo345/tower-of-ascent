import React, { useState } from 'react';
import { Check, LogIn, LogOut, ShieldCheck, UserPlus, X } from 'lucide-react';
import type { Language } from '../types/game';
import type { CharacterOutfit } from '../game/outfit';
import {
  clearAuthSession,
  ONLINE_TOKEN_KEY,
  saveAuthSession,
  type AuthSession,
} from '../storage/persistence';

interface AccountModalProps {
  apiUrl: string;
  lang: Language;
  session: AuthSession | null;
  currentOutfit: CharacterOutfit;
  onClose: () => void;
  onAuthenticated: (payload: {
    session: AuthSession;
    name: string;
    outfit?: CharacterOutfit | null;
  }) => void;
  onLoggedOut: () => void;
}

export const AccountModal: React.FC<AccountModalProps> = ({
  apiUrl,
  lang,
  session,
  currentOutfit,
  onClose,
  onAuthenticated,
  onLoggedOut,
}) => {
  const ar = lang === 'ar';
  const [mode, setMode] = useState<'login' | 'register'>('register');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [okMsg, setOkMsg] = useState<string | null>(null);

  const errorText = (code?: string): string => {
    if (code === 'invalid_username') {
      return ar ? 'اسم المستخدم: ٣–١٦ حرفًا إنجليزيًا أو رقمًا' : 'Username: 3–16 English letters, numbers, _ or -';
    }
    if (code === 'weak_password') {
      return ar ? 'كلمة المرور يجب أن تكون ٦ أحرف على الأقل' : 'Password must be at least 6 characters';
    }
    if (code === 'username_taken') {
      return ar ? 'اسم المستخدم محجوز بالفعل' : 'That username is already taken';
    }
    if (code === 'invalid_credentials') {
      return ar ? 'اسم المستخدم أو كلمة المرور غير صحيحة' : 'Incorrect username or password';
    }
    return ar ? 'تعذّر الاتصال بالسيرفر، حاول مجددًا' : 'Could not reach server. Please try again.';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError(null);
    setOkMsg(null);
    setBusy(true);
    try {
      const endpoint = mode === 'register' ? '/api/auth/register' : '/api/auth/login';
      const guestToken = localStorage.getItem(ONLINE_TOKEN_KEY) ?? undefined;
      const body =
        mode === 'register'
          ? { username: username.trim(), password, guestToken, outfit: currentOutfit }
          : { username: username.trim(), password };
      const res = await fetch(`${apiUrl.replace(/\/$/, '')}${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        token?: string;
        username?: string;
        name?: string;
        outfit?: CharacterOutfit | null;
      };
      if (!res.ok || !data.ok || !data.token || !data.username) {
        setError(errorText(data.error));
        return;
      }
      const nextSession: AuthSession = { username: data.username, token: data.token };
      saveAuthSession(nextSession);
      setOkMsg(
        mode === 'register'
          ? ar
            ? 'تم إنشاء الحساب وربط تقدمك بنجاح!'
            : 'Account created and progress linked!'
          : ar
            ? 'تم تسجيل الدخول واستعادة تقدمك!'
            : 'Signed in and progress restored!'
      );
      onAuthenticated({
        session: nextSession,
        name: data.name ?? data.username,
        outfit: data.outfit,
      });
    } catch {
      setError(errorText());
    } finally {
      setBusy(false);
    }
  };

  const handleLogout = () => {
    clearAuthSession();
    onLoggedOut();
    onClose();
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="cust-modal-wrap"
        style={{ width: 'min(440px, 94vw)' }}
        dir={ar ? 'rtl' : 'ltr'}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="cust-ribbon">
          <ShieldCheck size={20} strokeWidth={2.5} />
          <h2>{ar ? 'الحساب وحفظ التقدّم' : 'Account & Progress'}</h2>
        </div>
        <button
          type="button"
          className="cust-close-btn"
          aria-label={ar ? 'إغلاق' : 'Close'}
          onClick={onClose}
        >
          <X size={20} strokeWidth={3} />
        </button>

        <div role="dialog" aria-modal="true" className="modal-card auth-modal">
          {session ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12, textAlign: 'center' }}>
              <div className="auth-alert ok" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
                <Check size={16} />
                <span>
                  {ar ? `مسجّل الدخول باسم ${session.username}` : `Signed in as ${session.username}`}
                </span>
              </div>
              <p className="auth-guest-note">
                {ar
                  ? 'زيّك الشخصي، العملات، XP، المهام، والإنجازات محفوظة ومرتبطة بحسابك.'
                  : 'Your outfit, coins, XP, daily missions, and achievements are synced to your account.'}
              </p>
              <button type="button" className="cust-btn-reset" onClick={handleLogout}>
                <LogOut size={16} /> {ar ? 'تسجيل الخروج (العودة كضيف)' : 'Log Out (Play as Guest)'}
              </button>
            </div>
          ) : (
            <>
              <div className="auth-tabs">
                <button
                  type="button"
                  className={mode === 'register' ? 'active' : ''}
                  onClick={() => { setMode('register'); setError(null); setOkMsg(null); }}
                >
                  <UserPlus size={14} style={{ verticalAlign: '-2px', marginInlineEnd: 5 }} />
                  {ar ? 'إنشاء حساب' : 'Create Account'}
                </button>
                <button
                  type="button"
                  className={mode === 'login' ? 'active' : ''}
                  onClick={() => { setMode('login'); setError(null); setOkMsg(null); }}
                >
                  <LogIn size={14} style={{ verticalAlign: '-2px', marginInlineEnd: 5 }} />
                  {ar ? 'تسجيل الدخول' : 'Sign In'}
                </button>
              </div>

              <form className="auth-form" onSubmit={handleSubmit}>
                <label>
                  <span>{ar ? 'اسم المستخدم (إنجليزي)' : 'Username'}</span>
                  <input
                    type="text"
                    required
                    maxLength={16}
                    value={username}
                    placeholder="SkyRunner99"
                    onChange={(e) => setUsername(e.target.value.replace(/[^A-Za-z0-9_-]/g, ''))}
                  />
                </label>
                <label>
                  <span>{ar ? 'كلمة المرور' : 'Password'}</span>
                  <input
                    type="password"
                    required
                    minLength={6}
                    maxLength={72}
                    value={password}
                    placeholder="••••••"
                    onChange={(e) => setPassword(e.target.value)}
                  />
                </label>
                {error && <div className="auth-alert">{error}</div>}
                {okMsg && <div className="auth-alert ok">{okMsg}</div>}
                <button type="submit" className="cust-btn-save" disabled={busy}>
                  {busy
                    ? ar
                      ? 'جارٍ الحفظ...'
                      : 'Please wait...'
                    : mode === 'register'
                      ? ar
                        ? 'إنشاء حساب وحفظ التقدّم'
                        : 'Create Account & Save Progress'
                      : ar
                        ? 'تسجيل الدخول واستعادة التقدّم'
                        : 'Sign In & Restore Progress'}
                </button>
              </form>

              <p className="auth-guest-note">
                {ar
                  ? 'الحساب اختياري تمامًا — يمكنك اللعب كضيف بحرية مع حفظ زيّك محليًا.'
                  : 'Completely optional — you can keep playing freely as a guest with local outfit saving.'}
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
