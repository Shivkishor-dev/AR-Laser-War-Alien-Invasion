import * as THREE from 'three';
import { MaterialPalette } from './materials';

const _localTarget = new THREE.Vector3();

export class LaserBlasterRig {
  public readonly root: THREE.Group;
  public readonly muzzleAnchor: THREE.Object3D;
  private readonly slideGroup: THREE.Group;
  private readonly muzzleLight: THREE.PointLight;
  private readonly muzzleCore: THREE.Mesh;
  private readonly ammoStripMat: THREE.MeshStandardMaterial;
  private readonly sightDotMat: THREE.MeshBasicMaterial;
  private readonly heatVentMat: THREE.MeshStandardMaterial;

  private recoilOffset = 0;
  private recoilPitch = 0;
  private muzzleFlashTimer = 0;
  private heatLevel = 0;
  private swayPhase = 0;
  private prevCameraYaw = 0;
  private prevCameraPitch = 0;
  private lagYaw = 0;
  private lagPitch = 0;

  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly extraMaterials: THREE.Material[] = [];

  constructor(palette: MaterialPalette) {
    this.root = new THREE.Group();
    this.slideGroup = new THREE.Group();

    // 1. Main sculpted receiver chassis (ExtrudeGeometry)
    const bodyShape = new THREE.Shape();
    bodyShape.moveTo(-0.08, -0.06);
    bodyShape.lineTo(0.28, -0.06);
    bodyShape.lineTo(0.36, 0.04);
    bodyShape.lineTo(0.18, 0.08);
    bodyShape.lineTo(-0.1, 0.07);
    bodyShape.closePath();

    const bodyGeo = new THREE.ExtrudeGeometry(bodyShape, {
      depth: 0.074,
      bevelEnabled: true,
      bevelSegments: 2,
      bevelSize: 0.012,
      bevelThickness: 0.012,
    });
    bodyGeo.center();
    bodyGeo.rotateY(-Math.PI * 0.5);
    this.geometries.push(bodyGeo);

    const chassis = new THREE.Mesh(bodyGeo, palette.blasterBody);
    this.slideGroup.add(chassis);

    // 2. Twin upper plasma rails
    const railGeo = new THREE.BoxGeometry(0.024, 0.028, 0.44);
    this.geometries.push(railGeo);

    const leftRail = new THREE.Mesh(railGeo, palette.blasterBarrel);
    leftRail.position.set(-0.032, 0.052, -0.14);
    this.slideGroup.add(leftRail);

    const rightRail = new THREE.Mesh(railGeo, palette.blasterBarrel);
    rightRail.position.set(0.032, 0.052, -0.14);
    this.slideGroup.add(rightRail);

    // 3. Central accelerator barrel + muzzle collar
    const barrelGeo = new THREE.CylinderGeometry(0.022, 0.028, 0.46, 12);
    barrelGeo.rotateX(Math.PI * 0.5);
    this.geometries.push(barrelGeo);

    const barrel = new THREE.Mesh(barrelGeo, palette.blasterBarrel);
    barrel.position.set(0, 0.02, -0.19);
    this.slideGroup.add(barrel);

    const muzzleRingGeo = new THREE.TorusGeometry(0.028, 0.006, 6, 14);
    this.geometries.push(muzzleRingGeo);
    const muzzleRing = new THREE.Mesh(muzzleRingGeo, palette.alienTrimMetal);
    muzzleRing.position.set(0, 0.02, -0.41);
    this.slideGroup.add(muzzleRing);

    // 4. Glowing plasma conduit core between rails
    const coreGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.35, 8);
    coreGeo.rotateX(Math.PI * 0.5);
    this.geometries.push(coreGeo);

    this.ammoStripMat = palette.neonCyanGlow.clone();
    const plasmaConduit = new THREE.Mesh(coreGeo, this.ammoStripMat);
    plasmaConduit.position.set(0, 0.055, -0.11);
    this.slideGroup.add(plasmaConduit);

    // 5. Holographic FPS reflex sight shroud + glass + glowing reticle dot
    const shroudGeo = new THREE.TorusGeometry(0.036, 0.006, 6, 18, Math.PI * 1.45);
    this.geometries.push(shroudGeo);
    const shroud = new THREE.Mesh(shroudGeo, palette.alienTrimMetal);
    shroud.rotation.z = -Math.PI * 0.225;
    shroud.position.set(0, 0.09, 0.02);
    this.slideGroup.add(shroud);

    const sightGlassGeo = new THREE.CircleGeometry(0.031, 16);
    this.geometries.push(sightGlassGeo);
    const sightGlassMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.extraMaterials.push(sightGlassMat);
    const sightGlass = new THREE.Mesh(sightGlassGeo, sightGlassMat);
    sightGlass.position.set(0, 0.09, 0.02);
    this.slideGroup.add(sightGlass);

    const sightDotGeo = new THREE.CircleGeometry(0.0045, 8);
    this.geometries.push(sightDotGeo);
    this.sightDotMat = new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      side: THREE.DoubleSide,
    });
    const sightDot = new THREE.Mesh(sightDotGeo, this.sightDotMat);
    sightDot.position.set(0, 0.09, 0.018);
    this.slideGroup.add(sightDot);

    // 6. Ergonomic grip + side energy cell magazine
    const gripGeo = new THREE.BoxGeometry(0.054, 0.14, 0.075);
    this.geometries.push(gripGeo);
    const grip = new THREE.Mesh(gripGeo, palette.blasterGrip);
    grip.position.set(0, -0.095, 0.08);
    grip.rotation.x = 0.28;
    this.slideGroup.add(grip);

    const cellPodGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.095, 8);
    this.geometries.push(cellPodGeo);
    const cellPod = new THREE.Mesh(cellPodGeo, this.ammoStripMat);
    cellPod.position.set(-0.044, -0.025, 0.02);
    cellPod.rotation.z = 0.12;
    this.slideGroup.add(cellPod);

    // 7. Cooling radiator fins with dynamic barrel heat glow
    this.heatVentMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      emissive: 0xff4d00,
      emissiveIntensity: 0,
      roughness: 0.35,
      metalness: 0.8,
    });
    const finGeo = new THREE.BoxGeometry(0.092, 0.012, 0.022);
    this.geometries.push(finGeo);
    for (let i = 0; i < 4; i++) {
      const fin = new THREE.Mesh(finGeo, this.heatVentMat);
      fin.position.set(0, 0.012, -0.07 - i * 0.045);
      this.slideGroup.add(fin);
    }

    // 8. Muzzle flash emitter + anchor
    this.muzzleAnchor = new THREE.Object3D();
    this.muzzleAnchor.position.set(0, 0.02, -0.44);
    this.slideGroup.add(this.muzzleAnchor);

    const flashGeo = new THREE.OctahedronGeometry(0.068, 0);
    this.geometries.push(flashGeo);
    const flashMat = new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.muzzleCore = new THREE.Mesh(flashGeo, flashMat);
    this.muzzleAnchor.add(this.muzzleCore);

    this.muzzleLight = new THREE.PointLight(0x38bdf8, 0, 5.0, 2);
    this.muzzleAnchor.add(this.muzzleLight);

    this.root.add(this.slideGroup);
    this.root.position.set(0.2, -0.21, -0.44);
  }

  public triggerFire(): void {
    this.recoilOffset = 0.09;
    this.recoilPitch = 0.16;
    this.muzzleFlashTimer = 0.095;
    this.heatLevel = Math.min(1, this.heatLevel + 0.24);
  }

  public triggerReload(): void {
    this.heatLevel = 0;
  }

  public update(
    dt: number,
    ammoRatio: number,
    isReloading: boolean,
    isPortrait: boolean,
    aimDistance: number,
    targetLocked: boolean,
    cameraYaw: number,
    cameraPitch: number
  ): void {
    this.swayPhase += dt * 2.2;
    this.heatLevel = Math.max(0, this.heatLevel - dt * 0.38);

    // Responsive FPS weapon stance (closer to center in landscape for authentic FPS feel)
    const targetX = isPortrait ? 0.13 : 0.2;
    const targetY = isPortrait ? -0.25 : -0.205;
    const targetZ = isPortrait ? -0.49 : -0.43;

    // Subtle angular rotational inertia lag when rotating the phone
    let dYaw = cameraYaw - this.prevCameraYaw;
    while (dYaw > Math.PI) dYaw -= Math.PI * 2;
    while (dYaw < -Math.PI) dYaw += Math.PI * 2;
    const dPitch = cameraPitch - this.prevCameraPitch;
    this.prevCameraYaw = cameraYaw;
    this.prevCameraPitch = cameraPitch;

    this.lagYaw = THREE.MathUtils.damp(
      this.lagYaw,
      THREE.MathUtils.clamp(-dYaw * 2.2, -0.14, 0.14),
      14,
      dt
    );
    this.lagPitch = THREE.MathUtils.damp(
      this.lagPitch,
      THREE.MathUtils.clamp(-dPitch * 2.2, -0.1, 0.1),
      14,
      dt
    );

    this.root.position.x = THREE.MathUtils.damp(this.root.position.x, targetX, 12, dt);
    this.root.position.y = THREE.MathUtils.damp(
      this.root.position.y,
      targetY + Math.sin(this.swayPhase) * 0.004,
      12,
      dt
    );
    this.root.position.z = THREE.MathUtils.damp(this.root.position.z, targetZ, 12, dt);

    // Converge blaster barrel accurately onto the camera's exact center aim point (0, 0, -aimDistance)
    const clampedDist = THREE.MathUtils.clamp(aimDistance, 3.0, 28.0);
    _localTarget.set(0, 0, -clampedDist);
    if (this.root.parent) {
      this.root.parent.localToWorld(_localTarget);
    }
    this.root.lookAt(_localTarget);
    // Add subtle weapon inertia lag on top of converged aim
    this.root.rotateY(this.lagYaw);
    this.root.rotateX(this.lagPitch);

    // Recoil spring decay
    this.recoilOffset = THREE.MathUtils.damp(this.recoilOffset, 0, 18, dt);
    this.recoilPitch = THREE.MathUtils.damp(this.recoilPitch, 0, 16, dt);

    if (isReloading) {
      this.slideGroup.rotation.x = THREE.MathUtils.damp(
        this.slideGroup.rotation.x,
        -0.42,
        10,
        dt
      );
      this.slideGroup.rotation.z = THREE.MathUtils.damp(
        this.slideGroup.rotation.z,
        0.38,
        10,
        dt
      );
    } else {
      this.slideGroup.rotation.x = THREE.MathUtils.damp(
        this.slideGroup.rotation.x,
        this.recoilPitch,
        16,
        dt
      );
      this.slideGroup.rotation.z = THREE.MathUtils.damp(this.slideGroup.rotation.z, 0, 14, dt);
    }

    this.slideGroup.position.z = this.recoilOffset;

    // Muzzle flash decay
    if (this.muzzleFlashTimer > 0) {
      this.muzzleFlashTimer = Math.max(0, this.muzzleFlashTimer - dt);
      const t = this.muzzleFlashTimer / 0.095;
      (this.muzzleCore.material as THREE.MeshBasicMaterial).opacity = t;
      this.muzzleCore.scale.setScalar(0.8 + t * 1.45);
      this.muzzleCore.rotation.z += dt * 32;
      this.muzzleLight.intensity = t * 4.8;
    } else {
      (this.muzzleCore.material as THREE.MeshBasicMaterial).opacity = 0;
      this.muzzleLight.intensity = 0;
    }

    // Reflex sight dot locks crimson when centered on an alien
    this.sightDotMat.color.setHex(targetLocked ? 0xf43f5e : 0x7dd3fc);
    this.heatVentMat.emissiveIntensity = this.heatLevel * 1.8;

    // Conduit color reflects ammo charge or reload state
    if (isReloading) {
      this.ammoStripMat.color.setHex(0xf59e0b);
      this.ammoStripMat.emissive.setHex(0xf59e0b);
      this.ammoStripMat.emissiveIntensity = 1.6 + Math.sin(this.swayPhase * 8) * 0.8;
    } else if (ammoRatio <= 0.25) {
      this.ammoStripMat.color.setHex(0xef4444);
      this.ammoStripMat.emissive.setHex(0xef4444);
      this.ammoStripMat.emissiveIntensity = 2.0;
    } else {
      this.ammoStripMat.color.setHex(0x38bdf8);
      this.ammoStripMat.emissive.setHex(0x06b6d4);
      this.ammoStripMat.emissiveIntensity = 1.5 + ammoRatio * 1.1;
    }
  }

  public dispose(): void {
    this.geometries.forEach((g) => g.dispose());
    this.extraMaterials.forEach((m) => m.dispose());
    this.ammoStripMat.dispose();
    this.sightDotMat.dispose();
    this.heatVentMat.dispose();
    (this.muzzleCore.material as THREE.MeshBasicMaterial).dispose();
  }
}
