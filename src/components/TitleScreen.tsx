import React from 'react';
import {
  Camera,
  Info,
  Maximize2,
  Play,
  RotateCw,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  DIFFICULTIES,
  DifficultyLevel,
  GAME_MODES,
  GameMode,
} from '../types/game';

interface TitleScreenProps {
  gameMode: GameMode;
  difficulty: DifficultyLevel;
  highScore: number;
  webXrSupported: boolean;
  isMuted: boolean;
  isLandscape: boolean;
  onSelectGameMode: (mode: GameMode) => void;
  onSelectDifficulty: (diff: DifficultyLevel) => void;
  onStartBattlefieldMission: () => void;
  onStartCameraMission: () => void;
  onToggleFullscreenLandscape: () => void;
  onToggleMute: () => void;
  onOpenTechInfo: () => void;
  onOpenSettings: () => void;
  onOpenMultiplayer: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  gameMode,
  difficulty,
  highScore,
  webXrSupported,
  isMuted,
  isLandscape,
  onSelectGameMode,
  onSelectDifficulty,
  onStartBattlefieldMission,
  onStartCameraMission,
  onToggleFullscreenLandscape,
  onToggleMute,
  onOpenTechInfo,
  onOpenSettings,
  onOpenMultiplayer,
}) => {
  const modeConfig = GAME_MODES[gameMode];
  const diffConfig = DIFFICULTIES[difficulty];
  const isPractice = gameMode === 'gyro-practice';

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between p-2 sm:p-3.5 md:p-5 pointer-events-none">
      {/* Top Utility Row */}
      <div className="flex items-center justify-between gap-2 pointer-events-auto">
        <div className="flex items-center gap-1.5 text-xs font-medium text-sky-300/90 min-w-0">
          <Shield className="w-4 h-4 text-cyan-400 shrink-0" />
          <span className="truncate">
            {webXrSupported ? '16:9 AR FPS · WebXR Ready' : '16:9 AR FPS · Camera & Gyro'}
          </span>
          {highScore > 0 && (
            <>
              <span aria-hidden="true" className="text-slate-500 shrink-0">·</span>
              <span className="font-mono-num text-amber-300 whitespace-nowrap shrink-0">
                Best {highScore.toLocaleString()}
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onOpenMultiplayer}
            className="min-h-[38px] min-w-[38px] sm:min-h-[42px] px-2.5 rounded-xl bg-[#090f22]/90 border border-indigo-500/35 text-slate-200 hover:border-indigo-400 hover:text-white flex items-center gap-1.5 text-xs font-medium transition-colors"
            aria-label="Multiplayer Laser Tag Architecture"
          >
            <Users className="w-4 h-4 text-indigo-400 shrink-0" />
            <span className="hidden sm:inline whitespace-nowrap">Multiplayer</span>
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            className="min-h-[38px] min-w-[38px] sm:min-h-[42px] px-2.5 rounded-xl bg-[#090f22]/90 border border-cyan-500/30 text-slate-200 hover:border-cyan-400 hover:text-white flex items-center gap-1.5 text-xs font-medium transition-colors"
            aria-label="Motion and Touch Settings"
          >
            <SlidersHorizontal className="w-4 h-4 text-cyan-400 shrink-0" />
            <span className="hidden sm:inline whitespace-nowrap">Controls</span>
          </button>

          <button
            type="button"
            onClick={onOpenTechInfo}
            className="min-h-[38px] min-w-[38px] sm:min-h-[42px] px-2.5 rounded-xl bg-[#090f22]/90 border border-cyan-500/30 text-slate-200 hover:border-cyan-400 hover:text-white flex items-center gap-1.5 text-xs font-medium transition-colors"
            aria-label="AR Technology and Android Setup Info"
          >
            <Info className="w-4 h-4 text-cyan-400 shrink-0" />
            <span className="hidden md:inline whitespace-nowrap">AR Tech</span>
          </button>

          <button
            type="button"
            onClick={onToggleFullscreenLandscape}
            className="min-h-[38px] min-w-[38px] sm:min-h-[42px] sm:min-w-[42px] rounded-xl bg-[#090f22]/90 border border-cyan-500/30 text-slate-200 hover:border-cyan-400 flex items-center justify-center transition-colors"
            aria-label="Fullscreen Landscape"
            title="Fullscreen Landscape"
          >
            <Maximize2 className="w-4 h-4 text-cyan-400" />
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            className="min-h-[38px] min-w-[38px] sm:min-h-[42px] sm:min-w-[42px] rounded-xl bg-[#090f22]/90 border border-slate-700/80 text-slate-200 hover:border-cyan-400 flex items-center justify-center transition-colors"
            aria-label={isMuted ? 'Unmute audio' : 'Mute audio'}
          >
            {isMuted ? (
              <VolumeX className="w-4 h-4 text-rose-400" />
            ) : (
              <Volume2 className="w-4 h-4 text-cyan-400" />
            )}
          </button>
        </div>
      </div>

      {/* Upper Title Lockup (compact in landscape height so 3D showcase stays clear) */}
      <div className="flex flex-col items-center text-center pointer-events-none">
        <svg
          viewBox="0 0 640 124"
          className="w-full max-w-[240px] sm:max-w-[330px] md:max-w-[410px] max-h-[44px] sm:max-h-[68px] md:max-h-[92px] h-auto drop-shadow-[0_6px_22px_rgba(6,182,212,0.35)]"
          role="img"
          aria-label="AR Laser War: Alien Invasion"
        >
          <defs>
            <linearGradient id="titleCyanRed" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#38bdf8" />
              <stop offset="52%" stopColor="#e0f2fe" />
              <stop offset="100%" stopColor="#fb7185" />
            </linearGradient>
          </defs>
          <path
            d="M 28 20 L 68 20 M 28 20 L 28 46 M 612 20 L 572 20 M 612 20 L 612 46"
            stroke="#06b6d4"
            strokeWidth="2.5"
            fill="none"
            opacity="0.7"
          />
          <text
            x="320"
            y="60"
            textAnchor="middle"
            fill="url(#titleCyanRed)"
            fontFamily="Chakra Petch, sans-serif"
            fontWeight="700"
            fontSize="52"
            letterSpacing="4"
          >
            AR LASER WAR
          </text>
          <line x1="120" y1="76" x2="520" y2="76" stroke="#38bdf8" strokeOpacity="0.35" strokeWidth="1.5" />
          <text
            x="320"
            y="106"
            textAnchor="middle"
            fill="#f43f5e"
            fontFamily="Chakra Petch, sans-serif"
            fontWeight="600"
            fontSize="23"
            letterSpacing="8"
          >
            ALIEN INVASION
          </text>
        </svg>

        {!isLandscape && (
          <button
            type="button"
            onClick={onToggleFullscreenLandscape}
            className="mt-1.5 px-3 py-1.5 rounded-xl bg-amber-500/15 border border-amber-400/50 text-amber-200 text-xs font-display font-semibold flex items-center gap-1.5 pointer-events-auto"
          >
            <RotateCw className="w-3.5 h-3.5 text-amber-300 shrink-0" />
            <span>Rotate to Landscape for 16:9 Gameplay</span>
          </button>
        )}
      </div>

      {/* Bottom Launch Dock — Compact Two-Column Layout for 16:9 Mobile Landscape */}
      <div className="w-full max-w-3xl mx-auto bg-[#070d1f]/92 border border-cyan-500/30 rounded-2xl p-2 sm:p-3 shadow-2xl pointer-events-auto">
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 sm:gap-3 items-center">
          {/* Left 7 cols: Mission Mode & Threat Level */}
          <div className="sm:col-span-7 space-y-1.5">
            {/* Game Mode Selector */}
            <div>
              <div className="flex items-center justify-between text-[11px] text-slate-400 mb-0.5 px-0.5">
                <span>Mission Mode</span>
                <span className="text-cyan-300 truncate ml-2">{modeConfig.description}</span>
              </div>
              <div className="grid grid-cols-3 gap-1 p-1 bg-[#040712] rounded-xl border border-slate-800">
                {(['drone-invasion', 'alien-combat', 'gyro-practice'] as GameMode[]).map((mode) => {
                  const active = gameMode === mode;
                  return (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => onSelectGameMode(mode)}
                      className={`min-h-[34px] px-1.5 rounded-lg font-display font-semibold text-[11px] sm:text-xs transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? mode === 'gyro-practice'
                            ? 'bg-emerald-400 text-slate-950'
                            : 'bg-cyan-500 text-slate-950'
                          : 'text-slate-300 hover:text-white hover:bg-slate-800/70'
                      }`}
                    >
                      {GAME_MODES[mode].shortLabel}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Difficulty Selector */}
            <div>
              <div className="flex items-center justify-between text-[11px] text-slate-400 mb-0.5 px-0.5">
                <span>Threat Level</span>
                <span className="text-slate-300 truncate ml-2">
                  {isPractice ? 'Infinite Shields · Training Targets' : diffConfig.subtitle}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1 p-1 bg-[#040712] rounded-xl border border-slate-800">
                {(['recruit', 'vanguard', 'omega'] as DifficultyLevel[]).map((level) => {
                  const active = difficulty === level;
                  return (
                    <button
                      key={level}
                      type="button"
                      disabled={isPractice}
                      onClick={() => onSelectDifficulty(level)}
                      className={`min-h-[32px] px-2 rounded-lg font-display font-semibold text-[11px] sm:text-xs transition-colors whitespace-nowrap shrink-0 disabled:opacity-40 ${
                        active && !isPractice
                          ? level === 'omega'
                            ? 'bg-rose-600 text-white'
                            : 'bg-sky-500 text-slate-950'
                          : 'text-slate-300 hover:text-white hover:bg-slate-800/70'
                      }`}
                    >
                      {DIFFICULTIES[level].label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right 5 cols: Camera-First AR Launch + 3D Battlefield Fallback */}
          <div className="sm:col-span-5 flex flex-col gap-1.5">
            <button
              type="button"
              onClick={onStartCameraMission}
              className="w-full min-h-[44px] sm:min-h-[48px] px-3 py-2 rounded-xl bg-gradient-to-r from-cyan-500 to-sky-500 hover:from-cyan-400 hover:to-sky-400 active:scale-[0.99] text-slate-950 font-display font-bold text-sm sm:text-base tracking-wide flex items-center justify-center gap-2 shadow-[0_0_24px_rgba(6,182,212,0.4)] transition-transform whitespace-nowrap"
            >
              <Camera className="w-4 h-4 shrink-0" />
              <span>Launch AR Camera</span>
              <Play className="w-4 h-4 fill-current shrink-0" />
            </button>

            <button
              type="button"
              onClick={onStartBattlefieldMission}
              className="w-full min-h-[36px] px-3 py-1.5 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-700 text-slate-200 font-medium text-xs flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
              <span>3D Battlefield Fallback</span>
            </button>
          </div>
        </div>

        {/* Single flat mobile control hint line */}
        <p className="mt-1.5 text-center text-[10px] sm:text-[11px] text-slate-400 tracking-wide">
          Rotate Phone to Aim · Hold FIRE to Shoot · WebXR Hit-Test &amp; Live Rear Camera AR
        </p>
      </div>
    </div>
  );
};
