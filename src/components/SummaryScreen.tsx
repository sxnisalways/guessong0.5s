import { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Link2,
  RotateCcw,
  Sparkles,
  Swords,
  Trophy,
  Users,
} from 'lucide-react';
import { sfx } from '../audio/sfx';
import { DIFFICULTY_META, MAX_POINTS_PER_ROUND } from '../constants/gameConfig';
import type {
  Difficulty,
  HighScoreSaveResult,
  RoundCount,
  RoundResult,
  SourceMode,
} from '../types/game';
import { encodeChallengeUrl } from '../utils/challengeUrl';
import { formatSeconds, formatShareText, getRankForScore } from '../utils/scoring';
import { RetroStripeBar } from './RetroStripeBar';

interface SummaryScreenProps {
  artistLabel: string;
  selectedArtists: readonly string[];
  sourceMode: SourceMode;
  isMixMode: boolean;
  difficulty: Difficulty;
  roundCountSetting: RoundCount;
  seed: number;
  targetScore: number | null;
  results: readonly RoundResult[];
  highScoreResult: HighScoreSaveResult | null;
  onReplay: () => void;
  onChangeArtist: () => void;
}

async function copyTextWithFallback(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to textarea fallback.
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function SummaryScreen({
  artistLabel,
  selectedArtists,
  sourceMode,
  isMixMode,
  difficulty,
  roundCountSetting,
  seed,
  targetScore,
  results,
  highScoreResult,
  onReplay,
  onChangeArtist,
}: SummaryScreenProps) {
  const [copied, setCopied] = useState<boolean>(false);
  const [copyFailed, setCopyFailed] = useState<boolean>(false);
  const [challengeCopied, setChallengeCopied] = useState<boolean>(false);
  const [challengeCopyFailed, setChallengeCopyFailed] = useState<boolean>(false);

  const totalScore = useMemo(
    () => results.reduce((sum, r) => sum + r.score, 0),
    [results],
  );
  const roundCount = results.length;
  const maxPossible = roundCount * MAX_POINTS_PER_ROUND;
  const correctCount = useMemo(
    () => results.filter((r) => !r.skipped).length,
    [results],
  );

  const rank = useMemo(
    () => getRankForScore(totalScore, roundCount),
    [totalScore, roundCount],
  );

  const challengeUrl = useMemo(() => {
    if (sourceMode !== 'online' || typeof window === 'undefined') return '';
    return encodeChallengeUrl(`${window.location.origin}${window.location.pathname}`, {
      artists: [...selectedArtists],
      difficulty,
      roundCount: roundCountSetting,
      seed,
      targetScore: totalScore,
    });
  }, [sourceMode, selectedArtists, difficulty, roundCountSetting, seed, totalScore]);

  const shareText = useMemo(
    () =>
      formatShareText({
        artistLabel,
        difficulty,
        totalScore,
        roundCount,
        results,
        rank,
      }),
    [artistLabel, difficulty, totalScore, roundCount, results, rank],
  );

  const handleCopy = async () => {
    sfx.playClick();
    const ok = await copyTextWithFallback(shareText);
    if (ok) {
      setCopied(true);
      setCopyFailed(false);
      setTimeout(() => setCopied(false), 2500);
    } else {
      setCopyFailed(true);
    }
  };

  const handleCopyChallenge = async () => {
    if (!challengeUrl) return;
    sfx.playClick();
    const ok = await copyTextWithFallback(challengeUrl);
    if (ok) {
      setChallengeCopied(true);
      setChallengeCopyFailed(false);
      setTimeout(() => setChallengeCopied(false), 2500);
    } else {
      setChallengeCopyFailed(true);
    }
  };

  const headToHead = useMemo(() => {
    if (targetScore === null) return null;
    const diff = totalScore - targetScore;
    if (diff > 0) {
      return {
        label: `ชนะเพื่อน +${diff} คะแนน!`,
        sub: `คุณทำได้ ${totalScore} vs เพื่อน ${targetScore}`,
        bg: 'bg-[#DCFCE7] text-[#14532D]',
      };
    }
    if (diff === 0) {
      return {
        label: 'เสมอเพื่อนเป๊ะ!',
        sub: `คะแนนเท่ากันที่ ${totalScore} คะแนน`,
        bg: 'bg-[#FEF3C7] text-[#92400E]',
      };
    }
    return {
      label: `แพ้เพื่อน ${Math.abs(diff)} คะแนน ลองแก้ตัวไหม?`,
      sub: `คุณทำได้ ${totalScore} vs เพื่อน ${targetScore}`,
      bg: 'bg-[#FEE2E2] text-[#991B1B]',
    };
  }, [totalScore, targetScore]);

  const diffMeta = DIFFICULTY_META[difficulty];

  return (
    <main className="w-full max-w-3xl mx-auto px-4 pb-10 pt-1 flex flex-col gap-5">
      {/* Head-to-head challenge result banner */}
      {headToHead && (
        <section
          data-testid="head-to-head-banner"
          className={`nb-card p-4 sm:p-5 flex items-center gap-3.5 ${headToHead.bg}`}
        >
          <Swords className="w-8 h-8 shrink-0" />
          <div className="min-w-0">
            <h2 className="font-display font-extrabold text-xl sm:text-2xl leading-tight">
              {headToHead.label}
            </h2>
            <p className="text-xs sm:text-sm font-semibold opacity-90">{headToHead.sub}</p>
          </div>
        </section>
      )}

      {/* Giant score hero */}
      <section className="nb-card p-5 sm:p-7 text-center flex flex-col items-center gap-4">
        <RetroStripeBar />

        <div className="flex flex-wrap items-center justify-center gap-2">
          <span className="inline-flex items-center px-3 py-1 rounded-full bg-[#18181B] text-[#FFF8E7] text-xs sm:text-sm font-bold">
            {artistLabel}
          </span>
          <span
            className="inline-flex items-center px-3 py-1 rounded-full border-2 border-[#18181B] text-xs sm:text-sm font-extrabold text-[#18181B]"
            style={{ backgroundColor: diffMeta.badgeColor }}
          >
            โหมด{diffMeta.label}
          </span>
        </div>

        <div>
          <p className="text-sm font-bold text-[#52525B]">คะแนนรวมของคุณ</p>
          <div
            className="font-display font-extrabold text-6xl sm:text-7xl leading-none mt-1 text-[#18181B]"
            data-testid="summary-total-score"
          >
            {totalScore}
          </div>
          <p className="text-sm sm:text-base font-bold text-[#52525B] mt-1">
            จากเต็ม {maxPossible} คะแนน • ทายถูก {correctCount} / {roundCount} เพลง ({rank.percent}%)
          </p>
        </div>

        {/* Rank badge */}
        <div
          className="inline-flex flex-col items-center px-5 py-3 rounded-[14px] border-[2.5px] border-[#18181B] shadow-[3px_3px_0_#18181B]"
          style={{ backgroundColor: rank.color }}
          data-testid="summary-rank"
        >
          <span className="font-display font-extrabold text-xl sm:text-2xl text-[#18181B]">
            {rank.emoji} {rank.title}
          </span>
          <span className="text-xs sm:text-sm font-semibold text-[#18181B]/85 mt-0.5">
            {rank.subtitle}
          </span>
        </div>

        {/* High score comparison */}
        {highScoreResult && (
          <div
            className={`w-full max-w-md rounded-[12px] border-2 border-[#18181B] px-4 py-2.5 flex items-center justify-center gap-2 text-sm font-bold ${
              highScoreResult.isNewBest ? 'bg-[#DCFCE7] text-[#14532D]' : 'bg-[#FFF8E7] text-[#18181B]'
            }`}
          >
            {highScoreResult.isNewBest ? (
              <>
                <Sparkles className="w-4 h-4 shrink-0" />
                <span>
                  สถิติใหม่สูงสุด! (
                  {highScoreResult.previousBest !== null
                    ? `เดิม ${highScoreResult.previousBest}`
                    : 'เล่นครั้งแรก'}
                  )
                </span>
              </>
            ) : (
              <>
                <Trophy className="w-4 h-4 shrink-0" />
                <span>
                  สถิติสูงสุดเดิม: {highScoreResult.entry.bestScore} คะแนน
                </span>
              </>
            )}
          </div>
        )}
      </section>

      {/* Song-by-song breakdown table */}
      <section className="nb-card p-4 sm:p-5 flex flex-col gap-3">
        <h2 className="font-display font-extrabold text-xl">สรุปผลทีละเพลง</h2>
        <div className="w-full overflow-hidden rounded-[12px] border-2 border-[#18181B]">
          <table className="w-full border-collapse text-left text-sm" data-testid="summary-table">
            <thead>
              <tr className="bg-[#18181B] text-[#FFF8E7] font-display">
                <th className="py-2.5 px-2.5 w-10 text-center">#</th>
                <th className="py-2.5 px-2.5">ชื่อเพลง</th>
                <th className="py-2.5 px-2.5 w-20 text-center whitespace-nowrap">เวลาที่ใช้</th>
                <th className="py-2.5 px-2.5 w-16 text-right whitespace-nowrap">คะแนน</th>
              </tr>
            </thead>
            <tbody className="divide-y-2 divide-[#18181B]/15 bg-white">
              {results.map((r) => (
                <tr key={`${r.roundNumber}-${r.track.id}`} className={r.skipped ? 'bg-[#FEF2F2]' : ''}>
                  <td className="py-2.5 px-2.5 text-center font-bold">{r.roundNumber}</td>
                  <td className="py-2.5 px-2.5 font-semibold break-words">
                    <div>{r.track.title}</div>
                    <div className="text-xs font-normal text-[#52525B]">
                      {isMixMode ? `${r.track.artist} • ` : ''}
                      {r.track.album}
                    </div>
                  </td>
                  <td className="py-2.5 px-2.5 text-center font-semibold whitespace-nowrap">
                    {r.skipped ? (
                      <span className="text-[#B91C1C]">ข้าม</span>
                    ) : (
                      `${formatSeconds(r.usedSec)} วิ`
                    )}
                  </td>
                  <td
                    className={`py-2.5 px-2.5 text-right font-display font-extrabold whitespace-nowrap ${
                      r.skipped ? 'text-[#B91C1C]' : 'text-[#15803D]'
                    }`}
                  >
                    {r.score}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Action buttons */}
      <section className="flex flex-col gap-3">
        {sourceMode === 'online' && challengeUrl && (
          <>
            <button
              type="button"
              onClick={() => void handleCopyChallenge()}
              data-testid="copy-challenge-btn"
              className="nb-btn bg-[#E53935] text-[#FFF8E7] min-h-[52px] w-full px-5 font-display font-extrabold text-lg flex items-center justify-center gap-2"
            >
              {challengeCopied ? (
                <>
                  <Check className="w-5 h-5" />
                  <span>คัดลอกลิงก์ท้าดวลแล้ว! ส่งให้เพื่อนเลย</span>
                </>
              ) : (
                <>
                  <Link2 className="w-5 h-5" />
                  <span>ส่งลิงก์ท้าดวลเพื่อน</span>
                </>
              )}
            </button>

            {challengeCopyFailed && (
              <textarea
                readOnly
                value={challengeUrl}
                aria-label="ลิงก์ท้าดวลเพื่อน"
                className="nb-input w-full p-3 text-xs font-mono"
                rows={2}
              />
            )}
          </>
        )}

        <button
          type="button"
          onClick={() => void handleCopy()}
          data-testid="copy-result-btn"
          className="nb-btn bg-[#FFD43B] text-[#18181B] min-h-[52px] w-full px-5 font-display font-extrabold text-lg flex items-center justify-center gap-2"
        >
          {copied ? (
            <>
              <Check className="w-5 h-5" />
              <span>คัดลอกผลแล้ว! ไปอวดเพื่อนได้เลย</span>
            </>
          ) : (
            <>
              <Copy className="w-5 h-5" />
              <span>คัดลอกผลไปอวดเพื่อน</span>
            </>
          )}
        </button>

        {copyFailed && (
          <textarea
            readOnly
            value={shareText}
            aria-label="ข้อความสรุปผลสำหรับคัดลอก"
            className="nb-input w-full p-3 text-xs font-mono"
            rows={5}
          />
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => {
              sfx.playClick();
              onReplay();
            }}
            data-testid="replay-btn"
            className="nb-btn bg-[#18181B] text-[#FFF8E7] min-h-[50px] px-5 font-display font-bold text-base flex items-center justify-center gap-2"
          >
            <RotateCcw className="w-4 h-4" />
            <span>เล่นอีกรอบ</span>
          </button>

          <button
            type="button"
            onClick={() => {
              sfx.playClick();
              onChangeArtist();
            }}
            data-testid="change-artist-btn"
            className="nb-btn bg-white text-[#18181B] min-h-[50px] px-5 font-display font-bold text-base flex items-center justify-center gap-2"
          >
            <Users className="w-4 h-4" />
            <span>เปลี่ยนศิลปิน</span>
          </button>
        </div>
      </section>
    </main>
  );
}
