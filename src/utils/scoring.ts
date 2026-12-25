import {
  INITIAL_SLICE_SEC,
  MAX_POINTS_PER_ROUND,
  MIN_CORRECT_POINTS,
  POINTS_DECAY_PER_STEP,
  SLICE_STEP_SEC,
} from '../constants/gameConfig';
import type { Difficulty, RankInfo, RoundResult } from '../types/game';

/**
 * Calculates score for a round:
 * - Skipped: 0 pts
 * - Correct at 0.5s: 100 pts
 * - Each additional +0.5s step subtracts 10 pts, with a floor of 10 pts.
 */
export function calculateRoundScore(allowedSec: number, skipped: boolean): number {
  if (skipped) return 0;
  if (!Number.isFinite(allowedSec) || allowedSec <= INITIAL_SLICE_SEC) {
    return MAX_POINTS_PER_ROUND;
  }
  const extraSteps = Math.max(
    0,
    Math.round((allowedSec - INITIAL_SLICE_SEC) / SLICE_STEP_SEC),
  );
  return Math.max(MIN_CORRECT_POINTS, MAX_POINTS_PER_ROUND - extraSteps * POINTS_DECAY_PER_STEP);
}

export function getRankForScore(totalScore: number, roundCount: number): RankInfo {
  const maxPossible = Math.max(1, roundCount * MAX_POINTS_PER_ROUND);
  const clampedScore = Math.max(0, Math.min(totalScore, maxPossible));
  const percent = Math.round((clampedScore / maxPossible) * 100);

  if (percent >= 90) {
    return {
      title: 'หูทองคำระดับตำนาน',
      subtitle: 'แค่เสี้ยววิก็จำได้หมด แฟนพันธุ์แท้ตัวจริง!',
      emoji: '🏆',
      color: '#FFD43B',
      percent,
    };
  }
  if (percent >= 70) {
    return {
      title: 'เซียนเพลงตัวตึง',
      subtitle: 'ฟังแป๊บเดียวก็ร้องตามได้ทั้งฮุก!',
      emoji: '🔥',
      color: '#FB8C00',
      percent,
    };
  }
  if (percent >= 50) {
    return {
      title: 'สายฟังประจำเพลย์ลิสต์',
      subtitle: 'ฝีมือดีเลย อีกนิดเดียวก็ระดับโปรแล้ว!',
      emoji: '🎧',
      color: '#43A047',
      percent,
    };
  }
  if (percent >= 25) {
    return {
      title: 'นักทายเพลงหน้าใหม่',
      subtitle: 'วอร์มหูอีกหน่อย รอบหน้าคะแนนพุ่งแน่!',
      emoji: '🎵',
      color: '#1E88E5',
      percent,
    };
  }
  return {
    title: 'ขอฟังต่ออีกนิดนะ',
    subtitle: 'รอบนี้ยังไม่เข้ามือ ลองกดฟังอีกสักรอบไหม?',
    emoji: '😅',
    color: '#EC407A',
    percent,
  };
}

export function formatSeconds(sec: number): string {
  const rounded = Math.round(sec * 10) / 10;
  return rounded.toFixed(1);
}

export function formatShareText(params: {
  artistLabel: string;
  difficulty: Difficulty;
  totalScore: number;
  roundCount: number;
  results: readonly RoundResult[];
  rank: RankInfo;
}): string {
  const { artistLabel, difficulty, totalScore, roundCount, results, rank } = params;
  const maxPossible = roundCount * MAX_POINTS_PER_ROUND;
  const diffLabel =
    difficulty === 'easy' ? 'ง่าย' : difficulty === 'medium' ? 'กลาง' : 'ยาก';

  const lines = results.map((r) => {
    const marker = r.skipped ? '❌' : r.score >= 80 ? '🟩' : r.score >= 50 ? '🟨' : '🟧';
    const timePart = r.skipped ? 'ข้าม' : `${formatSeconds(r.usedSec)}s`;
    return `${marker} #${r.roundNumber}: ${timePart} (+${r.score})`;
  });

  return [
    `🎧 ทายเพลง 0.5 วิ — ${artistLabel} (โหมด${diffLabel})`,
    `${rank.emoji} ${rank.title}`,
    `คะแนน: ${totalScore} / ${maxPossible} (${rank.percent}%)`,
    '',
    ...lines,
    '',
    'ลองมาแข่งทายเพลง 0.5 วิ กัน!',
  ].join('\n');
}
