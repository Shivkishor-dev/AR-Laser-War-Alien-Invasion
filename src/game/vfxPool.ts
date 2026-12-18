import * as THREE from 'three';

interface LaserBeam {
  group: THREE.Group;
  core: THREE.Mesh;
  halo: THREE.Mesh;
  life: number;
  maxLife: number;
}

interface Particle {
  mesh: THREE.Mesh;
  velocity: THREE.Vector3;
  life: number;
  maxLife: number;
  spin: number;
  scale0: number;
}

interface Shockwave {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  maxRadius: number;
}

export interface EnemyBolt {
  active: boolean;
  mesh: THREE.Mesh;
  hitProxy: THREE.Mesh;
  velocity: THREE.Vector3;
  damage: number;
  life: number;
}

interface PlayerBolt {
  active: boolean;
  mesh: THREE.Mesh;
  velocity: THREE.Vector3;
  life: number;
}

// Reusable scratch math objects (zero GC in loop)
const _dir = new THREE.Vector3();
const _mid = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _quat = new THREE.Quaternion();

export class VfxPool {
  private readonly beams: LaserBeam[] = [];
  private readonly playerBolts: PlayerBolt[] = [];
  private readonly particles: Particle[] = [];
  private readonly shockwaves: Shockwave[] = [];
  public readonly enemyBolts: EnemyBolt[] = [];

  private readonly sharedGeos: THREE.BufferGeometry[] = [];
  private readonly sharedMats: THREE.Material[] = [];

  constructor(private readonly scene: THREE.Scene) {
    // Laser beam pool (6 beams)
    const beamCoreGeo = new THREE.CylinderGeometry(0.014, 0.02, 1, 8);
    const beamHaloGeo = new THREE.CylinderGeometry(0.045, 0.062, 1, 8);
    this.sharedGeos.push(beamCoreGeo, beamHaloGeo);

    for (let i = 0; i < 6; i++) {
      const coreMat = new THREE.MeshBasicMaterial({
        color: 0xe0f2fe,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const haloMat = new THREE.MeshBasicMaterial({
        color: 0x06b6d4,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      this.sharedMats.push(coreMat, haloMat);

      const core = new THREE.Mesh(beamCoreGeo, coreMat);
      const halo = new THREE.Mesh(beamHaloGeo, haloMat);
      const group = new THREE.Group();
      group.add(core);
      group.add(halo);
      group.visible = false;
      this.scene.add(group);
      this.beams.push({ group, core, halo, life: 0, maxLife: 0.14 });
    }

    // High-speed 3D player laser projectiles pool (12 bolts)
    const pBoltGeo = new THREE.CylinderGeometry(0.025, 0.025, 0.72, 6);
    this.sharedGeos.push(pBoltGeo);
    const pBoltMat = new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.sharedMats.push(pBoltMat);
    for (let i = 0; i < 12; i++) {
      const mesh = new THREE.Mesh(pBoltGeo, pBoltMat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.playerBolts.push({
        active: false,
        mesh,
        velocity: new THREE.Vector3(),
        life: 0,
      });
    }

    // Particle pool (72 shards)
    const shardGeo = new THREE.OctahedronGeometry(0.075, 0);
    this.sharedGeos.push(shardGeo);
    for (let i = 0; i < 72; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      this.sharedMats.push(mat);
      const mesh = new THREE.Mesh(shardGeo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        velocity: new THREE.Vector3(),
        life: 0,
        maxLife: 0.5,
        spin: 0,
        scale0: 1,
      });
    }

    // Shockwave ring pool (8 rings)
    const ringGeo = new THREE.RingGeometry(0.28, 0.42, 24);
    this.sharedGeos.push(ringGeo);
    for (let i = 0; i < 8; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xff4d6d,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      this.sharedMats.push(mat);
      const mesh = new THREE.Mesh(ringGeo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.shockwaves.push({ mesh, life: 0, maxLife: 0.42, maxRadius: 2.2 });
    }

    // Enemy plasma bolts pool (12 bolts)
    const boltGeo = new THREE.IcosahedronGeometry(0.16, 1);
    const boltProxyGeo = new THREE.SphereGeometry(0.36, 8, 8);
    this.sharedGeos.push(boltGeo, boltProxyGeo);
    const boltMat = new THREE.MeshBasicMaterial({
      color: 0xff2a4b,
    });
    const proxyMat = new THREE.MeshBasicMaterial({ visible: false });
    this.sharedMats.push(boltMat, proxyMat);

    for (let i = 0; i < 12; i++) {
      const mesh = new THREE.Mesh(boltGeo, boltMat);
      mesh.visible = false;
      const hitProxy = new THREE.Mesh(boltProxyGeo, proxyMat);
      hitProxy.layers.set(1);
      hitProxy.userData.boltIndex = i;
      mesh.add(hitProxy);
      this.scene.add(mesh);
      this.enemyBolts.push({
        active: false,
        mesh,
        hitProxy,
        velocity: new THREE.Vector3(),
        damage: 10,
        life: 0,
      });
    }
  }

  public spawnBeam(start: THREE.Vector3, end: THREE.Vector3, colorHex = 0x06b6d4): void {
    const slot = this.beams.find((b) => b.life <= 0) ?? this.beams[0];
    _dir.subVectors(end, start);
    const len = Math.max(0.1, _dir.length());
    _dir.normalize();
    _mid.addVectors(start, end).multiplyScalar(0.5);
    _quat.setFromUnitVectors(_up, _dir);

    slot.group.position.copy(_mid);
    slot.group.quaternion.copy(_quat);
    slot.core.scale.set(1, len, 1);
    slot.halo.scale.set(1, len, 1);
    (slot.halo.material as THREE.MeshBasicMaterial).color.setHex(colorHex);
    slot.life = slot.maxLife;
    slot.group.visible = true;

    // Also launch a visible high-speed 3D laser bolt projectile along the exact trajectory
    const boltSlot = this.playerBolts.find((p) => !p.active);
    if (boltSlot) {
      boltSlot.active = true;
      boltSlot.mesh.position.copy(start);
      boltSlot.mesh.quaternion.copy(_quat);
      const speed = 72;
      boltSlot.velocity.copy(_dir).multiplyScalar(speed);
      boltSlot.life = Math.min(0.42, len / speed);
      boltSlot.mesh.visible = true;
    }
  }

  public spawnExplosion(
    origin: THREE.Vector3,
    count: number,
    primaryHex: number,
    secondaryHex: number,
    speed = 5.5,
    ringRadius = 2.1
  ): void {
    let spawned = 0;
    for (let i = 0; i < this.particles.length && spawned < count; i++) {
      const p = this.particles[i];
      if (p.life > 0) continue;
      p.mesh.position.copy(origin);
      p.velocity
        .set(Math.random() * 2 - 1, Math.random() * 2 - 0.6, Math.random() * 2 - 1)
        .normalize()
        .multiplyScalar(speed * (0.45 + Math.random() * 0.8));
      p.maxLife = 0.32 + Math.random() * 0.36;
      p.life = p.maxLife;
      p.spin = (Math.random() - 0.5) * 14;
      p.scale0 = 0.6 + Math.random() * 1.1;
      const mat = p.mesh.material as THREE.MeshBasicMaterial;
      mat.color.setHex(spawned % 2 === 0 ? primaryHex : secondaryHex);
      mat.opacity = 1;
      p.mesh.visible = true;
      spawned++;
    }

    if (ringRadius > 0) {
      const ring = this.shockwaves.find((s) => s.life <= 0) ?? this.shockwaves[0];
      ring.mesh.position.copy(origin);
      ring.maxRadius = ringRadius;
      ring.life = ring.maxLife;
      (ring.mesh.material as THREE.MeshBasicMaterial).color.setHex(primaryHex);
      ring.mesh.scale.setScalar(0.3);
      ring.mesh.visible = true;
    }
  }

  public spawnEnemyBolt(origin: THREE.Vector3, target: THREE.Vector3, speed: number, damage: number): void {
    const slot = this.enemyBolts.find((b) => !b.active);
    if (!slot) return;
    slot.active = true;
    slot.mesh.position.copy(origin);
    slot.velocity.subVectors(target, origin).normalize().multiplyScalar(speed);
    slot.damage = damage;
    slot.life = 4.5;
    slot.mesh.visible = true;
  }

  public clearEnemyBolts(): void {
    for (const b of this.enemyBolts) {
      b.active = false;
      b.mesh.visible = false;
    }
    for (const p of this.playerBolts) {
      p.active = false;
      p.mesh.visible = false;
    }
  }

  public update(
    dt: number,
    cameraPos: THREE.Vector3,
    onBoltHitPlayer: (damage: number) => void
  ): void {
    // Update high-speed player laser projectiles
    for (const pBolt of this.playerBolts) {
      if (!pBolt.active) continue;
      pBolt.life -= dt;
      if (pBolt.life <= 0) {
        pBolt.active = false;
        pBolt.mesh.visible = false;
      } else {
        pBolt.mesh.position.addScaledVector(pBolt.velocity, dt);
      }
    }

    // Update beams
    for (const b of this.beams) {
      if (b.life <= 0) continue;
      b.life -= dt;
      if (b.life <= 0) {
        b.group.visible = false;
      } else {
        const alpha = b.life / b.maxLife;
        (b.core.material as THREE.MeshBasicMaterial).opacity = alpha;
        (b.halo.material as THREE.MeshBasicMaterial).opacity = alpha * 0.72;
        const width = 0.5 + alpha * 0.7;
        b.core.scale.x = width;
        b.core.scale.z = width;
        b.halo.scale.x = width;
        b.halo.scale.z = width;
      }
    }

    // Update particles
    for (const p of this.particles) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.mesh.visible = false;
      } else {
        p.mesh.position.addScaledVector(p.velocity, dt);
        p.velocity.multiplyScalar(Math.pow(0.25, dt));
        p.velocity.y -= 2.2 * dt;
        p.mesh.rotation.x += p.spin * dt;
        p.mesh.rotation.y += p.spin * dt;
        const t = p.life / p.maxLife;
        p.mesh.scale.setScalar(p.scale0 * t);
        (p.mesh.material as THREE.MeshBasicMaterial).opacity = t;
      }
    }

    // Update shockwaves (billboarded to camera)
    for (const s of this.shockwaves) {
      if (s.life <= 0) continue;
      s.life -= dt;
      if (s.life <= 0) {
        s.mesh.visible = false;
      } else {
        const progress = 1 - s.life / s.maxLife;
        const scale = 0.35 + progress * s.maxRadius;
        s.mesh.scale.setScalar(scale);
        s.mesh.lookAt(cameraPos);
        (s.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - progress) * 0.88;
      }
    }

    // Update enemy plasma bolts
    for (const bolt of this.enemyBolts) {
      if (!bolt.active) continue;
      bolt.life -= dt;
      bolt.mesh.position.addScaledVector(bolt.velocity, dt);
      bolt.mesh.rotation.y += dt * 10;
      bolt.mesh.rotation.x += dt * 7;

      const distSq = bolt.mesh.position.distanceToSquared(cameraPos);
      if (distSq < 0.72) {
        bolt.active = false;
        bolt.mesh.visible = false;
        onBoltHitPlayer(bolt.damage);
      } else if (bolt.life <= 0) {
        bolt.active = false;
        bolt.mesh.visible = false;
      }
    }
  }

  public dispose(): void {
    this.sharedGeos.forEach((g) => g.dispose());
    this.sharedMats.forEach((m) => m.dispose());
  }
}
