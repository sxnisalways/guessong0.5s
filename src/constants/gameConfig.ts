import type { Difficulty, MixPack, RoundCount } from '../types/game';

export const PRESET_ARTISTS: readonly string[] = [
  'Tattoo Colour',
  'Three Man Down',
  'Polycat',
  'Tilly Birds',
  'Bodyslam',
  'Nont Tanont',
  'Bowkylion',
  'Jeff Satur',
  'YOASOBI',
  'Taylor Swift',
];

export const DEFAULT_ARTIST = 'Tattoo Colour';
export const MAX_MIX_ARTISTS = 5;

export const MIX_PACKS: readonly MixPack[] = [
  {
    id: 'thai-indie',
    label: 'อินดี้ไทย Mix',
    emoji: '🎸',
    artists: ['Tattoo Colour', 'Polycat', 'Tilly Birds', 'Three Man Down'],
    color: '#FB8C00',
  },
  {
    id: 'tpop-hits',
    label: 'T-Pop ฮิต Mix',
    emoji: '✨',
    artists: ['Nont Tanont', 'Bowkylion', 'Jeff Satur'],
    color: '#EC407A',
  },
  {
    id: 'inter-jpop',
    label: 'Inter & J-Pop Mix',
    emoji: '🌏',
    artists: ['YOASOBI', 'Taylor Swift'],
    color: '#1E88E5',
  },
];

export const ROUND_COUNT_OPTIONS: readonly RoundCount[] = [5, 10, 15, 20, 'all'];

export function formatRoundCountLabel(count: RoundCount): string {
  return count === 'all' ? 'ทั้งหมด' : `${count} ข้อ`;
}

export const INITIAL_SLICE_SEC = 0.5;
export const SLICE_STEP_SEC = 0.5;
export const MAX_SLICE_SEC = 10.0;

export const MAX_POINTS_PER_ROUND = 100;
export const POINTS_DECAY_PER_STEP = 10;
export const MIN_CORRECT_POINTS = 10;

export const EASY_TOP_TRACKS_LIMIT = 15;
export const HARD_OFFSET_MIN_SEC = 4;
export const HARD_OFFSET_MAX_SEC = 18;
export const LOCAL_FULL_TRACK_THRESHOLD_SEC = 25;
export const DEFAULT_PREVIEW_DURATION_SEC = 30;
export const SLICE_SAFETY_BUFFER_MS = 120;

export const RETRO_STRIPE_COLORS: readonly string[] = [
  '#E53935',
  '#FB8C00',
  '#FFD43B',
  '#43A047',
  '#1E88E5',
  '#5E35B1',
  '#EC407A',
];

export const HIGH_SCORE_STORAGE_KEY = 'guesssong_05s_highscores_v1';
export const SFX_MUTE_STORAGE_KEY = 'guesssong_05s_muted_v1';
export const LEADERBOARD_API_URL = '/api/leaderboard';
export const LEADERBOARD_STORAGE_KEY = 'guesssong_05s_leaderboard_v1';
export const NICKNAME_STORAGE_KEY = 'guesssong_05s_nickname_v1';
export const LEADERBOARD_MAX_STORED = 50;
export const LEADERBOARD_DEFAULT_LIMIT = 10;
export const LEADERBOARD_MAX_LIMIT = 20;

export const DIFFICULTY_ORDER: readonly Difficulty[] = ['easy', 'medium', 'hard'];

export interface DifficultyMeta {
  id: Difficulty;
  label: string;
  englishLabel: string;
  description: string;
  badgeColor: string;
}

export const DIFFICULTY_META: Record<Difficulty, DifficultyMeta> = {
  easy: {
    id: 'easy',
    label: 'ง่าย',
    englishLabel: 'EASY',
    description: 'เพลงฮิต 15 เพลงแรก • เริ่มที่ 0:00',
    badgeColor: '#43A047',
  },
  medium: {
    id: 'medium',
    label: 'กลาง',
    englishLabel: 'MEDIUM',
    description: 'สุ่มจากทุกเพลงที่โหลดได้ • เริ่มที่ 0:00',
    badgeColor: '#FB8C00',
  },
  hard: {
    id: 'hard',
    label: 'ยาก',
    englishLabel: 'HARD',
    description: 'ทุกเพลงที่โหลดได้ • สุ่มท่อนเริ่ม 4–18 วิ',
    badgeColor: '#E53935',
  },
};

export const ITUNES_SEARCH_URL = 'https://itunes.apple.com/search';
export const ITUNES_PROXY_URL = '/api/itunes';
export const ITUNES_DEFAULT_COUNTRY = 'TH';
export const ITUNES_DEFAULT_LIMIT = 100;
