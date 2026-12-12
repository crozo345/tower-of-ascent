import React, { useCallback, useEffect, useState } from 'react';
import {
  Globe,
  KeyRound,
  Lock,
  Plus,
  RefreshCw,
  Search,
  Shield,
  Unlock,
  Users,
  X,
  Zap,
} from 'lucide-react';
import {
  DEFAULT_ROOM_MAX_PLAYERS,
  type JoinRequest,
  type RoomSummary,
} from './protocol';

interface RoomBrowserModalProps {
  apiUrl: string;
  ar: boolean;
  initialError?: string | null;
  initialJoinCode?: string | null;
  onClose: () => void;
  onJoin: (request: JoinRequest) => void;
}

type TabMode = 'browse' | 'create' | 'code';
type RoomFilter = 'all' | 'public' | 'open' | 'locked';

const MAX_PLAYER_PRESETS = [4, 8, 10, 12, 15];

export const RoomBrowserModal: React.FC<RoomBrowserModalProps> = ({
  apiUrl,
  ar,
  initialError,
  initialJoinCode,
  onClose,
  onJoin,
}) => {
  const [tab, setTab] = useState<TabMode>(initialJoinCode ? 'code' : 'browse');
  const [filter, setFilter] = useState<RoomFilter>('all');
  const [query, setQuery] = useState('');
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [totalOnline, setTotalOnline] = useState(0);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState(false);

  // Join locked room inline password prompt
  const [promptRoom, setPromptRoom] = useState<RoomSummary | null>(null);
  const [promptPassword, setPromptPassword] = useState('');

  // Join by Code tab
  const [codeInput, setCodeInput] = useState(initialJoinCode?.toUpperCase() ?? '');
  const [codePassword, setCodePassword] = useState('');

  // Create Room tab
  const [roomName, setRoomName] = useState('');
  const [visibility, setVisibility] = useState<'open' | 'locked' | 'private'>('open');
  const [maxPlayers, setMaxPlayers] = useState<number>(DEFAULT_ROOM_MAX_PLAYERS);
  const [createPassword, setCreatePassword] = useState('');
  const [formHint, setFormHint] = useState<string | null>(initialError ?? null);

  useEffect(() => {
    if (initialError) setFormHint(initialError);
  }, [initialError]);

  const fetchRooms = useCallback(async () => {
    setLoading(true);
    setFetchError(false);
    try {
      const url = new URL(`${apiUrl.replace(/\/$/, '')}/api/rooms`);
      if (query.trim()) url.searchParams.set('q', query.trim());
      if (filter !== 'all') url.searchParams.set('filter', filter);
      const res = await fetch(url.toString(), { signal: AbortSignal.timeout(7000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as {
        rooms?: RoomSummary[];
        totalOnline?: number;
      };
      setRooms(Array.isArray(data.rooms) ? data.rooms : []);
      setTotalOnline(Number(data.totalOnline ?? 0));
    } catch {
      setFetchError(true);
    } finally {
      setLoading(false);
    }
  }, [apiUrl, query, filter]);

  useEffect(() => {
    if (tab !== 'browse') return;
    const timer = window.setTimeout(() => {
      void fetchRooms();
    }, 160);
    return () => clearTimeout(timer);
  }, [tab, fetchRooms]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.stopImmediatePropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  const handleQuickPublic = () => {
    onJoin({ mode: 'public' });
  };

  const handleClickRoom = (room: RoomSummary) => {
    if (room.players >= room.maxPlayers) return;
    if (room.hasPassword) {
      setPromptRoom(room);
      setPromptPassword('');
      setFormHint(null);
      return;
    }
    onJoin({ mode: 'join', roomCode: room.code });
  };

  const handleConfirmLockedJoin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!promptRoom) return;
    if (!promptPassword.trim()) {
      setFormHint(ar ? 'أدخل كلمة سر الغرفة أولًا' : 'Please enter the room password');
      return;
    }
    onJoin({
      mode: 'join',
      roomCode: promptRoom.code,
      password: promptPassword.trim(),
    });
  };

  const handleJoinByCode = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = codeInput.trim().toUpperCase();
    if (clean.length < 3) {
      setFormHint(ar ? 'أدخل كود غرفة صحيح (مثلاً K7M9P2 أو PUB1)' : 'Enter a valid room code (e.g. K7M9P2 or PUB1)');
      return;
    }
    setFormHint(null);
    onJoin({
      mode: 'join',
      roomCode: clean,
      password: codePassword.trim() || undefined,
    });
  };

  const handleCreateRoom = (e: React.FormEvent) => {
    e.preventDefault();
    if (visibility === 'locked' && createPassword.trim().length < 2) {
      setFormHint(ar ? 'اختر كلمة سر من حرفين على الأقل للغرفة المغلقة' : 'Enter a password (at least 2 chars) for a locked room');
      return;
    }
    setFormHint(null);
    onJoin({
      mode: 'create',
      roomName: roomName.trim() || undefined,
      visibility,
      maxPlayers,
      password: visibility === 'locked' ? createPassword.trim() : undefined,
    });
  };

  return (
    <div className="modal-backdrop room-modal-backdrop" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        className="modal-card room-browser-card"
        dir={ar ? 'rtl' : 'ltr'}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div className="room-title-wrap">
            <h2>
              <Globe size={20} />{' '}
              {ar ? 'غرف اللعب الجماعي' : 'Multiplayer Rooms'}
            </h2>
            <span className="room-online-pill">
              <span className="room-live-dot" />
              {totalOnline} {ar ? 'متصل الآن' : 'Online'}
            </span>
          </div>
          <button
            type="button"
            className="icon-close-btn"
            aria-label={ar ? 'إغلاق' : 'Close'}
            onClick={onClose}
          >
            <X />
          </button>
        </div>

        {/* Hero 1-Click Public Server Card */}
        <div className="room-quick-banner">
          <div>
            <strong>{ar ? 'السيرفر العام التلقائي' : 'Quick Play · Public Server'}</strong>
            <p>
              {ar
                ? `دخول فوري لأفضل سيرفر عام متاح (حتى ${DEFAULT_ROOM_MAX_PLAYERS} لاعبًا لكل لوبي لضمان أعلى ثبات)`
                : `Jump straight into the best active public lobby (max ${DEFAULT_ROOM_MAX_PLAYERS} players per shard for smooth FPS)`}
            </p>
          </div>
          <button type="button" className="btn-primary room-quick-btn" onClick={handleQuickPublic}>
            <Zap size={17} /> {ar ? 'دخول السيرفر العام' : 'Play Public'}
          </button>
        </div>

        {/* Mode Tabs */}
        <div className="room-tabs">
          <button
            type="button"
            className={tab === 'browse' ? 'active' : ''}
            onClick={() => {
              setTab('browse');
              setPromptRoom(null);
              setFormHint(null);
            }}
          >
            <Search size={15} /> {ar ? 'تصفح الغرف' : 'Browse Rooms'}
          </button>
          <button
            type="button"
            className={tab === 'create' ? 'active' : ''}
            onClick={() => {
              setTab('create');
              setFormHint(null);
            }}
          >
            <Plus size={15} /> {ar ? 'إنشاء غرفة' : 'Create Room'}
          </button>
          <button
            type="button"
            className={tab === 'code' ? 'active' : ''}
            onClick={() => {
              setTab('code');
              setFormHint(null);
            }}
          >
            <KeyRound size={15} /> {ar ? 'دخول بالكود' : 'Join by Code'}
          </button>
        </div>

        {formHint && <div className="room-alert">{formHint}</div>}

        {/* TAB 1: BROWSE & SEARCH ROOMS */}
        {tab === 'browse' && (
          <div className="room-tab-body">
            <div className="room-search-row">
              <div className="room-search-box">
                <Search size={16} />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={ar ? 'ابحث باسم الغرفة أو الكود...' : 'Search room name or code...'}
                />
              </div>
              <button
                type="button"
                className="btn-secondary room-refresh-btn"
                onClick={() => void fetchRooms()}
                title={ar ? 'تحديث القائمة' : 'Refresh'}
              >
                <RefreshCw size={15} className={loading ? 'spin' : ''} />
              </button>
            </div>

            <div className="room-filter-pills">
              {(
                [
                  ['all', ar ? 'الكل' : 'All'],
                  ['public', ar ? 'عام' : 'Public'],
                  ['open', ar ? 'مفتوحة' : 'Open'],
                  ['locked', ar ? 'مغلقة 🔒' : 'Locked 🔒'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  className={filter === key ? 'active' : ''}
                  onClick={() => setFilter(key)}
                >
                  {label}
                </button>
              ))}
            </div>

            {promptRoom && (
              <form className="room-pwd-prompt" onSubmit={handleConfirmLockedJoin}>
                <span>
                  <Lock size={15} />{' '}
                  {ar
                    ? `أدخل كلمة سر الغرفة "${promptRoom.name}"`
                    : `Password for "${promptRoom.name}"`}
                </span>
                <div className="room-pwd-row">
                  <input
                    type="password"
                    autoFocus
                    value={promptPassword}
                    onChange={(e) => setPromptPassword(e.target.value)}
                    placeholder={ar ? 'كلمة السر' : 'Room password'}
                  />
                  <button type="submit" className="btn-primary">
                    {ar ? 'دخول' : 'Join'}
                  </button>
                  <button
                    type="button"
                    className="btn-ghost"
                    onClick={() => setPromptRoom(null)}
                  >
                    {ar ? 'إلغاء' : 'Cancel'}
                  </button>
                </div>
              </form>
            )}

            <div className="room-list">
              {loading && rooms.length === 0 ? (
                <div className="room-empty">
                  {ar ? 'جارٍ تحميل الغرف...' : 'Loading active rooms...'}
                </div>
              ) : fetchError ? (
                <div className="room-empty">
                  {ar
                    ? 'تعذر تحميل قائمة الغرف الآن — يمكنك الدخول مباشرة للسيرفر العام.'
                    : 'Could not load room list — you can still click Play Public above.'}
                </div>
              ) : rooms.length === 0 ? (
                <div className="room-empty">
                  {ar
                    ? 'لا توجد غرف مطابقة للبحث — أنشئ غرفتك الآن!'
                    : 'No matching rooms found — create your own room!'}
                </div>
              ) : (
                rooms.map((r) => {
                  const full = r.players >= r.maxPlayers;
                  return (
                    <div className="room-row" key={r.code}>
                      <div className="room-row-info">
                        <div className="room-row-title">
                          {r.hasPassword ? (
                            <Lock size={14} className="accent-amber" />
                          ) : r.visibility === 'public' ? (
                            <Globe size={14} className="accent-cyan" />
                          ) : (
                            <Unlock size={14} className="accent-emerald" />
                          )}
                          <strong>{r.name}</strong>
                          <span className="room-code-chip">{r.code}</span>
                        </div>
                        <small>
                          {r.visibility === 'public'
                            ? ar
                              ? 'سيرفر عام'
                              : 'Public Server'
                            : r.hasPassword
                              ? ar
                                ? 'غرفة مغلقة بكلمة سر'
                                : 'Locked Room'
                              : ar
                                ? 'غرفة مفتوحة'
                                : 'Open Room'}
                          {r.hostName ? ` · ${r.hostName}` : ''}
                        </small>
                      </div>
                      <div className="room-row-actions">
                        <span className={`room-cap-pill ${full ? 'is-full' : ''}`}>
                          <Users size={13} /> {r.players}/{r.maxPlayers}
                        </span>
                        <button
                          type="button"
                          className={full ? 'btn-ghost' : 'btn-secondary'}
                          disabled={full}
                          onClick={() => handleClickRoom(r)}
                        >
                          {full ? (ar ? 'ممتلئة' : 'Full') : ar ? 'انضمام' : 'Join'}
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* TAB 2: CREATE ROOM */}
        {tab === 'create' && (
          <form className="room-form" onSubmit={handleCreateRoom}>
            <label>
              <span>{ar ? 'اسم الغرفة (اختياري)' : 'Room Name (optional)'}</span>
              <input
                type="text"
                maxLength={24}
                value={roomName}
                onChange={(e) => setRoomName(e.target.value)}
                placeholder={ar ? 'مثلاً: تحدي القمة مع الأصدقاء' : 'e.g. Parkour With Friends'}
              />
            </label>

            <div className="room-field-group">
              <span>{ar ? 'الحد الأقصى للاعبين في الغرفة' : 'Max Players per Room'}</span>
              <div className="room-preset-row">
                {MAX_PLAYER_PRESETS.map((n) => (
                  <button
                    key={n}
                    type="button"
                    className={maxPlayers === n ? 'active' : ''}
                    onClick={() => setMaxPlayers(n)}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>

            <div className="room-field-group">
              <span>{ar ? 'نوع الغرفة' : 'Room Privacy'}</span>
              <div className="room-vis-grid">
                <button
                  type="button"
                  className={visibility === 'open' ? 'active' : ''}
                  onClick={() => setVisibility('open')}
                >
                  <Unlock size={16} />
                  <strong>{ar ? 'مفتوحة' : 'Open'}</strong>
                  <small>{ar ? 'تظهر للجميع' : 'Listed publicly'}</small>
                </button>
                <button
                  type="button"
                  className={visibility === 'locked' ? 'active' : ''}
                  onClick={() => setVisibility('locked')}
                >
                  <Lock size={16} />
                  <strong>{ar ? 'مغلقة بكلمة سر' : 'Locked'}</strong>
                  <small>{ar ? 'تظهر بقفل 🔒' : 'Listed + Password'}</small>
                </button>
                <button
                  type="button"
                  className={visibility === 'private' ? 'active' : ''}
                  onClick={() => setVisibility('private')}
                >
                  <Shield size={16} />
                  <strong>{ar ? 'خاصة (للأصدقاء)' : 'Private'}</strong>
                  <small>{ar ? 'بالرابط أو الكود فقط' : 'Invite link / code only'}</small>
                </button>
              </div>
            </div>

            {visibility === 'locked' && (
              <label>
                <span>{ar ? 'كلمة سر الغرفة' : 'Room Password'}</span>
                <input
                  type="password"
                  maxLength={24}
                  value={createPassword}
                  onChange={(e) => setCreatePassword(e.target.value)}
                  placeholder={ar ? 'اكتب كلمة السر...' : 'Enter room password...'}
                />
              </label>
            )}

            <button type="submit" className="btn-primary full-width">
              <Plus size={18} /> {ar ? 'إنشاء الغرفة والدخول الآن' : 'Create & Join Room'}
            </button>
          </form>
        )}

        {/* TAB 3: JOIN BY CODE */}
        {tab === 'code' && (
          <form className="room-form" onSubmit={handleJoinByCode}>
            <p className="room-code-hint">
              {ar
                ? 'أدخل كود الغرفة الخاصة أو المغلقة (6 أحرف مثل K7M9P2) للانضمام مباشرة مع أصدقائك.'
                : 'Enter a Private or Locked room code (e.g. K7M9P2) to join your friends directly.'}
            </p>
            <label>
              <span>{ar ? 'كود الغرفة' : 'Room Code'}</span>
              <input
                type="text"
                maxLength={10}
                autoFocus
                value={codeInput}
                onChange={(e) =>
                  setCodeInput(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))
                }
                placeholder="K7M9P2"
                className="room-code-input"
              />
            </label>
            <label>
              <span>{ar ? 'كلمة السر (إن كانت الغرفة مقفلة)' : 'Password (if locked)'}</span>
              <input
                type="password"
                maxLength={24}
                value={codePassword}
                onChange={(e) => setCodePassword(e.target.value)}
                placeholder={ar ? 'اختياري للغرف غير المقفلة' : 'Optional for unlocked rooms'}
              />
            </label>
            <button type="submit" className="btn-primary full-width">
              <KeyRound size={17} /> {ar ? 'انضمام للغرفة' : 'Join Room'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
