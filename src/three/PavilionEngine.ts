import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import type { PromptCase } from '../types/case';
import {
  PAVILION_LIGHTING_CONFIGS,
  computeArtworkFocusTarget,
  computeCameraPresetTarget,
  computePavilionSlots,
  dampAngle,
  dampNumber,
  type CameraPresetId,
  type MonolithSlotTransform,
  type PavilionLightingPreset,
  type PavilionSceneMode,
} from '../lib/pavilionMath';
import {
  createBrushedMetalMap,
  createContactShadowTexture,
  createTravertineTextures,
} from './proceduralTextures';
import {
  createArtworkMonolith,
  createKineticSculpture,
  createPavilionArchitecture,
  createPavilionMaterialPalette,
  createSharedMonolithGeometries,
  type ArtworkMonolithHandle,
  type KineticSculptureHandle,
  type PavilionArchitectureHandle,
  type PavilionMaterialPalette,
} from './proceduralModels';

export interface PavilionEngineCallbacks {
  onSelectArtwork: (index: number | null) => void;
  onHoverArtwork: (index: number | null) => void;
  onContextLost: (lost: boolean) => void;
}

export interface PavilionInitialOptions {
  mode: PavilionSceneMode;
  lighting: PavilionLightingPreset;
  explodeRatio: number;
}

// Pre-allocated scratch helpers outside the render loop (zero GC per frame)
const _ndc = new THREE.Vector2();
const _targetCamPos = new THREE.Vector3();
const _targetCamLook = new THREE.Vector3();
const _bgTarget = new THREE.Color();
const _floorTintTarget = new THREE.Color();
const _colTintTarget = new THREE.Color();

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class PavilionEngine {
  private container: HTMLDivElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private envRT: THREE.WebGLRenderTarget | null = null;
  private isSoftwareGl: boolean;
  private prefersReducedMotion: boolean;

  private palette: PavilionMaterialPalette;
  private sculpture: KineticSculptureHandle;
  private architecture: PavilionArchitectureHandle;
  private monoliths: ArtworkMonolithHandle[] = [];
  private interactables: THREE.Object3D[] = [];
  private raycaster = new THREE.Raycaster();
  private textureLoader: THREE.TextureLoader;
  private maxAnisotropy: number;

  private keyLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;
  private softboxLight: THREE.RectAreaLight | null = null;

  private mode: PavilionSceneMode;
  private lighting: PavilionLightingPreset;
  private targetExplode = 0;
  private currentExplode = 0;
  private targetSlots: MonolithSlotTransform[] = [];
  private selectedIndex: number | null = null;
  private hoveredIndex: number | null = null;

  private cameraTransitionActive = false;
  private callbacks: PavilionEngineCallbacks;

  private lastFrameMs = 0;
  private elapsed = 0;
  private frameId = 0;
  private renderBusy = false;
  private renderDirty = false;
  private disposed = false;

  private lastHoverRaycast = 0;
  private pointerDownX = 0;
  private pointerDownY = 0;
  private resizeObserver: ResizeObserver;

  constructor(
    container: HTMLDivElement,
    artworks: PromptCase[],
    initial: PavilionInitialOptions,
    callbacks: PavilionEngineCallbacks,
  ) {
    this.container = container;
    this.callbacks = callbacks;
    this.mode = initial.mode;
    this.lighting = initial.lighting;
    this.targetExplode = initial.explodeRatio;
    this.currentExplode = initial.explodeRatio;

    this.isSoftwareGl = detectSoftwareWebGL();
    this.prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const width = Math.max(1, container.clientWidth || window.innerWidth);
    const height = Math.max(1, container.clientHeight || window.innerHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = PAVILION_LIGHTING_CONFIGS[this.lighting].exposure;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2),
    );
    this.renderer.setSize(width, height, false);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const domEl = this.renderer.domElement;
    domEl.style.width = '100%';
    domEl.style.height = '100%';
    domEl.style.display = 'block';
    domEl.setAttribute('data-testid', 'pavilion-webgl-canvas');
    domEl.setAttribute('aria-label', 'Interactive 3D BananaGallery.art Architectural Pavilion');
    container.appendChild(domEl);

    this.scene = new THREE.Scene();
    const initialLightCfg = PAVILION_LIGHTING_CONFIGS[this.lighting];
    this.scene.background = new THREE.Color(initialLightCfg.backgroundHex);
    this.scene.fog = new THREE.FogExp2(initialLightCfg.fogHex, initialLightCfg.fogDensity);

    // Mandatory studio environment map on EVERY device (zero external HDR 404s)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envRT = pmrem.fromScene(roomEnv, 0.04);
    this.scene.environment = this.envRT.texture;
    roomEnv.dispose();
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(46, width / height, 0.1, 140);
    const initialCam = computeCameraPresetTarget(this.mode, 'overview');
    this.camera.position.set(initialCam.position.x, initialCam.position.y, initialCam.position.z);

    this.controls = new OrbitControls(this.camera, domEl);
    this.controls.target.set(initialCam.target.x, initialCam.target.y, initialCam.target.z);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.06;
    this.controls.enablePan = true;
    this.controls.maxPolarAngle = Math.PI * 0.482;
    this.controls.minPolarAngle = 0.18;
    this.controls.minDistance = 4.2;
    this.controls.maxDistance = 30;
    this.controls.autoRotate = false;
    this.controls.update();

    // Cancel scripted camera glide immediately whenever the user grabs OrbitControls
    this.controls.addEventListener('start', this.handleControlsStart);
    this.controls.addEventListener('change', this.handleControlsChange);

    // Warm/Cool 3-Point Architectural Lighting Rig (same intensities on GPU & software WebGL)
    this.hemiLight = new THREE.HemisphereLight(
      initialLightCfg.hemiSkyHex,
      initialLightCfg.hemiGroundHex,
      initialLightCfg.hemiIntensity,
    );
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(
      initialLightCfg.keyColorHex,
      initialLightCfg.keyIntensity,
    );
    this.keyLight.position.set(
      initialLightCfg.keyPosition.x,
      initialLightCfg.keyPosition.y,
      initialLightCfg.keyPosition.z,
    );
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.width = 1024;
    this.keyLight.shadow.mapSize.height = 1024;
    this.keyLight.shadow.camera.near = 1;
    this.keyLight.shadow.camera.far = 48;
    this.keyLight.shadow.camera.left = -16;
    this.keyLight.shadow.camera.right = 16;
    this.keyLight.shadow.camera.top = 16;
    this.keyLight.shadow.camera.bottom = -16;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.02;
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(
      initialLightCfg.rimColorHex,
      initialLightCfg.rimIntensity,
    );
    this.rimLight.position.set(
      initialLightCfg.rimPosition.x,
      initialLightCfg.rimPosition.y,
      initialLightCfg.rimPosition.z,
    );
    this.scene.add(this.rimLight);

    // Overhead studio softbox panel on real GPUs for elongated specular highlights on brushed gold
    if (!this.isSoftwareGl) {
      RectAreaLightUniformsLib.init();
      this.softboxLight = new THREE.RectAreaLight(0xfff4d8, 2.2, 6, 6);
      this.softboxLight.position.set(0, 8.6, 0);
      this.softboxLight.lookAt(0, 0, 0);
      this.scene.add(this.softboxLight);
    }

    // Procedural zero-404 surface textures & PBR materials
    this.maxAnisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy() || 1);
    const travertineTex = createTravertineTextures(this.maxAnisotropy);
    const brushedMetalMap = createBrushedMetalMap(this.maxAnisotropy);
    const contactShadowTex = createContactShadowTexture();
    this.palette = createPavilionMaterialPalette(
      travertineTex,
      brushedMetalMap,
      contactShadowTex,
      this.isSoftwareGl,
    );

    // Sync architectural tints to initial lighting preset
    this.palette.travertineFloor.color.setHex(initialLightCfg.floorTintHex);
    this.palette.travertineStone.color.setHex(initialLightCfg.colonnadeTintHex);

    // Build Rotunda Architecture + 10-Part Kinetic Hero Sculpture + 6 Flagship Monoliths
    this.architecture = createPavilionArchitecture(this.palette);
    this.scene.add(this.architecture.group);

    this.sculpture = createKineticSculpture(this.palette);
    this.sculpture.applyExplode(this.currentExplode);
    this.scene.add(this.sculpture.group);
    this.interactables.push(this.sculpture.hitbox);

    const sharedGeo = createSharedMonolithGeometries();
    this.textureLoader = new THREE.TextureLoader();
    this.textureLoader.setCrossOrigin('anonymous');
    this.targetSlots = computePavilionSlots(this.mode, artworks.length);

    artworks.forEach((item, index) => {
      const handle = createArtworkMonolith(
        item,
        index,
        sharedGeo,
        this.palette,
        this.maxAnisotropy,
        this.textureLoader,
        () => {
          if (!this.disposed) this.requestRender();
        },
      );
      const slot = this.targetSlots[index];
      handle.group.position.set(slot.position.x, slot.position.y, slot.position.z);
      handle.group.rotation.set(slot.tiltX, slot.rotationY, 0);
      handle.group.scale.setScalar(slot.scale);
      this.scene.add(handle.group);
      this.monoliths.push(handle);
      this.interactables.push(handle.hitbox);
    });

    // Dedicated raycasting on Layer 1 only (simplified proxy hitboxes)
    this.raycaster.layers.set(1);

    // Pre-warm shaders on GPU (skip on software WebGL per threejs skill)
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Bind pointer & context-loss listeners
    domEl.addEventListener('pointerdown', this.handlePointerDown);
    domEl.addEventListener('pointerup', this.handlePointerUp);
    domEl.addEventListener('pointermove', this.handlePointerMove);
    domEl.addEventListener('webglcontextlost', this.handleContextLost);
    domEl.addEventListener('webglcontextrestored', this.handleContextRestored);

    this.resizeObserver = new ResizeObserver(this.handleResize);
    this.resizeObserver.observe(container);

    // Kick off render pipeline: continuous 60fps on GPU (unless reduced motion), on-demand coalesced on software WebGL
    if (this.isSoftwareGl || this.prefersReducedMotion) {
      this.requestRender();
    } else {
      this.lastFrameMs = performance.now();
      this.frameId = requestAnimationFrame(this.gpuLoop);
    }
  }

  public setSceneMode(mode: PavilionSceneMode): void {
    if (this.mode === mode) return;
    this.mode = mode;
    this.targetSlots = computePavilionSlots(mode, this.monoliths.length);
    this.selectedIndex = null;
    this.monoliths.forEach((m) => m.setHighlighted(false));
    this.callbacks.onSelectArtwork(null);

    const camPreset = computeCameraPresetTarget(mode, 'overview');
    this.startCameraTransition(camPreset.position, camPreset.target);

    if (this.isSoftwareGl || this.prefersReducedMotion) {
      // Snap cleanly on software WebGL / reduced motion so screenshots & interactions settle immediately
      this.applySlotsImmediately();
      this.architecture.updateTilesForMode(mode, this.elapsed);
      this.camera.position.copy(_targetCamPos);
      this.controls.target.copy(_targetCamLook);
      this.cameraTransitionActive = false;
      this.controls.update();
      this.requestRender();
    }
  }

  public setLightingPreset(preset: PavilionLightingPreset): void {
    this.lighting = preset;
    const cfg = PAVILION_LIGHTING_CONFIGS[preset];

    this.keyLight.color.setHex(cfg.keyColorHex);
    this.keyLight.intensity = cfg.keyIntensity;
    this.keyLight.position.set(cfg.keyPosition.x, cfg.keyPosition.y, cfg.keyPosition.z);

    this.hemiLight.color.setHex(cfg.hemiSkyHex);
    this.hemiLight.groundColor.setHex(cfg.hemiGroundHex);
    this.hemiLight.intensity = cfg.hemiIntensity;

    this.rimLight.color.setHex(cfg.rimColorHex);
    this.rimLight.intensity = cfg.rimIntensity;
    this.rimLight.position.set(cfg.rimPosition.x, cfg.rimPosition.y, cfg.rimPosition.z);

    this.renderer.toneMappingExposure = cfg.exposure;

    _bgTarget.setHex(cfg.backgroundHex);
    if (this.scene.background instanceof THREE.Color) {
      this.scene.background.copy(_bgTarget);
    } else {
      this.scene.background = _bgTarget.clone();
    }
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.setHex(cfg.fogHex);
      this.scene.fog.density = cfg.fogDensity;
    }

    _floorTintTarget.setHex(cfg.floorTintHex);
    _colTintTarget.setHex(cfg.colonnadeTintHex);
    this.palette.travertineFloor.color.copy(_floorTintTarget);
    this.palette.travertineStone.color.copy(_colTintTarget);

    this.requestRender();
  }

  public setExplodeRatio(ratio: number): void {
    this.targetExplode = Math.max(0, Math.min(1, ratio));
    if (this.isSoftwareGl || this.prefersReducedMotion) {
      this.currentExplode = this.targetExplode;
      this.sculpture.applyExplode(this.currentExplode);
      this.requestRender();
    }
  }

  public setCameraPreset(preset: CameraPresetId): void {
    this.selectedIndex = null;
    this.monoliths.forEach((m) => m.setHighlighted(false));
    this.callbacks.onSelectArtwork(null);

    const camTarget = computeCameraPresetTarget(this.mode, preset);
    this.startCameraTransition(camTarget.position, camTarget.target);
    if (this.isSoftwareGl || this.prefersReducedMotion) {
      this.camera.position.copy(_targetCamPos);
      this.controls.target.copy(_targetCamLook);
      this.cameraTransitionActive = false;
      this.controls.update();
      this.requestRender();
    }
  }

  public focusArtwork(index: number): void {
    if (index < 0 || index >= this.monoliths.length) return;
    this.selectedIndex = index;
    this.monoliths.forEach((m, i) => m.setHighlighted(i === index));
    this.callbacks.onSelectArtwork(index);

    const slot = this.targetSlots[index];
    const focus = computeArtworkFocusTarget(slot);
    this.startCameraTransition(focus.position, focus.target);

    if (this.isSoftwareGl || this.prefersReducedMotion) {
      this.camera.position.copy(_targetCamPos);
      this.controls.target.copy(_targetCamLook);
      this.cameraTransitionActive = false;
      this.controls.update();
      this.requestRender();
    }
  }

  public clearSelection(): void {
    this.selectedIndex = null;
    this.monoliths.forEach((m) => m.setHighlighted(false));
    this.callbacks.onSelectArtwork(null);
    this.requestRender();
  }

  /**
   * Swaps exhibition artworks onto the 6 existing monoliths in-place without recreating WebGL
   * or interrupting camera orbit. Used for live theme switching and 2-minute exhibition rotations.
   */
  public updateArtworks(nextCases: PromptCase[]): void {
    if (this.disposed || nextCases.length === 0) return;
    let changed = false;
    for (let i = 0; i < this.monoliths.length; i++) {
      const monolith = this.monoliths[i];
      const nextItem = nextCases[i % nextCases.length];
      if (!nextItem || monolith.item.id === nextItem.id) continue;
      changed = true;
      monolith.updateArtwork(nextItem, i, this.textureLoader, this.maxAnisotropy, () => {
        if (!this.disposed) this.requestRender();
      });
    }
    if (changed) {
      this.requestRender();
    }
  }

  private startCameraTransition(
    pos: { x: number; y: number; z: number },
    look: { x: number; y: number; z: number },
  ): void {
    _targetCamPos.set(pos.x, pos.y, pos.z);
    _targetCamLook.set(look.x, look.y, look.z);
    this.cameraTransitionActive = true;
  }

  private applySlotsImmediately(): void {
    this.monoliths.forEach((m, i) => {
      const slot = this.targetSlots[i];
      if (!slot) return;
      m.group.position.set(slot.position.x, slot.position.y, slot.position.z);
      m.group.rotation.set(slot.tiltX, slot.rotationY, 0);
      m.group.scale.setScalar(slot.scale);
    });
  }

  private stepSimulation(dt: number): void {
    if (!this.prefersReducedMotion && !this.isSoftwareGl) {
      this.elapsed += dt;
      this.sculpture.updateMotion(this.elapsed);
      this.architecture.updateTilesForMode(this.mode, this.elapsed);
      this.architecture.updateMotes(this.elapsed);
    }

    // Smooth exponential damping for Exploded View
    if (Math.abs(this.currentExplode - this.targetExplode) > 0.0008) {
      this.currentExplode = dampNumber(this.currentExplode, this.targetExplode, 7.5, dt);
      this.sculpture.applyExplode(this.currentExplode);
    }

    // Smooth exponential damping for monolith choreography across scenes
    for (let i = 0; i < this.monoliths.length; i++) {
      const m = this.monoliths[i];
      const slot = this.targetSlots[i];
      if (!slot) continue;
      m.group.position.x = dampNumber(m.group.position.x, slot.position.x, 5.2, dt);
      m.group.position.y = dampNumber(m.group.position.y, slot.position.y, 5.2, dt);
      m.group.position.z = dampNumber(m.group.position.z, slot.position.z, 5.2, dt);
      m.group.rotation.x = dampNumber(m.group.rotation.x, slot.tiltX, 5.5, dt);
      m.group.rotation.y = dampAngle(m.group.rotation.y, slot.rotationY, 5.5, dt);
      const nextScale = dampNumber(m.group.scale.x, slot.scale, 6.0, dt);
      m.group.scale.setScalar(nextScale);
    }

    // Smooth camera preset / artwork focus glide (clears on arrival so manual orbit is never fought)
    if (this.cameraTransitionActive) {
      this.camera.position.x = dampNumber(this.camera.position.x, _targetCamPos.x, 5.5, dt);
      this.camera.position.y = dampNumber(this.camera.position.y, _targetCamPos.y, 5.5, dt);
      this.camera.position.z = dampNumber(this.camera.position.z, _targetCamPos.z, 5.5, dt);
      this.controls.target.x = dampNumber(this.controls.target.x, _targetCamLook.x, 6.0, dt);
      this.controls.target.y = dampNumber(this.controls.target.y, _targetCamLook.y, 6.0, dt);
      this.controls.target.z = dampNumber(this.controls.target.z, _targetCamLook.z, 6.0, dt);

      const posDistSq = this.camera.position.distanceToSquared(_targetCamPos);
      const tgtDistSq = this.controls.target.distanceToSquared(_targetCamLook);
      if (posDistSq < 0.001 && tgtDistSq < 0.001) {
        this.camera.position.copy(_targetCamPos);
        this.controls.target.copy(_targetCamLook);
        this.cameraTransitionActive = false;
      }
    }

    this.controls.update();
  }

  private gpuLoop = (): void => {
    if (this.disposed) return;
    const now = performance.now();
    const dt = Math.min((now - this.lastFrameMs) / 1000, 0.05);
    this.lastFrameMs = now;
    this.stepSimulation(dt);
    this.renderer.render(this.scene, this.camera);
    this.frameId = requestAnimationFrame(this.gpuLoop);
  };

  /**
   * Software-WebGL fenceSync pacing: waits for CPU WebGL draw completion before allowing
   * the next coalesced on-demand redraw so screenshots & rapid interactions never stall or show stale frames.
   */
  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext();
    if (typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext) {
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
          this.frameId = window.setTimeout(cb, 16);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.frameId = window.setTimeout(cb, 16);
    }
  }

  public requestRender(): void {
    if (this.disposed || (!this.isSoftwareGl && !this.prefersReducedMotion)) return;
    if (this.renderBusy) {
      this.renderDirty = true;
      return;
    }
    this.renderBusy = true;
    this.frameId = requestAnimationFrame(() => {
      if (this.disposed) return;
      this.renderDirty = false;
      this.controls.update();
      this.renderer.render(this.scene, this.camera);
      const done = () => {
        this.renderBusy = false;
        if (this.renderDirty && !this.disposed) {
          this.requestRender();
        }
      };
      if (this.isSoftwareGl) {
        this.afterDraw(done);
      } else {
        done();
      }
    });
  }

  private handleControlsStart = (): void => {
    this.cameraTransitionActive = false;
  };

  private handleControlsChange = (): void => {
    if (this.isSoftwareGl || this.prefersReducedMotion) {
      this.requestRender();
    }
  };

  private handleResize = (): void => {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
    if (this.isSoftwareGl || this.prefersReducedMotion) {
      // Immediately repaint after setSize() clears the drawing buffer so viewport resize never flashes blank
      this.renderer.render(this.scene, this.camera);
      this.requestRender();
    }
  };

  private raycastPointer(clientX: number, clientY: number): THREE.Intersection | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    _ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    _ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(_ndc, this.camera);
    const hits = this.raycaster.intersectObjects(this.interactables, false);
    return hits.length > 0 ? hits[0] : null;
  }

  private handlePointerDown = (e: PointerEvent): void => {
    this.pointerDownX = e.clientX;
    this.pointerDownY = e.clientY;
  };

  private handlePointerUp = (e: PointerEvent): void => {
    const dx = e.clientX - this.pointerDownX;
    const dy = e.clientY - this.pointerDownY;
    if (dx * dx + dy * dy > 36) return; // Ignore orbit drags

    const hit = this.raycastPointer(e.clientX, e.clientY);
    if (!hit) return;

    const data = hit.object.userData as { kind?: string; index?: number };
    if (data.kind === 'monolith' && typeof data.index === 'number') {
      this.focusArtwork(data.index);
    } else if (data.kind === 'sculpture') {
      this.setCameraPreset('sculpture');
    }
  };

  private handlePointerMove = (e: PointerEvent): void => {
    const now = performance.now();
    if (now - this.lastHoverRaycast < 55) return;
    this.lastHoverRaycast = now;

    const hit = this.raycastPointer(e.clientX, e.clientY);
    const domEl = this.renderer.domElement;
    if (!hit) {
      domEl.style.cursor = 'grab';
      if (this.hoveredIndex !== null) {
        this.hoveredIndex = null;
        this.callbacks.onHoverArtwork(null);
      }
      return;
    }

    const data = hit.object.userData as { kind?: string; index?: number };
    domEl.style.cursor = 'pointer';
    if (data.kind === 'monolith' && typeof data.index === 'number') {
      if (this.hoveredIndex !== data.index) {
        this.hoveredIndex = data.index;
        this.callbacks.onHoverArtwork(data.index);
      }
    } else if (this.hoveredIndex !== null) {
      this.hoveredIndex = null;
      this.callbacks.onHoverArtwork(null);
    }
  };

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.callbacks.onContextLost(true);
  };

  private handleContextRestored = (): void => {
    this.callbacks.onContextLost(false);
    if (this.isSoftwareGl || this.prefersReducedMotion) {
      this.requestRender();
    } else {
      this.lastFrameMs = performance.now();
      this.frameId = requestAnimationFrame(this.gpuLoop);
    }
  };

  public dispose(): void {
    this.disposed = true;
    this.monoliths.forEach((m) => m.cancelPendingLoads());
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.resizeObserver.disconnect();

    const domEl = this.renderer.domElement;
    domEl.removeEventListener('pointerdown', this.handlePointerDown);
    domEl.removeEventListener('pointerup', this.handlePointerUp);
    domEl.removeEventListener('pointermove', this.handlePointerMove);
    domEl.removeEventListener('webglcontextlost', this.handleContextLost);
    domEl.removeEventListener('webglcontextrestored', this.handleContextRestored);

    this.controls.removeEventListener('start', this.handleControlsStart);
    this.controls.removeEventListener('change', this.handleControlsChange);
    this.controls.dispose();

    const disposedGeos = new Set<THREE.BufferGeometry>();
    const disposedMats = new Set<THREE.Material>();
    const disposedTex = new Set<THREE.Texture>();

    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.LineSegments) {
        if (obj.geometry && !disposedGeos.has(obj.geometry)) {
          disposedGeos.add(obj.geometry);
          obj.geometry.dispose();
        }
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const mat of mats) {
          if (!mat || disposedMats.has(mat)) continue;
          disposedMats.add(mat);
          const rec = mat as unknown as Record<string, unknown>;
          for (const key of ['map', 'bumpMap', 'roughnessMap', 'normalMap', 'metalnessMap']) {
            const tex = rec[key];
            if (tex instanceof THREE.Texture && !disposedTex.has(tex)) {
              disposedTex.add(tex);
              tex.dispose();
            }
          }
          mat.dispose();
        }
      }
    });

    if (this.envRT) {
      this.envRT.dispose();
      this.envRT = null;
    }

    this.renderer.dispose();
    if (domEl.parentNode === this.container) {
      this.container.removeChild(domEl);
    }
  }
}
