import {
  BonusGoalSpec,
  ChapterSpec,
  GateSpec,
  IntersectionBox,
  LayoutArchetype,
  LevelConfig,
  PathSample,
  RoadSegmentSpec,
  RouteGateStop,
  RouteSpec,
  RuleModifierId,
  RuleModifierSpec,
  ThemeId,
  ThemePalette,
  TurnSignal,
  Vec2,
  VehicleType,
} from './types';

/** Mulberry32 deterministic seeded PRNG so every infinite level is reproducible. */
export function createRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const THEMES: Record<ThemeId, ThemePalette> = {
  'morning-meadow': {
    id: 'morning-meadow',
    nameZh: '晨曦微风小镇',
    nameEn: 'Morning Meadow',
    skyTop: '#cde8fc',
    skyBottom: '#eef6fd',
    fogHex: 0xdff0fc,
    groundHex: 0x76c468,
    sidewalkHex: 0xefe7d6,
    slabTopHex: 0x62b255,
    slabEarthHex: 0xb57c50,
    waterHex: 0x1caad8,
    waterFoamHex: 0x9ef0ff,
    foliageHexes: [0x3ea65b, 0x56bd66, 0x2f8f53, 0x72cc66],
    buildingHexes: [0xfff3db, 0xffe0c2, 0xd8eff7, 0xffe2e8],
    roofHexes: [0xe65345, 0xf29f29, 0x3592d4, 0x3ca374],
    sunHex: 0xfff3d4,
    sunIntensity: 1.25,
    hemiSkyHex: 0xbde2ff,
    hemiGroundHex: 0x739c5e,
    isSnowy: false,
  },
  'sakura-spring': {
    id: 'sakura-spring',
    nameZh: '樱花漫步街区',
    nameEn: 'Sakura Spring',
    skyTop: '#dde2fa',
    skyBottom: '#fcedf3',
    fogHex: 0xf0e6f3,
    groundHex: 0x82c478,
    sidewalkHex: 0xf5e8ec,
    slabTopHex: 0x6eb065,
    slabEarthHex: 0xb07f65,
    waterHex: 0x2cb4dc,
    waterFoamHex: 0xc2f2ff,
    foliageHexes: [0xff96ba, 0xff7da9, 0xffbdd4, 0x5db86b],
    buildingHexes: [0xfff5f0, 0xffe8ee, 0xe4f1fa, 0xfff0cc],
    roofHexes: [0xe35678, 0x4295d6, 0xeb8d44, 0x6282ba],
    sunHex: 0xffeadd,
    sunIntensity: 1.22,
    hemiSkyHex: 0xf2d3eb,
    hemiGroundHex: 0x8ea878,
    isSnowy: false,
  },
  'autumn-maple': {
    id: 'autumn-maple',
    nameZh: '暖秋枫叶街角',
    nameEn: 'Golden Maple',
    skyTop: '#d4e8f8',
    skyBottom: '#fae8d4',
    fogHex: 0xf0e3d4,
    groundHex: 0xb0b85c,
    sidewalkHex: 0xefe1c8,
    slabTopHex: 0x99a24b,
    slabEarthHex: 0x9e6642,
    waterHex: 0x2598b8,
    waterFoamHex: 0xaee9f5,
    foliageHexes: [0xe66e2c, 0xf0a024, 0xc9472e, 0x72a34c],
    buildingHexes: [0xfff0d6, 0xf2d8ba, 0xdfebe2, 0xfadcc4],
    roofHexes: [0xc94932, 0x2c7896, 0xd48b26, 0x48784c],
    sunHex: 0xffe0b2,
    sunIntensity: 1.3,
    hemiSkyHex: 0xffd9b0,
    hemiGroundHex: 0x8a724d,
    isSnowy: false,
  },
  'snowy-harbor': {
    id: 'snowy-harbor',
    nameZh: '雪绒海湾小镇',
    nameEn: 'Snowy Harbor',
    skyTop: '#c9e3fa',
    skyBottom: '#edf6fd',
    fogHex: 0xdfeefb,
    groundHex: 0xeaf2fa,
    sidewalkHex: 0xd5e5f2,
    slabTopHex: 0xc5dcf0,
    slabEarthHex: 0x4b779e,
    waterHex: 0x1aa8de,
    waterFoamHex: 0xc8f6ff,
    foliageHexes: [0x358776, 0x45a18d, 0xcbe4f5, 0x296e62],
    buildingHexes: [0xffffff, 0xfcf0df, 0xe0effa, 0xffe2dc],
    roofHexes: [0xde4535, 0xeb9624, 0x2674b8, 0xd6583e],
    sunHex: 0xfff5e3,
    sunIntensity: 1.25,
    hemiSkyHex: 0xb8e0ff,
    hemiGroundHex: 0x6f99bf,
    isSnowy: true,
  },
};

const THEME_ORDER: ThemeId[] = [
  'morning-meadow',
  'snowy-harbor',
  'sakura-spring',
  'autumn-maple',
];

const CANAL_Z = 8.9;
const ROAD_HALF_WIDTH = 1.65;
const LANE_OFFSET = 0.72; // right-hand traffic lane offset from road centerline

/** Build a smooth arc-length parameterized polyline with rounded corner fillets. */
function buildRouteSamples(waypoints: Vec2[], filletRadius = 1.45): {
  points: PathSample[];
  totalLength: number;
} {
  const dense: Vec2[] = [];
  if (waypoints.length <= 2) {
    const a = waypoints[0];
    const b = waypoints[waypoints.length - 1];
    const dist = Math.hypot(b.x - a.x, b.z - a.z);
    const steps = Math.max(8, Math.ceil(dist * 3));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      dense.push({
        x: a.x + (b.x - a.x) * t,
        z: a.z + (b.z - a.z) * t,
      });
    }
  } else {
    dense.push(waypoints[0]);
    for (let i = 1; i < waypoints.length - 1; i++) {
      const prev = waypoints[i - 1];
      const curr = waypoints[i];
      const next = waypoints[i + 1];

      const v1x = curr.x - prev.x;
      const v1z = curr.z - prev.z;
      const l1 = Math.hypot(v1x, v1z);
      const v2x = next.x - curr.x;
      const v2z = next.z - curr.z;
      const l2 = Math.hypot(v2x, v2z);

      const r = Math.min(filletRadius, l1 * 0.42, l2 * 0.42);
      const pStart: Vec2 = {
        x: curr.x - (v1x / l1) * r,
        z: curr.z - (v1z / l1) * r,
      };
      const pEnd: Vec2 = {
        x: curr.x + (v2x / l2) * r,
        z: curr.z + (v2z / l2) * r,
      };

      // Straight segment up to fillet start
      const last = dense[dense.length - 1];
      const segDist = Math.hypot(pStart.x - last.x, pStart.z - last.z);
      const straightSteps = Math.max(2, Math.ceil(segDist * 2.5));
      for (let s = 1; s <= straightSteps; s++) {
        const t = s / straightSteps;
        dense.push({
          x: last.x + (pStart.x - last.x) * t,
          z: last.z + (pStart.z - last.z) * t,
        });
      }

      // Quadratic Bezier corner fillet
      const arcSteps = 10;
      for (let s = 1; s <= arcSteps; s++) {
        const t = s / arcSteps;
        const omt = 1 - t;
        dense.push({
          x: omt * omt * pStart.x + 2 * omt * t * curr.x + t * t * pEnd.x,
          z: omt * omt * pStart.z + 2 * omt * t * curr.z + t * t * pEnd.z,
        });
      }
    }
    const last = dense[dense.length - 1];
    const finalPt = waypoints[waypoints.length - 1];
    const remDist = Math.hypot(finalPt.x - last.x, finalPt.z - last.z);
    const remSteps = Math.max(2, Math.ceil(remDist * 2.5));
    for (let s = 1; s <= remSteps; s++) {
      const t = s / remSteps;
      dense.push({
        x: last.x + (finalPt.x - last.x) * t,
        z: last.z + (finalPt.z - last.z) * t,
      });
    }
  }

  const samples: PathSample[] = [];
  let accumS = 0;
  for (let i = 0; i < dense.length; i++) {
    const p = dense[i];
    if (i > 0) {
      accumS += Math.hypot(p.x - dense[i - 1].x, p.z - dense[i - 1].z);
    }
    const prev = dense[Math.max(0, i - 1)];
    const next = dense[Math.min(dense.length - 1, i + 1)];
    let dx = next.x - prev.x;
    let dz = next.z - prev.z;
    const len = Math.hypot(dx, dz) || 1;
    dx /= len;
    dz /= len;
    samples.push({ x: p.x, z: p.z, dx, dz, s: accumS });
  }

  return { points: samples, totalLength: accumS };
}

/** Find the arc-length distance `s` on a route closest to a gate stop point aligned with gate direction. */
function findStopS(
  samples: PathSample[],
  gate: GateSpec,
): { stopS: number; clearS: number } | null {
  let bestDist = Infinity;
  let bestS = -1;
  for (const pt of samples) {
    const align = pt.dx * gate.dirX + pt.dz * gate.dirZ;
    if (align < 0.7) continue;
    const d = Math.hypot(pt.x - gate.x, pt.z - gate.z);
    if (d < bestDist) {
      bestDist = d;
      bestS = pt.s;
    }
  }
  if (bestDist > 1.2 || bestS < 0) return null;
  return { stopS: bestS, clearS: bestS + 4.3 };
}

function makeRoute(
  id: string,
  entryGateId: string,
  turnSignal: TurnSignal,
  waypoints: Vec2[],
  gates: GateSpec[],
): RouteSpec {
  const { points, totalLength } = buildRouteSamples(waypoints);
  const stops: RouteGateStop[] = [];
  for (const gate of gates) {
    const found = findStopS(points, gate);
    if (found) {
      stops.push({
        gateId: gate.id,
        stopS: found.stopS,
        clearS: found.clearS,
      });
    }
  }
  stops.sort((a, b) => a.stopS - b.stopS);
  return {
    id,
    entryGateId,
    turnSignal,
    points,
    totalLength,
    stops,
  };
}

function buildLayoutGeometry(
  archetype: LayoutArchetype,
  allowTurns: boolean,
): {
  roads: RoadSegmentSpec[];
  intersections: IntersectionBox[];
  gates: GateSpec[];
  routes: RouteSpec[];
} {
  const EDGE_X = 11.4;
  const EDGE_NORTH = -11.4;
  const EDGE_SOUTH = 11.4;
  const CENTER_Z = -0.8;

  if (archetype === 'sunny-cross') {
    const cx = 0;
    const cz = CENTER_Z;
    const roads: RoadSegmentSpec[] = [
      { x1: -EDGE_X, z1: cz, x2: EDGE_X, z2: cz, width: ROAD_HALF_WIDTH * 2 },
      { x1: cx, z1: EDGE_NORTH, x2: cx, z2: 7.4, width: ROAD_HALF_WIDTH * 2 },
      { x1: cx, z1: 7.4, x2: cx, z2: EDGE_SOUTH, width: ROAD_HALF_WIDTH * 2, isBridge: true },
    ];
    const intersections: IntersectionBox[] = [
      { id: 'int-c', x: cx, z: cz, halfSize: ROAD_HALF_WIDTH + 0.25 },
    ];
    const gates: GateSpec[] = [
      {
        id: 'g-west',
        index: 1,
        label: '西路口',
        x: cx - 2.35,
        z: cz + LANE_OFFSET,
        dirX: 1,
        dirZ: 0,
        initialGreen: true,
        intersectionId: 'int-c',
      },
      {
        id: 'g-north',
        index: 2,
        label: '北路口',
        x: cx - LANE_OFFSET,
        z: cz - 2.35,
        dirX: 0,
        dirZ: 1,
        initialGreen: false,
        intersectionId: 'int-c',
      },
    ];
    const routes: RouteSpec[] = [
      makeRoute(
        'r-w-e',
        'g-west',
        'none',
        [
          { x: -EDGE_X, z: cz + LANE_OFFSET },
          { x: EDGE_X, z: cz + LANE_OFFSET },
        ],
        gates,
      ),
      makeRoute(
        'r-n-s',
        'g-north',
        'none',
        [
          { x: cx - LANE_OFFSET, z: EDGE_NORTH },
          { x: cx - LANE_OFFSET, z: EDGE_SOUTH },
        ],
        gates,
      ),
    ];
    return { roads, intersections, gates, routes };
  }

  if (archetype === 'clover-cross') {
    const cx = 0;
    const cz = CENTER_Z;
    const roads: RoadSegmentSpec[] = [
      { x1: -EDGE_X, z1: cz, x2: EDGE_X, z2: cz, width: ROAD_HALF_WIDTH * 2 },
      { x1: cx, z1: EDGE_NORTH, x2: cx, z2: 7.4, width: ROAD_HALF_WIDTH * 2 },
      { x1: cx, z1: 7.4, x2: cx, z2: EDGE_SOUTH, width: ROAD_HALF_WIDTH * 2, isBridge: true },
    ];
    const intersections: IntersectionBox[] = [
      { id: 'int-c', x: cx, z: cz, halfSize: ROAD_HALF_WIDTH + 0.25 },
    ];
    const gates: GateSpec[] = [
      {
        id: 'g-west',
        index: 1,
        label: '西街',
        x: cx - 2.35,
        z: cz + LANE_OFFSET,
        dirX: 1,
        dirZ: 0,
        initialGreen: true,
        intersectionId: 'int-c',
      },
      {
        id: 'g-north',
        index: 2,
        label: '北街',
        x: cx - LANE_OFFSET,
        z: cz - 2.35,
        dirX: 0,
        dirZ: 1,
        initialGreen: false,
        intersectionId: 'int-c',
      },
      {
        id: 'g-east',
        index: 3,
        label: '东街',
        x: cx + 2.35,
        z: cz - LANE_OFFSET,
        dirX: -1,
        dirZ: 0,
        initialGreen: true,
        intersectionId: 'int-c',
      },
    ];

    const routes: RouteSpec[] = [
      makeRoute(
        'r-w-e',
        'g-west',
        'none',
        [
          { x: -EDGE_X, z: cz + LANE_OFFSET },
          { x: EDGE_X, z: cz + LANE_OFFSET },
        ],
        gates,
      ),
      makeRoute(
        'r-e-w',
        'g-east',
        'none',
        [
          { x: EDGE_X, z: cz - LANE_OFFSET },
          { x: -EDGE_X, z: cz - LANE_OFFSET },
        ],
        gates,
      ),
      makeRoute(
        'r-n-s',
        'g-north',
        'none',
        [
          { x: cx - LANE_OFFSET, z: EDGE_NORTH },
          { x: cx - LANE_OFFSET, z: EDGE_SOUTH },
        ],
        gates,
      ),
    ];

    if (allowTurns) {
      routes.push(
        makeRoute(
          'r-n-e',
          'g-north',
          'left',
          [
            { x: cx - LANE_OFFSET, z: EDGE_NORTH },
            { x: cx - LANE_OFFSET, z: cz + LANE_OFFSET },
            { x: EDGE_X, z: cz + LANE_OFFSET },
          ],
          gates,
        ),
        makeRoute(
          'r-w-s',
          'g-west',
          'right',
          [
            { x: -EDGE_X, z: cz + LANE_OFFSET },
            { x: cx - LANE_OFFSET, z: cz + LANE_OFFSET },
            { x: cx - LANE_OFFSET, z: EDGE_SOUTH },
          ],
          gates,
        ),
      );
    }

    return { roads, intersections, gates, routes };
  }

  if (archetype === 'four-way-square') {
    const cx = 0;
    const cz = CENTER_Z;
    const roads: RoadSegmentSpec[] = [
      { x1: -EDGE_X, z1: cz, x2: EDGE_X, z2: cz, width: ROAD_HALF_WIDTH * 2 },
      { x1: cx, z1: EDGE_NORTH, x2: cx, z2: 7.4, width: ROAD_HALF_WIDTH * 2 },
      { x1: cx, z1: 7.4, x2: cx, z2: EDGE_SOUTH, width: ROAD_HALF_WIDTH * 2, isBridge: true },
    ];
    const intersections: IntersectionBox[] = [
      { id: 'int-c', x: cx, z: cz, halfSize: ROAD_HALF_WIDTH + 0.25 },
    ];
    const gates: GateSpec[] = [
      {
        id: 'g-west',
        index: 1,
        label: '西街',
        x: cx - 2.35,
        z: cz + LANE_OFFSET,
        dirX: 1,
        dirZ: 0,
        initialGreen: true,
        intersectionId: 'int-c',
      },
      {
        id: 'g-east',
        index: 2,
        label: '东街',
        x: cx + 2.35,
        z: cz - LANE_OFFSET,
        dirX: -1,
        dirZ: 0,
        initialGreen: true,
        intersectionId: 'int-c',
      },
      {
        id: 'g-north',
        index: 3,
        label: '北街',
        x: cx - LANE_OFFSET,
        z: cz - 2.35,
        dirX: 0,
        dirZ: 1,
        initialGreen: false,
        intersectionId: 'int-c',
      },
      {
        id: 'g-south',
        index: 4,
        label: '南桥',
        x: cx + LANE_OFFSET,
        z: cz + 2.35,
        dirX: 0,
        dirZ: -1,
        initialGreen: false,
        intersectionId: 'int-c',
      },
    ];

    const routes: RouteSpec[] = [
      makeRoute(
        'r-w-e',
        'g-west',
        'none',
        [
          { x: -EDGE_X, z: cz + LANE_OFFSET },
          { x: EDGE_X, z: cz + LANE_OFFSET },
        ],
        gates,
      ),
      makeRoute(
        'r-e-w',
        'g-east',
        'none',
        [
          { x: EDGE_X, z: cz - LANE_OFFSET },
          { x: -EDGE_X, z: cz - LANE_OFFSET },
        ],
        gates,
      ),
      makeRoute(
        'r-n-s',
        'g-north',
        'none',
        [
          { x: cx - LANE_OFFSET, z: EDGE_NORTH },
          { x: cx - LANE_OFFSET, z: EDGE_SOUTH },
        ],
        gates,
      ),
      makeRoute(
        'r-s-n',
        'g-south',
        'none',
        [
          { x: cx + LANE_OFFSET, z: EDGE_SOUTH },
          { x: cx + LANE_OFFSET, z: EDGE_NORTH },
        ],
        gates,
      ),
    ];

    if (allowTurns) {
      routes.push(
        makeRoute(
          'r-w-n',
          'g-west',
          'left',
          [
            { x: -EDGE_X, z: cz + LANE_OFFSET },
            { x: cx + LANE_OFFSET, z: cz + LANE_OFFSET },
            { x: cx + LANE_OFFSET, z: EDGE_NORTH },
          ],
          gates,
        ),
        makeRoute(
          'r-s-e',
          'g-south',
          'right',
          [
            { x: cx + LANE_OFFSET, z: EDGE_SOUTH },
            { x: cx + LANE_OFFSET, z: cz + LANE_OFFSET },
            { x: EDGE_X, z: cz + LANE_OFFSET },
          ],
          gates,
        ),
      );
    }

    return { roads, intersections, gates, routes };
  }

  if (archetype === 'twin-avenue') {
    const xL = -4.2;
    const xR = 4.2;
    const cz = CENTER_Z;
    const roads: RoadSegmentSpec[] = [
      { x1: -EDGE_X, z1: cz, x2: EDGE_X, z2: cz, width: ROAD_HALF_WIDTH * 2 },
      { x1: xL, z1: EDGE_NORTH, x2: xL, z2: 7.4, width: ROAD_HALF_WIDTH * 2 },
      { x1: xL, z1: 7.4, x2: xL, z2: EDGE_SOUTH, width: ROAD_HALF_WIDTH * 2, isBridge: true },
      { x1: xR, z1: EDGE_NORTH, x2: xR, z2: 7.4, width: ROAD_HALF_WIDTH * 2 },
      { x1: xR, z1: 7.4, x2: xR, z2: EDGE_SOUTH, width: ROAD_HALF_WIDTH * 2, isBridge: true },
    ];
    const intersections: IntersectionBox[] = [
      { id: 'int-l', x: xL, z: cz, halfSize: ROAD_HALF_WIDTH + 0.25 },
      { id: 'int-r', x: xR, z: cz, halfSize: ROAD_HALF_WIDTH + 0.25 },
    ];
    const gates: GateSpec[] = [
      {
        id: 'g-w1',
        index: 1,
        label: '西入口',
        x: xL - 2.35,
        z: cz + LANE_OFFSET,
        dirX: 1,
        dirZ: 0,
        initialGreen: true,
        intersectionId: 'int-l',
      },
      {
        id: 'g-nl',
        index: 2,
        label: '左北街',
        x: xL - LANE_OFFSET,
        z: cz - 2.35,
        dirX: 0,
        dirZ: 1,
        initialGreen: false,
        intersectionId: 'int-l',
      },
      {
        id: 'g-mid-e',
        index: 3,
        label: '中段东',
        x: xR - 2.35,
        z: cz + LANE_OFFSET,
        dirX: 1,
        dirZ: 0,
        initialGreen: true,
        intersectionId: 'int-r',
      },
      {
        id: 'g-nr',
        index: 4,
        label: '右北街',
        x: xR - LANE_OFFSET,
        z: cz - 2.35,
        dirX: 0,
        dirZ: 1,
        initialGreen: false,
        intersectionId: 'int-r',
      },
    ];

    const routes: RouteSpec[] = [
      makeRoute(
        'r-w-e',
        'g-w1',
        'none',
        [
          { x: -EDGE_X, z: cz + LANE_OFFSET },
          { x: EDGE_X, z: cz + LANE_OFFSET },
        ],
        gates,
      ),
      makeRoute(
        'r-nl-sl',
        'g-nl',
        'none',
        [
          { x: xL - LANE_OFFSET, z: EDGE_NORTH },
          { x: xL - LANE_OFFSET, z: EDGE_SOUTH },
        ],
        gates,
      ),
      makeRoute(
        'r-nr-sr',
        'g-nr',
        'none',
        [
          { x: xR - LANE_OFFSET, z: EDGE_NORTH },
          { x: xR - LANE_OFFSET, z: EDGE_SOUTH },
        ],
        gates,
      ),
    ];

    if (allowTurns) {
      routes.push(
        makeRoute(
          'r-nl-e',
          'g-nl',
          'left',
          [
            { x: xL - LANE_OFFSET, z: EDGE_NORTH },
            { x: xL - LANE_OFFSET, z: cz + LANE_OFFSET },
            { x: EDGE_X, z: cz + LANE_OFFSET },
          ],
          gates,
        ),
        makeRoute(
          'r-w-sr',
          'g-w1',
          'right',
          [
            { x: -EDGE_X, z: cz + LANE_OFFSET },
            { x: xR - LANE_OFFSET, z: cz + LANE_OFFSET },
            { x: xR - LANE_OFFSET, z: EDGE_SOUTH },
          ],
          gates,
        ),
      );
    }

    return { roads, intersections, gates, routes };
  }

  // grand-plaza (6-gate dual-intersection bustling downtown)
  const xL = -4.2;
  const xR = 4.2;
  const cz = CENTER_Z;
  const roads: RoadSegmentSpec[] = [
    { x1: -EDGE_X, z1: cz, x2: EDGE_X, z2: cz, width: ROAD_HALF_WIDTH * 2 },
    { x1: xL, z1: EDGE_NORTH, x2: xL, z2: 7.4, width: ROAD_HALF_WIDTH * 2 },
    { x1: xL, z1: 7.4, x2: xL, z2: EDGE_SOUTH, width: ROAD_HALF_WIDTH * 2, isBridge: true },
    { x1: xR, z1: EDGE_NORTH, x2: xR, z2: 7.4, width: ROAD_HALF_WIDTH * 2 },
    { x1: xR, z1: 7.4, x2: xR, z2: EDGE_SOUTH, width: ROAD_HALF_WIDTH * 2, isBridge: true },
  ];
  const intersections: IntersectionBox[] = [
    { id: 'int-l', x: xL, z: cz, halfSize: ROAD_HALF_WIDTH + 0.25 },
    { id: 'int-r', x: xR, z: cz, halfSize: ROAD_HALF_WIDTH + 0.25 },
  ];
  const gates: GateSpec[] = [
    {
      id: 'g-w1',
      index: 1,
      label: '西入口',
      x: xL - 2.35,
      z: cz + LANE_OFFSET,
      dirX: 1,
      dirZ: 0,
      initialGreen: true,
      intersectionId: 'int-l',
    },
    {
      id: 'g-nl',
      index: 2,
      label: '左北街',
      x: xL - LANE_OFFSET,
      z: cz - 2.35,
      dirX: 0,
      dirZ: 1,
      initialGreen: false,
      intersectionId: 'int-l',
    },
    {
      id: 'g-mid-e',
      index: 3,
      label: '中段东',
      x: xR - 2.35,
      z: cz + LANE_OFFSET,
      dirX: 1,
      dirZ: 0,
      initialGreen: true,
      intersectionId: 'int-r',
    },
    {
      id: 'g-e1',
      index: 4,
      label: '东入口',
      x: xR + 2.35,
      z: cz - LANE_OFFSET,
      dirX: -1,
      dirZ: 0,
      initialGreen: true,
      intersectionId: 'int-r',
    },
    {
      id: 'g-mid-w',
      index: 5,
      label: '中段西',
      x: xL + 2.35,
      z: cz - LANE_OFFSET,
      dirX: -1,
      dirZ: 0,
      initialGreen: true,
      intersectionId: 'int-l',
    },
    {
      id: 'g-sr',
      index: 6,
      label: '右南桥',
      x: xR + LANE_OFFSET,
      z: cz + 2.35,
      dirX: 0,
      dirZ: -1,
      initialGreen: false,
      intersectionId: 'int-r',
    },
  ];

  const routes: RouteSpec[] = [
    makeRoute(
      'r-w-e',
      'g-w1',
      'none',
      [
        { x: -EDGE_X, z: cz + LANE_OFFSET },
        { x: EDGE_X, z: cz + LANE_OFFSET },
      ],
      gates,
    ),
    makeRoute(
      'r-e-w',
      'g-e1',
      'none',
      [
        { x: EDGE_X, z: cz - LANE_OFFSET },
        { x: -EDGE_X, z: cz - LANE_OFFSET },
      ],
      gates,
    ),
    makeRoute(
      'r-nl-sl',
      'g-nl',
      'none',
      [
        { x: xL - LANE_OFFSET, z: EDGE_NORTH },
        { x: xL - LANE_OFFSET, z: EDGE_SOUTH },
      ],
      gates,
    ),
    makeRoute(
      'r-sr-nr',
      'g-sr',
      'none',
      [
        { x: xR + LANE_OFFSET, z: EDGE_SOUTH },
        { x: xR + LANE_OFFSET, z: EDGE_NORTH },
      ],
      gates,
    ),
  ];

  if (allowTurns) {
    routes.push(
      makeRoute(
        'r-nl-e',
        'g-nl',
        'left',
        [
          { x: xL - LANE_OFFSET, z: EDGE_NORTH },
          { x: xL - LANE_OFFSET, z: cz + LANE_OFFSET },
          { x: EDGE_X, z: cz + LANE_OFFSET },
        ],
        gates,
      ),
      makeRoute(
        'r-sr-w',
        'g-sr',
        'left',
        [
          { x: xR + LANE_OFFSET, z: EDGE_SOUTH },
          { x: xR + LANE_OFFSET, z: cz - LANE_OFFSET },
          { x: -EDGE_X, z: cz - LANE_OFFSET },
        ],
        gates,
      ),
    );
  }

  return { roads, intersections, gates, routes };
}

function buildExtraArchetypeGeometry(
  archetype: 'tram-boulevard' | 'tri-hub' | 'metro-grid',
  allowTurns: boolean,
): {
  roads: RoadSegmentSpec[];
  intersections: IntersectionBox[];
  gates: GateSpec[];
  routes: RouteSpec[];
} {
  const EDGE_X = 11.4;
  const EDGE_NORTH = -11.4;
  const EDGE_SOUTH = 11.4;

  if (archetype === 'tram-boulevard') {
    // Twin avenue with shifted center Z so the northern vintage streetcar track at z = -7.8 shines
    const xL = -4.4;
    const xR = 4.4;
    const cz = -0.4;
    const roads: RoadSegmentSpec[] = [
      { x1: -EDGE_X, z1: cz, x2: EDGE_X, z2: cz, width: ROAD_HALF_WIDTH * 2 },
      { x1: xL, z1: EDGE_NORTH, x2: xL, z2: 7.4, width: ROAD_HALF_WIDTH * 2 },
      { x1: xL, z1: 7.4, x2: xL, z2: EDGE_SOUTH, width: ROAD_HALF_WIDTH * 2, isBridge: true },
      { x1: xR, z1: EDGE_NORTH, x2: xR, z2: 7.4, width: ROAD_HALF_WIDTH * 2 },
      { x1: xR, z1: 7.4, x2: xR, z2: EDGE_SOUTH, width: ROAD_HALF_WIDTH * 2, isBridge: true },
    ];
    const intersections: IntersectionBox[] = [
      { id: 'int-l', x: xL, z: cz, halfSize: ROAD_HALF_WIDTH + 0.25, labelZh: '西电车口' },
      { id: 'int-r', x: xR, z: cz, halfSize: ROAD_HALF_WIDTH + 0.25, labelZh: '东电车口' },
    ];
    const gates: GateSpec[] = [
      {
        id: 'g-w1',
        index: 1,
        label: '西入口',
        x: xL - 2.35,
        z: cz + LANE_OFFSET,
        dirX: 1,
        dirZ: 0,
        initialGreen: true,
        intersectionId: 'int-l',
      },
      {
        id: 'g-nl',
        index: 2,
        label: '西北铁道',
        x: xL - LANE_OFFSET,
        z: cz - 2.35,
        dirX: 0,
        dirZ: 1,
        initialGreen: false,
        intersectionId: 'int-l',
      },
      {
        id: 'g-mid-e',
        index: 3,
        label: '中段东',
        x: xR - 2.35,
        z: cz + LANE_OFFSET,
        dirX: 1,
        dirZ: 0,
        initialGreen: false,
        intersectionId: 'int-r',
      },
      {
        id: 'g-e1',
        index: 4,
        label: '东入口',
        x: xR + 2.35,
        z: cz - LANE_OFFSET,
        dirX: -1,
        dirZ: 0,
        initialGreen: false,
        intersectionId: 'int-r',
      },
      {
        id: 'g-mid-w',
        index: 5,
        label: '中段西',
        x: xL + 2.35,
        z: cz - LANE_OFFSET,
        dirX: -1,
        dirZ: 0,
        initialGreen: true,
        intersectionId: 'int-l',
      },
      {
        id: 'g-nr',
        index: 6,
        label: '东北铁道',
        x: xR - LANE_OFFSET,
        z: cz - 2.35,
        dirX: 0,
        dirZ: 1,
        initialGreen: true,
        intersectionId: 'int-r',
      },
      {
        id: 'g-sr',
        index: 7,
        label: '东桥南',
        x: xR + LANE_OFFSET,
        z: cz + 2.35,
        dirX: 0,
        dirZ: -1,
        initialGreen: true,
        intersectionId: 'int-r',
      },
    ];
    const routes: RouteSpec[] = [
      makeRoute('r-w-e', 'g-w1', 'none', [{ x: -EDGE_X, z: cz + LANE_OFFSET }, { x: EDGE_X, z: cz + LANE_OFFSET }], gates),
      makeRoute('r-e-w', 'g-e1', 'none', [{ x: EDGE_X, z: cz - LANE_OFFSET }, { x: -EDGE_X, z: cz - LANE_OFFSET }], gates),
      makeRoute('r-nl-sl', 'g-nl', 'none', [{ x: xL - LANE_OFFSET, z: EDGE_NORTH }, { x: xL - LANE_OFFSET, z: EDGE_SOUTH }], gates),
      makeRoute('r-nr-sr', 'g-nr', 'none', [{ x: xR - LANE_OFFSET, z: EDGE_NORTH }, { x: xR - LANE_OFFSET, z: EDGE_SOUTH }], gates),
      makeRoute('r-sr-nr', 'g-sr', 'none', [{ x: xR + LANE_OFFSET, z: EDGE_SOUTH }, { x: xR + LANE_OFFSET, z: EDGE_NORTH }], gates),
    ];
    if (allowTurns) {
      routes.push(
        makeRoute('r-nl-e', 'g-nl', 'left', [{ x: xL - LANE_OFFSET, z: EDGE_NORTH }, { x: xL - LANE_OFFSET, z: cz + LANE_OFFSET }, { x: EDGE_X, z: cz + LANE_OFFSET }], gates),
        makeRoute('r-sr-w', 'g-sr', 'left', [{ x: xR + LANE_OFFSET, z: EDGE_SOUTH }, { x: xR + LANE_OFFSET, z: cz - LANE_OFFSET }, { x: -EDGE_X, z: cz - LANE_OFFSET }], gates),
      );
    }
    return { roads, intersections, gates, routes };
  }

  // Shared 3-intersection ('tri-hub') and 4-intersection ('metro-grid') urban block coordinates
  const xL = -4.6;
  const xR = 4.6;
  const zN = -3.8;
  const zS = 2.8;
  const stopOff = 2.15;

  if (archetype === 'tri-hub') {
    const roads: RoadSegmentSpec[] = [
      { x1: -EDGE_X, z1: zN, x2: EDGE_X, z2: zN, width: ROAD_HALF_WIDTH * 2 },
      { x1: xR - ROAD_HALF_WIDTH, z1: zS, x2: EDGE_X, z2: zS, width: ROAD_HALF_WIDTH * 2 },
      { x1: xL, z1: EDGE_NORTH, x2: xL, z2: 7.4, width: ROAD_HALF_WIDTH * 2 },
      { x1: xL, z1: 7.4, x2: xL, z2: EDGE_SOUTH, width: ROAD_HALF_WIDTH * 2, isBridge: true },
      { x1: xR, z1: EDGE_NORTH, x2: xR, z2: 7.4, width: ROAD_HALF_WIDTH * 2 },
      { x1: xR, z1: 7.4, x2: xR, z2: EDGE_SOUTH, width: ROAD_HALF_WIDTH * 2, isBridge: true },
    ];
    const intersections: IntersectionBox[] = [
      { id: 'int-nw', x: xL, z: zN, halfSize: ROAD_HALF_WIDTH + 0.25, labelZh: '西北口' },
      { id: 'int-ne', x: xR, z: zN, halfSize: ROAD_HALF_WIDTH + 0.25, labelZh: '东北口' },
      { id: 'int-se', x: xR, z: zS, halfSize: ROAD_HALF_WIDTH + 0.25, labelZh: '东南口' },
    ];
    const gates: GateSpec[] = [
      { id: 'g-nw-w', index: 1, label: '西北西', x: xL - stopOff, z: zN + LANE_OFFSET, dirX: 1, dirZ: 0, initialGreen: true, intersectionId: 'int-nw' },
      { id: 'g-nw-n', index: 2, label: '西北北', x: xL - LANE_OFFSET, z: zN - stopOff, dirX: 0, dirZ: 1, initialGreen: false, intersectionId: 'int-nw' },
      { id: 'g-nw-e', index: 3, label: '西北东', x: xL + stopOff, z: zN - LANE_OFFSET, dirX: -1, dirZ: 0, initialGreen: true, intersectionId: 'int-nw' },

      { id: 'g-ne-w', index: 4, label: '东北西', x: xR - stopOff, z: zN + LANE_OFFSET, dirX: 1, dirZ: 0, initialGreen: false, intersectionId: 'int-ne' },
      { id: 'g-ne-e', index: 5, label: '东北东', x: xR + stopOff, z: zN - LANE_OFFSET, dirX: -1, dirZ: 0, initialGreen: false, intersectionId: 'int-ne' },
      { id: 'g-ne-n', index: 6, label: '东北北', x: xR - LANE_OFFSET, z: zN - stopOff, dirX: 0, dirZ: 1, initialGreen: true, intersectionId: 'int-ne' },
      { id: 'g-ne-s', index: 7, label: '东北南', x: xR + LANE_OFFSET, z: zN + stopOff, dirX: 0, dirZ: -1, initialGreen: true, intersectionId: 'int-ne' },

      { id: 'g-se-n', index: 8, label: '东南北', x: xR - LANE_OFFSET, z: zS - stopOff, dirX: 0, dirZ: 1, initialGreen: false, intersectionId: 'int-se' },
      { id: 'g-se-s', index: 9, label: '东南南', x: xR + LANE_OFFSET, z: zS + stopOff, dirX: 0, dirZ: -1, initialGreen: false, intersectionId: 'int-se' },
      { id: 'g-se-e', index: 10, label: '东南东', x: xR + stopOff, z: zS - LANE_OFFSET, dirX: -1, dirZ: 0, initialGreen: true, intersectionId: 'int-se' },
    ];
    const routes: RouteSpec[] = [
      makeRoute('r-wn-en', 'g-nw-w', 'none', [{ x: -EDGE_X, z: zN + LANE_OFFSET }, { x: EDGE_X, z: zN + LANE_OFFSET }], gates),
      makeRoute('r-en-wn', 'g-ne-e', 'none', [{ x: EDGE_X, z: zN - LANE_OFFSET }, { x: -EDGE_X, z: zN - LANE_OFFSET }], gates),
      makeRoute('r-nl-sl', 'g-nw-n', 'none', [{ x: xL - LANE_OFFSET, z: EDGE_NORTH }, { x: xL - LANE_OFFSET, z: EDGE_SOUTH }], gates),
      makeRoute('r-nr-sr', 'g-ne-n', 'none', [{ x: xR - LANE_OFFSET, z: EDGE_NORTH }, { x: xR - LANE_OFFSET, z: EDGE_SOUTH }], gates),
      makeRoute('r-sr-nr', 'g-se-s', 'none', [{ x: xR + LANE_OFFSET, z: EDGE_SOUTH }, { x: xR + LANE_OFFSET, z: EDGE_NORTH }], gates),
      makeRoute('r-se-nr', 'g-se-e', 'right', [{ x: EDGE_X, z: zS - LANE_OFFSET }, { x: xR + LANE_OFFSET, z: zS - LANE_OFFSET }, { x: xR + LANE_OFFSET, z: EDGE_NORTH }], gates),
      makeRoute('r-nr-se', 'g-ne-n', 'left', [{ x: xR - LANE_OFFSET, z: EDGE_NORTH }, { x: xR - LANE_OFFSET, z: zS + LANE_OFFSET }, { x: EDGE_X, z: zS + LANE_OFFSET }], gates),
    ];
    if (allowTurns) {
      routes.push(
        makeRoute('r-se-wn', 'g-se-e', 'left', [
          { x: EDGE_X, z: zS - LANE_OFFSET },
          { x: xR + LANE_OFFSET, z: zS - LANE_OFFSET },
          { x: xR + LANE_OFFSET, z: zN - LANE_OFFSET },
          { x: -EDGE_X, z: zN - LANE_OFFSET },
        ], gates),
        makeRoute('r-wn-sr', 'g-nw-w', 'right', [
          { x: -EDGE_X, z: zN + LANE_OFFSET },
          { x: xR - LANE_OFFSET, z: zN + LANE_OFFSET },
          { x: xR - LANE_OFFSET, z: EDGE_SOUTH },
        ], gates),
      );
    }
    return { roads, intersections, gates, routes };
  }

  // 'metro-grid': Full 2x2 Grand Metropolis (4 clickable intersections [1]..[4]!)
  const roads: RoadSegmentSpec[] = [
    { x1: -EDGE_X, z1: zN, x2: EDGE_X, z2: zN, width: ROAD_HALF_WIDTH * 2 },
    { x1: -EDGE_X, z1: zS, x2: EDGE_X, z2: zS, width: ROAD_HALF_WIDTH * 2 },
    { x1: xL, z1: EDGE_NORTH, x2: xL, z2: 7.4, width: ROAD_HALF_WIDTH * 2 },
    { x1: xL, z1: 7.4, x2: xL, z2: EDGE_SOUTH, width: ROAD_HALF_WIDTH * 2, isBridge: true },
    { x1: xR, z1: EDGE_NORTH, x2: xR, z2: 7.4, width: ROAD_HALF_WIDTH * 2 },
    { x1: xR, z1: 7.4, x2: xR, z2: EDGE_SOUTH, width: ROAD_HALF_WIDTH * 2, isBridge: true },
  ];
  const intersections: IntersectionBox[] = [
    { id: 'int-nw', x: xL, z: zN, halfSize: ROAD_HALF_WIDTH + 0.25, labelZh: '西北口' },
    { id: 'int-ne', x: xR, z: zN, halfSize: ROAD_HALF_WIDTH + 0.25, labelZh: '东北口' },
    { id: 'int-sw', x: xL, z: zS, halfSize: ROAD_HALF_WIDTH + 0.25, labelZh: '西南口' },
    { id: 'int-se', x: xR, z: zS, halfSize: ROAD_HALF_WIDTH + 0.25, labelZh: '东南口' },
  ];
  const gates: GateSpec[] = [
    // NW
    { id: 'g-nw-w', index: 1, label: '西北西', x: xL - stopOff, z: zN + LANE_OFFSET, dirX: 1, dirZ: 0, initialGreen: true, intersectionId: 'int-nw' },
    { id: 'g-nw-n', index: 2, label: '西北北', x: xL - LANE_OFFSET, z: zN - stopOff, dirX: 0, dirZ: 1, initialGreen: false, intersectionId: 'int-nw' },
    // NE
    { id: 'g-ne-w', index: 3, label: '东北西', x: xR - stopOff, z: zN + LANE_OFFSET, dirX: 1, dirZ: 0, initialGreen: false, intersectionId: 'int-ne' },
    { id: 'g-ne-s', index: 4, label: '东北南', x: xR + LANE_OFFSET, z: zN + stopOff, dirX: 0, dirZ: -1, initialGreen: true, intersectionId: 'int-ne' },
    // SW
    { id: 'g-sw-e', index: 5, label: '西南东', x: xL + stopOff, z: zS - LANE_OFFSET, dirX: -1, dirZ: 0, initialGreen: true, intersectionId: 'int-sw' },
    { id: 'g-sw-n', index: 6, label: '西南北', x: xL - LANE_OFFSET, z: zS - stopOff, dirX: 0, dirZ: 1, initialGreen: false, intersectionId: 'int-sw' },
    // SE
    { id: 'g-se-e', index: 7, label: '东南东', x: xR + stopOff, z: zS - LANE_OFFSET, dirX: -1, dirZ: 0, initialGreen: false, intersectionId: 'int-se' },
    { id: 'g-se-s', index: 8, label: '东南南', x: xR + LANE_OFFSET, z: zS + stopOff, dirX: 0, dirZ: -1, initialGreen: true, intersectionId: 'int-se' },
  ];
  // Clean one-way paired ring avenues so 4 intersections stay super legible and deadlock-resistant!
  const routes: RouteSpec[] = [
    makeRoute('r-wn-en', 'g-nw-w', 'none', [{ x: -EDGE_X, z: zN + LANE_OFFSET }, { x: EDGE_X, z: zN + LANE_OFFSET }], gates),
    makeRoute('r-es-ws', 'g-se-e', 'none', [{ x: EDGE_X, z: zS - LANE_OFFSET }, { x: -EDGE_X, z: zS - LANE_OFFSET }], gates),
    makeRoute('r-nl-sl', 'g-nw-n', 'none', [{ x: xL - LANE_OFFSET, z: EDGE_NORTH }, { x: xL - LANE_OFFSET, z: EDGE_SOUTH }], gates),
    makeRoute('r-sr-nr', 'g-se-s', 'none', [{ x: xR + LANE_OFFSET, z: EDGE_SOUTH }, { x: xR + LANE_OFFSET, z: EDGE_NORTH }], gates),
  ];
  if (allowTurns) {
    routes.push(
      makeRoute('r-wn-sl', 'g-nw-w', 'right', [{ x: -EDGE_X, z: zN + LANE_OFFSET }, { x: xL - LANE_OFFSET, z: zN + LANE_OFFSET }, { x: xL - LANE_OFFSET, z: EDGE_SOUTH }], gates),
      makeRoute('r-es-nr', 'g-se-e', 'right', [{ x: EDGE_X, z: zS - LANE_OFFSET }, { x: xR + LANE_OFFSET, z: zS - LANE_OFFSET }, { x: xR + LANE_OFFSET, z: EDGE_NORTH }], gates),
      makeRoute('r-nl-ws', 'g-nw-n', 'right', [{ x: xL - LANE_OFFSET, z: EDGE_NORTH }, { x: xL - LANE_OFFSET, z: zS - LANE_OFFSET }, { x: -EDGE_X, z: zS - LANE_OFFSET }], gates),
      makeRoute('r-sr-en', 'g-se-s', 'right', [{ x: xR + LANE_OFFSET, z: EDGE_SOUTH }, { x: xR + LANE_OFFSET, z: zN + LANE_OFFSET }, { x: EDGE_X, z: zN + LANE_OFFSET }], gates),
    );
  }
  return { roads, intersections, gates, routes };
}

function attachTramStopDistances(routes: RouteSpec[], tramZ: number): void {
  for (const route of routes) {
    for (let i = 0; i < route.points.length; i++) {
      const pt = route.points[i];
      // Only north-south approaching segments crossing z = tramZ
      if (Math.abs(pt.dz) > 0.7 && Math.abs(pt.z - tramZ) < 0.35) {
        route.tramStopS = Math.max(0.5, pt.s - 2.05);
        break;
      }
    }
  }
}

export const CHAPTERS: ChapterSpec[] = [
  { index: 1, nameZh: '晨曦启程', subtitleZh: '熟悉红绿灯相位与斑马线礼让', startLevel: 1, endLevel: 10 },
  { index: 2, nameZh: '叮当电车街', subtitleZh: '复古电车穿城与雨雪湿滑刹车', startLevel: 11, endLevel: 20 },
  { index: 3, nameZh: '三枢交响曲', subtitleZh: '三路口联动、绿波畅行与抢修车', startLevel: 21, endLevel: 30 },
  { index: 4, nameZh: '潮汐滨河道', subtitleZh: '潮汐车流高峰与 VIP 车队护航', startLevel: 31, endLevel: 40 },
  { index: 5, nameZh: '双规试炼场', subtitleZh: '多规则叠加与双枢纽防回堵', startLevel: 41, endLevel: 50 },
  { index: 6, nameZh: '四象都会圈', subtitleZh: '2×2 四路口立体城市路网登场', startLevel: 51, endLevel: 60 },
  { index: 7, nameZh: '四季狂欢季', subtitleZh: '樱花暴雨、秋枫放学潮与电车', startLevel: 61, endLevel: 70 },
  { index: 8, nameZh: '绿波指挥家', subtitleZh: '高密潮汐与连续绿波大师赛', startLevel: 71, endLevel: 80 },
  { index: 9, nameZh: '巅峰交通网', subtitleZh: '全规则动态组合极限疏导', startLevel: 81, endLevel: 90 },
  { index: 10, nameZh: '传奇总指挥', subtitleZh: '百关终章 · 小城交通最高荣誉', startLevel: 91, endLevel: 100 },
];

export function getChapterForLevel(level: number): ChapterSpec {
  if (level <= 100) {
    const idx = Math.min(CHAPTERS.length - 1, Math.max(0, Math.floor((level - 1) / 10)));
    return CHAPTERS[idx];
  }
  const extra = Math.floor((level - 1) / 10) + 1;
  return {
    index: extra,
    nameZh: `无尽大师篇 ${extra - 10}`,
    subtitleZh: '超越百关的无限难度预算挑战',
    startLevel: (extra - 1) * 10 + 1,
    endLevel: extra * 10,
  };
}

export const RULE_CATALOG: Record<RuleModifierId, RuleModifierSpec> = {
  school_rush: {
    id: 'school_rush',
    nameZh: '放学小黄帽潮',
    shortZh: '放学潮',
    descZh: '小黄帽同学会成群结队过斑马线，记得开行人全绿',
    budgetCost: 3,
  },
  tram_line: {
    id: 'tram_line',
    nameZh: '复古电车穿城',
    shortZh: '有轨电车',
    descZh: '响铃后复古电车横穿北侧轨道，切勿让车辆停在铁轨上',
    budgetCost: 4,
  },
  wet_roads: {
    id: 'wet_roads',
    nameZh: '雨雪湿滑路面',
    shortZh: '湿滑制动',
    descZh: '路面打滑刹车距离变长，需提前半拍切换黄灯',
    budgetCost: 3,
  },
  breakdown_hazard: {
    id: 'breakdown_hazard',
    nameZh: '偶发故障抛锚',
    shortZh: '故障抢修',
    descZh: '偶有小车冒烟抛锚堵路，点击故障车即可秒修加分',
    budgetCost: 3,
  },
  vip_convoy: {
    id: 'vip_convoy',
    nameZh: 'VIP 巡游车队',
    shortZh: 'VIP 车队',
    descZh: '金色 VIP 三连车队过境，安全护送全队可恢复安全心',
    budgetCost: 3,
  },
  tidal_surge: {
    id: 'tidal_surge',
    nameZh: '单向潮汐洪峰',
    shortZh: '潮汐高峰',
    descZh: '周期性爆发单方向密集车流，需灵活拉长主干道绿灯',
    budgetCost: 3,
  },
  express_rush: {
    id: 'express_rush',
    nameZh: '快节奏急先锋',
    shortZh: '急躁车流',
    descZh: '更多出租车与救护车涌入，点击小车可吹哨催促提速',
    budgetCost: 4,
  },
};

const ARCHETYPE_META: Record<
  LayoutArchetype,
  { zh: string; en: string; budgetCost: number }
> = {
  'sunny-cross': { zh: '阳光十字街口', en: 'Sunny Crossroad', budgetCost: 2 },
  'clover-cross': { zh: '三向花坛路口', en: 'Clover Crossing', budgetCost: 3 },
  'four-way-square': { zh: '四通镇心广场', en: 'Town Square', budgetCost: 4 },
  'twin-avenue': { zh: '双桥滨河大道', en: 'Twin Bridges', budgetCost: 5 },
  'grand-plaza': { zh: '中心双枢纽', en: 'Grand Plaza', budgetCost: 6 },
  'tram-boulevard': { zh: '叮当电车大道', en: 'Tram Boulevard', budgetCost: 7 },
  'tri-hub': { zh: '三枢交汇城', en: 'Triple Hub', budgetCost: 8 },
  'metro-grid': { zh: '四象都会广场', en: 'Metro Grid', budgetCost: 10 },
};

const BOSS_TITLES_ZH = [
  '夏日海港巡游祭',
  '秋枫甜品嘉年华',
  '叮当电车灯火节',
  '三枢绿波锦标赛',
  '冰雪海湾烟花夜',
  '樱花漫步狂欢日',
  '四象都会大考日',
  '小城传奇庆典日',
];

function buildBonusGoal(
  archetype: LayoutArchetype,
  rules: RuleModifierSpec[],
  level: number,
  rng: () => number,
): BonusGoalSpec {
  const hasRule = (id: RuleModifierId) => rules.some((r) => r.id === id);
  const multiInt =
    archetype === 'twin-avenue' ||
    archetype === 'grand-plaza' ||
    archetype === 'tram-boulevard' ||
    archetype === 'tri-hub' ||
    archetype === 'metro-grid';

  if (hasRule('vip_convoy')) {
    return { kind: 'vip', labelZh: '安全护送 1 支 VIP 车队', target: 1 };
  }
  if (hasRule('breakdown_hazard')) {
    const t = level >= 35 ? 2 : 1;
    return { kind: 'repairs', labelZh: `点击抢修 ${t} 辆故障车`, target: t };
  }
  if (hasRule('school_rush')) {
    const t = Math.min(6, 3 + Math.floor(level / 25));
    return { kind: 'pedestrians', labelZh: `安全礼让 ${t} 位过街行人`, target: t };
  }
  if (multiInt && rng() < 0.6) {
    const t = Math.min(6, 2 + Math.floor(level / 20));
    return { kind: 'green_wave', labelZh: `达成 ${t} 次绿波畅行`, target: t };
  }
  if (level >= 3 && rng() < 0.45) {
    return { kind: 'no_bonk', labelZh: '零碰撞完美通关', target: 1 };
  }
  const pedTarget = Math.min(4, 1 + Math.floor(level / 12));
  return {
    kind: 'pedestrians',
    labelZh: `安全礼让 ${pedTarget} 位过街行人`,
    target: pedTarget,
  };
}

/**
 * 100-Level Progressive Campaign + Infinite Difficulty-Budget Procedural Engine.
 * - Levels 1..20: Hand-curated progressive onboarding introducing all 8 layouts & 7 real rule mechanics.
 * - Levels 21..100 & 101+ ∞: Deterministic Difficulty-Budget solver combining topologies,
 *   1..3 compatible rule modifiers, weather physics, wave surges, boss festivals every 5 levels,
 *   and mathematically fair asymptotic traffic caps.
 * - Mode 'endless': Endless Shift survival mode on a rich multi-hub diorama with escalating waves.
 */
export function generateLevel(
  levelNumber: number,
  mode: 'campaign' | 'endless' = 'campaign',
): LevelConfig {
  const level = Math.max(1, Math.floor(levelNumber));
  const seed = ((level * 2654435761) ^ (mode === 'endless' ? 0x45d9f3b : 0)) >>> 0;
  const rng = createRng(seed);

  if (mode === 'endless') {
    const endlessPool: LayoutArchetype[] = ['grand-plaza', 'tram-boulevard', 'tri-hub'];
    const archetype = endlessPool[(level - 1) % endlessPool.length];
    const theme = THEMES[THEME_ORDER[(level - 1) % THEME_ORDER.length]];
    const geom =
      archetype === 'tram-boulevard' || archetype === 'tri-hub'
        ? buildExtraArchetypeGeometry(archetype, true)
        : buildLayoutGeometry(archetype, true);
    const rules: RuleModifierSpec[] = [
      RULE_CATALOG.tidal_surge,
      RULE_CATALOG.school_rush,
      RULE_CATALOG.breakdown_hazard,
    ];
    if (archetype === 'tram-boulevard') {
      rules.unshift(RULE_CATALOG.tram_line);
    }
    const tramZ = archetype === 'tram-boulevard' ? -7.8 : null;
    if (tramZ !== null) attachTramStopDistances(geom.routes, tramZ);
    return {
      level: 1,
      seed,
      mode: 'endless',
      chapter: {
        index: 0,
        nameZh: '无尽值班模式',
        subtitleZh: '波次无限升级 · 挑战最高疏导纪录',
        startLevel: 1,
        endLevel: 999,
      },
      isBossLevel: false,
      difficultyBudget: 16,
      titleZh: `无尽值班 · ${ARCHETYPE_META[archetype].zh}`,
      titleEn: `Endless · ${ARCHETYPE_META[archetype].en}`,
      modifierZh: '动态波次 · 无限坚守',
      rules,
      weather: theme.isSnowy ? 'snow' : 'clear',
      tramZ,
      tidalAxis: 'ew',
      bonusGoal: { kind: 'green_wave', labelZh: '达成 5 次绿波畅行', target: 5 },
      archetype,
      theme,
      targetCars: 9999,
      maxShields: 3,
      baseSpawnInterval: 2.35,
      minSpawnInterval: 0.78,
      rushBurstChance: 0.32,
      speedMultiplier: 1.06,
      patienceMultiplier: 0.96,
      vehicleWeights: { hatchback: 44, taxi: 24, bakery: 15, bus: 12, ambulance: 8 },
      roads: geom.roads,
      intersections: geom.intersections,
      gates: geom.gates,
      routes: geom.routes,
      canalZ: CANAL_Z,
    };
  }

  const chapter = getChapterForLevel(level);
  const isBossLevel = level % 5 === 0;
  const difficultyBudget = 4 + Math.min(24, Math.floor((level - 1) * 0.28)) + (isBossLevel ? 2 : 0);

  let archetype: LayoutArchetype;
  const chosenRuleIds: RuleModifierId[] = [];

  // Hand-curated Levels 1..20 so every single level introduces a distinct new thrill
  if (level === 1) {
    archetype = 'sunny-cross';
  } else if (level === 2) {
    archetype = 'clover-cross';
  } else if (level === 3) {
    archetype = 'four-way-square';
    chosenRuleIds.push('tidal_surge');
  } else if (level === 4) {
    archetype = 'twin-avenue';
  } else if (level === 5) {
    archetype = 'grand-plaza';
    chosenRuleIds.push('school_rush');
  } else if (level === 6) {
    archetype = 'four-way-square';
    chosenRuleIds.push('wet_roads');
  } else if (level === 7) {
    archetype = 'tram-boulevard';
    chosenRuleIds.push('tram_line');
  } else if (level === 8) {
    archetype = 'twin-avenue';
    chosenRuleIds.push('breakdown_hazard');
  } else if (level === 9) {
    archetype = 'grand-plaza';
    chosenRuleIds.push('vip_convoy');
  } else if (level === 10) {
    archetype = 'tram-boulevard';
    chosenRuleIds.push('tram_line', 'school_rush');
  } else if (level === 11) {
    archetype = 'tram-boulevard';
    chosenRuleIds.push('tram_line', 'wet_roads');
  } else if (level === 12) {
    archetype = 'four-way-square';
    chosenRuleIds.push('breakdown_hazard', 'tidal_surge');
  } else if (level === 13) {
    archetype = 'grand-plaza';
    chosenRuleIds.push('vip_convoy', 'school_rush');
  } else if (level === 14) {
    archetype = 'twin-avenue';
    chosenRuleIds.push('tram_line', 'express_rush');
  } else if (level === 15) {
    archetype = 'tram-boulevard';
    chosenRuleIds.push('tram_line', 'vip_convoy');
  } else if (level === 16) {
    archetype = 'grand-plaza';
    chosenRuleIds.push('wet_roads', 'breakdown_hazard');
  } else if (level === 17) {
    archetype = 'tri-hub';
  } else if (level === 18) {
    archetype = 'tri-hub';
    chosenRuleIds.push('school_rush');
  } else if (level === 19) {
    archetype = 'tri-hub';
    chosenRuleIds.push('breakdown_hazard', 'tidal_surge');
  } else if (level === 20) {
    archetype = 'tri-hub';
    chosenRuleIds.push('tram_line', 'vip_convoy');
  } else {
    // Levels 21..100+ Difficulty Budget Procedural Solver!
    const pool: LayoutArchetype[] =
      level < 31
        ? ['four-way-square', 'twin-avenue', 'grand-plaza', 'tram-boulevard', 'tri-hub']
        : level < 51
          ? ['twin-avenue', 'grand-plaza', 'tram-boulevard', 'tri-hub']
          : ['grand-plaza', 'tram-boulevard', 'tri-hub', 'metro-grid'];

    if (level === 51 || (isBossLevel && level >= 55 && level % 10 === 0)) {
      archetype = 'metro-grid';
    } else {
      archetype = pool[Math.floor(rng() * pool.length)];
    }

    let remainingBudget = difficultyBudget - ARCHETYPE_META[archetype].budgetCost;

    if (archetype === 'tram-boulevard') {
      chosenRuleIds.push('tram_line');
      remainingBudget -= 2;
    }

    const allRuleIds: RuleModifierId[] = [
      'school_rush',
      'tram_line',
      'wet_roads',
      'breakdown_hazard',
      'vip_convoy',
      'tidal_surge',
      'express_rush',
    ];
    // Deterministic Fisher-Yates shuffle
    const shuffled = [...allRuleIds];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }

    const maxRules = level >= 70 || isBossLevel ? 3 : level >= 35 ? 2 : 2;
    for (const rid of shuffled) {
      if (chosenRuleIds.length >= maxRules) break;
      if (chosenRuleIds.includes(rid)) continue;
      // Avoid tram_line on 4-intersection metro-grid only if already 2 heavy rules, otherwise fully supported!
      const cost = RULE_CATALOG[rid].budgetCost;
      if (remainingBudget >= cost || chosenRuleIds.length === 0) {
        chosenRuleIds.push(rid);
        remainingBudget -= cost;
      }
    }
  }

  const rules = chosenRuleIds.map((id) => RULE_CATALOG[id]);
  const hasRule = (id: RuleModifierId) => chosenRuleIds.includes(id);

  // Pick seasonal theme (snowy themes align nicely with winter chapters & wet_roads)
  const themeId = THEME_ORDER[(level - 1 + Math.floor((level - 1) / 10)) % THEME_ORDER.length];
  const theme = THEMES[themeId];
  const allowTurns = level >= 2;

  const geom =
    archetype === 'tram-boulevard' || archetype === 'tri-hub' || archetype === 'metro-grid'
      ? buildExtraArchetypeGeometry(archetype, allowTurns)
      : buildLayoutGeometry(archetype, allowTurns);

  const tramZ = hasRule('tram_line') || archetype === 'tram-boulevard' ? -7.8 : null;
  if (tramZ !== null) {
    attachTramStopDistances(geom.routes, tramZ);
  }

  const weather: 'clear' | 'rain' | 'snow' = theme.isSnowy
    ? 'snow'
    : hasRule('wet_roads')
      ? 'rain'
      : 'clear';

  // Satisfying campaign length & fair asymptotic scaling across all 100+ levels!
  const progress100 = Math.min(1, (level - 1) / 99);
  const smoothCurve = Math.pow(progress100, 0.72);
  const baseTarget = 12 + Math.round(smoothCurve * 36) + (isBossLevel ? 6 : 0);
  const targetCars = Math.min(60, baseTarget);

  const baseSpawnInterval = Math.max(1.12, 2.65 - smoothCurve * 1.44 - (isBossLevel ? 0.07 : 0));
  const minSpawnInterval = Math.max(0.66, 1.65 - smoothCurve * 0.92);
  const speedMultiplier = Math.min(1.48, 1.0 + smoothCurve * 0.42 + (hasRule('express_rush') ? 0.06 : 0));
  const patienceMultiplier = Math.max(0.64, 1.0 - smoothCurve * 0.32);
  const rushBurstChance =
    level >= 3 ? Math.min(0.45, 0.16 + smoothCurve * 0.25 + (hasRule('tidal_surge') ? 0.12 : 0)) : 0;

  const vehicleWeights: Record<VehicleType, number> = {
    hatchback: 48,
    taxi: level >= 1 ? (hasRule('express_rush') ? 34 : 24) : 0,
    bakery: level >= 2 ? 16 : 0,
    bus: level >= 3 ? 13 : 0,
    ambulance: level >= 4 ? Math.min(15, 7 + Math.floor(smoothCurve * 7) + (hasRule('express_rush') ? 4 : 0)) : 0,
  };

  const bonusGoal = buildBonusGoal(archetype, rules, level, rng);
  const tidalAxis: 'ew' | 'ns' | null = hasRule('tidal_surge')
    ? rng() < 0.55
      ? 'ew'
      : 'ns'
    : null;

  const archMeta = ARCHETYPE_META[archetype];
  const titleZh = isBossLevel
    ? BOSS_TITLES_ZH[(Math.floor(level / 5) - 1) % BOSS_TITLES_ZH.length]
    : archMeta.zh;
  const modifierZh =
    rules.length > 0 ? rules.map((r) => r.nameZh).join(' · ') : null;

  return {
    level,
    seed,
    mode: 'campaign',
    chapter,
    isBossLevel,
    difficultyBudget,
    titleZh,
    titleEn: archMeta.en,
    modifierZh,
    rules,
    weather,
    tramZ,
    tidalAxis,
    bonusGoal,
    archetype,
    theme,
    targetCars,
    maxShields: isBossLevel ? 4 : 3,
    baseSpawnInterval,
    minSpawnInterval,
    rushBurstChance,
    speedMultiplier,
    patienceMultiplier,
    vehicleWeights,
    roads: geom.roads,
    intersections: geom.intersections,
    gates: geom.gates,
    routes: geom.routes,
    canalZ: CANAL_Z,
  };
}
