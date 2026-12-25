import { useCallback, useEffect, useRef, useState } from 'react';
import { sfx } from './audio/sfx';
import { SlicePlayer } from './audio/slicePlayer';
import { GameplayScreen } from './components/GameplayScreen';
import { HeaderBar } from './components/HeaderBar';
import { HomeScreen } from './components/HomeScreen';
import { RevealScreen } from './components/RevealScreen';
import { SummaryScreen } from './components/SummaryScreen';
import { DEFAULT_ARTIST } from './constants/gameConfig';
import { fetchArtistTracks } from './services/itunesApi';
import {
  loadHighScores,
  makeHighScoreKey,
  saveHighScore,
} from './storage/highScoreStore';
import type {
  Difficulty,
  GameRound,
  HighScoreEntry,
  HighScoreSaveResult,
  RoundCount,
  RoundResult,
  ScreenState,
  SourceMode,
  Track,
} from './types/game';
import { buildGameRounds } from './utils/gameEngine';
import { normalizeLocalFiles } from './utils/trackNormalizer';

export function App() {
  const [screen, setScreen] = useState<ScreenState>('home');
  const [sourceMode, setSourceMode] = useState<SourceMode>('online');
  const [artistLabel, setArtistLabel] = useState<string>(DEFAULT_ARTIST);
  const [searchInput, setSearchInput] = useState<string>(DEFAULT_ARTIST);
  const [onlineTracks, setOnlineTracks] = useState<Track[]>([]);
  const [localTracks, setLocalTracks] = useState<Track[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [roundCount, setRoundCount] = useState<RoundCount>(5);
  const [difficulty, setDifficulty] = useState<Difficulty>('easy');
  const [rounds, setRounds] = useState<GameRound[]>([]);
  const [currentRoundIdx, setCurrentRoundIdx] = useState<number>(0);
  const [results, setResults] = useState<RoundResult[]>([]);
  const [latestResult, setLatestResult] = useState<RoundResult | null>(null);
  const [highScores, setHighScores] = useState<Record<string, HighScoreEntry>>(() =>
    loadHighScores(),
  );
  const [lastSaveResult, setLastSaveResult] = useState<HighScoreSaveResult | null>(null);
  const [isMuted, setIsMuted] = useState<boolean>(() => sfx.isMuted());

  const playerRef = useRef<SlicePlayer | null>(null);
  if (!playerRef.current) {
    playerRef.current = new SlicePlayer();
  }

  const localObjectUrlsRef = useRef<string[]>([]);
  const fetchAbortRef = useRef<AbortController | null>(null);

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

  const loadArtist = useCallback(async (query: string) => {
    const cleaned = query.trim();
    if (!cleaned) return;

    fetchAbortRef.current?.abort();
    const controller = new AbortController();
    fetchAbortRef.current = controller;

    setArtistLabel(cleaned);
    setSearchInput(cleaned);
    setIsLoading(true);
    setErrorMessage(null);

    try {
      const tracks = await fetchArtistTracks(cleaned, { signal: controller.signal });
      if (controller.signal.aborted) return;
      if (tracks.length === 0) {
        setOnlineTracks([]);
        setErrorMessage(`ไม่พบเพลงที่มีเสียงตัวอย่างสำหรับ "${cleaned}" ลองเปลี่ยนชื่อศิลปิน`);
      } else {
        setOnlineTracks(tracks);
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
  }, []);

  // Load Tattoo Colour by default on Home screen
  useEffect(() => {
    void loadArtist(DEFAULT_ARTIST);
    return () => {
      fetchAbortRef.current?.abort();
      revokeLocalUrls();
      playerRef.current?.dispose();
    };
  }, [loadArtist, revokeLocalUrls]);

  const handleToggleMute = () => {
    const nextMuted = sfx.toggleMute();
    setIsMuted(nextMuted);
    if (!nextMuted) {
      sfx.playClick();
    }
  };

  const handleSelectArtist = (artist: string) => {
    sfx.playClick();
    setSourceMode('online');
    void loadArtist(artist);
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
  const activeArtistLabel = sourceMode === 'online' ? artistLabel : 'ไฟล์เพลงในเครื่อง';

  const getBestScoreFor = useCallback(
    (artist: string, diff: Difficulty): HighScoreEntry | null => {
      const key = makeHighScoreKey(artist, diff);
      return highScores[key] ?? null;
    },
    [highScores],
  );

  const handleStartGame = (selectedDifficulty: Difficulty) => {
    if (activeTracks.length === 0) return;
    sfx.playClick();
    playerRef.current?.stop();

    const builtRounds = buildGameRounds(activeTracks, selectedDifficulty, roundCount);
    if (builtRounds.length === 0) return;

    setDifficulty(selectedDifficulty);
    setRounds(builtRounds);
    setCurrentRoundIdx(0);
    setResults([]);
    setLatestResult(null);
    setLastSaveResult(null);
    setScreen('playing');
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
      />

      <div className="flex-1 w-full">
        {screen === 'home' && (
          <HomeScreen
            sourceMode={sourceMode}
            onChangeSourceMode={(mode) => {
              sfx.playClick();
              setSourceMode(mode);
            }}
            artistLabel={artistLabel}
            searchInput={searchInput}
            onSearchInputChange={setSearchInput}
            onSelectArtist={handleSelectArtist}
            tracks={onlineTracks}
            localTracks={localTracks}
            isLoading={isLoading}
            errorMessage={errorMessage}
            onRetry={() => void loadArtist(artistLabel)}
            onLocalFilesSelected={handleLocalFilesSelected}
            onClearLocalFiles={handleClearLocalFiles}
            roundCount={roundCount}
            onChangeRoundCount={(count) => {
              sfx.playClick();
              setRoundCount(count);
            }}
            highScores={highScores}
            getBestScoreFor={getBestScoreFor}
            onStartGame={handleStartGame}
          />
        )}

        {screen === 'playing' && currentRound && playerRef.current && (
          <GameplayScreen
            key={`${currentRound.roundNumber}-${currentRound.track.id}`}
            artistLabel={activeArtistLabel}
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
            difficulty={difficulty}
            results={results}
            highScoreResult={lastSaveResult}
            onReplay={() => handleStartGame(difficulty)}
            onChangeArtist={handleGoHome}
          />
        )}
      </div>

      <footer className="w-full max-w-3xl mx-auto px-4 pb-6 pt-2 text-center text-xs font-medium text-[#71717A]">
        ทายเพลง 0.5 วิ (GuessSong 0.5s) • ข้อมูลตัวอย่างเพลง 30 วินาทีจาก Apple iTunes Search API
      </footer>
    </div>
  );
}

export default App;
