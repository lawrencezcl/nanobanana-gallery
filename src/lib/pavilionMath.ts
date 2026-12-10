import type { PromptCase } from '../types/case';
import { CURATED_HERO_THEMES } from './heroThemes';

export type PavilionSceneMode = 'rotunda' | 'helix' | 'atelier';
export type PavilionLightingPreset = 'daylight' | 'darkroom' | 'golden';
export type CameraPresetId = 'overview' | 'sculpture' | 'aerial';

export interface Vec3Tuple {
  x: number;
  y: number;
  z: number;
}

export interface MonolithSlotTransform {
  position: Vec3Tuple;
  rotationY: number;
  tiltX: number;
  scale: number;
}

export interface CameraRigTarget {
  position: Vec3Tuple;
  target: Vec3Tuple;
}

export interface SculptureLayerOffsets {
  plinthY: number;
  collarY: number;
  turntableY: number;
  baseRingY: number;
  ribsY: number;
  prismY: number;
  gimbalY: number;
  coreHaloY: number;
  crownY: number;
  finialY: number;
}

export interface PavilionLightingConfig {
  id: PavilionLightingPreset;
  labelZh: string;
  labelEn: string;
  backgroundHex: number;
  fogHex: number;
  fogDensity: number;
  keyColorHex: number;
  keyIntensity: number;
  keyPosition: Vec3Tuple;
  hemiSkyHex: number;
  hemiGroundHex: number;
  hemiIntensity: number;
  rimColorHex: number;
  rimIntensity: number;
  rimPosition: Vec3Tuple;
  exposure: number;
  floorTintHex: number;
  colonnadeTintHex: number;
  uiSurfaceMode: 'light' | 'dark';
}

export const PAVILION_LIGHTING_CONFIGS: Record<PavilionLightingPreset, PavilionLightingConfig> = {
  daylight: {
    id: 'daylight',
    labelZh: '画廊日光',
    labelEn: 'Daylight',
    backgroundHex: 0xece8df,
    fogHex: 0xece8df,
    fogDensity: 0.014,
    keyColorHex: 0xfff3dc,
    keyIntensity: 2.35,
    keyPosition: { x: 11, y: 18, z: 10 },
    hemiSkyHex: 0xc9dff6,
    hemiGroundHex: 0x9b8f7e,
    hemiIntensity: 1.05,
    rimColorHex: 0xbfd8ff,
    rimIntensity: 0.8,
    rimPosition: { x: -12, y: 9, z: -11 },
    exposure: 1.08,
    floorTintHex: 0xf4f0e8,
    colonnadeTintHex: 0xe4dfd4,
    uiSurfaceMode: 'light',
  },
  darkroom: {
    id: 'darkroom',
    labelZh: '暗房曜黑',
    labelEn: 'Darkroom',
    backgroundHex: 0x0b0c10,
    fogHex: 0x0b0c10,
    fogDensity: 0.017,
    keyColorHex: 0xffe4ad,
    keyIntensity: 2.55,
    keyPosition: { x: 9, y: 16, z: 11 },
    hemiSkyHex: 0x465d88,
    hemiGroundHex: 0x1a1920,
    hemiIntensity: 0.82,
    rimColorHex: 0x7ea2e0,
    rimIntensity: 1.15,
    rimPosition: { x: -11, y: 10, z: -12 },
    exposure: 1.12,
    floorTintHex: 0x26262c,
    colonnadeTintHex: 0x1e2027,
    uiSurfaceMode: 'dark',
  },
  golden: {
    id: 'golden',
    labelZh: '黄金暮光',
    labelEn: 'Golden Hour',
    backgroundHex: 0x211915,
    fogHex: 0x211915,
    fogDensity: 0.0155,
    keyColorHex: 0xffb86b,
    keyIntensity: 2.8,
    keyPosition: { x: 15, y: 10, z: 9 },
    hemiSkyHex: 0x7089ba,
    hemiGroundHex: 0x3a2a1f,
    hemiIntensity: 0.85,
    rimColorHex: 0x98b5e8,
    rimIntensity: 0.95,
    rimPosition: { x: -13, y: 8, z: -10 },
    exposure: 1.14,
    floorTintHex: 0x3b322b,
    colonnadeTintHex: 0x322923,
    uiSurfaceMode: 'dark',
  },
};

export interface PavilionSceneMeta {
  id: PavilionSceneMode;
  labelZh: string;
  labelEn: string;
  descZh: string;
  descEn: string;
}

export const PAVILION_SCENE_MODES: PavilionSceneMeta[] = [
  {
    id: 'rotunda',
    labelZh: '建筑穹顶展厅',
    labelEn: 'Rotunda',
    descZh: '六座立碑围绕黄金动态星盘构成博物馆环形回廊',
    descEn: 'Six beveled exhibition monoliths circling a brushed-gold kinetic astrolabe',
  },
  {
    id: 'helix',
    labelZh: '双螺旋灵感星环',
    labelEn: 'Helix',
    descZh: '作品沿空间螺旋阶梯攀升，48 枚黄铜切片构建环绕星带',
    descEn: 'Ascending sculptural helix framed by 48 instanced brass archive tiles',
  },
  {
    id: 'atelier',
    labelZh: '全景导演剖析台',
    labelEn: 'Atelier',
    descZh: '145° 宽幅策展环幕搭配可分层拆解的中心雕塑装置',
    descEn: 'Panoramic curator arc surrounding an explodable sculptural centerpiece',
  },
];

/**
 * Frame-rate-independent exponential damping (1 - e^(-lambda * dt)).
 */
export function dampNumber(current: number, target: number, lambda: number, dt: number): number {
  const clampedDt = Math.max(0, Math.min(dt, 0.1));
  const factor = 1 - Math.exp(-lambda * clampedDt);
  return current + (target - current) * factor;
}

/**
 * Shortest-angle interpolation around the circle so monoliths never spin 350deg awkwardly.
 */
export function dampAngle(current: number, target: number, lambda: number, dt: number): number {
  const delta = Math.atan2(Math.sin(target - current), Math.cos(target - current));
  const clampedDt = Math.max(0, Math.min(dt, 0.1));
  const factor = 1 - Math.exp(-lambda * clampedDt);
  return current + delta * factor;
}

/**
 * Computes deterministic transforms for the 6 flagship exhibition monoliths across all 3 scene modes.
 * Front artwork faces local +Z, so rotationY = atan2(dx, dz) aims +Z toward (dx, dz).
 */
export function computePavilionSlots(
  mode: PavilionSceneMode,
  count = 6,
): MonolithSlotTransform[] {
  const safeCount = Math.max(1, count);
  const slots: MonolithSlotTransform[] = [];

  if (mode === 'rotunda') {
    // Open-front 240deg architectural museum apse: keeps the +Z entry corridor unobstructed
    // so the hero kinetic sculpture & all 6 framed artworks face the visitor cleanly on frame 0
    const radius = 8.8;
    const arcSpan = (230 * Math.PI) / 180;
    for (let i = 0; i < safeCount; i++) {
      const t = safeCount > 1 ? i / (safeCount - 1) : 0.5;
      const angle = Math.PI - arcSpan / 2 + t * arcSpan;
      const x = Math.sin(angle) * radius;
      const z = Math.cos(angle) * radius;
      // Face inward toward the central kinetic sculpture & front gallery visitor
      const rotationY = Math.atan2(-x, -z);
      slots.push({
        position: { x, y: 0, z },
        rotationY,
        tiltX: 0,
        scale: 1,
      });
    }
    return slots;
  }

  if (mode === 'helix') {
    const radius = 7.4;
    for (let i = 0; i < safeCount; i++) {
      const t = safeCount > 1 ? i / (safeCount - 1) : 0;
      const angle = -Math.PI * 0.72 + t * Math.PI * 1.65;
      const x = Math.sin(angle) * radius;
      const z = Math.cos(angle) * radius;
      const y = 0.25 + t * 2.45;
      // Face slightly outward-tangential toward orbiting cameras while staying legible from center
      const rotationY = Math.atan2(x, z);
      slots.push({
        position: { x, y, z },
        rotationY,
        tiltX: -0.04,
        scale: 0.94,
      });
    }
    return slots;
  }

  // 'atelier': Panoramic 145deg director's screening cyclorama behind the sculpture
  const arcSpan = (145 * Math.PI) / 180;
  const radius = 9.4;
  for (let i = 0; i < safeCount; i++) {
    const t = safeCount > 1 ? i / (safeCount - 1) : 0.5;
    const angle = Math.PI - arcSpan / 2 + t * arcSpan;
    const x = Math.sin(angle) * radius;
    const z = Math.cos(angle) * radius - 1.2;
    // Aim each monolith toward the curator camera vantage point at (0, 0, 5.5)
    const rotationY = Math.atan2(0 - x, 5.5 - z);
    slots.push({
      position: { x, y: 0, z },
      rotationY,
      tiltX: 0,
      scale: 1.04,
    });
  }
  return slots;
}

/**
 * Computes monotonic vertical Y offsets for the 10-part composite kinetic centerpiece sculpture
 * as the Exploded View slider sweeps from 0 (assembled) to 1 (fully exploded study).
 */
export function computeSculptureLayerOffsets(explodeRatio: number): SculptureLayerOffsets {
  const t = Math.max(0, Math.min(1, explodeRatio));
  return {
    plinthY: 0,
    collarY: 0.34 + t * 0.32,
    turntableY: 0.56 + t * 0.68,
    baseRingY: 0.78 + t * 1.15,
    ribsY: 0.88 + t * 1.65,
    prismY: 2.38 + t * 2.25,
    gimbalY: 2.38 + t * 2.85,
    coreHaloY: 2.38 + t * 3.35,
    crownY: 3.75 + t * 3.95,
    finialY: 4.32 + t * 4.55,
  };
}

/**
 * Computes curated architectural camera framing per scene mode & preset.
 */
export function computeCameraPresetTarget(
  mode: PavilionSceneMode,
  preset: CameraPresetId,
): CameraRigTarget {
  if (preset === 'sculpture') {
    return {
      position: { x: 4.2, y: 3.4, z: 5.4 },
      target: { x: 0, y: 2.3, z: 0 },
    };
  }
  if (preset === 'aerial') {
    return {
      position: { x: 0.5, y: 15.8, z: 14.5 },
      target: { x: 0, y: 1.4, z: 0 },
    };
  }

  // 'overview' tailored to each architectural scene mode
  if (mode === 'helix') {
    return {
      position: { x: 11.4, y: 6.2, z: 13.4 },
      target: { x: 0, y: 2.6, z: 0 },
    };
  }
  if (mode === 'atelier') {
    return {
      position: { x: 0.0, y: 4.3, z: 14.2 },
      target: { x: 0, y: 2.1, z: -2.0 },
    };
  }
  // 'rotunda' unobstructed front-corridor establishing architectural vista
  return {
    position: { x: 0.0, y: 4.1, z: 13.8 },
    target: { x: 0, y: 2.15, z: -0.6 },
  };
}

/**
 * Computes a museum-curator framing camera position directly in front of a focused monolith,
 * positioned so the framed artwork floats cleanly above the bottom control dock.
 */
export function computeArtworkFocusTarget(slot: MonolithSlotTransform): CameraRigTarget {
  const forwardX = Math.sin(slot.rotationY);
  const forwardZ = Math.cos(slot.rotationY);
  const viewDist = 5.25;
  const artworkCenterY = slot.position.y + 2.28 * slot.scale;
  return {
    position: {
      x: slot.position.x + forwardX * viewDist,
      y: artworkCenterY + 0.06,
      z: slot.position.z + forwardZ * viewDist,
    },
    target: {
      x: slot.position.x,
      y: artworkCenterY - 0.34,
      z: slot.position.z,
    },
  };
}

/**
 * Deterministically selects the 6 flagship studio artworks (preferring our local /images/*.jpg
 * high-resolution assets from CURATED_HERO_THEMES) so the 3D gallery renders with zero external
 * CORS issues or broken textures.
 */
export function selectPavilionCases(allCases: PromptCase[], limit = 6): PromptCase[] {
  const byId = new Map(allCases.map((c) => [c.id, c]));
  const picked: PromptCase[] = [];
  const used = new Set<string>();

  for (const theme of CURATED_HERO_THEMES) {
    if (picked.length >= limit) break;
    if (theme.leadCaseId) {
      const lead = byId.get(theme.leadCaseId);
      if (lead && !used.has(lead.id)) {
        used.add(lead.id);
        picked.push(lead);
      }
    }
  }

  // Fallback fill with local images first, then any published case
  const sortedFallback = [...allCases]
    .filter((c) => c.status === 'published' && !used.has(c.id))
    .sort((a, b) => {
      const aLocal = a.imageUrl?.startsWith('/images/') ? 1 : 0;
      const bLocal = b.imageUrl?.startsWith('/images/') ? 1 : 0;
      if (aLocal !== bLocal) return bLocal - aLocal;
      return b.qualityScore - a.qualityScore;
    });

  for (const item of sortedFallback) {
    if (picked.length >= limit) break;
    used.add(item.id);
    picked.push(item);
  }

  return picked;
}
