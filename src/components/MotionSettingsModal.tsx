import React from 'react';
import {
  Compass,
  FlaskConical,
  Hand,
  SlidersHorizontal,
  Smartphone,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { HandednessMode, HudSnapshot, MotionSettings } from '../types/game';

interface MotionSettingsModalProps {
  visible: boolean;
  hud: HudSnapshot;
  settings: MotionSettings;
  soundVolume: number;
  isMuted: boolean;
  onSoundVolumeChange: (volume: number) => void;
  onToggleMute: () => void;
  onUpdateSettings: (partial: Partial<MotionSettings>) => void;
  onRequestMotionPermission: () => void;
  onRecenter: () => void;
  onToggleTestMode: () => void;
  onClose: () => void;
}

export const MotionSettingsModal: React.FC<MotionSettingsModalProps> = ({
  visible,
  hud,
  settings,
  soundVolume,
  isMuted,
  onSoundVolumeChange,
  onToggleMute,
  onUpdateSettings,
  onRequestMotionPermission,
  onRecenter,
  onToggleTestMode,
  onClose,
}) => {
  if (!visible) return null;

  const sensorStatusText = hud.mobileTestMode
    ? 'Mobile Test Mode Active (Simulated Gyro Input)'
    : hud.hasLiveSensorData
    ? 'Live Hardware Gyroscope & Orientation Active'
    : hud.motionPermissionState === 'denied'
    ? 'Motion Permission Denied · Touch Fallback Active'
    : hud.motionPermissionState === 'prompt'
    ? 'Tap Enable Motion to Request iOS/Mobile Sensor Access'
    : 'No Hardware Gyro Signal Detected · Touch Fallback Active';

  return (
    <div className="fixed inset-0 z-40 bg-[#040712]/88 flex items-center justify-center p-3 sm:p-4 pointer-events-auto">
      <div className="w-full max-w-md max-h-[90vh] overflow-y-auto bg-[#080f23] border border-cyan-500/35 rounded-2xl p-4 sm:p-5 shadow-2xl">
        <div className="flex items-center justify-between gap-3 mb-3">
          <h2 className="font-display font-bold text-lg sm:text-xl text-white flex items-center gap-2">
            <SlidersHorizontal className="w-5 h-5 text-cyan-400" />
            <span>Motion &amp; Touch Controls</span>
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] rounded-xl bg-slate-900 border border-slate-700 text-slate-300 hover:text-white flex items-center justify-center"
            aria-label="Close Controls Settings"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Live Sensor Diagnostic Banner */}
        <div className="bg-[#050916] border border-slate-800 rounded-xl p-3 mb-3.5 text-xs">
          <div className="flex items-center justify-between gap-2 mb-1">
            <span className="font-display font-semibold text-cyan-300 flex items-center gap-1.5">
              <Smartphone className="w-4 h-4 shrink-0" />
              <span>Sensor Status</span>
            </span>
            <span
              className={`font-mono-num text-[11px] font-semibold ${
                hud.hasLiveSensorData || hud.mobileTestMode
                  ? 'text-emerald-400'
                  : 'text-amber-300'
              }`}
            >
              {hud.mobileTestMode
                ? 'TEST SIM'
                : hud.hasLiveSensorData
                ? 'LIVE'
                : 'TOUCH FALLBACK'}
            </span>
          </div>
          <p className="text-slate-400 leading-snug">{sensorStatusText}</p>
        </div>

        {/* Motion Toggle & Recalibrate Row */}
        <div className="grid grid-cols-2 gap-2 mb-4">
          <button
            type="button"
            onClick={() => {
              if (!settings.enabled) {
                onRequestMotionPermission();
              } else {
                onUpdateSettings({ enabled: false });
              }
            }}
            className={`min-h-[46px] px-3 rounded-xl font-display font-semibold text-sm border transition-colors ${
              settings.enabled
                ? 'bg-cyan-500 text-slate-950 border-cyan-400'
                : 'bg-slate-900 text-slate-300 border-slate-700 hover:border-slate-500'
            }`}
          >
            Motion Aim: {settings.enabled ? 'ON' : 'OFF'}
          </button>

          <button
            type="button"
            onClick={onRecenter}
            className="min-h-[46px] px-3 rounded-xl bg-slate-900 hover:bg-slate-800 border border-cyan-500/40 text-cyan-200 font-display font-semibold text-sm flex items-center justify-center gap-1.5 transition-colors"
          >
            <Compass className="w-4 h-4 text-cyan-400 shrink-0" />
            <span>Center Aim</span>
          </button>
        </div>

        {/* Sound Volume & Mute Controls */}
        <div className="bg-[#050916] border border-slate-800 rounded-xl p-3 mb-3.5">
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-xs text-slate-200 font-medium flex items-center gap-1.5">
              {isMuted || soundVolume <= 0.001 ? (
                <VolumeX className="w-4 h-4 text-rose-400 shrink-0" />
              ) : (
                <Volume2 className="w-4 h-4 text-cyan-400 shrink-0" />
              )}
              <span>Sound Volume</span>
            </span>
            <div className="flex items-center gap-2">
              <span className="font-mono-num text-xs text-cyan-300 font-semibold">
                {isMuted ? 'Muted' : `${Math.round(soundVolume * 100)}%`}
              </span>
              <button
                type="button"
                onClick={onToggleMute}
                className={`min-h-[32px] px-2.5 rounded-lg text-[11px] font-display font-semibold border transition-colors ${
                  isMuted
                    ? 'bg-rose-600/90 text-white border-rose-400'
                    : 'bg-slate-900 text-slate-200 border-slate-700 hover:border-cyan-400'
                }`}
              >
                {isMuted ? 'Unmute' : 'Mute'}
              </button>
            </div>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.02}
            value={isMuted ? 0 : soundVolume}
            onChange={(e) => onSoundVolumeChange(parseFloat(e.target.value))}
            aria-label="Sound Volume"
            className="w-full accent-cyan-400 h-2 bg-slate-800 rounded-lg cursor-pointer"
          />
        </div>

        {/* Sensitivity & Jitter Filtering Sliders */}
        <div className="space-y-3.5 mb-4">
          <div>
            <div className="flex items-center justify-between text-xs mb-1">
              <span className="text-slate-300 font-medium">Aiming Sensitivity</span>
              <span className="font-mono-num text-cyan-300 font-semibold">
                {settings.sensitivity.toFixed(2)}x
              </span>
            </div>
            <input
              type="range"
              min={0.4}
              max={2.2}
              step={0.05}
              value={settings.sensitivity}
              onChange={(e) =>
                onUpdateSettings({ sensitivity: parseFloat(e.target.value) })
              }
              className="w-full accent-cyan-400 h-2 bg-slate-800 rounded-lg cursor-pointer"
            />
          </div>

          <div>
            <div className="flex items-center justify-between text-xs mb-1">
              <span className="text-slate-300 font-medium">
                Jitter Filter (Smoothness)
              </span>
              <span className="font-mono-num text-cyan-300 font-semibold">
                {Math.round(settings.smoothing * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0.1}
              max={0.85}
              step={0.05}
              value={settings.smoothing}
              onChange={(e) =>
                onUpdateSettings({ smoothing: parseFloat(e.target.value) })
              }
              className="w-full accent-cyan-400 h-2 bg-slate-800 rounded-lg cursor-pointer"
            />
          </div>

          <div className="flex items-center justify-between gap-3 pt-1">
            <span className="text-xs text-slate-300 font-medium">
              Invert Vertical Tilt (Pitch)
            </span>
            <button
              type="button"
              onClick={() => onUpdateSettings({ invertY: !settings.invertY })}
              className={`min-h-[38px] px-3.5 rounded-lg text-xs font-display font-semibold border transition-colors ${
                settings.invertY
                  ? 'bg-cyan-500 text-slate-950 border-cyan-400'
                  : 'bg-slate-900 text-slate-300 border-slate-700'
              }`}
            >
              {settings.invertY ? 'Inverted' : 'Standard'}
            </button>
          </div>
        </div>

        {/* One-Handed / Two-Handed Layout Mode */}
        <div className="mb-4">
          <div className="flex items-center gap-1.5 text-xs text-slate-300 font-medium mb-1.5">
            <Hand className="w-3.5 h-3.5 text-cyan-400" />
            <span>Thumb Layout (One-Handed / Two-Handed)</span>
          </div>
          <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#040712] rounded-xl border border-slate-800">
            {(
              [
                ['two-handed', 'Two-Hand'],
                ['one-handed-right', '1-Hand Right'],
                ['one-handed-left', '1-Hand Left'],
              ] as Array<[HandednessMode, string]>
            ).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                onClick={() => onUpdateSettings({ handedness: mode })}
                className={`min-h-[38px] px-2 rounded-lg text-xs font-display font-semibold transition-colors whitespace-nowrap ${
                  settings.handedness === mode
                    ? 'bg-cyan-500 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Mobile Test Mode Toggle (for desktop verification without faking real sensors) */}
        <div className="bg-[#050916] border border-slate-800 rounded-xl p-3 mb-4 flex items-center justify-between gap-3">
          <div>
            <div className="text-xs font-display font-semibold text-amber-300 flex items-center gap-1.5">
              <FlaskConical className="w-3.5 h-3.5 shrink-0" />
              <span>Mobile Motion Test Mode</span>
            </div>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Simulate virtual phone yaw &amp; pitch tilt to test gyro aiming and sensitivity.
            </p>
          </div>
          <button
            type="button"
            onClick={onToggleTestMode}
            className={`min-h-[40px] px-3 rounded-lg text-xs font-display font-bold border shrink-0 transition-colors ${
              hud.mobileTestMode
                ? 'bg-amber-400 text-slate-950 border-amber-300'
                : 'bg-slate-900 text-slate-300 border-slate-700 hover:border-amber-400'
            }`}
          >
            {hud.mobileTestMode ? 'Active' : 'Enable'}
          </button>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="w-full min-h-[46px] rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-display font-bold text-sm"
        >
          Apply &amp; Return
        </button>
      </div>
    </div>
  );
};
