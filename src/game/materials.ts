import * as THREE from 'three';

export interface MaterialPalette {
  chitinDark: THREE.MeshStandardMaterial;
  chitinArmor: THREE.MeshPhysicalMaterial;
  stalkerCarapace: THREE.MeshPhysicalMaterial;
  wardenGold: THREE.MeshPhysicalMaterial;
  alienTrimMetal: THREE.MeshStandardMaterial;
  crimsonCore: THREE.MeshStandardMaterial;
  amberTelegraph: THREE.MeshStandardMaterial;
  neonCyanGlow: THREE.MeshStandardMaterial;
  blasterBody: THREE.MeshStandardMaterial;
  blasterBarrel: THREE.MeshPhysicalMaterial;
  blasterGrip: THREE.MeshStandardMaterial;
  holoGridTex: THREE.CanvasTexture;
  chitinTex: THREE.CanvasTexture;
  dispose: () => void;
}

function createChitinHexTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1b2336';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle biomech panel seams & micro-hexes
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.16)';
  ctx.lineWidth = 2;
  const step = 32;
  for (let y = 0; y <= 256; y += step) {
    for (let x = 0; x <= 256; x += step) {
      const offsetX = (y / step) % 2 === 0 ? 0 : step / 2;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const angle = (Math.PI / 3) * i;
        const px = x + offsetX + Math.cos(angle) * 14;
        const py = y + Math.sin(angle) * 14;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
    }
  }

  // Diagonal micro-scratches for specular breakup
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 40; i++) {
    const sx = Math.random() * 256;
    const sy = Math.random() * 256;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + 18, sy + 9);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  return tex;
}

function createHoloGridTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#040916';
  ctx.fillRect(0, 0, 512, 512);

  // Sub-grid
  ctx.strokeStyle = 'rgba(6, 182, 212, 0.14)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= 512; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();
  }

  // Major grid lines
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.42)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 512; i += 128) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();
  }

  // Intersection ticks
  ctx.fillStyle = 'rgba(56, 189, 248, 0.85)';
  for (let y = 0; y <= 512; y += 128) {
    for (let x = 0; x <= 512; x += 128) {
      ctx.fillRect(x - 3, y - 3, 6, 6);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(22, 22);
  return tex;
}

export function createMaterialPalette(renderer: THREE.WebGLRenderer): MaterialPalette {
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const chitinTex = createChitinHexTexture();
  chitinTex.anisotropy = maxAniso;

  const holoGridTex = createHoloGridTexture();
  holoGridTex.anisotropy = maxAniso;

  const chitinDark = new THREE.MeshStandardMaterial({
    color: 0x161c2c,
    map: chitinTex,
    roughness: 0.62,
    metalness: 0.25,
  });

  const chitinArmor = new THREE.MeshPhysicalMaterial({
    color: 0x263554,
    map: chitinTex,
    roughness: 0.28,
    metalness: 0.72,
    clearcoat: 0.7,
    clearcoatRoughness: 0.22,
  });

  const stalkerCarapace = new THREE.MeshPhysicalMaterial({
    color: 0x3a1c3b,
    map: chitinTex,
    roughness: 0.26,
    metalness: 0.68,
    iridescence: 0.55,
    iridescenceIOR: 1.4,
    clearcoat: 0.8,
  });

  const wardenGold = new THREE.MeshPhysicalMaterial({
    color: 0x451a22,
    roughness: 0.22,
    metalness: 0.86,
    clearcoat: 0.9,
    clearcoatRoughness: 0.15,
  });

  const alienTrimMetal = new THREE.MeshStandardMaterial({
    color: 0x7a8aa8,
    roughness: 0.18,
    metalness: 0.92,
  });

  const crimsonCore = new THREE.MeshStandardMaterial({
    color: 0xff2a4b,
    emissive: 0xff1e3c,
    emissiveIntensity: 2.2,
    roughness: 0.2,
    metalness: 0.1,
  });

  const amberTelegraph = new THREE.MeshStandardMaterial({
    color: 0xff9f1c,
    emissive: 0xff6b00,
    emissiveIntensity: 1.8,
    roughness: 0.22,
    metalness: 0.15,
  });

  const neonCyanGlow = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x06b6d4,
    emissiveIntensity: 2.3,
    roughness: 0.15,
    metalness: 0.1,
  });

  const blasterBody = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.45,
    metalness: 0.65,
  });

  const blasterBarrel = new THREE.MeshPhysicalMaterial({
    color: 0x64748b,
    roughness: 0.18,
    metalness: 0.92,
    clearcoat: 0.5,
  });

  const blasterGrip = new THREE.MeshStandardMaterial({
    color: 0x0b0f1a,
    roughness: 0.85,
    metalness: 0.1,
  });

  const allMaterials = [
    chitinDark,
    chitinArmor,
    stalkerCarapace,
    wardenGold,
    alienTrimMetal,
    crimsonCore,
    amberTelegraph,
    neonCyanGlow,
    blasterBody,
    blasterBarrel,
    blasterGrip,
  ];

  return {
    chitinDark,
    chitinArmor,
    stalkerCarapace,
    wardenGold,
    alienTrimMetal,
    crimsonCore,
    amberTelegraph,
    neonCyanGlow,
    blasterBody,
    blasterBarrel,
    blasterGrip,
    holoGridTex,
    chitinTex,
    dispose: () => {
      allMaterials.forEach((m) => m.dispose());
      holoGridTex.dispose();
      chitinTex.dispose();
    },
  };
}
