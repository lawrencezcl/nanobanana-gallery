import * as THREE from 'three';
import { getCurrentSiteBrand } from '../lib/siteBrand';

export interface ProceduralSurfaceSet {
  colorMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

/**
 * Deterministic lightweight hash so procedural stone grain looks organic and identical across loads.
 */
function hash2d(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

/**
 * Generates paired tileable Honed Architectural Travertine / Terrazzo CanvasTextures:
 * - colorMap (sRGB)
 * - bumpMap (linear micro-relief)
 * - roughnessMap (linear stone + polished aggregate contrast)
 */
export function createTravertineTextures(maxAnisotropy: number): ProceduralSurfaceSet {
  const size = 512;

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;

  // Base neutral architectural stone tone (tinted per lighting mood via material.color)
  cCtx.fillStyle = '#e8e4db';
  cCtx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  rCtx.fillStyle = '#b8b8b8';
  rCtx.fillRect(0, 0, size, size);

  // Subtle horizontal travertine sedimentary veining
  for (let y = 0; y < size; y += 3) {
    const wave = Math.sin(y * 0.055) * 0.5 + 0.5;
    const tone = Math.round(220 + wave * 18);
    cCtx.fillStyle = `rgba(${tone}, ${tone - 4}, ${tone - 11}, 0.24)`;
    cCtx.fillRect(0, y, size, 2);

    const bVal = Math.round(120 + wave * 20);
    bCtx.fillStyle = `rgba(${bVal}, ${bVal}, ${bVal}, 0.28)`;
    bCtx.fillRect(0, y, size, 2);
  }

  // Fine mineral terrazzo speckles
  for (let i = 0; i < 1600; i++) {
    const x = hash2d(i, 1.3) * size;
    const y = hash2d(i, 7.9) * size;
    const r = 0.7 + hash2d(i, 13.7) * 2.1;
    const dark = hash2d(i, 23.1) > 0.45;

    cCtx.fillStyle = dark ? 'rgba(130, 124, 114, 0.18)' : 'rgba(255, 252, 245, 0.24)';
    cCtx.beginPath();
    cCtx.arc(x, y, r, 0, Math.PI * 2);
    cCtx.fill();

    const rv = dark ? 145 : 95;
    rCtx.fillStyle = `rgba(${rv}, ${rv}, ${rv}, 0.35)`;
    rCtx.beginPath();
    rCtx.arc(x, y, r * 1.1, 0, Math.PI * 2);
    rCtx.fill();
  }

  // Architectural 2x2 honed stone tile mortar hairlines
  const drawGrid = (ctx: CanvasRenderingContext2D, stroke: string, width: number) => {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    for (const pos of [0, size / 2]) {
      ctx.beginPath();
      ctx.moveTo(pos, 0);
      ctx.lineTo(pos, size);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(0, pos);
      ctx.lineTo(size, pos);
      ctx.stroke();
    }
  };
  drawGrid(cCtx, 'rgba(92, 86, 76, 0.24)', 2);
  drawGrid(bCtx, 'rgba(42, 42, 42, 0.75)', 3);
  drawGrid(rCtx, 'rgba(230, 230, 230, 0.8)', 3);

  const colorMap = new THREE.CanvasTexture(colorCanvas);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  colorMap.wrapS = THREE.RepeatWrapping;
  colorMap.wrapT = THREE.RepeatWrapping;
  colorMap.repeat.set(9, 9);
  colorMap.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(9, 9);
  bumpMap.anisotropy = maxAnisotropy;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(9, 9);
  roughnessMap.anisotropy = maxAnisotropy;

  return { colorMap, bumpMap, roughnessMap };
}

/**
 * Generates a linear directional brushed-metal micro-grain texture for brushed Banana Gold & bronze.
 */
export function createBrushedMetalMap(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y++) {
    const shade = Math.round(108 + hash2d(y, 5.1) * 44);
    ctx.fillStyle = `rgb(${shade}, ${shade}, ${shade})`;
    ctx.fillRect(0, y, size, 1);
  }

  for (let i = 0; i < 420; i++) {
    const y = Math.floor(hash2d(i, 9.7) * size);
    const x = hash2d(i, 3.3) * size;
    const w = 24 + hash2d(i, 17.4) * 90;
    const v = hash2d(i, 29.2) > 0.5 ? 168 : 88;
    ctx.fillStyle = `rgba(${v}, ${v}, ${v}, 0.26)`;
    ctx.fillRect(x, y, w, 1);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Generates a soft radial alpha contact-shadow texture placed at floorY + 0.015 beneath props.
 */
export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    size * 0.05,
    size / 2,
    size / 2,
    size * 0.48,
  );
  grad.addColorStop(0, 'rgba(6, 6, 10, 0.72)');
  grad.addColorStop(0.45, 'rgba(6, 6, 10, 0.36)');
  grad.addColorStop(0.78, 'rgba(6, 6, 10, 0.10)');
  grad.addColorStop(1, 'rgba(6, 6, 10, 0.0)');

  ctx.clearRect(0, 0, size, size);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates an editorial archival museum exhibition plate texture used instantly on frame 0
 * while high-res local artwork JPGs decode (and as a zero-broken-frame fallback).
 */
export function createArtworkPlaceholderTexture(
  title: string,
  modelLabel: string,
  index: number,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const width = 512;
  const height = 640;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // Rich tonal museum backdrop
  const palettes: [string, string, string][] = [
    ['#191714', '#312A22', '#F5C400'],
    ['#151920', '#273140', '#EAB308'],
    ['#1E1918', '#3B2D28', '#F5C400'],
    ['#131A19', '#223331', '#F5C400'],
    ['#1B1821', '#312A3E', '#EAB308'],
    ['#1A1B1E', '#2D3038', '#F5C400'],
  ];
  const [c1, c2, accent] = palettes[index % palettes.length];

  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, c1);
  bg.addColorStop(1, c2);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Subtle geometric editorial framing lines
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 2;
  ctx.strokeRect(28, 28, width - 56, height - 56);

  // Accent index bar
  ctx.fillStyle = accent;
  ctx.fillRect(48, 56, 44, 5);

  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = '600 18px monospace';
  ctx.fillText(`PLATE 0${index + 1} · ${modelLabel.toUpperCase()}`, 48, 92);

  // Sculptural abstract ring motif
  ctx.strokeStyle = 'rgba(245, 196, 0, 0.35)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(width / 2, height * 0.48, 128, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(width / 2, height * 0.48, 92, 0, Math.PI * 2);
  ctx.stroke();

  // Title caption
  ctx.fillStyle = '#FAF9F6';
  ctx.font = '700 28px sans-serif';
  const trimmed = title.length > 26 ? `${title.slice(0, 26)}…` : title;
  ctx.fillText(trimmed, 48, height - 92);

  ctx.fillStyle = 'rgba(250,249,246,0.6)';
  ctx.font = '500 15px monospace';
  ctx.fillText(
    `${getCurrentSiteBrand().brandName.toUpperCase()} · ARCHIVAL EDITION`,
    48,
    height - 56,
  );

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}
