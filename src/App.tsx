import { useCallback, useEffect, useRef, useState } from 'react';
import { Maximize2, RotateCw } from 'lucide-react';
import { soundEngine } from './audio/soundEngine';
import { GameHud } from './components/GameHud';
import {
  GameOverModal,
  LoadingOverlay,
  MultiplayerArchModal,
  PauseModal,
  TechInfoModal,
} from './components/ModalOverlays';
import { MotionSettingsModal } from './components/MotionSettingsModal';
import { TitleScreen } from './components/TitleScreen';
import { ArLaserGameEngine } from './game/arEngine';
import {
  DifficultyLevel,
  GameMode,
  GamePhase,
  HudSnapshot,
  MotionSettings,
} from './types/game';

const INITIAL_HUD: HudSnapshot = {
  health: 100,
  maxHealth: 100,
  ammo: 12,
  maxAmmo: 12,
  isReloading: false,
  reloadProgress: 1,
  specialCharge: 50,
  specialReady: false,
  score: 0,
  highScore: 0,
  wave: 1,
  enemiesRemainingInWave: 0,
  activeEnemyCount: 0,
  combo: 1,
  shotsFired: 0,
  shotsHit: 0,
  kills: 0,
  targetLocked: false,
  lockedEnemyType: null,
  lockedEnemyHpRatio: 1,
  gameMode: 'drone-invasion',
  arMode: 'holo-arena',
  xrHitTestActive: false,
  webXrSupported: false,
  cameraActive: false,
  motionEnabled: true,
  motionPermissionState: 'unknown',
  hasLiveSensorData: false,
  gyroAvailable: false,
  mobileTestMode: false,
  isLandscape: true,
  isFullscreen: false,
  practiceTargetTimeSec: 0,
  waveBannerText: null,
  hitMarkerTimer: 0,
  damageFlashTimer: 0,
  specialFlashTimer: 0,
  threatIndicators: [],
};

const DEFAULT_MOTION_SETTINGS: MotionSettings = {
  enabled: true,
  sensitivity: 1.05,
  smoothing: 0.35,
  invertY: false,
  handedness: 'two-handed',
};

export default function App() {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const mountRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<ArLaserGameEngine | null>(null);

  const [phase, setPhase] = useState<GamePhase>('title');
  const [gameMode, setGameMode] = useState<GameMode>('drone-invasion');
  const [difficulty, setDifficulty] = useState<DifficultyLevel>('vanguard');
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [motionSettings, setMotionSettings] =
    useState<MotionSettings>(DEFAULT_MOTION_SETTINGS);
  const [isMuted, setIsMuted] = useState<boolean>(() => soundEngine.isMuted());
  const [soundVolume, setSoundVolume] = useState<number>(() => soundEngine.getVolume());
  const [isLoadingAr, setIsLoadingAr] = useState(false);
  const [showTechInfo, setShowTechInfo] = useState(false);
  const [showMotionSettings, setShowMotionSettings] = useState(false);
  const [showMultiplayer, setShowMultiplayer] = useState(false);

  // Mobile Test Mode UI state
  const [testYawDeg, setTestYawDeg] = useState(0);
  const [testPitchDeg, setTestPitchDeg] = useState(0);
  const [testAutoSweep, setTestAutoSweep] = useState(false);

  useEffect(() => {
    const mountEl = mountRef.current;
    const videoEl = videoRef.current;
    if (!mountEl || !videoEl) return;

    const engine = new ArLaserGameEngine(
      mountEl,
      videoEl,
      (snapshot) => setHud(snapshot),
      (nextPhase) => setPhase(nextPhase)
    );
    engineRef.current = engine;
    setMotionSettings(engine.motion.getSettings());

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Prevent accidental pinch-zoom & pull-to-refresh scrolling on mobile browsers
  useEffect(() => {
    const preventGesture = (e: Event) => e.preventDefault();
    const preventTouchMove = (e: TouchEvent) => {
      // Allow scrolling inside open modal dialogs only
      const target = e.target as HTMLElement | null;
      if (target && target.closest('.overflow-y-auto')) return;
      if (e.touches.length > 1 || phase === 'playing') {
        e.preventDefault();
      }
    };
    document.addEventListener('gesturestart', preventGesture);
    document.addEventListener('gesturechange', preventGesture);
    document.addEventListener('touchmove', preventTouchMove, { passive: false });
    return () => {
      document.removeEventListener('gesturestart', preventGesture);
      document.removeEventListener('gesturechange', preventGesture);
      document.removeEventListener('touchmove', preventTouchMove);
    };
  }, [phase]);

  // Enforce landscape-only gameplay: auto-pause if rotated back to portrait mid-combat
  useEffect(() => {
    if (phase === 'playing' && !hud.isLandscape) {
      engineRef.current?.pauseGame();
    }
  }, [phase, hud.isLandscape]);

  const handleSelectGameMode = useCallback((mode: GameMode) => {
    setGameMode(mode);
    engineRef.current?.setGameMode(mode);
  }, []);

  const handleSelectDifficulty = useCallback((diff: DifficultyLevel) => {
    setDifficulty(diff);
    engineRef.current?.setDifficulty(diff);
  }, []);

  const requestLandscapeFullscreen = useCallback(async () => {
    const el = rootRef.current;
    if (!el) return;
    try {
      if (!document.fullscreenElement && el.requestFullscreen) {
        await el.requestFullscreen();
      }
      const orient = screen.orientation as unknown as {
        lock?: (mode: string) => Promise<void>;
      };
      if (orient?.lock) {
        await orient.lock('landscape').catch(() => {});
      }
    } catch {
      // Fullscreen/orientation lock optional on desktop or restricted WebViews
    }
  }, []);

  const handleToggleFullscreenLandscape = useCallback(async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
        screen.orientation?.unlock?.();
      } else {
        await requestLandscapeFullscreen();
      }
    } catch {
      // ignore unsupported fullscreen requests
    }
  }, [requestLandscapeFullscreen]);

  const handleStartCameraMission = useCallback(async () => {
    const engine = engineRef.current;
    if (!engine) return;
    soundEngine.unlock();
    void requestLandscapeFullscreen();
    setIsLoadingAr(true);
    try {
      // Request iOS/Mobile motion sensor permissions inside direct user tap gesture
      await engine.tryEnableGyro();
      await engine.tryActivateCameraAr(true, overlayRef.current);
      setMotionSettings(engine.motion.getSettings());
    } finally {
      setIsLoadingAr(false);
      engine.startNewGame(difficulty, gameMode);
    }
  }, [difficulty, gameMode, requestLandscapeFullscreen]);

  const handleStartHoloMission = useCallback(async () => {
    const engine = engineRef.current;
    if (!engine) return;
    soundEngine.unlock();
    void requestLandscapeFullscreen();
    await engine.tryEnableGyro();
    setMotionSettings(engine.motion.getSettings());
    engine.switchToHoloArena();
    engine.startNewGame(difficulty, gameMode);
  }, [difficulty, gameMode, requestLandscapeFullscreen]);

  // Enter / Space shortcut on Title Screen
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        phase === 'title' &&
        !showTechInfo &&
        !showMotionSettings &&
        !showMultiplayer &&
        (e.code === 'Enter' || e.code === 'Space')
      ) {
        e.preventDefault();
        handleStartCameraMission();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase, showTechInfo, showMotionSettings, showMultiplayer, handleStartCameraMission]);

  const handleToggleMute = useCallback(() => {
    soundEngine.unlock();
    const muted = soundEngine.toggleMute();
    setIsMuted(muted);
  }, []);

  const handleSoundVolumeChange = useCallback((volume: number) => {
    soundEngine.unlock();
    soundEngine.setVolume(volume);
    setSoundVolume(soundEngine.getVolume());
    setIsMuted(soundEngine.isMuted());
  }, []);

  const handleToggleArMode = useCallback(async () => {
    const engine = engineRef.current;
    if (!engine) return;
    if (hud.arMode === 'holo-arena') {
      setIsLoadingAr(true);
      await engine.tryActivateCameraAr(false, overlayRef.current);
      setIsLoadingAr(false);
    } else {
      engine.switchToHoloArena();
    }
  }, [hud.arMode]);

  const handleToggleMotion = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.toggleMotionEnabled();
    setMotionSettings(engine.motion.getSettings());
  }, []);

  const handleUpdateMotionSettings = useCallback((partial: Partial<MotionSettings>) => {
    const engine = engineRef.current;
    if (!engine) return;
    const next = engine.updateMotionSettings(partial);
    setMotionSettings(next);
  }, []);

  const handleRequestMotionPermission = useCallback(async () => {
    const engine = engineRef.current;
    if (!engine) return;
    await engine.tryEnableGyro();
    setMotionSettings(engine.motion.getSettings());
  }, []);

  const handleToggleTestMode = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const next = !engine.motion.isTestModeActive();
    engine.setMobileTestMode(next);
    setTestYawDeg(0);
    setTestPitchDeg(0);
    setTestAutoSweep(false);
    if (next) {
      engine.updateMotionSettings({ enabled: true });
      setMotionSettings(engine.motion.getSettings());
    }
  }, []);

  const handleTestAngleChange = useCallback((yawDeg: number, pitchDeg: number) => {
    setTestAutoSweep(false);
    engineRef.current?.motion.setTestAutoSweep(false);
    setTestYawDeg(yawDeg);
    setTestPitchDeg(pitchDeg);
    engineRef.current?.motion.setTestAngles(yawDeg, pitchDeg);
  }, []);

  const handleTestAutoSweepToggle = useCallback(() => {
    const next = !testAutoSweep;
    setTestAutoSweep(next);
    engineRef.current?.motion.setTestAutoSweep(next);
  }, [testAutoSweep]);

  return (
    <div
      ref={rootRef}
      onContextMenu={(e) => e.preventDefault()}
      className="relative w-full h-full overflow-hidden bg-[#050814] touch-none"
    >
      {/* Live Rear Camera Feed Layer (visible in Camera AR-Sim mode) */}
      <video
        ref={videoRef}
        playsInline
        muted
        autoPlay
        className="fixed inset-0 w-full h-full object-cover z-0 pointer-events-none transition-opacity duration-300"
        style={{ opacity: 0 }}
      />

      {/* Isolated Three.js WebGL Mount Container */}
      <div ref={mountRef} className="fixed inset-0 w-full h-full z-[1]" />

      {/* DOM Overlay Root (also used as WebXR dom-overlay root) */}
      <div ref={overlayRef} className="fixed inset-0 z-10 pointer-events-none">
        {phase === 'title' && (
          <TitleScreen
            gameMode={gameMode}
            difficulty={difficulty}
            highScore={hud.highScore}
            webXrSupported={hud.webXrSupported}
            isMuted={isMuted}
            isLandscape={hud.isLandscape}
            onSelectGameMode={handleSelectGameMode}
            onSelectDifficulty={handleSelectDifficulty}
            onStartBattlefieldMission={handleStartHoloMission}
            onStartCameraMission={handleStartCameraMission}
            onToggleFullscreenLandscape={handleToggleFullscreenLandscape}
            onToggleMute={handleToggleMute}
            onOpenTechInfo={() => setShowTechInfo(true)}
            onOpenSettings={() => setShowMotionSettings(true)}
            onOpenMultiplayer={() => setShowMultiplayer(true)}
          />
        )}

        {(phase === 'playing' || phase === 'paused') && hud.isLandscape && (
          <GameHud
            hud={hud}
            settings={motionSettings}
            isMuted={isMuted}
            testYawDeg={testYawDeg}
            testPitchDeg={testPitchDeg}
            testAutoSweep={testAutoSweep}
            onFireStart={() => engineRef.current?.setAutoFire(true)}
            onFireEnd={() => engineRef.current?.setAutoFire(false)}
            onSpecialAttack={() => engineRef.current?.triggerSpecialAttack()}
            onReload={() => engineRef.current?.triggerReload()}
            onPause={() => engineRef.current?.pauseGame()}
            onToggleMute={handleToggleMute}
            onRecenter={() => {
              engineRef.current?.recenterAim();
              setTestYawDeg(0);
              setTestPitchDeg(0);
            }}
            onToggleMotion={handleToggleMotion}
            onToggleArMode={handleToggleArMode}
            onToggleFullscreenLandscape={handleToggleFullscreenLandscape}
            onOpenSettings={() => setShowMotionSettings(true)}
            onVirtualStickMove={(x, y) => engineRef.current?.setVirtualStickAim(x, y)}
            onTestAngleChange={handleTestAngleChange}
            onTestAutoSweepToggle={handleTestAutoSweepToggle}
            onExitTestMode={() => {
              engineRef.current?.setMobileTestMode(false);
              setTestAutoSweep(false);
            }}
          />
        )}

        {phase !== 'title' && !hud.isLandscape && (
          <div className="fixed inset-0 z-50 bg-[#050814]/96 flex items-center justify-center p-6 pointer-events-auto">
            <div className="w-full max-w-sm bg-[#081024] border border-cyan-500/40 rounded-2xl p-6 text-center shadow-2xl">
              <div className="w-16 h-16 mx-auto mb-4 rounded-2xl bg-cyan-500/15 border border-cyan-400/40 flex items-center justify-center">
                <RotateCw className="w-8 h-8 text-cyan-300" />
              </div>
              <h2 className="font-display font-bold text-xl text-white mb-2">
                Rotate Phone to Landscape
              </h2>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed mb-5">
                AR Laser War is a 16:9 widescreen mobile FPS. Turn your device sideways to aim with the gyroscope and continue combat.
              </p>
              <div className="flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={requestLandscapeFullscreen}
                  className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-display font-bold text-sm flex items-center justify-center gap-2 transition-colors"
                >
                  <Maximize2 className="w-4 h-4 shrink-0" />
                  <span>Lock 16:9 Fullscreen Landscape</span>
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.returnToTitle()}
                  className="w-full min-h-[42px] px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 text-xs font-medium transition-colors"
                >
                  Return to Title
                </button>
              </div>
            </div>
          </div>
        )}

        <PauseModal
          visible={phase === 'paused' && hud.isLandscape}
          gameMode={gameMode}
          arMode={hud.arMode}
          motionEnabled={hud.motionEnabled}
          onResume={() => engineRef.current?.resumeGame()}
          onRestart={() => engineRef.current?.startNewGame(difficulty, gameMode)}
          onToggleArMode={handleToggleArMode}
          onToggleMotion={handleToggleMotion}
          onOpenSettings={() => setShowMotionSettings(true)}
          onRecenter={() => engineRef.current?.recenterAim()}
          onExitToTitle={() => engineRef.current?.returnToTitle()}
        />

        <GameOverModal
          visible={phase === 'gameover' && hud.isLandscape}
          hud={hud}
          difficulty={difficulty}
          onSelectDifficulty={handleSelectDifficulty}
          onRestart={() => engineRef.current?.startNewGame(difficulty, gameMode)}
          onExitToTitle={() => engineRef.current?.returnToTitle()}
        />

        <MotionSettingsModal
          visible={showMotionSettings}
          hud={hud}
          settings={motionSettings}
          soundVolume={soundVolume}
          isMuted={isMuted}
          onSoundVolumeChange={handleSoundVolumeChange}
          onToggleMute={handleToggleMute}
          onUpdateSettings={handleUpdateMotionSettings}
          onRequestMotionPermission={handleRequestMotionPermission}
          onRecenter={() => {
            engineRef.current?.recenterAim();
            setTestYawDeg(0);
            setTestPitchDeg(0);
          }}
          onToggleTestMode={handleToggleTestMode}
          onClose={() => setShowMotionSettings(false)}
        />

        <TechInfoModal
          visible={showTechInfo}
          webXrSupported={hud.webXrSupported}
          onClose={() => setShowTechInfo(false)}
        />

        <MultiplayerArchModal
          visible={showMultiplayer}
          onClose={() => setShowMultiplayer(false)}
        />

        <LoadingOverlay visible={isLoadingAr} />
      </div>
    </div>
  );
}
