import React, { useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Compass,
  Cpu,
  Home,
  Play,
  RefreshCw,
  RotateCcw,
  Shield,
  Smartphone,
  Sparkles,
  Trophy,
  Users,
  Wifi,
  X,
} from 'lucide-react';
import {
  generateLaserTagRoomCode,
  LaserTagTeam,
} from '../network/multiplayerProtocol';
import {
  ArMode,
  DIFFICULTIES,
  DifficultyLevel,
  GAME_MODES,
  GameMode,
  HudSnapshot,
} from '../types/game';

interface LoadingOverlayProps {
  visible: boolean;
}

export const LoadingOverlay: React.FC<LoadingOverlayProps> = ({ visible }) => {
  if (!visible) return null;
  return (
    <div className="fixed inset-0 z-40 bg-[#050814]/95 flex flex-col items-center justify-center p-6 text-center">
      <div className="w-16 h-16 rounded-2xl border-2 border-cyan-400/60 bg-cyan-500/10 flex items-center justify-center mb-4">
        <Camera className="w-8 h-8 text-cyan-300" />
      </div>
      <h2 className="font-display font-bold text-xl text-white tracking-wide">
        Calibrating AR Optics &amp; Laser Core
      </h2>
      <p className="mt-2 text-sm text-slate-400 max-w-xs">
        Allow camera access for real-world AR background, or automatic Holo-Arena fallback will engage.
      </p>
    </div>
  );
};

interface PauseModalProps {
  visible: boolean;
  gameMode: GameMode;
  arMode: ArMode;
  motionEnabled: boolean;
  onResume: () => void;
  onRestart: () => void;
  onToggleArMode: () => void;
  onToggleMotion: () => void;
  onOpenSettings: () => void;
  onRecenter: () => void;
  onExitToTitle: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  visible,
  gameMode,
  arMode,
  motionEnabled,
  onResume,
  onRestart,
  onToggleArMode,
  onToggleMotion,
  onOpenSettings,
  onRecenter,
  onExitToTitle,
}) => {
  if (!visible) return null;
  return (
    <div className="fixed inset-0 z-30 bg-[#040712]/82 flex items-center justify-center p-4 pointer-events-auto">
      <div className="w-full max-w-sm max-h-[90vh] overflow-y-auto bg-[#080f23] border border-cyan-500/35 rounded-2xl p-5 shadow-2xl">
        <div className="text-center mb-4">
          <p className="text-[11px] font-medium text-cyan-300 uppercase tracking-wider">
            {GAME_MODES[gameMode].label}
          </p>
          <h2 className="font-display font-bold text-2xl text-white">
            Mission Paused
          </h2>
        </div>
        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={onResume}
            className="w-full min-h-[48px] rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-display font-bold text-base flex items-center justify-center gap-2 transition-colors"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>Resume Combat</span>
          </button>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onToggleMotion}
              className="min-h-[44px] px-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-medium flex items-center justify-center gap-1.5 transition-colors"
            >
              <Smartphone className="w-4 h-4 text-cyan-400 shrink-0" />
              <span>Motion: {motionEnabled ? 'ON' : 'OFF'}</span>
            </button>

            <button
              type="button"
              onClick={onOpenSettings}
              className="min-h-[44px] px-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-medium flex items-center justify-center gap-1.5 transition-colors"
            >
              <Compass className="w-4 h-4 text-cyan-400 shrink-0" />
              <span>Aim Settings</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onToggleArMode}
            className="w-full min-h-[44px] rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-sm font-medium flex items-center justify-center gap-2 transition-colors"
          >
            <Camera className="w-4 h-4 text-cyan-400" />
            <span>
              {arMode === 'holo-arena' ? 'Switch to Camera AR' : 'Switch to Holo-Arena'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              onRecenter();
              onResume();
            }}
            className="w-full min-h-[44px] rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-sm font-medium flex items-center justify-center gap-2 transition-colors"
          >
            <Compass className="w-4 h-4 text-cyan-400" />
            <span>Center Aim &amp; Recalibrate</span>
          </button>

          <button
            type="button"
            onClick={onRestart}
            className="w-full min-h-[44px] rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-sm font-medium flex items-center justify-center gap-2 transition-colors"
          >
            <RotateCcw className="w-4 h-4 text-amber-400" />
            <span>Restart Mission</span>
          </button>

          <button
            type="button"
            onClick={onExitToTitle}
            className="w-full min-h-[44px] rounded-xl bg-transparent hover:bg-slate-900 border border-slate-800 text-slate-400 hover:text-slate-200 text-sm font-medium flex items-center justify-center gap-2 transition-colors"
          >
            <Home className="w-4 h-4" />
            <span>Return to Title</span>
          </button>
        </div>
      </div>
    </div>
  );
};

interface GameOverModalProps {
  visible: boolean;
  hud: HudSnapshot;
  difficulty: DifficultyLevel;
  onSelectDifficulty: (d: DifficultyLevel) => void;
  onRestart: () => void;
  onExitToTitle: () => void;
}

export const GameOverModal: React.FC<GameOverModalProps> = ({
  visible,
  hud,
  difficulty,
  onSelectDifficulty,
  onRestart,
  onExitToTitle,
}) => {
  if (!visible) return null;
  const accuracy =
    hud.shotsFired > 0 ? Math.round((hud.shotsHit / hud.shotsFired) * 100) : 0;
  const isNewRecord = hud.score > 0 && hud.score >= hud.highScore;

  return (
    <div className="fixed inset-0 z-30 bg-[#040712]/88 flex items-center justify-center p-4 pointer-events-auto">
      <div className="w-full max-w-md bg-[#080f23] border border-rose-500/40 rounded-2xl p-5 shadow-2xl">
        <div className="text-center mb-4">
          <p className="text-xs font-medium text-rose-400 tracking-wider uppercase mb-1">
            Shields Depleted · {GAME_MODES[hud.gameMode].shortLabel}
          </p>
          <h2 className="font-display font-bold text-3xl text-white">Game Over</h2>
          {isNewRecord && (
            <div className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-amber-300">
              <Trophy className="w-4 h-4 text-amber-400" />
              <span>New High Score</span>
            </div>
          )}
        </div>

        {/* Summary Stats Grid */}
        <div className="grid grid-cols-2 gap-2.5 mb-4">
          <div className="bg-[#050916] border border-slate-800 rounded-xl p-3">
            <div className="text-xs text-slate-400">Final Score</div>
            <div className="font-mono-num font-bold text-xl text-cyan-300">
              {hud.score.toLocaleString()}
            </div>
          </div>
          <div className="bg-[#050916] border border-slate-800 rounded-xl p-3">
            <div className="text-xs text-slate-400">Best Score</div>
            <div className="font-mono-num font-bold text-xl text-amber-300">
              {hud.highScore.toLocaleString()}
            </div>
          </div>
          <div className="bg-[#050916] border border-slate-800 rounded-xl p-3">
            <div className="text-xs text-slate-400">Wave · Eliminations</div>
            <div className="font-mono-num font-bold text-base text-white">
              Wave {hud.wave} · {hud.kills}
            </div>
          </div>
          <div className="bg-[#050916] border border-slate-800 rounded-xl p-3">
            <div className="text-xs text-slate-400">Laser Accuracy</div>
            <div className="font-mono-num font-bold text-base text-white">
              {accuracy}%
            </div>
          </div>
        </div>

        {/* Quick Difficulty Switch before Restart */}
        <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#040712] rounded-xl border border-slate-800 mb-4">
          {(['recruit', 'vanguard', 'omega'] as DifficultyLevel[]).map((level) => {
            const active = difficulty === level;
            return (
              <button
                key={level}
                type="button"
                onClick={() => onSelectDifficulty(level)}
                className={`min-h-[38px] rounded-lg font-display font-semibold text-xs transition-colors ${
                  active
                    ? 'bg-cyan-500 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {DIFFICULTIES[level].label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={onRestart}
            className="w-full min-h-[48px] rounded-xl bg-gradient-to-r from-cyan-500 to-sky-500 hover:from-cyan-400 hover:to-sky-400 text-slate-950 font-display font-bold text-base flex items-center justify-center gap-2 transition-colors"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Deploy Again</span>
          </button>
          <button
            type="button"
            onClick={onExitToTitle}
            className="w-full min-h-[44px] rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 text-sm font-medium flex items-center justify-center gap-2 transition-colors"
          >
            <Home className="w-4 h-4" />
            <span>Main Menu</span>
          </button>
        </div>
      </div>
    </div>
  );
};

interface TechInfoModalProps {
  visible: boolean;
  webXrSupported: boolean;
  onClose: () => void;
}

export const TechInfoModal: React.FC<TechInfoModalProps> = ({
  visible,
  webXrSupported,
  onClose,
}) => {
  if (!visible) return null;
  return (
    <div className="fixed inset-0 z-40 bg-[#040712]/88 flex items-center justify-center p-4 pointer-events-auto">
      <div className="w-full max-w-lg max-h-[88vh] overflow-y-auto bg-[#080f23] border border-cyan-500/35 rounded-2xl p-5 shadow-2xl">
        <div className="flex items-center justify-between gap-3 mb-3">
          <h2 className="font-display font-bold text-xl text-white flex items-center gap-2">
            <Cpu className="w-5 h-5 text-cyan-400" />
            <span>AR Architecture &amp; Android Guide</span>
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] rounded-xl bg-slate-900 border border-slate-700 text-slate-300 hover:text-white flex items-center justify-center"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-3 text-xs sm:text-sm text-slate-300 leading-relaxed">
          <div className="bg-[#050916] border border-slate-800 rounded-xl p-3.5">
            <div className="font-display font-semibold text-cyan-300 flex items-center gap-1.5 mb-1">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>True AR (WebXR Device API)</span>
            </div>
            <p className="text-slate-400 text-xs">
              On ARCore-capable Android phones in Chrome over HTTPS, this game supports{' '}
              <code className="text-cyan-300">immersive-ar</code> WebXR sessions with 6DoF
              positional tracking, <code className="text-cyan-300">hit-test</code> surface
              placement, real-world camera passthrough, and DOM overlay HUDs.
              Current browser status:{' '}
              <strong className="text-white">
                {webXrSupported ? 'Supported' : 'Not detected on this device/browser'}
              </strong>
              .
            </p>
          </div>

          <div className="bg-[#050916] border border-slate-800 rounded-xl p-3.5">
            <div className="font-display font-semibold text-amber-300 flex items-center gap-1.5 mb-1">
              <Camera className="w-4 h-4 shrink-0" />
              <span>Simulated AR (Rear Camera + Gyroscope)</span>
            </div>
            <p className="text-slate-400 text-xs">
              When WebXR is unavailable, the engine streams your rear camera via{' '}
              <code className="text-cyan-300">getUserMedia</code> behind a transparent Three.js
              WebGL layer and tracks 3DoF phone rotation via quaternion-filtered{' '}
              <code className="text-cyan-300">DeviceOrientationEvent</code> +{' '}
              <code className="text-cyan-300">DeviceMotionEvent</code> sensors.
            </p>
          </div>

          <div className="bg-[#050916] border border-slate-800 rounded-xl p-3.5">
            <div className="font-display font-semibold text-sky-300 flex items-center gap-1.5 mb-1">
              <Sparkles className="w-4 h-4 shrink-0" />
              <span>Virtual 3D Battlefield &amp; Capacitor APK</span>
            </div>
            <p className="text-slate-400 text-xs">
              If camera or gyroscope sensors are unavailable, the moving 3D battlefield and touch
              aim stick engage automatically without faking sensors. For reliable landscape lock on
              Android, bundle with the included{' '}
              <code className="text-cyan-300">capacitor.config.json</code>.
            </p>
          </div>

          <div className="bg-[#050916] border border-slate-800 rounded-xl p-3.5">
            <div className="font-display font-semibold text-white flex items-center gap-1.5 mb-1">
              <Smartphone className="w-4 h-4 text-cyan-400 shrink-0" />
              <span>Testing Phone Rotation on Android Chrome</span>
            </div>
            <ul className="text-slate-400 text-xs space-y-1 list-disc pl-4">
              <li>
                Open over <strong>HTTPS</strong> (or{' '}
                <code className="text-cyan-300">http://localhost:3000</code> via ADB USB port
                forwarding in <code className="text-cyan-300">chrome://inspect</code>).
              </li>
              <li>
                In Android Chrome, tap the lock/tune icon in the address bar →{' '}
                <strong>Permissions → Motion sensors</strong> and set to <strong>Allow</strong>.
              </li>
              <li>
                Rotate horizontally to turn left/right, tilt up/down to pitch aim, and tap{' '}
                <strong>Center</strong> anytime to recalibrate your forward reference.
              </li>
            </ul>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-4 w-full min-h-[44px] rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-display font-bold text-sm"
        >
          Got It
        </button>
      </div>
    </div>
  );
};

interface MultiplayerArchModalProps {
  visible: boolean;
  onClose: () => void;
}

export const MultiplayerArchModal: React.FC<MultiplayerArchModalProps> = ({
  visible,
  onClose,
}) => {
  const [roomCode, setRoomCode] = useState<string>(() => generateLaserTagRoomCode());
  const [selectedTeam, setSelectedTeam] = useState<LaserTagTeam>('cyan');

  if (!visible) return null;

  return (
    <div className="fixed inset-0 z-40 bg-[#040712]/88 flex items-center justify-center p-4 pointer-events-auto">
      <div className="w-full max-w-lg max-h-[88vh] overflow-y-auto bg-[#080f23] border border-indigo-500/40 rounded-2xl p-5 shadow-2xl">
        <div className="flex items-center justify-between gap-3 mb-3">
          <h2 className="font-display font-bold text-xl text-white flex items-center gap-2">
            <Users className="w-5 h-5 text-indigo-400" />
            <span>Multiplayer Laser Tag Architecture</span>
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] rounded-xl bg-slate-900 border border-slate-700 text-slate-300 hover:text-white flex items-center justify-center"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-xs text-slate-300 leading-relaxed mb-3">
          Architecture module{' '}
          <code className="text-indigo-300">src/network/multiplayerProtocol.ts</code> defines the
          real-time WebSocket &amp; WebXR colocalization contract for future live Laser Tag Party
          matches (no simulated bots are used).
        </p>

        {/* Room Code & Team Preview */}
        <div className="bg-[#050916] border border-slate-800 rounded-xl p-3.5 mb-3">
          <div className="flex items-center justify-between gap-2 mb-2.5">
            <div>
              <div className="text-[11px] text-slate-400">Generated Match Code</div>
              <div className="font-mono-num font-bold text-xl tracking-widest text-cyan-300">
                {roomCode}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setRoomCode(generateLaserTagRoomCode())}
              className="min-h-[40px] px-3 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-slate-200 flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5 text-cyan-400" />
              <span>New Code</span>
            </button>
          </div>

          <div className="grid grid-cols-3 gap-1.5">
            {(['cyan', 'crimson', 'free-for-all'] as LaserTagTeam[]).map((team) => {
              const active = selectedTeam === team;
              return (
                <button
                  key={team}
                  type="button"
                  onClick={() => setSelectedTeam(team)}
                  className={`min-h-[36px] px-2 rounded-lg font-display font-semibold text-xs border transition-colors ${
                    active
                      ? team === 'crimson'
                        ? 'bg-rose-600 border-rose-400 text-white'
                        : team === 'cyan'
                        ? 'bg-cyan-500 border-cyan-300 text-slate-950'
                        : 'bg-indigo-500 border-indigo-300 text-white'
                      : 'bg-slate-900 border-slate-800 text-slate-300 hover:text-white'
                  }`}
                >
                  {team === 'cyan'
                    ? 'Cyan Squad'
                    : team === 'crimson'
                    ? 'Crimson Squad'
                    : 'Free-For-All'}
                </button>
              );
            })}
          </div>
        </div>

        {/* Protocol Spec Cards */}
        <div className="space-y-2.5 text-xs text-slate-400">
          <div className="bg-[#050916] border border-slate-800 rounded-xl p-3">
            <div className="font-display font-semibold text-cyan-300 flex items-center gap-1.5 mb-1">
              <Wifi className="w-4 h-4 shrink-0" />
              <span>Server-Authoritative WebSocket Combat</span>
            </div>
            <p>
              Clients stream <code className="text-slate-200">player:pose</code> and{' '}
              <code className="text-slate-200">weapon:fire</code> ray origin/direction events. The
              authoritative server validates hits, HP deductions, and{' '}
              <code className="text-slate-200">combat:hitConfirmed</code> broadcasts.
            </p>
          </div>

          <div className="bg-[#050916] border border-slate-800 rounded-xl p-3">
            <div className="font-display font-semibold text-indigo-300 flex items-center gap-1.5 mb-1">
              <Shield className="w-4 h-4 shrink-0" />
              <span>WebXR Shared Spatial Anchors</span>
            </div>
            <p>
              The host publishes <code className="text-slate-200">anchor:publish</code> so nearby
              players align their local <code className="text-slate-200">local-floor</code> WebXR
              origins into the same physical room coordinates.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-4 w-full min-h-[44px] rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white font-display font-bold text-sm"
        >
          Back to Menu
        </button>
      </div>
    </div>
  );
};
