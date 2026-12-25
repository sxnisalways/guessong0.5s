import { useEffect, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Disc3,
  ExternalLink,
  Pause,
  Play,
  XCircle,
} from 'lucide-react';
import type { SlicePlayer } from '../audio/slicePlayer';
import { sfx } from '../audio/sfx';
import type { RoundResult } from '../types/game';
import { formatSeconds } from '../utils/scoring';
import { RetroStripeBar } from './RetroStripeBar';

interface RevealScreenProps {
  result: RoundResult;
  totalRounds: number;
  player: SlicePlayer;
  onNext: () => void;
}

export function RevealScreen({
  result,
  totalRounds,
  player,
  onNext,
}: RevealScreenProps) {
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [currentSec, setCurrentSec] = useState<number>(0);
  const [totalSec, setTotalSec] = useState<number>(result.track.previewDurationSec || 30);
  const [audioError, setAudioError] = useState<string | null>(null);

  const isLastRound = result.roundNumber >= totalRounds;
  const progressPct = totalSec > 0 ? Math.min(100, (currentSec / totalSec) * 100) : 0;

  useEffect(() => {
    setAudioError(null);
    setCurrentSec(0);
    setTotalSec(result.track.previewDurationSec || 30);

    void player.playFullPreview({
      url: result.track.previewUrl,
      onProgress: (cur, tot) => {
        setCurrentSec(cur);
        if (tot > 0) setTotalSec(tot);
      },
      onStateChange: (playing) => setIsPlaying(playing),
      onEnded: () => setIsPlaying(false),
      onError: (msg) => setAudioError(msg),
    });

    return () => {
      player.stop();
    };
  }, [player, result.track.previewUrl, result.track.previewDurationSec]);

  const handleTogglePreview = () => {
    sfx.playClick();
    setAudioError(null);
    void player.toggleFullPreview();
  };

  const handleNextClick = () => {
    sfx.playClick();
    player.stop();
    onNext();
  };

  return (
    <main className="w-full max-w-3xl mx-auto px-4 pb-10 pt-1 flex flex-col gap-5">
      {/* Status Banner */}
      <section
        data-testid="reveal-banner"
        className={`nb-card p-4 sm:p-5 flex items-center gap-3.5 ${
          result.skipped ? 'bg-[#FEE2E2]' : 'bg-[#DCFCE7]'
        }`}
      >
        {result.skipped ? (
          <XCircle className="w-9 h-9 text-[#B91C1C] shrink-0" />
        ) : (
          <CheckCircle2 className="w-9 h-9 text-[#15803D] shrink-0" />
        )}
        <div className="min-w-0">
          <h1
            className={`font-display font-extrabold text-xl sm:text-2xl leading-tight ${
              result.skipped ? 'text-[#991B1B]' : 'text-[#14532D]'
            }`}
          >
            {result.skipped
              ? 'ข้ามเพลงนี้ — เฉลยแล้ว (0 คะแนน)'
              : `ถูกต้อง! ฟังแค่ ${formatSeconds(result.usedSec)} วินาที ได้ ${result.score} คะแนน`}
          </h1>
          <p className="text-xs sm:text-sm font-medium text-[#3F3F46] mt-0.5">
            ข้อ {result.roundNumber} จาก {totalRounds}
            {result.wrongGuesses.length > 0
              ? ` • ทายผิดก่อนหน้า ${result.wrongGuesses.length} ครั้ง`
              : ''}
          </p>
        </div>
      </section>

      {/* Revealed track details + 30s player */}
      <section className="nb-card p-5 sm:p-6 flex flex-col gap-5">
        <RetroStripeBar />

        <div className="flex flex-col sm:flex-row items-center sm:items-start gap-5 text-center sm:text-left">
          <div className="w-40 h-40 sm:w-44 sm:h-44 rounded-[14px] overflow-hidden border-[2.5px] border-[#18181B] shadow-[4px_4px_0_#18181B] bg-[#FFF8E7] shrink-0 flex items-center justify-center">
            {result.track.artworkUrl ? (
              <img
                src={result.track.artworkUrl}
                alt={`ปกอัลบั้ม ${result.track.album}`}
                className="w-full h-full object-cover"
              />
            ) : (
              <Disc3 className={`w-16 h-16 text-[#18181B] ${isPlaying ? 'animate-spin' : ''}`} />
            )}
          </div>

          <div className="flex-1 min-w-0 flex flex-col gap-2">
            <span className="inline-block self-center sm:self-start px-2.5 py-0.5 rounded-full bg-[#FFD43B] border-2 border-[#18181B] text-xs font-extrabold">
              เฉลยเพลง
            </span>
            <h2 className="font-display font-extrabold text-2xl sm:text-3xl leading-tight break-words">
              {result.track.title}
            </h2>
            <p className="text-base sm:text-lg font-bold text-[#3F3F46]" data-testid="reveal-artist">
              {result.track.artist}
            </p>
            <p className="text-sm font-medium text-[#52525B]">
              อัลบั้ม: {result.track.album}
              {result.track.releaseYear ? ` (${result.track.releaseYear})` : ''}
            </p>

            {result.track.trackViewUrl && (
              <a
                href={result.track.trackViewUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="nb-chip self-center sm:self-start mt-1 bg-white text-[#18181B] min-h-[44px] px-4 inline-flex items-center gap-1.5 text-sm font-bold"
              >
                <span>ฟังเพลงเต็มบน Apple Music</span>
                <ExternalLink className="w-4 h-4 shrink-0" />
              </a>
            )}
          </div>
        </div>

        {/* Full 30s preview bar */}
        <div className="rounded-[14px] border-2 border-[#18181B] bg-[#FFF8E7] p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <span className="text-sm font-bold text-[#18181B]">
              ตัวอย่างเพลง ({Math.round(totalSec)} วินาที)
            </span>
            <span className="text-xs font-semibold text-[#52525B]">
              {formatSeconds(currentSec)}s / {formatSeconds(totalSec)}s
            </span>
          </div>

          <div className="w-full h-4 rounded-full bg-white border-2 border-[#18181B] overflow-hidden">
            <div
              className="h-full bg-[#E53935] transition-none"
              style={{ width: `${progressPct}%` }}
            />
          </div>

          {audioError && (
            <p className="text-xs font-semibold text-[#991B1B]" role="alert">
              {audioError}
            </p>
          )}

          <button
            type="button"
            onClick={handleTogglePreview}
            data-testid="reveal-audio-toggle"
            className="nb-btn bg-white text-[#18181B] min-h-[46px] px-5 self-start font-display font-bold text-sm sm:text-base flex items-center gap-2"
          >
            {isPlaying ? (
              <>
                <Pause className="w-4 h-4 fill-[#18181B]" />
                <span>หยุดเพลง</span>
              </>
            ) : (
              <>
                <Play className="w-4 h-4 fill-[#18181B]" />
                <span>เล่นต่อ</span>
              </>
            )}
          </button>
        </div>

        <button
          type="button"
          onClick={handleNextClick}
          data-testid="next-round-btn"
          className="nb-btn bg-[#FFD43B] text-[#18181B] min-h-[54px] w-full px-6 font-display font-extrabold text-xl flex items-center justify-center gap-2"
        >
          <span>{isLastRound ? 'ดูสรุปคะแนน' : 'เพลงต่อไป'}</span>
          <ArrowRight className="w-5 h-5" />
        </button>
      </section>
    </main>
  );
}
