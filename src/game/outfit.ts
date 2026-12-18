import type { CharacterId } from '../types/game';

export type OutfitCategory = 'tshirt' | 'jacket' | 'shorts' | 'pants' | 'shoes';

export type TShirtStyle = 'classic' | 'stripe' | 'vneck' | 'graphic';
export type JacketStyle = 'none' | 'bomber' | 'hoodie' | 'varsity' | 'vest';
export type ShortsStyle = 'athletic' | 'cargo' | 'sport';
export type PantsStyle = 'joggers' | 'jeans' | 'cargo' | 'track';
export type ShoeStyle = 'sneakers' | 'hightops' | 'boots' | 'runners';
export type BottomType = 'pants' | 'shorts';

export interface CharacterOutfit {
  tshirtStyle: TShirtStyle;
  tshirtColor: string;
  jacketStyle: JacketStyle;
  jacketColor: string;
  bottomType: BottomType;
  shortsStyle: ShortsStyle;
  shortsColor: string;
  pantsStyle: PantsStyle;
  pantsColor: string;
  shoeStyle: ShoeStyle;
  shoeColor: string;
}

export interface StyleOption<T extends string> {
  id: T;
  nameEn: string;
  nameAr: string;
  descEn: string;
  descAr: string;
}

export interface ColorSwatch {
  hex: string;
  nameEn: string;
  nameAr: string;
}

export interface OutfitPreset {
  id: string;
  nameEn: string;
  nameAr: string;
  dots: [string, string, string];
  outfit: CharacterOutfit;
}

export const OUTFIT_COLORS: readonly ColorSwatch[] = [
  { hex: '#2563eb', nameEn: 'Cobalt Blue', nameAr: 'أزرق كوبالت' },
  { hex: '#0ea5e9', nameEn: 'Sky Cyan', nameAr: 'سماوي مشرق' },
  { hex: '#14b8a6', nameEn: 'Mint Teal', nameAr: 'فيروزي نعناعي' },
  { hex: '#059669', nameEn: 'Emerald', nameAr: 'أخضر زمردي' },
  { hex: '#facc15', nameEn: 'Sun Gold', nameAr: 'ذهبي مشرق' },
  { hex: '#ea580c', nameEn: 'Burnt Orange', nameAr: 'برتقالي ناري' },
  { hex: '#dc2626', nameEn: 'Crimson Red', nameAr: 'أحمر قرمزي' },
  { hex: '#f43f5e', nameEn: 'Coral Rose', nameAr: 'وردي مرجاني' },
  { hex: '#be185d', nameEn: 'Berry Magenta', nameAr: 'توتي داكن' },
  { hex: '#7c3aed', nameEn: 'Royal Violet', nameAr: 'بنفسجي ملكي' },
  { hex: '#0f766e', nameEn: 'Deep Teal', nameAr: 'أخضر بحري' },
  { hex: '#ca8a04', nameEn: 'Amber Gold', nameAr: 'ذهبي عنبري' },
  { hex: '#f8fafc', nameEn: 'Ivory White', nameAr: 'أبيض ناصع' },
  { hex: '#475569', nameEn: 'Slate Gray', nameAr: 'رمادي صخري' },
  { hex: '#1e293b', nameEn: 'Charcoal Navy', nameAr: 'كحلي فحمي' },
  { hex: '#111827', nameEn: 'Obsidian Black', nameAr: 'أسود داكن' },
];

export const TSHIRT_STYLES: readonly StyleOption<TShirtStyle>[] = [
  { id: 'classic', nameEn: 'Classic Tee', nameAr: 'تيشيرت كلاسيك', descEn: 'Tailored crew neck & pocket', descAr: 'تيشيرت عصري بجيب أنيق' },
  { id: 'stripe', nameEn: 'Racing Stripe', nameAr: 'خطوط رياضية', descEn: 'Dual chest speed stripes', descAr: 'شريط سرعة رياضي مزدوج' },
  { id: 'vneck', nameEn: 'Pro Jersey', nameAr: 'قميص محترفين', descEn: 'V-neck jersey with #01 print', descAr: 'قميص بطولات رياضي رقم 01' },
  { id: 'graphic', nameEn: 'Summit Crest', nameAr: 'شعار القمة', descEn: 'Winged Summit emblem print', descAr: 'شعار القمة المجنّح الفاخر' },
];

export const JACKET_STYLES: readonly StyleOption<JacketStyle>[] = [
  { id: 'none', nameEn: 'No Jacket', nameAr: 'بدون جاكيت', descEn: 'Show your T-shirt freely', descAr: 'إظهار التيشيرت بالكامل' },
  { id: 'bomber', nameEn: 'Street Bomber', nameAr: 'بومبر عصري', descEn: 'Zippered lapels & sleeve pocket', descAr: 'جاكيت بسحّاب معدني وجيب' },
  { id: 'hoodie', nameEn: 'Parkour Hoodie', nameAr: 'هودي باركور', descEn: 'Draped hood, cords & pocket', descAr: 'هودي بقبعة وحبال وجيب أمامي' },
  { id: 'varsity', nameEn: 'Varsity Jacket', nameAr: 'جاكيت جامعي', descEn: 'Contrast sleeves & snap buttons', descAr: 'أكمام متباينة وأزرار كلاسيك' },
  { id: 'vest', nameEn: 'Puffer Vest', nameAr: 'سترة رياضية', descEn: 'Quilted baffles & zip front', descAr: 'سترة مبطّنة خفيفة للباركور' },
];

export const SHORTS_STYLES: readonly StyleOption<ShortsStyle>[] = [
  { id: 'athletic', nameEn: 'Runner Shorts', nameAr: 'شورت جري', descEn: 'Drawstring waist & crew socks', descAr: 'خصر برباط وجوارب رياضية' },
  { id: 'cargo', nameEn: 'Cargo Shorts', nameAr: 'شورت كارجو', descEn: '3D utility pockets with flaps', descAr: 'جيوب جانبية بارزة بأزرار' },
  { id: 'sport', nameEn: 'Track Shorts', nameAr: 'شورت سباق', descEn: 'Dual speed stripes & trim', descAr: 'خطوط سباق جانبية مزدوجة' },
];

export const PANTS_STYLES: readonly StyleOption<PantsStyle>[] = [
  { id: 'joggers', nameEn: 'Tech Joggers', nameAr: 'بنطلون رياضي', descEn: 'Ribbed ankle cuffs & cords', descAr: 'قصة عصرية بأساور كاحل' },
  { id: 'jeans', nameEn: 'Street Denim', nameAr: 'جينز كاجوال', descEn: 'Twill denim, belt & cuffs', descAr: 'جينز بحزام وثنيات أنيقة' },
  { id: 'cargo', nameEn: 'Cargo Pants', nameAr: 'بنطلون كارجو', descEn: 'Adventure pockets & belt', descAr: 'جيوب مغامرات وحزام متين' },
  { id: 'track', nameEn: 'Track Pants', nameAr: 'بنطلون سباق', descEn: 'Full-length racing stripes', descAr: 'خطوط سباق بطول الساق' },
];

export const SHOE_STYLES: readonly StyleOption<ShoeStyle>[] = [
  { id: 'sneakers', nameEn: 'Street Sneakers', nameAr: 'حذاء رياضي', descEn: 'Laced vamp & crisp midsole', descAr: 'أربطة بارزة ونعل أبيض' },
  { id: 'hightops', nameEn: 'High-Tops', nameAr: 'هاي توب', descEn: 'Ankle strap & padded collar', descAr: 'دعم مرتفع للكاحل مع حزام' },
  { id: 'boots', nameEn: 'Climb Boots', nameAr: 'أحذية تسلق', descEn: 'Lugged tread & toe guard', descAr: 'نعل تسلق قوي وحماية أمامية' },
  { id: 'runners', nameEn: 'Aero Runners', nameAr: 'حذاء سرعة', descEn: 'Aerodynamic wedge & swoosh', descAr: 'تصميم انسيابي فائق السرعة' },
];

export const OUTFIT_PRESETS: readonly OutfitPreset[] = [
  {
    id: 'sky_champion',
    nameEn: 'Sky Champion',
    nameAr: 'بطل السماء',
    dots: ['#0ea5e9', '#facc15', '#f8fafc'],
    outfit: {
      tshirtStyle: 'graphic',
      tshirtColor: '#f8fafc',
      jacketStyle: 'varsity',
      jacketColor: '#0ea5e9',
      bottomType: 'pants',
      shortsStyle: 'sport',
      shortsColor: '#1e293b',
      pantsStyle: 'joggers',
      pantsColor: '#1e293b',
      shoeStyle: 'runners',
      shoeColor: '#facc15',
    },
  },
  {
    id: 'street_parkour',
    nameEn: 'Street Parkour',
    nameAr: 'باركور عصري',
    dots: ['#14b8a6', '#111827', '#f8fafc'],
    outfit: {
      tshirtStyle: 'stripe',
      tshirtColor: '#14b8a6',
      jacketStyle: 'hoodie',
      jacketColor: '#111827',
      bottomType: 'shorts',
      shortsStyle: 'cargo',
      shortsColor: '#1e293b',
      pantsStyle: 'cargo',
      pantsColor: '#1e293b',
      shoeStyle: 'hightops',
      shoeColor: '#14b8a6',
    },
  },
  {
    id: 'golden_ace',
    nameEn: 'Golden Ace',
    nameAr: 'الأسطورة الذهبية',
    dots: ['#facc15', '#2563eb', '#f8fafc'],
    outfit: {
      tshirtStyle: 'vneck',
      tshirtColor: '#2563eb',
      jacketStyle: 'vest',
      jacketColor: '#facc15',
      bottomType: 'pants',
      shortsStyle: 'athletic',
      shortsColor: '#1e293b',
      pantsStyle: 'track',
      pantsColor: '#1e293b',
      shoeStyle: 'sneakers',
      shoeColor: '#2563eb',
    },
  },
  {
    id: 'summit_ranger',
    nameEn: 'Summit Ranger',
    nameAr: 'مستكشف القمة',
    dots: ['#059669', '#ea580c', '#475569'],
    outfit: {
      tshirtStyle: 'classic',
      tshirtColor: '#f8fafc',
      jacketStyle: 'bomber',
      jacketColor: '#059669',
      bottomType: 'pants',
      shortsStyle: 'cargo',
      shortsColor: '#475569',
      pantsStyle: 'jeans',
      pantsColor: '#2563eb',
      shoeStyle: 'boots',
      shoeColor: '#ea580c',
    },
  },
];

export function randomizeOutfit(): CharacterOutfit {
  const pick = <T,>(arr: readonly T[]): T => arr[Math.floor(Math.random() * arr.length)];
  const c1 = pick(OUTFIT_COLORS).hex;
  const c2 = pick(OUTFIT_COLORS).hex;
  const c3 = pick(OUTFIT_COLORS).hex;
  const c4 = pick(OUTFIT_COLORS).hex;
  return {
    tshirtStyle: pick(TSHIRT_STYLES).id,
    tshirtColor: c1,
    jacketStyle: pick(JACKET_STYLES).id,
    jacketColor: c2,
    bottomType: Math.random() < 0.45 ? 'shorts' : 'pants',
    shortsStyle: pick(SHORTS_STYLES).id,
    shortsColor: c3,
    pantsStyle: pick(PANTS_STYLES).id,
    pantsColor: c3,
    shoeStyle: pick(SHOE_STYLES).id,
    shoeColor: c4,
  };
}

export function getDefaultOutfit(characterId: CharacterId = 'boy'): CharacterOutfit {
  if (characterId === 'girl') {
    return {
      tshirtStyle: 'classic',
      tshirtColor: '#f8fafc',
      jacketStyle: 'bomber',
      jacketColor: '#2563eb',
      bottomType: 'pants',
      shortsStyle: 'athletic',
      shortsColor: '#1e293b',
      pantsStyle: 'joggers',
      pantsColor: '#be185d',
      shoeStyle: 'sneakers',
      shoeColor: '#111827',
    };
  }
  return {
    tshirtStyle: 'graphic',
    tshirtColor: '#f8fafc',
    jacketStyle: 'hoodie',
    jacketColor: '#2563eb',
    bottomType: 'pants',
    shortsStyle: 'athletic',
    shortsColor: '#1e293b',
    pantsStyle: 'joggers',
    pantsColor: '#1e293b',
    shoeStyle: 'sneakers',
    shoeColor: '#0ea5e9',
  };
}

const VALID_HEX = /^#[0-9a-fA-F]{6}$/;
const TSHIRT_SET = new Set<string>(TSHIRT_STYLES.map((s) => s.id));
const JACKET_SET = new Set<string>(JACKET_STYLES.map((s) => s.id));
const SHORTS_SET = new Set<string>(SHORTS_STYLES.map((s) => s.id));
const PANTS_SET = new Set<string>(PANTS_STYLES.map((s) => s.id));
const SHOE_SET = new Set<string>(SHOE_STYLES.map((s) => s.id));

function cleanHex(v: unknown, fallback: string): string {
  return typeof v === 'string' && VALID_HEX.test(v) ? v.toLowerCase() : fallback;
}

export function sanitizeOutfit(
  raw: unknown,
  characterId: CharacterId = 'boy'
): CharacterOutfit {
  const def = getDefaultOutfit(characterId);
  if (!raw || typeof raw !== 'object') return def;
  const o = raw as Record<string, unknown>;
  return {
    tshirtStyle: TSHIRT_SET.has(String(o.tshirtStyle)) ? (o.tshirtStyle as TShirtStyle) : def.tshirtStyle,
    tshirtColor: cleanHex(o.tshirtColor, def.tshirtColor),
    jacketStyle: JACKET_SET.has(String(o.jacketStyle)) ? (o.jacketStyle as JacketStyle) : def.jacketStyle,
    jacketColor: cleanHex(o.jacketColor, def.jacketColor),
    bottomType: o.bottomType === 'shorts' ? 'shorts' : 'pants',
    shortsStyle: SHORTS_SET.has(String(o.shortsStyle)) ? (o.shortsStyle as ShortsStyle) : def.shortsStyle,
    shortsColor: cleanHex(o.shortsColor, def.shortsColor),
    pantsStyle: PANTS_SET.has(String(o.pantsStyle)) ? (o.pantsStyle as PantsStyle) : def.pantsStyle,
    pantsColor: cleanHex(o.pantsColor, def.pantsColor),
    shoeStyle: SHOE_SET.has(String(o.shoeStyle)) ? (o.shoeStyle as ShoeStyle) : def.shoeStyle,
    shoeColor: cleanHex(o.shoeColor, def.shoeColor),
  };
}

export function outfitSignature(outfit?: CharacterOutfit | null): string {
  if (!outfit) return '';
  return [
    outfit.tshirtStyle,
    outfit.tshirtColor,
    outfit.jacketStyle,
    outfit.jacketColor,
    outfit.bottomType,
    outfit.shortsStyle,
    outfit.shortsColor,
    outfit.pantsStyle,
    outfit.pantsColor,
    outfit.shoeStyle,
    outfit.shoeColor,
  ].join('|');
}
