import React, { useEffect, useMemo, useState } from 'react';
import {
  Backpack,
  Users,
  Coins,
  Hand,
  Anchor,
  Wind,
  Zap,
  Flame,
  Shield,
  Shirt,
  Sparkles,
  Pencil,
  X,
  Share2,
  Check,
  DoorOpen,
  Lock,
  Globe,
  PlayCircle,
} from 'lucide-react';
import {
  items,
  slapItems,
  carpetItems,
  prices,
  isSlapItem,
  isCarpetItem,
  CARPET_SPECS,
  SLAP_SPECS,
  arena,
  atGate,
  type BuyableItem,
  type Item,
  type JoinErrorCode,
  type ShopItem,
} from './protocol';
import type { World, View } from './World';
import { getItemThumbnails } from './itemThumbnails';
import { ItemPreview3D } from './ItemPreview3D';
import { ProgressionPanel } from './ProgressionPanel';
import { CarpetUnlockModal } from '../components/CarpetUnlockModal';
import { ACHIEVEMENT_MAP } from './progression';
import { markGoldenCarpetUnlockedLocally } from '../storage/persistence';
import './social.css';

const ENGLISH_NAME_RE = /^[A-Za-z][A-Za-z0-9_-]{2,15}$/;

type InvCategory = 'all' | 'slap' | 'special' | 'movement';
type Rarity = 'common' | 'rare' | 'epic' | 'legendary';

const ITEM_META: Record<
  Item,
  { category: Exclude<InvCategory, 'all'>; rarity: Rarity; accent: string }
> = {
  slap: { category: 'slap', rarity: 'common', accent: '#38bdf8' },
  slap_electric: { category: 'slap', rarity: 'rare', accent: '#0ea5e9' },
  slap_fire: { category: 'slap', rarity: 'epic', accent: '#f97316' },
  slap_heavy: { category: 'slap', rarity: 'epic', accent: '#f59e0b' },
  slap_rainbow: { category: 'slap', rarity: 'legendary', accent: '#d946ef' },
  taser: { category: 'special', rarity: 'rare', accent: '#38bdf8' },
  hook: { category: 'movement', rarity: 'common', accent: '#60a5fa' },
  carpet: { category: 'movement', rarity: 'epic', accent: '#facc15' },
  carpet_rainbow: { category: 'movement', rarity: 'legendary', accent: '#c084fc' },
};

const RARITY_COLOR: Record<Rarity, string> = {
  common: '#94a3b8',
  rare: '#38bdf8',
  epic: '#f97316',
  legendary: '#e879f9',
};

const messages: Record<string, string[]> = {
  bought: ['Equipped!', 'تم التجهيز!'],
  declined: ['Not enough coins', 'الرصيد غير كافٍ'],
  closer: ['Move closer', 'اقترب أكثر'],
  wait: ['Recharging', 'جارٍ الشحن'],
  miss: ['Aim closer (36m)', 'صوّب أقرب (٣٦م)'],
  arena: ['Slap Zone only', 'بساحة الكف فقط'],
  enterArena: ['Slap Zone', 'ساحة الكف'],
  enterFireSlap: ['Fire Slap Volcano!', 'بركان كف النار!'],
  unlockedFireSlap: ['Fire Slap Unlocked!', 'تم فتح كف النار مجاناً!'],
  leaveArena: ['Lobby', 'اللوبي'],
  returnTower: ['Floor 3', 'الطابق ٣'],
  nobody: ['No player nearby', 'لا يوجد لاعب قريب'],
  hit: ['Protected 7s', 'حماية ٧ث'],
  taserZap: ['ZAP!', 'صعق ناجح!'],
  taserAim: ['Aim or tap player', 'صوّب أو المس اللاعب'],
  taserFar: ['Too far (15m max)', 'بعيد (١٥م)'],
  shocked: ['SHOCKED 2.5s!', 'مكهرب ٢.٥ث!'],
  unlockedElectric: ['Electric Taser Unlocked!', 'تم فتح الصاعق!'],
  nameChanged: ['Name saved!', 'تم حفظ الاسم!'],
  nameTaken: ['Name taken', 'الاسم مستخدم'],
  nameInvalid: ['3–16 English chars (A–Z, 0–9)', '٣–١٦ حرفًا إنجليزيًا أو رقمًا'],
  adRewarded: ['+50 Coins!', '+٥٠ عملة!'],
  checkpoint: ['Checkpoint saved', 'تم الحفظ'],
  summit: ['Summit! Coins reset', 'القمة! تجددت العملات'],
  fall: ['Try again', 'حاول مجددًا'],
  hazard: ['Watch out!', 'انتبه!'],
};

const icons: Record<Item, typeof Anchor> = {
  hook: Anchor,
  slap: Hand,
  slap_electric: Zap,
  slap_fire: Flame,
  slap_heavy: Shield,
  slap_rainbow: Sparkles,
  carpet: Wind,
  carpet_rainbow: Sparkles,
  taser: Zap,
};

export const SocialPanel = React.memo(function SocialPanel({
  world,
  state,
  leave,
  ar,
  onShopState,
  onEquipCue,
  onNameChange,
  onCopyInvite,
  onOpenRooms,
  onOpenCustomize,
  canWatchAd,
  onWatchRewardedAd,
}: {
  world: World;
  state: View;
  leave: () => void;
  ar: boolean;
  onShopState?: (open: boolean) => void;
  onEquipCue?: () => void;
  onNameChange?: (nextName: string) => void;
  onCopyInvite?: (roomCode: string) => void;
  onOpenRooms?: () => void;
  onOpenCustomize?: () => void;
  canWatchAd?: boolean;
  onWatchRewardedAd?: () => Promise<boolean>;
}) {
  const { frame: f, account, error } = state;
  const room = f?.room ?? state.room;
  const [panel, setPanel] = useState<'bag' | 'players' | 'rename' | 'progression' | ShopItem>();
  const [confirm, setConfirm] = useState(false);
  const [celebrate, setCelebrate] = useState<{ text: string; stamp: number } | null>(null);
  const [nameInput, setNameInput] = useState('');
  const [nameHint, setNameHint] = useState<string | null>(null);
  const [inviteCopied, setInviteCopied] = useState(false);
  const [adBusy, setAdBusy] = useState(false);
  const [adCooldownUntil, setAdCooldownUntil] = useState(0);
  const [invCategory, setInvCategory] = useState<InvCategory>('all');
  const [selectedItem, setSelectedItem] = useState<Item>('slap');
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  const [dismissedCarpetStamp, setDismissedCarpetStamp] = useState(0);

  const showCarpetUnlockModal = Boolean(
    state.carpetUnlock && state.carpetUnlock.stamp > dismissedCarpetStamp
  );

  // Sync local Golden Carpet flag when server unlocks it
  useEffect(() => {
    if (state.carpetUnlock) {
      markGoldenCarpetUnlockedLocally();
    }
  }, [state.carpetUnlock]);

  const me = f?.players.find((p) => p.id === f.id);
  const active = me?.equipped;
  const currentName = me?.name ?? account?.name ?? '';
  const ownedList = useMemo(
    () => items.filter((it) => account?.owned.includes(it)),
    [account?.owned]
  );

  // Lazily generate real 3D PNG thumbnails ONCE when user opens Inventory or Shop or owns items
  useEffect(() => {
    if (panel === 'bag' || panel === 'slap' || panel === 'carpet' || ownedList.length > 0) {
      if (Object.keys(thumbs).length < items.length) {
        setThumbs(getItemThumbnails());
      }
    }
  }, [panel, ownedList.length, thumbs]);

  // Default selected item in Inventory to currently equipped item (or first owned item)
  useEffect(() => {
    if (panel === 'bag') {
      if (active) setSelectedItem(active);
      else if (ownedList.length > 0) setSelectedItem(ownedList[0]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [panel]);

  const name: Record<Item, string> = ar
    ? {
        hook: 'الخطاف',
        slap: 'كف قياسي',
        slap_electric: 'كف كهربائي',
        slap_fire: 'كف ناري',
        slap_heavy: 'كف عملاق ثقيل',
        slap_rainbow: 'كف قوس قزح',
        carpet: 'السجادة الذهبية',
        carpet_rainbow: 'سجادة قوس قزح',
        taser: 'الصاعق الكهربائي',
      }
    : {
        hook: 'Grappling Hook',
        slap: 'Standard Slap',
        slap_electric: 'Electric Slap',
        slap_fire: 'Fire Slap',
        slap_heavy: 'Heavy Slap',
        slap_rainbow: 'Rainbow Slap',
        carpet: 'Golden Carpet',
        carpet_rainbow: 'Rainbow Trail Carpet',
        taser: 'Electric Taser',
      };

  const desc: Record<Item, string> = ar
    ? {
        hook: 'صوّب واضغط E للسحب (٣٦م).',
        slap: 'اضغط E في الباركور أو ساحة الكف لصفع اللاعبين ودفعهم للخلف.',
        slap_electric: 'صفعة كهربائية تصعق وتجمّد الخصم (١.٥ث) مع دفع.',
        slap_fire: 'صفعة نارية تقذف الخصم عاليًا بشرارات اللهب.',
        slap_heavy: 'قفاز عملاق بدفع هائل وتجميد راجدول ٢.٦ث.',
        slap_rainbow: 'صفعة قوس قزح تقذف الخصم لأعلى مع انفجار ألوان.',
        carpet: 'مكافأة إكمال البرج! Space ↑ · C ↓ · E هبوط. سرعة ١.٠x.',
        carpet_rainbow: 'سجادة بنفسجية وذهبية بأثر قوس قزح حصري وسرعة طيران أسرع (١.٢٤x)!',
        taser: 'صوّب + E أو المس اللاعب للتجميد (٢.٥ث).',
      }
    : {
        hook: 'Aim & press E to grapple (36m).',
        slap: 'Press E anywhere in the Tower or Slap Zone to slap rivals and knock them back.',
        slap_electric: 'Voltage slap: knocks back + 1.5s electric shock stun.',
        slap_fire: 'Blazing uppercut slap with fiery high launch & embers.',
        slap_heavy: 'Titan gauntlet: massive knockback & 2.6s heavy ragdoll.',
        slap_rainbow: 'Prismatic super-bounce slap with rainbow burst.',
        carpet: 'Tower Summit Reward! Space ↑ · C ↓ · E land. 1.0x flight speed.',
        carpet_rainbow: 'Royal purple & gold carpet with exclusive Rainbow Trail & 1.24x faster flight!',
        taser: 'Aim + E or tap player to freeze (2.5s).',
      };

  const catLabel: Record<InvCategory, string> = ar
    ? { all: 'الكل', slap: 'قفازات الكف', special: 'قدرات خاصة', movement: 'حركة وتنقل' }
    : { all: 'All', slap: 'Slap Tools', special: 'Special', movement: 'Movement' };

  const rarityLabel: Record<Rarity, string> = ar
    ? { common: 'عادي', rare: 'نادر', epic: 'ملحمي', legendary: 'أسطوري' }
    : { common: 'Common', rare: 'Rare', epic: 'Epic', legendary: 'Legendary' };

  const filteredItems = useMemo(
    () =>
      items.filter(
        (it) => invCategory === 'all' || ITEM_META[it].category === invCategory
      ),
    [invCategory]
  );

  // Celebration banner for Level-Ups, Achievement Unlocks, and Reward Claims!
  useEffect(() => {
    const ev = state.progEvent;
    if (!ev) return;
    if (ev.leveledUp) {
      setCelebrate({
        text: ar ? `🎉 مستوى جديد! LV.${ev.newLevel}` : `🎉 LEVEL UP! LV.${ev.newLevel}`,
        stamp: ev.stamp,
      });
    } else if (ev.unlockedAchievements.length > 0) {
      const def = ACHIEVEMENT_MAP.get(ev.unlockedAchievements[0]);
      if (def) {
        setCelebrate({
          text: ar ? `🏆 إنجاز: ${def.titleAr}` : `🏆 Unlocked: ${def.titleEn}`,
          stamp: ev.stamp,
        });
      }
    } else if (ev.source === 'mission' || ev.source === 'achievement') {
      setCelebrate({
        text: `+${ev.xpGained} XP · +${ev.coinGained ?? 0} ${ar ? 'عملة' : 'Coins'}!`,
        stamp: ev.stamp,
      });
    }
  }, [state.progEvent, ar]);

  useEffect(() => {
    if (!celebrate) return;
    const t = window.setTimeout(() => setCelebrate(null), 3200);
    return () => window.clearTimeout(t);
  }, [celebrate]);

  // Sync server-authoritative unique English name to App/localStorage whenever updated
  useEffect(() => {
    if (currentName) onNameChange?.(currentName);
  }, [currentName, onNameChange]);

  useEffect(() => {
    if (state.notice === 'nameChanged' && panel === 'rename') {
      setNameHint(null);
      setPanel(undefined);
    } else if (state.notice === 'nameTaken' && panel === 'rename') {
      setNameHint(messages.nameTaken[ar ? 1 : 0]);
    } else if (state.notice === 'nameInvalid' && panel === 'rename') {
      setNameHint(messages.nameInvalid[ar ? 1 : 0]);
    }
  }, [state.notice, state.stamp, panel, ar]);

  useEffect(() => {
    setConfirm(false);
    setPanel(f?.near);
  }, [f?.near]);

  const equipItem = (item: Item) => {
    onEquipCue?.();
    world.blocked = false;
    world.send({ type: 'input', paused: false });
    world.send({ type: 'equip', item });
  };

  useEffect(() => {
    const isShopShelf = panel === 'hook' || panel === 'slap' || panel === 'carpet';
    onShopState?.(isShopShelf);
    world.blocked = !!panel;
    if (panel) document.exitPointerLock?.();

    const key = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (panel === 'rename') {
        if (e.code === 'Escape') {
          e.stopImmediatePropagation();
          setPanel(undefined);
        }
        return;
      }
      if (e.code === 'KeyE' && !panel) world.use();
      if (e.code === 'KeyB') setPanel(panel === 'bag' ? undefined : 'bag');
      if (e.code === 'KeyM') setPanel(panel === 'progression' ? undefined : 'progression');
      if (e.code === 'Escape' && panel) {
        e.stopImmediatePropagation();
        setPanel(undefined);
      }
      // Quick-Access Hotbar 1..8 keyboard shortcuts!
      if (!panel && e.code.startsWith('Digit')) {
        const idx = Number(e.code.slice(5)) - 1;
        if (idx >= 0 && idx < ownedList.length) {
          equipItem(ownedList[idx]);
        }
      }
    };
    window.addEventListener('keydown', key, true);
    return () => {
      world.blocked = world.up = world.down = false;
      window.removeEventListener('keydown', key, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [panel, world, ownedList]);

  const close = () => setPanel(undefined);
  const openRename = () => {
    setNameInput(currentName);
    setNameHint(null);
    setPanel('rename');
  };
  const submitRename = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = nameInput.trim();
    if (!ENGLISH_NAME_RE.test(trimmed)) {
      setNameHint(messages.nameInvalid[ar ? 1 : 0]);
      return;
    }
    setNameHint(null);
    world.send({ type: 'rename', name: trimmed });
  };

  const inside = me && arena(me.p);
  const rawNotice = state.notice ?? '';
  const baseNotice = rawNotice.startsWith('hit:')
    ? 'hit'
    : rawNotice.startsWith('slap:')
      ? ''
      : rawNotice;
  const notice =
    baseNotice === 'slapOnly'
      ? ar
        ? 'أدوات الكف أو الصاعق فقط داخل الساحة'
        : 'Slap tools or Electric Taser only here'
      : baseNotice === 'arena'
        ? ar
          ? 'ادخل بوابة ساحة الكف يسار البداية'
          : 'Enter the Slap Zone left of spawn'
        : messages[baseNotice]?.[ar ? 1 : 0];
  const isFlying = world.localFlying || Boolean(me?.flying);
  const inUse = isFlying || Boolean(me?.anchor);
  const shelf = panel === 'hook' || panel === 'slap' || panel === 'carpet' ? panel : null;
  const Icon = shelf ? icons[shelf] : Backpack;

  const errorText = (code: JoinErrorCode): string => {
    if (code === 'duplicate') return ar ? 'حسابك متصل بالفعل في تبويب آخر' : 'Already connected in another tab';
    if (code === 'room_full') return ar ? 'هذه الغرفة ممتلئة بالكامل' : 'This room is full';
    if (code === 'room_not_found') return ar ? 'الغرفة غير موجودة أو انتهت' : 'Room not found or closed';
    if (code === 'wrong_password') return ar ? 'كلمة سر الغرفة غير صحيحة' : 'Incorrect room password';
    if (code === 'server_full') return ar ? 'السيرفر مزدحم حاليًا — حاول بعد قليل' : 'Server is busy — please try again shortly';
    return ar ? 'انقطع الاتصال بالسيرفر' : 'Connection lost';
  };

  const handleInviteClick = () => {
    if (!room) return;
    onCopyInvite?.(room.code);
    setInviteCopied(true);
    window.setTimeout(() => setInviteCopied(false), 2000);
  };

  const selMeta = ITEM_META[selectedItem];
  const selOwned = Boolean(account?.owned.includes(selectedItem));
  const selEquipped = active === selectedItem;
  const selSpec = isSlapItem(selectedItem) ? SLAP_SPECS[selectedItem] : null;
  const unlockHint = (item: Item): string => {
    if (item === 'carpet') return ar ? 'مكافأة حصرية · أكمل البرج لفتحها' : 'Reward · Complete the Tower to unlock';
    if (item === 'taser') return ar ? 'مجاني · باركور الطابق ٢–٣' : 'FREE · Floor 2–3 Sky Parkour';
    if (item === 'slap_fire') return ar ? 'مجاني من بركان النار أو متجر الكف' : 'FREE in Fire Volcano or Slap Shop';
    return ar ? `متاح في المتجر · ${prices[item as BuyableItem]} عملة` : `Shop Stall · ${prices[item as BuyableItem]} Coins`;
  };

  return (
    <div className="social">
      {(!f || error) && (
        <div className="modal-backdrop">
          <div className="modal-card" style={{ display: 'grid', gap: '12px', textAlign: 'center', maxWidth: '380px' }}>
            <h2>{error ? errorText(error) : ar ? 'جارٍ الدخول للغرفة...' : 'Joining room…'}</h2>
            <div style={{ display: 'flex', gap: '8px', justifyContent: 'center', flexWrap: 'wrap' }}>
              {error && onOpenRooms && (
                <button className="btn-primary" onClick={onOpenRooms}>
                  {ar ? 'تصفح الغرف' : 'Browse Rooms'}
                </button>
              )}
              <button className="btn-secondary" onClick={leave}>
                {ar ? 'رجوع للقائمة' : 'Back'}
              </button>
            </div>
          </div>
        </div>
      )}

      {f && !error && (
        <>
          <div className="social-nav">
            <button onClick={openRename} title={ar ? 'تغيير اسمك الإنجليزي' : 'Change unique English name'}>
              <Pencil size={15} /> {currentName || 'Player'}
            </button>
            {room && (
              <button onClick={() => setPanel('players')} title={ar ? `الغرفة: ${room.name} (${room.code})` : `Room: ${room.name} (${room.code})`}>
                {room.hasPassword ? <Lock size={14} /> : <Globe size={14} />} {room.code} · {f.players.length}/{room.maxPlayers}
              </button>
            )}
            {!room && (
              <button onClick={() => setPanel('players')}>
                <Users size={18} />
                {f.players.length}
              </button>
            )}
            {room && onCopyInvite && (
              <button className="social-invite-btn" onClick={handleInviteClick} title={ar ? 'نسخ رابط وكود الدعوة للأصدقاء' : 'Copy invite link for friends'}>
                {inviteCopied ? <Check size={15} /> : <Share2 size={15} />} {inviteCopied ? (ar ? 'تم النسخ!' : 'Copied!') : ar ? 'دعوة' : 'Invite'}
              </button>
            )}
            {onOpenRooms && (
              <button onClick={onOpenRooms} title={ar ? 'تغيير الغرفة أو إنشاء غرفة' : 'Switch or create room'}>
                <DoorOpen size={16} /> {ar ? 'الغرف' : 'Rooms'}
              </button>
            )}
            <button onClick={() => setPanel('bag')}>
              <Backpack size={18} />
              {ar ? 'حقيبة' : 'Bag'}
            </button>
            <button onClick={() => setPanel('carpet')} title={ar ? 'اختيار السجادة الطائرة' : 'Select Flying Carpet'}>
              <Wind size={16} />
              {ar ? 'السجاد' : 'Carpets'}
            </button>
            {onOpenCustomize && (
              <button onClick={onOpenCustomize} title={ar ? 'تخصيص ملابس الشخصية مجانًا' : 'Customize character outfit (Free)'}>
                <Shirt size={16} />
                {ar ? 'تخصيص' : 'Customize'}
              </button>
            )}
            {state.progression && (
              <button
                className="prog-hud-btn"
                onClick={() => setPanel('progression')}
                title={ar ? 'التقدّم والمهام اليومية (M)' : 'Progression & Daily Missions (M)'}
              >
                <span className="prog-hud-lv">LV.{state.progression.level}</span>
                <span className="prog-hud-bar">
                  <span
                    style={{
                      width: `${Math.max(4, Math.min(100, Math.round((state.progression.xpIntoLevel / Math.max(1, state.progression.xpForNextLevel)) * 100)))}%`,
                    }}
                  />
                </span>
                {state.progression.claimableCount > 0 && (
                  <span className="prog-hud-dot">{state.progression.claimableCount}</span>
                )}
              </button>
            )}
            {import.meta.env.DEV && (
              <button onClick={() => world.send({ type: 'devCoins' })} title={ar ? 'إضافة 500 عملة للتجربة' : 'Add 500 test coins'}>
                <Coins size={16} />+500
              </button>
            )}
            {me && (inside || atGate(me.p)) && (
              <button onClick={() => world.send({ type: inside ? 'leave' : 'enter' })}>
                {inside ? (ar ? 'عودة للوبي' : 'Exit arena') : ar ? 'ادخل ساحة الكف' : 'Enter Slap Zone'}
              </button>
            )}
            {f.near && (
              <button
                onClick={() => {
                  setConfirm(false);
                  setPanel(f.near);
                }}
              >
                {ar ? 'متجر' : 'Shop'}
              </button>
            )}
          </div>

          {(active === 'hook' || active === 'taser') && !panel && <div className="fp-crosshair" />}
          {active === 'taser' && !panel && (
            <div style={{ position: 'fixed', left: '50%', top: 'calc(50% + 22px)', transform: 'translateX(-50%)', pointerEvents: 'none', fontSize: '0.72rem', fontWeight: 700, color: '#7dd3fc', textShadow: '0 1px 4px rgba(0,0,0,0.85)', whiteSpace: 'nowrap' }}>
              {ar ? 'صوّب + E أو المس' : 'Aim + E or Tap'}
            </div>
          )}

          {/* Synchronized Quick Equipment Hotbar (Real 3D Thumbnails + Keys 1..8) */}
          {!panel && ownedList.length > 0 && (
            <div className="inv-hotbar" role="toolbar" aria-label={ar ? 'شريط الأدوات السريع' : 'Quick equipment bar'}>
              {ownedList.map((item, idx) => {
                const Pic = icons[item];
                const isAct = active === item;
                return (
                  <button
                    key={item}
                    type="button"
                    className={`inv-slot ${isAct ? 'active' : ''}`}
                    title={`${name[item]} (${idx + 1})`}
                    onClick={() => equipItem(item)}
                  >
                    <span className="inv-slot-key">{idx + 1}</span>
                    {thumbs[item] ? <img src={thumbs[item]} alt={name[item]} /> : <Pic size={20} />}
                  </button>
                );
              })}
            </div>
          )}

          {active && (
            <div className="tool-use">
              {isFlying &&
                (['up', 'down'] as const).map((k) => (
                  <button
                    key={k}
                    onPointerDown={(e) => {
                      e.currentTarget.setPointerCapture(e.pointerId);
                      world[k] = true;
                    }}
                    onLostPointerCapture={() => (world[k] = false)}
                  >
                    {k === 'up' ? '↑' : '↓'}
                  </button>
                ))}
              <button onClick={() => world.use()} disabled={!inUse && f.cooldown > 0}>
                {inUse ? (ar ? 'إيقاف' : 'Release') : name[active]} ·{' '}
                {!inUse && f.cooldown > 0 ? f.cooldown.toFixed(1) + 's' : 'E'}
                {isCarpetItem(active) && ' · ∞'}
              </button>
            </div>
          )}

          {/* ===============================================================
              PREMIUM INTERACTIVE 3D INVENTORY MODAL
              =============================================================== */}
          {panel === 'bag' && (
            <div className="modal-backdrop" onClick={close}>
              <div
                role="dialog"
                aria-modal="true"
                className="modal-card inv-modal"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="modal-header">
                  <h2>
                    <Backpack size={22} /> {ar ? 'حقيبة الأدوات' : 'Inventory'}
                  </h2>
                  <div className="inv-top-row">
                    <span className="inv-coins-pill">
                      <Coins size={15} /> {account?.coins ?? 0}
                    </span>
                    <button aria-label={ar ? 'إغلاق' : 'Close'} className="icon-close-btn" onClick={close}>
                      <X />
                    </button>
                  </div>
                </div>

                <div className="inv-cats" role="tablist">
                  {(['all', 'slap', 'special', 'movement'] as InvCategory[]).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      role="tab"
                      aria-selected={invCategory === cat}
                      className={invCategory === cat ? 'active' : ''}
                      onClick={() => setInvCategory(cat)}
                    >
                      {catLabel[cat]}
                    </button>
                  ))}
                </div>

                <div className="inv-layout">
                  <div className="inv-grid">
                    {filteredItems.map((item) => {
                      const Pic = icons[item];
                      const meta = ITEM_META[item];
                      const owned = Boolean(account?.owned.includes(item));
                      const eq = active === item;
                      const sel = selectedItem === item;
                      return (
                        <button
                          key={item}
                          type="button"
                          className={`inv-card ${sel ? 'selected' : ''} ${eq ? 'equipped' : ''} ${!owned ? 'locked' : ''}`}
                          onClick={() => setSelectedItem(item)}
                        >
                          <span className="inv-rarity-dot" style={{ background: RARITY_COLOR[meta.rarity] }} />
                          {eq && <span className="inv-badge is-eq">{ar ? 'مجهّز' : 'EQ'}</span>}
                          {!owned && (
                            <span className="inv-badge is-lock">
                              <Lock size={10} />
                            </span>
                          )}
                          <div className="inv-card-thumb">
                            {thumbs[item] ? <img src={thumbs[item]} alt={name[item]} /> : <Pic size={30} />}
                          </div>
                          <span className="inv-card-name">{name[item]}</span>
                          <span className="inv-card-cat">{catLabel[meta.category]}</span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Interactive 3D Item Inspector */}
                  <div className="inv-inspector">
                    <div className="inv-preview-stage">
                      <ItemPreview3D item={selectedItem} accentColor={selMeta.accent} />
                      <span className="inv-drag-hint">{ar ? 'اسحب للدوران 3D' : 'Drag to rotate 3D'}</span>
                    </div>

                    <div className="inv-inspector-head">
                      <h3>{name[selectedItem]}</h3>
                      <span
                        className="inv-rarity-pill"
                        style={{
                          color: RARITY_COLOR[selMeta.rarity],
                          background: `${RARITY_COLOR[selMeta.rarity]}22`,
                          border: `1px solid ${RARITY_COLOR[selMeta.rarity]}66`,
                        }}
                      >
                        {rarityLabel[selMeta.rarity]}
                      </span>
                    </div>

                    <p className="inv-inspector-desc">{desc[selectedItem]}</p>

                    <div className="inv-stats">
                      {selSpec ? (
                        <>
                          <div className="inv-stat-chip">
                            <span>{ar ? 'الدفع' : 'Knockback'}</span>
                            <strong>{selSpec.knockback}</strong>
                          </div>
                          <div className="inv-stat-chip">
                            <span>{ar ? 'الرفع' : 'Lift'}</span>
                            <strong>{selSpec.upwardLift}</strong>
                          </div>
                          <div className="inv-stat-chip">
                            <span>{ar ? 'الراجدول' : 'Ragdoll'}</span>
                            <strong>{selSpec.ragdollSec}s</strong>
                          </div>
                          <div className="inv-stat-chip">
                            <span>{ar ? 'التهدئة' : 'Cooldown'}</span>
                            <strong>{selSpec.cooldownSec}s</strong>
                          </div>
                          {selSpec.shockSec > 0 && (
                            <div className="inv-stat-chip" style={{ gridColumn: '1 / -1' }}>
                              <span>{ar ? 'صعق كهربائي' : 'Electric Stun'}</span>
                              <strong>{selSpec.shockSec}s</strong>
                            </div>
                          )}
                        </>
                      ) : selectedItem === 'taser' ? (
                        <>
                          <div className="inv-stat-chip">
                            <span>{ar ? 'التجميد' : 'Stun'}</span>
                            <strong>2.5s</strong>
                          </div>
                          <div className="inv-stat-chip">
                            <span>{ar ? 'المدى' : 'Range'}</span>
                            <strong>15m</strong>
                          </div>
                        </>
                      ) : selectedItem === 'hook' ? (
                        <>
                          <div className="inv-stat-chip">
                            <span>{ar ? 'المدى' : 'Range'}</span>
                            <strong>36m</strong>
                          </div>
                          <div className="inv-stat-chip">
                            <span>{ar ? 'السعر' : 'Price'}</span>
                            <strong>{prices.hook}</strong>
                          </div>
                        </>
                      ) : isCarpetItem(selectedItem) ? (
                        <>
                          <div className="inv-stat-chip">
                            <span>{ar ? 'السرعة' : 'Speed'}</span>
                            <strong>{CARPET_SPECS[selectedItem].speedMultiplier.toFixed(2)}x</strong>
                          </div>
                          <div className="inv-stat-chip">
                            <span>{ar ? 'التأثير' : 'Effect'}</span>
                            <strong>
                              {CARPET_SPECS[selectedItem].hasRainbowTrail
                                ? ar
                                  ? 'أثر قوس قزح'
                                  : 'Rainbow Trail'
                                : ar
                                  ? 'بريق ذهبي'
                                  : 'Golden Shimmer'}
                            </strong>
                          </div>
                          <div className="inv-stat-chip" style={{ gridColumn: '1 / -1' }}>
                            <span>{ar ? 'الفتح' : 'Unlock'}</span>
                            <strong>
                              {selectedItem === 'carpet'
                                ? ar
                                  ? 'إكمال البرج'
                                  : 'Tower Summit Reward'
                                : `${prices.carpet_rainbow} ${ar ? 'عملة' : 'Coins'}`}
                            </strong>
                          </div>
                        </>
                      ) : null}
                    </div>

                    {selOwned ? (
                      <button
                        type="button"
                        className={`${selEquipped ? 'btn-secondary' : 'btn-primary'} inv-action-btn`}
                        onClick={() => equipItem(selectedItem)}
                      >
                        {selEquipped ? (ar ? 'إلغاء التجهيز' : 'Unequip') : ar ? 'تجهيز الآن' : 'Equip Item'}
                      </button>
                    ) : (
                      <div className="inv-unlock-note">{unlockHint(selectedItem)}</div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ===============================================================
              PREMIUM ANIMATED PROGRESSION, DAILY MISSIONS & ACHIEVEMENTS MODAL
              =============================================================== */}
          {panel === 'progression' && state.progression && (
            <ProgressionPanel
              data={state.progression}
              playerName={currentName}
              ar={ar}
              onClose={close}
              onClaimMission={(missionId) => world.send({ type: 'claimMission', missionId })}
              onClaimAchievement={(achId) => world.send({ type: 'claimAchievement', achId })}
              onSetTitle={(titleId) => world.send({ type: 'setTitle', titleId })}
            />
          )}

          {/* Other Modals: Rename / Players / Shop Stalls */}
          {panel && panel !== 'bag' && panel !== 'progression' && (
            <div className="modal-backdrop" onClick={close}>
              <div role="dialog" aria-modal="true" className="modal-card trade" onClick={(e) => e.stopPropagation()}>
                <div className="modal-header">
                  <h2>
                    {panel === 'rename'
                      ? ar
                        ? 'تغيير الاسم الإنجليزي'
                        : 'Change Player Name'
                      : panel === 'players'
                        ? ar
                          ? 'اللاعبون'
                          : 'Players'
                        : ar
                          ? 'متجر الأدوات'
                          : 'Item Shop'}
                  </h2>
                  <button aria-label={ar ? 'إغلاق' : 'Close'} className="icon-close-btn" onClick={close}>
                    <X />
                  </button>
                </div>

                {panel === 'rename' ? (
                  <form onSubmit={submitRename} style={{ display: 'grid', gap: '10px' }}>
                    <input
                      type="text"
                      value={nameInput}
                      maxLength={16}
                      autoFocus
                      placeholder="Player123"
                      onChange={(e) => {
                        setNameInput(e.target.value.replace(/[^A-Za-z0-9_-]/g, ''));
                        setNameHint(null);
                      }}
                      style={{
                        padding: '10px 12px',
                        borderRadius: '10px',
                        border: '1px solid rgba(56,189,248,0.45)',
                        background: 'rgba(15,23,42,0.85)',
                        color: '#f8fafc',
                        fontSize: '1rem',
                        fontWeight: 600,
                      }}
                    />
                    {nameHint && <p style={{ margin: 0, color: '#f87171', fontSize: '0.84rem', fontWeight: 600 }}>{nameHint}</p>}
                    <button type="submit" className="btn-primary">
                      {ar ? 'حفظ' : 'Save'}
                    </button>
                  </form>
                ) : panel === 'players' ? (
                  f.players.map((p) => (
                    <div className="record-row" key={p.id}>
                      {p.name} {p.title ? `· [${p.title}]` : ''} {p.id === f.id ? '★' : ''} · {(p.shocked ?? 0) > 0 ? '⚡ SHOCKED' : p.safe ? (ar ? 'آمن' : 'Safe') : ar ? 'داخل الدائرة' : 'In arena'}
                    </div>
                  ))
                ) : (
                  <>
                    <strong className="accent-amber">
                      <Coins size={17} /> {account?.coins} · {ar ? 'رصيد اللعب الحر' : 'Online coins'}
                    </strong>
                    {canWatchAd && onWatchRewardedAd && (
                      <button
                        type="button"
                        className="btn-primary"
                        disabled={adBusy || Date.now() < adCooldownUntil}
                        onClick={async () => {
                          if (adBusy || Date.now() < adCooldownUntil) return;
                          setAdBusy(true);
                          try {
                            const ok = await onWatchRewardedAd();
                            if (ok) setAdCooldownUntil(Date.now() + 60000);
                          } finally {
                            setAdBusy(false);
                          }
                        }}
                        style={{ background: 'linear-gradient(135deg,#f59e0b,#d97706)', color: '#0f172a', fontWeight: 900 }}
                      >
                        <PlayCircle size={18} />{' '}
                        {adBusy
                          ? ar
                            ? 'جارٍ عرض الإعلان...'
                            : 'Loading Ad...'
                          : Date.now() < adCooldownUntil
                            ? ar
                              ? 'جاهز بعد دقيقة'
                              : 'Ready in 1 min'
                            : ar
                              ? 'شاهد إعلان · +50 عملة مجانًا'
                              : 'Watch Ad · +50 Free Coins'}
                      </button>
                    )}

                    {shelf === 'carpet' ? (
                      <>
                        <h2>{ar ? 'السجاد الطائر' : 'Flying Carpets'}</h2>
                        <p>
                          {ar
                            ? 'اختر سجادتك المفضلة للطيران فوق البرج!'
                            : 'Select or unlock your favorite Flying Carpet!'}
                        </p>
                        <div style={{ display: 'grid', gap: '9px', width: '100%' }}>
                          {carpetItems.map((cKey) => {
                            const spec = CARPET_SPECS[cKey];
                            const Pic = icons[cKey];
                            const owned = Boolean(account?.owned.includes(cKey));
                            const isEq = active === cKey;
                            const isBuyable = cKey === 'carpet_rainbow';
                            const canBuy = isBuyable && (account?.coins ?? 0) >= prices.carpet_rainbow;
                            const nearCarpetStall = f.near === 'carpet';
                            return (
                              <div
                                key={cKey}
                                style={{
                                  display: 'grid',
                                  gridTemplateColumns: '56px 1fr auto',
                                  alignItems: 'center',
                                  gap: '10px',
                                  background: isEq
                                    ? 'linear-gradient(135deg, rgba(30, 64, 130, 0.88), rgba(18, 42, 92, 0.92))'
                                    : 'rgba(15, 28, 56, 0.72)',
                                  padding: '9px 11px',
                                  borderRadius: '12px',
                                  border: `1.5px solid ${isEq ? spec.accentHex : 'rgba(148, 163, 184, 0.28)'}`,
                                }}
                              >
                                <div
                                  style={{
                                    width: 56,
                                    height: 56,
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    background: 'rgba(10, 20, 44, 0.78)',
                                    borderRadius: 10,
                                    border: `1px solid ${spec.accentHex}55`,
                                  }}
                                >
                                  {thumbs[cKey] ? (
                                    <img
                                      src={thumbs[cKey]}
                                      alt={name[cKey]}
                                      style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                                    />
                                  ) : (
                                    <Pic size={24} style={{ color: spec.accentHex }} />
                                  )}
                                </div>
                                <div style={{ textAlign: ar ? 'right' : 'left', display: 'grid', gap: '3px' }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                                    <strong style={{ fontSize: '0.94rem', color: '#ffffff' }}>{name[cKey]}</strong>
                                    <span
                                      style={{
                                        fontSize: '0.68rem',
                                        fontWeight: 800,
                                        padding: '2px 7px',
                                        borderRadius: '999px',
                                        background: owned ? 'rgba(52, 211, 153, 0.2)' : 'rgba(148, 163, 184, 0.18)',
                                        color: owned ? '#34d399' : '#cbd5e1',
                                        border: `1px solid ${owned ? 'rgba(52,211,153,0.45)' : 'rgba(148,163,184,0.3)'}`,
                                      }}
                                    >
                                      {owned ? (ar ? 'مملوكة' : 'Owned') : ar ? 'مقفلة' : 'Locked'}
                                    </span>
                                  </div>
                                  <div style={{ fontSize: '0.74rem', color: '#bae6fd', fontWeight: 700 }}>
                                    {ar ? 'السرعة:' : 'Speed:'} {spec.speedMultiplier.toFixed(2)}x ·{' '}
                                    {spec.hasRainbowTrail
                                      ? ar
                                        ? 'أثر قوس قزح حصري'
                                        : 'Exclusive Rainbow Trail'
                                      : ar
                                        ? 'بريق ذهبي'
                                        : 'Golden Shimmer'}
                                  </div>
                                  <div style={{ fontSize: '0.71rem', opacity: 0.8 }}>
                                    {cKey === 'carpet'
                                      ? ar
                                        ? 'تُفتح مجانًا عند إكمال البرج والوصول للقمة'
                                        : 'Unlocked free upon completing the Tower'
                                      : ar
                                        ? 'متوفرة في متجر اللوبي بالعملات'
                                        : 'Exclusive Lobby Shop Carpet'}
                                  </div>
                                </div>
                                <div>
                                  {owned ? (
                                    <button
                                      className={isEq ? 'btn-primary' : 'btn-secondary'}
                                      style={{ padding: '7px 12px', fontSize: '0.8rem', whiteSpace: 'nowrap' }}
                                      onClick={() => {
                                        equipItem(cKey);
                                        close();
                                      }}
                                    >
                                      {isEq ? (ar ? 'إلغاء' : 'Unequip') : ar ? 'تجهيز' : 'Equip'}
                                    </button>
                                  ) : isBuyable ? (
                                    <button
                                      className="btn-primary"
                                      style={{ padding: '7px 12px', fontSize: '0.8rem', whiteSpace: 'nowrap' }}
                                      disabled={!canBuy || !nearCarpetStall}
                                      title={
                                        !nearCarpetStall
                                          ? ar
                                            ? 'اقترب من متجر السجاد في اللوبي للشراء'
                                            : 'Stand at the Lobby Carpet Shop stall to buy'
                                          : undefined
                                      }
                                      onClick={() => {
                                        world.blocked = false;
                                        world.send({ type: 'input', paused: false });
                                        world.send({ type: 'buy', item: 'carpet_rainbow' });
                                        close();
                                      }}
                                    >
                                      {ar ? 'شراء' : 'Buy'} · {prices.carpet_rainbow}
                                    </button>
                                  ) : (
                                    <span
                                      style={{
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '4px',
                                        fontSize: '0.72rem',
                                        fontWeight: 800,
                                        color: '#fde047',
                                        padding: '6px 9px',
                                        borderRadius: '8px',
                                        background: 'rgba(250, 204, 21, 0.14)',
                                        border: '1px solid rgba(250, 204, 21, 0.35)',
                                        whiteSpace: 'nowrap',
                                      }}
                                    >
                                      <Lock size={12} /> {ar ? 'أكمل البرج' : 'Win Tower'}
                                    </span>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </>
                    ) : shelf === 'slap' ? (
                      <>
                        <h2>{ar ? 'مجموعة قفازات الكف' : 'Slap Glove Arsenal'}</h2>
                        <p>{ar ? 'تعمل في الباركور بالكامل وساحة الكف!' : 'Works across the entire Tower & Slap Zone!'}</p>
                        <div style={{ display: 'grid', gap: '7px', width: '100%' }}>
                          {slapItems.map((slapKey) => {
                            const Pic = icons[slapKey];
                            const owned = account?.owned.includes(slapKey);
                            return (
                              <div key={slapKey} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', background: 'rgba(15,23,42,0.55)', padding: '7px 10px', borderRadius: '10px', border: '1px solid rgba(148,163,184,0.2)' }}>
                                <div style={{ width: 40, height: 40, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(15,23,42,0.7)', borderRadius: 8 }}>
                                  {thumbs[slapKey] ? <img src={thumbs[slapKey]} alt={name[slapKey]} style={{ width: '100%', height: '100%', objectFit: 'contain' }} /> : <Pic size={18} />}
                                </div>
                                <div style={{ textAlign: ar ? 'right' : 'left', flex: 1 }}>
                                  <div style={{ fontWeight: 800, fontSize: '0.88rem' }}>{name[slapKey]}</div>
                                  <div style={{ fontSize: '0.73rem', opacity: 0.78 }}>{desc[slapKey]}</div>
                                </div>
                                {owned ? (
                                  <button
                                    className={active === slapKey ? 'btn-primary' : 'btn-secondary'}
                                    style={{ padding: '6px 10px', fontSize: '0.78rem' }}
                                    onClick={() => {
                                      equipItem(slapKey);
                                      close();
                                    }}
                                  >
                                    {active === slapKey ? (ar ? 'إلغاء' : 'Unequip') : ar ? 'تجهيز' : 'Equip'}
                                  </button>
                                ) : (
                                  <button
                                    className="btn-primary"
                                    style={{ padding: '6px 10px', fontSize: '0.78rem' }}
                                    disabled={(account?.coins ?? 0) < prices[slapKey]}
                                    onClick={() => {
                                      world.blocked = false;
                                      world.send({ type: 'input', paused: false });
                                      world.send({ type: 'buy', item: slapKey });
                                      close();
                                    }}
                                  >
                                    {ar ? 'شراء' : 'Buy'} · {prices[slapKey]}
                                  </button>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </>
                    ) : shelf ? (
                      <>
                        {thumbs[shelf] ? (
                          <img src={thumbs[shelf]} alt={name[shelf]} style={{ width: 92, height: 92, objectFit: 'contain', alignSelf: 'center' }} />
                        ) : (
                          <Icon size={48} />
                        )}
                        <h2>{name[shelf]}</h2>
                        <p>{desc[shelf]}</p>
                        {account?.owned.includes(shelf) ? (
                          <button
                            className="btn-secondary"
                            onClick={() => {
                              equipItem(shelf);
                              close();
                            }}
                          >
                            {active === shelf ? (ar ? 'إلغاء التجهيز' : 'Unequip') : ar ? 'تجهيز' : 'Equip'}
                          </button>
                        ) : (
                          <button
                            className="btn-primary"
                            disabled={(account?.coins ?? 0) < prices[shelf as BuyableItem]}
                            onClick={() => {
                              if (!confirm) return setConfirm(true);
                              world.blocked = false;
                              world.send({ type: 'input', paused: false });
                              world.send({ type: 'buy', item: shelf });
                              close();
                            }}
                          >
                            {confirm ? (ar ? 'تأكيد' : 'Confirm') : ar ? 'شراء' : 'Buy'} · {prices[shelf as BuyableItem]}
                          </button>
                        )}
                      </>
                    ) : null}
                  </>
                )}
              </div>
            </div>
          )}

          {showCarpetUnlockModal && state.carpetUnlock && (
            <CarpetUnlockModal
              ar={ar}
              onContinue={() => setDismissedCarpetStamp(state.carpetUnlock!.stamp)}
            />
          )}

          {celebrate && (
            <div key={celebrate.stamp} role="status" className="prog-celebrate">
              <Sparkles size={18} style={{ color: '#fde047' }} />
              <span>{celebrate.text}</span>
            </div>
          )}

          {notice && state.stamp && Date.now() - state.stamp < 2350 && (
            <div role="status" key={state.stamp} className="hud-toast toast-info">
              {notice}
            </div>
          )}
        </>
      )}
    </div>
  );
});
