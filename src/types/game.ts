export type SourceMode = 'online' | 'local';

export type Difficulty = 'easy' | 'medium' | 'hard';

export type RoundCount = 5 | 10 | 15 | 20 | 'all';

export type ScreenState = 'home' | 'playing' | 'reveal' | 'summary';

export interface RawItunesTrack {
  trackId?: number;
  trackName?: string;
  artistName?: string;
  collectionName?: string;
  artworkUrl100?: string;
  artworkUrl60?: string;
  artworkUrl30?: string;
  previewUrl?: string;
  trackViewUrl?: string;
  releaseDate?: string;
  trackTimeMillis?: number;
  kind?: string;
}

export interface Track {
  id: string;
  title: string;
  normalizedTitle: string;
  artist: string;
  album: string;
  artworkUrl: string | null;
  previewUrl: string;
  trackViewUrl: string | null;
  releaseYear: string | null;
  previewDurationSec: number;
  source: SourceMode;
}

export interface GameRound {
  roundNumber: number;
  track: Track;
  startOffsetSec: number;
}

export interface RoundResult {
  roundNumber: number;
  track: Track;
  startOffsetSec: number;
  usedSec: number;
  score: number;
  skipped: boolean;
  wrongGuesses: string[];
}

export interface HighScoreEntry {
  artistLabel: string;
  difficulty: Difficulty;
  bestScore: number;
  roundCount: number;
  maxPossibleScore: number;
  updatedAt: string;
}

export interface HighScoreSaveResult {
  entry: HighScoreEntry;
  isNewBest: boolean;
  previousBest: number | null;
}

export interface RankInfo {
  title: string;
  subtitle: string;
  emoji: string;
  color: string;
  percent: number;
}

export interface AlbumCoverItem {
  key: string;
  title: string;
  album: string;
  artworkUrl: string;
}

export interface MixPack {
  id: string;
  label: string;
  emoji: string;
  artists: readonly string[];
  color: string;
}

export interface ChallengeParams {
  artists: string[];
  difficulty: Difficulty;
  roundCount: RoundCount;
  seed: number;
  targetScore: number | null;
}
