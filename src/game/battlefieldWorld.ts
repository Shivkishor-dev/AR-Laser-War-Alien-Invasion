import * as THREE from 'three';
import { MaterialPalette } from './materials';

export interface CoverObstacle {
  group: THREE.Group;
  hitMesh: THREE.Mesh;
  baseAngle: number;
  baseRadius: number;
  orbitSpeed: number;
  bobPhase: number;
}

const _dummy = new THREE.Object3D();

export class BattlefieldWorld {
  public readonly root: THREE.Group;
  public readonly coverObstacles: CoverObstacle[] = [];
  public readonly coverHitMeshes: THREE.Object3D[] = [];

  private readonly gridTex: THREE.CanvasTexture;
  private readonly stars: THREE.Points;
  private readonly dustMotes: THREE.Points;
  private readonly dustPositions: Float32Array;
  private readonly dustCount = 260;

  private readonly orbitalRing: THREE.Mesh;
  private readonly carrierFleet: THREE.Group[] = [];

  // Continuously scrolling instanced terrain mesas & highway beacons
  private readonly mesaMesh: THREE.InstancedMesh;
  private readonly mesaCount = 32;
  private readonly mesaData: Array<{ x: number; z: number; sx: number; sy: number; sz: number }> = [];

  private readonly beaconMesh: THREE.InstancedMesh;
  private readonly beaconCount = 20;
  private readonly beaconData: Array<{ x: number; z: number }> = [];

  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];

  constructor(palette: MaterialPalette) {
    this.root = new THREE.Group();
    this.gridTex = palette.holoGridTex;

    // 1. Continuous tactical terrain floor with scrolling holographic grid
    const groundGeo = new THREE.PlaneGeometry(140, 140);
    this.geometries.push(groundGeo);
    const groundMat = new THREE.MeshStandardMaterial({
      map: this.gridTex,
      roughness: 0.68,
      metalness: 0.42,
      color: 0x0b1730,
    });
    this.materials.push(groundMat);
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI * 0.5;
    ground.position.y = -1.65;
    this.root.add(ground);

    // 2. Twin central plasma runway energy rails extending to horizon
    const railGeo = new THREE.PlaneGeometry(0.28, 120);
    this.geometries.push(railGeo);
    const railMat = new THREE.MeshBasicMaterial({
      color: 0x0ea5e9,
      transparent: true,
      opacity: 0.38,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    this.materials.push(railMat);
    [-3.4, 3.4].forEach((rx) => {
      const rail = new THREE.Mesh(railGeo, railMat);
      rail.rotation.x = -Math.PI * 0.5;
      rail.position.set(rx, -1.63, -22);
      this.root.add(rail);
    });

    // 3. Concentric tactical radar rings around the player's hover platform
    const ringRadii = [4.8, 9.2, 14.5];
    ringRadii.forEach((r, idx) => {
      const ringGeo = new THREE.RingGeometry(r - 0.045, r + 0.045, 64);
      this.geometries.push(ringGeo);
      const ringMat = new THREE.MeshBasicMaterial({
        color: idx === 0 ? 0xf43f5e : 0x38bdf8,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: idx === 0 ? 0.38 : 0.22,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });
      this.materials.push(ringMat);
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = -Math.PI * 0.5;
      ring.position.y = -1.62 + idx * 0.004;
      this.root.add(ring);
    });

    // 4. Streaming canyon ridge monoliths & distant sci-fi structures (InstancedMesh)
    const mesaGeo = new THREE.CylinderGeometry(1.1, 2.2, 1, 6);
    this.geometries.push(mesaGeo);
    const mesaMat = new THREE.MeshStandardMaterial({
      color: 0x0f1c36,
      roughness: 0.55,
      metalness: 0.6,
    });
    this.materials.push(mesaMat);
    this.mesaMesh = new THREE.InstancedMesh(mesaGeo, mesaMat, this.mesaCount);
    this.mesaMesh.frustumCulled = false;

    for (let i = 0; i < this.mesaCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const lane = 18 + (i % 4) * 7.5 + Math.random() * 4;
      const z = -60 + (i / this.mesaCount) * 105;
      const sx = 1.4 + (i % 3) * 0.85;
      const sy = 5.5 + (i % 5) * 3.4;
      const sz = 1.4 + ((i + 1) % 3) * 0.9;
      this.mesaData.push({ x: side * lane, z, sx, sy, sz });
      _dummy.position.set(side * lane, -1.65 + sy * 0.5, z);
      _dummy.scale.set(sx, sy, sz);
      _dummy.rotation.y = (i * 0.47) % Math.PI;
      _dummy.updateMatrix();
      this.mesaMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.mesaMesh.instanceMatrix.needsUpdate = true;
    this.mesaMesh.computeBoundingSphere();
    this.root.add(this.mesaMesh);

    // 5. Streaming glowing perimeter pylon beacons along the forward corridor
    const beaconGeo = new THREE.CylinderGeometry(0.11, 0.16, 4.2, 6);
    this.geometries.push(beaconGeo);
    const beaconMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.65,
    });
    this.materials.push(beaconMat);
    this.beaconMesh = new THREE.InstancedMesh(beaconGeo, beaconMat, this.beaconCount);
    this.beaconMesh.frustumCulled = false;
    for (let i = 0; i < this.beaconCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const x = side * 14.2;
      const z = -55 + Math.floor(i / 2) * 9.5;
      this.beaconData.push({ x, z });
      _dummy.position.set(x, 0.45, z);
      _dummy.scale.set(1, 1, 1);
      _dummy.rotation.set(0, 0, 0);
      _dummy.updateMatrix();
      this.beaconMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.beaconMesh.instanceMatrix.needsUpdate = true;
    this.beaconMesh.computeBoundingSphere();
    this.root.add(this.beaconMesh);

    // 6. Distant rotating megastructure orbital ring in upper sky
    const orbitalGeo = new THREE.TorusGeometry(42, 0.75, 8, 64);
    this.geometries.push(orbitalGeo);
    const orbitalMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      emissive: 0x0284c7,
      emissiveIntensity: 0.85,
      roughness: 0.35,
      metalness: 0.85,
    });
    this.materials.push(orbitalMat);
    this.orbitalRing = new THREE.Mesh(orbitalGeo, orbitalMat);
    this.orbitalRing.position.set(0, 14, -26);
    this.orbitalRing.rotation.x = Math.PI * 0.32;
    this.orbitalRing.rotation.y = 0.28;
    this.root.add(this.orbitalRing);

    // 7. Distant patrolling alien dreadnought / carrier silhouettes in sky
    const carrierBodyGeo = new THREE.OctahedronGeometry(2.6, 0);
    const carrierWingGeo = new THREE.BoxGeometry(7.2, 0.35, 1.8);
    const carrierCoreGeo = new THREE.SphereGeometry(0.65, 8, 8);
    this.geometries.push(carrierBodyGeo, carrierWingGeo, carrierCoreGeo);
    const carrierHullMat = new THREE.MeshStandardMaterial({
      color: 0x111827,
      roughness: 0.45,
      metalness: 0.78,
    });
    const carrierGlowMat = new THREE.MeshBasicMaterial({ color: 0xf43f5e });
    this.materials.push(carrierHullMat, carrierGlowMat);

    for (let i = 0; i < 3; i++) {
      const fleet = new THREE.Group();
      const hull = new THREE.Mesh(carrierBodyGeo, carrierHullMat);
      hull.scale.set(1.2, 0.45, 2.2);
      fleet.add(hull);
      const wing = new THREE.Mesh(carrierWingGeo, carrierHullMat);
      fleet.add(wing);
      const core = new THREE.Mesh(carrierCoreGeo, carrierGlowMat);
      core.position.set(0, -0.35, 1.4);
      fleet.add(core);
      fleet.position.set((i - 1) * 24, 10.5 + i * 2.5, -36 - i * 8);
      this.root.add(fleet);
      this.carrierFleet.push(fleet);
    }

    // 8. Tactical 3D Arena Cover Barricades (composite multi-part shields aliens hide behind)
    this.buildCoverObstacles(palette);

    // 9. Starfield dome
    const starCount = 420;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.48;
      const rad = 44 + Math.random() * 14;
      starPos[i * 3] = rad * Math.sin(phi) * Math.cos(theta);
      starPos[i * 3 + 1] = rad * Math.cos(phi) + 2.0;
      starPos[i * 3 + 2] = rad * Math.sin(phi) * Math.sin(theta);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    this.geometries.push(starGeo);
    const starMat = new THREE.PointsMaterial({
      color: 0xbae6fd,
      size: 0.24,
      transparent: true,
      opacity: 0.88,
    });
    this.materials.push(starMat);
    this.stars = new THREE.Points(starGeo, starMat);
    this.root.add(this.stars);

    // 10. Streaming atmospheric dust & energy motes passing the player
    this.dustPositions = new Float32Array(this.dustCount * 3);
    for (let i = 0; i < this.dustCount; i++) {
      this.dustPositions[i * 3] = (Math.random() - 0.5) * 32;
      this.dustPositions[i * 3 + 1] = -1.2 + Math.random() * 9.5;
      this.dustPositions[i * 3 + 2] = -32 + Math.random() * 44;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(this.dustPositions, 3));
    this.geometries.push(dustGeo);
    const dustMat = new THREE.PointsMaterial({
      color: 0x38bdf8,
      size: 0.14,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.materials.push(dustMat);
    this.dustMotes = new THREE.Points(dustGeo, dustMat);
    this.root.add(this.dustMotes);
  }

  private buildCoverObstacles(palette: MaterialPalette): void {
    const baseGeo = new THREE.BoxGeometry(2.1, 0.35, 0.72);
    const shieldGeo = new THREE.BoxGeometry(1.85, 1.45, 0.18);
    const trimGeo = new THREE.BoxGeometry(2.0, 0.1, 0.24);
    const hitGeo = new THREE.BoxGeometry(2.0, 1.7, 0.45);
    this.geometries.push(baseGeo, shieldGeo, trimGeo, hitGeo);

    const shieldMat = new THREE.MeshStandardMaterial({
      color: 0x0c2440,
      emissive: 0x0284c7,
      emissiveIntensity: 0.55,
      roughness: 0.25,
      metalness: 0.65,
      transparent: true,
      opacity: 0.84,
    });
    const proxyMat = new THREE.MeshBasicMaterial({ visible: false });
    this.materials.push(shieldMat, proxyMat);

    const count = 6;
    for (let i = 0; i < count; i++) {
      const group = new THREE.Group();
      const base = new THREE.Mesh(baseGeo, palette.blasterBody);
      base.position.y = -1.46;
      group.add(base);

      const shield = new THREE.Mesh(shieldGeo, shieldMat);
      shield.position.y = -0.58;
      group.add(shield);

      const topTrim = new THREE.Mesh(trimGeo, palette.neonCyanGlow);
      topTrim.position.y = 0.16;
      group.add(topTrim);

      const hitMesh = new THREE.Mesh(hitGeo, proxyMat);
      hitMesh.position.y = -0.62;
      hitMesh.layers.set(2);
      hitMesh.userData.coverIndex = i;
      group.add(hitMesh);

      const baseAngle = (i / count) * Math.PI * 2 + 0.35;
      const baseRadius = i % 2 === 0 ? 7.2 : 9.4;
      group.position.set(
        -Math.sin(baseAngle) * baseRadius,
        0,
        -Math.cos(baseAngle) * baseRadius
      );
      group.lookAt(0, 0, 0);

      this.root.add(group);
      this.coverHitMeshes.push(hitMesh);
      this.coverObstacles.push({
        group,
        hitMesh,
        baseAngle,
        baseRadius,
        orbitSpeed: (i % 2 === 0 ? 1 : -1) * 0.045,
        bobPhase: i * 1.1,
      });
    }
  }

  public update(dt: number, elapsedSec: number, worldSpeed = 5.4): void {
    // 1. Scroll terrain grid continuously forward under player
    this.gridTex.offset.y -= dt * (worldSpeed * 0.085);

    // 2. Stream outer canyon monoliths & beacons seamlessly toward camera
    for (let i = 0; i < this.mesaCount; i++) {
      const m = this.mesaData[i];
      m.z += worldSpeed * dt;
      if (m.z > 45) m.z -= 105;
      _dummy.position.set(m.x, -1.65 + m.sy * 0.5, m.z);
      _dummy.scale.set(m.sx, m.sy, m.sz);
      _dummy.rotation.y = (i * 0.47) % Math.PI;
      _dummy.updateMatrix();
      this.mesaMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.mesaMesh.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < this.beaconCount; i++) {
      const b = this.beaconData[i];
      b.z += worldSpeed * dt;
      if (b.z > 40) b.z -= 95;
      _dummy.position.set(b.x, 0.45, b.z);
      _dummy.scale.set(1, 1, 1);
      _dummy.rotation.set(0, 0, 0);
      _dummy.updateMatrix();
      this.beaconMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.beaconMesh.instanceMatrix.needsUpdate = true;

    // 3. Stream atmospheric dust motes past camera
    for (let i = 0; i < this.dustCount; i++) {
      let z = this.dustPositions[i * 3 + 2] + worldSpeed * 1.65 * dt;
      if (z > 12) {
        z = -32 - Math.random() * 4;
        this.dustPositions[i * 3] = (Math.random() - 0.5) * 32;
        this.dustPositions[i * 3 + 1] = -1.2 + Math.random() * 9.5;
      }
      this.dustPositions[i * 3 + 2] = z;
    }
    (this.dustMotes.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;

    // 4. Rotate sky dome, orbital megastructure, and patrolling dreadnought fleet
    this.stars.rotation.y += dt * 0.012;
    this.orbitalRing.rotation.z += dt * 0.045;
    for (let i = 0; i < this.carrierFleet.length; i++) {
      const f = this.carrierFleet[i];
      f.position.x += Math.sin(elapsedSec * 0.18 + i * 2.1) * dt * 1.8;
      f.position.y = 10.5 + i * 2.5 + Math.sin(elapsedSec * 0.6 + i) * 0.7;
    }

    // 5. Gently hover-reposition tactical cover barricades in mid-ground
    for (const obs of this.coverObstacles) {
      obs.baseAngle += obs.orbitSpeed * dt;
      obs.bobPhase += dt * 1.4;
      obs.group.position.set(
        -Math.sin(obs.baseAngle) * obs.baseRadius,
        Math.sin(obs.bobPhase) * 0.06,
        -Math.cos(obs.baseAngle) * obs.baseRadius
      );
      obs.group.lookAt(0, 0, 0);
    }
  }

  public dispose(): void {
    this.geometries.forEach((g) => g.dispose());
    this.materials.forEach((m) => m.dispose());
  }
}
