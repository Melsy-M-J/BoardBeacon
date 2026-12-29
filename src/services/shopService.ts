import { ThemeId, UserProfile } from '../types';

export const FREE_THEME_IDS: ThemeId[] = [
  'classic-midnight',
  'neon-cyberpunk',
  'minimalist-paper',
  'walnut-woodcraft',
  'emerald-casino',
];

export const FREE_AVATARS: string[] = ['🎲', '♟️', '👑', '🚀', '🔥', '🎯', '🦁', '⭐'];

export interface ShopThemeItem {
  id: ThemeId;
  cost: number;
}

export interface ShopAvatarItem {
  emoji: string;
  name: string;
  cost: number;
}

export interface ShopConsumableItem {
  id: 'streak_freeze' | 'hint_token' | 'tournament_boost';
  name: string;
  description: string;
  cost: number;
  quantity: number;
}

export const SHOP_THEMES: ShopThemeItem[] = [
  { id: 'obsidian-gold', cost: 180 },
  { id: 'arctic-frost', cost: 160 },
  { id: 'sakura-dusk', cost: 200 },
];

export const SHOP_AVATARS: ShopAvatarItem[] = [
  { emoji: '🦊', name: 'Tactician Fox', cost: 60 },
  { emoji: '🐉', name: 'Grand Dragon', cost: 120 },
  { emoji: '🧙', name: 'Arcane Mage', cost: 90 },
  { emoji: '⚡', name: 'Storm Bolt', cost: 70 },
  { emoji: '🦅', name: 'Golden Eagle', cost: 85 },
  { emoji: '💎', name: 'Diamond Mind', cost: 140 },
  { emoji: '🛡️', name: 'Iron Shield', cost: 65 },
  { emoji: '🌌', name: 'Astral Sage', cost: 150 },
];

export const SHOP_CONSUMABLES: ShopConsumableItem[] = [
  {
    id: 'streak_freeze',
    name: 'Streak Freeze',
    description: 'Automatically protects your Daily Challenge streak if you miss a day.',
    cost: 75,
    quantity: 1,
  },
  {
    id: 'hint_token',
    name: 'Hint Token',
    description: 'Reveals the best move during Friend Challenge games (Tic-Tac-Toe & Connect Four).',
    cost: 30,
    quantity: 3,
  },
  {
    id: 'tournament_boost',
    name: 'Tournament Boost',
    description: 'Adds +50% bonus coins on your next Daily Tournament match victory.',
    cost: 90,
    quantity: 1,
  },
];

export function isThemeUnlocked(user: Pick<UserProfile, 'ownedThemes'>, themeId: ThemeId): boolean {
  if (FREE_THEME_IDS.includes(themeId)) return true;
  return (user.ownedThemes || []).includes(themeId);
}

export function isAvatarUnlocked(user: Pick<UserProfile, 'ownedAvatars'>, avatar: string): boolean {
  if (FREE_AVATARS.includes(avatar)) return true;
  return (user.ownedAvatars || []).includes(avatar);
}
