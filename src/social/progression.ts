export type ProgressionRarity = 'common' | 'rare' | 'epic' | 'legendary';

export type MissionId =
  | 'daily_coins_10'
  | 'daily_cp_3'
  | 'daily_slap_3'
  | 'daily_floor_5'
  | 'daily_tower_win'
  | 'daily_fire_zone';

export type AchievementId =
  | 'ach_first_coin'
  | 'ach_coin_hunter'
  | 'ach_slap_starter'
  | 'ach_slap_master'
  | 'ach_explorer'
  | 'ach_first_climb'
  | 'ach_no_falls'
  | 'ach_veteran'
  | 'ach_speedrunner';

export type TitleId =
  | 'rookie'
  | 'climber'
  | 'slap_ace'
  | 'blaze_runner'
  | 'summit_hero'
  | 'legend';

export interface MissionDef {
  id: MissionId;
  target: number;
  xpReward: number;
  coinReward: number;
  accent: string;
  rarity: ProgressionRarity;
  titleEn: string;
  titleAr: string;
  descEn: string;
  descAr: string;
}

export interface AchievementDef {
  id: AchievementId;
  target: number;
  xpReward: number;
  coinReward: number;
  rarity: ProgressionRarity;
  accent: string;
  titleEn: string;
  titleAr: string;
  descEn: string;
  descAr: string;
}

export interface TitleDef {
  id: TitleId;
  labelEn: string;
  labelAr: string;
  color: string;
  rarity: ProgressionRarity;
  reqEn: string;
  reqAr: string;
  unlockLevel?: number;
  unlockAch?: AchievementId;
}

export interface SkinMilestoneDef {
  skinId: string;
  nameEn: string;
  nameAr: string;
  color: string;
  unlockLevel: number;
  unlockAch?: AchievementId;
}

export interface MissionState {
  id: MissionId;
  progress: number;
  target: number;
  completed: boolean;
  claimed: boolean;
}

export interface AchievementState {
  id: AchievementId;
  progress: number;
  target: number;
  unlocked: boolean;
  claimed: boolean;
}

export interface ProgressionSnapshot {
  day: string;
  nextResetMs: number;
  xp: number;
  level: number;
  xpIntoLevel: number;
  xpForNextLevel: number;
  totalCoinsCollected: number;
  totalSlaps: number;
  totalWins: number;
  totalCheckpoints: number;
  bestTimeSec: number | null;
  maxFloor: number;
  visitedFire: boolean;
  activeTitle: TitleId;
  unlockedTitles: TitleId[];
  missions: MissionState[];
  achievements: AchievementState[];
  claimableCount: number;
}

export interface ProgressionEventDelta {
  xpGained: number;
  leveledUp: boolean;
  newLevel: number;
  unlockedAchievements: AchievementId[];
  snapshot: ProgressionSnapshot;
}

/** Balanced, smooth XP curve: Level 1->2 is quick (120 XP), scales steadily upward. */
export function xpRequiredForLevel(level: number): number {
  const lv = Math.max(1, Math.floor(level));
  return 120 + (lv - 1) * 80 + Math.floor((lv - 1) * (lv - 1) * 14);
}

export function computeLevelFromXp(totalXp: number): {
  level: number;
  xpIntoLevel: number;
  xpForNextLevel: number;
} {
  let xp = Math.max(0, Math.floor(totalXp));
  let level = 1;
  while (level < 99) {
    const req = xpRequiredForLevel(level);
    if (xp < req) {
      return { level, xpIntoLevel: xp, xpForNextLevel: req };
    }
    xp -= req;
    level++;
  }
  const capReq = xpRequiredForLevel(99);
  return { level: 99, xpIntoLevel: Math.min(xp, capReq), xpForNextLevel: capReq };
}

/** Consistent server-side UTC day key (e.g. "2026-12-18"). */
export function getUtcDayKey(nowMs = Date.now()): string {
  return new Date(nowMs).toISOString().slice(0, 10);
}

export function getMsUntilNextUtcDay(nowMs = Date.now()): number {
  const d = new Date(nowMs);
  const next = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1, 0, 0, 0, 0);
  return Math.max(1000, next - nowMs);
}

export const DAILY_MISSION_POOL: readonly MissionDef[] = [
  {
    id: 'daily_coins_10',
    target: 10,
    xpReward: 80,
    coinReward: 25,
    accent: '#fbbf24',
    rarity: 'common',
    titleEn: 'Coin Rush',
    titleAr: 'سباق العملات',
    descEn: 'Collect 10 coins across the tower or volcano.',
    descAr: 'اجمع ١٠ عملات داخل البرج أو البركان.',
  },
  {
    id: 'daily_cp_3',
    target: 3,
    xpReward: 90,
    coinReward: 30,
    accent: '#38bdf8',
    rarity: 'common',
    titleEn: 'Sky Climber',
    titleAr: 'متسلق السماء',
    descEn: 'Activate 3 floor checkpoints.',
    descAr: 'فعّل ٣ نقاط حفظ داخل البرج.',
  },
  {
    id: 'daily_slap_3',
    target: 3,
    xpReward: 100,
    coinReward: 35,
    accent: '#f472b6',
    rarity: 'rare',
    titleEn: 'Slap Showdown',
    titleAr: 'مواجهة الصفعات',
    descEn: 'Land 3 slaps on rivals across the Tower or Slap Zone.',
    descAr: 'أصب الخصوم بـ ٣ صفعات في الباركور أو ساحة الكف.',
  },
  {
    id: 'daily_floor_5',
    target: 1,
    xpReward: 120,
    coinReward: 40,
    accent: '#a78bfa',
    rarity: 'rare',
    titleEn: 'Mid-Tower Push',
    titleAr: 'تحدي المنتصف',
    descEn: 'Reach Floor 5 in a single climb.',
    descAr: 'وصل للطابق الخامس في جولة واحدة.',
  },
  {
    id: 'daily_fire_zone',
    target: 1,
    xpReward: 95,
    coinReward: 30,
    accent: '#fb923c',
    rarity: 'rare',
    titleEn: 'Volcano Explorer',
    titleAr: 'مستكشف البركان',
    descEn: 'Enter the Fire Slap Volcano parkour.',
    descAr: 'ادخل بوابة بركان كف النار في اللوبي.',
  },
  {
    id: 'daily_tower_win',
    target: 1,
    xpReward: 260,
    coinReward: 85,
    accent: '#34d399',
    rarity: 'epic',
    titleEn: 'Crown the Summit',
    titleAr: 'تاج القمة',
    descEn: 'Complete all 10 floors to the Victory Gate.',
    descAr: 'أكمل الطوابق العشرة حتى بوابة النصر.',
  },
];

export const MISSION_MAP = new Map<MissionId, MissionDef>(
  DAILY_MISSION_POOL.map((m) => [m.id, m])
);

/** Deterministic rotation: picks 5 varied missions each UTC day (always keeps 1 win + 1 slap + 1 coin/cp!). */
export function getDailyMissionsForDay(dayKey: string): MissionDef[] {
  let seed = 0;
  for (let i = 0; i < dayKey.length; i++) {
    seed = (seed * 31 + dayKey.charCodeAt(i)) >>> 0;
  }
  const optional: MissionId[] = ['daily_cp_3', 'daily_floor_5', 'daily_fire_zone'];
  const skipIdx = seed % optional.length;
  const skipped = optional[skipIdx];
  return DAILY_MISSION_POOL.filter((m) => m.id !== skipped);
}

export const ACHIEVEMENTS: readonly AchievementDef[] = [
  {
    id: 'ach_first_coin',
    target: 1,
    xpReward: 40,
    coinReward: 15,
    rarity: 'common',
    accent: '#fbbf24',
    titleEn: 'First Spark',
    titleAr: 'الشرارة الأولى',
    descEn: 'Collect your very first coin.',
    descAr: 'اجمع أول عملة لك.',
  },
  {
    id: 'ach_slap_starter',
    target: 1,
    xpReward: 50,
    coinReward: 20,
    rarity: 'common',
    accent: '#38bdf8',
    titleEn: 'First Impact',
    titleAr: 'أول صفعة',
    descEn: 'Land your first slap hit.',
    descAr: 'أصب أول لاعب بصفعة.',
  },
  {
    id: 'ach_coin_hunter',
    target: 50,
    xpReward: 120,
    coinReward: 50,
    rarity: 'rare',
    accent: '#f59e0b',
    titleEn: 'Coin Hunter',
    titleAr: 'صائد العملات',
    descEn: 'Collect 50 total coins.',
    descAr: 'اجمع ٥٠ عملة إجمالًا.',
  },
  {
    id: 'ach_explorer',
    target: 1,
    xpReward: 160,
    coinReward: 60,
    rarity: 'rare',
    accent: '#fb923c',
    titleEn: 'Volcano & Sky',
    titleAr: 'مستكشف البركان والسماء',
    descEn: 'Visit Fire Slap Volcano AND reach Floor 5.',
    descAr: 'زُر بركان النار ووصل للطابق الخامس.',
  },
  {
    id: 'ach_slap_master',
    target: 15,
    xpReward: 200,
    coinReward: 90,
    rarity: 'epic',
    accent: '#f472b6',
    titleEn: 'Slap Master',
    titleAr: 'سيّد الصفعات',
    descEn: 'Land 15 total slaps on rivals.',
    descAr: 'أصب الخصوم بـ ١٥ صفعة إجمالًا.',
  },
  {
    id: 'ach_first_climb',
    target: 1,
    xpReward: 300,
    coinReward: 120,
    rarity: 'epic',
    accent: '#34d399',
    titleEn: 'First Summit',
    titleAr: 'أول قمة',
    descEn: 'Complete the entire 10-floor Tower.',
    descAr: 'أكمل البرج بالكامل حتى القمة.',
  },
  {
    id: 'ach_speedrunner',
    target: 1,
    xpReward: 420,
    coinReward: 160,
    rarity: 'legendary',
    accent: '#22d3ee',
    titleEn: 'Speed Runner',
    titleAr: 'عدّاء السرعة',
    descEn: 'Finish the Tower in under 3 minutes (180s).',
    descAr: 'أنهِ البرج في أقل من ٣ دقائق (١٨٠ث).',
  },
  {
    id: 'ach_no_falls',
    target: 1,
    xpReward: 500,
    coinReward: 200,
    rarity: 'legendary',
    accent: '#e879f9',
    titleEn: 'Flawless Ascent',
    titleAr: 'صعود مثالي',
    descEn: 'Complete the Tower with 0 falls.',
    descAr: 'أكمل البرج بدون أي سقوط.',
  },
  {
    id: 'ach_veteran',
    target: 3,
    xpReward: 450,
    coinReward: 180,
    rarity: 'legendary',
    accent: '#fde047',
    titleEn: 'Tower Veteran',
    titleAr: 'محترف البرج',
    descEn: 'Complete the Tower 3 times.',
    descAr: 'أكمل البرج ٣ مرات.',
  },
];

export const ACHIEVEMENT_MAP = new Map<AchievementId, AchievementDef>(
  ACHIEVEMENTS.map((a) => [a.id, a])
);

export const TITLES: readonly TitleDef[] = [
  {
    id: 'rookie',
    labelEn: 'Rookie',
    labelAr: 'مبتدئ',
    color: '#94a3b8',
    rarity: 'common',
    reqEn: 'Default title',
    reqAr: 'لقب افتراضي',
    unlockLevel: 1,
  },
  {
    id: 'climber',
    labelEn: 'Climber',
    labelAr: 'متسلق',
    color: '#38bdf8',
    rarity: 'rare',
    reqEn: 'Reach Level 3',
    reqAr: 'الوصول للمستوى ٣',
    unlockLevel: 3,
  },
  {
    id: 'blaze_runner',
    labelEn: 'Blaze Runner',
    labelAr: 'عدّاء اللهب',
    color: '#fb923c',
    rarity: 'rare',
    reqEn: 'Unlock Volcano & Sky',
    reqAr: 'إنجاز مستكشف البركان والسماء',
    unlockAch: 'ach_explorer',
  },
  {
    id: 'slap_ace',
    labelEn: 'Slap Ace',
    labelAr: 'أسطورة الكف',
    color: '#f472b6',
    rarity: 'epic',
    reqEn: 'Unlock Slap Master',
    reqAr: 'إنجاز سيّد الصفعات',
    unlockAch: 'ach_slap_master',
  },
  {
    id: 'summit_hero',
    labelEn: 'Summit Hero',
    labelAr: 'بطل القمة',
    color: '#34d399',
    rarity: 'epic',
    reqEn: 'Unlock First Summit',
    reqAr: 'إنجاز أول قمة',
    unlockAch: 'ach_first_climb',
  },
  {
    id: 'legend',
    labelEn: 'Legend',
    labelAr: 'أسطورة',
    color: '#fde047',
    rarity: 'legendary',
    reqEn: 'Reach Level 10 or Flawless Ascent',
    reqAr: 'المستوى ١٠ أو إنجاز صعود مثالي',
    unlockLevel: 10,
    unlockAch: 'ach_no_falls',
  },
];

export const TITLE_MAP = new Map<TitleId, TitleDef>(TITLES.map((t) => [t.id, t]));

export const SKIN_MILESTONES: readonly SkinMilestoneDef[] = [
  { skinId: 'cyan', nameEn: 'Neon Cyan', nameAr: 'سيان النيون', color: '#06b6d4', unlockLevel: 1 },
  { skinId: 'crimson', nameEn: 'Crimson Blaze', nameAr: 'لهب قرمزي', color: '#ef4444', unlockLevel: 1 },
  { skinId: 'emerald', nameEn: 'Emerald Runner', nameAr: 'عداء الزمرد', color: '#10b981', unlockLevel: 2 },
  { skinId: 'violet', nameEn: 'Violet Pulse', nameAr: 'نبض البنفسج', color: '#8b5cf6', unlockLevel: 4 },
  {
    skinId: 'gold',
    nameEn: 'Gold Champion',
    nameAr: 'بطل الذهب',
    color: '#f59e0b',
    unlockLevel: 6,
    unlockAch: 'ach_first_climb',
  },
];

export function isTitleUnlocked(
  title: TitleDef,
  level: number,
  unlockedAchs: Set<string>
): boolean {
  if (title.unlockLevel !== undefined && level >= title.unlockLevel) return true;
  if (title.unlockAch !== undefined && unlockedAchs.has(title.unlockAch)) return true;
  return false;
}

export const RARITY_STYLE: Record<ProgressionRarity, { color: string; glow: string; labelEn: string; labelAr: string }> = {
  common: { color: '#94a3b8', glow: 'rgba(148,163,184,0.28)', labelEn: 'Common', labelAr: 'عادي' },
  rare: { color: '#38bdf8', glow: 'rgba(56,189,248,0.42)', labelEn: 'Rare', labelAr: 'نادر' },
  epic: { color: '#f472b6', glow: 'rgba(244,114,182,0.46)', labelEn: 'Epic', labelAr: 'ملحمي' },
  legendary: { color: '#fbbf24', glow: 'rgba(251,191,36,0.55)', labelEn: 'Legendary', labelAr: 'أسطوري' },
};
