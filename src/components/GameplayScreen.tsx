import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import {
  FastForward,
  Music2,
  Play,
  Plus,
  Send,
  Square,
  X,
} from 'lucide-react';
import type { SlicePlayer } from '../audio/slicePlayer';
import { sfx } from '../audio/sfx';
import {
  DIFFICULTY_META,
  INITIAL_SLICE_SEC,
  MAX_SLICE_SEC,
  SLICE_STEP_SEC,
} from '../constants/gameConfig';
import type { Difficulty, GameRound, Track } from '../types/game';
import {
  computeStartOffset,
  filterAutocompleteTracks,
  getNextAllowedSlice,
  isGuessCorrect,
} from '../utils/gameEngine';
import { calculateRoundScore, formatSeconds } from '../utils/scoring';
import { normalizeTitle } from '../utils/trackNormalizer';
import { RetroStripeBar } from './RetroStripeBar';

interface GameplayScreenProps {
  artistLabel: string;
  isMixMode: boolean;
  difficulty: Difficulty;
  round: GameRound;
  totalRounds: number;
  currentScore: number;
  allTracks: readonly Track[];
  player: SlicePlayer;
  onRoundComplete: (params: {
    usedSec: number;
    score: number;
    skipped: boolean;
    wrongGuesses: string[];
  }) => void;
}

export function GameplayScreen({
  artistLabel,
  isMixMode,
  difficulty,
  round,
  totalRounds,
  currentScore,
  allTracks,
  player,
  onRoundComplete,
}: GameplayScreenProps) {
  const [allowedSec, setAllowedSec] = useState<number>(INITIAL_SLICE_SEC);
  const [elapsedSec, setElapsedSec] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [guessInput, setGuessInput] = useState<string>('');
  const [wrongGuesses, setWrongGuesses] = useState<string[]>([]);
  const [isDropdownOpen, setIsDropdownOpen] = useState<boolean>(false);
  const [activeOptionIdx, setActiveOptionIdx] = useState<number>(-1);
  const [shakeCount, setShakeCount] = useState<number>(0);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const blurTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const excludedNormalized = useMemo(
    () => new Set(wrongGuesses.map((g) => normalizeTitle(g))),
    [wrongGuesses],
  );

  const suggestions = useMemo(
    () => filterAutocompleteTracks(allTracks, guessInput, excludedNormalized, 8),
    [allTracks, guessInput, excludedNormalized],
  );

  const potentialPoints = calculateRoundScore(allowedSec, false);
  const unlockedPct = Math.min(100, (allowedSec / MAX_SLICE_SEC) * 100);
  const playheadPct = Math.min(100, (elapsedSec / MAX_SLICE_SEC) * 100);
  const canExtend = allowedSec < MAX_SLICE_SEC;

  const resolvedLocalOffsetRef = useRef<number | null>(null);

  const triggerPlaySlice = (durationToPlay: number) => {
    setAudioError(null);
    setElapsedSec(0);
    const shouldResolveLocalOffset =
      difficulty === 'hard' && round.track.source === 'local';

    void player.playSlice({
      url: round.track.previewUrl,
      startOffsetSec: round.startOffsetSec,
      durationSec: durationToPlay,
      resolveOffset: shouldResolveLocalOffset
        ? (realDuration) => {
            if (resolvedLocalOffsetRef.current === null) {
              resolvedLocalOffsetRef.current = computeStartOffset(
                'hard',
                realDuration,
                MAX_SLICE_SEC,
                Math.random,
                true,
              );
            }
            return resolvedLocalOffsetRef.current;
          }
        : undefined,
      onProgress: (elapsed) => setElapsedSec(elapsed),
      onStateChange: (playing) => setIsPlaying(playing),
      onEnded: () => setElapsedSec(durationToPlay),
      onError: (msg) => setAudioError(msg),
    });
  };

  const handleTogglePlay = () => {
    sfx.playClick();
    if (isPlaying) {
      player.stop();
      setIsPlaying(false);
      setElapsedSec(0);
      return;
    }
    triggerPlaySlice(allowedSec);
  };

  const handleExtendSlice = () => {
    if (!canExtend) return;
    sfx.playClick();
    const nextSec = getNextAllowedSlice(allowedSec);
    setAllowedSec(nextSec);
    triggerPlaySlice(nextSec);
  };

  const handleSkip = () => {
    sfx.playWrong();
    player.stop();
    onRoundComplete({
      usedSec: allowedSec,
      score: 0,
      skipped: true,
      wrongGuesses,
    });
  };

  const submitGuessValue = (rawGuess: string) => {
    const cleaned = rawGuess.trim();
    if (!cleaned) return;

    if (isGuessCorrect(cleaned, round.track)) {
      sfx.playCorrect();
      player.stop();
      const earned = calculateRoundScore(allowedSec, false);
      onRoundComplete({
        usedSec: allowedSec,
        score: earned,
        skipped: false,
        wrongGuesses,
      });
      return;
    }

    sfx.playWrong();
    const normGuess = normalizeTitle(cleaned);
    setWrongGuesses((prev) => {
      if (prev.some((item) => normalizeTitle(item) === normGuess)) return prev;
      return [...prev, cleaned];
    });
    setGuessInput('');
    setActiveOptionIdx(-1);
    setIsDropdownOpen(false);
    setShakeCount((c) => c + 1);
  };

  const handleFormSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (isDropdownOpen && activeOptionIdx >= 0 && suggestions[activeOptionIdx]) {
      submitGuessValue(suggestions[activeOptionIdx].title);
      return;
    }
    submitGuessValue(guessInput);
  };

  const handleInputKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (!isDropdownOpen && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      setIsDropdownOpen(true);
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveOptionIdx((prev) =>
        suggestions.length === 0 ? -1 : (prev + 1) % suggestions.length,
      );
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveOptionIdx((prev) =>
        suggestions.length === 0 ? -1 : (prev - 1 + suggestions.length) % suggestions.length,
      );
    } else if (e.key === 'Escape') {
      setIsDropdownOpen(false);
      setActiveOptionIdx(-1);
    }
  };

  // Spacebar shortcut when focus is not inside an input/textarea
  useEffect(() => {
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.code !== 'Space') return;
      const active = document.activeElement;
      if (
        active &&
        (active.tagName === 'INPUT' ||
          active.tagName === 'TEXTAREA' ||
          active.tagName === 'SELECT' ||
          (active as HTMLElement).isContentEditable)
      ) {
        return;
      }
      e.preventDefault();
      if (isPlaying) {
        player.stop();
        setIsPlaying(false);
        setElapsedSec(0);
      } else {
        triggerPlaySlice(allowedSec);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlaying, allowedSec, round.track.previewUrl, round.startOffsetSec]);

  useEffect(() => {
    return () => {
      if (blurTimerRef.current) {
        clearTimeout(blurTimerRef.current);
      }
      player.stop();
    };
  }, [player]);

  const diffMeta = DIFFICULTY_META[difficulty];

  return (
    <main className="w-full max-w-3xl mx-auto px-4 pb-10 pt-1 flex flex-col gap-5">
      {/* Top status bar */}
      <section className="nb-card p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="inline-flex items-center gap-1.5 bg-[#18181B] text-[#FFF8E7] px-3 py-1 rounded-full font-display font-bold text-sm">
            ข้อ {round.roundNumber} / {totalRounds}
          </span>
          <span
            className="inline-flex items-center px-2.5 py-1 rounded-full border-2 border-[#18181B] text-xs font-extrabold text-[#18181B]"
            style={{ backgroundColor: diffMeta.badgeColor }}
          >
            โหมด{diffMeta.label}
          </span>
          <span className="text-sm font-semibold text-[#52525B] truncate max-w-[180px] sm:max-w-[260px]">
            {artistLabel}
          </span>
        </div>

        <div className="inline-flex items-center gap-1.5 bg-[#FFD43B] border-2 border-[#18181B] rounded-full px-3.5 py-1 shadow-[2px_2px_0_#18181B] font-display font-extrabold text-sm">
          <span>คะแนนรวม:</span>
          <span data-testid="live-score">{currentScore}</span>
        </div>
      </section>

      {/* Main Play stage */}
      <section className="nb-card p-5 sm:p-7 flex flex-col items-center text-center gap-5">
        <RetroStripeBar />

        <div className="flex flex-col items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#52525B]">
            <Music2 className="w-3.5 h-3.5" />
            {difficulty === 'hard'
              ? 'โหมดยาก — สุ่มท่อนเริ่มกลางเพลง'
              : 'กดปุ่มสีแดงหรือ Spacebar เพื่อฟังเพลง'}
          </span>

          <div className="flex items-baseline gap-2">
            <span
              className="font-display font-extrabold text-4xl sm:text-5xl text-[#18181B]"
              data-testid="slice-readout"
            >
              {formatSeconds(allowedSec)} วินาที
            </span>
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#DCFCE7] border-2 border-[#18181B] px-3 py-0.5 text-xs sm:text-sm font-bold text-[#14532D]">
            ทายถูกตอนนี้ได้ +{potentialPoints} คะแนน
          </span>
        </div>

        {/* Giant circular red Play button (>= 100px) */}
        <div className="relative flex items-center justify-center my-1">
          {isPlaying && (
            <span
              className="nb-pulse-ring absolute w-[124px] h-[124px] rounded-full bg-[#E53935]/50 pointer-events-none"
              aria-hidden="true"
            />
          )}
          <button
            type="button"
            onClick={handleTogglePlay}
            data-testid="play-slice-btn"
            aria-label={isPlaying ? 'หยุดเล่นคลิปเสียง' : `เล่นคลิปเสียง ${formatSeconds(allowedSec)} วินาที`}
            className="nb-btn relative z-10 w-[120px] h-[120px] sm:w-[132px] sm:h-[132px] rounded-full bg-[#E53935] text-[#FFF8E7] flex flex-col items-center justify-center gap-1 shadow-[6px_6px_0_#18181B]"
          >
            {isPlaying ? (
              <>
                <Square className="w-10 h-10 fill-[#FFF8E7]" />
                <span className="font-display font-extrabold text-sm tracking-wide">หยุด</span>
              </>
            ) : (
              <>
                <Play className="w-11 h-11 fill-[#FFF8E7] ml-1" />
                <span className="font-display font-extrabold text-sm tracking-wide">ฟังเลย!</span>
              </>
            )}
          </button>
        </div>

        {/* Dual-layer progress bar (amber unlocked slice + red live playhead) */}
        <div className="w-full flex flex-col gap-1.5">
          <div
            className="relative w-full h-6 rounded-full bg-[#E4E4E7] border-[2.5px] border-[#18181B] overflow-hidden shadow-[inset_0_2px_0_rgba(0,0,0,0.08)]"
            role="progressbar"
            aria-label="ความยาวเสียงที่ปลดล็อก"
            aria-valuemin={0}
            aria-valuemax={MAX_SLICE_SEC}
            aria-valuenow={allowedSec}
          >
            {/* Amber unlocked slice */}
            <div
              className="absolute inset-y-0 left-0 bg-[#FB8C00] border-r-2 border-[#18181B] transition-all duration-200"
              style={{ width: `${unlockedPct}%` }}
            />
            {/* Red live playhead */}
            <div
              className="absolute inset-y-0 left-0 bg-[#E53935] transition-none"
              style={{ width: `${playheadPct}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-xs font-semibold text-[#52525B] px-1">
            <span>0.0 วิ</span>
            <span>ปลดล็อก {formatSeconds(allowedSec)} / {formatSeconds(MAX_SLICE_SEC)} วิ</span>
            <span>10.0 วิ</span>
          </div>
        </div>

        {audioError && (
          <div
            className="w-full rounded-[12px] border-2 border-[#18181B] bg-[#FEE2E2] px-4 py-2 text-sm font-semibold text-[#991B1B]"
            role="alert"
          >
            {audioError}
          </div>
        )}

        {/* Action controls */}
        <div className="w-full grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={handleExtendSlice}
            disabled={!canExtend}
            data-testid="extend-slice-btn"
            className="nb-btn bg-[#FFD43B] text-[#18181B] min-h-[48px] px-4 font-display font-bold text-base flex items-center justify-center gap-2"
          >
            <Plus className="w-5 h-5 shrink-0" />
            <span>
              {canExtend
                ? `ขอฟังอีก ${formatSeconds(SLICE_STEP_SEC)} วิ`
                : 'ปลดล็อกครบ 10.0 วิแล้ว'}
            </span>
          </button>

          <button
            type="button"
            onClick={handleSkip}
            data-testid="skip-btn"
            className="nb-btn bg-white text-[#18181B] min-h-[48px] px-4 font-display font-bold text-base flex items-center justify-center gap-2"
          >
            <FastForward className="w-5 h-5 shrink-0" />
            <span>ข้ามเพลงนี้ ดูเฉลยเลย</span>
          </button>
        </div>
      </section>

      {/* Autocomplete Guess Card */}
      <section
        key={shakeCount}
        className={`nb-card p-4 sm:p-5 flex flex-col gap-3.5 ${shakeCount > 0 ? 'nb-shake' : ''}`}
      >
        <form onSubmit={handleFormSubmit} className="relative flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <input
              ref={inputRef}
              type="text"
              value={guessInput}
              onChange={(e) => {
                setGuessInput(e.target.value);
                setIsDropdownOpen(true);
                setActiveOptionIdx(-1);
              }}
              onFocus={() => setIsDropdownOpen(true)}
              onBlur={() => {
                blurTimerRef.current = setTimeout(() => setIsDropdownOpen(false), 160);
              }}
              onKeyDown={handleInputKeyDown}
              placeholder="เพลงอะไรนะ!"
              aria-label="ทายชื่อเพลง"
              role="combobox"
              aria-expanded={isDropdownOpen && suggestions.length > 0}
              aria-autocomplete="list"
              autoComplete="off"
              className="nb-input w-full min-h-[50px] px-4 text-base font-semibold"
            />

            {isDropdownOpen && suggestions.length > 0 && (
              <ul
                role="listbox"
                aria-label="รายการเพลงที่แนะนำ"
                className="absolute z-30 left-0 right-0 mt-2 max-h-64 overflow-y-auto bg-white border-[2.5px] border-[#18181B] rounded-[14px] shadow-[4px_4px_0_#18181B] divide-y-2 divide-[#18181B]/10"
              >
                {suggestions.map((track, idx) => (
                  <li key={track.id} role="presentation">
                    <button
                      type="button"
                      role="option"
                      aria-selected={idx === activeOptionIdx}
                      onMouseDown={(e) => {
                        e.preventDefault();
                        submitGuessValue(track.title);
                      }}
                      className={`w-full min-h-[46px] px-4 py-2 text-left flex items-center justify-between gap-2 text-sm sm:text-base font-semibold transition-colors cursor-pointer ${
                        idx === activeOptionIdx
                          ? 'bg-[#FFD43B] text-[#18181B]'
                          : 'hover:bg-[#FFF8E7] text-[#18181B]'
                      }`}
                    >
                      <div className="min-w-0 flex flex-col">
                        <span className="truncate">{track.title}</span>
                        {isMixMode && (
                          <span className="text-xs font-medium text-[#71717A] truncate">
                            {track.artist}
                          </span>
                        )}
                      </div>
                      <span className="text-xs font-medium text-[#52525B] truncate max-w-[120px] shrink-0">
                        {track.album}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <button
            type="submit"
            disabled={!guessInput.trim()}
            data-testid="submit-guess-btn"
            className="nb-btn bg-[#18181B] text-[#FFF8E7] min-h-[50px] px-6 font-display font-bold text-base flex items-center justify-center gap-2 shrink-0"
          >
            <Send className="w-4 h-4" />
            <span>ส่งคำตอบ</span>
          </button>
        </form>

        {wrongGuesses.length > 0 && (
          <div className="flex flex-col gap-2">
            <span className="text-xs font-bold text-[#991B1B]">
              คำตอบที่ยังไม่ถูก ({wrongGuesses.length}):
            </span>
            <div className="flex flex-wrap gap-2" data-testid="wrong-guesses">
              {wrongGuesses.map((guess) => (
                <span
                  key={guess}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#FEE2E2] border-2 border-[#18181B] px-3 py-1 text-sm font-semibold text-[#991B1B] line-through"
                >
                  <X className="w-3.5 h-3.5 shrink-0" />
                  <span>{guess}</span>
                </span>
              ))}
            </div>
          </div>
        )}
      </section>
    </main>
  );
}
