import { createRng, generateLevel } from './levelGenerator';
import {
  CrosswalkSpec,
  GameMode,
  GamePhase,
  GateRuntimeState,
  HudSnapshot,
  IntersectionPhase,
  IntersectionRuntimeState,
  LevelConfig,
  PathSample,
  PedestrianState,
  RouteSpec,
  RuleModifierId,
  SignalColor,
  SimEvent,
  TramRuntimeState,
  VehicleState,
  VehicleType,
} from './types';

const YELLOW_CLEARANCE_SEC = 1.05;

const PED_COAT_PALETTE = [
  0xe85d56, 0x2f7ec4, 0x2ea87a, 0xf28f3b, 0x8b63c9, 0xd94e7f,
];
const PED_HAT_PALETTE = [
  0xffca3a, 0xff595e, 0x38b6ff, 0x52b788, 0xff924c, 0xff758f,
];

interface VehicleBlueprint {
  length: number;
  width: number;
  baseSpeed: number;
  basePatienceSec: number;
  points: number;
  priority: boolean;
  colors: number[];
}

export const VEHICLE_BLUEPRINTS: Record<VehicleType, VehicleBlueprint> = {
  hatchback: {
    length: 1.55,
    width: 0.94,
    baseSpeed: 3.7,
    basePatienceSec: 21,
    points: 100,
    priority: false,
    colors: [0x6fd4b5, 0x79b8f3, 0xff9e8a, 0xc9a7f5, 0xffca6b, 0x85d477],
  },
  taxi: {
    length: 1.62,
    width: 0.96,
    baseSpeed: 4.3,
    basePatienceSec: 18,
    points: 130,
    priority: false,
    colors: [0xffcc3d],
  },
  bakery: {
    length: 1.98,
    width: 1.04,
    baseSpeed: 3.0,
    basePatienceSec: 24,
    points: 160,
    priority: false,
    colors: [0xff7f73, 0x82d6c8, 0xffb36b],
  },
  bus: {
    length: 2.65,
    width: 1.08,
    baseSpeed: 2.65,
    basePatienceSec: 26,
    points: 220,
    priority: false,
    colors: [0x4da8e8, 0x57c294, 0xf29559],
  },
  ambulance: {
    length: 1.95,
    width: 1.02,
    baseSpeed: 4.5,
    basePatienceSec: 15,
    points: 300,
    priority: true,
    colors: [0xfcfcfc],
  },
};

export function sampleRoute(route: RouteSpec, distance: number): PathSample {
  const pts = route.points;
  if (distance <= 0) return pts[0];
  if (distance >= route.totalLength) return pts[pts.length - 1];

  // Binary search on cumulative s
  let lo = 0;
  let hi = pts.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (pts[mid].s <= distance) lo = mid;
    else hi = mid;
  }
  const a = pts[lo];
  const b = pts[hi];
  const span = Math.max(0.0001, b.s - a.s);
  const t = (distance - a.s) / span;
  const dx = a.dx + (b.dx - a.dx) * t;
  const dz = a.dz + (b.dz - a.dz) * t;
  const len = Math.hypot(dx, dz) || 1;
  return {
    x: a.x + (b.x - a.x) * t,
    z: a.z + (b.z - a.z) * t,
    dx: dx / len,
    dz: dz / len,
    s: distance,
  };
}

export class TrafficSimulation {
  public config: LevelConfig;
  public phase: GamePhase = 'title';
  public vehicles: VehicleState[] = [];
  public crosswalks: CrosswalkSpec[] = [];
  public pedestrians: PedestrianState[] = [];
  public intersections: Map<string, IntersectionRuntimeState> = new Map();
  public gates: Map<string, GateRuntimeState> = new Map();
  public routeMap: Map<string, RouteSpec> = new Map();

  public cleared = 0;
  public pedestriansGuided = 0;
  public greenWaveCount = 0;
  public repairsCount = 0;
  public vipEscorted = 0;
  public bonkCount = 0;
  public score = 0;
  public bestScore = 0;
  public combo = 0;
  public bestCombo = 0;
  public shields = 3;
  public elapsedSec = 0;
  public failReason: 'crash' | 'jam' | 'pedestrian' | 'tram' | null = null;
  public isRushHour = false;
  public rushTimer = 0;
  public hitstopTimer = 0;
  public cameraShake = 0;

  public tram: TramRuntimeState = {
    active: false,
    state: 'idle',
    x: -16,
    z: -7.8,
    dir: 1,
    warningTimer: 0,
    speed: 8.4,
  };
  public waveIndex = 1;
  public waveTotal = 3;
  public waveBannerZh: string | null = null;
  private waveBannerTimer = 0;

  private rng: () => number;
  private nextCarId = 1;
  private nextPedId = 1;
  private nextVipConvoyId = 1;
  private vipConvoyTracker: Map<number, { remaining: number; intact: boolean }> = new Map();
  private vipPendingQueue: { routeId: string; convoyId: number; delay: number }[] = [];
  private spawnCooldown = 0.6;
  private pedSpawnCooldown = 3.6;
  private tramCooldown = 8.5;
  private schoolRushCooldown = 11.0;
  private breakdownCooldown = 13.0;
  private vipCooldown = 10.5;
  private demoAutoTimer = 0;
  private demoAxisPhase = 0;
  private pendingEvents: SimEvent[] = [];

  constructor(levelNumber = 1, bestScore = 0, mode: GameMode = 'campaign') {
    this.bestScore = bestScore;
    this.config = generateLevel(levelNumber, mode);
    this.rng = createRng(this.config.seed ^ 0x9e3779b9);
    this.loadLevel(levelNumber, 'title', bestScore, mode);
  }

  public hasRule(id: RuleModifierId): boolean {
    return this.config.rules.some((r) => r.id === id);
  }

  public loadLevel(
    levelNumber: number,
    phase: GamePhase = 'playing',
    bestScore = 0,
    mode: GameMode = 'campaign',
  ): void {
    this.config = generateLevel(levelNumber, mode);
    this.rng = createRng(this.config.seed ^ 0x9e3779b9);
    this.phase = phase;
    this.bestScore = bestScore;
    this.vehicles = [];
    this.pedestrians = [];
    this.intersections.clear();
    this.gates.clear();
    this.routeMap.clear();
    this.vipConvoyTracker.clear();
    this.vipPendingQueue = [];

    const intCount = this.config.intersections.length;
    this.config.intersections.forEach((box, idx) => {
      const label =
        box.labelZh ??
        (intCount === 1
          ? '中心路口'
          : idx === 0
            ? '西侧路口'
            : idx === 1
              ? '东侧路口'
              : `${idx + 1}号路口`);
      const initialPhase: IntersectionPhase = idx % 2 === 0 ? 'ew' : 'ns';
      this.intersections.set(box.id, {
        id: box.id,
        index: idx + 1,
        label,
        x: box.x,
        z: box.z,
        halfSize: box.halfSize,
        phase: initialPhase,
        targetPhase: initialPhase,
        transitioning: false,
        yellowTimer: 0,
        ewWaiting: 0,
        nsWaiting: 0,
        urgentAxis: null,
        pedestrianWaiting: 0,
        pedestrianCrossing: 0,
        pulseTimer: 0,
      });
    });

    for (const g of this.config.gates) {
      const axis: 'ew' | 'ns' = Math.abs(g.dirX) > 0.5 ? 'ew' : 'ns';
      this.gates.set(g.id, {
        id: g.id,
        index: g.index,
        label: g.label,
        intersectionId: g.intersectionId,
        axis,
        signal: 'red',
        isGreen: false,
        pedGreen: true,
        waitingCount: 0,
        urgentWaiting: false,
        pedestrianCrossing: false,
        pedestrianWaiting: false,
        toggleAnim: 0,
        pulseTimer: 0,
      });
    }
    this.syncGateSignalsFromIntersections();

    for (const r of this.config.routes) {
      this.routeMap.set(r.id, r);
    }
    this.crosswalks = this.buildCrosswalks();

    this.cleared = 0;
    this.pedestriansGuided = 0;
    this.greenWaveCount = 0;
    this.repairsCount = 0;
    this.vipEscorted = 0;
    this.bonkCount = 0;
    this.score = 0;
    this.combo = 0;
    this.bestCombo = 0;
    this.shields = this.config.maxShields;
    this.elapsedSec = 0;
    this.failReason = null;
    this.isRushHour = false;
    this.rushTimer = 0;
    this.hitstopTimer = 0;
    this.cameraShake = 0;
    this.nextCarId = 1;
    this.nextPedId = 1;
    this.nextVipConvoyId = 1;
    this.spawnCooldown = 0.45;
    this.pedSpawnCooldown = phase === 'title' ? 1.2 : 3.2;
    this.tramCooldown = phase === 'title' ? 3.5 : 8.5;
    this.schoolRushCooldown = 10.0;
    this.breakdownCooldown = 12.0;
    this.vipCooldown = 9.0;
    this.demoAutoTimer = 2.6;
    this.demoAxisPhase = 0;
    this.pendingEvents = [];

    this.tram = {
      active: this.config.tramZ !== null,
      state: 'idle',
      x: -16,
      z: this.config.tramZ ?? -7.8,
      dir: 1,
      warningTimer: 0,
      speed: 8.4,
    };
    this.waveIndex = 1;
    this.waveTotal =
      this.config.mode === 'endless'
        ? 99
        : this.config.isBossLevel || this.config.targetCars >= 32
          ? 4
          : 3;
    this.waveBannerZh =
      phase === 'playing'
        ? this.config.mode === 'endless'
          ? '无尽值班第 1 波 · 准备疏导车流！'
          : this.config.isBossLevel
            ? `节日大考 · ${this.config.titleZh}！`
            : `第 ${this.config.level} 关 · ${this.config.titleZh}`
        : null;
    this.waveBannerTimer = phase === 'playing' ? 3.0 : 0;

    // Seed welcoming cars & 1 waiting crosswalk pedestrian so players immediately spot zebra-crossing rules
    this.spawnInitialCars();
    this.spawnInitialPedestrian();
  }

  private spawnInitialPedestrian(): void {
    // Prefer an initially-GREEN gate so the first pedestrian waits safely on the curb waving their yellow flag
    const greenCw = this.crosswalks.find((cw) => this.gates.get(cw.gateId)?.isGreen);
    const chosen = greenCw ?? this.crosswalks[0];
    if (chosen) {
      this.spawnPedestrianAtCrosswalk(chosen.id);
    }
  }

  private buildCrosswalks(): CrosswalkSpec[] {
    const result: CrosswalkSpec[] = [];
    for (const gate of this.config.gates) {
      const box = this.config.intersections.find((b) => b.id === gate.intersectionId);
      if (!box) continue;
      const isHorizontalRoad = Math.abs(gate.dirX) > 0.5;
      const curbOffset = 2.18;
      if (isHorizontalRoad) {
        const cwX = box.x - Math.sign(gate.dirX) * (box.halfSize + 0.36);
        result.push({
          id: `cw-${gate.id}`,
          gateId: gate.id,
          x1: cwX,
          z1: box.z - curbOffset,
          x2: cwX,
          z2: box.z + curbOffset,
          midX: cwX,
          midZ: box.z,
          isHorizontalRoad: true,
        });
      } else {
        const cwZ = box.z - Math.sign(gate.dirZ) * (box.halfSize + 0.36);
        result.push({
          id: `cw-${gate.id}`,
          gateId: gate.id,
          x1: box.x - curbOffset,
          z1: cwZ,
          x2: box.x + curbOffset,
          z2: cwZ,
          midX: box.x,
          midZ: cwZ,
          isHorizontalRoad: false,
        });
      }
    }
    return result;
  }

  public spawnPedestrianAtCrosswalk(
    forcedCrosswalkId?: string,
  ): PedestrianState | null {
    if (this.crosswalks.length === 0) return null;
    const candidates = forcedCrosswalkId
      ? this.crosswalks.filter((c) => c.id === forcedCrosswalkId)
      : this.crosswalks.filter((c) => {
          const onThis = this.pedestrians.filter(
            (p) =>
              p.crosswalkId === c.id &&
              p.state !== 'done' &&
              p.state !== 'bonked',
          ).length;
          return onThis < 2;
        });

    if (candidates.length === 0) return null;
    const cw = candidates[Math.floor(this.rng() * candidates.length)];
    const reverse = this.rng() > 0.5;
    const lateralJitter = (this.rng() - 0.5) * 0.34;
    const startX = (reverse ? cw.x2 : cw.x1) + (cw.isHorizontalRoad ? lateralJitter : 0);
    const startZ = (reverse ? cw.z2 : cw.z1) + (cw.isHorizontalRoad ? 0 : lateralJitter);
    const endX = (reverse ? cw.x1 : cw.x2) + (cw.isHorizontalRoad ? lateralJitter : 0);
    const endZ = (reverse ? cw.z1 : cw.z2) + (cw.isHorizontalRoad ? 0 : lateralJitter);

    const ped: PedestrianState = {
      id: this.nextPedId++,
      crosswalkId: cw.id,
      gateId: cw.gateId,
      coatHex: PED_COAT_PALETTE[Math.floor(this.rng() * PED_COAT_PALETTE.length)],
      hatHex: PED_HAT_PALETTE[Math.floor(this.rng() * PED_HAT_PALETTE.length)],
      startX,
      startZ,
      endX,
      endZ,
      x: startX,
      z: startZ,
      heading: Math.atan2(endX - startX, endZ - startZ),
      progress: 0,
      speed: 1.9 + this.rng() * 0.35,
      state: 'waiting',
      patience: 1,
      maxPatienceSec: 15.5 * Math.max(0.75, this.config.patienceMultiplier),
      impatientAlerted: false,
      stridePhase: this.rng() * Math.PI * 2,
      bonkTimer: 0,
      bonkOffsetX: 0,
      bonkOffsetZ: 0,
      bonkSpin: 0,
    };

    this.pedestrians.push(ped);
    return ped;
  }

  private spawnInitialCars(): void {
    const routes = this.config.routes;
    if (routes.length === 0) return;
    this.spawnVehicleOnRoute(routes[0].id, 6.4, 'hatchback');
    this.spawnVehicleOnRoute(routes[0].id, 2.1, 'bakery');
    if (routes.length > 1) {
      this.spawnVehicleOnRoute(routes[1].id, 4.6, 'taxi');
    }
  }

  public drainEvents(): SimEvent[] {
    if (this.pendingEvents.length === 0) return [];
    const copy = this.pendingEvents;
    this.pendingEvents = [];
    return copy;
  }

  private syncGateSignalsFromIntersections(): void {
    for (const gate of this.gates.values()) {
      const inter = this.intersections.get(gate.intersectionId);
      if (!inter) continue;
      let signal: SignalColor = 'red';
      if (inter.transitioning) {
        signal = inter.phase === gate.axis ? 'yellow' : 'red';
      } else {
        signal = inter.phase === gate.axis ? 'green' : 'red';
      }
      gate.signal = signal;
      gate.isGreen = signal === 'green';
      gate.pedGreen = signal === 'red';
    }
  }

  /**
   * Real intersection phase toggle:
   * - EW <-> NS smoothly transitions via a 1.05s YELLOW clearance phase!
   * - Clicking again during YELLOW immediately cuts yellow short to enter the target phase (responsive risk/reward).
   * - From all_red (pedestrian walk phase), switches directly to whichever axis has more waiting cars.
   */
  public toggleIntersectionPhase(intersectionId: string): boolean {
    if (this.phase !== 'playing') return false;
    const inter = this.intersections.get(intersectionId);
    if (!inter) return false;

    if (inter.transitioning) {
      // Player double-tapped during yellow -> immediately finish switching!
      inter.phase = inter.targetPhase;
      inter.transitioning = false;
      inter.yellowTimer = 0;
    } else if (inter.phase === 'all_red') {
      inter.phase = inter.nsWaiting > inter.ewWaiting ? 'ns' : 'ew';
      inter.targetPhase = inter.phase;
      inter.transitioning = false;
      inter.yellowTimer = 0;
    } else {
      inter.targetPhase = inter.phase === 'ew' ? 'ns' : 'ew';
      inter.transitioning = true;
      inter.yellowTimer = YELLOW_CLEARANCE_SEC;
    }

    inter.pulseTimer = 0.35;
    this.syncGateSignalsFromIntersections();
    this.pendingEvents.push({
      type: 'gate_toggle',
      gateId: intersectionId,
      x: inter.x,
      z: inter.z,
      value: inter.phase === 'all_red' ? 0 : 1,
    });
    return true;
  }

  public toggleIntersectionByIndex(index1Based: number): boolean {
    for (const inter of this.intersections.values()) {
      if (inter.index === index1Based) {
        return this.toggleIntersectionPhase(inter.id);
      }
    }
    return false;
  }

  /** Switch a single intersection into All-Red Pedestrian Walk Phase (or back to traffic if already all_red). */
  public toggleIntersectionWalkPhase(intersectionId: string): boolean {
    if (this.phase !== 'playing') return false;
    const inter = this.intersections.get(intersectionId);
    if (!inter) return false;

    if (inter.phase === 'all_red' && !inter.transitioning) {
      inter.phase = inter.nsWaiting > inter.ewWaiting ? 'ns' : 'ew';
      inter.targetPhase = inter.phase;
      inter.transitioning = false;
      inter.yellowTimer = 0;
    } else {
      inter.phase = 'all_red';
      inter.targetPhase = 'all_red';
      inter.transitioning = false;
      inter.yellowTimer = 0;
    }
    inter.pulseTimer = 0.35;
    this.syncGateSignalsFromIntersections();
    this.pendingEvents.push({
      type: 'gate_toggle',
      gateId: intersectionId,
      x: inter.x,
      z: inter.z,
      value: inter.phase === 'all_red' ? 0 : 1,
    });
    return true;
  }

  /** Backwards-compatible helper: clicking a specific signal pole toggles its parent intersection phase. */
  public toggleGate(gateId: string): boolean {
    const gate = this.gates.get(gateId);
    if (!gate) return false;
    return this.toggleIntersectionPhase(gate.intersectionId);
  }

  public toggleGateByIndex(index1Based: number): boolean {
    return this.toggleIntersectionByIndex(index1Based);
  }

  /** Spacebar: immediate All-Red Pedestrian Walk Phase across every intersection! */
  public setAllGatesRed(): boolean {
    if (this.phase !== 'playing') return false;
    let changed = false;
    for (const inter of this.intersections.values()) {
      if (inter.phase !== 'all_red' || inter.transitioning) {
        inter.phase = 'all_red';
        inter.targetPhase = 'all_red';
        inter.transitioning = false;
        inter.yellowTimer = 0;
        inter.pulseTimer = 0.35;
        changed = true;
      }
    }
    if (changed) {
      this.syncGateSignalsFromIntersections();
      this.pendingEvents.push({ type: 'gate_toggle', value: 0 });
    }
    return changed;
  }

  public boostVehicle(carId: number): boolean {
    if (this.phase !== 'playing') return false;
    const car = this.vehicles.find((v) => v.id === carId);
    if (!car || car.bonked || car.cleared) return false;

    // 1. Clicking a broken-down smoking car immediately repairs & accelerates it for +120 bonus!
    if (car.brokenDown) {
      car.brokenDown = false;
      car.breakdownTimer = 0;
      car.boostTimer = 1.6;
      car.squashY = 1.26;
      car.patience = Math.min(1, car.patience + 0.35);
      this.repairsCount += 1;
      this.score += 120;
      if (this.score > this.bestScore) this.bestScore = this.score;
      this.setWaveBanner('故障车抢修完成 +120！', 2.2);
      this.pendingEvents.push({
        type: 'car_repaired',
        x: car.x,
        z: car.z,
        value: 120,
      });
      return true;
    }

    // 2. Otherwise blow the Traffic Whistle: boosts this car AND up to 2 cars right behind it in the same lane!
    car.boostTimer = 1.6;
    car.squashY = 1.22;
    car.patience = Math.min(1, car.patience + 0.16);

    let extraBoosted = 0;
    for (const other of this.vehicles) {
      if (
        other.id !== car.id &&
        !other.bonked &&
        !other.cleared &&
        !other.brokenDown &&
        other.routeId === car.routeId &&
        other.distance < car.distance &&
        car.distance - other.distance < 6.5 &&
        extraBoosted < 2
      ) {
        other.boostTimer = 1.35;
        other.squashY = 1.15;
        other.patience = Math.min(1, other.patience + 0.1);
        extraBoosted++;
      }
    }

    this.pendingEvents.push({
      type: 'whistle_boost',
      x: car.x,
      z: car.z,
    });
    return true;
  }

  public setWaveBanner(text: string, duration = 2.8): void {
    this.waveBannerZh = text;
    this.waveBannerTimer = duration;
  }

  public spawnVehicleOnRoute(
    routeId: string,
    initialDistance = 0.4,
    forcedType?: VehicleType,
    vipOptions?: { isVip: boolean; convoyId: number },
  ): VehicleState | null {
    const route = this.routeMap.get(routeId);
    if (!route) return null;

    // Ensure spawn area on same entry lane is clear so cars never overlap at entry
    for (const other of this.vehicles) {
      if (other.bonked || other.cleared) continue;
      const otherRoute = this.routeMap.get(other.routeId);
      if (otherRoute && otherRoute.entryGateId === route.entryGateId) {
        if (other.distance < initialDistance + 2.8) return null;
      }
    }

    const type = forcedType ?? this.pickVehicleType();
    const bp = VEHICLE_BLUEPRINTS[type];
    const colorHex = vipOptions?.isVip
      ? 0xffcf40
      : bp.colors[Math.floor(this.rng() * bp.colors.length)];
    const sample = sampleRoute(route, initialDistance);
    const maxPatienceSec = bp.basePatienceSec * this.config.patienceMultiplier;

    const car: VehicleState = {
      id: this.nextCarId++,
      type,
      colorHex,
      routeId,
      turnSignal: route.turnSignal,
      distance: initialDistance,
      speed: bp.baseSpeed * this.config.speedMultiplier * 0.75,
      maxSpeed: bp.baseSpeed * this.config.speedMultiplier,
      length: bp.length,
      width: bp.width,
      x: sample.x,
      z: sample.z,
      heading: Math.atan2(sample.dx, sample.dz),
      patience: 1,
      maxPatienceSec,
      waitTime: 0,
      stopped: false,
      boostTimer: 0,
      honkCooldown: 0,
      bonked: false,
      bonkTimer: 0,
      bonkOffsetX: 0,
      bonkOffsetZ: 0,
      bonkSpin: 0,
      cleared: false,
      passedGateIds: [],
      wheelSpin: 0,
      bouncePhase: this.rng() * Math.PI * 2,
      squashY: 1,
      pointsValue: vipOptions?.isVip ? bp.points + 80 : bp.points,
      priority: bp.priority || Boolean(vipOptions?.isVip),
      brokenDown: false,
      breakdownTimer: 0,
      isVip: Boolean(vipOptions?.isVip),
      vipConvoyId: vipOptions?.convoyId ?? null,
      greenWaveAwarded: false,
    };

    this.vehicles.push(car);
    if (type === 'ambulance' && this.phase === 'playing') {
      this.pendingEvents.push({
        type: 'ambulance_spawn',
        x: car.x,
        z: car.z,
      });
    }
    return car;
  }

  /** Trigger a cute 3-child yellow-cap School Rush crossing squad at one crosswalk. */
  public triggerSchoolRushSquad(forcedCrosswalkId?: string): number {
    if (this.crosswalks.length === 0) return 0;
    const cw = forcedCrosswalkId
      ? this.crosswalks.find((c) => c.id === forcedCrosswalkId) ?? this.crosswalks[0]
      : this.crosswalks[Math.floor(this.rng() * this.crosswalks.length)];
    let spawned = 0;
    const forward = this.rng() > 0.5;
    for (let k = 0; k < 3; k++) {
      const sx = forward ? cw.x1 : cw.x2;
      const sz = forward ? cw.z1 : cw.z2;
      const ex = forward ? cw.x2 : cw.x1;
      const ez = forward ? cw.z2 : cw.z1;
      const dx = ex - sx;
      const dz = ez - sz;
      // Stagger slightly along the sidewalk so the 3 yellow-cap kids stand side-by-side neatly
      const perpX = cw.isHorizontalRoad ? (k - 1) * 0.42 : 0;
      const perpZ = cw.isHorizontalRoad ? 0 : (k - 1) * 0.42;
      const ped: PedestrianState = {
        id: this.nextPedId++,
        crosswalkId: cw.id,
        gateId: cw.gateId,
        coatHex: [0xf59e0b, 0x3b82f6, 0xef4444][k % 3],
        hatHex: 0xffd13b, // Iconic yellow school safety cap!
        startX: sx + perpX,
        startZ: sz + perpZ,
        endX: ex + perpX,
        endZ: ez + perpZ,
        x: sx + perpX,
        z: sz + perpZ,
        heading: Math.atan2(dx, dz),
        progress: 0,
        speed: 1.48 + k * 0.08,
        state: 'waiting',
        patience: 1,
        maxPatienceSec: 16.5 * this.config.patienceMultiplier,
        impatientAlerted: false,
        stridePhase: this.rng() * Math.PI * 2,
        bonkTimer: 0,
        bonkOffsetX: 0,
        bonkOffsetZ: 0,
        bonkSpin: 0,
      };
      this.pedestrians.push(ped);
      spawned++;
    }
    if (this.phase === 'playing') {
      this.setWaveBanner('放学时间！小黄帽同学排队过斑马线', 3.0);
      this.pendingEvents.push({ type: 'school_rush', x: cw.midX, z: cw.midZ });
    }
    return spawned;
  }

  /** Cause an eligible cruising vehicle on an approach lane to break down until clicked. */
  public triggerRandomBreakdown(): VehicleState | null {
    const candidates = this.vehicles.filter(
      (v) =>
        !v.bonked &&
        !v.cleared &&
        !v.brokenDown &&
        !v.priority &&
        !v.isVip &&
        v.distance > 2.0 &&
        v.distance < 11.0,
    );
    if (candidates.length === 0) return null;
    const car = candidates[Math.floor(this.rng() * candidates.length)];
    car.brokenDown = true;
    car.breakdownTimer = 0;
    car.speed = 0;
    car.squashY = 0.86;
    if (this.phase === 'playing') {
      this.setWaveBanner('车辆抛锚堵路！点击冒烟小车立即抢修', 3.4);
      this.pendingEvents.push({ type: 'car_breakdown', x: car.x, z: car.z });
    }
    return car;
  }

  /** Launch a 3-car Golden VIP Convoy along a route. */
  public triggerVipConvoy(forcedRouteId?: string): number {
    const route = forcedRouteId
      ? this.routeMap.get(forcedRouteId)
      : this.config.routes[Math.floor(this.rng() * this.config.routes.length)];
    if (!route) return 0;
    const convoyId = this.nextVipConvoyId++;
    this.vipConvoyTracker.set(convoyId, { remaining: 3, intact: true });
    this.vipPendingQueue.push(
      { routeId: route.id, convoyId, delay: 0.05 },
      { routeId: route.id, convoyId, delay: 1.05 },
      { routeId: route.id, convoyId, delay: 2.05 },
    );
    if (this.phase === 'playing') {
      this.setWaveBanner('金色 VIP 车队进城！安全护送可回复安全心', 3.4);
    }
    return convoyId;
  }

  /** Trigger the Vintage Streetcar immediately (also callable in unit tests). */
  public triggerTramPass(dir: 1 | -1 = 1): void {
    if (!this.tram.active) return;
    this.tram.state = 'warning';
    this.tram.dir = dir;
    this.tram.x = dir === 1 ? -15.5 : 15.5;
    this.tram.warningTimer = 3.2;
    if (this.phase === 'playing') {
      this.setWaveBanner('叮当！复古有轨电车即将进站，注意清空北侧铁轨', 3.2);
      this.pendingEvents.push({ type: 'tram_warning', x: 0, z: this.tram.z });
    }
  }

  private pickVehicleType(): VehicleType {
    const weights = this.config.vehicleWeights;
    const entries = Object.entries(weights) as [VehicleType, number][];
    let total = 0;
    for (const [, w] of entries) total += w;
    let roll = this.rng() * total;
    for (const [type, w] of entries) {
      roll -= w;
      if (roll <= 0) return type;
    }
    return 'hatchback';
  }

  public step(rawDt: number): void {
    const dt = Math.min(Math.max(rawDt, 0), 0.05);

    // Visual-only timers tick even during hitstop
    if (this.cameraShake > 0) {
      this.cameraShake = Math.max(0, this.cameraShake - dt * 2.8);
    }

    if (this.phase === 'paused' || this.phase === 'victory' || this.phase === 'gameover') {
      return;
    }

    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      return;
    }

    const isDemo = this.phase === 'title';
    if (!isDemo) {
      this.elapsedSec += dt;
    }

    // Advance intersection yellow-clearance timers & reset per-frame wait counters
    for (const inter of this.intersections.values()) {
      if (inter.pulseTimer > 0) inter.pulseTimer = Math.max(0, inter.pulseTimer - dt);
      if (inter.transitioning) {
        inter.yellowTimer -= dt;
        if (inter.yellowTimer <= 0) {
          inter.phase = inter.targetPhase;
          inter.transitioning = false;
          inter.yellowTimer = 0;
        }
      }
      inter.ewWaiting = 0;
      inter.nsWaiting = 0;
      inter.urgentAxis = null;
      inter.pedestrianWaiting = 0;
      inter.pedestrianCrossing = 0;
    }

    // In title screen, run polite autopilot intersection phases so the diorama looks bustling & crash-free
    if (isDemo) {
      this.stepDemoAutopilot(dt);
    }

    this.syncGateSignalsFromIntersections();

    for (const gate of this.gates.values()) {
      const target = gate.isGreen ? 1 : 0;
      gate.toggleAnim += (target - gate.toggleAnim) * (1 - Math.exp(-14 * dt));
      if (gate.pulseTimer > 0) gate.pulseTimer = Math.max(0, gate.pulseTimer - dt);
      gate.waitingCount = 0;
      gate.urgentWaiting = false;
      gate.pedestrianCrossing = false;
      gate.pedestrianWaiting = false;
    }

    // Rush hour waves (in playing mode)
    // Wave Director, Banner Timer, VIP Queue, Tramway, School Rush & Breakdown Directors
    if (this.waveBannerTimer > 0) {
      this.waveBannerTimer = Math.max(0, this.waveBannerTimer - dt);
      if (this.waveBannerTimer <= 0) this.waveBannerZh = null;
    }
    if (!isDemo) {
      this.stepWaveDirector(dt);
      this.stepRuleEvents(dt);
    }
    this.stepTram(dt, isDemo);

    // Rush hour waves (in playing mode)
    if (!isDemo && this.config.rushBurstChance > 0) {
      if (this.rushTimer > 0) {
        this.rushTimer -= dt;
        if (this.rushTimer <= 0) this.isRushHour = false;
      } else if (this.elapsedSec > 10 && this.rng() < dt * this.config.rushBurstChance * 0.12) {
        this.isRushHour = true;
        this.rushTimer = 7.5;
        this.setWaveBanner(
          this.config.tidalAxis === 'ew'
            ? '东向潮汐高峰来袭！拉长东西绿灯'
            : this.config.tidalAxis === 'ns'
              ? '南北干道潮汐高峰来袭！'
              : '车流高峰来袭！注意路口衔接',
          3.0,
        );
        this.pendingEvents.push({ type: 'rush_hour' });
      }
    }

    // Spawn logic (supports tidal axis bias & Endless Shift smooth ramp)
    this.spawnCooldown -= dt;
    const activeCount = this.vehicles.filter((v) => !v.bonked && !v.cleared).length;
    const maxConcurrent = isDemo ? 7 : Math.min(22, 8 + this.config.gates.length * 2);
    if (this.spawnCooldown <= 0 && activeCount < maxConcurrent) {
      const route = this.pickSpawnRoute();
      if (route) {
        this.spawnVehicleOnRoute(route.id, 0.2);
      }
      const progress =
        this.config.mode === 'endless'
          ? Math.min(1, (this.waveIndex - 1) / 10)
          : Math.min(1, this.cleared / Math.max(1, this.config.targetCars));
      let interval =
        this.config.baseSpawnInterval -
        (this.config.baseSpawnInterval - this.config.minSpawnInterval) * progress;
      if (this.isRushHour) interval *= 0.72;
      if (isDemo) interval = 1.9;
      this.spawnCooldown = interval * (0.78 + this.rng() * 0.44);
    }

    const isWet = this.hasRule('wet_roads') || this.config.weather === 'rain';
    const brakeRate = isWet ? 6.4 : 13.5;

    // Update vehicles
    for (const car of this.vehicles) {
      car.bouncePhase += dt * (car.stopped ? 5.2 : 11.5);
      car.squashY += (1 - car.squashY) * (1 - Math.exp(-10 * dt));
      if (car.boostTimer > 0) car.boostTimer = Math.max(0, car.boostTimer - dt);
      if (car.honkCooldown > 0) car.honkCooldown = Math.max(0, car.honkCooldown - dt);

      if (car.bonked) {
        car.bonkTimer += dt;
        car.bonkSpin += dt * 4.5;
        continue;
      }

      const route = this.routeMap.get(car.routeId);
      if (!route) continue;

      if (car.brokenDown) {
        car.breakdownTimer += dt;
        car.speed = Math.max(0, car.speed - dt * 10);
        car.stopped = true;
        // Broken cars patiently wait for the player's click-to-repair (slower patience decay)
        if (!isDemo) {
          car.patience = Math.max(0.15, car.patience - (dt / car.maxPatienceSec) * 0.25);
        }
        continue;
      }

      const desiredSpeed = this.computeDesiredSpeed(car, route);
      const accel = desiredSpeed < car.speed ? brakeRate : car.boostTimer > 0 ? 12.2 : 6.8;
      car.speed += (desiredSpeed - car.speed) * (1 - Math.exp(-accel * dt));
      if (car.speed < 0.06 && desiredSpeed < 0.08) car.speed = 0;

      const prevStopped = car.stopped;
      car.stopped = car.speed < 0.15;
      if (!prevStopped && car.stopped) {
        car.squashY = 0.88;
      } else if (prevStopped && !car.stopped) {
        car.squashY = 1.12;
      }

      car.distance += car.speed * dt;
      car.wheelSpin += car.speed * dt * 2.6;

      const sample = sampleRoute(route, car.distance);
      car.x = sample.x;
      car.z = sample.z;
      car.heading = Math.atan2(sample.dx, sample.dz);

      // Update gate waiting counts, passed gates & Green Wave combo!
      for (const stop of route.stops) {
        if (car.distance > stop.clearS && !car.passedGateIds.includes(stop.gateId)) {
          car.passedGateIds.push(stop.gateId);
          // Multi-intersection Green Wave reward: passed 2+ intersections non-stop!
          if (
            !isDemo &&
            !car.greenWaveAwarded &&
            car.passedGateIds.length >= 2 &&
            car.waitTime < 0.35
          ) {
            car.greenWaveAwarded = true;
            this.greenWaveCount += 1;
            this.combo += 2;
            if (this.combo > this.bestCombo) this.bestCombo = this.combo;
            this.score += 150;
            if (this.score > this.bestScore) this.bestScore = this.score;
            this.setWaveBanner('绿波畅行！连过双路口 +150', 2.0);
            this.pendingEvents.push({
              type: 'green_wave',
              x: car.x,
              z: car.z,
              value: 150,
              combo: this.combo,
            });
          }
        }
        const gateState = this.gates.get(stop.gateId);
        if (
          gateState &&
          car.stopped &&
          car.distance < stop.stopS + 0.5 &&
          car.distance > stop.stopS - 7.5
        ) {
          gateState.waitingCount++;
          const inter = this.intersections.get(gateState.intersectionId);
          if (inter) {
            if (gateState.axis === 'ew') inter.ewWaiting++;
            else inter.nsWaiting++;
          }
          if (car.patience < 0.35 || car.priority) {
            gateState.urgentWaiting = true;
            if (inter) inter.urgentAxis = gateState.axis;
          }
        }
      }

      if (!isDemo) {
        if (car.stopped) {
          car.waitTime += dt;
          car.patience = Math.max(0, car.patience - dt / car.maxPatienceSec);
          if (car.patience < 0.45 && car.honkCooldown <= 0) {
            car.honkCooldown = 3.2 + this.rng() * 1.8;
            car.squashY = 1.16;
            this.pendingEvents.push({ type: 'car_honk', x: car.x, z: car.z });
          }
          if (car.patience <= 0) {
            this.handlePatienceTimeout(car);
          }
        } else {
          car.patience = Math.min(1, car.patience + dt * 0.08);
        }
      }

      // Check exit completion
      if (car.distance >= route.totalLength - 0.1) {
        car.cleared = true;
        if (!isDemo && this.phase === 'playing') {
          this.handleCarCleared(car);
        }
      }
    }

    // Update interactive crosswalk pedestrians
    this.stepPedestrians(dt, isDemo);

    // Check cross-traffic, tram-crossing & car-pedestrian collisions
    if (!isDemo && this.phase === 'playing') {
      this.checkCollisions();
      if (this.phase === 'playing') {
        this.checkTramCollisions();
      }
      if (this.phase === 'playing') {
        this.checkPedestrianCollisions();
      }
    }

    // Prune cleared or finished-bonk vehicles & pedestrians
    this.vehicles = this.vehicles.filter(
      (v) => !v.cleared && !(v.bonked && v.bonkTimer >= 1.05),
    );
    this.pedestrians = this.pedestrians.filter(
      (p) => p.state !== 'done' && !(p.state === 'bonked' && p.bonkTimer >= 1.15),
    );
  }

  private pickSpawnRoute(): RouteSpec | null {
    if (this.config.routes.length === 0) return null;
    if (this.isRushHour && this.config.tidalAxis) {
      const wantHorizontal = this.config.tidalAxis === 'ew';
      const preferred = this.config.routes.filter((r) => {
        const g = this.gates.get(r.entryGateId);
        return g ? (wantHorizontal ? g.axis === 'ew' : g.axis === 'ns') : false;
      });
      if (preferred.length > 0 && this.rng() < 0.72) {
        return preferred[Math.floor(this.rng() * preferred.length)];
      }
    }
    return this.config.routes[Math.floor(this.rng() * this.config.routes.length)];
  }

  private stepWaveDirector(dt: number): void {
    // Process queued VIP convoy vehicles
    if (this.vipPendingQueue.length > 0) {
      for (const item of this.vipPendingQueue) {
        item.delay -= dt;
      }
      const ready = this.vipPendingQueue.filter((item) => item.delay <= 0);
      this.vipPendingQueue = this.vipPendingQueue.filter((item) => item.delay > 0);
      for (const item of ready) {
        const spawned = this.spawnVehicleOnRoute(item.routeId, 0.2, 'hatchback', {
          isVip: true,
          convoyId: item.convoyId,
        });
        if (!spawned) {
          // Retry briefly if entry lane is momentarily occupied
          this.vipPendingQueue.push({ ...item, delay: 0.65 });
        }
      }
    }

    if (this.config.mode === 'endless') {
      const nextWave = 1 + Math.floor(this.cleared / 12);
      if (nextWave > this.waveIndex) {
        this.waveIndex = nextWave;
        if (this.waveIndex % 2 === 1 && this.shields < this.config.maxShields) {
          this.shields += 1;
          this.setWaveBanner(`无尽第 ${this.waveIndex} 波 · 奖励回复 +1 安全心！`, 3.2);
        } else {
          this.setWaveBanner(`无尽第 ${this.waveIndex} 波 · 车流节奏升级！`, 2.8);
        }
        this.pendingEvents.push({ type: 'wave_announce', value: this.waveIndex });
      }
      return;
    }

    const ratio = this.cleared / Math.max(1, this.config.targetCars);
    const targetWave = Math.min(
      this.waveTotal,
      1 + Math.floor(ratio * this.waveTotal),
    );
    if (targetWave > this.waveIndex) {
      this.waveIndex = targetWave;
      const isFinal = this.waveIndex === this.waveTotal;
      this.setWaveBanner(
        isFinal
          ? `最终波 (${this.waveIndex}/${this.waveTotal}) · 全城畅通冲刺！`
          : `第 ${this.waveIndex}/${this.waveTotal} 波 · 车流高峰来袭`,
        2.8,
      );
      if (isFinal) {
        this.isRushHour = true;
        this.rushTimer = 6.0;
      }
      this.pendingEvents.push({ type: 'wave_announce', value: this.waveIndex });
    }
  }

  private stepRuleEvents(dt: number): void {
    // 1. School Rush crossing squads
    if (this.hasRule('school_rush')) {
      this.schoolRushCooldown -= dt;
      if (this.schoolRushCooldown <= 0) {
        this.triggerSchoolRushSquad();
        this.schoolRushCooldown = 16 + this.rng() * 6;
      }
    }

    // 2. Breakdown car hazard (click to repair!)
    if (this.hasRule('breakdown_hazard')) {
      const existingBroken = this.vehicles.some((v) => v.brokenDown && !v.bonked);
      if (!existingBroken) {
        this.breakdownCooldown -= dt;
        if (this.breakdownCooldown <= 0) {
          const hit = this.triggerRandomBreakdown();
          this.breakdownCooldown = hit ? 17 + this.rng() * 6 : 3.0;
        }
      }
    }

    // 3. Golden VIP Convoy
    if (this.hasRule('vip_convoy')) {
      this.vipCooldown -= dt;
      if (this.vipCooldown <= 0 && this.vipPendingQueue.length === 0) {
        this.triggerVipConvoy();
        this.vipCooldown = 22 + this.rng() * 7;
      }
    }
  }

  private stepTram(dt: number, isDemo: boolean): void {
    if (!this.tram.active) return;

    if (this.tram.state === 'idle') {
      this.tramCooldown -= dt;
      if (this.tramCooldown <= 0) {
        const dir: 1 | -1 = this.rng() < 0.5 ? 1 : -1;
        this.triggerTramPass(dir);
      }
      return;
    }

    if (this.tram.state === 'warning') {
      this.tram.warningTimer -= dt;
      if (this.tram.warningTimer <= 0) {
        this.tram.state = 'crossing';
        if (!isDemo) {
          this.pendingEvents.push({ type: 'tram_pass', x: this.tram.x, z: this.tram.z });
        }
      }
      return;
    }

    if (this.tram.state === 'crossing') {
      this.tram.x += this.tram.dir * this.tram.speed * dt;
      if (
        (this.tram.dir === 1 && this.tram.x > 16.0) ||
        (this.tram.dir === -1 && this.tram.x < -16.0)
      ) {
        this.tram.state = 'idle';
        this.tramCooldown = isDemo ? 7.0 : Math.max(10.5, 16.5 - this.config.level * 0.05);
      }
    }
  }

  private checkTramCollisions(): void {
    if (!this.tram.active || this.tram.state !== 'crossing') return;
    for (const car of this.vehicles) {
      if (car.bonked || car.cleared) continue;
      if (
        Math.abs(car.z - this.tram.z) < 1.15 &&
        Math.abs(car.x - this.tram.x) < 2.25
      ) {
        car.bonked = true;
        car.bonkTimer = 0;
        car.bonkOffsetX = this.tram.dir * 0.9;
        car.bonkOffsetZ = 0.65;
        car.squashY = 1.32;
        this.markVipDamaged(car);
        this.bonkCount += 1;
        this.combo = 0;
        this.shields = Math.max(0, this.shields - 1);
        this.hitstopTimer = 0.06;
        this.cameraShake = 0.9;
        this.pendingEvents.push({ type: 'car_bonk', x: car.x, z: car.z });
        if (this.shields <= 0) {
          this.failReason = 'tram';
          this.phase = 'gameover';
          this.pendingEvents.push({ type: 'gameover' });
        }
        return;
      }
    }
  }

  private markVipDamaged(car: VehicleState): void {
    if (car.vipConvoyId !== null) {
      const tracker = this.vipConvoyTracker.get(car.vipConvoyId);
      if (tracker) tracker.intact = false;
    }
  }

  private isAnyCarNearCrosswalk(cw: CrosswalkSpec, radius: number): boolean {
    const rSq = radius * radius;
    for (const car of this.vehicles) {
      if (car.bonked || car.cleared) continue;
      const dx = car.x - cw.midX;
      const dz = car.z - cw.midZ;
      if (dx * dx + dz * dz < rSq) return true;
    }
    return false;
  }

  private stepPedestrians(dt: number, isDemo: boolean): void {
    // Spawn crosswalk pedestrians periodically
    this.pedSpawnCooldown -= dt;
    const activePeds = this.pedestrians.filter(
      (p) => p.state === 'waiting' || p.state === 'crossing',
    ).length;
    const maxPeds = isDemo
      ? 2
      : Math.min(5, 2 + Math.floor(this.config.level / 2));

    if (this.pedSpawnCooldown <= 0 && activePeds < maxPeds) {
      this.spawnPedestrianAtCrosswalk();
      const baseGap = isDemo
        ? 4.5
        : Math.max(3.6, 6.8 - this.config.level * 0.28);
      this.pedSpawnCooldown = baseGap * (0.78 + this.rng() * 0.44);
    }

    for (const ped of this.pedestrians) {
      if (ped.state === 'done') continue;

      if (ped.state === 'bonked') {
        ped.bonkTimer += dt;
        ped.bonkSpin += dt * 7.5;
        continue;
      }

      const gate = this.gates.get(ped.gateId);
      const cw = this.crosswalks.find((c) => c.id === ped.crosswalkId);
      if (!gate || !cw) continue;

      const inter = this.intersections.get(gate.intersectionId);

      if (ped.state === 'waiting') {
        gate.pedestrianWaiting = true;
        if (inter) inter.pedestrianWaiting++;
        ped.stridePhase += dt * 4.2;

        // Safe to step onto the zebra crosswalk when pedestrian signal is GREEN (road signal is RED) and no car is mid-crosswalk
        const safeToStep =
          gate.pedGreen && !this.isAnyCarNearCrosswalk(cw, 2.25);

        if (!isDemo && !gate.pedGreen) {
          ped.patience = Math.max(0, ped.patience - dt / ped.maxPatienceSec);
          if (ped.patience < 0.35 && !ped.impatientAlerted) {
            ped.impatientAlerted = true;
            if (inter && !inter.urgentAxis) inter.urgentAxis = 'ped';
            this.pendingEvents.push({
              type: 'pedestrian_alert',
              x: ped.x,
              z: ped.z,
              gateId: ped.gateId,
            });
          }
        }

        if (safeToStep || (!isDemo && ped.patience <= 0)) {
          ped.state = 'crossing';
          if (ped.patience <= 0) {
            this.pendingEvents.push({
              type: 'pedestrian_alert',
              x: ped.x,
              z: ped.z,
              gateId: ped.gateId,
            });
          }
        }
        continue;
      }

      if (ped.state === 'crossing') {
        gate.pedestrianCrossing = true;
        if (inter) inter.pedestrianCrossing++;
        const span = Math.max(
          1,
          Math.hypot(ped.endX - ped.startX, ped.endZ - ped.startZ),
        );
        ped.progress = Math.min(1, ped.progress + (ped.speed / span) * dt);
        ped.x = ped.startX + (ped.endX - ped.startX) * ped.progress;
        ped.z = ped.startZ + (ped.endZ - ped.startZ) * ped.progress;
        ped.stridePhase += dt * (9.5 + ped.speed * 2.2);

        if (ped.progress >= 1) {
          ped.state = 'done';
          if (!isDemo && this.phase === 'playing') {
            this.pedestriansGuided += 1;
            const bonus = 50;
            this.score += bonus;
            if (this.score > this.bestScore) this.bestScore = this.score;
            this.pendingEvents.push({
              type: 'pedestrian_cleared',
              x: ped.x,
              z: ped.z,
              value: bonus,
            });
          }
        }
      }
    }
  }

  private stepDemoAutopilot(dt: number): void {
    this.demoAutoTimer -= dt;
    if (this.demoAutoTimer <= 0) {
      this.demoAxisPhase = (this.demoAxisPhase + 1) % 3;
      // Cycle smoothly: EW -> (yellow) -> NS -> All-Red Pedestrian Walk -> EW
      for (const inter of this.intersections.values()) {
        if (this.demoAxisPhase === 0) {
          inter.phase = 'ew';
          inter.targetPhase = 'ew';
          inter.transitioning = false;
        } else if (this.demoAxisPhase === 1) {
          inter.targetPhase = 'ns';
          inter.transitioning = true;
          inter.yellowTimer = YELLOW_CLEARANCE_SEC;
        } else {
          inter.phase = 'all_red';
          inter.targetPhase = 'all_red';
          inter.transitioning = false;
        }
      }
      this.demoAutoTimer = this.demoAxisPhase === 2 ? 2.1 : 3.8;
    }
  }

  private computeDesiredSpeed(car: VehicleState, route: RouteSpec): number {
    let targetSpeed = car.maxSpeed * (car.boostTimer > 0 ? 1.48 : 1.0);
    const frontS = car.distance + car.length * 0.5;
    const isWet = this.hasRule('wet_roads') || this.config.weather === 'rain';
    const yellowCommitDist = isWet ? 1.45 : 0.72;

    // 0. Respect active Vintage Streetcar rail crossing flashers (stop behind rails if not yet committed)
    if (
      this.tram.active &&
      this.tram.state !== 'idle' &&
      route.tramStopS !== undefined
    ) {
      const distToRail = route.tramStopS - frontS;
      if (distToRail > -0.2 && distToRail < 4.2) {
        if (distToRail <= 0.2) return 0;
        targetSpeed = Math.min(targetSpeed, car.maxSpeed * ((distToRail - 0.15) / 4.0));
      }
    }

    // 1. Respect real 3-color traffic signals (GREEN = go, RED = stop, YELLOW = stop if safe else clear)
    for (const stop of route.stops) {
      const gate = this.gates.get(stop.gateId);
      if (!gate || gate.signal === 'green') continue;

      const distToLine = stop.stopS - frontS;
      if (gate.signal === 'yellow') {
        // Real yellow-light behavior: wet roads increase commitment distance; impatient taxis rush yellow!
        const taxiRushesYellow =
          car.type === 'taxi' &&
          car.patience < (this.hasRule('express_rush') ? 0.85 : 0.72);
        if (distToLine <= yellowCommitDist || taxiRushesYellow) {
          continue;
        }
      }

      // Only stop if front bumper hasn't already crossed the stop line
      if (distToLine > -0.25 && distToLine < 3.8) {
        if (distToLine <= 0.18) {
          return 0;
        }
        const factor = Math.max(0, (distToLine - 0.15) / 3.6);
        targetSpeed = Math.min(targetSpeed, car.maxSpeed * factor);
      }
    }

    // 2. Respect cars ahead in the same lane or sharing a nearby path heading
    const headingX = Math.sin(car.heading);
    const headingZ = Math.cos(car.heading);

    for (const other of this.vehicles) {
      if (other.id === car.id || other.cleared || other.bonked) continue;

      // Fast check on same route
      if (other.routeId === car.routeId) {
        const gap =
          other.distance - other.length * 0.5 - (car.distance + car.length * 0.5);
        if (gap > -0.3 && gap < 3.4) {
          const safeGap = 0.52;
          if (gap <= safeGap) return 0;
          const factor = Math.max(0, (gap - safeGap) / (3.4 - safeGap));
          targetSpeed = Math.min(targetSpeed, car.maxSpeed * factor);
        }
        continue;
      }

      // Check cars merging onto the same lane heading directly in front
      const dx = other.x - car.x;
      const dz = other.z - car.z;
      const distSq = dx * dx + dz * dz;
      if (distSq > 22) continue;

      const forward = dx * headingX + dz * headingZ;
      if (forward <= 0.1) continue;
      const lateral = Math.abs(-dx * headingZ + dz * headingX);
      if (lateral > 0.78) continue;

      const otherHeadingX = Math.sin(other.heading);
      const otherHeadingZ = Math.cos(other.heading);
      const align = headingX * otherHeadingX + headingZ * otherHeadingZ;
      if (align < 0.72) continue;

      const gap = forward - car.length * 0.5 - other.length * 0.5;
      const safeGap = 0.55;
      if (gap <= safeGap) return 0;
      if (gap < 3.2) {
        const factor = Math.max(0, (gap - safeGap) / (3.2 - safeGap));
        targetSpeed = Math.min(targetSpeed, car.maxSpeed * factor);
      }
    }

    // 3. In Title Demo mode ONLY, cars politely yield to crossing pedestrians so the attract screen stays tranquil
    if (this.phase === 'title') {
      for (const ped of this.pedestrians) {
        if (ped.state !== 'crossing') continue;
        const dx = ped.x - car.x;
        const dz = ped.z - car.z;
        const forward = dx * headingX + dz * headingZ;
        if (forward <= 0 || forward > 3.6) continue;
        const lateral = Math.abs(-dx * headingZ + dz * headingX);
        if (lateral > 1.35) continue;
        const gap = forward - car.length * 0.5 - 0.45;
        if (gap <= 0.35) return 0;
        targetSpeed = Math.min(targetSpeed, car.maxSpeed * Math.max(0, gap / 2.8));
      }
    }

    return targetSpeed;
  }

  private checkCollisions(): void {
    const active = this.vehicles.filter((v) => !v.bonked && !v.cleared);
    for (let i = 0; i < active.length; i++) {
      const a = active[i];
      for (let j = i + 1; j < active.length; j++) {
        const b = active[j];
        if (a.routeId === b.routeId) continue;

        // Broadphase distance check
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const maxReach = (a.length + b.length) * 0.5 + 0.4;
        if (dx * dx + dz * dz > maxReach * maxReach) continue;

        // Only count as collision if vehicles are actually overlapping in 2D (2-circle capsule approximation)
        if (this.vehiclesOverlap(a, b)) {
          this.triggerCollision(a, b);
          return;
        }
      }
    }
  }

  private vehiclesOverlap(a: VehicleState, b: VehicleState): boolean {
    const radA = a.width * 0.43;
    const radB = b.width * 0.43;
    const minDistSq = (radA + radB) * (radA + radB);

    const aOff = Math.max(0, a.length * 0.5 - radA);
    const bOff = Math.max(0, b.length * 0.5 - radB);
    const ax = Math.sin(a.heading);
    const az = Math.cos(a.heading);
    const bx = Math.sin(b.heading);
    const bz = Math.cos(b.heading);

    const aCenters = [
      { x: a.x + ax * aOff * 0.7, z: a.z + az * aOff * 0.7 },
      { x: a.x - ax * aOff * 0.7, z: a.z - az * aOff * 0.7 },
    ];
    const bCenters = [
      { x: b.x + bx * bOff * 0.7, z: b.z + bz * bOff * 0.7 },
      { x: b.x - bx * bOff * 0.7, z: b.z - bz * bOff * 0.7 },
    ];

    for (const ca of aCenters) {
      for (const cb of bCenters) {
        const dx = ca.x - cb.x;
        const dz = ca.z - cb.z;
        if (dx * dx + dz * dz < minDistSq) return true;
      }
    }
    return false;
  }

  private triggerCollision(a: VehicleState, b: VehicleState): void {
    a.bonked = true;
    b.bonked = true;
    a.bonkTimer = 0;
    b.bonkTimer = 0;

    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len = Math.hypot(dx, dz) || 1;
    a.bonkOffsetX = -(dx / len) * 0.45;
    a.bonkOffsetZ = -(dz / len) * 0.45;
    b.bonkOffsetX = (dx / len) * 0.45;
    b.bonkOffsetZ = (dz / len) * 0.45;
    a.squashY = 1.3;
    b.squashY = 1.3;

    this.markVipDamaged(a);
    this.markVipDamaged(b);
    this.bonkCount += 1;
    this.combo = 0;
    this.shields = Math.max(0, this.shields - 1);
    this.hitstopTimer = 0.055;
    this.cameraShake = 0.85;

    this.pendingEvents.push({
      type: 'car_bonk',
      x: (a.x + b.x) * 0.5,
      z: (a.z + b.z) * 0.5,
    });

    if (this.shields <= 0) {
      this.failReason = 'crash';
      this.phase = 'gameover';
      this.pendingEvents.push({ type: 'gameover' });
    }
  }

  private checkPedestrianCollisions(): void {
    const activeCars = this.vehicles.filter(
      (v) => !v.bonked && !v.cleared && v.speed > 0.28,
    );
    if (activeCars.length === 0) return;

    for (const ped of this.pedestrians) {
      if (ped.state !== 'crossing') continue;
      if (ped.progress < 0.14 || ped.progress > 0.86) continue;

      for (const car of activeCars) {
        if (this.vehicleHitsPedestrian(car, ped)) {
          this.triggerPedestrianCollision(car, ped);
          return;
        }
      }
    }
  }

  private vehicleHitsPedestrian(
    car: VehicleState,
    ped: PedestrianState,
  ): boolean {
    const carRad = car.width * 0.45;
    const pedRad = 0.36;
    const minDistSq = (carRad + pedRad) * (carRad + pedRad);

    const off = Math.max(0, car.length * 0.5 - carRad);
    const hx = Math.sin(car.heading);
    const hz = Math.cos(car.heading);

    const c1x = car.x + hx * off * 0.72;
    const c1z = car.z + hz * off * 0.72;
    const c2x = car.x - hx * off * 0.72;
    const c2z = car.z - hz * off * 0.72;

    const d1 = (ped.x - c1x) * (ped.x - c1x) + (ped.z - c1z) * (ped.z - c1z);
    if (d1 < minDistSq) return true;
    const d2 = (ped.x - c2x) * (ped.x - c2x) + (ped.z - c2z) * (ped.z - c2z);
    return d2 < minDistSq;
  }

  private triggerPedestrianCollision(
    car: VehicleState,
    ped: PedestrianState,
  ): void {
    ped.state = 'bonked';
    ped.bonkTimer = 0;
    car.bonked = true;
    car.bonkTimer = 0;
    car.squashY = 1.28;

    const dx = ped.x - car.x;
    const dz = ped.z - car.z;
    const len = Math.hypot(dx, dz) || 1;
    ped.bonkOffsetX = (dx / len) * 0.85;
    ped.bonkOffsetZ = (dz / len) * 0.85;
    car.bonkOffsetX = -(dx / len) * 0.35;
    car.bonkOffsetZ = -(dz / len) * 0.35;

    this.markVipDamaged(car);
    this.bonkCount += 1;
    this.combo = 0;
    this.shields = Math.max(0, this.shields - 1);
    this.hitstopTimer = 0.06;
    this.cameraShake = 0.88;

    this.pendingEvents.push({
      type: 'pedestrian_bonk',
      x: ped.x,
      z: ped.z,
      gateId: ped.gateId,
    });

    if (this.shields <= 0) {
      this.failReason = 'pedestrian';
      this.phase = 'gameover';
      this.pendingEvents.push({ type: 'gameover' });
    }
  }

  private handlePatienceTimeout(car: VehicleState): void {
    this.combo = 0;
    this.shields = Math.max(0, this.shields - 1);
    this.cameraShake = 0.55;
    car.patience = 0.6;
    car.squashY = 1.25;
    this.pendingEvents.push({
      type: 'patience_timeout',
      x: car.x,
      z: car.z,
    });

    if (this.shields <= 0) {
      this.failReason = 'jam';
      this.phase = 'gameover';
      this.pendingEvents.push({ type: 'gameover' });
    }
  }

  private handleCarCleared(car: VehicleState): void {
    this.cleared += 1;
    if (car.patience >= 0.45) {
      this.combo += 1;
      if (this.combo > this.bestCombo) this.bestCombo = this.combo;
    } else {
      this.combo = 1;
    }

    const comboMult = 1 + Math.min(1.5, (this.combo - 1) * 0.15);
    const moodBonus = car.patience > 0.75 ? 1.2 : 1.0;
    const earned = Math.round(car.pointsValue * comboMult * moodBonus);
    this.score += earned;
    if (this.score > this.bestScore) this.bestScore = this.score;

    // Check VIP convoy completion
    if (car.vipConvoyId !== null) {
      const tracker = this.vipConvoyTracker.get(car.vipConvoyId);
      if (tracker) {
        tracker.remaining -= 1;
        if (tracker.remaining <= 0) {
          this.vipConvoyTracker.delete(car.vipConvoyId);
          if (tracker.intact) {
            this.vipEscorted += 1;
            this.score += 300;
            if (this.score > this.bestScore) this.bestScore = this.score;
            if (this.shields < this.config.maxShields) {
              this.shields += 1;
            }
            this.setWaveBanner('VIP 车队安全护送 +300 · 安全心 +1！', 3.0);
            this.pendingEvents.push({
              type: 'vip_convoy_clear',
              x: car.x,
              z: car.z,
              value: 300,
            });
          }
        }
      }
    }

    this.pendingEvents.push({
      type: 'car_cleared',
      x: car.x,
      z: car.z,
      value: earned,
      combo: this.combo,
    });

    if (this.config.mode === 'campaign' && this.cleared >= this.config.targetCars) {
      if (this.getBonusGoalProgress().done) {
        this.score += 250;
        if (this.score > this.bestScore) this.bestScore = this.score;
      }
      this.phase = 'victory';
      this.pendingEvents.push({ type: 'victory' });
    }
  }

  public getBonusGoalProgress(): { progress: number; target: number; done: boolean } {
    const goal = this.config.bonusGoal;
    switch (goal.kind) {
      case 'pedestrians':
        return {
          progress: this.pedestriansGuided,
          target: goal.target,
          done: this.pedestriansGuided >= goal.target,
        };
      case 'green_wave':
        return {
          progress: this.greenWaveCount,
          target: goal.target,
          done: this.greenWaveCount >= goal.target,
        };
      case 'repairs':
        return {
          progress: this.repairsCount,
          target: goal.target,
          done: this.repairsCount >= goal.target,
        };
      case 'vip':
        return {
          progress: this.vipEscorted,
          target: goal.target,
          done: this.vipEscorted >= goal.target,
        };
      case 'no_bonk':
        return {
          progress: this.bonkCount === 0 ? 1 : 0,
          target: 1,
          done: this.bonkCount === 0,
        };
    }
  }

  public computeStars(): number {
    if (this.phase !== 'victory') return 0;
    const bonusDone = this.getBonusGoalProgress().done;
    if (this.shields >= this.config.maxShields && (this.bestCombo >= 4 || bonusDone)) return 3;
    if (this.shields >= 2 || bonusDone) return 2;
    return 1;
  }

  public getHudSnapshot(): HudSnapshot {
    const intersectionsArr: IntersectionRuntimeState[] = [];
    for (const inter of this.intersections.values()) {
      intersectionsArr.push({ ...inter });
    }
    const gatesArr: GateRuntimeState[] = [];
    for (const spec of this.config.gates) {
      const g = this.gates.get(spec.id);
      if (g) gatesArr.push({ ...g });
    }
    const ambulanceActive = this.vehicles.some(
      (v) => v.type === 'ambulance' && !v.bonked && !v.cleared,
    );
    const brokenCarsCount = this.vehicles.filter(
      (v) => v.brokenDown && !v.bonked && !v.cleared,
    ).length;
    const crossingPedestrians = this.pedestrians.filter(
      (p) => p.state === 'crossing',
    ).length;
    const waitingPedestrians = this.pedestrians.filter(
      (p) => p.state === 'waiting',
    ).length;
    const bonus = this.getBonusGoalProgress();

    return {
      phase: this.phase,
      mode: this.config.mode,
      level: this.config.level,
      chapterIndex: this.config.chapter.index,
      chapterNameZh: this.config.chapter.nameZh,
      isBossLevel: this.config.isBossLevel,
      titleZh: this.config.titleZh,
      themeNameZh: this.config.theme.nameZh,
      modifierZh: this.config.modifierZh,
      rules: this.config.rules,
      weather: this.config.weather,
      waveIndex: this.waveIndex,
      waveTotal: this.waveTotal,
      waveBannerZh: this.waveBannerZh,
      tramState: this.tram.state,
      brokenCarsCount,
      greenWaveCount: this.greenWaveCount,
      repairsCount: this.repairsCount,
      vipEscorted: this.vipEscorted,
      bonusGoalLabelZh: this.config.bonusGoal.labelZh,
      bonusGoalProgress: bonus.progress,
      bonusGoalTarget: bonus.target,
      bonusGoalDone: bonus.done,
      cleared: this.cleared,
      targetCars: this.config.targetCars,
      score: Math.round(this.score),
      bestScore: Math.round(this.bestScore),
      combo: this.combo,
      bestCombo: this.bestCombo,
      shields: this.shields,
      maxShields: this.config.maxShields,
      elapsedSec: Math.round(this.elapsedSec),
      stars: this.computeStars(),
      isRushHour: this.isRushHour,
      activeCars: this.vehicles.filter((v) => !v.cleared && !v.bonked).length,
      ambulanceActive,
      crossingPedestrians,
      waitingPedestrians,
      pedestriansGuided: this.pedestriansGuided,
      intersections: intersectionsArr,
      gates: gatesArr,
      failReason: this.failReason,
    };
  }
}
