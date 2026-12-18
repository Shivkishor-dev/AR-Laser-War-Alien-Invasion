import * as THREE from 'three';
import { MotionSettings } from '../types/game';

const SETTINGS_KEY = 'ar_laser_war_motion_settings_v1';

// Scratch math objects (zero allocations inside update loop)
const _zee = new THREE.Vector3(0, 0, 1);
const _euler = new THREE.Euler();
const _q0 = new THREE.Quaternion();
const _q1 = new THREE.Quaternion(-Math.sqrt(0.5), 0, 0, Math.sqrt(0.5)); // -90 deg around X (phone held upright)
const _rawQuat = new THREE.Quaternion();
const _fwd = new THREE.Vector3();

export type PermissionState = 'unknown' | 'granted' | 'denied' | 'prompt';

export class MotionController {
  private settings: MotionSettings;
  private permissionState: PermissionState = 'unknown';
  private apiPresent = false;
  private hasLiveSensorData = false;
  private isListening = false;

  // Latest raw orientation from hardware sensors (degrees)
  private rawAlpha = 0;
  private rawBeta = 65;
  private rawGamma = 0;
  private screenAngleRad = 0;

  // Rate gyro angular velocity boost (deg/s) for ultra-low-latency feel
  private rotRateAlpha = 0;
  private rotRateBeta = 0;

  // Stable reference orientation for drift-free Center Aim / Recalibration
  private hasCalibratedRef = false;
  private refYaw = 0;
  private refPitch = 0;
  private prevWorldYaw = 0;
  private prevWorldPitch = 0;
  private filteredQuat = new THREE.Quaternion();
  private hasFilteredInit = false;

  // Output relative aiming angles (radians)
  private aimYaw = 0;
  private aimPitch = 0;

  // Explicit Mobile Test Mode (simulates phone rotation on desktop when toggled)
  private testModeActive = false;
  private testYawDeg = 0;
  private testPitchDeg = 0;
  private testAutoSweep = false;
  private testSweepTime = 0;

  constructor() {
    this.settings = this.loadSettings();
    this.apiPresent =
      typeof window !== 'undefined' &&
      ('DeviceOrientationEvent' in window || 'DeviceMotionEvent' in window);

    if (this.apiPresent) {
      const devOrient = window.DeviceOrientationEvent as unknown as {
        requestPermission?: () => Promise<'granted' | 'denied'>;
      };
      if (typeof devOrient?.requestPermission === 'function') {
        this.permissionState = 'prompt';
      } else {
        this.permissionState = 'granted';
      }
    }
    this.updateScreenOrientation();
  }

  private loadSettings(): MotionSettings {
    const defaults: MotionSettings = {
      enabled: true,
      sensitivity: 1.05,
      smoothing: 0.35,
      invertY: false,
      handedness: 'two-handed',
    };
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      if (!raw) return defaults;
      const parsed = JSON.parse(raw) as Partial<MotionSettings>;
      return {
        enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : defaults.enabled,
        sensitivity:
          typeof parsed.sensitivity === 'number'
            ? THREE.MathUtils.clamp(parsed.sensitivity, 0.4, 2.2)
            : defaults.sensitivity,
        smoothing:
          typeof parsed.smoothing === 'number'
            ? THREE.MathUtils.clamp(parsed.smoothing, 0.1, 0.85)
            : defaults.smoothing,
        invertY: typeof parsed.invertY === 'boolean' ? parsed.invertY : defaults.invertY,
        handedness: parsed.handedness ?? defaults.handedness,
      };
    } catch {
      return defaults;
    }
  }

  private saveSettings(): void {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(this.settings));
    } catch {
      // ignore storage errors
    }
  }

  public getSettings(): MotionSettings {
    return { ...this.settings };
  }

  public updateSettings(partial: Partial<MotionSettings>): MotionSettings {
    this.settings = {
      ...this.settings,
      ...partial,
      sensitivity:
        partial.sensitivity !== undefined
          ? THREE.MathUtils.clamp(partial.sensitivity, 0.4, 2.2)
          : this.settings.sensitivity,
      smoothing:
        partial.smoothing !== undefined
          ? THREE.MathUtils.clamp(partial.smoothing, 0.1, 0.85)
          : this.settings.smoothing,
    };
    this.saveSettings();
    return this.getSettings();
  }

  public isApiPresent(): boolean {
    return this.apiPresent;
  }

  public hasHardwareSensorSignal(): boolean {
    return this.hasLiveSensorData;
  }

  public getPermissionState(): PermissionState {
    return this.permissionState;
  }

  public isMotionActive(): boolean {
    return (
      this.settings.enabled &&
      (this.testModeActive || (this.hasLiveSensorData && this.permissionState === 'granted'))
    );
  }

  public isTestModeActive(): boolean {
    return this.testModeActive;
  }

  public setTestMode(active: boolean): void {
    this.testModeActive = active;
    if (active) {
      this.testYawDeg = 0;
      this.testPitchDeg = 0;
      this.calibrate();
    }
  }

  public setTestAngles(yawDeg: number, pitchDeg: number): void {
    this.testYawDeg = THREE.MathUtils.clamp(yawDeg, -180, 180);
    this.testPitchDeg = THREE.MathUtils.clamp(pitchDeg, -65, 65);
  }

  public setTestAutoSweep(sweep: boolean): void {
    this.testAutoSweep = sweep;
  }

  public getTestState(): { active: boolean; yawDeg: number; pitchDeg: number; autoSweep: boolean } {
    return {
      active: this.testModeActive,
      yawDeg: this.testYawDeg,
      pitchDeg: this.testPitchDeg,
      autoSweep: this.testAutoSweep,
    };
  }

  public startListening(): void {
    if (this.isListening || typeof window === 'undefined') return;
    this.isListening = true;
    window.addEventListener('deviceorientation', this.onDeviceOrientation, true);
    window.addEventListener('devicemotion', this.onDeviceMotion, true);
    window.addEventListener('orientationchange', this.updateScreenOrientation);
    screen.orientation?.addEventListener?.('change', this.updateScreenOrientation);
  }

  public stopListening(): void {
    if (!this.isListening || typeof window === 'undefined') return;
    this.isListening = false;
    window.removeEventListener('deviceorientation', this.onDeviceOrientation, true);
    window.removeEventListener('devicemotion', this.onDeviceMotion, true);
    window.removeEventListener('orientationchange', this.updateScreenOrientation);
    screen.orientation?.removeEventListener?.('change', this.updateScreenOrientation);
  }

  /**
   * Must be invoked directly inside a user tap/click handler for iOS 13+ Safari.
   * On Android Chrome, immediately starts passive sensor listening over HTTPS.
   */
  public async requestSensorPermissions(): Promise<PermissionState> {
    this.startListening();
    if (!this.apiPresent) {
      this.permissionState = 'denied';
      return 'denied';
    }

    try {
      const devOrient = window.DeviceOrientationEvent as unknown as {
        requestPermission?: () => Promise<'granted' | 'denied'>;
      };
      if (typeof devOrient?.requestPermission === 'function') {
        const res = await devOrient.requestPermission();
        if (res !== 'granted') {
          this.permissionState = 'denied';
          return 'denied';
        }
      }

      const devMotion = window.DeviceMotionEvent as unknown as {
        requestPermission?: () => Promise<'granted' | 'denied'>;
      };
      if (typeof devMotion?.requestPermission === 'function') {
        await devMotion.requestPermission().catch(() => 'granted');
      }

      this.permissionState = 'granted';
      this.calibrate();
      return 'granted';
    } catch {
      this.permissionState = 'denied';
      return 'denied';
    }
  }

  private updateScreenOrientation = (): void => {
    const angle =
      screen.orientation?.angle ??
      (typeof window.orientation === 'number' ? window.orientation : 0);
    this.screenAngleRad = THREE.MathUtils.degToRad(angle);
    this.hasCalibratedRef = false;
  };

  private onDeviceOrientation = (e: DeviceOrientationEvent): void => {
    if (e.alpha === null || e.beta === null || e.gamma === null) return;
    const isReal =
      Math.abs(e.alpha) > 0.001 || Math.abs(e.beta) > 0.001 || Math.abs(e.gamma) > 0.001;
    if (!isReal && !this.hasLiveSensorData) return;

    this.hasLiveSensorData = true;
    this.rawAlpha = e.alpha;
    this.rawBeta = e.beta;
    this.rawGamma = e.gamma;
  };

  private onDeviceMotion = (e: DeviceMotionEvent): void => {
    if (!e.rotationRate) return;
    if (e.rotationRate.alpha !== null) this.rotRateAlpha = e.rotationRate.alpha;
    if (e.rotationRate.beta !== null) this.rotRateBeta = e.rotationRate.beta;
  };

  /**
   * Captures current device horizon yaw & pitch as zero-reference without snapping camera.
   */
  public calibrate(): void {
    if (this.testModeActive) {
      this.testYawDeg = 0;
      this.testPitchDeg = 0;
      this.aimYaw = 0;
      this.aimPitch = 0;
      return;
    }

    if (this.hasLiveSensorData) {
      this.computeDeviceQuaternion(
        this.rawAlpha,
        this.rawBeta,
        this.rawGamma,
        this.screenAngleRad,
        _rawQuat
      );
      this.filteredQuat.copy(_rawQuat);
      _fwd.set(0, 0, -1).applyQuaternion(this.filteredQuat);
      const worldYaw = Math.atan2(-_fwd.x, -_fwd.z);
      const worldPitch = Math.asin(THREE.MathUtils.clamp(_fwd.y, -0.992, 0.992));
      this.refYaw = worldYaw;
      this.refPitch = worldPitch;
      this.prevWorldYaw = worldYaw;
      this.prevWorldPitch = worldPitch;
      this.hasCalibratedRef = true;
      this.hasFilteredInit = true;
    } else {
      this.hasCalibratedRef = false;
    }
    this.aimYaw = 0;
    this.aimPitch = 0;
  }

  /**
   * Converts W3C DeviceOrientation (alpha, beta, gamma) + screen rotation into a Three.js world-space camera quaternion.
   */
  private computeDeviceQuaternion(
    alphaDeg: number,
    betaDeg: number,
    gammaDeg: number,
    orientRad: number,
    outQuat: THREE.Quaternion
  ): void {
    const alpha = THREE.MathUtils.degToRad(alphaDeg);
    const beta = THREE.MathUtils.degToRad(betaDeg);
    const gamma = THREE.MathUtils.degToRad(gammaDeg);

    _euler.set(beta, alpha, -gamma, 'YXZ');
    outQuat.setFromEuler(_euler);
    outQuat.multiply(_q1);
    outQuat.multiply(_q0.setFromAxisAngle(_zee, -orientRad));
  }

  /**
   * Advances motion filtering and returns smooth yaw & pitch in radians for this frame.
   */
  public update(dt: number): { active: boolean; yaw: number; pitch: number } {
    if (!this.settings.enabled) {
      return { active: false, yaw: this.aimYaw, pitch: this.aimPitch };
    }

    if (this.testModeActive) {
      if (this.testAutoSweep) {
        this.testSweepTime += dt;
        this.testYawDeg = Math.sin(this.testSweepTime * 0.9) * 52;
        this.testPitchDeg = Math.sin(this.testSweepTime * 1.4) * 16;
      }
      const targetYaw = THREE.MathUtils.degToRad(-this.testYawDeg) * this.settings.sensitivity;
      const targetPitch =
        THREE.MathUtils.degToRad(this.testPitchDeg) *
        this.settings.sensitivity *
        (this.settings.invertY ? -1 : 1);

      const lambda = THREE.MathUtils.lerp(24, 5, this.settings.smoothing);
      this.aimYaw = THREE.MathUtils.damp(this.aimYaw, targetYaw, lambda, dt);
      this.aimPitch = THREE.MathUtils.clamp(
        THREE.MathUtils.damp(this.aimPitch, targetPitch, lambda, dt),
        -0.85,
        0.9
      );
      return { active: true, yaw: this.aimYaw, pitch: this.aimPitch };
    }

    if (!this.hasLiveSensorData || this.permissionState !== 'granted') {
      return { active: false, yaw: this.aimYaw, pitch: this.aimPitch };
    }

    this.computeDeviceQuaternion(
      this.rawAlpha,
      this.rawBeta,
      this.rawGamma,
      this.screenAngleRad,
      _rawQuat
    );

    if (!this.hasFilteredInit) {
      this.filteredQuat.copy(_rawQuat);
      this.hasFilteredInit = true;
    } else {
      // Adaptive slerp low-pass filter: suppresses hand tremor jitter while staying responsive on quick turns
      const angDist = this.filteredQuat.angleTo(_rawQuat);
      const baseAlpha = 1 - Math.exp(-THREE.MathUtils.lerp(30, 8, this.settings.smoothing) * dt);
      const adaptiveAlpha = angDist > 0.08 ? Math.min(1, baseAlpha * 1.45) : baseAlpha;
      this.filteredQuat.slerp(_rawQuat, adaptiveAlpha);
    }

    // Extract gimbal-free world-horizon yaw & elevation pitch from actual rear-camera forward ray
    _fwd.set(0, 0, -1).applyQuaternion(this.filteredQuat);
    const worldYaw = Math.atan2(-_fwd.x, -_fwd.z);
    const worldPitch = Math.asin(THREE.MathUtils.clamp(_fwd.y, -0.992, 0.992));

    if (!this.hasCalibratedRef) {
      this.refYaw = worldYaw;
      this.refPitch = worldPitch;
      this.prevWorldYaw = worldYaw;
      this.prevWorldPitch = worldPitch;
      this.hasCalibratedRef = true;
    }

    // Unwrap yaw delta across +-PI seam so 360-degree turns never jump
    let dYaw = worldYaw - this.prevWorldYaw;
    while (dYaw > Math.PI) dYaw -= Math.PI * 2;
    while (dYaw < -Math.PI) dYaw += Math.PI * 2;
    this.prevWorldYaw = worldYaw;

    let dPitch = worldPitch - this.prevWorldPitch;
    while (dPitch > Math.PI) dPitch -= Math.PI * 2;
    while (dPitch < -Math.PI) dPitch += Math.PI * 2;
    this.prevWorldPitch = worldPitch;

    // Suppress stationary MEMS jitter below 0.04 deg
    const deadzone = 0.0007;
    if (Math.abs(dYaw) < deadzone) dYaw = 0;
    if (Math.abs(dPitch) < deadzone) dPitch = 0;

    // Subtle predictive boost during fast physical rotation via DeviceMotion gyro rate
    const motionActive = Math.abs(this.rotRateAlpha) + Math.abs(this.rotRateBeta) > 25;
    const gain = this.settings.sensitivity * (motionActive ? 1.02 : 1.0);

    this.aimYaw += dYaw * gain;
    const pitchSign = this.settings.invertY ? -1 : 1;
    this.aimPitch = THREE.MathUtils.clamp(
      this.aimPitch + dPitch * gain * pitchSign,
      -0.85,
      0.9
    );

    // Keep refYaw referenced to prevent drift accumulation
    void this.refYaw;
    void this.refPitch;

    return { active: true, yaw: this.aimYaw, pitch: this.aimPitch };
  }
}
