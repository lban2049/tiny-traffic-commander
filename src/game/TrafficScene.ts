import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { cozyAudio } from './audio';
import { createSoftShaderParticles, SoftShaderParticles } from './crowdSystem';
import {
  AnimatedPropRef,
  buildDioramaEnvironment,
  createCrosswalkPedestrianMesh,
  createGateMesh,
  createIntersectionHubMesh,
  createProceduralTextures,
  createTramMesh,
  createVehicleMesh,
  CrosswalkPedestrianRig,
  GateVisualRig,
  IntersectionVisualRig,
  ProceduralTexturePack,
  TramVisualRig,
  VehicleVisualRig,
} from './meshes';
import { resolvePointerInteractTarget } from './pointerTargets';
import { TrafficSimulation } from './simulation';
import { WATER_LEVEL_Y } from './terrainWater';
import { GameMode, GamePhase, HudSnapshot, SimEvent } from './types';

// Pre-allocated scratch math helpers (zero GC inside render loop)
const _camGoalPos = new THREE.Vector3();
const _camGoalTarget = new THREE.Vector3();

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export interface TrafficSceneCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onLevelComplete?: (snapshot: HudSnapshot) => void;
  onEndlessGameOver?: (snapshot: HudSnapshot) => void;
}

export class TrafficScene {
  public readonly sim: TrafficSimulation;
  public readonly isSoftwareGl: boolean;

  private container: HTMLElement;
  private callbacks: TrafficSceneCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.OrthographicCamera;
  private controls: OrbitControls;
  private textures: ProceduralTexturePack;

  private keyLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;

  private envGroup: THREE.Group | null = null;
  private animatedProps: AnimatedPropRef | null = null;
  private gateRigs: Map<string, GateVisualRig> = new Map();
  private intersectionRigs: Map<string, IntersectionVisualRig> = new Map();
  private vehicleRigs: Map<number, VehicleVisualRig> = new Map();
  private pedestrianRigs: Map<number, CrosswalkPedestrianRig> = new Map();
  private tramRig: TramVisualRig | null = null;
  private interactables: THREE.Object3D[] = [];

  private softParticles: SoftShaderParticles;

  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();
  private hoveredIntersectionId: string | null = null;
  private hoveredBrokenCarId: number | null = null;
  private pointerDownPos = { x: 0, y: 0 };
  private activePointers: Set<number> = new Set();
  private wasMultiTouch = false;
  private lastHoverCheckMs = 0;

  private resizeObserver: ResizeObserver;
  private frameId = 0;
  private disposed = false;
  private lastFrameMs = 0;
  private elapsedVisualSec = 0;
  private hudSyncTimer = 0;
  private titleOrbitAngle = 0.62;
  private officerWaveTimer = 0;
  private crowdExcitement = 0;
  private exhaustSpawnTimer = 0;
  private chimneySmokeTimer = 0;
  private ambientMoteTimer = 0;
  private cameraTransitioning = false;
  private defaultCamPos = new THREE.Vector3(21.5, 20.2, 23.5);
  private defaultCamTarget = new THREE.Vector3(0, -0.35, 0.35);

  constructor(
    container: HTMLElement,
    initialLevel: number,
    bestScore: number,
    callbacks: TrafficSceneCallbacks,
    initialPhase: GamePhase = 'title',
    initialMode: GameMode = 'campaign',
  ) {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareGl();
    this.sim = new TrafficSimulation(initialLevel, bestScore);
    if (initialPhase !== 'title' || initialMode !== 'campaign') {
      this.sim.loadLevel(initialLevel, initialPhase, bestScore, initialMode);
    }

    // 1. Renderer setup following Three.js storybook miniature & software-WebGL standards
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.96;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2),
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    this.renderer.setSize(w, h);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    this.renderer.domElement.setAttribute('data-testid', 'traffic-canvas');
    container.appendChild(this.renderer.domElement);

    // 2. Scene + subtle Studio RoomEnvironment (GPU only; skip heavy software-GL cubemap gen)
    this.scene = new THREE.Scene();
    if (!this.isSoftwareGl) {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      this.scene.environmentIntensity = 0.24;
      pmrem.dispose();
    }

    // 3. Architectural Miniature OrthographicCamera & OrbitControls (interactive game view only — no view presets)
    this.camera = new THREE.OrthographicCamera(-18, 18, 13, -13, 0.5, 160);
    this.updateOrthoFrustum(w, h);
    this.camera.position.copy(this.defaultCamPos);
    this.camera.lookAt(this.defaultCamTarget);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.copy(this.defaultCamTarget);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.075;
    this.controls.enablePan = false;
    this.controls.minZoom = 0.78;
    this.controls.maxZoom = 2.4;
    this.controls.minPolarAngle = 0.38;
    this.controls.maxPolarAngle = 1.12;
    this.controls.touches = {
      ONE: THREE.TOUCH.ROTATE,
      TWO: THREE.TOUCH.DOLLY_ROTATE,
    };
    this.controls.addEventListener('start', () => {
      this.cameraTransitioning = false;
    });

    // 4. Crisp Luminous Storybook 3-Point Lighting Rig (warm sun + cool sky bounce + soft rim)
    this.hemiLight = new THREE.HemisphereLight(0xdff3ff, 0x829bb2, 1.38);
    this.scene.add(this.hemiLight);

    const isCoarsePointer =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(pointer: coarse)').matches;
    const shadowRes = isCoarsePointer ? 1024 : 2048;

    this.keyLight = new THREE.DirectionalLight(0xfff3dc, 1.85);
    this.keyLight.position.set(-13, 25, 15);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.set(shadowRes, shadowRes);
    this.keyLight.shadow.camera.near = 4;
    this.keyLight.shadow.camera.far = 68;
    const d = 18.5;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.00018;
    this.keyLight.shadow.normalBias = 0.024;
    this.keyLight.shadow.radius = 2.1;
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(0xd3ecff, 0.56);
    this.rimLight.position.set(15, 11, -14);
    this.scene.add(this.rimLight);

    // 5. Procedural Textures & Custom GLSL Soft-Lit Puff Particle System
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createProceduralTextures(maxAniso);

    this.softParticles = createSoftShaderParticles(420);
    this.scene.add(this.softParticles.points);

    // Restrict raycaster exclusively to interactive proxy boxes on layer 1
    this.raycaster.layers.set(1);

    // Build initial diorama
    this.rebuildLevelVisuals();

    // Pre-warm shaders on GPU
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Bind pointer & resize listeners
    this.renderer.domElement.addEventListener('pointerdown', this.onPointerDown);
    this.renderer.domElement.addEventListener('pointerup', this.onPointerUp);
    this.renderer.domElement.addEventListener('pointercancel', this.onPointerCancel);
    this.renderer.domElement.addEventListener('pointermove', this.onPointerMove);
    this.renderer.domElement.addEventListener(
      'webglcontextlost',
      this.onContextLost,
    );

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);

    // Emit initial HUD state, paint first frame immediately, and start render loop
    this.callbacks.onHudUpdate(this.sim.getHudSnapshot());
    this.renderer.render(this.scene, this.camera);
    this.lastFrameMs = performance.now();
    this.scheduleNextFrame();
  }

  private updateOrthoFrustum(w: number, h: number): void {
    const aspect = w / Math.max(1, h);
    // Keep entire rotated 23.5×23.9 diorama island (diagonal ~33 units) framed cleanly with side margins on portrait phones AND desktop
    const baseHalfH = 13.6;
    const minHalfW = aspect < 0.85 ? 17.6 : 15.8;
    const halfH =
      aspect < 1.18
        ? Math.max(baseHalfH, minHalfW / Math.max(aspect, 0.35))
        : baseHalfH;
    const halfW = halfH * aspect;
    this.camera.left = -halfW;
    this.camera.right = halfW;
    this.camera.top = halfH;
    this.camera.bottom = -halfH;
    this.camera.updateProjectionMatrix();
  }

  public loadLevel(
    levelNumber: number,
    phase: GamePhase,
    bestScore = 0,
    mode: GameMode = 'campaign',
  ): void {
    this.sim.loadLevel(levelNumber, phase, bestScore, mode);
    this.rebuildLevelVisuals();
    this.clearParticles();
    if (phase === 'playing') {
      this.cameraTransitioning = true;
    }
    this.renderer.render(this.scene, this.camera);
    this.callbacks.onHudUpdate(this.sim.getHudSnapshot());
  }

  public setPhase(phase: GamePhase): void {
    this.sim.phase = phase;
    if (phase === 'playing') {
      this.cameraTransitioning = true;
    }
    this.callbacks.onHudUpdate(this.sim.getHudSnapshot());
  }

  public toggleIntersectionPhase(intersectionId: string): void {
    cozyAudio.unlock();
    if (this.sim.toggleIntersectionPhase(intersectionId)) {
      this.callbacks.onHudUpdate(this.sim.getHudSnapshot());
    }
  }

  public toggleIntersectionByIndex(idx: number): void {
    cozyAudio.unlock();
    if (this.sim.toggleIntersectionByIndex(idx)) {
      this.callbacks.onHudUpdate(this.sim.getHudSnapshot());
    }
  }

  public toggleIntersectionWalkPhase(intersectionId: string): void {
    cozyAudio.unlock();
    if (this.sim.toggleIntersectionWalkPhase(intersectionId)) {
      this.callbacks.onHudUpdate(this.sim.getHudSnapshot());
    }
  }

  public toggleGate(gateId: string): void {
    cozyAudio.unlock();
    if (this.sim.toggleGate(gateId)) {
      this.callbacks.onHudUpdate(this.sim.getHudSnapshot());
    }
  }

  public toggleGateByIndex(idx: number): void {
    cozyAudio.unlock();
    if (this.sim.toggleGateByIndex(idx)) {
      this.callbacks.onHudUpdate(this.sim.getHudSnapshot());
    }
  }

  public setAllGatesRed(): void {
    cozyAudio.unlock();
    if (this.sim.setAllGatesRed()) {
      this.callbacks.onHudUpdate(this.sim.getHudSnapshot());
    }
  }

  public resetCamera(): void {
    this.cameraTransitioning = true;
  }

  private clearParticles(): void {
    this.softParticles.clear();
  }

  private spawnParticleBurst(
    x: number,
    y: number,
    z: number,
    count: number,
    colors: number[],
    speed: number,
    size: number,
    gravity = 5.5,
  ): void {
    this.softParticles.spawnBurst(x, y, z, count, colors, speed, size, gravity);
  }

  private rebuildLevelVisuals(): void {
    // Dispose GPU DataTextures / InstancedMesh buffers of previous diorama
    if (this.animatedProps) {
      this.animatedProps.dispose();
      this.animatedProps = null;
    }

    // Clear previous environment
    if (this.envGroup) {
      this.scene.remove(this.envGroup);
      this.disposeGroup(this.envGroup);
      this.envGroup = null;
    }

    // Clear previous signal poles
    for (const rig of this.gateRigs.values()) {
      this.scene.remove(rig.root);
      this.disposeGroup(rig.root);
    }
    this.gateRigs.clear();

    // Clear previous intersection hubs
    for (const rig of this.intersectionRigs.values()) {
      this.scene.remove(rig.root);
      this.disposeGroup(rig.root);
    }
    this.intersectionRigs.clear();

    // Clear previous vehicles
    for (const rig of this.vehicleRigs.values()) {
      this.scene.remove(rig.root);
      this.disposeGroup(rig.root);
    }
    this.vehicleRigs.clear();

    // Clear previous crosswalk pedestrians
    for (const rig of this.pedestrianRigs.values()) {
      this.scene.remove(rig.root);
      this.disposeGroup(rig.root);
    }
    this.pedestrianRigs.clear();

    // Clear previous vintage tram
    if (this.tramRig) {
      this.scene.remove(this.tramRig.root);
      this.disposeGroup(this.tramRig.root);
      this.tramRig = null;
    }
    this.interactables = [];

    // Apply theme lighting & studio backdrop (generous fog range so Ortho miniature stays 100% crisp)
    const theme = this.sim.config.theme;
    this.scene.background = new THREE.Color(theme.fogHex);
    this.scene.fog = new THREE.Fog(theme.fogHex, 64, 138);
    this.keyLight.color.setHex(theme.sunHex);
    this.keyLight.intensity = theme.sunIntensity * 1.46;
    this.hemiLight.color.setHex(theme.hemiSkyHex);
    this.hemiLight.groundColor.setHex(theme.hemiGroundHex);
    this.hemiLight.intensity = theme.isSnowy ? 1.42 : 1.32;

    // Build sculpted island, GLSL wave-PDE canal, roads, landmarks & 80-resident articulated crowd
    const built = buildDioramaEnvironment(this.sim.config, this.textures);
    this.envGroup = built.group;
    this.animatedProps = built.animated;
    this.scene.add(this.envGroup);

    // Build realistic L-arm 3-color cantilever traffic lights + pedestrian walk signals
    for (const spec of this.sim.config.gates) {
      const rig = createGateMesh(spec, this.textures);
      this.scene.add(rig.root);
      this.gateRigs.set(spec.id, rig);
      this.interactables.push(rig.hitCollider);
    }

    // Build clickable intersection phase controller hubs ([1], [2])
    for (const inter of this.sim.intersections.values()) {
      const hub = createIntersectionHubMesh(
        inter.id,
        inter.index,
        inter.x,
        inter.z,
        inter.halfSize,
        this.textures,
      );
      this.scene.add(hub.root);
      this.intersectionRigs.set(inter.id, hub);
      this.interactables.push(hub.hitCollider);
    }

    // Build vintage streetcar mesh if this level has a tram corridor
    if (this.sim.config.tramZ !== null) {
      this.tramRig = createTramMesh(this.textures);
      this.tramRig.root.visible = false;
      this.scene.add(this.tramRig.root);
    }

    this.syncGatesToScene(0.016);
    this.syncVehiclesToScene(0);
    this.syncPedestriansToScene();
    this.syncTramToScene();
  }

  private disposeGroup(root: THREE.Object3D): void {
    root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        if (mesh.geometry && mesh.geometry.name !== 'shared') {
          mesh.geometry.dispose();
        }
      }
    });
  }

  private onContextLost = (e: Event): void => {
    e.preventDefault();
  };

  private updatePointerNdc(clientX: number, clientY: number): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    this.pointerNdc.y =
      -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
  }

  private onPointerDown = (e: PointerEvent): void => {
    this.activePointers.add(e.pointerId);
    if (this.activePointers.size > 1) {
      this.wasMultiTouch = true;
    } else {
      this.wasMultiTouch = false;
      this.pointerDownPos.x = e.clientX;
      this.pointerDownPos.y = e.clientY;
    }
    cozyAudio.unlock();
  };

  private onPointerCancel = (e: PointerEvent): void => {
    this.activePointers.delete(e.pointerId);
    if (this.activePointers.size === 0) {
      this.wasMultiTouch = false;
    }
  };

  private onPointerUp = (e: PointerEvent): void => {
    this.activePointers.delete(e.pointerId);
    if (this.wasMultiTouch) {
      if (this.activePointers.size === 0) {
        this.wasMultiTouch = false;
      }
      return; // Never trigger intersection toggle or boost on pinch-to-zoom release
    }

    if (this.sim.phase !== 'playing') return;
    const dist = Math.hypot(
      e.clientX - this.pointerDownPos.x,
      e.clientY - this.pointerDownPos.y,
    );
    const tapTolerance = e.pointerType === 'touch' ? 18 : 9;
    if (dist > tapTolerance) return; // Ignore camera orbit drags

    this.updatePointerNdc(e.clientX, e.clientY);
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hits = this.raycaster.intersectObjects(this.interactables, false);
    if (hits.length === 0) return;

    const target = resolvePointerInteractTarget(
      hits.map((h) => ({
        interactType: h.object.userData.interactType as string | undefined,
        carId: h.object.userData.carId as number | undefined,
        intersectionId: h.object.userData.intersectionId as string | undefined,
      })),
      this.sim.vehicles,
    );
    if (!target) return;

    if (target.kind === 'repair_car') {
      if (this.sim.boostVehicle(target.carId)) {
        this.hoveredBrokenCarId = null;
      }
      return;
    }

    if (target.kind === 'intersection') {
      this.toggleIntersectionPhase(target.intersectionId);
      return;
    }

    this.sim.boostVehicle(target.carId);
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (e.pointerType === 'touch') return;
    if (this.sim.phase !== 'playing') {
      this.hoveredIntersectionId = null;
      this.hoveredBrokenCarId = null;
      this.renderer.domElement.style.cursor = 'grab';
      return;
    }
    const now = performance.now();
    if (now - this.lastHoverCheckMs < 48) return;
    this.lastHoverCheckMs = now;

    this.updatePointerNdc(e.clientX, e.clientY);
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hits = this.raycaster.intersectObjects(this.interactables, false);
    const target = resolvePointerInteractTarget(
      hits.map((h) => ({
        interactType: h.object.userData.interactType as string | undefined,
        carId: h.object.userData.carId as number | undefined,
        intersectionId: h.object.userData.intersectionId as string | undefined,
      })),
      this.sim.vehicles,
    );

    this.hoveredIntersectionId =
      target?.kind === 'intersection' ? target.intersectionId : null;
    this.hoveredBrokenCarId =
      target?.kind === 'repair_car' ? target.carId : null;
    this.renderer.domElement.style.cursor = target ? 'pointer' : 'grab';
  };

  private handleResize(): void {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.updateOrthoFrustum(w, h);
    this.renderer.setSize(w, h);
  }

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  private afterDraw(cb: () => void): void {
    if (this.disposed) return;
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = (): void => {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = (now - this.lastFrameMs) / 1000;
    this.lastFrameMs = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
    this.elapsedVisualSec += dt;

    // 1. Step traffic simulation
    const prevPhase = this.sim.phase;
    this.sim.step(dt);

    // 2. Process gameplay audio & particle juice events
    const events = this.sim.drainEvents();
    this.handleSimEvents(events);

    // 3. Sync 3D vehicles, crosswalk pedestrians, tram, gates, diorama ambient animations & GLSL soft particles
    this.syncGatesToScene(dt);
    this.syncVehiclesToScene(dt);
    this.syncPedestriansToScene();
    this.syncTramToScene();
    this.animateDioramaProps(dt);
    this.softParticles.update(dt, this.renderer.getPixelRatio());

    // 4. Camera choreography (Title turntable / smooth reset / trauma shake)
    this.updateCamera(dt);

    // 5. Render frame
    this.renderer.render(this.scene, this.camera);

    // 6. Throttled HUD updates (<= 10Hz or immediately on phase change)
    this.hudSyncTimer += dt;
    if (this.hudSyncTimer >= 0.1 || prevPhase !== this.sim.phase || events.length > 0) {
      this.hudSyncTimer = 0;
      const snap = this.sim.getHudSnapshot();
      this.callbacks.onHudUpdate(snap);
      if (prevPhase === 'playing' && this.sim.phase === 'victory') {
        this.callbacks.onLevelComplete?.(snap);
      } else if (
        prevPhase === 'playing' &&
        this.sim.phase === 'gameover' &&
        this.sim.config.mode === 'endless'
      ) {
        this.callbacks.onEndlessGameOver?.(snap);
      }
    }

    this.scheduleNextFrame();
  };

  private handleSimEvents(events: SimEvent[]): void {
    for (const ev of events) {
      switch (ev.type) {
        case 'gate_toggle':
          cozyAudio.playGateToggle(ev.value === 1);
          this.officerWaveTimer = 0.9;
          this.crowdExcitement = Math.min(1.0, this.crowdExcitement + 0.55);
          if (ev.x !== undefined && ev.z !== undefined) {
            this.spawnParticleBurst(
              ev.x,
              1.6,
              ev.z,
              7,
              ev.value === 1 ? [0x34d399, 0xa7f3d0] : [0xf87171, 0xfecaca],
              2.2,
              0.75,
              2.5,
            );
          }
          break;
        case 'car_cleared':
          cozyAudio.playCarCleared(ev.combo ?? 1);
          this.crowdExcitement = Math.min(1.0, this.crowdExcitement + 0.45);
          if (ev.x !== undefined && ev.z !== undefined) {
            this.spawnParticleBurst(
              ev.x,
              0.9,
              ev.z,
              9,
              [0xffd166, 0x34d399, 0x60a5fa, 0xff8fab],
              3.4,
              0.9,
              4.2,
            );
          }
          break;
        case 'car_boost':
          cozyAudio.playCarBoost();
          if (ev.x !== undefined && ev.z !== undefined) {
            this.spawnParticleBurst(
              ev.x,
              0.8,
              ev.z,
              8,
              [0xffd166, 0xffffff, 0x7dd3fc],
              2.8,
              0.8,
              2.0,
            );
          }
          break;
        case 'car_honk':
          cozyAudio.playHonk();
          if (ev.x !== undefined && ev.z !== undefined) {
            this.spawnParticleBurst(
              ev.x,
              1.45,
              ev.z,
              5,
              [0xfef08a, 0xfb923c],
              1.9,
              0.7,
              0.8,
            );
          }
          break;
        case 'ambulance_spawn':
          cozyAudio.playAmbulanceSiren();
          break;
        case 'car_bonk':
          cozyAudio.playBonk();
          if (ev.x !== undefined && ev.z !== undefined) {
            this.spawnParticleBurst(
              ev.x,
              1.1,
              ev.z,
              22,
              [0xffd166, 0xff595e, 0xffffff, 0xff9f1c],
              5.4,
              1.2,
              7.5,
            );
          }
          break;
        case 'pedestrian_cleared':
          cozyAudio.playPedestrianSafe();
          this.crowdExcitement = Math.min(1.0, this.crowdExcitement + 0.35);
          if (ev.x !== undefined && ev.z !== undefined) {
            this.spawnParticleBurst(
              ev.x,
              1.15,
              ev.z,
              9,
              [0x34d399, 0xffd166, 0xa7f3d0],
              2.8,
              0.85,
              3.2,
            );
          }
          break;
        case 'pedestrian_alert':
          cozyAudio.playPedestrianAlert();
          if (ev.x !== undefined && ev.z !== undefined) {
            this.spawnParticleBurst(
              ev.x,
              1.35,
              ev.z,
              6,
              [0xfacc15, 0xfb923c, 0xffffff],
              2.1,
              0.75,
              1.5,
            );
          }
          break;
        case 'pedestrian_bonk':
          cozyAudio.playPedestrianBonk();
          if (ev.x !== undefined && ev.z !== undefined) {
            this.spawnParticleBurst(
              ev.x,
              1.25,
              ev.z,
              24,
              [0xffd166, 0xff595e, 0xffffff, 0xfb923c],
              5.6,
              1.25,
              7.2,
            );
          }
          break;
        case 'patience_timeout':
          cozyAudio.playTimeout();
          if (ev.x !== undefined && ev.z !== undefined) {
            this.spawnParticleBurst(
              ev.x,
              1.6,
              ev.z,
              12,
              [0xef4444, 0xf97316, 0xe2e8f0],
              3.0,
              1.0,
              -1.5,
            );
          }
          break;
        case 'whistle_boost':
          cozyAudio.playWhistle();
          if (ev.x !== undefined && ev.z !== undefined) {
            this.spawnParticleBurst(
              ev.x,
              1.05,
              ev.z,
              12,
              [0x38bdf8, 0xffffff, 0xfef08a],
              3.4,
              0.9,
              2.2,
            );
          }
          break;
        case 'car_breakdown':
          cozyAudio.playHonk();
          if (ev.x !== undefined && ev.z !== undefined) {
            this.spawnParticleBurst(
              ev.x,
              1.25,
              ev.z,
              12,
              [0x64748b, 0x94a3b8, 0xf97316],
              2.6,
              1.05,
              -1.4,
            );
          }
          break;
        case 'car_repaired':
          cozyAudio.playRepair();
          this.crowdExcitement = Math.min(1.0, this.crowdExcitement + 0.5);
          if (ev.x !== undefined && ev.z !== undefined) {
            this.spawnParticleBurst(
              ev.x,
              1.15,
              ev.z,
              16,
              [0x34d399, 0xffd166, 0xffffff],
              3.8,
              1.0,
              3.6,
            );
          }
          break;
        case 'green_wave':
          cozyAudio.playGreenWave();
          this.crowdExcitement = Math.min(1.0, this.crowdExcitement + 0.45);
          if (ev.x !== undefined && ev.z !== undefined) {
            this.spawnParticleBurst(
              ev.x,
              1.25,
              ev.z,
              14,
              [0x10b981, 0x6ee7b7, 0xffd166],
              3.6,
              0.95,
              3.2,
            );
          }
          break;
        case 'vip_convoy_clear':
          cozyAudio.playVictory();
          this.crowdExcitement = 1.0;
          if (ev.x !== undefined && ev.z !== undefined) {
            this.spawnParticleBurst(
              ev.x,
              1.6,
              ev.z,
              24,
              [0xffd166, 0xf59e0b, 0xffffff, 0x34d399],
              5.2,
              1.15,
              4.2,
            );
          }
          break;
        case 'tram_warning':
          cozyAudio.playTramBell();
          break;
        case 'school_rush':
          cozyAudio.playPedestrianAlert();
          break;
        case 'wave_announce':
          cozyAudio.playWaveFanfare();
          break;
        case 'victory':
          cozyAudio.playVictory();
          this.crowdExcitement = 1.0;
          this.spawnParticleBurst(
            0,
            2.4,
            -0.8,
            38,
            [0xffd166, 0x34d399, 0x60a5fa, 0xff8fab, 0xa78bfa],
            6.5,
            1.35,
            5.0,
          );
          break;
        case 'gameover':
          cozyAudio.playGameOver();
          break;
      }
    }
  }

  private syncGatesToScene(dt: number): void {
    // 1. Sync each L-arm 3-color cantilever signal pole & pedestrian walk/stop light box
    for (const [id, rig] of this.gateRigs.entries()) {
      const state = this.sim.gates.get(id);
      if (!state) continue;

      const isRed = state.signal === 'red';
      const isYellow = state.signal === 'yellow';
      const isGreen = state.signal === 'green';

      rig.redLampMat.color.setHex(isRed ? 0xff3b3b : 0x4d2326);
      rig.redLampMat.emissiveIntensity = isRed ? 1.45 : 0.0;

      rig.yellowLampMat.color.setHex(isYellow ? 0xffca3a : 0x4d3f18);
      rig.yellowLampMat.emissiveIntensity = isYellow ? 1.5 : 0.0;

      rig.greenLampMat.color.setHex(isGreen ? 0x22dd77 : 0x1b3d2b);
      rig.greenLampMat.emissiveIntensity = isGreen ? 1.45 : 0.0;

      // Sidewalk pedestrian walk/stop box beside the zebra crosswalk
      rig.pedWalkLampMat.color.setHex(state.pedGreen ? 0x22dd77 : 0x1b3d2b);
      rig.pedWalkLampMat.emissiveIntensity = state.pedGreen ? 1.35 : 0.0;
      rig.pedStopLampMat.color.setHex(state.pedGreen ? 0x4d2326 : 0xff4d4f);
      rig.pedStopLampMat.emissiveIntensity = state.pedGreen ? 0.0 : 1.25;

      // Flush illuminated asphalt stop-line & chevron
      rig.roadBarMat.color.setHex(
        isGreen ? 0x16c768 : isYellow ? 0xffbe0b : 0xf03e3e,
      );

      // Subtle spring pop on phase change
      const inter = this.sim.intersections.get(state.intersectionId);
      const pop = inter ? 1 + inter.pulseTimer * 0.09 : 1;
      rig.root.scale.setScalar(pop);
    }

    // 2. Sync each intersection hub (asphalt directional ribbons, walk ring, hover halo, badge pop)
    for (const [id, hub] of this.intersectionRigs.entries()) {
      const inter = this.sim.intersections.get(id);
      if (!inter) continue;

      const ewActive = inter.phase === 'ew';
      const nsActive = inter.phase === 'ns';
      const allRedWalk = inter.phase === 'all_red' && !inter.transitioning;

      hub.ewFlowMat.opacity = ewActive ? (inter.transitioning ? 0.36 : 0.28) : 0.0;
      hub.ewFlowMat.color.setHex(inter.transitioning ? 0xffbe0b : 0x22dd77);

      hub.nsFlowMat.opacity = nsActive ? (inter.transitioning ? 0.36 : 0.28) : 0.0;
      hub.nsFlowMat.color.setHex(inter.transitioning ? 0xffbe0b : 0x22dd77);

      hub.walkRingMat.opacity = allRedWalk ? 0.48 : 0.0;

      // Hover highlight ring around the intersection pad
      const hoverMat = hub.hoverRing.material as THREE.MeshBasicMaterial;
      const targetOp = this.hoveredIntersectionId === id ? 0.85 : 0.0;
      hoverMat.opacity += (targetOp - hoverMat.opacity) * (1 - Math.exp(-14 * dt));
      if (hoverMat.opacity > 0.02) {
        hub.hoverRing.rotation.z += dt * 1.4;
      }

      // Gentle numbered badge spring pop when toggled
      const badgeScale = 0.8 + inter.pulseTimer * 0.24;
      hub.badgeSprite.scale.set(badgeScale, badgeScale, 1);
    }
  }

  private syncVehiclesToScene(dt: number): void {
    const aliveIds = new Set<number>();
    const blinkOn = Math.floor(this.elapsedVisualSec * 5) % 2 === 0;
    const sirenPhase = Math.floor(this.elapsedVisualSec * 8) % 2 === 0;
    this.exhaustSpawnTimer += dt;
    const allowExhaust = this.exhaustSpawnTimer >= 0.28;
    if (allowExhaust) this.exhaustSpawnTimer = 0;

    for (const car of this.sim.vehicles) {
      aliveIds.add(car.id);
      let rig = this.vehicleRigs.get(car.id);
      if (!rig) {
        rig = createVehicleMesh(
          car.id,
          car.type,
          car.colorHex,
          car.length,
          car.width,
          this.textures,
        );
        rig.prevSpeed = car.speed;
        rig.prevHeading = car.heading;
        this.scene.add(rig.root);
        this.vehicleRigs.set(car.id, rig);
        this.interactables.push(rig.hitCollider);
      }

      // Compute lively toy-car suspension pitch (braking nose-dive / accel squat) & cornering roll
      const safeDt = Math.max(0.008, dt);
      const accel = (car.speed - rig.prevSpeed) / safeDt;
      let dHeading = car.heading - rig.prevHeading;
      if (dHeading > Math.PI) dHeading -= Math.PI * 2;
      if (dHeading < -Math.PI) dHeading += Math.PI * 2;
      const yawRate = dHeading / safeDt;
      rig.prevSpeed = car.speed;
      rig.prevHeading = car.heading;

      const targetPitch = THREE.MathUtils.clamp(-accel * 0.016, -0.11, 0.11);
      const targetRoll = THREE.MathUtils.clamp(yawRate * 0.08, -0.12, 0.12);
      const damp = 1 - Math.exp(-12 * safeDt);
      rig.pitchAnim += (targetPitch - rig.pitchAnim) * damp;
      rig.rollAnim += (targetRoll - rig.rollAnim) * damp;

      // Soft GLSL exhaust cotton puff (or thick dark repair smoke when broken down!)
      if (allowExhaust && !car.bonked) {
        if (car.brokenDown) {
          this.softParticles.spawnAmbientMote(
            car.x + Math.sin(car.heading) * (car.length * 0.32),
            0.78,
            car.z + Math.cos(car.heading) * (car.length * 0.32),
            (Math.random() - 0.5) * 0.35,
            0.75 + Math.random() * 0.3,
            (Math.random() - 0.5) * 0.35,
            11.5,
            0x475569,
            1.05,
          );
        } else if (Math.random() < (car.stopped ? 0.25 : 0.16)) {
          const backX = car.x - Math.sin(car.heading) * (car.length * 0.58);
          const backZ = car.z - Math.cos(car.heading) * (car.length * 0.58);
          this.softParticles.spawnAmbientMote(
            backX,
            0.26,
            backZ,
            (Math.random() - 0.5) * 0.22,
            0.45 + Math.random() * 0.25,
            (Math.random() - 0.5) * 0.22,
            car.patience < 0.35 ? 9.0 : 7.5,
            car.patience < 0.35 ? 0xfca5a5 : 0xf1f5f9,
            0.75,
          );
        }
      }

      // Position & heading + cute bounce/squash-and-stretch + bonk wobble
      const bobY = car.stopped
        ? Math.abs(Math.sin(car.bouncePhase)) * (car.patience < 0.4 ? 0.095 : 0.032)
        : Math.abs(Math.sin(car.bouncePhase)) * 0.025;

      const bonkLift = car.bonked
        ? Math.sin(Math.min(1, car.bonkTimer * 2.2) * Math.PI) * 0.55
        : 0;
      const bonkShrink =
        car.bonked && car.bonkTimer > 0.65
          ? Math.max(0.01, 1 - (car.bonkTimer - 0.65) / 0.4)
          : 1;

      rig.root.position.set(
        car.x + (car.bonked ? car.bonkOffsetX * Math.min(1, car.bonkTimer * 4) : 0),
        0.055 + bonkLift,
        car.z + (car.bonked ? car.bonkOffsetZ * Math.min(1, car.bonkTimer * 4) : 0),
      );
      rig.root.rotation.y = car.heading + (car.bonked ? car.bonkSpin : 0);
      rig.root.scale.setScalar(bonkShrink);

      // Squash & stretch + dynamic suspension tilt on body
      const invXZ = 1 / Math.sqrt(Math.max(0.5, car.squashY));
      rig.bodyGroup.position.y = bobY;
      rig.bodyGroup.scale.set(invXZ, car.squashY, invXZ);
      rig.bodyGroup.rotation.x = rig.pitchAnim;
      rig.bodyGroup.rotation.z =
        rig.rollAnim +
        (car.stopped && car.patience < 0.4
          ? Math.sin(this.elapsedVisualSec * 18 + car.id) * 0.075
          : 0);

      // Spin wheels proportional to distance traveled
      for (const w of rig.wheels) {
        w.rotation.x = car.wheelSpin;
      }

      // Brake lights brighten when stopped
      const brakeEmissive = car.stopped ? 1.25 : 0.2;
      for (const bl of rig.brakeLights) {
        (bl.material as THREE.MeshStandardMaterial).emissiveIntensity = brakeEmissive;
      }

      // Turn signals blink clearly when turning (or both hazard-blink when bonked/broken down!)
      const lMat = rig.leftBlinker.material as THREE.MeshStandardMaterial;
      const rMat = rig.rightBlinker.material as THREE.MeshStandardMaterial;
      lMat.emissiveIntensity =
        (car.turnSignal === 'left' || car.bonked || car.brokenDown) && blinkOn
          ? 1.6
          : 0;
      rMat.emissiveIntensity =
        (car.turnSignal === 'right' || car.bonked || car.brokenDown) && blinkOn
          ? 1.6
          : 0;

      // Flashing ambulance roof siren
      if (rig.sirenLeft && rig.sirenRight) {
        (rig.sirenLeft.material as THREE.MeshStandardMaterial).emissiveIntensity =
          sirenPhase ? 2.0 : 0.15;
        (rig.sirenRight.material as THREE.MeshStandardMaterial).emissiveIntensity =
          sirenPhase ? 0.15 : 2.0;
      }

      // Breakdown hazard badge (click stalled car OR its floating badge to repair!)
      const isBrokenActive = car.brokenDown && !car.bonked;
      rig.breakdownBadge.visible = isBrokenActive;
      if (isBrokenActive) {
        rig.breakdownBadge.rotation.y = this.elapsedVisualSec * 3.2;
        rig.breakdownBadge.position.y =
          rig.moodGroup.position.y + 0.36 + Math.sin(this.elapsedVisualSec * 8) * 0.09;
        const badgeHoverScale = this.hoveredBrokenCarId === car.id ? 1.24 : 1.0;
        rig.breakdownBadge.scale.setScalar(badgeHoverScale);
        // Expand collider vertically & slightly horizontally so both chassis and floating hazard badge are effortlessly clickable/tappable
        rig.hitCollider.scale.set(1.35, 2.25, 1.35);
        rig.hitCollider.position.y = 1.35;
      } else {
        rig.breakdownBadge.scale.setScalar(1.0);
        rig.hitCollider.scale.set(1, 1, 1);
        rig.hitCollider.position.y = 0.65;
      }

      // VIP golden convoy crown
      rig.vipCrown.visible = car.isVip && !car.bonked && !car.brokenDown;
      if (rig.vipCrown.visible) {
        rig.vipCrown.rotation.y = this.elapsedVisualSec * 1.8;
        rig.vipCrown.position.y =
          rig.moodGroup.position.y + 0.14 + Math.sin(this.elapsedVisualSec * 4.5) * 0.04;
      }

      // Floating 3D mood / patience bar (shown when waiting or impatient)
      const showMood =
        this.sim.phase === 'playing' &&
        !car.bonked &&
        (car.patience < 0.85 || car.priority);
      rig.moodGroup.visible = showMood;
      if (showMood) {
        rig.moodGroup.quaternion.copy(this.camera.quaternion);
        rig.moodGroup.rotation.y -= rig.root.rotation.y;
        const pct = Math.max(0.05, car.patience);
        rig.moodFill.scale.x = pct;
        rig.moodFill.position.x = -(1 - pct) * 0.38;
        if (car.patience > 0.55) {
          rig.moodRingMat.color.setHex(0x22c55e);
        } else if (car.patience > 0.28) {
          rig.moodRingMat.color.setHex(0xf59e0b);
        } else {
          rig.moodRingMat.color.setHex(0xef4444);
        }
      }
    }

    // Remove meshes for cleared/despawned vehicles
    for (const [id, rig] of this.vehicleRigs.entries()) {
      if (!aliveIds.has(id)) {
        this.scene.remove(rig.root);
        const idx = this.interactables.indexOf(rig.hitCollider);
        if (idx >= 0) this.interactables.splice(idx, 1);
        this.disposeGroup(rig.root);
        this.vehicleRigs.delete(id);
      }
    }
  }

  private syncPedestriansToScene(): void {
    const aliveIds = new Set<number>();
    const t = this.elapsedVisualSec;

    for (const ped of this.sim.pedestrians) {
      aliveIds.add(ped.id);
      let rig = this.pedestrianRigs.get(ped.id);
      if (!rig) {
        rig = createCrosswalkPedestrianMesh(ped.coatHex, ped.hatHex, this.textures);
        this.scene.add(rig.root);
        this.pedestrianRigs.set(ped.id, rig);
      }

      const isCrossing = ped.state === 'crossing';
      const isBonked = ped.state === 'bonked';
      const stride = isCrossing ? Math.sin(ped.stridePhase) : 0;
      const hop = isCrossing
        ? Math.abs(Math.sin(ped.stridePhase)) * 0.08
        : Math.abs(Math.sin(t * (ped.patience < 0.4 ? 10 : 4) + ped.id)) *
          (ped.patience < 0.4 ? 0.09 : 0.03);

      const bonkLift = isBonked
        ? Math.sin(Math.min(1, ped.bonkTimer * 2.1) * Math.PI) * 0.85
        : 0;
      const bonkShrink =
        isBonked && ped.bonkTimer > 0.72
          ? Math.max(0.01, 1 - (ped.bonkTimer - 0.72) / 0.42)
          : 1;

      const px =
        ped.x + (isBonked ? ped.bonkOffsetX * Math.min(1, ped.bonkTimer * 3.5) : 0);
      const pz =
        ped.z + (isBonked ? ped.bonkOffsetZ * Math.min(1, ped.bonkTimer * 3.5) : 0);
      const baseY = isCrossing ? 0.068 : 0.025;

      rig.root.position.set(px, baseY + bonkLift, pz);
      rig.root.rotation.y = ped.heading + (isBonked ? ped.bonkSpin : 0);
      rig.root.scale.setScalar(bonkShrink);

      rig.bodyGroup.position.y = hop;
      rig.bodyGroup.rotation.z = isCrossing ? stride * 0.11 : 0;

      // Left arm swings naturally while walking
      rig.leftArm.rotation.x = isCrossing ? stride * 0.72 : Math.sin(t * 2.5 + ped.id) * 0.1;

      // Right arm lifts the bright yellow safety flag high when crossing or urgently waiting!
      if (isCrossing) {
        rig.rightArm.rotation.x = -2.45 + Math.sin(t * 9 + ped.id) * 0.16;
        rig.rightArm.rotation.z = -0.22 + Math.sin(t * 7 + ped.id) * 0.12;
        rig.flagClothMat.emissiveIntensity = 0.45;
      } else if (ped.patience < 0.45) {
        // Wave yellow flag urgently on the curb so player notices!
        rig.rightArm.rotation.x = -2.35;
        rig.rightArm.rotation.z = -0.28 + Math.sin(t * 14 + ped.id) * 0.36;
        rig.flagClothMat.emissiveIntensity = 0.75;
      } else {
        rig.rightArm.rotation.x = -1.65 + Math.sin(t * 3.5 + ped.id) * 0.12;
        rig.rightArm.rotation.z = -0.15;
        rig.flagClothMat.emissiveIntensity = 0.25;
      }

      // Stepping feet
      rig.leftFoot.position.z = 0.02 + (isCrossing ? stride * 0.095 : 0);
      rig.rightFoot.position.z = 0.02 - (isCrossing ? stride * 0.095 : 0);
      rig.leftFoot.position.y = 0.042 + (isCrossing ? Math.max(0, stride) * 0.04 : 0);
      rig.rightFoot.position.y = 0.042 + (isCrossing ? Math.max(0, -stride) * 0.04 : 0);

      // Floating curb patience indicator bar when waiting in playing mode
      const showMood =
        this.sim.phase === 'playing' &&
        ped.state === 'waiting' &&
        ped.patience < 0.85;
      rig.moodGroup.visible = showMood;
      if (showMood) {
        rig.moodGroup.quaternion.copy(this.camera.quaternion);
        rig.moodGroup.rotation.y -= rig.root.rotation.y;
        const pct = Math.max(0.06, ped.patience);
        rig.moodFill.scale.x = pct;
        rig.moodFill.position.x = -(1 - pct) * 0.29;
        rig.moodFillMat.color.setHex(
          ped.patience > 0.5 ? 0xfacc15 : ped.patience > 0.25 ? 0xf97316 : 0xef4444,
        );
      }
    }

    // Prune finished/bonked pedestrians
    for (const [id, rig] of this.pedestrianRigs.entries()) {
      if (!aliveIds.has(id)) {
        this.scene.remove(rig.root);
        this.disposeGroup(rig.root);
        this.pedestrianRigs.delete(id);
      }
    }
  }

  private syncTramToScene(): void {
    const tram = this.sim.tram;
    const isActive = tram.state !== 'idle';

    // Flash alternating crimson crossing warning lamps along the rail corridor
    const lamps = this.animatedProps?.tramCrossingLamps;
    if (lamps && lamps.length > 0) {
      const flashIdx = Math.floor(this.elapsedVisualSec * 7.5) % 2;
      for (let i = 0; i < lamps.length; i++) {
        const lit = isActive && i % 2 === flashIdx;
        lamps[i].color.setHex(lit ? 0xff3b3b : 0x552226);
        lamps[i].emissiveIntensity = lit ? 1.85 : 0.0;
      }
    }

    if (!this.tramRig) return;
    if (tram.state === 'crossing' && this.sim.config.tramZ !== null) {
      this.tramRig.root.visible = true;
      this.tramRig.root.position.set(tram.x, 0.095, tram.z);
      this.tramRig.root.rotation.y = tram.dir > 0 ? 0 : Math.PI;
      this.tramRig.bodyGroup.position.y = Math.abs(Math.sin(this.elapsedVisualSec * 14)) * 0.025;
      this.tramRig.bodyGroup.rotation.z = Math.sin(this.elapsedVisualSec * 7) * 0.015;
    } else {
      this.tramRig.root.visible = false;
    }
  }

  private animateDioramaProps(dt: number): void {
    const props = this.animatedProps;
    if (!props) return;
    const t = this.elapsedVisualSec;

    // 1. Bob ducky & sailboat smoothly in the sculpted canal
    const waveDisturbers: { x: number; z: number; strength: number; radius: number }[] = [];
    if (props.ducky) {
      props.ducky.position.y = WATER_LEVEL_Y + 0.04 + Math.sin(t * 2.6) * 0.055;
      props.ducky.rotation.z = Math.sin(t * 2.1) * 0.08;
      props.ducky.position.x = 7.4 + Math.sin(t * 0.45) * 0.85;
      props.ducky.position.z = 10.1 + Math.cos(t * 0.35) * 0.32;
      waveDisturbers.push({
        x: props.ducky.position.x,
        z: props.ducky.position.z,
        strength: 0.14,
        radius: 1.8,
      });
    }
    if (props.sailboat) {
      props.sailboat.position.y = WATER_LEVEL_Y + 0.07 + Math.cos(t * 2.3) * 0.05;
      props.sailboat.rotation.z = Math.cos(t * 1.8) * 0.06;
      props.sailboat.position.x = -7.2 + Math.cos(t * 0.35) * 0.95;
      props.sailboat.position.z = 10.25 + Math.sin(t * 0.28) * 0.28;
      waveDisturbers.push({
        x: props.sailboat.position.x,
        z: props.sailboat.position.z,
        strength: 0.18,
        radius: 2.3,
      });
    }

    // 2. Step real-time 2D Shallow-Water Wave PDE & update GLSL water shader time
    if (props.islandRig) {
      props.islandRig.waterTimeUniform.value = t;
      props.islandRig.waterSim.step(t, waveDisturbers);
    }

    // 3. Step 80-resident articulated InstancedMesh crowd!
    this.crowdExcitement = Math.max(0, this.crowdExcitement - dt * 0.65);
    if (props.crowdRig) {
      props.crowdRig.update(dt, t, this.crowdExcitement);
    }

    // 4. Landmarks, windmill, beacon, officer, balloons, flags, trees, clouds
    if (props.windmillBlades) {
      props.windmillBlades.rotation.z -= dt * 1.15;
    }
    if (props.beaconLight) {
      props.beaconLight.rotation.y += dt * 1.4;
    }
    if (props.officerArm && props.officerGroup) {
      if (this.officerWaveTimer > 0) {
        this.officerWaveTimer = Math.max(0, this.officerWaveTimer - dt);
        props.officerArm.rotation.z = Math.sin(t * 22) * 0.55 + 0.35;
        props.officerGroup.position.y = Math.abs(Math.sin(t * 14)) * 0.14;
      } else {
        props.officerArm.rotation.z = Math.sin(t * 3.2) * 0.18;
        props.officerGroup.position.y = 0;
      }
    }
    for (let i = 0; i < props.balloons.length; i++) {
      const b = props.balloons[i];
      b.obj.position.y = b.baseY + Math.sin(t * 2.3 + i * 1.5) * 0.12;
      b.obj.rotation.z = Math.sin(t * 1.7 + i) * 0.08;
    }
    for (let i = 0; i < props.flags.length; i++) {
      props.flags[i].rotation.y = Math.sin(t * 4.2 + i * 1.3) * 0.3;
    }
    for (let i = 0; i < props.trees.length; i++) {
      props.trees[i].rotation.z = Math.sin(t * 1.6 + i * 0.7) * 0.028;
    }
    for (const c of props.clouds) {
      c.group.position.x = c.baseX + Math.sin(t * c.speed * 0.25 + c.phase) * 2.8;
      c.group.position.y += Math.sin(t * 0.8 + c.phase) * 0.002;
    }

    // 5. Soft GLSL puff chimney smoke rising organically from bakery & cottages
    this.chimneySmokeTimer += dt;
    if (this.chimneySmokeTimer >= 0.34 && props.chimneyTops.length > 0) {
      this.chimneySmokeTimer = 0;
      const top =
        props.chimneyTops[Math.floor(Math.random() * props.chimneyTops.length)];
      this.softParticles.spawnAmbientMote(
        top.x + (Math.random() - 0.5) * 0.08,
        top.y,
        top.z + (Math.random() - 0.5) * 0.08,
        0.22 + Math.random() * 0.16,
        0.52 + Math.random() * 0.24,
        -0.08 + (Math.random() - 0.5) * 0.14,
        10.5 + Math.random() * 4.5,
        0xf8fafc,
        2.1 + Math.random() * 0.8,
      );
    }

    // 6. Gentle seasonal drifting motes (raindrops / snowflakes / sakura petals / maple leaves / golden sun pollen)
    this.ambientMoteTimer += dt;
    const themeId = this.sim.config.theme.id;
    const isRain = this.sim.config.weather === 'rain';
    const moteInterval = isRain ? 0.07 : themeId === 'snowy-harbor' ? 0.14 : 0.26;
    if (this.ambientMoteTimer >= moteInterval) {
      this.ambientMoteTimer = 0;
      const mx = (Math.random() - 0.5) * 21.5;
      const mz = (Math.random() - 0.5) * 20.0;
      if (isRain) {
        this.softParticles.spawnAmbientMote(
          mx,
          8.4 + Math.random() * 2.4,
          mz,
          -0.65,
          -6.2 - Math.random() * 1.4,
          0.2,
          3.8 + Math.random() * 1.6,
          0x93c5fd,
          1.45,
        );
      } else if (themeId === 'snowy-harbor') {
        this.softParticles.spawnAmbientMote(
          mx,
          7.5 + Math.random() * 2.5,
          mz,
          0.35 + (Math.random() - 0.5) * 0.25,
          -1.05 - Math.random() * 0.35,
          0.18 + (Math.random() - 0.5) * 0.2,
          5.8 + Math.random() * 3.0,
          0xffffff,
          5.5,
        );
      } else if (themeId === 'sakura-spring') {
        this.softParticles.spawnAmbientMote(
          mx,
          6.8 + Math.random() * 2.2,
          mz,
          0.65 + Math.random() * 0.35,
          -0.75 - Math.random() * 0.25,
          0.25 + (Math.random() - 0.5) * 0.25,
          6.5 + Math.random() * 2.8,
          Math.random() < 0.5 ? 0xffb3cd : 0xffd6e6,
          5.2,
        );
      } else if (themeId === 'autumn-maple') {
        this.softParticles.spawnAmbientMote(
          mx,
          6.8 + Math.random() * 2.2,
          mz,
          0.55 + Math.random() * 0.3,
          -0.85 - Math.random() * 0.28,
          0.2 + (Math.random() - 0.5) * 0.25,
          6.8 + Math.random() * 2.8,
          Math.random() < 0.5 ? 0xf59e0b : 0xea580c,
          5.0,
        );
      } else {
        this.softParticles.spawnAmbientMote(
          mx,
          2.2 + Math.random() * 3.5,
          mz,
          0.28 + (Math.random() - 0.5) * 0.2,
          0.18 + Math.random() * 0.14,
          (Math.random() - 0.5) * 0.18,
          4.5 + Math.random() * 2.4,
          0xfff6c7,
          4.2,
        );
      }
    }
  }

  private updateCamera(dt: number): void {
    const dampAlpha = 1 - Math.exp(-5.5 * dt);

    if (this.sim.phase === 'title') {
      // Gentle architectural turntable orbit around the sunlit diorama
      this.titleOrbitAngle += dt * 0.13;
      const radius = 32.0;
      _camGoalPos.set(
        Math.sin(this.titleOrbitAngle) * radius,
        20.0 + Math.sin(this.elapsedVisualSec * 0.5) * 0.65,
        Math.cos(this.titleOrbitAngle) * radius,
      );
      _camGoalTarget.set(0, -0.35, 0.25);
      this.camera.position.lerp(_camGoalPos, dampAlpha);
      this.controls.target.lerp(_camGoalTarget, dampAlpha);
      const nextZoom = THREE.MathUtils.lerp(this.camera.zoom, 1.04, dampAlpha);
      if (Math.abs(nextZoom - this.camera.zoom) > 0.0005) {
        this.camera.zoom = nextZoom;
        this.camera.updateProjectionMatrix();
      }
      this.camera.lookAt(this.controls.target);
      return;
    }

    if (this.cameraTransitioning) {
      this.camera.position.lerp(this.defaultCamPos, dampAlpha);
      this.controls.target.lerp(this.defaultCamTarget, dampAlpha);
      const nextZoom = THREE.MathUtils.lerp(this.camera.zoom, 1.0, dampAlpha);
      if (Math.abs(nextZoom - this.camera.zoom) > 0.0005) {
        this.camera.zoom = nextZoom;
        this.camera.updateProjectionMatrix();
      }
      if (
        this.camera.position.distanceTo(this.defaultCamPos) < 0.12 &&
        Math.abs(this.camera.zoom - 1.0) < 0.015
      ) {
        this.camera.zoom = 1.0;
        this.camera.updateProjectionMatrix();
        this.cameraTransitioning = false;
      }
    }

    this.controls.update();

    // Decaying trauma^2 camera shake on collisions/timeouts
    if (this.sim.cameraShake > 0.01) {
      const mag = this.sim.cameraShake * this.sim.cameraShake * 0.42;
      this.camera.position.x += (Math.random() - 0.5) * mag;
      this.camera.position.y += (Math.random() - 0.5) * mag;
    }
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.resizeObserver.disconnect();
    this.renderer.domElement.removeEventListener('pointerdown', this.onPointerDown);
    this.renderer.domElement.removeEventListener('pointerup', this.onPointerUp);
    this.renderer.domElement.removeEventListener('pointercancel', this.onPointerCancel);
    this.renderer.domElement.removeEventListener('pointermove', this.onPointerMove);
    this.renderer.domElement.removeEventListener(
      'webglcontextlost',
      this.onContextLost,
    );
    this.animatedProps?.dispose();
    this.softParticles.dispose();
    this.controls.dispose();
    this.textures.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode) {
      this.renderer.domElement.parentNode.removeChild(this.renderer.domElement);
    }
  }
}
