import { useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertTriangle,
  FolderOpen,
  Loader2,
  Music,
  Play,
  RefreshCw,
  Search,
  Trophy,
  Upload,
} from 'lucide-react';
import {
  DIFFICULTY_META,
  DIFFICULTY_ORDER,
  EASY_TOP_TRACKS_LIMIT,
  PRESET_ARTISTS,
  ROUND_COUNT_OPTIONS,
} from '../constants/gameConfig';
import type {
  Difficulty,
  HighScoreEntry,
  RoundCount,
  SourceMode,
  Track,
} from '../types/game';
import { getUniqueAlbumArtworks } from '../utils/gameEngine';
import { AlbumCollage } from './AlbumCollage';
import { RetroStripeBar } from './RetroStripeBar';

interface HomeScreenProps {
  sourceMode: SourceMode;
  onChangeSourceMode: (mode: SourceMode) => void;
  artistLabel: string;
  searchInput: string;
  onSearchInputChange: (value: string) => void;
  onSelectArtist: (artist: string) => void;
  tracks: readonly Track[];
  localTracks: readonly Track[];
  isLoading: boolean;
  errorMessage: string | null;
  onRetry: () => void;
  onLocalFilesSelected: (files: FileList) => void;
  onClearLocalFiles: () => void;
  roundCount: RoundCount;
  onChangeRoundCount: (count: RoundCount) => void;
  highScores: Record<string, HighScoreEntry>;
  getBestScoreFor: (artist: string, difficulty: Difficulty) => HighScoreEntry | null;
  onStartGame: (difficulty: Difficulty) => void;
}

export function HomeScreen({
  sourceMode,
  onChangeSourceMode,
  artistLabel,
  searchInput,
  onSearchInputChange,
  onSelectArtist,
  tracks,
  localTracks,
  isLoading,
  errorMessage,
  onRetry,
  onLocalFilesSelected,
  onClearLocalFiles,
  roundCount,
  onChangeRoundCount,
  getBestScoreFor,
  onStartGame,
}: HomeScreenProps) {
  const [localError, setLocalError] = useState<string | null>(null);

  const activeTracks = sourceMode === 'online' ? tracks : localTracks;
  const displayArtist = sourceMode === 'online' ? artistLabel : 'ไฟล์เพลงในเครื่อง';

  const covers = useMemo(
    () => getUniqueAlbumArtworks(sourceMode === 'online' ? tracks : [], 5),
    [sourceMode, tracks],
  );

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = searchInput.trim();
    if (!cleaned) return;
    onSelectArtist(cleaned);
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const hasAudio = Array.from(files).some(
      (f) => f.type.startsWith('audio/') || /\.(mp3|m4a|wav|ogg|opus|flac|aac|webm)$/i.test(f.name),
    );
    if (!hasAudio) {
      setLocalError('กรุณาเลือกไฟล์เสียง (.mp3, .m4a, .wav, .ogg ฯลฯ)');
      e.target.value = '';
      return;
    }
    setLocalError(null);
    onLocalFilesSelected(files);
    e.target.value = '';
  };

  const canPlay = activeTracks.length > 0 && !isLoading;

  return (
    <main className="w-full max-w-3xl mx-auto px-4 pb-10 pt-1 flex flex-col gap-5">
      {/* Hero section */}
      <section className="nb-card p-5 sm:p-6 text-center overflow-hidden">
        <AlbumCollage
          covers={covers}
          artistLabel={displayArtist}
          isLoading={sourceMode === 'online' && isLoading}
        />

        <RetroStripeBar className="my-4" />

        <h1 className="font-display font-extrabold text-3xl sm:text-5xl leading-tight tracking-tight break-words">
          ทายเพลง{' '}
          <span className="inline-block bg-[#FFD43B] px-3 py-0.5 border-[2.5px] border-[#18181B] rounded-[12px] shadow-[3px_3px_0_#18181B]">
            {displayArtist}
          </span>
        </h1>
        <p className="mt-3 text-sm sm:text-base font-medium text-[#3F3F46]">
          ฟังแค่ <strong>0.5 วินาที</strong> แล้วทายชื่อเพลงให้ทัน! ยิ่งทายเร็วยิ่งได้คะแนนสูง
        </p>
      </section>

      {/* Source tabs */}
      <section className="nb-card p-4 sm:p-5 flex flex-col gap-4">
        <div
          className="grid grid-cols-2 gap-2.5"
          role="tablist"
          aria-label="เลือกแหล่งเพลง"
        >
          <button
            type="button"
            role="tab"
            aria-selected={sourceMode === 'online'}
            onClick={() => onChangeSourceMode('online')}
            className={`nb-btn min-h-[48px] px-3 font-display font-bold text-sm sm:text-base flex items-center justify-center gap-2 ${
              sourceMode === 'online' ? 'bg-[#FFD43B] text-[#18181B]' : 'bg-white text-[#52525B]'
            }`}
          >
            <Search className="w-4 h-4 shrink-0" />
            <span>ค้นหาศิลปิน (ออนไลน์)</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={sourceMode === 'local'}
            onClick={() => onChangeSourceMode('local')}
            className={`nb-btn min-h-[48px] px-3 font-display font-bold text-sm sm:text-base flex items-center justify-center gap-2 ${
              sourceMode === 'local' ? 'bg-[#FFD43B] text-[#18181B]' : 'bg-white text-[#52525B]'
            }`}
          >
            <FolderOpen className="w-4 h-4 shrink-0" />
            <span>ไฟล์เพลงในเครื่อง</span>
          </button>
        </div>

        {sourceMode === 'online' ? (
          <div className="flex flex-col gap-3.5">
            <form onSubmit={handleSearchSubmit} className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => onSearchInputChange(e.target.value)}
                  placeholder="พิมพ์ชื่อศิลปิน เช่น Bodyslam, YOASOBI..."
                  aria-label="ค้นหาชื่อศิลปิน"
                  className="nb-input w-full min-h-[48px] px-4 text-base font-medium"
                />
              </div>
              <button
                type="submit"
                disabled={isLoading || !searchInput.trim()}
                className="nb-btn bg-[#18181B] text-[#FFF8E7] min-h-[48px] px-5 font-display font-bold text-base flex items-center justify-center gap-2 shrink-0"
              >
                {isLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Search className="w-4 h-4" />
                )}
                <span>ค้นหา</span>
              </button>
            </form>

            {/* Preset artist chips */}
            <div className="flex flex-wrap gap-2" aria-label="ศิลปินแนะนำ">
              {PRESET_ARTISTS.map((preset) => {
                const isSelected = artistLabel.toLowerCase() === preset.toLowerCase();
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => onSelectArtist(preset)}
                    disabled={isLoading}
                    className={`nb-chip min-h-[44px] px-3.5 text-sm font-semibold ${
                      isSelected
                        ? 'bg-[#E53935] text-[#FFF8E7]'
                        : 'bg-[#FFF8E7] text-[#18181B]'
                    }`}
                  >
                    {preset}
                  </button>
                );
              })}
            </div>

            {/* Status / Error banner */}
            {isLoading && (
              <div className="rounded-[12px] border-2 border-[#18181B] bg-[#FFF8E7] px-4 py-3 flex items-center gap-2.5 text-sm font-semibold">
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                <span>กำลังโหลดรายชื่อเพลงจาก iTunes...</span>
              </div>
            )}

            {!isLoading && errorMessage && (
              <div
                className="rounded-[12px] border-2 border-[#18181B] bg-[#FEE2E2] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                role="alert"
              >
                <div className="flex items-start gap-2 text-sm font-semibold text-[#991B1B]">
                  <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
                  <span>{errorMessage}</span>
                </div>
                <button
                  type="button"
                  onClick={onRetry}
                  className="nb-btn bg-white text-[#18181B] min-h-[44px] px-4 text-sm font-bold flex items-center justify-center gap-1.5 shrink-0"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>ลองใหม่</span>
                </button>
              </div>
            )}

            {!isLoading && !errorMessage && tracks.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] border-2 border-[#18181B] bg-[#DCFCE7] px-4 py-2.5 text-sm font-semibold text-[#14532D]">
                <span className="inline-flex items-center gap-2">
                  <Music className="w-4 h-4 shrink-0" />
                  พร้อมเล่น! โหลดเพลงของ <strong>{artistLabel}</strong> แล้ว{' '}
                  <strong>{tracks.length}</strong> เพลง
                </span>
                <span className="text-xs bg-white border border-[#18181B] rounded-full px-2.5 py-0.5 text-[#18181B]">
                  iTunes Preview 30s
                </span>
              </div>
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            <label className="nb-btn bg-[#FFF8E7] border-dashed min-h-[84px] p-4 flex flex-col items-center justify-center gap-2 text-center cursor-pointer">
              <Upload className="w-6 h-6 text-[#18181B]" />
              <span className="font-display font-bold text-base">
                เลือกไฟล์เพลงในเครื่อง (.mp3, .m4a, .wav)
              </span>
              <span className="text-xs font-medium text-[#52525B]">
                รองรับหลายไฟล์พร้อมกัน — เล่นแบบออฟไลน์ 100% ไม่อัปโหลดขึ้นเซิร์ฟเวอร์
              </span>
              <input
                type="file"
                accept="audio/*"
                multiple
                onChange={handleFileChange}
                className="sr-only"
              />
            </label>

            {localError && (
              <div
                className="rounded-[12px] border-2 border-[#18181B] bg-[#FEE2E2] px-4 py-2.5 text-sm font-semibold text-[#991B1B]"
                role="alert"
              >
                {localError}
              </div>
            )}

            {localTracks.length > 0 && (
              <div className="rounded-[12px] border-2 border-[#18181B] bg-[#DCFCE7] px-4 py-3 flex flex-wrap items-center justify-between gap-2">
                <div className="text-sm font-semibold text-[#14532D] inline-flex items-center gap-2">
                  <Music className="w-4 h-4 shrink-0" />
                  <span>
                    โหลดแล้ว <strong>{localTracks.length}</strong> ไฟล์พร้อมเล่น
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onClearLocalFiles}
                  className="nb-chip bg-white text-[#18181B] min-h-[44px] px-3 text-xs font-bold"
                >
                  ล้างรายการ
                </button>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Round count & Difficulty */}
      <section className="nb-card p-4 sm:p-5 flex flex-col gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display font-extrabold text-xl">จำนวนข้อที่เล่น</h2>
            <p className="text-xs sm:text-sm text-[#52525B]">
              {activeTracks.length > 0 && activeTracks.length < roundCount
                ? `เพลงมี ${activeTracks.length} เพลง ระบบจะเล่นให้ครบตามจำนวนที่มี`
                : 'เลือกจำนวนเพลงต่อรอบ'}
            </p>
          </div>
          <div className="grid grid-cols-3 gap-2 sm:w-auto">
            {ROUND_COUNT_OPTIONS.map((count) => {
              const selected = roundCount === count;
              return (
                <button
                  key={count}
                  type="button"
                  onClick={() => onChangeRoundCount(count)}
                  aria-pressed={selected}
                  className={`nb-btn min-h-[46px] min-w-[68px] px-3 font-display font-bold text-base ${
                    selected
                      ? 'bg-[#FFD43B] text-[#18181B]'
                      : 'bg-white text-[#3F3F46]'
                  }`}
                >
                  {count} ข้อ
                </button>
              );
            })}
          </div>
        </div>

        <hr className="border-t-2 border-[#18181B]/15" />

        <div className="flex flex-col gap-2.5">
          <h2 className="font-display font-extrabold text-xl">เลือกระดับความยากแล้วเริ่มเลย!</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {DIFFICULTY_ORDER.map((diffId) => {
              const meta = DIFFICULTY_META[diffId];
              const best = getBestScoreFor(displayArtist, diffId);
              const poolCount =
                diffId === 'easy'
                  ? Math.min(EASY_TOP_TRACKS_LIMIT, activeTracks.length)
                  : activeTracks.length;

              return (
                <button
                  key={diffId}
                  type="button"
                  disabled={!canPlay}
                  onClick={() => onStartGame(diffId)}
                  data-testid={`start-${diffId}`}
                  className="nb-btn bg-[#18181B] text-[#FFF8E7] p-4 min-h-[112px] flex flex-col justify-between text-left gap-2.5"
                >
                  <div className="flex items-center justify-between gap-2 w-full">
                    <span
                      className="inline-block px-2.5 py-0.5 rounded-full text-xs font-black text-[#18181B] border-2 border-[#18181B]"
                      style={{ backgroundColor: meta.badgeColor }}
                    >
                      {meta.englishLabel}
                    </span>
                    <Play className="w-4 h-4 text-[#FFD43B] fill-[#FFD43B]" />
                  </div>

                  <div>
                    <div className="font-display font-extrabold text-2xl leading-none">
                      โหมด{meta.label}
                    </div>
                    <p className="mt-1.5 text-xs text-[#D4D4D8] leading-snug">
                      {meta.description}
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-1 text-[11px] font-semibold text-[#FFD43B] w-full pt-1 border-t border-white/15">
                    <span>{canPlay ? `${poolCount} เพลง` : 'รอเพลง'}</span>
                    {best ? (
                      <span className="inline-flex items-center gap-1">
                        <Trophy className="w-3 h-3" />
                        สูงสุด {best.bestScore}
                      </span>
                    ) : (
                      <span className="text-[#A1A1AA]">ยังไม่มีสถิติ</span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>
    </main>
  );
}
