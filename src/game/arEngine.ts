import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { soundEngine } from '../audio/soundEngine';
import {
  AlienType,
  ArMode,
  DIFFICULTIES,
  DifficultyLevel,
  GameMode,
  GamePhase,
  HudSnapshot,
  MotionSettings,
} from '../types/game';
import {
  AlienGeometryCache,
  AlienInstance,
  createAlienEnemy,
} from './alienFactory';
import { BattlefieldWorld } from './battlefieldWorld';
import { LaserBlasterRig } from './laserGun';
import { createMaterialPalette, MaterialPalette } from './materials';
import { MotionController } from './motionController';
import { VfxPool } from './vfxPool';

const HIGH_SCORE_KEY = 'ar_laser_war_high_score_v1';

// Pre-allocated scratch math helpers (zero GC inside render loop)
const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _vec3C = new THREE.Vector3();
const _ndc = new THREE.Vector2();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');

function detectSoftwareGl(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class ArLaserGameEngine {
  private readonly container: HTMLElement;
  private readonly videoEl: HTMLVideoElement;
  private readonly onHudUpdate: (snapshot: HudSnapshot) => void;
  private readonly onPhaseChange: (phase: GamePhase) => void;

  private readonly isSoftwareGl: boolean;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly palette: MaterialPalette;
  private readonly alienGeos: AlienGeometryCache;
  private readonly blaster: LaserBlasterRig;
  private readonly vfx: VfxPool;
  private readonly raycaster: THREE.Raycaster;
  private readonly coverRaycaster: THREE.Raycaster;

  // Virtual moving 3D sci-fi battlefield environment (shown in holo-arena mode)
  private readonly battlefield: BattlefieldWorld;
  private readonly holoFog = new THREE.FogExp2(0x050a18, 0.026);

  // Showcase enemies for Title screen
  private readonly showcaseGroup: THREE.Group;
  private showcaseAliens: AlienInstance[] = [];

  // Active gameplay state
  private phase: GamePhase = 'title';
  private gameMode: GameMode = 'drone-invasion';
  private difficulty: DifficultyLevel = 'vanguard';
  private arMode: ArMode = 'holo-arena';
  private webXrSupported = false;
  private cameraStream: MediaStream | null = null;
  private cameraActive = false;
  private xrSession: XRSession | null = null;
  private xrHitTestSource: XRHitTestSource | null = null;
  private xrRefSpace: XRReferenceSpace | null = null;
  private xrHitTestActive = false;
  private hasXrAnchor = false;
  private readonly xrAnchorOrigin = new THREE.Vector3(0, 0, 0);
  private practiceLastSpawnMs = 0;
  private practiceTargetTimeSec = 0;

  private aliens: AlienInstance[] = [];
  private health = 100;
  private maxHealth = 100;
  private ammo = 12;
  private maxAmmo = 12;
  private isReloading = false;
  private reloadTimer = 0;
  private readonly reloadDuration = 0.95;
  private fireCooldown = 0;
  private emptyClickCooldown = 0;

  private score = 0;
  private highScore = 0;
  private wave = 1;
  private enemiesToSpawnInWave = 0;
  private spawnTimer = 0;
  private waveClearPauseTimer = 0;
  private waveBannerText: string | null = null;
  private waveBannerTimer = 0;

  private combo = 1;
  private comboDecayTimer = 0;
  private shotsFired = 0;
  private shotsHit = 0;
  private kills = 0;

  // Game feel timers
  private hitstopTimer = 0;
  private shakeIntensity = 0;
  private hitMarkerTimer = 0;
  private damageFlashTimer = 0;
  private specialFlashTimer = 0;

  // Special Attack (Ion Nova Surge) charge 0..100
  private specialCharge = 45;

  // Aiming / Camera orientation (Camera-Sim & Holo-Arena)
  private yaw = 0;
  private pitch = 0.04;
  private targetYaw = 0;
  private targetPitch = 0.04;
  private touchYawOffset = 0;
  private touchPitchOffset = 0;

  // Hardware Gyroscope & DeviceOrientation motion controller
  public readonly motion: MotionController;
  private virtualStickX = 0;
  private virtualStickY = 0;

  // Keyboard & pointer inputs
  private readonly heldKeys = new Set<string>();
  private isDraggingLook = false;
  private dragStartX = 0;
  private dragStartY = 0;
  private dragMoved = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private autoFireHeld = false;

  // Cached center-reticle raycast state & zero-GC scratch list
  private readonly hitProxyScratch: THREE.Object3D[] = [];
  private currentTargetLocked = false;
  private currentLockedAlien: AlienInstance | null = null;
  private currentAimDistance = 18;

  // Timing & loop control
  private frameId = 0;
  private lastTimeMs = 0;
  private disposed = false;
  private hudEmitAccum = 0;
  private envRT: THREE.WebGLRenderTarget | null = null;

  constructor(
    container: HTMLElement,
    videoEl: HTMLVideoElement,
    onHudUpdate: (snapshot: HudSnapshot) => void,
    onPhaseChange: (phase: GamePhase) => void
  ) {
    this.container = container;
    this.videoEl = videoEl;
    this.onHudUpdate = onHudUpdate;
    this.onPhaseChange = onPhaseChange;

    try {
      const stored = localStorage.getItem(HIGH_SCORE_KEY);
      if (stored) this.highScore = Math.max(0, parseInt(stored, 10) || 0);
    } catch {
      this.highScore = 0;
    }

    this.isSoftwareGl = detectSoftwareGl();

    const width = Math.max(1, container.clientWidth || window.innerWidth);
    const height = Math.max(1, container.clientHeight || window.innerHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      alpha: true,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
    );
    this.renderer.setSize(width, height);
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.xr.enabled = true;

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(65, width / height, 0.08, 120);
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.camera);

    // Mandatory studio environment reflection map on every device
    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envRT = pmremGenerator.fromScene(roomEnv, 0.04);
    this.scene.environment = this.envRT.texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    // Warm/Cool 3-point lighting rig
    const hemiLight = new THREE.HemisphereLight(0x7dd3fc, 0x1e1b4b, 0.9);
    this.scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff1e6, 2.2);
    keyLight.position.set(6, 10, 7);
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x06b6d4, 1.4);
    rimLight.position.set(-7, 4, -8);
    this.scene.add(rimLight);

    this.palette = createMaterialPalette(this.renderer);
    this.alienGeos = new AlienGeometryCache();
    this.blaster = new LaserBlasterRig(this.palette);
    this.camera.add(this.blaster.root);
    this.blaster.root.visible = false;

    this.vfx = new VfxPool(this.scene);
    this.motion = new MotionController();

    this.raycaster = new THREE.Raycaster();
    this.raycaster.layers.set(1);
    this.coverRaycaster = new THREE.Raycaster();
    this.coverRaycaster.layers.set(2);

    // Build moving 3D sci-fi battlefield environment
    this.battlefield = new BattlefieldWorld(this.palette);
    this.scene.add(this.battlefield.root);

    // Build Title Screen live 3D alien showcase
    this.showcaseGroup = new THREE.Group();
    this.buildTitleShowcase();
    this.scene.add(this.showcaseGroup);

    this.applyArVisualMode('holo-arena');

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.checkHardwareCapabilities();
    this.bindEvents();
    this.lastTimeMs = performance.now();
    this.startLoop();
    this.emitHud();
  }

  private buildTitleShowcase(): void {
    const scout = createAlienEnemy('scout', this.palette, this.alienGeos, 1, 1, 1, 1);
    scout.group.position.set(-1.6, 0.35, -4.4);
    this.showcaseGroup.add(scout.group);

    const warden = createAlienEnemy('warden', this.palette, this.alienGeos, 1, 1, 1, 1);
    warden.group.position.set(0, 0.55, -5.2);
    this.showcaseGroup.add(warden.group);

    const stalker = createAlienEnemy('stalker', this.palette, this.alienGeos, 1, 1, 1, 1);
    stalker.group.position.set(1.65, 0.25, -4.3);
    this.showcaseGroup.add(stalker.group);

    this.showcaseAliens = [scout, warden, stalker];
  }

  private async checkHardwareCapabilities(): Promise<void> {
    if (this.motion.isApiPresent() && this.motion.getPermissionState() === 'granted') {
      this.motion.startListening();
    }
    if (typeof navigator !== 'undefined' && 'xr' in navigator && navigator.xr) {
      try {
        this.webXrSupported = await navigator.xr.isSessionSupported('immersive-ar');
      } catch {
        this.webXrSupported = false;
      }
    }
    this.emitHud();
  }

  private applyArVisualMode(mode: ArMode): void {
    this.arMode = mode;
    if (mode === 'holo-arena') {
      this.battlefield.root.visible = true;
      this.scene.background = new THREE.Color(0x050a18);
      this.scene.fog = this.holoFog;
      this.videoEl.style.opacity = '0';
    } else {
      // Transparent Three.js canvas over real camera feed or WebXR passthrough
      this.battlefield.root.visible = false;
      this.scene.background = null;
      this.scene.fog = null;
      this.videoEl.style.opacity = mode === 'camera-sim' ? '1' : '0';
    }
    this.emitHud();
  }

  public async tryActivateCameraAr(preferWebXr = false, domOverlayEl?: HTMLElement | null): Promise<ArMode> {
    // 1. Try true WebXR immersive-ar if requested and supported
    if (preferWebXr && this.webXrSupported && navigator.xr) {
      try {
        const init: XRSessionInit = {
          optionalFeatures: ['local-floor', 'hit-test', 'dom-overlay'],
        };
        if (domOverlayEl) {
          (init as XRSessionInit & { domOverlay?: { root: HTMLElement } }).domOverlay = {
            root: domOverlayEl,
          };
        }
        const session = await navigator.xr.requestSession('immersive-ar', init);
        this.xrSession = session;
        this.xrHitTestActive = false;
        this.hasXrAnchor = false;
        this.xrAnchorOrigin.set(0, 0, 0);

        try {
          this.renderer.xr.setReferenceSpaceType('local-floor');
        } catch {
          this.renderer.xr.setReferenceSpaceType('local');
        }

        await this.renderer.xr.setSession(session);
        this.xrRefSpace = this.renderer.xr.getReferenceSpace();

        // Setup WebXR real-world surface hit-testing when available
        if (typeof session.requestHitTestSource === 'function') {
          try {
            const viewerSpace = await session.requestReferenceSpace('viewer');
            this.xrHitTestSource = (await session.requestHitTestSource({ space: viewerSpace })) ?? null;
          } catch {
            this.xrHitTestSource = null;
          }
        }

        session.addEventListener('end', () => {
          this.xrHitTestSource?.cancel?.();
          this.xrHitTestSource = null;
          this.xrRefSpace = null;
          this.xrHitTestActive = false;
          this.xrSession = null;
          this.renderer.setAnimationLoop(null);
          if (!this.disposed) {
            this.applyArVisualMode(this.cameraActive ? 'camera-sim' : 'holo-arena');
            this.startLoop();
          }
        });

        this.applyArVisualMode('webxr');
        this.startXrLoop();
        return 'webxr';
      } catch {
        // Fall through to Camera AR-Sim
      }
    }

    // 2. Try rear camera live feed (Camera AR-Sim Mode)
    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
      try {
        if (!this.cameraStream) {
          this.cameraStream = await navigator.mediaDevices.getUserMedia({
            audio: false,
            video: {
              facingMode: { ideal: 'environment' },
              width: { ideal: 1280 },
              height: { ideal: 720 },
            },
          });
        }
        this.videoEl.srcObject = this.cameraStream;
        await this.videoEl.play();
        this.cameraActive = true;
        this.applyArVisualMode('camera-sim');
        await this.tryEnableGyro();
        return 'camera-sim';
      } catch {
        this.cameraActive = false;
      }
    }

    // 3. Fallback to Virtual Holo-Arena Mode
    this.applyArVisualMode('holo-arena');
    return 'holo-arena';
  }

  public switchToHoloArena(): void {
    if (this.xrSession) {
      this.xrSession.end().catch(() => {});
      this.xrSession = null;
    }
    this.applyArVisualMode('holo-arena');
  }

  public async tryEnableGyro(): Promise<boolean> {
    const state = await this.motion.requestSensorPermissions();
    if (state === 'granted') {
      this.motion.updateSettings({ enabled: true });
      this.recenterAim();
      this.emitHud();
      return true;
    }
    this.emitHud();
    return false;
  }

  public toggleMotionEnabled(): boolean {
    const next = !this.motion.getSettings().enabled;
    this.motion.updateSettings({ enabled: next });
    if (next) {
      this.motion.requestSensorPermissions().then(() => {
        this.recenterAim();
        this.emitHud();
      });
    } else {
      this.touchYawOffset = this.yaw;
      this.touchPitchOffset = this.pitch;
      this.targetYaw = this.yaw;
      this.targetPitch = this.pitch;
    }
    this.emitHud();
    return next;
  }

  public updateMotionSettings(partial: Partial<MotionSettings>): MotionSettings {
    const updated = this.motion.updateSettings(partial);
    this.emitHud();
    return updated;
  }

  public setMobileTestMode(active: boolean): void {
    this.motion.setTestMode(active);
    this.recenterAim();
    this.emitHud();
  }

  public setVirtualStickAim(x: number, y: number): void {
    this.virtualStickX = THREE.MathUtils.clamp(x, -1, 1);
    this.virtualStickY = THREE.MathUtils.clamp(y, -1, 1);
  }

  public recenterAim(): void {
    this.motion.calibrate();
    this.touchYawOffset = 0;
    this.touchPitchOffset = 0.04;
    this.targetYaw = 0;
    this.targetPitch = 0.04;
    this.yaw = 0;
    this.pitch = 0.04;
    this.emitHud();
  }

  public setDifficulty(diff: DifficultyLevel): void {
    this.difficulty = diff;
  }

  public setGameMode(mode: GameMode): void {
    this.gameMode = mode;
    this.emitHud();
  }

  public startNewGame(difficulty: DifficultyLevel, mode?: GameMode): void {
    this.difficulty = difficulty;
    if (mode) this.gameMode = mode;
    this.clearActiveAliens();
    this.vfx.clearEnemyBolts();

    this.health = this.maxHealth;
    this.ammo = this.maxAmmo;
    this.isReloading = false;
    this.reloadTimer = 0;
    this.fireCooldown = 0;
    this.specialCharge = 50;

    this.score = 0;
    this.wave = 1;
    this.combo = 1;
    this.comboDecayTimer = 0;
    this.shotsFired = 0;
    this.shotsHit = 0;
    this.kills = 0;
    this.hitstopTimer = 0;
    this.shakeIntensity = 0;
    this.hitMarkerTimer = 0;
    this.damageFlashTimer = 0;
    this.specialFlashTimer = 0;
    this.practiceLastSpawnMs = performance.now();
    this.practiceTargetTimeSec = 0;

    this.showcaseGroup.visible = false;
    this.blaster.root.visible = true;
    this.currentLockedAlien = null;
    this.currentTargetLocked = false;
    this.currentAimDistance = 18;
    this.recenterAim();

    this.beginWave(1);
    this.setPhase('playing');
  }

  public pauseGame(): void {
    if (this.phase === 'playing') {
      this.autoFireHeld = false;
      this.heldKeys.clear();
      this.setPhase('paused');
    }
  }

  public resumeGame(): void {
    if (this.phase === 'paused') {
      this.setPhase('playing');
    }
  }

  public returnToTitle(): void {
    this.clearActiveAliens();
    this.vfx.clearEnemyBolts();
    this.blaster.root.visible = false;
    this.showcaseGroup.visible = true;
    this.autoFireHeld = false;
    this.heldKeys.clear();
    this.currentLockedAlien = null;
    this.currentTargetLocked = false;
    this.currentAimDistance = 18;
    if (this.xrSession) {
      this.xrSession.end().catch(() => {});
    }
    this.setPhase('title');
  }

  private setPhase(phase: GamePhase): void {
    this.phase = phase;
    this.onPhaseChange(phase);
    this.emitHud();
  }

  private beginWave(waveNum: number): void {
    this.wave = waveNum;
    if (this.gameMode === 'gyro-practice') {
      this.enemiesToSpawnInWave = 999;
      this.spawnTimer = 0.25;
      this.waveBannerText = 'GYRO PRACTICE · ROTATE PHONE TO TRACK DRONES';
      this.waveBannerTimer = 2.6;
      this.emitHud();
      return;
    }

    const totalCount =
      this.gameMode === 'drone-invasion'
        ? 6 + (waveNum - 1) * 3
        : 5 + (waveNum - 1) * 3;
    this.enemiesToSpawnInWave = totalCount;
    this.spawnTimer = 0.4;
    this.waveBannerText =
      this.gameMode === 'drone-invasion'
        ? `DRONE WAVE ${waveNum} INBOUND`
        : `WAVE ${waveNum} INBOUND`;
    this.waveBannerTimer = 2.4;
    this.emitHud();
  }

  private spawnNextAlien(): void {
    if (this.gameMode !== 'gyro-practice' && this.enemiesToSpawnInWave <= 0) return;
    const cfg = DIFFICULTIES[this.difficulty];

    let type: AlienType = 'scout';
    const roll = Math.random();
    if (this.gameMode === 'gyro-practice') {
      type = 'scout';
    } else if (this.gameMode === 'drone-invasion') {
      type = this.wave >= 2 && roll > 0.72 ? 'stalker' : 'scout';
    } else {
      if (this.wave >= 3 && this.enemiesToSpawnInWave === 1) {
        type = 'warden';
      } else if (this.wave >= 2 && roll > 0.62) {
        type = 'stalker';
      } else if (this.wave >= 4 && roll > 0.85) {
        type = 'warden';
      }
    }

    const alien = createAlienEnemy(
      type,
      this.palette,
      this.alienGeos,
      this.wave,
      this.gameMode === 'gyro-practice' ? 0.5 : cfg.enemyHpMultiplier,
      this.gameMode === 'gyro-practice' ? 0.92 : cfg.enemySpeedMultiplier,
      this.gameMode === 'gyro-practice' ? 0 : cfg.enemyDamageMultiplier
    );

    // Room-scale spatial distances for live camera AR & WebXR vs wide 3D battlefield
    const isRealWorldAr = this.arMode === 'webxr' || this.arMode === 'camera-sim';
    const baseYaw = this.arMode === 'webxr' ? 0 : this.yaw;
    const spread = (Math.random() - 0.5) * Math.PI * (this.gameMode === 'gyro-practice' ? 1.45 : 1.75);
    alien.orbitAngle = baseYaw + spread;
    alien.orbitRadius = isRealWorldAr ? 3.8 + Math.random() * 6.2 : 11.5 + Math.random() * 8.5;
    alien.baseY = isRealWorldAr
      ? -0.25 + Math.random() * 1.85
      : alien.type === 'warden'
      ? 1.1 + Math.random() * 1.4
      : -0.2 + Math.random() * 2.2;
    alien.aiState = this.gameMode === 'gyro-practice' ? 'strafe' : 'approach';
    alien.stateTimer = 1.2 + Math.random() * 1.1;

    const anchorX = this.arMode === 'webxr' && this.hasXrAnchor ? this.xrAnchorOrigin.x : 0;
    const anchorY = this.arMode === 'webxr' && this.hasXrAnchor ? this.xrAnchorOrigin.y : 0;
    const anchorZ = this.arMode === 'webxr' && this.hasXrAnchor ? this.xrAnchorOrigin.z : 0;

    const x = anchorX - Math.sin(alien.orbitAngle) * alien.orbitRadius;
    const z = anchorZ - Math.cos(alien.orbitAngle) * alien.orbitRadius;
    alien.group.position.set(x, anchorY + alien.baseY + (isRealWorldAr ? 0.6 : 2.2), z);
    alien.group.lookAt(this.camera.position);

    this.scene.add(alien.group);
    this.aliens.push(alien);
    if (this.gameMode !== 'gyro-practice') {
      this.enemiesToSpawnInWave--;
    }
  }

  public setAutoFire(active: boolean): void {
    this.autoFireHeld = active;
    if (active) {
      soundEngine.unlock();
      this.fireLaser();
    }
  }

  public triggerReload(): void {
    if (this.phase !== 'playing') return;
    if (this.isReloading || this.ammo >= this.maxAmmo) return;
    soundEngine.unlock();
    this.isReloading = true;
    this.reloadTimer = 0;
    this.blaster.triggerReload();
    soundEngine.playReload();
    this.emitHud();
  }

  public fireLaser(screenX?: number, screenY?: number): void {
    if (this.phase !== 'playing') return;
    soundEngine.unlock();

    if (this.isReloading) {
      if (this.emptyClickCooldown <= 0) {
        soundEngine.playEmptyClick();
        this.emptyClickCooldown = 0.22;
      }
      return;
    }

    if (this.fireCooldown > 0) return;

    if (this.ammo <= 0) {
      if (this.emptyClickCooldown <= 0) {
        soundEngine.playEmptyClick();
        this.emptyClickCooldown = 0.22;
      }
      this.triggerReload();
      return;
    }

    this.ammo--;
    this.fireCooldown = 0.19;
    this.shotsFired++;
    this.blaster.triggerFire();
    soundEngine.playLaserFire();
    this.shakeIntensity = Math.max(this.shakeIntensity, 0.014);

    // Determine raycast NDC (center reticle if fired from Fire button, or tap position)
    if (screenX !== undefined && screenY !== undefined) {
      const rect = this.renderer.domElement.getBoundingClientRect();
      _ndc.x = ((screenX - rect.left) / rect.width) * 2 - 1;
      _ndc.y = -((screenY - rect.top) / rect.height) * 2 + 1;
    } else {
      _ndc.set(0, 0);
    }

    this.raycaster.setFromCamera(_ndc, this.camera);

    // Gather all active hit proxies (aliens + incoming enemy plasma bolts)
    const hitTargets: THREE.Object3D[] = [];
    for (const a of this.aliens) hitTargets.push(a.hitProxy);
    for (const b of this.vfx.enemyBolts) {
      if (b.active) hitTargets.push(b.hitProxy);
    }

    let intersects = this.raycaster.intersectObjects(hitTargets, false);

    // Subtle mobile magnetic assist near center reticle if slightly off-edge
    if (intersects.length === 0 && screenX === undefined) {
      const assistOffsets = [
        [0.03, 0],
        [-0.03, 0],
        [0, 0.03],
        [0, -0.03],
      ];
      for (const [ox, oy] of assistOffsets) {
        _ndc.set(ox, oy);
        this.raycaster.setFromCamera(_ndc, this.camera);
        intersects = this.raycaster.intersectObjects(hitTargets, false);
        if (intersects.length > 0) break;
      }
      _ndc.set(0, 0);
      this.raycaster.setFromCamera(_ndc, this.camera);
    }

    // Muzzle world origin
    this.blaster.muzzleAnchor.getWorldPosition(_vec3A);

    // Check tactical cover barricades in 3D battlefield mode so shielded enemies must be flanked or peeked
    let coverHitDist = Infinity;
    if (this.arMode === 'holo-arena' && this.battlefield.coverHitMeshes.length > 0) {
      this.coverRaycaster.setFromCamera(_ndc, this.camera);
      const coverHits = this.coverRaycaster.intersectObjects(this.battlefield.coverHitMeshes, false);
      if (coverHits.length > 0) {
        coverHitDist = coverHits[0].distance;
        _vec3C.copy(coverHits[0].point);
      }
    }

    if (intersects.length > 0 && coverHitDist < intersects[0].distance) {
      // Blocked by battlefield cover shield!
      this.vfx.spawnBeam(_vec3A, _vec3C, 0x38bdf8);
      this.vfx.spawnExplosion(_vec3C, 6, 0x38bdf8, 0x7dd3fc, 2.8, 0);
      soundEngine.playEmptyClick();
    } else if (intersects.length > 0) {
      const hit = intersects[0];
      _vec3B.copy(hit.point);
      this.vfx.spawnBeam(_vec3A, _vec3B, 0x38bdf8);
      this.shotsHit++;
      this.hitMarkerTimer = 0.18;

      const boltIdx = hit.object.userData.boltIndex as number | undefined;
      if (boltIdx !== undefined) {
        // Intercepted an incoming enemy plasma bolt!
        const bolt = this.vfx.enemyBolts[boltIdx];
        if (bolt && bolt.active) {
          bolt.active = false;
          bolt.mesh.visible = false;
          this.vfx.spawnExplosion(_vec3B, 10, 0x38bdf8, 0xff4d6d, 3.8, 0.9);
          this.score += 50;
          soundEngine.playAlienHit(true);
        }
      } else {
        const alienId = hit.object.userData.alienId as number;
        const alien = this.aliens.find((a) => a.id === alienId);
        if (alien) {
          this.damageAlien(alien, _vec3B);
        }
      }
    } else if (coverHitDist < 26) {
      this.vfx.spawnBeam(_vec3A, _vec3C, 0x38bdf8);
      this.vfx.spawnExplosion(_vec3C, 5, 0x38bdf8, 0x7dd3fc, 2.4, 0);
      this.combo = 1;
    } else {
      // Missed shot: beam shoots into far space along ray
      _vec3B.copy(this.raycaster.ray.origin).addScaledVector(this.raycaster.ray.direction, 26);
      this.vfx.spawnBeam(_vec3A, _vec3B, 0x06b6d4);
      this.combo = 1;
    }

    if (this.ammo === 0) {
      this.triggerReload();
    }
    this.emitHud();
  }

  public triggerSpecialAttack(): void {
    if (this.phase !== 'playing' || this.specialCharge < 100) return;
    soundEngine.unlock();
    this.specialCharge = 0;
    this.specialFlashTimer = 0.45;
    this.shakeIntensity = Math.max(this.shakeIntensity, 0.075);
    this.blaster.triggerFire();
    soundEngine.playSpecialAttack();

    // Clear all incoming enemy bolts
    for (const bolt of this.vfx.enemyBolts) {
      if (!bolt.active) continue;
      bolt.active = false;
      bolt.mesh.visible = false;
      this.vfx.spawnExplosion(bolt.mesh.position, 8, 0x38bdf8, 0xe0f2fe, 4.2, 0.9);
      this.score += 50;
    }

    // Muzzle anchor origin for wide plasma beams
    this.blaster.muzzleAnchor.getWorldPosition(_vec3A);

    // Strike every active alien with high-energy Ion Nova damage (2 hits)
    const snapshotAliens = [...this.aliens];
    for (const alien of snapshotAliens) {
      alien.group.getWorldPosition(_vec3B);
      this.vfx.spawnBeam(_vec3A, _vec3B, 0x7dd3fc);
      alien.hp -= 1; // Extra surge hit before damageAlien handles kill/wave clear
      this.damageAlien(alien, _vec3B, false);
    }

    this.hitMarkerTimer = 0.25;
    this.emitHud();
  }

  private damageAlien(alien: AlienInstance, hitPoint: THREE.Vector3, grantCharge = true): void {
    alien.hp -= 1;
    alien.hitFlashTimer = 0.12;
    alien.squashTimer = 0.15;
    if (grantCharge) {
      this.specialCharge = Math.min(100, this.specialCharge + 8);
    }

    if (alien.hp <= 0) {
      // Alien destroyed!
      const isHeavy = alien.type === 'warden';
      this.kills++;
      this.combo = Math.min(8, this.combo + 1);
      this.comboDecayTimer = 4.2;
      if (grantCharge) {
        this.specialCharge = Math.min(100, this.specialCharge + (isHeavy ? 28 : 16));
      }
      const diffMult = DIFFICULTIES[this.difficulty].scoreMultiplier;
      this.score += Math.round(alien.points * this.combo * diffMult);
      if (this.score > this.highScore) {
        this.highScore = this.score;
        try {
          localStorage.setItem(HIGH_SCORE_KEY, String(this.highScore));
        } catch {
          // ignore storage quota
        }
      }

      alien.group.getWorldPosition(_vec3C);
      this.vfx.spawnExplosion(
        _vec3C,
        isHeavy ? 28 : 18,
        0xff2a4b,
        0x38bdf8,
        isHeavy ? 7.5 : 5.5,
        isHeavy ? 3.4 : 2.1
      );
      soundEngine.playAlienExplosion(isHeavy);

      // Tactile game feel: brief hitstop & camera shake
      this.hitstopTimer = isHeavy ? 0.055 : 0.032;
      this.shakeIntensity = Math.max(this.shakeIntensity, isHeavy ? 0.048 : 0.028);

      this.removeAlien(alien);

      // Check practice telemetry or wave clear
      if (this.gameMode === 'gyro-practice') {
        const nowMs = performance.now();
        const dtSec = Math.max(0.25, Math.min(12, (nowMs - this.practiceLastSpawnMs) / 1000));
        this.practiceLastSpawnMs = nowMs;
        this.practiceTargetTimeSec =
          this.practiceTargetTimeSec === 0
            ? dtSec
            : this.practiceTargetTimeSec * 0.65 + dtSec * 0.35;
      } else if (this.aliens.length === 0 && this.enemiesToSpawnInWave <= 0) {
        soundEngine.playWaveClear();
        this.waveClearPauseTimer = 2.0;
        this.waveBannerText = `WAVE ${this.wave} CLEARED`;
        this.waveBannerTimer = 1.9;
        // Restore a bit of shield between waves
        this.health = Math.min(this.maxHealth, this.health + 15);
      }
    } else {
      this.vfx.spawnExplosion(hitPoint, 7, 0x38bdf8, 0xfbbf24, 3.2, 0);
      soundEngine.playAlienHit(false);
      // Reactive combat maneuver: wounded aliens evade or retreat
      if (alien.aiState !== 'dodge' && Math.random() < 0.72) {
        alien.aiState = alien.hp <= alien.maxHp * 0.45 && Math.random() < 0.5 ? 'retreat' : 'dodge';
        alien.stateTimer = 0.48;
        alien.dodgeDir = Math.random() > 0.5 ? 1 : -1;
      }
    }
  }

  private removeAlien(alien: AlienInstance): void {
    this.scene.remove(alien.group);
    alien.coreMaterial.dispose();
    alien.hpBarMat.dispose();
    (alien.hitProxy.material as THREE.Material).dispose();
    if (this.currentLockedAlien === alien) {
      this.currentLockedAlien = null;
      this.currentTargetLocked = false;
    }
    const idx = this.aliens.indexOf(alien);
    if (idx !== -1) this.aliens.splice(idx, 1);
  }

  private clearActiveAliens(): void {
    while (this.aliens.length > 0) {
      this.removeAlien(this.aliens[0]);
    }
  }

  private handlePlayerDamage(dmg: number): void {
    if (this.phase !== 'playing') return;
    if (this.gameMode === 'gyro-practice') return; // Practice shields are invulnerable
    this.health = Math.max(0, this.health - dmg);
    this.damageFlashTimer = 0.35;
    this.shakeIntensity = Math.max(this.shakeIntensity, 0.055);
    this.combo = 1;
    soundEngine.playPlayerHit();

    if (this.health <= 0) {
      this.autoFireHeld = false;
      soundEngine.playGameOver();
      this.setPhase('gameover');
    } else {
      this.emitHud();
    }
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.onResize);
    window.addEventListener('orientationchange', this.onResize);
    screen.orientation?.addEventListener?.('change', this.onResize);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onWindowBlur);

    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDown);
    dom.addEventListener('pointermove', this.onPointerMove);
    dom.addEventListener('pointerup', this.onPointerUp);
    dom.addEventListener('pointercancel', this.onPointerUp);
  }

  private onVisibilityChange = (): void => {
    if (document.hidden && this.phase === 'playing') {
      this.pauseGame();
    }
  };

  private onResize = (): void => {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);
    const aspect = width / height;
    this.camera.aspect = aspect;
    // Calibrate FOV for crisp 16:9+ landscape mobile framing
    this.camera.fov = aspect >= 1.8 ? 62 : aspect >= 1.3 ? 65 : 68;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
    );
    this.emitHud();
  };

  private onWindowBlur = (): void => {
    this.heldKeys.clear();
    this.autoFireHeld = false;
    this.isDraggingLook = false;
    this.virtualStickX = 0;
    this.virtualStickY = 0;
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    this.heldKeys.add(e.code);
    if (this.phase === 'playing') {
      if (e.code === 'Space') {
        e.preventDefault();
        this.fireLaser();
      } else if (e.code === 'KeyR') {
        this.triggerReload();
      } else if (e.code === 'KeyQ' || e.code === 'KeyE') {
        this.triggerSpecialAttack();
      } else if (e.code === 'KeyC') {
        this.recenterAim();
      } else if (e.code === 'Escape') {
        this.pauseGame();
      }
    } else if (this.phase === 'paused' && e.code === 'Escape') {
      this.resumeGame();
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.heldKeys.delete(e.code);
  };

  private onPointerDown = (e: PointerEvent): void => {
    if (this.phase !== 'playing') return;
    soundEngine.unlock();
    this.isDraggingLook = true;
    this.dragMoved = false;
    this.dragStartX = e.clientX;
    this.dragStartY = e.clientY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (!this.isDraggingLook || this.phase !== 'playing') return;
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;

    if (
      Math.abs(e.clientX - this.dragStartX) > 7 ||
      Math.abs(e.clientY - this.dragStartY) > 7
    ) {
      this.dragMoved = true;
    }

    const sens = 0.0042 * this.motion.getSettings().sensitivity;
    const pitchInvert = this.motion.getSettings().invertY ? -1 : 1;
    if (this.motion.isMotionActive()) {
      this.touchYawOffset -= dx * sens;
      this.touchPitchOffset = THREE.MathUtils.clamp(
        this.touchPitchOffset - dy * sens * pitchInvert,
        -0.55,
        0.55
      );
    } else {
      this.targetYaw -= dx * sens;
      this.targetPitch = THREE.MathUtils.clamp(
        this.targetPitch - dy * sens * pitchInvert,
        -0.85,
        0.9
      );
    }
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (!this.isDraggingLook) return;
    this.isDraggingLook = false;
    // Direct tap on screen shoots right at the tapped coordinate!
    if (!this.dragMoved && this.phase === 'playing') {
      this.fireLaser(e.clientX, e.clientY);
    }
  };

  private startXrLoop(): void {
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.lastTimeMs = performance.now();
    this.renderer.setAnimationLoop((nowMs: number, xrFrame?: XRFrame) => {
      if (this.disposed) return;
      const t = typeof nowMs === 'number' ? nowMs : performance.now();
      const rawDt = (t - this.lastTimeMs) / 1000;
      this.lastTimeMs = t;
      const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

      if (xrFrame && this.xrHitTestSource && this.xrRefSpace) {
        const hitResults = xrFrame.getHitTestResults(this.xrHitTestSource);
        if (hitResults.length > 0) {
          const pose = hitResults[0].getPose(this.xrRefSpace);
          if (pose) {
            this.xrHitTestActive = true;
            if (!this.hasXrAnchor) {
              this.xrAnchorOrigin.set(
                pose.transform.position.x,
                pose.transform.position.y,
                pose.transform.position.z
              );
              this.hasXrAnchor = true;
            }
          }
        }
      }

      this.update(dt, t / 1000);
      this.renderer.render(this.scene, this.camera);
    });
  }

  private startLoop(): void {
    if (this.xrSession) return;
    const tick = (nowMs?: number) => {
      if (this.disposed || this.xrSession) return;
      const t = typeof nowMs === 'number' ? nowMs : performance.now();
      const rawDt = (t - this.lastTimeMs) / 1000;
      this.lastTimeMs = t;
      const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

      this.update(dt, t / 1000);
      this.renderer.render(this.scene, this.camera);

      if (!this.xrSession) {
        if (this.isSoftwareGl) {
          this.afterDraw(() => tick());
        } else {
          this.frameId = requestAnimationFrame(tick);
        }
      }
    };

    if (this.isSoftwareGl) {
      this.afterDraw(() => tick());
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  private afterDraw(cb: () => void): void {
    if (this.disposed) return;
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private update(dt: number, elapsedSec: number): void {
    // Continuously advance 3D sci-fi battlefield world movement
    if (this.arMode === 'holo-arena') {
      this.battlefield.update(dt, elapsedSec, this.phase === 'playing' ? 5.6 : 3.4);
    }

    if (this.phase === 'title') {
      // Atmospheric live-world title pan
      this.camera.position.set(
        Math.sin(elapsedSec * 0.35) * 0.65,
        0.22 + Math.sin(elapsedSec * 0.6) * 0.08,
        0.4
      );
      _euler.set(0.02, Math.sin(elapsedSec * 0.25) * 0.14, 0, 'YXZ');
      this.camera.quaternion.setFromEuler(_euler);

      this.showcaseAliens.forEach((a, idx) => {
        a.group.position.y = 0.25 + idx * 0.1 + Math.sin(elapsedSec * 2.1 + idx * 1.4) * 0.14;
        a.group.rotation.y = Math.sin(elapsedSec * 0.8 + idx) * 0.32;
        const wingSwing = Math.sin(elapsedSec * 4.5 + idx) * 0.22;
        a.leftWing.rotation.z = wingSwing;
        a.rightWing.rotation.z = -wingSwing;
        if (a.orbitalRing) a.orbitalRing.rotation.z += dt * 1.4;
      });
      return;
    }

    if (this.phase !== 'playing') {
      return;
    }

    // Hitstop freeze on heavy alien impacts
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      return;
    }

    // Keyboard & Virtual Touch Stick fallback look support
    const stickTurnSpeed = 2.0 * this.motion.getSettings().sensitivity;
    if (Math.abs(this.virtualStickX) > 0.05 || Math.abs(this.virtualStickY) > 0.05) {
      const pInv = this.motion.getSettings().invertY ? -1 : 1;
      if (this.motion.isMotionActive()) {
        this.touchYawOffset -= this.virtualStickX * stickTurnSpeed * dt;
        this.touchPitchOffset = THREE.MathUtils.clamp(
          this.touchPitchOffset - this.virtualStickY * stickTurnSpeed * 0.7 * dt * pInv,
          -0.55,
          0.55
        );
      } else {
        this.targetYaw -= this.virtualStickX * stickTurnSpeed * dt;
        this.targetPitch = THREE.MathUtils.clamp(
          this.targetPitch - this.virtualStickY * stickTurnSpeed * 0.7 * dt * pInv,
          -0.85,
          0.9
        );
      }
    }

    const keyTurnSpeed = 1.9 * this.motion.getSettings().sensitivity;
    if (this.heldKeys.has('ArrowLeft') || this.heldKeys.has('KeyA')) {
      this.targetYaw += keyTurnSpeed * dt;
      this.touchYawOffset += keyTurnSpeed * dt;
    }
    if (this.heldKeys.has('ArrowRight') || this.heldKeys.has('KeyD')) {
      this.targetYaw -= keyTurnSpeed * dt;
      this.touchYawOffset -= keyTurnSpeed * dt;
    }
    if (this.heldKeys.has('ArrowUp') || this.heldKeys.has('KeyW')) {
      this.targetPitch = Math.min(0.9, this.targetPitch + keyTurnSpeed * 0.75 * dt);
      this.touchPitchOffset = Math.min(0.55, this.touchPitchOffset + keyTurnSpeed * 0.75 * dt);
    }
    if (this.heldKeys.has('ArrowDown') || this.heldKeys.has('KeyS')) {
      this.targetPitch = Math.max(-0.85, this.targetPitch - keyTurnSpeed * 0.75 * dt);
      this.touchPitchOffset = Math.max(-0.55, this.touchPitchOffset - keyTurnSpeed * 0.75 * dt);
    }

    // Smooth camera orientation (unless WebXR session owns camera pose)
    const motionSample = this.motion.update(dt);
    if (!this.xrSession) {
      if (motionSample.active) {
        this.targetYaw = motionSample.yaw + this.touchYawOffset;
        this.targetPitch = THREE.MathUtils.clamp(
          motionSample.pitch + this.touchPitchOffset,
          -0.85,
          0.9
        );
      }
      this.yaw = THREE.MathUtils.damp(this.yaw, this.targetYaw, 18, dt);
      this.pitch = THREE.MathUtils.damp(this.pitch, this.targetPitch, 18, dt);

      // Subtle hover-skiff motion in moving 3D battlefield + decaying camera shake
      const shakeX = (Math.random() - 0.5) * this.shakeIntensity;
      const shakeY = (Math.random() - 0.5) * this.shakeIntensity;
      this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 0.22);
      const patrolHover = this.arMode === 'holo-arena' ? Math.sin(elapsedSec * 2.1) * 0.032 : 0;

      this.camera.position.set(shakeX, patrolHover + shakeY, 0);
      _euler.set(this.pitch + shakeY * 0.5, this.yaw + shakeX * 0.5, 0, 'YXZ');
      this.camera.quaternion.setFromEuler(_euler);
    }

    // Passive Special Attack trickle recharge + cooldowns
    this.specialCharge = Math.min(100, this.specialCharge + dt * 2.2);
    if (this.fireCooldown > 0) this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    if (this.emptyClickCooldown > 0) {
      this.emptyClickCooldown = Math.max(0, this.emptyClickCooldown - dt);
    }
    if (this.autoFireHeld && !this.isReloading && this.fireCooldown <= 0) {
      this.fireLaser();
    }

    if (this.isReloading) {
      this.reloadTimer += dt;
      if (this.reloadTimer >= this.reloadDuration) {
        this.isReloading = false;
        this.reloadTimer = 0;
        this.ammo = this.maxAmmo;
      }
    }

    if (this.comboDecayTimer > 0) {
      this.comboDecayTimer -= dt;
      if (this.comboDecayTimer <= 0) this.combo = 1;
    }

    if (this.hitMarkerTimer > 0) this.hitMarkerTimer = Math.max(0, this.hitMarkerTimer - dt);
    if (this.damageFlashTimer > 0) this.damageFlashTimer = Math.max(0, this.damageFlashTimer - dt);
    if (this.specialFlashTimer > 0) this.specialFlashTimer = Math.max(0, this.specialFlashTimer - dt);
    if (this.waveBannerTimer > 0) {
      this.waveBannerTimer -= dt;
      if (this.waveBannerTimer <= 0) this.waveBannerText = null;
    }

    // Center-reticle raycast for blaster barrel convergence & live target lock
    this.currentLockedAlien = null;
    this.currentTargetLocked = false;
    this.currentAimDistance = 18;
    if (this.aliens.length > 0) {
      this.hitProxyScratch.length = 0;
      for (const a of this.aliens) {
        this.hitProxyScratch.push(a.hitProxy);
      }
      _ndc.set(0, 0);
      this.raycaster.setFromCamera(_ndc, this.camera);
      const centerHits = this.raycaster.intersectObjects(this.hitProxyScratch, false);
      if (centerHits.length > 0) {
        const hit = centerHits[0];
        this.currentAimDistance = hit.distance;
        const alienId = hit.object.userData.alienId as number;
        const locked = this.aliens.find((a) => a.id === alienId) ?? null;
        if (locked) {
          this.currentTargetLocked = true;
          this.currentLockedAlien = locked;
        }
      }
    }

    // Update blaster animation & 3D barrel aim convergence
    const isPortrait = this.camera.aspect < 1.0;
    this.blaster.update(
      dt,
      this.ammo / this.maxAmmo,
      this.isReloading,
      isPortrait,
      this.currentAimDistance,
      this.currentTargetLocked,
      this.yaw,
      this.pitch
    );

    // Wave spawning logic
    if (this.waveClearPauseTimer > 0) {
      this.waveClearPauseTimer -= dt;
      if (this.waveClearPauseTimer <= 0) {
        this.beginWave(this.wave + 1);
      }
    } else if (this.enemiesToSpawnInWave > 0) {
      const cfg = DIFFICULTIES[this.difficulty];
      const maxSimultaneous = Math.round((3 + Math.min(4, this.wave)) * cfg.maxSimultaneousMultiplier);
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0 && this.aliens.length < maxSimultaneous) {
        this.spawnNextAlien();
        this.spawnTimer = Math.max(0.55, 1.45 - this.wave * 0.08);
      }
    }

    // Update tactical alien AI movement (approach, strafe, dodge, cover, peek, retreat)
    const cfg = DIFFICULTIES[this.difficulty];
    const obstacles = this.arMode === 'holo-arena' ? this.battlefield.coverObstacles : [];

    for (const a of this.aliens) {
      a.hoverPhase += dt * (a.type === 'scout' ? 3.8 : 2.5);
      a.stridePhase += dt * (a.aiState === 'dodge' ? 14 : a.aiState === 'approach' ? 9 : 6);
      a.stateTimer -= dt;

      // Track if player reticle is holding lock on this alien -> trigger evasive dodge
      if (a === this.currentLockedAlien) {
        a.aimedAtTimer += dt;
        if (a.aimedAtTimer > 0.42 && a.aiState !== 'dodge' && a.aiState !== 'cover') {
          a.aimedAtTimer = 0;
          a.aiState = 'dodge';
          a.stateTimer = 0.42;
          a.dodgeDir = Math.random() > 0.5 ? 1 : -1;
        }
      } else {
        a.aimedAtTimer = Math.max(0, a.aimedAtTimer - dt * 1.5);
      }

      // Transition AI states dynamically so enemies never sit still
      if (a.stateTimer <= 0) {
        const roll = Math.random();
        if (a.orbitRadius < 4.5 || (a.hp <= a.maxHp * 0.4 && roll < 0.35)) {
          a.aiState = 'retreat';
          a.stateTimer = 1.2 + Math.random() * 0.8;
          a.orbitSpeed = (Math.random() > 0.5 ? 1 : -1) * (0.45 + Math.random() * 0.35) * a.speed;
        } else if (a.aiState === 'cover') {
          a.aiState = 'peek';
          a.stateTimer = 1.25 + Math.random() * 0.6;
          a.dodgeDir = Math.random() > 0.5 ? 1 : -1;
        } else if (
          obstacles.length > 0 &&
          a.type !== 'warden' &&
          a.aiState !== 'peek' &&
          roll < 0.28
        ) {
          // Pick nearest tactical cover barricade to hide behind briefly
          let bestIdx = 0;
          let bestAngleDiff = Infinity;
          for (let oi = 0; oi < obstacles.length; oi++) {
            let diff = Math.abs(obstacles[oi].baseAngle - a.orbitAngle);
            while (diff > Math.PI) diff = Math.abs(diff - Math.PI * 2);
            if (diff < bestAngleDiff) {
              bestAngleDiff = diff;
              bestIdx = oi;
            }
          }
          a.coverObstacleIdx = bestIdx;
          a.aiState = 'cover';
          a.stateTimer = 0.85 + Math.random() * 0.45;
        } else if (a.orbitRadius > 10.5 || roll < 0.32) {
          a.aiState = 'approach';
          a.stateTimer = 1.2 + Math.random() * 1.0;
          a.orbitSpeed = (Math.random() > 0.5 ? 1 : -1) * (0.35 + Math.random() * 0.3) * a.speed;
        } else {
          a.aiState = 'strafe';
          a.stateTimer = 1.6 + Math.random() * 1.4;
          a.orbitSpeed = (Math.random() > 0.5 ? 1 : -1) * (0.45 + Math.random() * 0.45) * a.speed;
          a.baseY = THREE.MathUtils.clamp(
            (a.type === 'warden' ? 1.0 : -0.1) + Math.random() * 2.1,
            -0.25,
            2.4
          );
        }
      }

      // Execute active AI locomotion
      let targetX = a.group.position.x;
      let targetY = a.group.position.y;
      let targetZ = a.group.position.z;
      let dampSpeed = 4.6;
      let lateralBank = 0;

      if ((a.aiState === 'cover' || a.aiState === 'peek') && obstacles[a.coverObstacleIdx]) {
        const obs = obstacles[a.coverObstacleIdx];
        if (a.aiState === 'cover') {
          a.orbitAngle = obs.baseAngle;
          a.orbitRadius = obs.baseRadius + 1.55;
          targetY = -0.35 + Math.sin(a.hoverPhase) * 0.08;
          dampSpeed = 6.2;
        } else {
          a.orbitAngle = obs.baseAngle + a.dodgeDir * 0.25;
          a.orbitRadius = obs.baseRadius + 0.85;
          targetY = 0.65 + Math.sin(a.hoverPhase) * 0.16;
          dampSpeed = 6.5;
          lateralBank = -a.dodgeDir * 0.18;
        }
        targetX = -Math.sin(a.orbitAngle) * a.orbitRadius;
        targetZ = -Math.cos(a.orbitAngle) * a.orbitRadius;
      } else {
        if (a.aiState === 'dodge') {
          const burstAngular = (a.dodgeDir * 1.45 * a.speed) / Math.max(4, a.orbitRadius * 0.22);
          a.orbitAngle += burstAngular * dt;
          targetY = a.baseY + Math.sin(a.hoverPhase * 1.8) * 0.55;
          dampSpeed = 8.5;
          lateralBank = -a.dodgeDir * 0.34;
        } else if (a.aiState === 'approach') {
          const minR = a.type === 'warden' ? 5.8 : 4.2;
          a.orbitRadius = Math.max(minR, a.orbitRadius - dt * 2.2 * a.speed);
          a.orbitAngle += a.orbitSpeed * 0.65 * dt;
          targetY = a.baseY + Math.abs(Math.sin(a.stridePhase)) * 0.26;
          dampSpeed = 5.4;
          lateralBank = -Math.sign(a.orbitSpeed) * 0.12;
        } else if (a.aiState === 'retreat') {
          a.orbitRadius = Math.min(14.0, a.orbitRadius + dt * 2.4 * a.speed);
          a.orbitAngle += a.orbitSpeed * 1.15 * dt;
          targetY = a.baseY + 0.35 + Math.sin(a.hoverPhase) * 0.28;
          dampSpeed = 5.0;
          lateralBank = -Math.sign(a.orbitSpeed) * 0.16;
        } else {
          // 'strafe': dynamic lateral traverse + subtle radius weave
          a.orbitAngle += a.orbitSpeed * dt;
          a.orbitRadius = THREE.MathUtils.clamp(
            a.orbitRadius + Math.sin(a.hoverPhase * 0.7) * dt * 1.2,
            4.5,
            12.5
          );
          targetY = a.baseY + Math.sin(a.hoverPhase) * 0.38;
          dampSpeed = 4.8;
          lateralBank = -Math.sign(a.orbitSpeed) * 0.2;
        }
        targetX = -Math.sin(a.orbitAngle) * a.orbitRadius;
        targetZ = -Math.cos(a.orbitAngle) * a.orbitRadius;
      }

      a.group.position.x = THREE.MathUtils.damp(a.group.position.x, targetX, dampSpeed, dt);
      a.group.position.y = THREE.MathUtils.damp(a.group.position.y, targetY, dampSpeed, dt);
      a.group.position.z = THREE.MathUtils.damp(a.group.position.z, targetZ, dampSpeed, dt);
      a.group.lookAt(this.camera.position);
      a.group.rotateZ(lateralBank);

      // Articulated wings / mandibles / ring animation
      const swing = Math.sin(a.stridePhase * 0.8) * (a.type === 'scout' ? 0.32 : 0.18);
      a.leftWing.rotation.z = swing;
      a.rightWing.rotation.z = -swing;
      if (a.orbitalRing) a.orbitalRing.rotation.z += dt * 2.1;

      // Hit flash & squash-and-stretch feedback
      if (a.hitFlashTimer > 0) {
        a.hitFlashTimer -= dt;
        a.coreMaterial.emissive.setHex(0xffffff);
        a.coreMaterial.emissiveIntensity = 4.2;
      } else if (a.isWindingUp) {
        const chargeRatio = 1 - a.windupTimer / a.windupDuration;
        a.coreMaterial.emissive.setHex(0xff9f1c);
        a.coreMaterial.emissiveIntensity = 2.0 + chargeRatio * 3.8;
      } else {
        a.coreMaterial.emissive.setHex(0xff1e3c);
        a.coreMaterial.emissiveIntensity = 1.9 + Math.sin(a.hoverPhase) * 0.4;
      }

      if (a.squashTimer > 0) {
        a.squashTimer -= dt;
        const s = 1 + Math.sin((a.squashTimer / 0.15) * Math.PI) * 0.18;
        a.group.scale.set(a.scaleBase * s, a.scaleBase * (2 - s), a.scaleBase * s);
      } else {
        a.group.scale.setScalar(a.scaleBase);
      }

      // Update world-space floating health bar above damaged or targeted aliens
      const showHpBar = a.hp < a.maxHp || a === this.currentLockedAlien;
      a.hpBarGroup.visible = showHpBar;
      if (showHpBar) {
        a.hpBarGroup.lookAt(this.camera.position);
        const hpRatio = Math.max(0.04, a.hp / a.maxHp);
        a.hpBarFill.scale.x = hpRatio;
        a.hpBarFill.position.x = -(1 - hpRatio) * 0.43;
        a.hpBarMat.color.setHex(
          hpRatio > 0.6 ? 0x38bdf8 : hpRatio > 0.3 ? 0xf59e0b : 0xef4444
        );
      }

      // Enemy windup telegraph & attack (disabled in Gyro Aim Practice mode)
      if (this.gameMode !== 'gyro-practice') {
        if (a.isWindingUp) {
          a.windupTimer -= dt;
          if (a.windupTimer <= 0) {
            a.isWindingUp = false;
            a.attackCooldown = (2.6 + Math.random() * 2.2) / cfg.attackRateMultiplier;
            a.coreMesh.getWorldPosition(_vec3A);
            const boltSpeed = 4.4 + this.wave * 0.25;
            this.vfx.spawnEnemyBolt(_vec3A, this.camera.position, boltSpeed, a.damage);
          }
        } else {
          a.attackCooldown -= dt;
          if (a.attackCooldown <= 0) {
            a.isWindingUp = true;
            a.windupTimer = a.windupDuration;
            soundEngine.playEnemyWindup();
          }
        }
      }
    }

    // Update pooled VFX & enemy plasma bolts
    this.vfx.update(dt, this.camera.position, (dmg) => this.handlePlayerDamage(dmg));

    // Throttle HUD snapshots to ~24Hz so React stays fast
    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.04) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }
  }

  private emitHud(): void {
    // Reuse center crosshair target lock computed in update loop
    const targetLocked = this.phase === 'playing' && this.currentTargetLocked;
    const lockedAlien = targetLocked ? this.currentLockedAlien : null;
    const lockedEnemyType: AlienType | null = lockedAlien ? lockedAlien.type : null;
    const lockedEnemyHpRatio = lockedAlien ? lockedAlien.hp / lockedAlien.maxHp : 1;

    // Compute off-screen threat indicators relative to camera forward
    const threatIndicators: HudSnapshot['threatIndicators'] = [];
    if (this.phase === 'playing') {
      this.camera.getWorldDirection(_vec3A);
      const camForwardYaw = Math.atan2(-_vec3A.x, -_vec3A.z);
      for (const a of this.aliens) {
        const dx = a.group.position.x - this.camera.position.x;
        const dz = a.group.position.z - this.camera.position.z;
        const enemyYaw = Math.atan2(-dx, -dz);
        let rel = enemyYaw - camForwardYaw;
        while (rel > Math.PI) rel -= Math.PI * 2;
        while (rel < -Math.PI) rel += Math.PI * 2;
        if (Math.abs(rel) > 0.55 || a.isWindingUp) {
          threatIndicators.push({
            id: a.id,
            angleRad: rel,
            charging: a.isWindingUp,
          });
        }
      }
    }

    const isLandscape =
      (this.container.clientWidth || window.innerWidth) >=
      (this.container.clientHeight || window.innerHeight);

    this.onHudUpdate({
      health: this.health,
      maxHealth: this.maxHealth,
      ammo: this.ammo,
      maxAmmo: this.maxAmmo,
      isReloading: this.isReloading,
      reloadProgress: this.isReloading
        ? Math.min(1, this.reloadTimer / this.reloadDuration)
        : 1,
      specialCharge: Math.round(this.specialCharge),
      specialReady: this.specialCharge >= 100,
      score: this.score,
      highScore: this.highScore,
      wave: this.wave,
      enemiesRemainingInWave: this.enemiesToSpawnInWave + this.aliens.length,
      activeEnemyCount: this.aliens.length,
      combo: this.combo,
      shotsFired: this.shotsFired,
      shotsHit: this.shotsHit,
      kills: this.kills,
      targetLocked,
      lockedEnemyType,
      lockedEnemyHpRatio,
      gameMode: this.gameMode,
      arMode: this.arMode,
      xrHitTestActive: this.xrHitTestActive,
      webXrSupported: this.webXrSupported,
      cameraActive: this.cameraActive,
      motionEnabled: this.motion.getSettings().enabled,
      motionPermissionState: this.motion.getPermissionState(),
      hasLiveSensorData: this.motion.hasHardwareSensorSignal(),
      gyroAvailable: this.motion.isApiPresent(),
      mobileTestMode: this.motion.isTestModeActive(),
      isLandscape,
      isFullscreen: Boolean(document.fullscreenElement),
      practiceTargetTimeSec: Number(this.practiceTargetTimeSec.toFixed(2)),
      waveBannerText: this.waveBannerText,
      hitMarkerTimer: this.hitMarkerTimer,
      damageFlashTimer: this.damageFlashTimer,
      specialFlashTimer: this.specialFlashTimer,
      threatIndicators,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    this.motion.stopListening();
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('orientationchange', this.onResize);
    screen.orientation?.removeEventListener?.('change', this.onResize);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onWindowBlur);

    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    dom.removeEventListener('pointermove', this.onPointerMove);
    dom.removeEventListener('pointerup', this.onPointerUp);
    dom.removeEventListener('pointercancel', this.onPointerUp);

    if (this.xrSession) {
      this.xrSession.end().catch(() => {});
    }
    if (this.cameraStream) {
      this.cameraStream.getTracks().forEach((t) => t.stop());
      this.cameraStream = null;
    }

    this.clearActiveAliens();
    while (this.showcaseAliens.length > 0) {
      const a = this.showcaseAliens.pop()!;
      a.coreMaterial.dispose();
      a.hpBarMat.dispose();
      (a.hitProxy.material as THREE.Material).dispose();
    }

    this.battlefield.dispose();
    this.blaster.dispose();
    this.vfx.dispose();
    this.alienGeos.dispose();
    this.palette.dispose();
    this.envRT?.dispose();
    this.renderer.dispose();
    if (dom.parentElement === this.container) {
      this.container.removeChild(dom);
    }
  }
}
