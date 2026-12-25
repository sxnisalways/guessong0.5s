import { useEffect, useMemo, useState } from 'react';
import { Loader2, Trophy, X } from 'lucide-react';
import { sfx } from '../audio/sfx';
import {
  DIFFICULTY_META,
  DIFFICULTY_ORDER,
  MIX_PACKS,
  PRESET_ARTISTS,
  ROUND_COUNT_OPTIONS,
} from '../constants/gameConfig';
import {
  buildArtistKey,
  fetchLeaderboard,
  getSavedNickname,
  listLocalArtistKeys,
  normalizeNicknameKey,
} from '../services/leaderboardService';
import type {
  Difficulty,
  LeaderboardEntry,
  LeaderboardMode,
  RoundCount,
} from '../types/game';

interface LeaderboardModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialArtistKey: string;
  initialDifficulty: Difficulty;
  initialRoundCount: RoundCount;
  highlightEntryId?: string | null;
  refreshNonce?: number;
}

interface ArtistOption {
  value: string;
  label: string;
}

function formatAvgSec(avgSec: number | null): string {
  if (avgSec === null || !Number.isFinite(avgSec)) return '-';
  return `${avgSec.toFixed(1)}s`;
}

function formatRankBadge(rank: number): string {
  if (rank === 1) return '🥇';
  if (rank === 2) return '🥈';
  if (rank === 3) return '🥉';
  return `${rank}.`;
}

function formatShortRoundLabel(count: RoundCount): string {
  return count === 'all' ? 'ทั้งหมด' : String(count);
}

export function LeaderboardModal({
  isOpen,
  onClose,
  initialArtistKey,
  initialDifficulty,
  initialRoundCount,
  highlightEntryId = null,
  refreshNonce = 0,
}: LeaderboardModalProps) {
  const [artistKey, setArtistKey] = useState<string>(initialArtistKey);
  const [difficulty, setDifficulty] = useState<Difficulty>(initialDifficulty);
  const [rounds, setRounds] = useState<RoundCount>(initialRoundCount);
  const [mode, setMode] = useState<LeaderboardMode>('local');
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);

  // Sync defaults whenever the modal opens or initial filters change
  useEffect(() => {
    if (!isOpen) return;
    setArtistKey(initialArtistKey);
    setDifficulty(initialDifficulty);
    setRounds(initialRoundCount);
  }, [isOpen, initialArtistKey, initialDifficulty, initialRoundCount]);

  // Close on Escape key
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        sfx.playClick();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  // Fetch entries for active filters
  useEffect(() => {
    if (!isOpen || !artistKey) return;
    let cancelled = false;
    setIsLoading(true);
    void fetchLeaderboard({ artistKey, diff: difficulty, rounds, limit: 10 }).then((res) => {
      if (cancelled) return;
      setMode(res.mode);
      setEntries(res.entries);
      setIsLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [isOpen, artistKey, difficulty, rounds, refreshNonce]);

  const artistOptions = useMemo<ArtistOption[]>(() => {
    const seen = new Set<string>();
    const options: ArtistOption[] = [];
    const add = (value: string, label?: string) => {
      const cleaned = value.trim();
      if (!cleaned) return;
      const norm = cleaned.toLowerCase();
      if (seen.has(norm)) return;
      seen.add(norm);
      options.push({ value: cleaned, label: label ?? cleaned });
    };

    if (initialArtistKey) add(initialArtistKey);
    if (artistKey) add(artistKey);
    for (const artist of PRESET_ARTISTS) {
      add(artist);
    }
    for (const pack of MIX_PACKS) {
      add(buildArtistKey(pack.artists), `${pack.emoji} ${pack.label}`);
    }
    if (isOpen) {
      for (const localKey of listLocalArtistKeys()) {
        add(localKey);
      }
    }
    return options;
  }, [isOpen, initialArtistKey, artistKey]);

  const playerHighlight = useMemo(() => {
    if (entries.length === 0) return null;
    if (highlightEntryId) {
      const idx = entries.findIndex((e) => e.id === highlightEntryId);
      if (idx >= 0) return { rank: idx + 1, entry: entries[idx] };
    }
    const savedKey = normalizeNicknameKey(getSavedNickname());
    if (!savedKey) return null;
    const idx = entries.findIndex((e) => normalizeNicknameKey(e.nickname) === savedKey);
    if (idx >= 0) return { rank: idx + 1, entry: entries[idx] };
    return null;
  }, [entries, highlightEntryId]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/50 backdrop-blur-[2px]"
      onClick={() => {
        sfx.playClick();
        onClose();
      }}
      data-testid="leaderboard-backdrop"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="leaderboard-modal-title"
        data-testid="leaderboard-modal"
        onClick={(e) => e.stopPropagation()}
        className="nb-card bg-[#FFF8E7] w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-4 pt-4 pb-3 border-b-2 border-[#18181B]/15 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0 flex-wrap">
            <h2
              id="leaderboard-modal-title"
              className="font-display font-extrabold text-xl sm:text-2xl text-[#18181B] flex items-center gap-1.5"
            >
              <Trophy className="w-5 h-5 text-[#FB8C00] shrink-0" />
              <span>อันดับสูงสุด</span>
            </h2>

            <span
              data-testid="lb-mode-pill"
              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border-2 border-[#18181B] text-xs font-extrabold whitespace-nowrap ${
                mode === 'online'
                  ? 'bg-[#DCFCE7] text-[#15803D]'
                  : 'bg-[#FEF3C7] text-[#92400E]'
              }`}
            >
              <span aria-hidden="true">●</span>
              <span>{mode === 'online' ? 'Online' : 'ในเครื่อง'}</span>
            </span>
          </div>

          <button
            type="button"
            onClick={() => {
              sfx.playClick();
              onClose();
            }}
            aria-label="ปิดหน้าต่างอันดับ"
            data-testid="lb-close-btn"
            className="nb-btn bg-white min-h-[44px] min-w-[44px] flex items-center justify-center shrink-0"
          >
            <X className="w-5 h-5 text-[#18181B]" />
          </button>
        </div>

        {/* Filters */}
        <div className="px-4 pt-3 pb-3 flex flex-col gap-2.5 border-b-2 border-[#18181B]/15 shrink-0">
          <select
            value={artistKey}
            onChange={(e) => {
              sfx.playClick();
              setArtistKey(e.target.value);
            }}
            aria-label="เลือกศิลปินหรือมิกซ์"
            data-testid="lb-artist-select"
            className="nb-input w-full min-h-[44px] px-3 font-bold text-sm text-[#18181B]"
          >
            {artistOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          {/* 3 Difficulty tabs */}
          <div className="grid grid-cols-3 gap-2" role="tablist" aria-label="ระดับความยาก">
            {DIFFICULTY_ORDER.map((diffId) => {
              const selected = difficulty === diffId;
              return (
                <button
                  key={diffId}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  data-testid={`lb-diff-${diffId}`}
                  onClick={() => {
                    sfx.playClick();
                    setDifficulty(diffId);
                  }}
                  className={`nb-btn min-h-[44px] px-2 font-display font-bold text-sm ${
                    selected
                      ? 'bg-[#FFD43B] text-[#18181B]'
                      : 'bg-white text-[#3F3F46]'
                  }`}
                >
                  {DIFFICULTY_META[diffId].label}
                </button>
              );
            })}
          </div>

          {/* Round-count filter chips */}
          <div className="flex flex-wrap gap-1.5" aria-label="จำนวนข้อ">
            {ROUND_COUNT_OPTIONS.map((count) => {
              const selected = rounds === count;
              return (
                <button
                  key={String(count)}
                  type="button"
                  aria-pressed={selected}
                  data-testid={`lb-rounds-${count}`}
                  onClick={() => {
                    sfx.playClick();
                    setRounds(count);
                  }}
                  className={`nb-chip min-h-[44px] px-3.5 text-sm font-display font-bold ${
                    selected
                      ? 'bg-[#FFD43B] text-[#18181B]'
                      : 'bg-white text-[#3F3F46]'
                  }`}
                >
                  {formatShortRoundLabel(count)}
                </button>
              );
            })}
          </div>
        </div>

        {/* Top 10 List */}
        <div className="flex-1 overflow-y-auto px-4 py-3 min-h-[180px]">
          {isLoading ? (
            <div className="py-10 flex items-center justify-center gap-2 text-sm font-semibold text-[#52525B]">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>กำลังโหลดอันดับ...</span>
            </div>
          ) : entries.length === 0 ? (
            <div
              data-testid="lb-empty-state"
              className="py-10 text-center flex flex-col items-center gap-2"
            >
              <span className="text-3xl" aria-hidden="true">
                🎤
              </span>
              <p className="font-display font-bold text-base text-[#18181B]">
                ยังไม่มีคะแนนในหมวดนี้ เป็นคนแรกเลย!
              </p>
              <p className="text-xs font-medium text-[#52525B]">
                เล่นให้จบแล้วกดบันทึกขึ้นบอร์ดได้เลย
              </p>
            </div>
          ) : (
            <ul className="divide-y-2 divide-[#18181B]/10" data-testid="lb-list">
              {entries.map((entry, idx) => {
                const rank = idx + 1;
                const isHighlighted =
                  playerHighlight !== null &&
                  (playerHighlight.entry.id === entry.id ||
                    normalizeNicknameKey(playerHighlight.entry.nickname) ===
                      normalizeNicknameKey(entry.nickname));
                return (
                  <li
                    key={entry.id}
                    data-testid="lb-row"
                    className={`py-2.5 px-2.5 flex items-center justify-between gap-2 text-sm rounded-[10px] ${
                      isHighlighted ? 'bg-[#FEF3C7] font-bold' : ''
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-7 text-center font-display font-extrabold text-base shrink-0">
                        {formatRankBadge(rank)}
                      </span>
                      <span className="truncate font-bold text-[#18181B]">
                        {entry.nickname}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 whitespace-nowrap font-display">
                      <span className="font-extrabold text-[#18181B]">
                        {entry.score} / {entry.maxScore} pt
                      </span>
                      <span className="text-xs font-semibold text-[#52525B] min-w-[38px] text-right">
                        ({formatAvgSec(entry.avgSec)})
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Sticky player highlight bar */}
        {playerHighlight && (
          <div
            data-testid="lb-player-bar"
            className="px-4 py-3 bg-[#18181B] text-[#FFF8E7] border-t-2 border-[#18181B] flex items-center justify-between gap-2 shrink-0 text-sm font-bold"
          >
            <div className="flex items-center gap-2 min-w-0">
              <span>คุณ:</span>
              <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#FFD43B] text-[#18181B] font-display font-extrabold text-xs shrink-0">
                #{playerHighlight.rank}
              </span>
              <span className="truncate">{playerHighlight.entry.nickname}</span>
              <span className="text-[#FFD43B] shrink-0">
                · {playerHighlight.entry.score} pt
              </span>
            </div>
            <span className="text-xs text-[#D4D4D8] shrink-0 whitespace-nowrap">
              ({formatAvgSec(playerHighlight.entry.avgSec)})
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
