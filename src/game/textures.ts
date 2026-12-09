import * as THREE from 'three';
import type { FloorStyle, MapThemeSpec, WallStyle } from './types';

export interface MaterialLibrary {
  floorMat: THREE.MeshStandardMaterial;
  wallMat: THREE.MeshStandardMaterial;
  pillarMat: THREE.MeshStandardMaterial;
  ceilingMat: THREE.MeshStandardMaterial;
  darkSteelMat: THREE.MeshStandardMaterial;
  hazardDoorMat: THREE.MeshStandardMaterial;
  crateWoodMat: THREE.MeshStandardMaterial;
  waterMat: THREE.MeshStandardMaterial | null;
  lavaMat: THREE.MeshStandardMaterial | null;
  contactShadowMat: THREE.MeshBasicMaterial;
  lightShaftAlphaTex: THREE.CanvasTexture;
  neonSignMats: {
    sector: THREE.MeshStandardMaterial;
    danger: THREE.MeshStandardMaterial;
    extract: THREE.MeshStandardMaterial;
  };
  dispose: () => void;
}

function makeCanvas(
  size: number,
  drawFn: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  drawFn(ctx, size, size);
  return canvas;
}

/**
 * Generates a true tangent-space Normal Map CanvasTexture from a grayscale height canvas via Sobel gradients.
 */
function heightCanvasToNormalTexture(
  heightCanvas: HTMLCanvasElement,
  strength: number,
  repeatX: number,
  repeatY: number,
  maxAniso: number,
): THREE.CanvasTexture {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const srcCtx = heightCanvas.getContext('2d')!;
  const src = srcCtx.getImageData(0, 0, w, h).data;

  const outCanvas = document.createElement('canvas');
  outCanvas.width = w;
  outCanvas.height = h;
  const outCtx = outCanvas.getContext('2d')!;
  const outImg = outCtx.createImageData(w, h);
  const dst = outImg.data;

  const sample = (x: number, y: number): number => {
    const cx = (x + w) % w;
    const cy = (y + h) % h;
    return src[(cy * w + cx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dX = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dY = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dZ = 1.0;
      const invLen = 1 / Math.hypot(dX, dY, dZ);

      const idx = (y * w + x) * 4;
      dst[idx] = Math.round((-dX * invLen * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round((-dY * invLen * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round((dZ * invLen * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }

  outCtx.putImageData(outImg, 0, 0);
  const tex = new THREE.CanvasTexture(outCanvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAniso;
  return tex;
}

function buildFloorPBR(
  style: FloorStyle,
  theme: MapThemeSpec,
  maxAniso: number,
  isSoftwareGl: boolean,
): { mat: THREE.MeshStandardMaterial; textures: THREE.Texture[] } {
  const size = 256;
  const repeat = 16;

  // 1. Albedo Canvas
  const albedoCanvas = makeCanvas(size, (ctx, w, h) => {
    if (style === 'wet_concrete') {
      ctx.fillStyle = '#1d222b';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 3200; i++) {
        const v = 22 + Math.floor(Math.random() * 24);
        ctx.fillStyle = `rgb(${v},${v + 3},${v + 8})`;
        ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2);
      }
      ctx.strokeStyle = '#0e1117';
      ctx.lineWidth = 3;
      ctx.strokeRect(2, 2, w - 4, h - 4);
      ctx.beginPath();
      ctx.moveTo(w / 2, 0);
      ctx.lineTo(w / 2, h);
      ctx.moveTo(0, h / 2);
      ctx.lineTo(w, h / 2);
      ctx.stroke();
      // Subtle cyan neon floor conduit trim
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.22)';
      ctx.lineWidth = 2;
      ctx.strokeRect(10, 10, w - 20, h - 20);
    } else if (style === 'grated_steel' || style === 'geothermal_grate') {
      const isLava = style === 'geothermal_grate';
      ctx.fillStyle = isLava ? '#22130e' : '#181e26';
      ctx.fillRect(0, 0, w, h);
      // Diamond plate / steel grate ribs
      ctx.strokeStyle = isLava ? '#3d2820' : '#354150';
      ctx.lineWidth = 5;
      for (let g = 0; g <= w; g += 32) {
        ctx.beginPath();
        ctx.moveTo(g, 0);
        ctx.lineTo(g, h);
        ctx.moveTo(0, g);
        ctx.lineTo(w, g);
        ctx.stroke();
      }
      // Sub-grate dark/molten slots
      ctx.fillStyle = isLava ? 'rgba(249, 115, 22, 0.42)' : '#0a0d12';
      for (let y = 6; y < h; y += 32) {
        for (let x = 6; x < w; x += 32) {
          ctx.fillRect(x, y, 20, 20);
        }
      }
      // Heavy deck border
      ctx.strokeStyle = isLava ? '#573624' : '#4a5568';
      ctx.lineWidth = 8;
      ctx.strokeRect(4, 4, w - 8, h - 8);
    } else if (style === 'flooded_water') {
      ctx.fillStyle = '#12221c';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#091410';
      ctx.lineWidth = 4;
      for (let g = 0; g <= w; g += 64) {
        ctx.beginPath();
        ctx.moveTo(g, 0);
        ctx.lineTo(g, h);
        ctx.moveTo(0, g);
        ctx.lineTo(w, g);
        ctx.stroke();
      }
      // Yellow tactile subway platform edge strips
      ctx.fillStyle = 'rgba(250, 204, 21, 0.24)';
      ctx.fillRect(0, h - 18, w, 10);
    } else if (style === 'cryo_ice') {
      ctx.fillStyle = '#1b3146';
      ctx.fillRect(0, 0, w, h);
      // Frosted hexagonal / panel seams
      ctx.strokeStyle = '#38bdf8';
      ctx.globalAlpha = 0.28;
      ctx.lineWidth = 3;
      ctx.strokeRect(6, 6, w - 12, h - 12);
      ctx.beginPath();
      ctx.moveTo(0, h / 2);
      ctx.lineTo(w, h / 2);
      ctx.moveTo(w / 2, 0);
      ctx.lineTo(w / 2, h);
      ctx.stroke();
      ctx.globalAlpha = 1;
      // Ice crystal streaks
      for (let i = 0; i < 65; i++) {
        ctx.strokeStyle = 'rgba(186, 230, 253, 0.22)';
        ctx.lineWidth = 1.5;
        const sx = Math.random() * w;
        const sy = Math.random() * h;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + (Math.random() - 0.5) * 44, sy + (Math.random() - 0.5) * 44);
        ctx.stroke();
      }
    } else {
      // circuit_grid (Server Megastructure)
      ctx.fillStyle = '#0d1422';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#1e2c44';
      ctx.lineWidth = 4;
      for (let g = 0; g <= w; g += 64) {
        ctx.beginPath();
        ctx.moveTo(g, 0);
        ctx.lineTo(g, h);
        ctx.moveTo(0, g);
        ctx.lineTo(w, g);
        ctx.stroke();
      }
      // Glowing PCB traces
      ctx.strokeStyle = 'rgba(6, 182, 212, 0.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(16, 0);
      ctx.lineTo(16, 96);
      ctx.lineTo(96, 176);
      ctx.lineTo(96, h);
      ctx.moveTo(180, 0);
      ctx.lineTo(180, 140);
      ctx.lineTo(232, 192);
      ctx.lineTo(232, h);
      ctx.stroke();
    }
  });

  // 2. Height Canvas -> Normal Map + Roughness Map + Metalness Map
  const heightCanvas = makeCanvas(size, (ctx, w, h) => {
    ctx.fillStyle = '#888888';
    ctx.fillRect(0, 0, w, h);
    if (style === 'grated_steel' || style === 'geothermal_grate') {
      ctx.fillStyle = '#202020';
      for (let y = 6; y < h; y += 32) {
        for (let x = 6; x < w; x += 32) {
          ctx.fillRect(x, y, 20, 20);
        }
      }
      ctx.strokeStyle = '#e0e0e0';
      ctx.lineWidth = 4;
      ctx.strokeRect(3, 3, w - 6, h - 6);
    } else {
      for (let i = 0; i < 2400; i++) {
        const v = 105 + Math.floor(Math.random() * 50);
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2);
      }
      ctx.strokeStyle = '#262626';
      ctx.lineWidth = 4;
      ctx.strokeRect(2, 2, w - 4, h - 4);
      ctx.beginPath();
      ctx.moveTo(w / 2, 0);
      ctx.lineTo(w / 2, h);
      ctx.moveTo(0, h / 2);
      ctx.lineTo(w, h / 2);
      ctx.stroke();
    }
  });

  // 3. Roughness Map (reflective puddles / wet sheen = dark values)
  const roughCanvas = makeCanvas(size, (ctx, w, h) => {
    const baseRough =
      style === 'cryo_ice' || style === 'flooded_water'
        ? '#262626'
        : style === 'grated_steel' || style === 'geothermal_grate'
          ? '#6e6e6e'
          : '#b4b4b4';
    ctx.fillStyle = baseRough;
    ctx.fillRect(0, 0, w, h);

    // Reflective puddles on concrete / circuit / metro floors
    if (style === 'wet_concrete' || style === 'circuit_grid' || style === 'flooded_water') {
      const puddles = [
        [68, 72, 54],
        [190, 110, 62],
        [125, 204, 58],
      ];
      for (const [px, py, pr] of puddles) {
        const grad = ctx.createRadialGradient(px, py, 6, px, py, pr);
        grad.addColorStop(0, 'rgba(14,14,14,0.95)');
        grad.addColorStop(0.7, 'rgba(28,28,28,0.82)');
        grad.addColorStop(1, 'rgba(180,180,180,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(px, py, pr, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  });

  // 4. Metalness Map
  const metalCanvas = makeCanvas(size, (ctx, w, h) => {
    const isMetal = style === 'grated_steel' || style === 'geothermal_grate' || style === 'circuit_grid';
    ctx.fillStyle = isMetal ? '#b8b8b8' : '#2a2a2a';
    ctx.fillRect(0, 0, w, h);
    if (style === 'grated_steel' || style === 'geothermal_grate') {
      ctx.fillStyle = '#181818';
      for (let y = 6; y < h; y += 32) {
        for (let x = 6; x < w; x += 32) {
          ctx.fillRect(x, y, 20, 20);
        }
      }
    }
  });

  const albedoTex = new THREE.CanvasTexture(albedoCanvas);
  albedoTex.colorSpace = THREE.SRGBColorSpace;
  albedoTex.wrapS = THREE.RepeatWrapping;
  albedoTex.wrapT = THREE.RepeatWrapping;
  albedoTex.repeat.set(repeat, repeat);
  albedoTex.anisotropy = maxAniso;

  const normalTex = heightCanvasToNormalTexture(heightCanvas, 2.2, repeat, repeat, maxAniso);

  const roughTex = new THREE.CanvasTexture(roughCanvas);
  roughTex.wrapS = THREE.RepeatWrapping;
  roughTex.wrapT = THREE.RepeatWrapping;
  roughTex.repeat.set(repeat, repeat);
  roughTex.anisotropy = maxAniso;

  const metalTex = new THREE.CanvasTexture(metalCanvas);
  metalTex.wrapS = THREE.RepeatWrapping;
  metalTex.wrapT = THREE.RepeatWrapping;
  metalTex.repeat.set(repeat, repeat);
  metalTex.anisotropy = maxAniso;

  const textures: THREE.Texture[] = [albedoTex, normalTex, roughTex, metalTex];

  const baseParams = {
    color: 0xffffff,
    map: albedoTex,
    normalMap: normalTex,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: roughTex,
    roughness: 0.92,
    metalnessMap: metalTex,
    metalness: 0.85,
    envMapIntensity: style === 'cryo_ice' || style === 'wet_concrete' ? 1.6 : 1.25,
    emissive: style === 'geothermal_grate' ? new THREE.Color(0x3a1204) : style === 'circuit_grid' ? new THREE.Color(theme.primaryAccentHex) : new THREE.Color(0x000000),
    emissiveIntensity: style === 'geothermal_grate' ? 0.65 : style === 'circuit_grid' ? 0.14 : 0,
  };

  const mat = isSoftwareGl
    ? new THREE.MeshStandardMaterial(baseParams)
    : new THREE.MeshPhysicalMaterial({
        ...baseParams,
        clearcoat: style === 'wet_concrete' || style === 'cryo_ice' || style === 'flooded_water' ? 0.72 : 0.25,
        clearcoatRoughness: style === 'cryo_ice' ? 0.08 : 0.16,
      });

  return { mat, textures };
}

function buildWallPBR(
  style: WallStyle,
  theme: MapThemeSpec,
  maxAniso: number,
): { mat: THREE.MeshStandardMaterial; textures: THREE.Texture[] } {
  const size = 256;
  const primaryHex = theme.primaryCss;
  const secondaryHex = theme.secondaryCss;

  const albedoCanvas = makeCanvas(size, (ctx, w, h) => {
    if (style === 'circuit_panel') {
      ctx.fillStyle = '#18202d';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#0e141f';
      ctx.fillRect(14, 14, w - 28, h - 28);
      // Glowing circuit traces
      ctx.strokeStyle = primaryHex;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(28, 32);
      ctx.lineTo(100, 32);
      ctx.lineTo(136, 72);
      ctx.lineTo(226, 72);
      ctx.moveTo(28, 190);
      ctx.lineTo(118, 190);
      ctx.lineTo(156, 148);
      ctx.lineTo(226, 148);
      ctx.stroke();
      ctx.strokeStyle = secondaryHex;
      ctx.lineWidth = 2;
      ctx.strokeRect(20, 96, w - 40, 26);
    } else if (style === 'orbital_steel') {
      ctx.fillStyle = '#242b35';
      ctx.fillRect(0, 0, w, h);
      // Heavy riveted hull plates
      ctx.strokeStyle = '#11161d';
      ctx.lineWidth = 6;
      ctx.strokeRect(4, 4, w - 8, h / 2 - 4);
      ctx.strokeRect(4, h / 2, w - 8, h / 2 - 4);
      // Emergency red caution stripe
      ctx.fillStyle = '#991b1b';
      ctx.fillRect(8, h * 0.68, w - 16, 18);
      // Rivets
      ctx.fillStyle = '#475569';
      for (let x = 22; x < w; x += 36) {
        ctx.fillRect(x, 16, 6, 6);
        ctx.fillRect(x, h - 24, 6, 6);
      }
    } else if (style === 'metro_tile') {
      ctx.fillStyle = '#253732';
      ctx.fillRect(0, 0, w, h);
      // Subway rectangular ceramic tiles
      const tw = 64;
      const th = 32;
      for (let r = 0; r < h / th; r++) {
        for (let c = 0; c < w / tw; c++) {
          const offset = (r % 2) * (tw / 2);
          const shade = 34 + Math.floor(Math.random() * 14);
          ctx.fillStyle = `rgb(${shade},${shade + 18},${shade + 12})`;
          ctx.fillRect(((c * tw + offset) % w) + 2, r * th + 2, tw - 4, th - 4);
        }
      }
      // Yellow/emerald subway line stripe
      ctx.fillStyle = '#065f46';
      ctx.fillRect(0, h * 0.44, w, 24);
      ctx.fillStyle = '#eab308';
      ctx.fillRect(0, h * 0.44, w, 4);
      ctx.fillRect(0, h * 0.44 + 20, w, 4);
    } else if (style === 'cryo_bulkhead') {
      ctx.fillStyle = '#1d324a';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#264362';
      ctx.fillRect(12, 12, w - 24, h - 24);
      // Frosted glass viewing slats
      ctx.fillStyle = 'rgba(125, 211, 252, 0.35)';
      ctx.fillRect(28, 36, w - 56, 52);
      ctx.fillRect(28, 126, w - 56, 52);
      ctx.strokeStyle = '#7dd3fc';
      ctx.lineWidth = 3;
      ctx.strokeRect(28, 36, w - 56, 52);
    } else if (style === 'foundry_plate') {
      ctx.fillStyle = '#231814';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#332018';
      ctx.fillRect(10, 10, w - 20, h - 20);
      // Glowing heat vents
      ctx.fillStyle = '#f97316';
      for (let y = 40; y < 120; y += 18) {
        ctx.fillRect(36, y, w - 72, 7);
      }
      ctx.strokeStyle = '#120b09';
      ctx.lineWidth = 6;
      ctx.strokeRect(4, 4, w - 8, h - 8);
    } else {
      // server_rack (Haunted Server Megastructure)
      ctx.fillStyle = '#0c111b';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#1f2b42';
      ctx.lineWidth = 6;
      ctx.strokeRect(6, 6, w - 12, h - 12);
      // Horizontal server blades + blinking LED status lights
      for (let y = 20; y < h - 20; y += 22) {
        ctx.fillStyle = '#151f30';
        ctx.fillRect(16, y, w - 32, 16);
        for (let lx = 26; lx < w - 30; lx += 18) {
          const r = Math.random();
          ctx.fillStyle = r > 0.72 ? primaryHex : r > 0.5 ? secondaryHex : '#1e293b';
          ctx.fillRect(lx, y + 5, 8, 5);
        }
      }
    }
  });

  // Emissive map for glowing circuits, heat vents, server rack LEDs, cryo slits
  const emissiveCanvas = makeCanvas(size, (ctx, w, h) => {
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, w, h);
    if (style === 'circuit_panel') {
      ctx.strokeStyle = primaryHex;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(28, 32);
      ctx.lineTo(100, 32);
      ctx.lineTo(136, 72);
      ctx.lineTo(226, 72);
      ctx.moveTo(28, 190);
      ctx.lineTo(118, 190);
      ctx.lineTo(156, 148);
      ctx.lineTo(226, 148);
      ctx.stroke();
      ctx.strokeStyle = secondaryHex;
      ctx.strokeRect(20, 96, w - 40, 26);
    } else if (style === 'server_rack') {
      for (let y = 20; y < h - 20; y += 22) {
        for (let lx = 26; lx < w - 30; lx += 18) {
          const r = Math.random();
          if (r > 0.62) {
            ctx.fillStyle = r > 0.8 ? primaryHex : secondaryHex;
            ctx.fillRect(lx, y + 5, 8, 5);
          }
        }
      }
    } else if (style === 'foundry_plate') {
      ctx.fillStyle = '#ff6a00';
      for (let y = 40; y < 120; y += 18) {
        ctx.fillRect(36, y, w - 72, 7);
      }
    } else if (style === 'cryo_bulkhead') {
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(28, 36, w - 56, 10);
      ctx.fillRect(28, 126, w - 56, 10);
    } else if (style === 'orbital_steel') {
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(14, h * 0.68 + 6, w - 28, 5);
    }
  });

  const heightCanvas = makeCanvas(size, (ctx, w, h) => {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#202020';
    ctx.lineWidth = 5;
    ctx.strokeRect(4, 4, w - 8, h - 8);
    for (let y = 32; y < h; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
  });

  const albedoTex = new THREE.CanvasTexture(albedoCanvas);
  albedoTex.colorSpace = THREE.SRGBColorSpace;
  albedoTex.wrapS = THREE.RepeatWrapping;
  albedoTex.wrapT = THREE.RepeatWrapping;
  albedoTex.repeat.set(1, 1.5);
  albedoTex.anisotropy = maxAniso;

  const emissiveTex = new THREE.CanvasTexture(emissiveCanvas);
  emissiveTex.colorSpace = THREE.SRGBColorSpace;
  emissiveTex.wrapS = THREE.RepeatWrapping;
  emissiveTex.wrapT = THREE.RepeatWrapping;
  emissiveTex.repeat.set(1, 1.5);
  emissiveTex.anisotropy = maxAniso;

  const normalTex = heightCanvasToNormalTexture(heightCanvas, 2.0, 1, 1.5, maxAniso);

  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: albedoTex,
    normalMap: normalTex,
    normalScale: new THREE.Vector2(0.75, 0.75),
    emissive: new THREE.Color(0xffffff),
    emissiveMap: emissiveTex,
    emissiveIntensity: style === 'server_rack' || style === 'circuit_panel' ? 1.4 : style === 'foundry_plate' ? 1.3 : 0.85,
    roughness: style === 'metro_tile' || style === 'cryo_bulkhead' ? 0.36 : 0.62,
    metalness: style === 'metro_tile' ? 0.2 : 0.62,
    envMapIntensity: 1.05,
  });

  return { mat, textures: [albedoTex, emissiveTex, normalTex] };
}

function createHazardStripeTexture(maxAniso: number): THREE.CanvasTexture {
  const canvas = makeCanvas(512, (ctx, w, h) => {
    ctx.fillStyle = '#232830';
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 3) {
      const v = 28 + Math.floor(Math.random() * 14);
      ctx.fillStyle = `rgba(${v},${v + 4},${v + 8},0.35)`;
      ctx.fillRect(0, y, w, 2);
    }
    ctx.fillStyle = '#15191f';
    ctx.fillRect(0, h * 0.28, w, 16);
    ctx.fillRect(0, h * 0.68, w, 16);

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, h * 0.74, w, h * 0.16);
    ctx.clip();
    ctx.fillStyle = '#d99116';
    ctx.fillRect(0, h * 0.74, w, h * 0.16);
    ctx.fillStyle = '#141619';
    for (let x = -h; x < w + h; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, h * 0.74);
      ctx.lineTo(x + 32, h * 0.74);
      ctx.lineTo(x - 16, h * 0.92);
      ctx.lineTo(x - 48, h * 0.92);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    ctx.fillStyle = 'rgba(235, 240, 245, 0.78)';
    ctx.font = 'bold 42px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('BLAST DOOR // LOCK', w / 2, h * 0.52);
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function createCeilingGrateTexture(maxAniso: number): THREE.CanvasTexture {
  const canvas = makeCanvas(256, (ctx, w, h) => {
    ctx.fillStyle = '#0e1318';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#252c36';
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, w - 8, h - 8);
    ctx.lineWidth = 3;
    for (let i = 32; i < w; i += 32) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, h);
      ctx.moveTo(0, i);
      ctx.lineTo(w, i);
      ctx.stroke();
    }
  });
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(20, 20);
  tex.anisotropy = maxAniso;
  return tex;
}

function createNeonSignMaterial(
  text: string,
  subtext: string,
  accentHex: string,
  emissiveHex: number,
  maxAniso: number,
): { mat: THREE.MeshStandardMaterial; tex: THREE.CanvasTexture } {
  const canvas = makeCanvas(512, (ctx, w, h) => {
    ctx.fillStyle = '#070a10';
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 10;
    ctx.strokeRect(18, 18, w - 36, h - 36);

    ctx.fillStyle = accentHex;
    ctx.font = '800 58px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, w / 2, h * 0.42);

    ctx.fillStyle = '#e6edf5';
    ctx.font = '700 26px monospace';
    ctx.fillText(subtext, w / 2, h * 0.72);
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;

  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    emissive: new THREE.Color(emissiveHex),
    emissiveMap: tex,
    emissiveIntensity: 1.75,
    roughness: 0.22,
    metalness: 0.2,
  });

  return { mat, tex };
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = makeCanvas(128, (ctx, w, h) => {
    const grad = ctx.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, w / 2);
    grad.addColorStop(0, 'rgba(0,0,0,0.82)');
    grad.addColorStop(0.55, 'rgba(0,0,0,0.38)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  });
  return new THREE.CanvasTexture(canvas);
}

function createLightShaftAlphaTexture(): THREE.CanvasTexture {
  const canvas = makeCanvas(128, (ctx, w, h) => {
    const vGrad = ctx.createLinearGradient(0, 0, 0, h);
    vGrad.addColorStop(0, 'rgba(255,255,255,0.65)');
    vGrad.addColorStop(0.3, 'rgba(255,255,255,0.28)');
    vGrad.addColorStop(0.75, 'rgba(255,255,255,0.06)');
    vGrad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = vGrad;
    ctx.fillRect(0, 0, w, h);
  });
  return new THREE.CanvasTexture(canvas);
}

export function createMaterialLibrary(
  renderer: THREE.WebGLRenderer,
  theme: MapThemeSpec,
  isSoftwareGl = false,
): MaterialLibrary {
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const textures: THREE.Texture[] = [];
  const materials: THREE.Material[] = [];

  const floorPbr = buildFloorPBR(theme.floorStyle, theme, maxAniso, isSoftwareGl);
  textures.push(...floorPbr.textures);
  materials.push(floorPbr.mat);

  const wallPbr = buildWallPBR(theme.wallStyle, theme, maxAniso);
  textures.push(...wallPbr.textures);
  materials.push(wallPbr.mat);

  const pillarMat = new THREE.MeshStandardMaterial({
    color: 0x303844,
    roughness: 0.38,
    metalness: 0.82,
    envMapIntensity: 1.2,
  });
  materials.push(pillarMat);

  const ceilingTex = createCeilingGrateTexture(maxAniso);
  textures.push(ceilingTex);
  const ceilingMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: ceilingTex,
    roughness: 0.65,
    metalness: 0.55,
  });
  materials.push(ceilingMat);

  const darkSteelMat = new THREE.MeshStandardMaterial({
    color: 0x262d36,
    roughness: 0.34,
    metalness: 0.86,
    envMapIntensity: 1.25,
  });
  materials.push(darkSteelMat);

  const hazardTex = createHazardStripeTexture(maxAniso);
  textures.push(hazardTex);
  const hazardDoorMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: hazardTex,
    roughness: 0.45,
    metalness: 0.68,
    envMapIntensity: 1.1,
  });
  materials.push(hazardDoorMat);

  const crateWoodMat = new THREE.MeshStandardMaterial({
    color: 0x5c4734,
    roughness: 0.82,
    metalness: 0.1,
  });
  materials.push(crateWoodMat);

  let waterMat: THREE.MeshStandardMaterial | null = null;
  if (theme.hasWaterPlane) {
    waterMat = new THREE.MeshStandardMaterial({
      color: 0x0b3a2e,
      roughness: 0.08,
      metalness: 0.82,
      transparent: true,
      opacity: 0.52,
      envMapIntensity: 2.0,
    });
    materials.push(waterMat);
  }

  let lavaMat: THREE.MeshStandardMaterial | null = null;
  if (theme.hasLavaGlow) {
    lavaMat = new THREE.MeshStandardMaterial({
      color: 0xf97316,
      emissive: 0xff4500,
      emissiveIntensity: 3.2,
      roughness: 0.35,
    });
    materials.push(lavaMat);
  }

  const shadowTex = createContactShadowTexture();
  const lightShaftAlphaTex = createLightShaftAlphaTexture();
  textures.push(shadowTex, lightShaftAlphaTex);
  const contactShadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
  });
  materials.push(contactShadowMat);

  const sectorSign = createNeonSignMaterial(
    theme.signPrimary[0],
    theme.signPrimary[1],
    theme.primaryCss,
    theme.primaryAccentHex,
    maxAniso,
  );
  const dangerSign = createNeonSignMaterial(
    theme.signCaution[0],
    theme.signCaution[1],
    theme.secondaryCss,
    theme.secondaryAccentHex,
    maxAniso,
  );
  const extractSign = createNeonSignMaterial(
    theme.signExtract[0],
    theme.signExtract[1],
    '#22d3ee',
    0x06b6d4,
    maxAniso,
  );
  textures.push(sectorSign.tex, dangerSign.tex, extractSign.tex);
  materials.push(sectorSign.mat, dangerSign.mat, extractSign.mat);

  return {
    floorMat: floorPbr.mat,
    wallMat: wallPbr.mat,
    pillarMat,
    ceilingMat,
    darkSteelMat,
    hazardDoorMat,
    crateWoodMat,
    waterMat,
    lavaMat,
    contactShadowMat,
    lightShaftAlphaTex,
    neonSignMats: {
      sector: sectorSign.mat,
      danger: dangerSign.mat,
      extract: extractSign.mat,
    },
    dispose: () => {
      textures.forEach((t) => t.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
