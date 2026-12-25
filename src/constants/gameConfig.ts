import type { Difficulty, RoundCount } from '../types/game';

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

export const ROUND_COUNT_OPTIONS: readonly RoundCount[] = [5, 10, 15];

export const INITIAL_SLICE_SEC = 0.5;
export const SLICE_STEP_SEC = 0.5;
export const MAX_SLICE_SEC = 10.0;

export const MAX_POINTS_PER_ROUND = 100;
export const POINTS_DECAY_PER_STEP = 10;
export const MIN_CORRECT_POINTS = 10;

export const EASY_TOP_TRACKS_LIMIT = 15;
export const HARD_OFFSET_MIN_SEC = 4;
export const HARD_OFFSET_MAX_SEC = 18;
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
