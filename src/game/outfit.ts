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

export const OUTFIT_COLORS: readonly ColorSwatch[] = [
  { hex: '#dc2626', nameEn: 'Crimson Red', nameAr: 'أحمر قرمزي' },
  { hex: '#2563eb', nameEn: 'Cobalt Blue', nameAr: 'أزرق كوبالت' },
  { hex: '#1e293b', nameEn: 'Charcoal Navy', nameAr: 'كحلي فحمي' },
  { hex: '#f8fafc', nameEn: 'Ivory White', nameAr: 'أبيض ناصع' },
  { hex: '#059669', nameEn: 'Emerald', nameAr: 'أخضر زمردي' },
  { hex: '#ea580c', nameEn: 'Burnt Orange', nameAr: 'برتقالي ناري' },
  { hex: '#7c3aed', nameEn: 'Royal Violet', nameAr: 'بنفسجي ملكي' },
  { hex: '#0f766e', nameEn: 'Deep Teal', nameAr: 'أخضر بحري' },
  { hex: '#ca8a04', nameEn: 'Amber Gold', nameAr: 'ذهبي عنبري' },
  { hex: '#be185d', nameEn: 'Berry Rose', nameAr: 'وردي داكن' },
  { hex: '#475569', nameEn: 'Slate Gray', nameAr: 'رمادي صخري' },
  { hex: '#111827', nameEn: 'Obsidian Black', nameAr: 'أسود داكن' },
];

export const TSHIRT_STYLES: readonly StyleOption<TShirtStyle>[] = [
  { id: 'classic', nameEn: 'Classic Tee', nameAr: 'تيشيرت كلاسيك', descEn: 'Clean everyday crew neck', descAr: 'تيشيرت عصري مريح' },
  { id: 'stripe', nameEn: 'Racing Stripe', nameAr: 'خطوط رياضية', descEn: 'Bold chest speed band', descAr: 'شريط سرعة رياضي' },
  { id: 'vneck', nameEn: 'Pro Jersey', nameAr: 'قميص محترفين', descEn: 'Athletic collar & trim', descAr: 'تصميم رياضي بياقة أنيقة' },
  { id: 'graphic', nameEn: 'Summit Crest', nameAr: 'شعار القمة', descEn: 'Geometric front emblem', descAr: 'شعار هندسي بارز' },
];

export const JACKET_STYLES: readonly StyleOption<JacketStyle>[] = [
  { id: 'none', nameEn: 'No Jacket', nameAr: 'بدون جاكيت', descEn: 'Show your T-shirt freely', descAr: 'إظهار التيشيرت بالكامل' },
  { id: 'bomber', nameEn: 'Street Bomber', nameAr: 'بومبر عصري', descEn: 'Open front zip jacket', descAr: 'جاكيت بسحّاب أمامي' },
  { id: 'hoodie', nameEn: 'Parkour Hoodie', nameAr: 'هودي باركور', descEn: 'Cozy hood & warm cuffs', descAr: 'هودي بقبعة خلفية' },
  { id: 'varsity', nameEn: 'Varsity Jacket', nameAr: 'جاكيت جامعي', descEn: 'Contrast light sleeves', descAr: 'أكمام متباينة أنيقة' },
  { id: 'vest', nameEn: 'Puffer Vest', nameAr: 'سترة رياضية', descEn: 'Sleeveless climb vest', descAr: 'سترة بدون أكمام' },
];

export const SHORTS_STYLES: readonly StyleOption<ShortsStyle>[] = [
  { id: 'athletic', nameEn: 'Runner Shorts', nameAr: 'شورت جري', descEn: 'Lightweight climb shorts', descAr: 'شورت خفيف للباركور' },
  { id: 'cargo', nameEn: 'Cargo Shorts', nameAr: 'شورت كارجو', descEn: 'Side utility pockets', descAr: 'جيوب جانبية عملية' },
  { id: 'sport', nameEn: 'Track Shorts', nameAr: 'شورت سباق', descEn: 'Contrast side trim', descAr: 'حواف جانبية رياضية' },
];

export const PANTS_STYLES: readonly StyleOption<PantsStyle>[] = [
  { id: 'joggers', nameEn: 'Tech Joggers', nameAr: 'بنطلون رياضي', descEn: 'Tapered ankle cuffs', descAr: 'قصة مريحة بأساور' },
  { id: 'jeans', nameEn: 'Street Denim', nameAr: 'جينز كاجوال', descEn: 'Classic everyday fit', descAr: 'جينز كلاسيكي متين' },
  { id: 'cargo', nameEn: 'Cargo Pants', nameAr: 'بنطلون كارجو', descEn: 'Adventure side pockets', descAr: 'جيوب جانبية للمغامرة' },
  { id: 'track', nameEn: 'Track Pants', nameAr: 'بنطلون سباق', descEn: 'Crisp side stripe', descAr: 'خط جانبي رياضي' },
];

export const SHOE_STYLES: readonly StyleOption<ShoeStyle>[] = [
  { id: 'sneakers', nameEn: 'Street Sneakers', nameAr: 'حذاء رياضي', descEn: 'Clean white sole grip', descAr: 'نعل أبيض مريح' },
  { id: 'hightops', nameEn: 'High-Tops', nameAr: 'هاي توب', descEn: 'Padded ankle support', descAr: 'دعم مرتفع للكاحل' },
  { id: 'boots', nameEn: 'Climb Boots', nameAr: 'أحذية تسلق', descEn: 'Rugged dark sole tread', descAr: 'نعل قوي للتسلق' },
  { id: 'runners', nameEn: 'Aero Runners', nameAr: 'حذاء سرعة', descEn: 'Sleek contrast accent', descAr: 'تصميم خفيف للسرعة' },
];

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
    jacketColor: '#dc2626',
    bottomType: 'pants',
    shortsStyle: 'athletic',
    shortsColor: '#1e293b',
    pantsStyle: 'joggers',
    pantsColor: '#1e293b',
    shoeStyle: 'sneakers',
    shoeColor: '#dc2626',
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
