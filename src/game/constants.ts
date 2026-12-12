import type { CharacterProfile, CharacterSkin, FloorMeta, GameSettings } from '../types/game';

// Tower geometry dimensions (Commercial 9-10 min progressive 10-floor tower!)
export const TOWER_RADIUS = 20.0;
export const TOWER_SIDES = 12;
export const FLOOR_HEIGHT = 32.0;
export const TOTAL_FLOORS = 10;
export const VICTORY_Y = TOTAL_FLOORS * FLOOR_HEIGHT; // 320.0

// Physics & player kinematics (mathematically tuned for fair, crisp Obby platforming)
export const PHYSICS_STEP = 1 / 120; // 120Hz fixed physics substeps
export const MAX_FRAME_DT = 0.05; // Clamp frame spikes

export const PLAYER_RADIUS = 0.40;
export const PLAYER_HEIGHT = 1.80;

export const GRAVITY = 32.0; // u/s^2
export const JUMP_VELOCITY = 13.6; // Max jump height = v^2/(2g) = 2.89u
export const WALK_SPEED = 7.4; // u/s
export const SPRINT_SPEED = 10.2; // u/s
export const GROUND_ACCEL = 52.0;
export const GROUND_FRICTION = 14.0;
export const AIR_ACCEL = 22.0;
export const AIR_DRAG = 1.6;
export const MAX_FALL_SPEED = 36.0;
export const COYOTE_TIME = 0.11; // seconds
export const JUMP_BUFFER_TIME = 0.13; // seconds

export const KILL_PLANE_Y = -8.0;
export const CHECKPOINT_FALL_DROP = 28.0; // In checkpoint mode, falling > 28u below checkpoint auto-respawns

export const FLOOR_METAS: FloorMeta[] = [
  {
    index: 1,
    nameAr: 'صحوة السماوي',
    nameEn: 'Cyan Awakening',
    subtitleAr: 'منصات متدرجة مضيئة لتعلم التوقيت',
    subtitleEn: 'Glowing stepping pads to master rhythm',
    wallColor: '#0e7490',
    accentColor: '#22d3ee',
    platformColor: '#38bdf8',
    difficulty: 1,
    baseY: 0,
  },
  {
    index: 2,
    nameAr: 'جسور الزمرد',
    nameEn: 'Emerald Beams',
    subtitleAr: 'عوارض ضيقة وأنابيب توازن معلقة',
    subtitleEn: 'Narrow balance beams and suspended pipes',
    wallColor: '#047857',
    accentColor: '#34d399',
    platformColor: '#10b981',
    difficulty: 2,
    baseY: FLOOR_HEIGHT * 1,
  },
  {
    index: 3,
    nameAr: 'مكوكات العنبر',
    nameEn: 'Amber Shuttles',
    subtitleAr: 'منصات متحركة أفقياً فوق الفراغ',
    subtitleEn: 'Horizontally gliding shuttle platforms',
    wallColor: '#b45309',
    accentColor: '#fbbf24',
    platformColor: '#f59e0b',
    difficulty: 3,
    baseY: FLOOR_HEIGHT * 2,
  },
  {
    index: 4,
    nameAr: 'كرات الكوبالت',
    nameEn: 'Cobalt Spheres',
    subtitleAr: 'كرات طافية متصاعدة حول جدار البرج',
    subtitleEn: 'Floating sphere stepping stones spiraling upward',
    wallColor: '#1d4ed8',
    accentColor: '#60a5fa',
    platformColor: '#3b82f6',
    difficulty: 4,
    baseY: FLOOR_HEIGHT * 3,
  },
  {
    index: 5,
    nameAr: 'شبكة الليزر الوردية',
    nameEn: 'Rose Laser Grid',
    subtitleAr: 'اقفز فوق أشعة الليزر المتوهجة بدقة',
    subtitleEn: 'Leap cleanly over glowing neon laser beams',
    wallColor: '#9f1239',
    accentColor: '#fb7185',
    platformColor: '#f43f5e',
    difficulty: 5,
    baseY: FLOOR_HEIGHT * 4,
  },
  {
    index: 6,
    nameAr: 'أقراص البنفسج الدوارة',
    nameEn: 'Violet Turntables',
    subtitleAr: 'منصات دوارة وأذرع متحركة تحافظ على زخمك',
    subtitleEn: 'Spinning discs and rotating cross-bridges',
    wallColor: '#6d28d9',
    accentColor: '#c084fc',
    platformColor: '#8b5cf6',
    difficulty: 6,
    baseY: FLOOR_HEIGHT * 5,
  },
  {
    index: 7,
    nameAr: 'أعمدة القرمزي',
    nameEn: 'Crimson Pillars',
    subtitleAr: 'أعمدة رأسية متفاوتة الارتفاع تتطلب دقة قفز',
    subtitleEn: 'Vertical precision pillars of rising heights',
    wallColor: '#991b1b',
    accentColor: '#f87171',
    platformColor: '#ef4444',
    difficulty: 7,
    baseY: FLOOR_HEIGHT * 6,
  },
  {
    index: 8,
    nameAr: 'سراب النعناع',
    nameEn: 'Mint Mirage',
    subtitleAr: 'منصات تختفي وتظهر بإشارات ضوئية واضحة',
    subtitleEn: 'Phase-shifting disappearing tiles with visual telegraphs',
    wallColor: '#0f766e',
    accentColor: '#2dd4bf',
    platformColor: '#14b8a6',
    difficulty: 8,
    baseY: FLOOR_HEIGHT * 7,
  },
  {
    index: 9,
    nameAr: 'كاسحات الغروب',
    nameEn: 'Sunset Sweepers',
    subtitleAr: 'مسار متعرج مع عوارض دوارة خطيرة',
    subtitleEn: 'Zigzag ledges with spinning hazard sweeper bars',
    wallColor: '#c2410c',
    accentColor: '#fb923c',
    platformColor: '#f97316',
    difficulty: 9,
    baseY: FLOOR_HEIGHT * 8,
  },
  {
    index: 10,
    nameAr: 'اختبار القمة',
    nameEn: 'Obsidian Gauntlet',
    subtitleAr: 'التحدي الأخير يجمع كل مهاراتك نحو بوابة النصر',
    subtitleEn: 'The grand finale combining every tower challenge',
    wallColor: '#581c87',
    accentColor: '#e879f9',
    platformColor: '#c026d3',
    difficulty: 10,
    baseY: FLOOR_HEIGHT * 9,
  },
];

export const CHARACTER_SKINS: CharacterSkin[] = [
  {
    id: 'cyan',
    nameAr: 'سيان النيون',
    nameEn: 'Neon Cyan',
    primary: '#06b6d4',
    secondary: '#0f172a',
    accent: '#67e8f9',
    visor: '#22d3ee',
    halo: true,
  },
  {
    id: 'crimson',
    nameAr: 'لهب قرمزي',
    nameEn: 'Crimson Blaze',
    primary: '#ef4444',
    secondary: '#1e1b4b',
    accent: '#fca5a5',
    visor: '#fbbf24',
    halo: true,
  },
  {
    id: 'gold',
    nameAr: 'بطل الذهب',
    nameEn: 'Gold Champion',
    primary: '#f59e0b',
    secondary: '#1c1917',
    accent: '#fde68a',
    visor: '#38bdf8',
    halo: true,
  },
  {
    id: 'violet',
    nameAr: 'نبض البنفسج',
    nameEn: 'Violet Pulse',
    primary: '#8b5cf6',
    secondary: '#171726',
    accent: '#d8b4fe',
    visor: '#f472b6',
    halo: true,
  },
  {
    id: 'emerald',
    nameAr: 'عداء الزمرد',
    nameEn: 'Emerald Runner',
    primary: '#10b981',
    secondary: '#064e3b',
    accent: '#6ee7b7',
    visor: '#fde047',
    halo: true,
  },
];

export const CHARACTER_PROFILES: CharacterProfile[] = [
  {
    id: 'boy',
    nameAr: 'ليو (ولد)',
    nameEn: 'Leo (Boy)',
    roleAr: 'عدّاء البرج الجريء',
    roleEn: 'Bold Street Runner',
    accentColor: '#38bdf8',
  },
  {
    id: 'girl',
    nameAr: 'مايا (بنت)',
    nameEn: 'Maya (Girl)',
    roleAr: 'متسلّقة القمة السريعة',
    roleEn: 'Agile Summit Climber',
    accentColor: '#f43f5e',
  },
];

export const DEFAULT_SETTINGS: GameSettings = {
  quality: 'high',
  autoOptimize: true,
  masterVolume: 0.9,
  muteAll: false,
  sfxEnabled: true,
  sfxVolume: 0.8,
  musicEnabled: true,
  musicVolume: 0.34,
  ambientVolume: 0,
  audioQuality: 'high',
  cameraSensitivity: 1.0,
  invertY: false,
  gameMode: 'checkpoint',
  characterId: 'boy',
  skinId: 'crimson',
  showHalo: false,
  touchMode: 'auto',
  language: 'en',
};
