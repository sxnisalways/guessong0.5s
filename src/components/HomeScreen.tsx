import { useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertTriangle,
  FolderInput,
  FolderOpen,
  Loader2,
  Music,
  Play,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Swords,
  Trophy,
  Upload,
  X,
} from 'lucide-react';
import {
  DIFFICULTY_META,
  DIFFICULTY_ORDER,
  EASY_TOP_TRACKS_LIMIT,
  formatRoundCountLabel,
  MAX_MIX_ARTISTS,
  MIX_PACKS,
  PRESET_ARTISTS,
  ROUND_COUNT_OPTIONS,
} from '../constants/gameConfig';
import type {
  ChallengeParams,
  Difficulty,
  HighScoreEntry,
  LeaderboardEntry,
  MixPack,
  RoundCount,
  SourceMode,
  Track,
} from '../types/game';
import { formatArtistsLabel } from '../utils/challengeUrl';
import { getUniqueAlbumArtworks } from '../utils/gameEngine';
import { AlbumCollage } from './AlbumCollage';
import { RetroStripeBar } from './RetroStripeBar';

interface HomeScreenProps {
  sourceMode: SourceMode;
  onChangeSourceMode: (mode: SourceMode) => void;
  selectedArtists: readonly string[];
  searchInput: string;
  onSearchInputChange: (value: string) => void;
  onToggleArtist: (artist: string) => void;
  onAddCustomArtist: (artist: string) => void;
  onRemoveArtist: (artist: string) => void;
  onKeepOnlyArtist: (artist: string) => void;
  onSelectMixPack: (pack: MixPack) => void;
  noticeMessage: string | null;
  tracks: readonly Track[];
  localTracks: readonly Track[];
  isLoading: boolean;
  errorMessage: string | null;
  onRetry: () => void;
  onLocalFilesSelected: (files: FileList) => void;
  onClearLocalFiles: () => void;
  roundCount: RoundCount;
  onChangeRoundCount: (count: RoundCount) => void;
  getBestScoreFor: (artist: string, difficulty: Difficulty) => HighScoreEntry | null;
  onStartGame: (difficulty: Difficulty) => void;
  incomingChallenge: ChallengeParams | null;
  onAcceptChallenge: () => void;
  onDismissChallenge: () => void;
  homeChampion?: { entry: LeaderboardEntry; difficulty: Difficulty } | null;
  onOpenLeaderboard?: () => void;
}

export function HomeScreen({
  sourceMode,
  onChangeSourceMode,
  selectedArtists,
  searchInput,
  onSearchInputChange,
  onToggleArtist,
  onAddCustomArtist,
  onRemoveArtist,
  onKeepOnlyArtist,
  onSelectMixPack,
  noticeMessage,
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
  incomingChallenge,
  onAcceptChallenge,
  onDismissChallenge,
  homeChampion = null,
  onOpenLeaderboard,
}: HomeScreenProps) {
  const [localError, setLocalError] = useState<string | null>(null);

  const activeTracks = sourceMode === 'online' ? tracks : localTracks;
  const displayArtist =
    sourceMode === 'online' ? formatArtistsLabel(selectedArtists) : 'ไฟล์เพลงในเครื่อง';

  const covers = useMemo(
    () => getUniqueAlbumArtworks(sourceMode === 'online' ? tracks : [], 5),
    [sourceMode, tracks],
  );

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = searchInput.trim();
    if (!cleaned) return;
    onAddCustomArtist(cleaned);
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
  const isSelectedArtist = (name: string) =>
    selectedArtists.some((a) => a.toLowerCase() === name.toLowerCase());

  return (
    <main className="w-full max-w-3xl mx-auto px-4 pb-10 pt-1 flex flex-col gap-5">
      {/* Incoming Friend Challenge Banner */}
      {incomingChallenge && (
        <section
          data-testid="challenge-banner"
          className="nb-card bg-[#FFD43B] p-4 sm:p-5 flex flex-col gap-3"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <div className="w-11 h-11 rounded-[12px] bg-[#E53935] border-2 border-[#18181B] shadow-[2px_2px_0_#18181B] flex items-center justify-center shrink-0">
                <Swords className="w-6 h-6 text-[#FFF8E7]" />
              </div>
              <div className="min-w-0">
                <h2 className="font-display font-extrabold text-lg sm:text-xl leading-tight text-[#18181B]">
                  {incomingChallenge.targetScore !== null
                    ? `เพื่อนท้าดวล! ทำไว้ ${incomingChallenge.targetScore} คะแนน`
                    : 'เพื่อนส่งคำท้าดวลมาให้คุณ!'}
                </h2>
                <p className="text-xs sm:text-sm font-semibold text-[#18181B]/85 mt-0.5 break-words">
                  กดเริ่มเพื่อเล่นโจทย์ชุดเดียวกันเป๊ะ • {formatArtistsLabel(incomingChallenge.artists)} • โหมด
                  {DIFFICULTY_META[incomingChallenge.difficulty].label} •{' '}
                  {formatRoundCountLabel(incomingChallenge.roundCount)}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onDismissChallenge}
              aria-label="ปิดคำท้าดวล"
              className="nb-chip bg-white min-h-[44px] min-w-[44px] flex items-center justify-center shrink-0"
            >
              <X className="w-4 h-4 text-[#18181B]" />
            </button>
          </div>

          <button
            type="button"
            disabled={!canPlay}
            onClick={onAcceptChallenge}
            data-testid="accept-challenge-btn"
            className="nb-btn bg-[#18181B] text-[#FFF8E7] min-h-[48px] w-full px-5 font-display font-extrabold text-base sm:text-lg flex items-center justify-center gap-2"
          >
            <Swords className="w-5 h-5 text-[#FFD43B]" />
            <span>{isLoading ? 'กำลังโหลดโจทย์คำท้า...' : 'รับคำท้าเลย!'}</span>
          </button>
        </section>
      )}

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
          ฟังแค่ <strong>0.5 วินาที</strong> แล้วทายชื่อเพลงให้ทัน! รวมศิลปินได้สูงสุด {MAX_MIX_ARTISTS} วง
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
            {/* Search & Add Artist */}
            <form onSubmit={handleSearchSubmit} className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => onSearchInputChange(e.target.value)}
                  placeholder="พิมพ์ชื่อศิลปินเพื่อเพิ่มเข้ามิกซ์..."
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
                  <Plus className="w-4 h-4" />
                )}
                <span>เพิ่มศิลปิน</span>
              </button>
            </form>

            {/* Active selected artists pills */}
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2 text-xs font-bold text-[#52525B]">
                <span>
                  ศิลปินที่เลือก ({selectedArtists.length}/{MAX_MIX_ARTISTS})
                </span>
                {selectedArtists.length > 1 && (
                  <button
                    type="button"
                    onClick={() => onKeepOnlyArtist(selectedArtists[0])}
                    className="nb-chip bg-white text-[#18181B] min-h-[44px] px-3 text-xs font-bold"
                  >
                    ล้างเหลือวงนี้ ({selectedArtists[0]})
                  </button>
                )}
              </div>

              <div className="flex flex-wrap gap-2" data-testid="selected-artists">
                {selectedArtists.map((artist) => (
                  <span
                    key={artist}
                    className="inline-flex items-center gap-1 rounded-full bg-[#FFD43B] border-2 border-[#18181B] shadow-[2px_2px_0_#18181B] pl-3.5 pr-1 min-h-[44px] text-sm font-bold text-[#18181B]"
                  >
                    <span>{artist}</span>
                    {selectedArtists.length > 1 && (
                      <button
                        type="button"
                        onClick={() => onRemoveArtist(artist)}
                        aria-label={`เอา ${artist} ออก`}
                        className="inline-flex items-center justify-center w-11 h-11 rounded-full hover:bg-black/10 cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </span>
                ))}
              </div>
            </div>

            {noticeMessage && (
              <div
                role="status"
                className="rounded-[12px] border-2 border-[#18181B] bg-[#FEF3C7] px-4 py-2 text-xs sm:text-sm font-bold text-[#92400E]"
              >
                {noticeMessage}
              </div>
            )}

            {/* One-tap Mix Packs */}
            <div className="flex flex-col gap-2">
              <span className="text-xs font-bold text-[#52525B] inline-flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5" />
                แพ็กมิกซ์แนะนำ (กดครั้งเดียว)
              </span>
              <div className="flex flex-wrap gap-2" data-testid="mix-packs">
                {MIX_PACKS.map((pack) => (
                  <button
                    key={pack.id}
                    type="button"
                    disabled={isLoading}
                    onClick={() => onSelectMixPack(pack)}
                    data-testid={`mix-pack-${pack.id}`}
                    className="nb-btn min-h-[44px] px-3.5 text-sm font-display font-bold text-[#18181B] flex items-center gap-1.5"
                    style={{ backgroundColor: pack.color }}
                  >
                    <span>{pack.emoji}</span>
                    <span>{pack.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Preset artist toggle chips */}
            <div className="flex flex-col gap-2">
              <span className="text-xs font-bold text-[#52525B]">
                แตะเพื่อเพิ่ม / ถอดศิลปินในมิกซ์
              </span>
              <div className="flex flex-wrap gap-2" aria-label="ศิลปินแนะนำ">
                {PRESET_ARTISTS.map((preset) => {
                  const selected = isSelectedArtist(preset);
                  return (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => onToggleArtist(preset)}
                      disabled={isLoading}
                      aria-pressed={selected}
                      className={`nb-chip min-h-[44px] px-3.5 text-sm font-semibold ${
                        selected
                          ? 'bg-[#E53935] text-[#FFF8E7]'
                          : 'bg-[#FFF8E7] text-[#18181B]'
                      }`}
                    >
                      {preset}
                    </button>
                  );
                })}
              </div>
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
                  พร้อมเล่น! โหลดเพลงของ <strong>{displayArtist}</strong> แล้ว{' '}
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
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="nb-btn bg-[#FFF8E7] border-dashed min-h-[84px] p-4 flex flex-col items-center justify-center gap-1.5 text-center cursor-pointer">
                <Upload className="w-6 h-6 text-[#18181B]" />
                <span className="font-display font-bold text-base">เลือกไฟล์เพลง</span>
                <span className="text-xs font-medium text-[#52525B]">
                  .mp3, .m4a, .wav, .ogg (หลายไฟล์)
                </span>
                <input
                  type="file"
                  accept="audio/*"
                  multiple
                  onChange={handleFileChange}
                  className="sr-only"
                />
              </label>

              <label className="nb-btn bg-[#FFF8E7] border-dashed min-h-[84px] p-4 flex flex-col items-center justify-center gap-1.5 text-center cursor-pointer">
                <FolderInput className="w-6 h-6 text-[#18181B]" />
                <span className="font-display font-bold text-base">เลือกทั้งโฟลเดอร์</span>
                <span className="text-xs font-medium text-[#52525B]">
                  โหลดเพลงทั้งโฟลเดอร์ในคลิกเดียว
                </span>
                <input
                  type="file"
                  accept="audio/*"
                  multiple
                  onChange={handleFileChange}
                  {...({ webkitdirectory: '', directory: '' } as Record<string, string>)}
                  className="sr-only"
                />
              </label>
            </div>

            <p className="text-xs font-medium text-center text-[#52525B]">
              เล่นแบบออฟไลน์ 100% ไม่อัปโหลดขึ้นเซิร์ฟเวอร์ • โหมดยากจะสุ่มช่วง 5%–80% ของเพลงเต็ม
            </p>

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
        <div className="flex flex-col gap-3">
          <div>
            <h2 className="font-display font-extrabold text-xl">จำนวนข้อที่เล่น</h2>
            <p className="text-xs sm:text-sm text-[#52525B]">
              {roundCount === 'all'
                ? 'เล่นครบทุกเพลงในโหมดความยากที่เลือก'
                : activeTracks.length > 0 && activeTracks.length < roundCount
                  ? `เพลงมี ${activeTracks.length} เพลง ระบบจะเล่นให้ครบตามจำนวนที่มี`
                  : 'เลือกจำนวนเพลงต่อรอบ'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {ROUND_COUNT_OPTIONS.map((count) => {
              const selected = roundCount === count;
              const label = formatRoundCountLabel(count);
              return (
                <button
                  key={String(count)}
                  type="button"
                  onClick={() => onChangeRoundCount(count)}
                  aria-pressed={selected}
                  data-testid={`round-count-${count}`}
                  className={`nb-btn min-h-[46px] min-w-[74px] px-3.5 font-display font-bold text-sm sm:text-base ${
                    selected
                      ? 'bg-[#FFD43B] text-[#18181B]'
                      : 'bg-white text-[#3F3F46]'
                  }`}
                >
                  {label}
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

          {sourceMode === 'online' && homeChampion && (
            <button
              type="button"
              onClick={() => onOpenLeaderboard?.()}
              data-testid="home-champion-pill"
              className="nb-btn bg-[#FFF8E7] text-[#18181B] min-h-[44px] w-full px-4 py-2 text-sm font-bold flex items-center justify-center gap-1.5 mt-1"
            >
              <span aria-hidden="true">👑</span>
              <span className="truncate">
                #1 {homeChampion.entry.nickname} · {homeChampion.entry.score}/
                {homeChampion.entry.maxScore}
              </span>
            </button>
          )}
        </div>
      </section>
    </main>
  );
}
