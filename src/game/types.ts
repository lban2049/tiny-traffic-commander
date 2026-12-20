export type GamePhase = 'title' | 'playing' | 'paused' | 'victory' | 'gameover';

export type GameMode = 'campaign' | 'endless';

export type LayoutArchetype =
  | 'sunny-cross'
  | 'clover-cross'
  | 'four-way-square'
  | 'twin-avenue'
  | 'grand-plaza'
  | 'tram-boulevard'
  | 'tri-hub'
  | 'metro-grid';

export type ThemeId =
  | 'morning-meadow'
  | 'sakura-spring'
  | 'autumn-maple'
  | 'snowy-harbor';

export type WeatherKind = 'clear' | 'rain' | 'snow';

export type RuleModifierId =
  | 'school_rush'
  | 'tram_line'
  | 'wet_roads'
  | 'breakdown_hazard'
  | 'vip_convoy'
  | 'tidal_surge'
  | 'express_rush';

export interface RuleModifierSpec {
  id: RuleModifierId;
  nameZh: string;
  shortZh: string;
  descZh: string;
  budgetCost: number;
}

export interface ChapterSpec {
  index: number; // 1..10 (and 11+ infinite master)
  nameZh: string;
  subtitleZh: string;
  startLevel: number;
  endLevel: number;
}

export type BonusGoalKind =
  | 'pedestrians'
  | 'green_wave'
  | 'repairs'
  | 'no_bonk'
  | 'vip';

export interface BonusGoalSpec {
  kind: BonusGoalKind;
  labelZh: string;
  target: number;
}

export type VehicleType = 'hatchback' | 'taxi' | 'bakery' | 'bus' | 'ambulance';

export type TurnSignal = 'none' | 'left' | 'right';

export interface Vec2 {
  x: number;
  z: number;
}

export interface PathSample {
  x: number;
  z: number;
  dx: number;
  dz: number;
  s: number;
}

export interface GateSpec {
  id: string;
  index: number; // 1-based hotkey label [1], [2], ...
  label: string;
  x: number;
  z: number;
  dirX: number; // incoming traffic direction
  dirZ: number;
  initialGreen: boolean;
  intersectionId: string;
}

export interface RouteGateStop {
  gateId: string;
  stopS: number; // distance along route where front bumper stops at red
  clearS: number; // distance along route after clearing intersection
}

export interface RouteSpec {
  id: string;
  entryGateId: string;
  turnSignal: TurnSignal;
  points: PathSample[];
  totalLength: number;
  stops: RouteGateStop[];
  /** Optional rail crossing stop distance along route when level has a tram corridor */
  tramStopS?: number;
}

export interface RoadSegmentSpec {
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  width: number;
  isBridge?: boolean;
}

export interface IntersectionBox {
  id: string;
  x: number;
  z: number;
  halfSize: number;
  labelZh?: string;
}

export interface ThemePalette {
  id: ThemeId;
  nameZh: string;
  nameEn: string;
  skyTop: string;
  skyBottom: string;
  fogHex: number;
  groundHex: number;
  sidewalkHex: number;
  slabTopHex: number;
  slabEarthHex: number;
  waterHex: number;
  waterFoamHex: number;
  foliageHexes: number[];
  buildingHexes: number[];
  roofHexes: number[];
  sunHex: number;
  sunIntensity: number;
  hemiSkyHex: number;
  hemiGroundHex: number;
  isSnowy: boolean;
}

export interface LevelConfig {
  level: number;
  seed: number;
  mode: GameMode;
  chapter: ChapterSpec;
  isBossLevel: boolean;
  difficultyBudget: number;
  titleZh: string;
  titleEn: string;
  modifierZh: string | null;
  rules: RuleModifierSpec[];
  weather: WeatherKind;
  tramZ: number | null;
  tidalAxis: 'ew' | 'ns' | null;
  bonusGoal: BonusGoalSpec;
  archetype: LayoutArchetype;
  theme: ThemePalette;
  targetCars: number;
  maxShields: number;
  baseSpawnInterval: number;
  minSpawnInterval: number;
  rushBurstChance: number;
  speedMultiplier: number;
  patienceMultiplier: number;
  vehicleWeights: Record<VehicleType, number>;
  roads: RoadSegmentSpec[];
  intersections: IntersectionBox[];
  gates: GateSpec[];
  routes: RouteSpec[];
  canalZ: number;
}

export interface TramRuntimeState {
  active: boolean;
  state: 'idle' | 'warning' | 'crossing';
  x: number;
  z: number;
  dir: 1 | -1;
  warningTimer: number;
  speed: number;
}

export interface VehicleState {
  id: number;
  type: VehicleType;
  colorHex: number;
  routeId: string;
  turnSignal: TurnSignal;
  distance: number;
  speed: number;
  maxSpeed: number;
  length: number;
  width: number;
  x: number;
  z: number;
  heading: number;
  patience: number; // 0..1 (1 = happy, 0 = timeout)
  maxPatienceSec: number;
  waitTime: number;
  stopped: boolean;
  boostTimer: number;
  honkCooldown: number;
  bonked: boolean;
  bonkTimer: number;
  bonkOffsetX: number;
  bonkOffsetZ: number;
  bonkSpin: number;
  cleared: boolean;
  passedGateIds: string[];
  wheelSpin: number;
  bouncePhase: number;
  squashY: number;
  pointsValue: number;
  priority: boolean;
  brokenDown: boolean;
  breakdownTimer: number;
  isVip: boolean;
  vipConvoyId: number | null;
  greenWaveAwarded: boolean;
}

export interface CrosswalkSpec {
  id: string;
  gateId: string;
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  midX: number;
  midZ: number;
  isHorizontalRoad: boolean;
}

export interface PedestrianState {
  id: number;
  crosswalkId: string;
  gateId: string;
  coatHex: number;
  hatHex: number;
  startX: number;
  startZ: number;
  endX: number;
  endZ: number;
  x: number;
  z: number;
  heading: number;
  progress: number; // 0 at start curb -> 1 at opposite curb
  speed: number;
  state: 'waiting' | 'crossing' | 'bonked' | 'done';
  patience: number; // 1 -> 0 while waiting on curb
  maxPatienceSec: number;
  impatientAlerted: boolean;
  stridePhase: number;
  bonkTimer: number;
  bonkOffsetX: number;
  bonkOffsetZ: number;
  bonkSpin: number;
}

export type SignalColor = 'green' | 'yellow' | 'red';

export type IntersectionPhase = 'ew' | 'ns' | 'all_red';

export interface IntersectionRuntimeState {
  id: string;
  index: number; // 1-based hotkey [1], [2], ...
  label: string;
  x: number;
  z: number;
  halfSize: number;
  phase: IntersectionPhase;
  targetPhase: IntersectionPhase;
  transitioning: boolean;
  yellowTimer: number;
  ewWaiting: number;
  nsWaiting: number;
  urgentAxis: 'ew' | 'ns' | 'ped' | null;
  pedestrianWaiting: number;
  pedestrianCrossing: number;
  pulseTimer: number;
}

export interface GateRuntimeState {
  id: string;
  index: number;
  label: string;
  intersectionId: string;
  axis: 'ew' | 'ns';
  signal: SignalColor;
  isGreen: boolean;
  pedGreen: boolean;
  waitingCount: number;
  urgentWaiting: boolean;
  pedestrianCrossing: boolean;
  pedestrianWaiting: boolean;
  toggleAnim: number;
  pulseTimer: number;
}

export interface SimEvent {
  type:
    | 'gate_toggle'
    | 'car_cleared'
    | 'car_honk'
    | 'car_boost'
    | 'whistle_boost'
    | 'car_bonk'
    | 'car_breakdown'
    | 'car_repaired'
    | 'green_wave'
    | 'vip_convoy_clear'
    | 'tram_warning'
    | 'tram_pass'
    | 'school_rush'
    | 'wave_announce'
    | 'pedestrian_cleared'
    | 'pedestrian_bonk'
    | 'pedestrian_alert'
    | 'patience_timeout'
    | 'ambulance_spawn'
    | 'rush_hour'
    | 'victory'
    | 'gameover';
  x?: number;
  z?: number;
  value?: number;
  combo?: number;
  gateId?: string;
  text?: string;
}

export interface HudSnapshot {
  phase: GamePhase;
  mode: GameMode;
  level: number;
  chapterIndex: number;
  chapterNameZh: string;
  isBossLevel: boolean;
  titleZh: string;
  themeNameZh: string;
  modifierZh: string | null;
  rules: RuleModifierSpec[];
  weather: WeatherKind;
  waveIndex: number;
  waveTotal: number;
  waveBannerZh: string | null;
  tramState: 'idle' | 'warning' | 'crossing';
  brokenCarsCount: number;
  greenWaveCount: number;
  repairsCount: number;
  vipEscorted: number;
  bonusGoalLabelZh: string;
  bonusGoalProgress: number;
  bonusGoalTarget: number;
  bonusGoalDone: boolean;
  cleared: number;
  targetCars: number;
  score: number;
  bestScore: number;
  combo: number;
  bestCombo: number;
  shields: number;
  maxShields: number;
  elapsedSec: number;
  stars: number;
  isRushHour: boolean;
  activeCars: number;
  ambulanceActive: boolean;
  crossingPedestrians: number;
  waitingPedestrians: number;
  pedestriansGuided: number;
  intersections: IntersectionRuntimeState[];
  gates: GateRuntimeState[];
  failReason: 'crash' | 'jam' | 'pedestrian' | 'tram' | null;
}

export interface SavedProgress {
  highestUnlockedLevel: number;
  bestScoreByLevel: Record<number, number>;
  starsByLevel: Record<number, number>;
  totalCarsGuided: number;
  endlessBestCars: number;
  endlessBestScore: number;
}
