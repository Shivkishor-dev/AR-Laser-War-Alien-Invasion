import * as THREE from 'three';
import { AlienType } from '../types/game';
import { MaterialPalette } from './materials';

export type AlienAiState = 'approach' | 'strafe' | 'dodge' | 'retreat' | 'cover' | 'peek';

export interface AlienInstance {
  id: number;
  type: AlienType;
  group: THREE.Group;
  hitProxy: THREE.Mesh;
  coreMesh: THREE.Mesh;
  coreMaterial: THREE.MeshStandardMaterial;
  leftWing: THREE.Object3D;
  rightWing: THREE.Object3D;
  orbitalRing?: THREE.Object3D;
  hpBarGroup: THREE.Group;
  hpBarFill: THREE.Mesh;
  hpBarMat: THREE.MeshBasicMaterial;
  hp: number;
  maxHp: number;
  points: number;
  speed: number;
  damage: number;
  hoverPhase: number;
  orbitAngle: number;
  orbitRadius: number;
  orbitSpeed: number;
  baseY: number;
  hitFlashTimer: number;
  squashTimer: number;
  windupTimer: number;
  windupDuration: number;
  attackCooldown: number;
  isWindingUp: boolean;
  scaleBase: number;
  aiState: AlienAiState;
  stateTimer: number;
  targetPos: THREE.Vector3;
  dodgeDir: number;
  coverObstacleIdx: number;
  aimedAtTimer: number;
  stridePhase: number;
}

// Shared procedural geometries for aliens (disposed on teardown)
export class AlienGeometryCache {
  public scoutHull: THREE.BufferGeometry;
  public wingBlade: THREE.BufferGeometry;
  public dorsalFin: THREE.BufferGeometry;
  public eyeLens: THREE.BufferGeometry;
  public thrusterPod: THREE.BufferGeometry;
  public stalkerTorso: THREE.BufferGeometry;
  public mandibleGeo: THREE.BufferGeometry;
  public gravRing: THREE.BufferGeometry;
  public wardenCrown: THREE.BufferGeometry;
  public cannonPod: THREE.BufferGeometry;
  public hitSphere: THREE.BufferGeometry;
  public hpBgGeo: THREE.BufferGeometry;
  public hpFillGeo: THREE.BufferGeometry;
  public hpBgMat: THREE.MeshBasicMaterial;

  constructor() {
    // Scout faceted hull via LatheGeometry
    const hullPts = [
      new THREE.Vector2(0.01, -0.36),
      new THREE.Vector2(0.24, -0.22),
      new THREE.Vector2(0.38, 0.0),
      new THREE.Vector2(0.26, 0.24),
      new THREE.Vector2(0.01, 0.34),
    ];
    this.scoutHull = new THREE.LatheGeometry(hullPts, 8);

    // Swept beveled alien wing blade via ExtrudeGeometry
    const wingShape = new THREE.Shape();
    wingShape.moveTo(0, 0.08);
    wingShape.lineTo(0.68, 0.26);
    wingShape.lineTo(0.82, 0.04);
    wingShape.lineTo(0.42, -0.22);
    wingShape.lineTo(0, -0.12);
    wingShape.closePath();

    this.wingBlade = new THREE.ExtrudeGeometry(wingShape, {
      depth: 0.04,
      bevelEnabled: true,
      bevelSegments: 2,
      steps: 1,
      bevelSize: 0.018,
      bevelThickness: 0.018,
    });
    this.wingBlade.center();

    // Dorsal crest fin
    const finShape = new THREE.Shape();
    finShape.moveTo(0, 0);
    finShape.lineTo(-0.28, 0.26);
    finShape.lineTo(0.14, 0.32);
    finShape.lineTo(0.2, 0);
    finShape.closePath();
    this.dorsalFin = new THREE.ExtrudeGeometry(finShape, {
      depth: 0.035,
      bevelEnabled: true,
      bevelSegments: 1,
      bevelSize: 0.01,
      bevelThickness: 0.01,
    });
    this.dorsalFin.center();

    this.eyeLens = new THREE.IcosahedronGeometry(0.15, 1);
    this.thrusterPod = new THREE.CylinderGeometry(0.09, 0.14, 0.24, 8);

    // Stalker torso
    const torsoPts = [
      new THREE.Vector2(0.02, -0.52),
      new THREE.Vector2(0.32, -0.28),
      new THREE.Vector2(0.48, 0.06),
      new THREE.Vector2(0.38, 0.38),
      new THREE.Vector2(0.14, 0.54),
      new THREE.Vector2(0.01, 0.58),
    ];
    this.stalkerTorso = new THREE.LatheGeometry(torsoPts, 10);

    // Curved claw mandible via TubeGeometry
    const mandibleCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.22, 0),
      new THREE.Vector3(0.32, 0.05, 0.18),
      new THREE.Vector3(0.28, -0.24, 0.34),
      new THREE.Vector3(0.08, -0.34, 0.42),
    ]);
    this.mandibleGeo = new THREE.TubeGeometry(mandibleCurve, 10, 0.05, 6, false);

    this.gravRing = new THREE.TorusGeometry(0.56, 0.04, 8, 24);
    this.wardenCrown = new THREE.TorusGeometry(0.74, 0.065, 8, 12);
    this.cannonPod = new THREE.CylinderGeometry(0.11, 0.16, 0.52, 8);
    this.hitSphere = new THREE.SphereGeometry(0.78, 10, 10);
    this.hpBgGeo = new THREE.PlaneGeometry(0.92, 0.11);
    this.hpFillGeo = new THREE.PlaneGeometry(0.86, 0.065);
    this.hpBgMat = new THREE.MeshBasicMaterial({
      color: 0x050914,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
    });
  }

  public dispose(): void {
    this.scoutHull.dispose();
    this.wingBlade.dispose();
    this.dorsalFin.dispose();
    this.eyeLens.dispose();
    this.thrusterPod.dispose();
    this.stalkerTorso.dispose();
    this.mandibleGeo.dispose();
    this.gravRing.dispose();
    this.wardenCrown.dispose();
    this.cannonPod.dispose();
    this.hitSphere.dispose();
    this.hpBgGeo.dispose();
    this.hpFillGeo.dispose();
    this.hpBgMat.dispose();
  }
}

let nextAlienId = 1;

export function createAlienEnemy(
  type: AlienType,
  palette: MaterialPalette,
  geoCache: AlienGeometryCache,
  wave: number,
  hpMult: number,
  speedMult: number,
  dmgMult: number
): AlienInstance {
  const group = new THREE.Group();
  const id = nextAlienId++;

  // Each alien has its own core material instance so telegraph glow & hit flash are independent
  const coreMaterial = palette.crimsonCore.clone();
  let coreMesh: THREE.Mesh;
  let leftWing: THREE.Object3D;
  let rightWing: THREE.Object3D;
  let orbitalRing: THREE.Object3D | undefined;

  let baseHp = 2;
  let points = 120;
  let speed = 1.45;
  let damage = 10;
  let scaleBase = 1.0;
  let hitRadiusScale = 1.0;

  if (type === 'scout') {
    baseHp = 2;
    points = 120;
    speed = 1.65;
    damage = 9;
    scaleBase = 0.92;
    hitRadiusScale = 0.95;

    // 1. Primary hull
    const hull = new THREE.Mesh(geoCache.scoutHull, palette.chitinArmor);
    hull.rotation.x = Math.PI * 0.5;
    group.add(hull);

    // 2. Central glowing eye
    coreMesh = new THREE.Mesh(geoCache.eyeLens, coreMaterial);
    coreMesh.position.set(0, 0.02, 0.28);
    group.add(coreMesh);

    // 3. Eye bezel ring
    const bezel = new THREE.Mesh(geoCache.gravRing, palette.alienTrimMetal);
    bezel.scale.setScalar(0.36);
    bezel.position.set(0, 0.02, 0.24);
    group.add(bezel);

    // 4 & 5. Articulated left & right swept wings
    const lPivot = new THREE.Group();
    lPivot.position.set(-0.28, 0.02, -0.04);
    const lMesh = new THREE.Mesh(geoCache.wingBlade, palette.chitinDark);
    lMesh.position.set(-0.36, 0, 0);
    lMesh.rotation.y = Math.PI;
    lMesh.rotation.z = 0.18;
    lPivot.add(lMesh);
    group.add(lPivot);
    leftWing = lPivot;

    const rPivot = new THREE.Group();
    rPivot.position.set(0.28, 0.02, -0.04);
    const rMesh = new THREE.Mesh(geoCache.wingBlade, palette.chitinDark);
    rMesh.position.set(0.36, 0, 0);
    rMesh.rotation.z = -0.18;
    rPivot.add(rMesh);
    group.add(rPivot);
    rightWing = rPivot;

    // 6. Dorsal stabilizer fin
    const fin = new THREE.Mesh(geoCache.dorsalFin, palette.alienTrimMetal);
    fin.rotation.y = Math.PI * 0.5;
    fin.position.set(0, 0.34, -0.06);
    group.add(fin);

    // 7. Ventral thruster
    const thruster = new THREE.Mesh(geoCache.thrusterPod, palette.neonCyanGlow);
    thruster.position.set(0, -0.32, -0.08);
    group.add(thruster);
  } else if (type === 'stalker') {
    baseHp = 4;
    points = 260;
    speed = 1.25;
    damage = 14;
    scaleBase = 1.15;
    hitRadiusScale = 1.15;

    // 1. Armored carapace torso
    const torso = new THREE.Mesh(geoCache.stalkerTorso, palette.stalkerCarapace);
    group.add(torso);

    // 2. Reactor eye core
    coreMesh = new THREE.Mesh(geoCache.eyeLens, coreMaterial);
    coreMesh.scale.setScalar(1.35);
    coreMesh.position.set(0, 0.12, 0.36);
    group.add(coreMesh);

    // 3 & 4. Twin articulated mandibles
    const lClaw = new THREE.Group();
    lClaw.position.set(-0.22, 0.06, 0.1);
    const lClawMesh = new THREE.Mesh(geoCache.mandibleGeo, palette.alienTrimMetal);
    lClawMesh.scale.x = -1;
    lClaw.add(lClawMesh);
    group.add(lClaw);
    leftWing = lClaw;

    const rClaw = new THREE.Group();
    rClaw.position.set(0.22, 0.06, 0.1);
    const rClawMesh = new THREE.Mesh(geoCache.mandibleGeo, palette.alienTrimMetal);
    rClaw.add(rClawMesh);
    group.add(rClaw);
    rightWing = rClaw;

    // 5 & 6. Shoulder pauldrons
    const lPauldron = new THREE.Mesh(geoCache.wingBlade, palette.chitinDark);
    lPauldron.scale.set(0.75, 0.85, 1.2);
    lPauldron.position.set(-0.46, 0.32, -0.05);
    lPauldron.rotation.z = 0.45;
    group.add(lPauldron);

    const rPauldron = new THREE.Mesh(geoCache.wingBlade, palette.chitinDark);
    rPauldron.scale.set(0.75, 0.85, 1.2);
    rPauldron.position.set(0.46, 0.32, -0.05);
    rPauldron.rotation.y = Math.PI;
    rPauldron.rotation.z = -0.45;
    group.add(rPauldron);

    // 7. Hovering grav-ring
    const ring = new THREE.Mesh(geoCache.gravRing, palette.neonCyanGlow);
    ring.rotation.x = Math.PI * 0.48;
    ring.position.set(0, -0.26, 0);
    group.add(ring);
    orbitalRing = ring;

    // 8. Dorsal spire
    const spire = new THREE.Mesh(geoCache.thrusterPod, palette.chitinArmor);
    spire.position.set(0, 0.62, -0.08);
    spire.rotation.x = -0.25;
    group.add(spire);
  } else {
    // Warden Leviathan (Heavy Elite)
    baseHp = 8;
    points = 550;
    speed = 0.9;
    damage = 20;
    scaleBase = 1.42;
    hitRadiusScale = 1.38;

    // 1. Heavy armored core torso
    const torso = new THREE.Mesh(geoCache.stalkerTorso, palette.wardenGold);
    torso.scale.set(1.25, 1.15, 1.25);
    group.add(torso);

    // 2. Pulsing reactor crystal
    coreMesh = new THREE.Mesh(geoCache.eyeLens, coreMaterial);
    coreMesh.scale.setScalar(1.85);
    coreMesh.position.set(0, 0.1, 0.46);
    group.add(coreMesh);

    // 3. Crown halo ring
    const crown = new THREE.Mesh(geoCache.wardenCrown, palette.alienTrimMetal);
    crown.position.set(0, 0.56, 0);
    crown.rotation.x = Math.PI * 0.35;
    group.add(crown);
    orbitalRing = crown;

    // 4 & 5. Twin side plasma cannon wings
    const lPod = new THREE.Group();
    lPod.position.set(-0.68, 0.08, 0.05);
    const lWingMesh = new THREE.Mesh(geoCache.wingBlade, palette.chitinArmor);
    lWingMesh.rotation.y = Math.PI;
    lPod.add(lWingMesh);
    const lCannon = new THREE.Mesh(geoCache.cannonPod, palette.chitinDark);
    lCannon.rotation.x = Math.PI * 0.5;
    lCannon.position.set(-0.14, -0.08, 0.25);
    lPod.add(lCannon);
    const lTip = new THREE.Mesh(geoCache.eyeLens, palette.amberTelegraph);
    lTip.scale.setScalar(0.55);
    lTip.position.set(-0.14, -0.08, 0.52);
    lPod.add(lTip);
    group.add(lPod);
    leftWing = lPod;

    const rPod = new THREE.Group();
    rPod.position.set(0.68, 0.08, 0.05);
    const rWingMesh = new THREE.Mesh(geoCache.wingBlade, palette.chitinArmor);
    rPod.add(rWingMesh);
    const rCannon = new THREE.Mesh(geoCache.cannonPod, palette.chitinDark);
    rCannon.rotation.x = Math.PI * 0.5;
    rCannon.position.set(0.14, -0.08, 0.25);
    rPod.add(rCannon);
    const rTip = new THREE.Mesh(geoCache.eyeLens, palette.amberTelegraph);
    rTip.scale.setScalar(0.55);
    rTip.position.set(0.14, -0.08, 0.52);
    rPod.add(rTip);
    group.add(rPod);
    rightWing = rPod;

    // 6. Ventral grav-ring
    const lowerRing = new THREE.Mesh(geoCache.gravRing, palette.crimsonCore);
    lowerRing.rotation.x = Math.PI * 0.5;
    lowerRing.position.set(0, -0.44, 0);
    group.add(lowerRing);
  }

  // Invisible simplified proxy sphere on layer 1 for crisp, fast raycasting
  const hitProxy = new THREE.Mesh(
    geoCache.hitSphere,
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitProxy.scale.setScalar(hitRadiusScale);
  hitProxy.layers.set(1);
  hitProxy.userData.alienId = id;
  group.add(hitProxy);

  // 3D floating health bar above alien (shown when damaged or targeted)
  const hpBarGroup = new THREE.Group();
  hpBarGroup.position.set(0, type === 'warden' ? 0.98 : 0.72, 0);
  hpBarGroup.visible = false;

  const hpBg = new THREE.Mesh(geoCache.hpBgGeo, geoCache.hpBgMat);
  hpBarGroup.add(hpBg);

  const hpBarMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    side: THREE.DoubleSide,
  });
  const hpBarFill = new THREE.Mesh(geoCache.hpFillGeo, hpBarMat);
  hpBarFill.position.z = 0.008;
  hpBarGroup.add(hpBarFill);
  group.add(hpBarGroup);

  const waveScaleHp = 1 + (wave - 1) * 0.14;
  const maxHp = Math.max(1, Math.round(baseHp * hpMult * waveScaleHp));

  group.scale.setScalar(scaleBase);

  return {
    id,
    type,
    group,
    hitProxy,
    coreMesh,
    coreMaterial,
    leftWing,
    rightWing,
    orbitalRing,
    hpBarGroup,
    hpBarFill,
    hpBarMat,
    hp: maxHp,
    maxHp,
    points: Math.round(points * (1 + (wave - 1) * 0.1)),
    speed: speed * speedMult,
    damage: Math.round(damage * dmgMult),
    hoverPhase: Math.random() * Math.PI * 2,
    orbitAngle: (Math.random() - 0.5) * Math.PI * 1.4,
    orbitRadius: type === 'warden' ? 7.2 + Math.random() * 2.0 : 5.2 + Math.random() * 3.5,
    orbitSpeed: (Math.random() > 0.5 ? 1 : -1) * (0.28 + Math.random() * 0.35) * speedMult,
    baseY: (type === 'warden' ? 1.5 : 0.9) + Math.random() * 1.5,
    hitFlashTimer: 0,
    squashTimer: 0,
    windupTimer: 0,
    windupDuration: type === 'scout' ? 0.95 : type === 'stalker' ? 1.1 : 1.25,
    attackCooldown: 1.8 + Math.random() * 2.4,
    isWindingUp: false,
    scaleBase,
    aiState: 'approach',
    stateTimer: 1.4 + Math.random() * 1.2,
    targetPos: new THREE.Vector3(),
    dodgeDir: Math.random() > 0.5 ? 1 : -1,
    coverObstacleIdx: -1,
    aimedAtTimer: 0,
    stridePhase: Math.random() * Math.PI * 2,
  };
}
