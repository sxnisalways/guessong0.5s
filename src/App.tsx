import { useCallback, useEffect, useRef, useState } from 'react';
import { sfx } from './audio/sfx';
import { SlicePlayer } from './audio/slicePlayer';
import { GameplayScreen } from './components/GameplayScreen';
import { HeaderBar } from './components/HeaderBar';
import { HomeScreen } from './components/HomeScreen';
import { LeaderboardModal } from './components/LeaderboardModal';
import { RevealScreen } from './components/RevealScreen';
import { SummaryScreen } from './components/SummaryScreen';
import { DEFAULT_ARTIST, MAX_MIX_ARTISTS } from './constants/gameConfig';
import { fetchMultipleArtistTracks } from './services/itunesApi';
import { buildArtistKey, fetchLeaderboard } from './services/leaderboardService';
import {
  loadHighScores,
  makeHighScoreKey,
  saveHighScore,
} from './storage/highScoreStore';
import type {
  ChallengeParams,
  Difficulty,
  GameRound,
  HighScoreEntry,
  HighScoreSaveResult,
  LeaderboardEntry,
  MixPack,
  RoundCount,
  RoundResult,
  ScreenState,
  SourceMode,
  Track,
} from './types/game';
import { formatArtistsLabel, parseChallengeParams } from './utils/challengeUrl';
import { buildGameRounds } from './utils/gameEngine';
import { generateRandomSeed } from './utils/prng';
import { normalizeLocalFiles } from './utils/trackNormalizer';

export function App() {
  const initialChallenge = useRef<ChallengeParams | null>(
    typeof window !== 'undefined' ? parseChallengeParams(window.location.search) : null,
  ).current;

  const [screen, setScreen] = useState<ScreenState>('home');
  const [sourceMode, setSourceMode] = useState<SourceMode>('online');
  const [selectedArtists, setSelectedArtists] = useState<string[]>(
    initialChallenge ? initialChallenge.artists : [DEFAULT_ARTIST],
  );
  const [searchInput, setSearchInput] = useState<string>('');
  const [noticeMessage, setNoticeMessage] = useState<string | null>(null);
  const [onlineTracks, setOnlineTracks] = useState<Track[]>([]);
  const [localTracks, setLocalTracks] = useState<Track[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [roundCount, setRoundCount] = useState<RoundCount>(
    initialChallenge ? initialChallenge.roundCount : 5,
  );
  const [difficulty, setDifficulty] = useState<Difficulty>(
    initialChallenge ? initialChallenge.difficulty : 'easy',
  );
  const [incomingChallenge, setIncomingChallenge] = useState<ChallengeParams | null>(
    initialChallenge,
  );
  const [currentSeed, setCurrentSeed] = useState<number>(
    initialChallenge ? initialChallenge.seed : generateRandomSeed(),
  );
  const [activeTargetScore, setActiveTargetScore] = useState<number | null>(
    initialChallenge ? initialChallenge.targetScore : null,
  );

  const [rounds, setRounds] = useState<GameRound[]>([]);
  const [currentRoundIdx, setCurrentRoundIdx] = useState<number>(0);
  const [results, setResults] = useState<RoundResult[]>([]);
  const [latestResult, setLatestResult] = useState<RoundResult | null>(null);
  const [highScores, setHighScores] = useState<Record<string, HighScoreEntry>>(() =>
    loadHighScores(),
  );
  const [lastSaveResult, setLastSaveResult] = useState<HighScoreSaveResult | null>(null);
  const [isMuted, setIsMuted] = useState<boolean>(() => sfx.isMuted());

  const [isLeaderboardOpen, setIsLeaderboardOpen] = useState<boolean>(false);
  const [lbFilter, setLbFilter] = useState<{
    artistKey: string;
    difficulty: Difficulty;
    roundCount: RoundCount;
    highlightEntryId: string | null;
  } | null>(null);
  const [leaderboardRefreshNonce, setLeaderboardRefreshNonce] = useState<number>(0);
  const [homeChampion, setHomeChampion] = useState<{
    entry: LeaderboardEntry;
    difficulty: Difficulty;
  } | null>(null);

  const playerRef = useRef<SlicePlayer | null>(null);
  if (!playerRef.current) {
    playerRef.current = new SlicePlayer();
  }

  const localObjectUrlsRef = useRef<string[]>([]);
  const fetchAbortRef = useRef<AbortController | null>(null);
  const noticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showNotice = useCallback((msg: string) => {
    setNoticeMessage(msg);
    if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = setTimeout(() => setNoticeMessage(null), 3200);
  }, []);

  const revokeLocalUrls = useCallback(() => {
    for (const url of localObjectUrlsRef.current) {
      try {
        URL.revokeObjectURL(url);
      } catch {
        // Ignore revoke errors.
      }
    }
    localObjectUrlsRef.current = [];
  }, []);

  const loadArtists = useCallback(async (artists: readonly string[]) => {
    const cleaned = artists.map((a) => a.trim()).filter(Boolean);
    if (cleaned.length === 0) return;

    fetchAbortRef.current?.abort();
    const controller = new AbortController();
    fetchAbortRef.current = controller;

    setSelectedArtists(cleaned);
    setIsLoading(true);
    setErrorMessage(null);

    try {
      const { tracks, failedArtists } = await fetchMultipleArtistTracks(cleaned, {
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;

      if (tracks.length === 0) {
        setOnlineTracks([]);
        setErrorMessage(
          `ไม่พบเพลงที่มีเสียงตัวอย่างสำหรับ "${formatArtistsLabel(cleaned)}" ลองเปลี่ยนชื่อศิลปิน`,
        );
      } else {
        setOnlineTracks(tracks);
        if (failedArtists.length > 0) {
          showNotice(`โหลดบางศิลปินไม่สำเร็จ: ${failedArtists.join(', ')}`);
        }
      }
    } catch (err) {
      if (controller.signal.aborted) return;
      if (err instanceof Error && err.name === 'AbortError') return;
      setOnlineTracks([]);
      setErrorMessage(
        err instanceof Error ? err.message : 'ไม่สามารถโหลดเพลงได้ กรุณาลองใหม่อีกครั้ง',
      );
    } finally {
      if (!controller.signal.aborted) {
        setIsLoading(false);
      }
    }
  }, [showNotice]);

  // Initial artist load (either challenge artists or default Tattoo Colour)
  useEffect(() => {
    void loadArtists(initialChallenge ? initialChallenge.artists : [DEFAULT_ARTIST]);
    return () => {
      fetchAbortRef.current?.abort();
      if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
      revokeLocalUrls();
      playerRef.current?.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleToggleMute = () => {
    const nextMuted = sfx.toggleMute();
    setIsMuted(nextMuted);
    if (!nextMuted) {
      sfx.playClick();
    }
  };

  const handleToggleArtist = (artist: string) => {
    sfx.playClick();
    setSourceMode('online');
    const exists = selectedArtists.some((a) => a.toLowerCase() === artist.toLowerCase());
    if (exists) {
      if (selectedArtists.length <= 1) {
        showNotice('ต้องมีศิลปินอย่างน้อย 1 วงในรายการครับ');
        return;
      }
      const next = selectedArtists.filter((a) => a.toLowerCase() !== artist.toLowerCase());
      void loadArtists(next);
    } else {
      if (selectedArtists.length >= MAX_MIX_ARTISTS) {
        showNotice(`เลือกมิกซ์ได้สูงสุด ${MAX_MIX_ARTISTS} ศิลปินครับ`);
        return;
      }
      void loadArtists([...selectedArtists, artist]);
    }
  };

  const handleAddCustomArtist = (artist: string) => {
    const cleaned = artist.trim();
    if (!cleaned) return;
    sfx.playClick();
    setSourceMode('online');
    const exists = selectedArtists.some((a) => a.toLowerCase() === cleaned.toLowerCase());
    if (exists) {
      setSearchInput('');
      showNotice(`มี "${cleaned}" อยู่ในมิกซ์แล้ว`);
      return;
    }
    if (selectedArtists.length >= MAX_MIX_ARTISTS) {
      showNotice(`เลือกมิกซ์ได้สูงสุด ${MAX_MIX_ARTISTS} ศิลปินครับ ลองเอาวงอื่นออกก่อนนะ`);
      return;
    }
    setSearchInput('');
    void loadArtists([...selectedArtists, cleaned]);
  };

  const handleRemoveArtist = (artist: string) => {
    if (selectedArtists.length <= 1) {
      showNotice('ต้องมีศิลปินอย่างน้อย 1 วงในรายการครับ');
      return;
    }
    sfx.playClick();
    const next = selectedArtists.filter((a) => a.toLowerCase() !== artist.toLowerCase());
    void loadArtists(next);
  };

  const handleKeepOnlyArtist = (artist: string) => {
    sfx.playClick();
    void loadArtists([artist]);
  };

  const handleSelectMixPack = (pack: MixPack) => {
    sfx.playClick();
    setSourceMode('online');
    setSearchInput('');
    void loadArtists(pack.artists.slice(0, MAX_MIX_ARTISTS));
  };

  const handleLocalFilesSelected = (files: FileList) => {
    revokeLocalUrls();
    const fileItems: { name: string; url: string }[] = [];
    for (const file of Array.from(files)) {
      const isAudio =
        file.type.startsWith('audio/') ||
        /\.(mp3|m4a|wav|ogg|opus|flac|aac|webm)$/i.test(file.name);
      if (!isAudio) continue;
      const url = URL.createObjectURL(file);
      localObjectUrlsRef.current.push(url);
      fileItems.push({ name: file.name, url });
    }
    const normalized = normalizeLocalFiles(fileItems);
    setLocalTracks(normalized);
    sfx.playClick();
  };

  const handleClearLocalFiles = () => {
    sfx.playClick();
    revokeLocalUrls();
    setLocalTracks([]);
  };

  const activeTracks = sourceMode === 'online' ? onlineTracks : localTracks;
  const activeArtistLabel =
    sourceMode === 'online' ? formatArtistsLabel(selectedArtists) : 'ไฟล์เพลงในเครื่อง';
  const activeArtistKey = buildArtistKey(selectedArtists);
  const isMixMode = sourceMode === 'online' && selectedArtists.length > 1;

  // Load #1 champion pill for the currently active artist/mix + difficulty + round count
  useEffect(() => {
    if (screen !== 'home' || sourceMode !== 'online' || !activeArtistKey) {
      setHomeChampion(null);
      return;
    }
    let cancelled = false;
    void fetchLeaderboard({
      artistKey: activeArtistKey,
      diff: difficulty,
      rounds: roundCount,
      limit: 1,
    }).then((res) => {
      if (cancelled) return;
      const top = res.entries[0];
      setHomeChampion(top ? { entry: top, difficulty } : null);
    });
    return () => {
      cancelled = true;
    };
  }, [screen, sourceMode, activeArtistKey, difficulty, roundCount, leaderboardRefreshNonce]);

  const handleOpenLeaderboard = useCallback(
    (opts?: {
      artistKey: string;
      difficulty: Difficulty;
      roundCount: RoundCount;
      highlightEntryId?: string | null;
    }) => {
      sfx.playClick();
      if (opts) {
        setLbFilter({
          artistKey: opts.artistKey,
          difficulty: opts.difficulty,
          roundCount: opts.roundCount,
          highlightEntryId: opts.highlightEntryId ?? null,
        });
      } else {
        setLbFilter({
          artistKey: activeArtistKey,
          difficulty,
          roundCount,
          highlightEntryId: null,
        });
      }
      setIsLeaderboardOpen(true);
    },
    [activeArtistKey, difficulty, roundCount],
  );

  const getBestScoreFor = useCallback(
    (artist: string, diff: Difficulty): HighScoreEntry | null => {
      const key = makeHighScoreKey(artist, diff);
      return highScores[key] ?? null;
    },
    [highScores],
  );

  const startGameInternal = (
    selectedDifficulty: Difficulty,
    selectedRoundCount: RoundCount,
    seed: number,
    target: number | null,
  ) => {
    if (activeTracks.length === 0) return;
    sfx.playClick();
    playerRef.current?.stop();

    const builtRounds = buildGameRounds(
      activeTracks,
      selectedDifficulty,
      selectedRoundCount,
      seed,
    );
    if (builtRounds.length === 0) return;

    setDifficulty(selectedDifficulty);
    setRoundCount(selectedRoundCount);
    setCurrentSeed(seed);
    setActiveTargetScore(target);
    setRounds(builtRounds);
    setCurrentRoundIdx(0);
    setResults([]);
    setLatestResult(null);
    setLastSaveResult(null);
    setScreen('playing');
  };

  const handleStartGame = (selectedDifficulty: Difficulty) => {
    const newSeed = generateRandomSeed();
    startGameInternal(selectedDifficulty, roundCount, newSeed, null);
  };

  const handleAcceptChallenge = () => {
    if (!incomingChallenge) return;
    startGameInternal(
      incomingChallenge.difficulty,
      incomingChallenge.roundCount,
      incomingChallenge.seed,
      incomingChallenge.targetScore,
    );
  };

  const handleDismissChallenge = () => {
    sfx.playClick();
    setIncomingChallenge(null);
    setActiveTargetScore(null);
  };

  const handleRoundComplete = (params: {
    usedSec: number;
    score: number;
    skipped: boolean;
    wrongGuesses: string[];
  }) => {
    const currentRound = rounds[currentRoundIdx];
    if (!currentRound) return;

    const roundResult: RoundResult = {
      roundNumber: currentRound.roundNumber,
      track: currentRound.track,
      startOffsetSec: currentRound.startOffsetSec,
      usedSec: params.usedSec,
      score: params.score,
      skipped: params.skipped,
      wrongGuesses: params.wrongGuesses,
    };

    setResults((prev) => [...prev, roundResult]);
    setLatestResult(roundResult);
    setScreen('reveal');
  };

  const handleNextAfterReveal = () => {
    playerRef.current?.stop();
    const isLast = currentRoundIdx + 1 >= rounds.length;
    if (!isLast) {
      setCurrentRoundIdx((prev) => prev + 1);
      setLatestResult(null);
      setScreen('playing');
      return;
    }

    const totalScore = results.reduce((sum, r) => sum + r.score, 0);
    const saved = saveHighScore({
      artistLabel: activeArtistLabel,
      difficulty,
      score: totalScore,
      roundCount: results.length,
    });
    setLastSaveResult(saved);
    setHighScores(loadHighScores());
    setScreen('summary');
  };

  const handleGoHome = () => {
    sfx.playClick();
    playerRef.current?.stop();
    setScreen('home');
  };

  const currentRound = rounds[currentRoundIdx];
  const runningScore = results.reduce((sum, r) => sum + r.score, 0);

  return (
    <div className="min-h-screen w-full nb-bg-dots overflow-x-hidden flex flex-col">
      <HeaderBar
        isMuted={isMuted}
        onToggleMute={handleToggleMute}
        showHomeButton={screen !== 'home'}
        onGoHome={handleGoHome}
        onOpenLeaderboard={() => handleOpenLeaderboard()}
      />

      <div className="flex-1 w-full">
        {screen === 'home' && (
          <HomeScreen
            sourceMode={sourceMode}
            onChangeSourceMode={(mode) => {
              sfx.playClick();
              setSourceMode(mode);
            }}
            selectedArtists={selectedArtists}
            searchInput={searchInput}
            onSearchInputChange={setSearchInput}
            onToggleArtist={handleToggleArtist}
            onAddCustomArtist={handleAddCustomArtist}
            onRemoveArtist={handleRemoveArtist}
            onKeepOnlyArtist={handleKeepOnlyArtist}
            onSelectMixPack={handleSelectMixPack}
            noticeMessage={noticeMessage}
            tracks={onlineTracks}
            localTracks={localTracks}
            isLoading={isLoading}
            errorMessage={errorMessage}
            onRetry={() => void loadArtists(selectedArtists)}
            onLocalFilesSelected={handleLocalFilesSelected}
            onClearLocalFiles={handleClearLocalFiles}
            roundCount={roundCount}
            onChangeRoundCount={(count) => {
              sfx.playClick();
              setRoundCount(count);
            }}
            getBestScoreFor={getBestScoreFor}
            onStartGame={handleStartGame}
            incomingChallenge={incomingChallenge}
            onAcceptChallenge={handleAcceptChallenge}
            onDismissChallenge={handleDismissChallenge}
            homeChampion={homeChampion}
            onOpenLeaderboard={() => handleOpenLeaderboard()}
          />
        )}

        {screen === 'playing' && currentRound && playerRef.current && (
          <GameplayScreen
            key={`${currentRound.roundNumber}-${currentRound.track.id}`}
            artistLabel={activeArtistLabel}
            isMixMode={isMixMode}
            difficulty={difficulty}
            round={currentRound}
            totalRounds={rounds.length}
            currentScore={runningScore}
            allTracks={activeTracks}
            player={playerRef.current}
            onRoundComplete={handleRoundComplete}
          />
        )}

        {screen === 'reveal' && latestResult && playerRef.current && (
          <RevealScreen
            key={`reveal-${latestResult.roundNumber}-${latestResult.track.id}`}
            result={latestResult}
            totalRounds={rounds.length}
            player={playerRef.current}
            onNext={handleNextAfterReveal}
          />
        )}

        {screen === 'summary' && (
          <SummaryScreen
            artistLabel={activeArtistLabel}
            artistKey={activeArtistKey}
            selectedArtists={selectedArtists}
            sourceMode={sourceMode}
            isMixMode={isMixMode}
            difficulty={difficulty}
            roundCountSetting={roundCount}
            seed={currentSeed}
            targetScore={activeTargetScore}
            results={results}
            highScoreResult={lastSaveResult}
            onReplay={() =>
              startGameInternal(difficulty, roundCount, currentSeed, activeTargetScore)
            }
            onChangeArtist={handleGoHome}
            onScoreSubmitted={() => setLeaderboardRefreshNonce((n) => n + 1)}
            onOpenLeaderboard={(opts) => handleOpenLeaderboard(opts)}
          />
        )}
      </div>

      {isLeaderboardOpen && (
        <LeaderboardModal
          isOpen={isLeaderboardOpen}
          onClose={() => setIsLeaderboardOpen(false)}
          initialArtistKey={lbFilter?.artistKey ?? activeArtistKey}
          initialDifficulty={lbFilter?.difficulty ?? difficulty}
          initialRoundCount={lbFilter?.roundCount ?? roundCount}
          highlightEntryId={lbFilter?.highlightEntryId ?? null}
          refreshNonce={leaderboardRefreshNonce}
        />
      )}

      <footer className="w-full max-w-3xl mx-auto px-4 pb-6 pt-2 text-center text-xs font-medium text-[#71717A]">
        ทายเพลง 0.5 วิ (GuessSong 0.5s) • ข้อมูลตัวอย่างเพลง 30 วินาทีจาก Apple iTunes Search API
      </footer>
    </div>
  );
}

export default App;
