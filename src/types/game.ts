export type GamePhase = 'title' | 'loading' | 'playing' | 'paused' | 'gameover';

export type GameMode = 'drone-invasion' | 'alien-combat' | 'gyro-practice';

export type DifficultyLevel = 'recruit' | 'vanguard' | 'omega';

export type ArMode = 'webxr' | 'camera-sim' | 'holo-arena';

export type AlienType = 'scout' | 'stalker' | 'warden';

export type HandednessMode = 'two-handed' | 'one-handed-right' | 'one-handed-left';

export interface GameModeConfig {
  id: GameMode;
  label: string;
  shortLabel: string;
  description: string;
}

export const GAME_MODES: Record<GameMode, GameModeConfig> = {
  'drone-invasion': {
    id: 'drone-invasion',
    label: 'Solo Drone Invasion',
    shortLabel: 'Solo Drones',
    description: 'Aerial flying drones swarm across your room in AR view.',
  },
  'alien-combat': {
    id: 'alien-combat',
    label: 'Moving Alien Combat',
    shortLabel: 'Alien Combat',
    description: 'Multi-class alien waves with cover, dodging, and boss units.',
  },
  'gyro-practice': {
    id: 'gyro-practice',
    label: 'Gyro Aim Practice',
    shortLabel: 'Practice',
    description: 'Infinite shields · Track moving drones by rotating your phone.',
  },
};

export interface MotionSettings {
  enabled: boolean;
  sensitivity: number; // 0.4 to 2.2
  smoothing: number; // 0.1 to 0.85 (higher = smoother/heavier filtering)
  invertY: boolean;
  handedness: HandednessMode;
}

export interface DifficultyConfig {
  id: DifficultyLevel;
  label: string;
  subtitle: string;
  enemyHpMultiplier: number;
  enemySpeedMultiplier: number;
  enemyDamageMultiplier: number;
  attackRateMultiplier: number;
  maxSimultaneousMultiplier: number;
  scoreMultiplier: number;
}

export const DIFFICULTIES: Record<DifficultyLevel, DifficultyConfig> = {
  recruit: {
    id: 'recruit',
    label: 'Recruit',
    subtitle: 'Standard hull plating · Balanced attack speed',
    enemyHpMultiplier: 0.85,
    enemySpeedMultiplier: 0.85,
    enemyDamageMultiplier: 0.75,
    attackRateMultiplier: 0.8,
    maxSimultaneousMultiplier: 0.85,
    scoreMultiplier: 1.0,
  },
  vanguard: {
    id: 'vanguard',
    label: 'Vanguard',
    subtitle: 'Reinforced chitin · Aggressive flank maneuvers',
    enemyHpMultiplier: 1.0,
    enemySpeedMultiplier: 1.05,
    enemyDamageMultiplier: 1.0,
    attackRateMultiplier: 1.0,
    maxSimultaneousMultiplier: 1.0,
    scoreMultiplier: 1.5,
  },
  omega: {
    id: 'omega',
    label: 'Omega',
    subtitle: 'Apex invasion swarm · Relentless plasma barrage',
    enemyHpMultiplier: 1.3,
    enemySpeedMultiplier: 1.25,
    enemyDamageMultiplier: 1.35,
    attackRateMultiplier: 1.3,
    maxSimultaneousMultiplier: 1.25,
    scoreMultiplier: 2.25,
  },
};

export interface HudSnapshot {
  health: number;
  maxHealth: number;
  ammo: number;
  maxAmmo: number;
  isReloading: boolean;
  reloadProgress: number; // 0 to 1
  specialCharge: number; // 0 to 100
  specialReady: boolean;
  score: number;
  highScore: number;
  wave: number;
  enemiesRemainingInWave: number;
  activeEnemyCount: number;
  combo: number;
  shotsFired: number;
  shotsHit: number;
  kills: number;
  targetLocked: boolean;
  lockedEnemyType: AlienType | null;
  lockedEnemyHpRatio: number;
  gameMode: GameMode;
  arMode: ArMode;
  xrHitTestActive: boolean;
  webXrSupported: boolean;
  cameraActive: boolean;
  motionEnabled: boolean;
  motionPermissionState: 'unknown' | 'granted' | 'denied' | 'prompt';
  hasLiveSensorData: boolean;
  gyroAvailable: boolean;
  mobileTestMode: boolean;
  isLandscape: boolean;
  isFullscreen: boolean;
  practiceTargetTimeSec: number;
  waveBannerText: string | null;
  hitMarkerTimer: number;
  damageFlashTimer: number;
  specialFlashTimer: number;
  threatIndicators: Array<{ id: number; angleRad: number; charging: boolean }>;
}
