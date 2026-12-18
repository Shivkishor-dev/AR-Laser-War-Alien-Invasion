import React, { useRef, useState } from 'react';
import {
  Camera,
  Compass,
  Maximize2,
  Minimize2,
  Pause,
  RotateCw,
  ShieldAlert,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { GAME_MODES, HudSnapshot, MotionSettings } from '../types/game';

interface GameHudProps {
  hud: HudSnapshot;
  settings: MotionSettings;
  isMuted: boolean;
  testYawDeg: number;
  testPitchDeg: number;
  testAutoSweep: boolean;
  onFireStart: () => void;
  onFireEnd: () => void;
  onSpecialAttack: () => void;
  onReload: () => void;
  onPause: () => void;
  onToggleMute: () => void;
  onRecenter: () => void;
  onToggleMotion: () => void;
  onToggleArMode: () => void;
  onToggleFullscreenLandscape: () => void;
  onOpenSettings: () => void;
  onVirtualStickMove: (x: number, y: number) => void;
  onTestAngleChange: (yawDeg: number, pitchDeg: number) => void;
  onTestAutoSweepToggle: () => void;
  onExitTestMode: () => void;
}

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  settings,
  isMuted,
  testYawDeg,
  testPitchDeg,
  testAutoSweep,
  onFireStart,
  onFireEnd,
  onSpecialAttack,
  onReload,
  onPause,
  onToggleMute,
  onRecenter,
  onToggleMotion,
  onToggleArMode,
  onToggleFullscreenLandscape,
  onOpenSettings,
  onVirtualStickMove,
  onTestAngleChange,
  onTestAutoSweepToggle,
  onExitTestMode,
}) => {
  const stickRef = useRef<HTMLDivElement | null>(null);
  const [stickKnob, setStickKnob] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const stickPointerId = useRef<number | null>(null);

  const healthPct = Math.max(0, Math.min(100, (hud.health / hud.maxHealth) * 100));
  const lowHealth = healthPct <= 30;
  const lowAmmo = hud.ammo <= 3 && !hud.isReloading;

  const isPractice = hud.gameMode === 'gyro-practice';

  const modeLabel =
    hud.arMode === 'webxr'
      ? hud.xrHitTestActive
        ? 'WebXR 6DoF · Hit-Test'
        : 'WebXR 6DoF AR'
      : hud.arMode === 'camera-sim'
      ? 'Sim AR · Cam+Gyro'
      : '3D Battlefield';

  const showTouchStick =
    hud.arMode !== 'webxr' &&
    (!hud.motionEnabled || (!hud.hasLiveSensorData && !hud.mobileTestMode));

  const updateStickFromPointer = (clientX: number, clientY: number) => {
    const el = stickRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.36;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    setStickKnob({ x: dx, y: dy });
    onVirtualStickMove(dx / maxR, dy / maxR);
  };

  const resetStick = () => {
    stickPointerId.current = null;
    setStickKnob({ x: 0, y: 0 });
    onVirtualStickMove(0, 0);
  };

  const handedness = settings.handedness;
  const isOneHandLeft = handedness === 'one-handed-left';
  const isOneHandRight = handedness === 'one-handed-right';

  const combatCluster = (
    <div className="flex items-end gap-2.5 sm:gap-3 pointer-events-auto">
      {/* Special Attack: Ion Nova Surge */}
      <button
        type="button"
        onPointerDown={(e) => {
          e.stopPropagation();
          onSpecialAttack();
        }}
        disabled={!hud.specialReady}
        className={`relative w-16 h-16 sm:w-18 sm:h-18 rounded-full border-2 flex flex-col items-center justify-center gap-0.5 transition-transform touch-none ${
          hud.specialReady
            ? 'bg-[#081b38]/95 border-amber-400 text-amber-200 shadow-[0_0_24px_rgba(251,191,36,0.55)] active:scale-95'
            : 'bg-[#060d1f]/85 border-slate-700 text-slate-400 opacity-75'
        }`}
        aria-label="Special Attack Ion Nova"
      >
        <Sparkles
          className={`w-5 h-5 ${hud.specialReady ? 'text-amber-300' : 'text-slate-500'}`}
        />
        <span className="font-display font-bold text-[10px] tracking-wider leading-none">
          {hud.specialReady ? 'NOVA' : `${hud.specialCharge}%`}
        </span>
      </button>

      {/* Primary Large Fire Button */}
      <button
        type="button"
        onPointerDown={(e) => {
          e.stopPropagation();
          onFireStart();
        }}
        onPointerUp={(e) => {
          e.stopPropagation();
          onFireEnd();
        }}
        onPointerLeave={onFireEnd}
        onPointerCancel={onFireEnd}
        className="w-22 h-22 sm:w-24 sm:h-24 rounded-full bg-[#06132b]/95 border-2 border-cyan-400 shadow-[0_0_28px_rgba(6,182,212,0.48)] active:scale-95 active:border-rose-400 active:shadow-[0_0_34px_rgba(244,63,94,0.68)] flex flex-col items-center justify-center gap-0.5 text-cyan-200 transition-transform touch-none"
        aria-label="Fire Laser"
      >
        <Zap className="w-7 h-7 sm:w-8 sm:h-8 text-cyan-300 fill-cyan-400/30" />
        <span className="font-display font-bold text-xs sm:text-sm tracking-wider text-white">
          FIRE
        </span>
      </button>
    </div>
  );

  const ammoReloadCluster = (
    <div className="flex flex-col gap-1.5 pointer-events-auto">
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={onToggleArMode}
          className="min-h-[38px] px-2.5 rounded-lg bg-[#070d1e]/90 border border-slate-700/80 hover:border-cyan-400 text-[11px] font-medium text-slate-200 flex items-center gap-1.5 transition-colors whitespace-nowrap"
        >
          <Camera className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
          <span>{modeLabel}</span>
        </button>

        <button
          type="button"
          onClick={onToggleMotion}
          className={`min-h-[38px] px-2.5 rounded-lg border text-[11px] font-medium flex items-center gap-1 transition-colors whitespace-nowrap ${
            hud.motionEnabled
              ? 'bg-[#07182b]/92 border-cyan-400/70 text-cyan-300'
              : 'bg-[#070d1e]/90 border-slate-700 text-slate-400'
          }`}
          aria-label="Toggle Motion Control"
        >
          <Smartphone className="w-3.5 h-3.5 shrink-0" />
          <span>
            {hud.motionEnabled
              ? hud.mobileTestMode
                ? 'Gyro Test'
                : hud.hasLiveSensorData
                ? 'Gyro ON'
                : 'Gyro Ready'
              : 'Motion OFF'}
          </span>
        </button>
      </div>

      <div className="flex items-center gap-2 bg-[#070d1e]/92 border border-cyan-500/30 rounded-xl p-2">
        <div className="min-w-[82px]">
          <div className="flex items-center justify-between text-[11px] mb-1">
            <span className="text-slate-400">Cells</span>
            <span
              className={`font-mono-num font-bold ${
                hud.isReloading
                  ? 'text-amber-400'
                  : lowAmmo
                  ? 'text-rose-400'
                  : 'text-cyan-300'
              }`}
            >
              {hud.isReloading ? 'RELOAD' : `${hud.ammo}/${hud.maxAmmo}`}
            </span>
          </div>
          <div className="grid grid-cols-12 gap-0.5">
            {Array.from({ length: hud.maxAmmo }).map((_, i) => (
              <div
                key={i}
                className={`h-2.5 rounded-[2px] ${
                  i < hud.ammo
                    ? lowAmmo
                      ? 'bg-rose-500'
                      : 'bg-cyan-400'
                    : 'bg-slate-800'
                }`}
              />
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={onReload}
          disabled={hud.isReloading || hud.ammo >= hud.maxAmmo}
          className="min-h-[46px] min-w-[54px] px-3 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-45 border border-slate-600/80 text-slate-100 font-display font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
          aria-label="Reload Laser"
        >
          <RotateCw className={`w-4 h-4 text-amber-400 ${hud.isReloading ? 'animate-spin' : ''}`} />
          <span>Reload</span>
        </button>
      </div>
    </div>
  );

  const touchFallbackPad = showTouchStick ? (
    <div
      ref={stickRef}
      onPointerDown={(e) => {
        e.stopPropagation();
        stickPointerId.current = e.pointerId;
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        updateStickFromPointer(e.clientX, e.clientY);
      }}
      onPointerMove={(e) => {
        if (stickPointerId.current !== e.pointerId) return;
        e.stopPropagation();
        updateStickFromPointer(e.clientX, e.clientY);
      }}
      onPointerUp={(e) => {
        if (stickPointerId.current !== e.pointerId) return;
        e.stopPropagation();
        resetStick();
      }}
      onPointerCancel={resetStick}
      className="relative w-20 h-20 sm:w-24 sm:h-24 rounded-full bg-[#060d1f]/78 border border-cyan-500/40 flex items-center justify-center pointer-events-auto touch-none shrink-0"
      aria-label="Touch Aim Stick"
    >
      <span className="text-[9px] font-display uppercase tracking-wider text-cyan-300/60 pointer-events-none">
        Aim
      </span>
      <div
        className="absolute w-8 h-8 rounded-full bg-cyan-400/35 border border-cyan-300 pointer-events-none"
        style={{
          transform: `translate(${stickKnob.x}px, ${stickKnob.y}px)`,
        }}
      />
    </div>
  ) : null;

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between">
      {/* Red Shield Damage Flash Vignette */}
      <div
        className="fixed inset-0 pointer-events-none transition-opacity duration-150"
        style={{
          opacity: hud.damageFlashTimer > 0 ? Math.min(0.7, hud.damageFlashTimer * 2.1) : 0,
          background:
            'radial-gradient(circle at center, transparent 48%, rgba(239, 68, 68, 0.78) 100%)',
        }}
      />

      {/* Cyan Ion Nova Special Attack Flash */}
      <div
        className="fixed inset-0 pointer-events-none transition-opacity duration-200"
        style={{
          opacity: hud.specialFlashTimer > 0 ? Math.min(0.65, hud.specialFlashTimer * 1.5) : 0,
          background:
            'radial-gradient(circle at center, rgba(56, 189, 248, 0.35) 0%, rgba(6, 182, 212, 0.65) 100%)',
        }}
      />

      {/* TOP HUD CLUSTER (Compact across landscape & portrait) */}
      <header className="w-full px-2.5 pt-2.5 sm:px-5 sm:pt-3 flex items-start justify-between gap-2">
        {/* Shield & Health */}
        <div className="bg-[#070d1e]/88 border border-cyan-500/30 rounded-xl px-2.5 py-1.5 sm:px-3 sm:py-2 min-w-[122px] sm:min-w-[170px]">
          <div className="flex items-center justify-between gap-2 text-xs mb-1">
            <span className="flex items-center gap-1 font-medium text-slate-300">
              <ShieldAlert
                className={`w-3.5 h-3.5 ${
                  isPractice ? 'text-emerald-400' : lowHealth ? 'text-rose-400' : 'text-cyan-400'
                }`}
              />
              <span>Shield</span>
            </span>
            <span
              className={`font-mono-num font-bold ${
                isPractice ? 'text-emerald-300' : lowHealth ? 'text-rose-400' : 'text-cyan-300'
              }`}
            >
              {isPractice ? 'Practice ∞' : `${Math.round(hud.health)}%`}
            </span>
          </div>
          <div className="w-full h-2 rounded-full bg-slate-900 overflow-hidden border border-slate-700/70">
            <div
              className={`h-full transition-transform duration-150 origin-left ${
                isPractice
                  ? 'bg-gradient-to-r from-emerald-400 to-cyan-400'
                  : lowHealth
                  ? 'bg-rose-500'
                  : 'bg-gradient-to-r from-cyan-400 to-sky-500'
              }`}
              style={{ transform: `scaleX(${isPractice ? 1 : healthPct / 100})` }}
            />
          </div>
        </div>

        {/* Center Mode, Wave & Score / Practice Readout */}
        <div className="bg-[#070d1e]/88 border border-slate-700/80 rounded-xl px-3 py-1 text-center">
          <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-300">
            <span
              className={`font-display font-semibold whitespace-nowrap ${
                isPractice ? 'text-emerald-300' : 'text-cyan-300'
              }`}
            >
              {isPractice ? GAME_MODES['gyro-practice'].shortLabel : `${GAME_MODES[hud.gameMode].shortLabel} · W${hud.wave}`}
            </span>
            <span aria-hidden="true" className="text-slate-600">·</span>
            <span className="font-mono-num text-rose-300 whitespace-nowrap">
              {isPractice
                ? `Track ${hud.practiceTargetTimeSec.toFixed(1)}s`
                : `${hud.enemiesRemainingInWave} Left`}
            </span>
          </div>
          <div className="flex items-baseline justify-center gap-2">
            <span className="font-mono-num font-bold text-base sm:text-xl text-white leading-tight">
              {isPractice ? `Hits ${hud.kills}` : hud.score.toLocaleString()}
            </span>
            {isPractice ? (
              <span className="font-mono-num text-xs font-semibold text-cyan-300">
                {hud.score.toLocaleString()} pts
              </span>
            ) : (
              hud.combo > 1 && (
                <span className="font-mono-num text-xs font-bold text-amber-400">
                  x{hud.combo}
                </span>
              )
            )}
          </div>
        </div>

        {/* Top-Right Action Controls (>=44px touch targets) */}
        <div className="flex items-center gap-1.5 pointer-events-auto shrink-0">
          <button
            type="button"
            onClick={onRecenter}
            className="min-h-[44px] min-w-[44px] px-2.5 rounded-xl bg-[#070d1e]/90 border border-cyan-500/40 text-cyan-200 hover:border-cyan-300 flex items-center justify-center gap-1 text-xs font-display font-semibold transition-colors"
            aria-label="Center Aim and Recalibrate"
            title="Center Aim / Recalibrate"
          >
            <Compass className="w-4 h-4 text-cyan-400 shrink-0" />
            <span className="hidden md:inline whitespace-nowrap">Center</span>
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            className="min-h-[44px] min-w-[44px] rounded-xl bg-[#070d1e]/90 border border-slate-700/80 text-slate-200 hover:border-cyan-400 flex items-center justify-center transition-colors"
            aria-label="Motion and Control Settings"
            title="Motion & Sensitivity Settings"
          >
            <SlidersHorizontal className="w-4 h-4 text-cyan-300" />
          </button>

          <button
            type="button"
            onClick={onToggleFullscreenLandscape}
            className="min-h-[44px] min-w-[44px] rounded-xl bg-[#070d1e]/90 border border-slate-700/80 text-slate-200 hover:border-cyan-400 flex items-center justify-center transition-colors"
            aria-label={hud.isFullscreen ? 'Exit Fullscreen' : 'Fullscreen Landscape'}
            title="Fullscreen Landscape"
          >
            {hud.isFullscreen ? (
              <Minimize2 className="w-4 h-4 text-cyan-300" />
            ) : (
              <Maximize2 className="w-4 h-4 text-cyan-300" />
            )}
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            className="min-h-[44px] min-w-[44px] rounded-xl bg-[#070d1e]/90 border border-slate-700/80 text-slate-200 hover:border-cyan-400 flex items-center justify-center transition-colors"
            aria-label={isMuted ? 'Unmute Sound' : 'Mute Sound'}
          >
            {isMuted ? (
              <VolumeX className="w-4 h-4 text-rose-400" />
            ) : (
              <Volume2 className="w-4 h-4 text-cyan-300" />
            )}
          </button>

          <button
            type="button"
            onClick={onPause}
            className="min-h-[44px] min-w-[44px] rounded-xl bg-[#070d1e]/90 border border-slate-700/80 text-slate-200 hover:border-cyan-400 flex items-center justify-center transition-colors"
            aria-label="Pause Game"
          >
            <Pause className="w-4 h-4 text-slate-100" />
          </button>
        </div>
      </header>

      {/* CENTER TARGETING RETICLE & WAVE BANNER */}
      <div className="relative flex-1 flex items-center justify-center">
        {hud.waveBannerText && (
          <div className="absolute top-3 sm:top-5 left-1/2 -translate-x-1/2 px-4 py-1.5 rounded-xl bg-[#070d1e]/92 border border-cyan-400/50 shadow-lg">
            <p className="font-display font-bold text-sm sm:text-lg tracking-wider text-cyan-300 whitespace-nowrap">
              {hud.waveBannerText}
            </p>
          </div>
        )}

        {/* Mobile Test Mode Virtual Phone-Tilt Control Bar */}
        {hud.mobileTestMode && (
          <div className="absolute top-2 left-3 bg-[#070d1e]/92 border border-amber-400/45 rounded-xl p-2.5 w-60 pointer-events-auto shadow-xl">
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <span className="font-display font-bold text-[11px] text-amber-300">
                MOBILE GYRO TEST
              </span>
              <button
                type="button"
                onClick={onExitTestMode}
                className="text-[10px] px-2 py-0.5 rounded bg-slate-800 text-slate-200 hover:text-white"
              >
                Exit
              </button>
            </div>
            <div className="space-y-1.5 text-[11px]">
              <label className="block">
                <div className="flex justify-between text-slate-300">
                  <span>Rotate Left / Right</span>
                  <span className="font-mono-num text-cyan-300">{Math.round(testYawDeg)}°</span>
                </div>
                <input
                  type="range"
                  min={-140}
                  max={140}
                  value={testYawDeg}
                  onChange={(e) => onTestAngleChange(Number(e.target.value), testPitchDeg)}
                  className="w-full accent-amber-400 h-1.5"
                />
              </label>
              <label className="block">
                <div className="flex justify-between text-slate-300">
                  <span>Tilt Up / Down</span>
                  <span className="font-mono-num text-cyan-300">{Math.round(testPitchDeg)}°</span>
                </div>
                <input
                  type="range"
                  min={-45}
                  max={45}
                  value={testPitchDeg}
                  onChange={(e) => onTestAngleChange(testYawDeg, Number(e.target.value))}
                  className="w-full accent-amber-400 h-1.5"
                />
              </label>
              <div className="flex items-center gap-1.5 pt-0.5">
                <button
                  type="button"
                  onClick={onTestAutoSweepToggle}
                  className={`flex-1 py-1 rounded text-[11px] font-display font-semibold border ${
                    testAutoSweep
                      ? 'bg-amber-400 text-slate-950 border-amber-300'
                      : 'bg-slate-900 text-slate-300 border-slate-700'
                  }`}
                >
                  {testAutoSweep ? 'Sweep ON' : 'Auto-Sweep'}
                </button>
                <button
                  type="button"
                  onClick={onRecenter}
                  className="px-2.5 py-1 rounded text-[11px] font-display font-semibold bg-slate-900 text-cyan-300 border border-cyan-500/40"
                >
                  Center
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Off-screen / Charging Threat Radar Arc Indicators */}
        {hud.threatIndicators.map((t) => {
          const deg = (t.angleRad * 180) / Math.PI;
          const clampedRadius = hud.isLandscape ? 78 : 94;
          const rad = ((deg - 90) * Math.PI) / 180;
          const tx = Math.cos(rad) * clampedRadius;
          const ty = Math.sin(rad) * clampedRadius;
          return (
            <div
              key={t.id}
              className="absolute w-3 h-3"
              style={{
                transform: `translate(${tx}px, ${ty}px) rotate(${deg}deg)`,
              }}
            >
              <div
                className={`w-0 h-0 border-l-[5px] border-r-[5px] border-b-[9px] border-l-transparent border-r-transparent ${
                  t.charging ? 'border-b-amber-400' : 'border-b-rose-500/80'
                }`}
              />
            </div>
          );
        })}

        {/* Main Center Crosshair SVG */}
        <div className="relative flex items-center justify-center">
          <svg
            viewBox="0 0 120 120"
            className={`w-20 h-20 sm:w-28 sm:h-28 transition-transform duration-100 ${
              hud.targetLocked ? 'scale-110' : 'scale-100'
            }`}
          >
            <circle
              cx="60"
              cy="60"
              r="34"
              fill="none"
              stroke={hud.targetLocked ? '#f43f5e' : '#38bdf8'}
              strokeWidth="1.5"
              strokeDasharray="16 10"
              opacity={hud.targetLocked ? 0.95 : 0.6}
            />
            {hud.isReloading && (
              <circle
                cx="60"
                cy="60"
                r="42"
                fill="none"
                stroke="#f59e0b"
                strokeWidth="3.5"
                strokeLinecap="round"
                strokeDasharray={2 * Math.PI * 42}
                strokeDashoffset={2 * Math.PI * 42 * (1 - hud.reloadProgress)}
                transform="rotate(-90 60 60)"
              />
            )}
            <line
              x1="60"
              y1="16"
              x2="60"
              y2="30"
              stroke={hud.targetLocked ? '#f43f5e' : '#38bdf8'}
              strokeWidth="2"
            />
            <line
              x1="60"
              y1="90"
              x2="60"
              y2="104"
              stroke={hud.targetLocked ? '#f43f5e' : '#38bdf8'}
              strokeWidth="2"
            />
            <line
              x1="16"
              y1="60"
              x2="30"
              y2="60"
              stroke={hud.targetLocked ? '#f43f5e' : '#38bdf8'}
              strokeWidth="2"
            />
            <line
              x1="90"
              y1="60"
              x2="104"
              y2="60"
              stroke={hud.targetLocked ? '#f43f5e' : '#38bdf8'}
              strokeWidth="2"
            />
            <circle
              cx="60"
              cy="60"
              r="2.5"
              fill={hud.targetLocked ? '#fb7185' : '#e0f2fe'}
            />
            {hud.hitMarkerTimer > 0 && (
              <g stroke="#fbbf24" strokeWidth="2.8" strokeLinecap="round">
                <line x1="42" y1="42" x2="50" y2="50" />
                <line x1="78" y1="42" x2="70" y2="50" />
                <line x1="42" y1="78" x2="50" y2="70" />
                <line x1="78" y1="78" x2="70" y2="70" />
              </g>
            )}
          </svg>

          {hud.targetLocked && hud.lockedEnemyType && (
            <div className="absolute -bottom-5 left-1/2 -translate-x-1/2 flex flex-col items-center">
              <span className="font-display text-[10px] font-semibold tracking-wider text-rose-300 uppercase whitespace-nowrap">
                {hud.lockedEnemyType}
              </span>
              <div className="w-16 h-1.5 bg-slate-900/90 rounded-full overflow-hidden border border-rose-500/40 mt-0.5">
                <div
                  className="h-full bg-rose-500 origin-left"
                  style={{ transform: `scaleX(${Math.max(0.08, hud.lockedEnemyHpRatio)})` }}
                />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* BOTTOM THUMB-ZONE WEAPON & MOTION CONTROLS (Adapts to One-Handed / Two-Handed) */}
      <footer className="w-full px-3 pb-3 sm:px-6 sm:pb-4 flex items-end justify-between gap-2">
        {isOneHandLeft ? (
          <>
            <div className="flex flex-col items-start gap-2">
              {combatCluster}
              {ammoReloadCluster}
            </div>
            <div className="flex items-end">{touchFallbackPad}</div>
          </>
        ) : isOneHandRight ? (
          <>
            <div className="flex items-end">{touchFallbackPad}</div>
            <div className="flex flex-col items-end gap-2">
              {combatCluster}
              {ammoReloadCluster}
            </div>
          </>
        ) : (
          <>
            <div className="flex items-end gap-2.5">
              {touchFallbackPad}
              {ammoReloadCluster}
            </div>
            {combatCluster}
          </>
        )}
      </footer>
    </div>
  );
};
