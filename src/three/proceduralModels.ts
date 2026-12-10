import * as THREE from 'three';
import type { PromptCase } from '../types/case';
import {
  computeSculptureLayerOffsets,
  type PavilionSceneMode,
} from '../lib/pavilionMath';
import {
  createArtworkPlaceholderTexture,
  type ProceduralSurfaceSet,
} from './proceduralTextures';

export interface PavilionMaterialPalette {
  travertineFloor: THREE.MeshStandardMaterial;
  travertineStone: THREE.MeshStandardMaterial;
  obsidianMatte: THREE.MeshStandardMaterial;
  obsidianGlass: THREE.MeshPhysicalMaterial;
  brushedGold: THREE.MeshPhysicalMaterial;
  satinBronze: THREE.MeshPhysicalMaterial;
  darkSlateFrame: THREE.MeshStandardMaterial;
  warmEmissive: THREE.MeshStandardMaterial;
  brassInlay: THREE.MeshStandardMaterial;
  contactShadow: THREE.MeshBasicMaterial;
}

export function createPavilionMaterialPalette(
  travertine: ProceduralSurfaceSet,
  brushedMetalMap: THREE.CanvasTexture,
  contactShadowTex: THREE.CanvasTexture,
  isSoftwareGl: boolean,
): PavilionMaterialPalette {
  const travertineFloor = new THREE.MeshStandardMaterial({
    color: 0xf4f0e8,
    map: travertine.colorMap,
    bumpMap: travertine.bumpMap,
    bumpScale: 0.035,
    roughnessMap: travertine.roughnessMap,
    roughness: 0.82,
    metalness: 0.04,
  });

  const travertineStone = new THREE.MeshStandardMaterial({
    color: 0xe4dfd4,
    bumpMap: travertine.bumpMap,
    bumpScale: 0.025,
    roughness: 0.78,
    metalness: 0.04,
  });

  const obsidianMatte = new THREE.MeshStandardMaterial({
    color: 0x16171d,
    roughness: 0.56,
    metalness: 0.16,
  });

  // High-gloss optical obsidian prism (skips multi-pass transmission on software WebGL)
  const obsidianGlass = new THREE.MeshPhysicalMaterial({
    color: 0x1b1e28,
    roughness: 0.1,
    metalness: 0.22,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    reflectivity: 0.95,
    transmission: isSoftwareGl ? 0 : 0.25,
    ior: 1.65,
    thickness: 1.2,
  });

  const brushedGold = new THREE.MeshPhysicalMaterial({
    color: 0xf5c400,
    roughness: 0.2,
    metalness: 0.92,
    roughnessMap: brushedMetalMap,
    bumpMap: brushedMetalMap,
    bumpScale: 0.008,
    anisotropy: 0.82,
    anisotropyRotation: Math.PI * 0.25,
    clearcoat: 0.35,
    clearcoatRoughness: 0.18,
  });

  const satinBronze = new THREE.MeshPhysicalMaterial({
    color: 0x9b7a44,
    roughness: 0.32,
    metalness: 0.86,
    roughnessMap: brushedMetalMap,
    anisotropy: 0.65,
  });

  const darkSlateFrame = new THREE.MeshStandardMaterial({
    color: 0x1e2027,
    roughness: 0.74,
    metalness: 0.12,
  });

  const warmEmissive = new THREE.MeshStandardMaterial({
    color: 0xfff0c2,
    emissive: 0xf5c400,
    emissiveIntensity: 1.5,
    roughness: 0.2,
    metalness: 0.1,
  });

  const brassInlay = new THREE.MeshStandardMaterial({
    color: 0xd4a938,
    roughness: 0.28,
    metalness: 0.88,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const contactShadow = new THREE.MeshBasicMaterial({
    map: contactShadowTex,
    transparent: true,
    opacity: 0.44,
    depthWrite: false,
  });

  return {
    travertineFloor,
    travertineStone,
    obsidianMatte,
    obsidianGlass,
    brushedGold,
    satinBronze,
    darkSlateFrame,
    warmEmissive,
    brassInlay,
    contactShadow,
  };
}

export interface KineticSculptureHandle {
  group: THREE.Group;
  hitbox: THREE.Mesh;
  parts: {
    plinth: THREE.Object3D;
    collar: THREE.Object3D;
    turntable: THREE.Object3D;
    baseRing: THREE.Object3D;
    ribsGroup: THREE.Group;
    prismGroup: THREE.Group;
    gimbalGroup: THREE.Group;
    coreHalo: THREE.Mesh;
    crown: THREE.Mesh;
    finial: THREE.Mesh;
  };
  applyExplode: (ratio: number) => void;
  updateMotion: (elapsed: number) => void;
}

/**
 * Builds the 10-part Composite Hero Centerpiece:
 * "The Banana Gold Architectural Astrolabe" pivoted strictly at bottom-center (y = 0).
 */
export function createKineticSculpture(
  palette: PavilionMaterialPalette,
): KineticSculptureHandle {
  const group = new THREE.Group();
  group.name = 'kinetic-banana-astrolabe';

  // 1. Primary Base: Stepped octagonal beveled travertine foundation plinth (ExtrudeGeometry)
  const octShape = new THREE.Shape();
  const octRadius = 2.05;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const px = Math.cos(a) * octRadius;
    const py = Math.sin(a) * octRadius;
    if (i === 0) octShape.moveTo(px, py);
    else octShape.lineTo(px, py);
  }
  octShape.closePath();

  const plinthGeo = new THREE.ExtrudeGeometry(octShape, {
    depth: 0.26,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.05,
    bevelSegments: 3,
  });
  plinthGeo.rotateX(-Math.PI / 2);
  plinthGeo.translate(0, 0.04, 0);
  const plinth = new THREE.Mesh(plinthGeo, palette.travertineStone);
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  group.add(plinth);

  // 2. Secondary Collar: Turned stepped brushed-bronze reveal collar (LatheGeometry)
  const collarPoints = [
    new THREE.Vector2(0.01, 0),
    new THREE.Vector2(1.62, 0),
    new THREE.Vector2(1.56, 0.12),
    new THREE.Vector2(1.42, 0.16),
    new THREE.Vector2(1.38, 0.22),
    new THREE.Vector2(0.01, 0.22),
  ];
  const collarGeo = new THREE.LatheGeometry(collarPoints, 32);
  const collar = new THREE.Mesh(collarGeo, palette.satinBronze);
  collar.castShadow = true;
  collar.receiveShadow = true;
  group.add(collar);

  // 3. Matte Obsidian Turntable Deck
  const turntableGeo = new THREE.CylinderGeometry(1.26, 1.32, 0.2, 32);
  const turntable = new THREE.Mesh(turntableGeo, palette.obsidianMatte);
  turntable.castShadow = true;
  turntable.receiveShadow = true;
  group.add(turntable);

  // 4. Machined Banana Gold Orbital Base Ring
  const baseRingGeo = new THREE.TorusGeometry(1.18, 0.065, 16, 48);
  baseRingGeo.rotateX(Math.PI / 2);
  const baseRing = new THREE.Mesh(baseRingGeo, palette.brushedGold);
  baseRing.castShadow = true;
  group.add(baseRing);

  // 5. Primary Sculptural Silhouette: 3 Curved Banana-Crest Arch Ribs (TubeGeometry)
  const ribsGroup = new THREE.Group();
  const ribCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(1.08, 0.0, 0),
    new THREE.Vector3(1.52, 0.82, 0.18),
    new THREE.Vector3(1.22, 1.88, 0.24),
    new THREE.Vector3(0.42, 2.72, 0.08),
    new THREE.Vector3(0.08, 2.94, 0),
  ]);
  const ribGeo = new THREE.TubeGeometry(ribCurve, 36, 0.115, 14, false);
  const finCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.95, 0.08, 0),
    new THREE.Vector3(1.28, 0.85, 0.12),
    new THREE.Vector3(1.02, 1.78, 0.16),
    new THREE.Vector3(0.36, 2.52, 0.05),
  ]);
  const finGeo = new THREE.TubeGeometry(finCurve, 28, 0.042, 10, false);

  for (let i = 0; i < 3; i++) {
    const arm = new THREE.Group();
    arm.rotation.y = (i * Math.PI * 2) / 3;
    const ribMesh = new THREE.Mesh(ribGeo, palette.brushedGold);
    ribMesh.castShadow = true;
    arm.add(ribMesh);

    const innerFin = new THREE.Mesh(finGeo, palette.satinBronze);
    innerFin.castShadow = true;
    arm.add(innerFin);

    ribsGroup.add(arm);
  }
  group.add(ribsGroup);

  // 6. Central Faceted Obsidian Optical Prism + Gold Precision Edge Frame
  const prismGroup = new THREE.Group();
  const prismGeo = new THREE.OctahedronGeometry(0.68, 0);
  prismGeo.scale(0.86, 1.28, 0.86);
  const prismMesh = new THREE.Mesh(prismGeo, palette.obsidianGlass);
  prismMesh.castShadow = true;
  prismGroup.add(prismMesh);

  const edgeLines = new THREE.LineSegments(
    new THREE.EdgesGeometry(prismGeo, 12),
    new THREE.LineBasicMaterial({ color: 0xf5c400, transparent: true, opacity: 0.9 }),
  );
  prismGroup.add(edgeLines);
  group.add(prismGroup);

  // 7. Tilted Precision Brushed-Bronze Gimbal Ring with 4 Brass Vernier Pins
  const gimbalGroup = new THREE.Group();
  const gimbalGeo = new THREE.TorusGeometry(1.16, 0.045, 14, 48);
  const gimbalRing = new THREE.Mesh(gimbalGeo, palette.satinBronze);
  gimbalRing.castShadow = true;
  gimbalGroup.add(gimbalRing);

  const pinGeo = new THREE.CylinderGeometry(0.032, 0.032, 0.24, 10);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const pin = new THREE.Mesh(pinGeo, palette.brushedGold);
    pin.position.set(Math.cos(a) * 1.16, Math.sin(a) * 1.16, 0);
    pin.rotation.z = a + Math.PI / 2;
    gimbalGroup.add(pin);
  }
  gimbalGroup.rotation.set(Math.PI * 0.26, 0, Math.PI * 0.14);
  group.add(gimbalGroup);

  // 8. Warm Luminous Golden Core Halo
  const coreHaloGeo = new THREE.TorusGeometry(0.86, 0.022, 12, 48);
  coreHaloGeo.rotateX(Math.PI * 0.42);
  const coreHalo = new THREE.Mesh(coreHaloGeo, palette.warmEmissive);
  group.add(coreHalo);

  // 9. Tapered Architectural Crown Ring (LatheGeometry)
  const crownPts = [
    new THREE.Vector2(0.32, 0),
    new THREE.Vector2(0.56, 0.05),
    new THREE.Vector2(0.52, 0.18),
    new THREE.Vector2(0.36, 0.22),
    new THREE.Vector2(0.32, 0.16),
  ];
  const crownGeo = new THREE.LatheGeometry(crownPts, 28);
  const crown = new THREE.Mesh(crownGeo, palette.satinBronze);
  crown.castShadow = true;
  group.add(crown);

  // 10. Floating Brushed-Gold Optical Finial
  const finialGeo = new THREE.OctahedronGeometry(0.22, 1);
  const finial = new THREE.Mesh(finialGeo, palette.brushedGold);
  finial.castShadow = true;
  group.add(finial);

  // Grounded Contact Shadow Disc (y = 0.018 above dais so zero Z-fighting)
  const shadowPlane = new THREE.Mesh(new THREE.CircleGeometry(2.75, 32), palette.contactShadow);
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.056;
  group.add(shadowPlane);

  // Dedicated Raycast Layer 1 Proxy Hitbox
  const hitbox = new THREE.Mesh(
    new THREE.CylinderGeometry(1.75, 2.0, 4.6, 12),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitbox.position.y = 2.3;
  hitbox.layers.set(1);
  hitbox.userData = { kind: 'sculpture' };
  group.add(hitbox);

  const applyExplode = (ratio: number) => {
    const offsets = computeSculptureLayerOffsets(ratio);
    plinth.position.y = offsets.plinthY;
    collar.position.y = offsets.collarY;
    turntable.position.y = offsets.turntableY;
    baseRing.position.y = offsets.baseRingY;
    ribsGroup.position.y = offsets.ribsY;
    prismGroup.position.y = offsets.prismY;
    gimbalGroup.position.y = offsets.gimbalY;
    coreHalo.position.y = offsets.coreHaloY;
    crown.position.y = offsets.crownY;
    finial.position.y = offsets.finialY;
  };

  applyExplode(0);

  const updateMotion = (elapsed: number) => {
    ribsGroup.rotation.y = elapsed * 0.16;
    prismGroup.rotation.y = -elapsed * 0.34;
    prismGroup.rotation.x = Math.sin(elapsed * 0.65) * 0.14;
    gimbalGroup.rotation.y = elapsed * 0.42;
    gimbalGroup.rotation.x = Math.PI * 0.26 + Math.sin(elapsed * 0.45) * 0.16;
    coreHalo.rotation.z = elapsed * 0.28;
    finial.rotation.y = elapsed * 0.55;
  };

  return {
    group,
    hitbox,
    parts: {
      plinth,
      collar,
      turntable,
      baseRing,
      ribsGroup,
      prismGroup,
      gimbalGroup,
      coreHalo,
      crown,
      finial,
    },
    applyExplode,
    updateMotion,
  };
}

export interface ArtworkMonolithHandle {
  index: number;
  item: PromptCase;
  group: THREE.Group;
  hitbox: THREE.Mesh;
  frameMat: THREE.MeshPhysicalMaterial;
  artMat: THREE.MeshStandardMaterial;
  setHighlighted: (active: boolean) => void;
  updateArtwork: (
    nextItem: PromptCase,
    nextIndex: number,
    textureLoader: THREE.TextureLoader,
    maxAnisotropy: number,
    onTextureReady: () => void,
  ) => void;
  cancelPendingLoads: () => void;
}

export interface SharedMonolithGeometries {
  plinthGeo: THREE.BoxGeometry;
  steleGeo: THREE.BoxGeometry;
  bezelGeo: THREE.ExtrudeGeometry;
  canvasGeo: THREE.PlaneGeometry;
  lightArmGeo: THREE.TubeGeometry;
  lightHoodGeo: THREE.LatheGeometry;
  lightLensGeo: THREE.CircleGeometry;
  plaqueGeo: THREE.BoxGeometry;
  shadowGeo: THREE.CircleGeometry;
  hitboxGeo: THREE.BoxGeometry;
}

export function createSharedMonolithGeometries(): SharedMonolithGeometries {
  const plinthGeo = new THREE.BoxGeometry(2.85, 0.34, 0.88);
  const steleGeo = new THREE.BoxGeometry(2.44, 3.36, 0.32);

  // Hollow beveled architectural brass picture frame surround
  const outerW = 2.18;
  const outerH = 2.74;
  const innerW = 1.94;
  const innerH = 2.5;
  const frameShape = new THREE.Shape();
  frameShape.moveTo(-outerW / 2, -outerH / 2);
  frameShape.lineTo(outerW / 2, -outerH / 2);
  frameShape.lineTo(outerW / 2, outerH / 2);
  frameShape.lineTo(-outerW / 2, outerH / 2);
  frameShape.closePath();

  const hole = new THREE.Path();
  hole.moveTo(-innerW / 2, -innerH / 2);
  hole.lineTo(innerW / 2, -innerH / 2);
  hole.lineTo(innerW / 2, innerH / 2);
  hole.lineTo(-innerW / 2, innerH / 2);
  hole.closePath();
  frameShape.holes.push(hole);

  const bezelGeo = new THREE.ExtrudeGeometry(frameShape, {
    depth: 0.08,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.025,
    bevelSegments: 2,
  });

  const canvasGeo = new THREE.PlaneGeometry(innerW, innerH);

  // Cantilevered overhead museum gallery track-light neck
  const armCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 3.68, 0.05),
    new THREE.Vector3(0, 4.02, 0.25),
    new THREE.Vector3(0, 4.06, 0.82),
    new THREE.Vector3(0, 3.88, 0.94),
  ]);
  const lightArmGeo = new THREE.TubeGeometry(armCurve, 18, 0.028, 8, false);

  // Turned gallery spotlight hood (LatheGeometry)
  const hoodPts = [
    new THREE.Vector2(0.01, 0.14),
    new THREE.Vector2(0.06, 0.14),
    new THREE.Vector2(0.11, 0.04),
    new THREE.Vector2(0.13, -0.06),
    new THREE.Vector2(0.11, -0.06),
    new THREE.Vector2(0.06, 0.08),
  ];
  const lightHoodGeo = new THREE.LatheGeometry(hoodPts, 16);
  const lightLensGeo = new THREE.CircleGeometry(0.095, 16);

  const plaqueGeo = new THREE.BoxGeometry(0.68, 0.04, 0.22);
  const shadowGeo = new THREE.CircleGeometry(1.95, 24);
  const hitboxGeo = new THREE.BoxGeometry(2.7, 3.9, 0.9);

  return {
    plinthGeo,
    steleGeo,
    bezelGeo,
    canvasGeo,
    lightArmGeo,
    lightHoodGeo,
    lightLensGeo,
    plaqueGeo,
    shadowGeo,
    hitboxGeo,
  };
}

/**
 * Builds a 7-part Composite Museum Exhibition Monolith pivoted at bottom-center (y = 0).
 */
export function createArtworkMonolith(
  item: PromptCase,
  index: number,
  sharedGeo: SharedMonolithGeometries,
  palette: PavilionMaterialPalette,
  maxAnisotropy: number,
  textureLoader: THREE.TextureLoader,
  onTextureReady: () => void,
): ArtworkMonolithHandle {
  const group = new THREE.Group();
  group.name = `monolith-${index}`;

  // 1. Stepped Architectural Travertine Plinth Base (bottom flush at y = 0)
  const plinth = new THREE.Mesh(sharedGeo.plinthGeo, palette.travertineStone);
  plinth.position.y = 0.17;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  group.add(plinth);

  // 2. Dark Slate Exhibition Stele Body
  const stele = new THREE.Mesh(sharedGeo.steleGeo, palette.darkSlateFrame);
  stele.position.y = 0.34 + 1.68;
  stele.castShadow = true;
  stele.receiveShadow = true;
  group.add(stele);

  // 3. Recessed Beveled Satin Brushed-Brass Gallery Frame (cloned so active focus can gleam!)
  const frameMat = palette.satinBronze.clone();
  const bezel = new THREE.Mesh(sharedGeo.bezelGeo, frameMat);
  bezel.position.set(0, 2.24, 0.14);
  bezel.castShadow = true;
  group.add(bezel);

  // 4. Museum Artwork Canvas Plane (instant archival CanvasTexture, upgraded with real image)
  // Mandatory PBR safeguard: color = 0xffffff whenever a texture map is bound so artwork is never darkened
  const artMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: null,
    roughness: 0.34,
    metalness: 0.02,
    emissive: 0x11100c,
    emissiveIntensity: 0.2,
  });
  const artPlane = new THREE.Mesh(sharedGeo.canvasGeo, artMat);
  artPlane.position.set(0, 2.24, 0.185);
  group.add(artPlane);

  let loadSeq = 0;
  let cancelled = false;

  const swapCanvasTexture = (nextTex: THREE.Texture) => {
    const prevMap = artMat.map;
    artMat.map = nextTex;
    artMat.needsUpdate = true;
    if (prevMap && prevMap !== nextTex) {
      prevMap.dispose();
    }
  };

  const applyArtwork = (
    nextItem: PromptCase,
    nextIdx: number,
    loader: THREE.TextureLoader,
    maxAniso: number,
    onReady: () => void,
  ) => {
    if (cancelled) return;
    loadSeq += 1;
    const mySeq = loadSeq;

    // Immediately mount a bespoke archival exhibition plate with the real artwork title & model
    // so there is zero blank flash and full resilience if a remote image host blocks WebGL CORS
    const fallbackTex = createArtworkPlaceholderTexture(
      nextItem.titleEn || nextItem.titleZh,
      nextItem.model,
      nextIdx,
      maxAniso,
    );
    swapCanvasTexture(fallbackTex);
    onReady();

    if (
      nextItem.imageUrl &&
      (nextItem.imageUrl.startsWith('/images/') || nextItem.imageUrl.startsWith('https://'))
    ) {
      loader.load(
        nextItem.imageUrl,
        (loadedTex) => {
          if (cancelled || mySeq !== loadSeq) {
            loadedTex.dispose();
            return;
          }
          loadedTex.colorSpace = THREE.SRGBColorSpace;
          loadedTex.anisotropy = maxAniso;
          // Center-crop cover fit onto the 1.94 x 2.50 exhibition frame (aspect ~0.776)
          const img = loadedTex.image as HTMLImageElement | undefined;
          if (img && img.width > 0 && img.height > 0) {
            const imgAspect = img.width / img.height;
            const frameAspect = 1.94 / 2.5;
            if (imgAspect > frameAspect) {
              const repeatX = frameAspect / imgAspect;
              loadedTex.repeat.set(repeatX, 1);
              loadedTex.offset.set((1 - repeatX) / 2, 0);
            } else {
              const repeatY = imgAspect / frameAspect;
              loadedTex.repeat.set(1, repeatY);
              loadedTex.offset.set(0, (1 - repeatY) / 2);
            }
          }
          swapCanvasTexture(loadedTex);
          onReady();
        },
        undefined,
        () => {
          // Retain clean archival procedural CanvasTexture on any load/CORS error
        },
      );
    }
  };

  applyArtwork(item, index, textureLoader, maxAnisotropy, onTextureReady);

  // 5. Overhead Cantilevered Gallery Spotlight Assembly
  const lightArm = new THREE.Mesh(sharedGeo.lightArmGeo, palette.obsidianMatte);
  group.add(lightArm);

  const lightHood = new THREE.Mesh(sharedGeo.lightHoodGeo, palette.obsidianMatte);
  lightHood.position.set(0, 3.84, 0.95);
  lightHood.rotation.x = 0.62;
  group.add(lightHood);

  const lightLens = new THREE.Mesh(sharedGeo.lightLensGeo, palette.warmEmissive);
  lightLens.position.set(0, 3.79, 0.91);
  lightLens.rotation.x = Math.PI / 2 + 0.62;
  group.add(lightLens);

  // 6. Angled Brushed-Brass Museum Plaque on the Front Plinth Step
  const plaque = new THREE.Mesh(sharedGeo.plaqueGeo, palette.brushedGold);
  plaque.position.set(0, 0.38, 0.34);
  plaque.rotation.x = 0.28;
  group.add(plaque);

  // 7. Grounded Contact Shadow Disc (y = 0.015 so zero Z-fighting)
  const contactShadow = new THREE.Mesh(sharedGeo.shadowGeo, palette.contactShadow);
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.015;
  group.add(contactShadow);

  // Dedicated Raycast Layer 1 Proxy Hitbox
  const hitbox = new THREE.Mesh(
    sharedGeo.hitboxGeo,
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitbox.position.set(0, 2.0, 0.12);
  hitbox.layers.set(1);
  hitbox.userData = { kind: 'monolith', index };
  group.add(hitbox);

  const setHighlighted = (active: boolean) => {
    frameMat.color.setHex(active ? 0xf5c400 : 0x9b7a44);
    frameMat.emissive.setHex(active ? 0x6b5200 : 0x000000);
    frameMat.emissiveIntensity = active ? 0.45 : 0;
    artMat.emissiveIntensity = active ? 0.35 : 0.2;
  };

  const handle: ArtworkMonolithHandle = {
    index,
    item,
    group,
    hitbox,
    frameMat,
    artMat,
    setHighlighted,
    updateArtwork: (nextItem, nextIdx, loader, maxAniso, onReady) => {
      handle.item = nextItem;
      applyArtwork(nextItem, nextIdx, loader, maxAniso, onReady);
    },
    cancelPendingLoads: () => {
      cancelled = true;
      loadSeq += 1;
    },
  };

  return handle;
}

export interface PavilionArchitectureHandle {
  group: THREE.Group;
  archiveTiles: THREE.InstancedMesh;
  motes: THREE.InstancedMesh;
  updateTilesForMode: (mode: PavilionSceneMode, elapsed: number, morphBlend?: number) => void;
  updateMotes: (elapsed: number) => void;
}

const _dummy = new THREE.Object3D();
const _tintColor = new THREE.Color();

/**
 * Builds the Open-Air Classical-Modern Museum Rotunda Architecture + 48 Instanced Brass
 * Archive Tiles + 120 Atmospheric Golden Light-Shaft Motes.
 */
export function createPavilionArchitecture(
  palette: PavilionMaterialPalette,
): PavilionArchitectureHandle {
  const group = new THREE.Group();
  group.name = 'pavilion-architecture';

  // Extended honed travertine ground floor (fades smoothly into horizon fog — never boxed in!)
  const floorGeo = new THREE.CircleGeometry(46, 64);
  const floor = new THREE.Mesh(floorGeo, palette.travertineFloor);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = 0;
  floor.receiveShadow = true;
  group.add(floor);

  // Elevated central museum dais (disjoint depth y = 0.04 >= 0.02 so zero Z-fighting)
  const daisGeo = new THREE.CylinderGeometry(3.4, 3.62, 0.08, 48);
  const dais = new THREE.Mesh(daisGeo, palette.travertineStone);
  dais.position.y = 0.04;
  dais.receiveShadow = true;
  group.add(dais);

  // Inlaid brushed-brass floor compass rings (polygonOffset enabled on brassInlay)
  const innerInlayGeo = new THREE.RingGeometry(3.75, 3.83, 64);
  const innerInlay = new THREE.Mesh(innerInlayGeo, palette.brassInlay);
  innerInlay.rotation.x = -Math.PI / 2;
  innerInlay.position.y = 0.022;
  group.add(innerInlay);

  const outerInlayGeo = new THREE.RingGeometry(8.35, 8.43, 72);
  const outerInlay = new THREE.Mesh(outerInlayGeo, palette.brassInlay);
  outerInlay.rotation.x = -Math.PI / 2;
  outerInlay.position.y = 0.022;
  group.add(outerInlay);

  // 12 Architectural Perimeter Colonnade Columns (InstancedMesh for shaft, base & capital)
  const colCount = 12;
  const colRadius = 15.2;
  const shaftGeo = new THREE.CylinderGeometry(0.32, 0.36, 7.6, 16);
  const baseGeo = new THREE.CylinderGeometry(0.48, 0.54, 0.42, 16);
  const capGeo = new THREE.CylinderGeometry(0.56, 0.38, 0.34, 16);

  const shafts = new THREE.InstancedMesh(shaftGeo, palette.travertineStone, colCount);
  const bases = new THREE.InstancedMesh(baseGeo, palette.travertineStone, colCount);
  const caps = new THREE.InstancedMesh(capGeo, palette.satinBronze, colCount);
  shafts.castShadow = true;
  shafts.receiveShadow = true;

  for (let i = 0; i < colCount; i++) {
    const a = (i / colCount) * Math.PI * 2;
    const x = Math.cos(a) * colRadius;
    const z = Math.sin(a) * colRadius;

    _dummy.position.set(x, 0.21, z);
    _dummy.rotation.set(0, a, 0);
    _dummy.scale.set(1, 1, 1);
    _dummy.updateMatrix();
    bases.setMatrixAt(i, _dummy.matrix);

    _dummy.position.set(x, 4.22, z);
    _dummy.updateMatrix();
    shafts.setMatrixAt(i, _dummy.matrix);

    _dummy.position.set(x, 8.18, z);
    _dummy.updateMatrix();
    caps.setMatrixAt(i, _dummy.matrix);
  }
  bases.computeBoundingSphere();
  shafts.computeBoundingSphere();
  caps.computeBoundingSphere();
  group.add(bases, shafts, caps);

  // Overhead Oculus Ring Beam & 12 Radial Skylight Ribs
  const oculusOuter = new THREE.Mesh(
    new THREE.TorusGeometry(colRadius, 0.38, 12, 64),
    palette.travertineStone,
  );
  oculusOuter.rotation.x = Math.PI / 2;
  oculusOuter.position.y = 8.48;
  group.add(oculusOuter);

  const oculusInner = new THREE.Mesh(
    new THREE.TorusGeometry(5.8, 0.16, 12, 48),
    palette.satinBronze,
  );
  oculusInner.rotation.x = Math.PI / 2;
  oculusInner.position.y = 9.05;
  group.add(oculusInner);

  const ribGeo = new THREE.BoxGeometry(0.16, 0.22, colRadius - 5.8);
  const roofRibs = new THREE.InstancedMesh(ribGeo, palette.travertineStone, colCount);
  for (let i = 0; i < colCount; i++) {
    const a = (i / colCount) * Math.PI * 2;
    const midR = (colRadius + 5.8) / 2;
    _dummy.position.set(Math.sin(a) * midR, 8.76, Math.cos(a) * midR);
    _dummy.rotation.set(0.06, a, 0);
    _dummy.scale.set(1, 1, 1);
    _dummy.updateMatrix();
    roofRibs.setMatrixAt(i, _dummy.matrix);
  }
  roofRibs.computeBoundingSphere();
  group.add(roofRibs);

  // 48 Instanced Sculptural Brass & Obsidian Prompt Archive Tiles (scale ±15% & per-instance tint)
  const tileCount = 48;
  const tileGeo = new THREE.BoxGeometry(0.42, 0.56, 0.032);
  const tileMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.3,
    metalness: 0.78,
  });
  const archiveTiles = new THREE.InstancedMesh(tileGeo, tileMat, tileCount);
  archiveTiles.frustumCulled = false;

  const tileSeeds: { scale: number; phase: number; radiusOffset: number }[] = [];
  for (let i = 0; i < tileCount; i++) {
    const seed = Math.sin(i * 19.37 + 1.7) * 43758.5453;
    const frac = seed - Math.floor(seed);
    const scale = 0.85 + frac * 0.3; // ±15% subtle organic variation
    tileSeeds.push({
      scale,
      phase: frac * Math.PI * 2,
      radiusOffset: (frac - 0.5) * 0.75,
    });
    // Per-instance warm gold / champagne / slate bronze tint variation
    if (i % 3 === 0) _tintColor.setHex(0xf5c400);
    else if (i % 3 === 1) _tintColor.setHex(0xb89652);
    else _tintColor.setHex(0x4a4f5e);
    archiveTiles.setColorAt(i, _tintColor);
  }
  if (archiveTiles.instanceColor) archiveTiles.instanceColor.needsUpdate = true;
  group.add(archiveTiles);

  const updateTilesForMode = (mode: PavilionSceneMode, elapsed: number) => {
    for (let i = 0; i < tileCount; i++) {
      const t = i / tileCount;
      const seed = tileSeeds[i];

      if (mode === 'helix') {
        // Ascending double-helix orbital ribbon framing the 6 monoliths
        const strand = i % 2;
        const angle = t * Math.PI * 4.5 + strand * Math.PI + elapsed * 0.12;
        const radius = 10.6 + seed.radiusOffset;
        const y = 0.85 + t * 6.4 + Math.sin(elapsed * 0.8 + seed.phase) * 0.14;
        _dummy.position.set(Math.sin(angle) * radius, y, Math.cos(angle) * radius);
        _dummy.rotation.set(0.08, angle + Math.PI, 0);
      } else if (mode === 'atelier') {
        // Elevated architectural canopy frieze sweeping above the cyclorama
        const span = Math.PI * 1.15;
        const angle = Math.PI - span / 2 + t * span;
        const row = i % 2;
        const radius = 11.8 + row * 1.1;
        const y = 4.9 + row * 0.95 + Math.sin(elapsed * 0.6 + seed.phase) * 0.08;
        _dummy.position.set(Math.sin(angle) * radius, y, Math.cos(angle) * radius - 1.2);
        _dummy.rotation.set(0.18, angle + Math.PI, 0);
      } else {
        // 'rotunda': Elevated cornice gallery frieze orbiting cleanly behind the colonnade ring
        const angle = t * Math.PI * 2 + elapsed * 0.06;
        const radius = 13.6 + seed.radiusOffset * 0.4;
        const y = 6.25 + (i % 2) * 0.65 + Math.sin(elapsed * 0.7 + seed.phase) * 0.08;
        _dummy.position.set(Math.sin(angle) * radius, y, Math.cos(angle) * radius);
        _dummy.rotation.set(0.08, angle + Math.PI, 0);
      }

      _dummy.scale.setScalar(seed.scale);
      _dummy.updateMatrix();
      archiveTiles.setMatrixAt(i, _dummy.matrix);
    }
    archiveTiles.instanceMatrix.needsUpdate = true;
  };

  updateTilesForMode('rotunda', 0);

  // 120 Subtle Golden Oculus Light-Shaft Motes (InstancedMesh)
  const moteCount = 120;
  const moteGeo = new THREE.OctahedronGeometry(0.036, 0);
  const moteMat = new THREE.MeshBasicMaterial({
    color: 0xf7d768,
    transparent: true,
    opacity: 0.58,
  });
  const motes = new THREE.InstancedMesh(moteGeo, moteMat, moteCount);
  motes.frustumCulled = false;

  const moteSeeds: { x: number; y: number; z: number; speed: number; phase: number; scale: number }[] = [];
  for (let i = 0; i < moteCount; i++) {
    const a = ((i * 137.508) % 360) * (Math.PI / 180);
    const r = 1.6 + ((i * 7.13) % 10.5);
    const y = 0.6 + ((i * 2.37) % 7.4);
    moteSeeds.push({
      x: Math.cos(a) * r,
      y,
      z: Math.sin(a) * r,
      speed: 0.14 + (i % 5) * 0.04,
      phase: i * 0.71,
      scale: 0.65 + (i % 4) * 0.22,
    });
  }

  const updateMotes = (elapsed: number) => {
    for (let i = 0; i < moteCount; i++) {
      const m = moteSeeds[i];
      const y = 0.5 + ((m.y + elapsed * m.speed) % 7.6);
      const driftX = m.x + Math.sin(elapsed * 0.45 + m.phase) * 0.22;
      const driftZ = m.z + Math.cos(elapsed * 0.38 + m.phase) * 0.22;
      _dummy.position.set(driftX, y, driftZ);
      _dummy.rotation.set(elapsed * 0.5 + m.phase, elapsed * 0.4, 0);
      _dummy.scale.setScalar(m.scale);
      _dummy.updateMatrix();
      motes.setMatrixAt(i, _dummy.matrix);
    }
    motes.instanceMatrix.needsUpdate = true;
  };

  updateMotes(0);
  group.add(motes);

  return {
    group,
    archiveTiles,
    motes,
    updateTilesForMode,
    updateMotes,
  };
}
