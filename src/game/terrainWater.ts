import * as THREE from 'three';
import { createRng } from './levelGenerator';
import { LevelConfig, ThemePalette } from './types';

export const SLAB_HALF_W = 11.75; // total width 23.5
export const LAND_NORTH_Z = -11.75;
export const CANAL_SOUTH_Z = 12.15;
export const SLAB_BOTTOM_Y = -2.25;
export const WATER_LEVEL_Y = -0.38;

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/** Organic shoreline Z coordinate along the front canal edge (flat under bridges). */
export function shoreZAt(x: number, level: LevelConfig): number {
  let base =
    7.92 +
    0.26 * Math.sin(x * 0.42 + 0.5) +
    0.14 * Math.cos(x * 0.95 - 0.3);
  for (const seg of level.roads) {
    if (!seg.isBridge) continue;
    const bx = (seg.x1 + seg.x2) * 0.5;
    const dist = Math.abs(x - bx);
    const blend = 1 - smoothstep(seg.width * 0.5 + 0.5, seg.width * 0.5 + 2.2, dist);
    base = base * (1 - blend) + 7.72 * blend;
  }
  return base;
}

/** Distance from (x, z) to the nearest road asphalt edge (negative if on road). */
export function distanceToRoadEdge(
  x: number,
  z: number,
  level: LevelConfig,
): number {
  let minD = Infinity;
  for (const seg of level.roads) {
    const minX = Math.min(seg.x1, seg.x2);
    const maxX = Math.max(seg.x1, seg.x2);
    const minZ = Math.min(seg.z1, seg.z2);
    const maxZ = Math.max(seg.z1, seg.z2);
    const dx = Math.max(minX - x, 0, x - maxX);
    const dz = Math.max(minZ - z, 0, z - maxZ);
    const d = Math.hypot(dx, dz) - seg.width * 0.5;
    if (d < minD) minD = d;
  }
  if (level.tramZ !== null) {
    const tramD = Math.abs(z - level.tramZ) - 0.95;
    if (tramD < minD) minD = tramD;
  }
  return minD;
}

/**
 * Continuous analytical diorama heightfield:
 * - Guaranteed flat (y = 0) along all road corridors, sidewalks, intersections & canal promenade
 * - Smoothly sculpted undulating park lawns, elevated cottage terraces & dramatic back-corner hills!
 */
export function terrainHeightAt(
  x: number,
  z: number,
  level: LevelConfig,
): number {
  const roadClear = distanceToRoadEdge(x, z, level);
  // Flat road + sidewalk + gate apron zone
  const roadMask = smoothstep(1.25, 3.25, roadClear);
  if (roadMask <= 0.0001) return 0;

  // Keep canal waterfront promenade flat so quay & walking paths sit flush
  const shoreZ = shoreZAt(x, level);
  const shoreMask = smoothstep(0.65, 2.35, shoreZ - z);
  if (shoreMask <= 0.0001) return 0;

  // Keep center fountain / plaza quadrant softly terraced rather than steep
  const seedOff = (level.seed % 97) * 0.13;

  // Gentle meadow undulation across open blocks
  const rolling =
    0.16 +
    0.12 * Math.sin(x * 0.34 + seedOff) * Math.cos(z * 0.31 - seedOff) +
    0.07 * Math.cos(x * 0.68 - z * 0.54);

  // Back-left scenic hill (wind-swept alpine knoll)
  const dNW = Math.hypot((x + 9.8) * 0.85, (z + 9.6) * 0.85);
  const hillNW = 2.65 * Math.exp(-dNW * dNW * 0.095);

  // Back-right coastal lighthouse bluff & ridge
  const dNE = Math.hypot((x - 9.8) * 0.88, (z + 9.4) * 0.85);
  const hillNE = 2.85 * Math.exp(-dNE * dNE * 0.092);

  // Mid-north soft ridge connecting rear skyline
  const dN = Math.hypot(x * 0.28, (z + 10.8) * 0.85);
  const ridgeN = 0.95 * Math.exp(-dN * dN * 0.24);

  // Subtle side garden mounds near west/east borders
  const dW = Math.hypot((x + 10.6) * 0.9, (z - 4.4) * 0.72);
  const moundW = 0.55 * Math.exp(-dW * dW * 0.18);

  const dE = Math.hypot((x - 10.5) * 0.9, (z - 4.6) * 0.72);
  const moundE = 0.52 * Math.exp(-dE * dE * 0.18);

  // Slight elevation dip right at the water's edge outside promenade
  const raw = Math.max(0, rolling + hillNW + hillNE + ridgeN + moundW + moundE);
  return raw * roadMask * shoreMask;
}

/** Build a grid BufferGeometry with vertex colors computed by callback. */
function buildColoredGrid(
  segX: number,
  segY: number,
  evalFn: (
    u: number,
    v: number,
    outColor: THREE.Color,
    ix: number,
    iy: number,
  ) => [number, number, number],
): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const c = new THREE.Color();

  for (let iy = 0; iy <= segY; iy++) {
    const v = iy / segY;
    for (let ix = 0; ix <= segX; ix++) {
      const u = ix / segX;
      const [px, py, pz] = evalFn(u, v, c, ix, iy);
      positions.push(px, py, pz);
      colors.push(c.r, c.g, c.b);
      if (ix < segX && iy < segY) {
        const a = iy * (segX + 1) + ix;
        const b = a + segX + 1;
        indices.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Create seamless tileable 256×256 RGB procedural micro-grain DataTexture for terrain shader. */
function createTerrainGrainTexture(): THREE.DataTexture {
  const size = 256;
  const data = new Uint8Array(size * size * 4);
  const rng = createRng(424242);
  for (let i = 0; i < size * size; i++) {
    data[i * 4] = Math.floor(rng() * 255);
    data[i * 4 + 1] = Math.floor(rng() * 255);
    data[i * 4 + 2] = Math.floor(rng() * 255);
    data[i * 4 + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

/**
 * 2D Shallow-Water Wave Equation PDE simulation (128×36 grid at 30Hz):
 * Driven in real-time by floating boats/ducky + gentle ambient harbor ripples!
 */
export interface WaterWaveSim {
  texture: THREE.DataTexture;
  step: (
    timeSec: number,
    disturbers: { x: number; z: number; strength: number; radius: number }[],
  ) => void;
  dispose: () => void;
}

function createWaterWaveSim(): WaterWaveSim {
  const W = 128;
  const H = 36;
  const N = W * H;
  let curr = new Float32Array(N);
  let prev = new Float32Array(N);
  const foam = new Float32Array(N);
  const pixels = new Uint8Array(N * 4);

  for (let i = 0; i < N; i++) {
    pixels[i * 4] = 128;
    pixels[i * 4 + 1] = 128;
    pixels[i * 4 + 2] = 0;
    pixels[i * 4 + 3] = 128;
  }

  const texture = new THREE.DataTexture(pixels, W, H, THREE.RGBAFormat);
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;

  const splat = (
    wx: number,
    wz: number,
    radiusCells: number,
    wavePush: number,
    foamPush: number,
  ) => {
    const gx = ((wx + SLAB_HALF_W) / (SLAB_HALF_W * 2)) * (W - 1);
    const gz = ((wz - 7.5) / (CANAL_SOUTH_Z - 7.5)) * (H - 1);
    const r2 = radiusCells * radiusCells;
    const minY = Math.max(1, Math.floor(gz - radiusCells));
    const maxY = Math.min(H - 2, Math.ceil(gz + radiusCells));
    const minX = Math.max(1, Math.floor(gx - radiusCells));
    const maxX = Math.min(W - 2, Math.ceil(gx + radiusCells));
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const k = 1 - ((x - gx) * (x - gx) + (y - gz) * (y - gz)) / r2;
        if (k <= 0) continue;
        const idx = y * W + x;
        curr[idx] = clamp(curr[idx] + k * wavePush, -1, 1);
        foam[idx] = Math.min(1, foam[idx] + k * foamPush);
      }
    }
  };

  let lastStepSec = -1;

  const step = (
    timeSec: number,
    disturbers: { x: number; z: number; strength: number; radius: number }[],
  ) => {
    if (lastStepSec >= 0 && timeSec - lastStepSec < 1 / 30 - 0.002) return;
    const substeps =
      lastStepSec < 0 ? 1 : clamp(Math.round((timeSec - lastStepSec) * 30), 1, 3);
    lastStepSec = timeSec;

    for (const d of disturbers) {
      splat(d.x, d.z, d.radius, d.strength, Math.abs(d.strength) * 0.95);
    }

    // Gentle rhythmic shoreline breeze impulse
    const breezeX = Math.sin(timeSec * 0.7) * 8.5;
    splat(breezeX, 9.6 + Math.cos(timeSec * 0.9) * 0.8, 2.2, 0.035, 0.015);

    for (let s = 0; s < substeps; s++) {
      for (let y = 1; y < H - 1; y++) {
        const row = y * W;
        for (let x = 1; x < W - 1; x++) {
          const idx = row + x;
          const lap =
            curr[idx - 1] +
            curr[idx + 1] +
            curr[idx - W] +
            curr[idx + W] -
            4 * curr[idx];
          const edgeDamp =
            y < 3 || x < 3 || y >= H - 3 || x >= W - 3 ? 0.72 : 0.978;
          prev[idx] = (curr[idx] + 0.93 * (curr[idx] - prev[idx]) + 0.28 * lap) * edgeDamp;
          foam[idx] *= 0.89;
        }
      }
      const tmp = curr;
      curr = prev;
      prev = tmp;
    }

    for (let i = 0; i < N; i++) {
      const dx = (curr[i - 1] || 0) - (curr[i + 1] || 0);
      const dz = (curr[i - W] || 0) - (curr[i + W] || 0);
      pixels[i * 4] = clamp(Math.round(128 + 420 * dx), 0, 255);
      pixels[i * 4 + 1] = clamp(Math.round(128 + 420 * dz), 0, 255);
      pixels[i * 4 + 2] = clamp(Math.round(255 * foam[i]), 0, 255);
      pixels[i * 4 + 3] = clamp(Math.round(128 + 135 * curr[i]), 0, 255);
    }
    texture.needsUpdate = true;
  };

  return {
    texture,
    step,
    dispose: () => texture.dispose(),
  };
}

export interface SculptedIslandRig {
  group: THREE.Group;
  waterTimeUniform: { value: number };
  waterSim: WaterWaveSim;
  dispose: () => void;
}

/**
 * Builds the entire sculpted diorama island foundation:
 * 1. Continuous 112×88 heightfield terrain with 8-direction cool-blue baked HBAO + micro-grain GLSL
 * 2. 10-band sculpted geological cutaway cliff walls (west, east, north) with striations
 * 3. Custom GLSL water surface (real-time wave PDE + fBm normals + Fresnel sky + sun glint + caustics + shore foam)
 * 4. Luminous gradient water cross-section walls + underwater canal bed
 * 5. Analytical GLSL rounded-rect SDF floating diorama shadow beneath the slab
 */
export function buildSculptedIsland(
  level: LevelConfig,
  cobbleTexture: THREE.Texture,
): SculptedIslandRig {
  const group = new THREE.Group();
  const theme: ThemePalette = level.theme;
  const grainTex = createTerrainGrainTexture();
  const waterSim = createWaterWaveSim();
  const waterTimeUniform = { value: 0 };

  const baseGround = new THREE.Color(theme.groundHex);
  const brightGround = baseGround.clone().lerp(new THREE.Color(0xffffff), theme.isSnowy ? 0.35 : 0.16);
  const ridgeRock = new THREE.Color(theme.isSnowy ? 0x6f8fa8 : 0x7b8c7c);
  const snowPeak = new THREE.Color(0xf6fbff);
  const shadowTint = new THREE.Color(theme.isSnowy ? 0x6a96bd : 0x3b6e66);

  // 1. Sculpted terrain top mesh with baked cool-blue Horizon AO (HBAO)!
  const SEG_X = 112;
  const SEG_Z = 88;
  const terrainGeo = buildColoredGrid(SEG_X, SEG_Z, (u, v, outColor) => {
    const x = (u * 2 - 1) * SLAB_HALF_W;
    const maxZ = shoreZAt(x, level);
    const z = LAND_NORTH_Z + v * (maxZ - LAND_NORTH_Z);
    const h = terrainHeightAt(x, z, level);

    // Subtle painterly tonal variation across terrain
    const mottle =
      0.5 +
      0.32 * Math.sin(x * 0.65 + z * 0.48) +
      0.18 * Math.cos(x * 1.35 - z * 1.15);
    outColor.copy(baseGround).lerp(brightGround, mottle * 0.45);

    // Elevated hillside coloring (subtle warm sunlit crown / alpine snow cap)
    if (h > 0.65) {
      const steepMix = smoothstep(0.65, 2.0, h);
      if (theme.isSnowy) {
        outColor.lerp(snowPeak, steepMix * 0.55);
      } else {
        outColor.lerp(ridgeRock, smoothstep(1.1, 2.3, h) * 0.36);
        outColor.lerp(brightGround, smoothstep(2.0, 2.9, h) * 0.45);
      }
    }

    // Subtle cool coastal edge tint near shoreline
    const shoreProx = 1 - smoothstep(0, 1.0, maxZ - z);
    if (shoreProx > 0) {
      outColor.lerp(shadowTint, shoreProx * 0.14);
    }

    return [x, h - 0.005, z];
  });

  // Bake 8-direction Horizon Ambient Occlusion (HBAO) into terrain vertex colors
  // Blue-shifted AO (R attenuates more than G, G more than B -> luminous sky-blue shadows!)
  const posAttr = terrainGeo.attributes.position;
  const colAttr = terrainGeo.attributes.color;
  const cols = SEG_X + 1;
  for (let iz = 0; iz <= SEG_Z; iz++) {
    for (let ix = 0; ix <= SEG_X; ix++) {
      const idx = iz * cols + ix;
      const y0 = posAttr.getY(idx);
      let occ = 0;
      for (let dir = 0; dir < 8; dir++) {
        const ang = (dir * Math.PI) / 4;
        const ca = Math.cos(ang);
        const sa = Math.sin(ang);
        let maxSlope = 0;
        for (const step of [2, 5, 11]) {
          const nx = clamp(ix + Math.round(ca * step), 0, SEG_X);
          const nz = clamp(iz + Math.round(sa * step), 0, SEG_Z);
          const dy = posAttr.getY(nz * cols + nx) - y0;
          const slope = dy / (step * 0.22);
          if (slope > maxSlope) maxSlope = slope;
        }
        occ += Math.min(1.1, maxSlope) * 0.082;
      }
      // Subtle grounded AO right near the diorama edge drop-off
      const edgeProx =
        Math.max(
          smoothstep(SLAB_HALF_W - 0.9, SLAB_HALF_W, Math.abs(posAttr.getX(idx))),
          smoothstep(LAND_NORTH_Z + 0.9, LAND_NORTH_Z, posAttr.getZ(idx)),
        ) * 0.12;
      const c = Math.min(0.65, occ + edgeProx);
      colAttr.setXYZ(
        idx,
        colAttr.getX(idx) * (1 - 0.62 * c),
        colAttr.getY(idx) * (1 - 0.42 * c),
        colAttr.getZ(idx) * (1 - 0.22 * c),
      );
    }
  }
  colAttr.needsUpdate = true;

  // Lambert material with vertex colors + custom micro-grain & sunlit sparkle shader
  const terrainMat = new THREE.MeshLambertMaterial({
    vertexColors: true,
    side: THREE.FrontSide,
  });
  const isSnowyFlag = theme.isSnowy ? 1.0 : 0.0;
  terrainMat.onBeforeCompile = (shader) => {
    shader.uniforms.uGrain = { value: grainTex };
    shader.uniforms.uSnowy = { value: isSnowyFlag };
    shader.vertexShader =
      `varying vec3 vTerrainPos;\n` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>\nvTerrainPos = position;`,
      );
    shader.fragmentShader =
      `uniform sampler2D uGrain;\nuniform float uSnowy;\nvarying vec3 vTerrainPos;\n` +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec2 tq = vTerrainPos.xz + vTerrainPos.y * vec2(0.24, -0.38);
        vec3 tv = texture2D(uGrain, tq * 0.22).rgb;
        float tDrift = texture2D(uGrain, tq * vec2(0.015, 0.042) + 0.0008 * tv.xy).g;
        float tFleck = texture2D(uGrain, tq * 0.11).b;
        float tVar = dot(tv, vec3(0.07, 0.04, 0.03)) + 0.065 * tDrift + 0.045 * tFleck;
        diffuseColor.rgb *= 0.89 + tVar;
        diffuseColor.rgb += mix(vec3(0.03, 0.05, 0.02), vec3(0.11, 0.16, 0.22), uSnowy) * smoothstep(0.82, 0.99, tFleck);
        `,
      );
  };

  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  terrainMesh.castShadow = true;
  group.add(terrainMesh);

  // 2. Sculpted 10-band Geological Cutaway Cliff Walls (West, East, North & Canal Quay Edge)
  const strataPalette: [number, number][] = theme.isSnowy
    ? [
        [0.0, 0xe8f3fc],
        [0.14, 0xc3ddf2],
        [0.32, 0x8eb8db],
        [0.62, 0x6c94b8],
        [1.05, 0x4c7499],
        [1.42, 0x6285a6],
        [1.75, 0x3b5d80],
        [2.2, 0x2e4b6b],
        [3.1, 0x253e59],
        [4.8, 0x1d334a],
      ]
    : [
        [0.0, theme.slabTopHex],
        [0.14, 0x5ba34e],
        [0.32, 0xc89566],
        [0.62, 0xb2794c],
        [1.02, 0x99643f],
        [1.36, 0xa87650],
        [1.72, 0x7d553a],
        [2.25, 0x6a5042],
        [3.2, 0x564642],
        [4.8, 0x463b3a],
      ];

  const deepRockTint = new THREE.Color(theme.isSnowy ? 0x274766 : 0x5c473e);
  const strataMat = new THREE.MeshLambertMaterial({
    vertexColors: true,
    side: THREE.DoubleSide,
  });

  // Build West (-X), East (+X), and North (-Z) organic geological cliff cross-sections
  for (let side = 0; side < 3; side++) {
    const isZSide = side === 0; // 0 = North (-Z), 1 = West (-X), 2 = East (+X)
    const dirSign = side === 1 ? -1 : 1;
    const hSegs = isZSide ? 96 : 78;
    const vSegs = strataPalette.length - 1;

    const wallGeo = buildColoredGrid(hSegs, vSegs, (u, _v, outColor, ix, iy) => {
      let wx: number;
      let wz: number;
      if (isZSide) {
        wx = SLAB_HALF_W - u * SLAB_HALF_W * 2;
        wz = LAND_NORTH_Z;
      } else {
        wx = dirSign * SLAB_HALF_W;
        const maxZ = shoreZAt(wx, level);
        const t = side === 1 ? u : 1 - u;
        wz = LAND_NORTH_Z + t * (maxZ - LAND_NORTH_Z);
      }

      const topY = terrainHeightAt(wx, wz, level) - 0.005;
      const [depthOff, hex] = strataPalette[iy];
      const depthFactor = smoothstep(0.0, 0.55, depthOff);

      // Subtle vertical rock cleavage striations & organic strata ripples
      const crack = Math.pow(
        Math.abs(Math.cos(ix * 0.22 + iy * 0.1 + 0.6 * Math.sin(ix * 0.36))),
        10,
      );
      const relief =
        depthFactor *
        (0.045 * Math.sin(ix * 1.4) +
          0.1 * Math.cos(ix * 0.2 + iy * 0.3) +
          0.11 * Math.sin(ix * 0.07) -
          0.18 * crack);

      outColor
        .setHex(hex)
        .lerp(deepRockTint, depthFactor * 0.32)
        .multiplyScalar(
          0.93 +
            depthFactor *
              (0.065 * Math.sin(ix * 1.5) + 0.06 * Math.cos(ix * 4.5) - 0.26 * crack),
        );

      const py = Math.max(
        SLAB_BOTTOM_Y,
        topY -
          depthOff +
          depthFactor * (0.09 * Math.sin(ix * 0.32 + iy * 0.45) + 0.04 * Math.cos(ix)),
      );

      return [
        wx + (isZSide ? 0 : dirSign * relief),
        py,
        wz - (isZSide ? relief : 0),
      ];
    });

    const wallMesh = new THREE.Mesh(wallGeo, strataMat);
    wallMesh.castShadow = true;
    wallMesh.receiveShadow = true;
    group.add(wallMesh);
  }

  // Front shoreline stone embankment wall descending into the turquoise canal water!
  const shoreWallGeo = buildColoredGrid(96, 5, (u, v, outColor, ix) => {
    const wx = (u * 2 - 1) * SLAB_HALF_W;
    const wz = shoreZAt(wx, level);
    const py = 0.015 - v * (0.015 - SLAB_BOTTOM_Y);
    const stoneTop = new THREE.Color(theme.sidewalkHex);
    const wetStone = new THREE.Color(theme.isSnowy ? 0x457396 : 0x5c757d);
    const submerged = new THREE.Color(theme.isSnowy ? 0x204d72 : 0x265c73);
    outColor
      .copy(stoneTop)
      .lerp(wetStone, smoothstep(0.12, 0.42, v))
      .lerp(submerged, smoothstep(0.42, 0.95, v))
      .multiplyScalar(0.94 + 0.06 * Math.sin(ix * 1.7 + v * 6));
    return [wx, py, wz];
  });
  const shoreWallMesh = new THREE.Mesh(shoreWallGeo, strataMat);
  shoreWallMesh.receiveShadow = true;
  group.add(shoreWallMesh);

  // Cobblestone waterfront promenade strip cleanly embedded at y = +0.015 (below road asphalt y = 0.048)
  const quayGeo = buildColoredGrid(96, 4, (u, v, outColor) => {
    const wx = (u * 2 - 1) * SLAB_HALF_W;
    const sz = shoreZAt(wx, level);
    const wz = sz - 1.18 + v * 1.18;
    outColor.setHex(theme.sidewalkHex);
    return [wx, 0.015, wz];
  });
  // Generate clean tiling UVs for cobblestone promenade
  const qPos = quayGeo.attributes.position;
  const qUvs = new Float32Array(qPos.count * 2);
  for (let i = 0; i < qPos.count; i++) {
    qUvs[i * 2] = qPos.getX(i) * 0.45;
    qUvs[i * 2 + 1] = qPos.getZ(i) * 0.45;
  }
  quayGeo.setAttribute('uv', new THREE.BufferAttribute(qUvs, 2));
  const quayMesh = new THREE.Mesh(
    quayGeo,
    new THREE.MeshLambertMaterial({
      map: cobbleTexture,
      color: theme.sidewalkHex,
    }),
  );
  quayMesh.receiveShadow = true;
  group.add(quayMesh);

  // 3. Full Custom GLSL Water Surface (Real-time PDE waves + fBm normals + Fresnel + Sun Glint + Caustics + Shore Foam!)
  const shoreDistArr: number[] = [];
  const waterGeo = buildColoredGrid(96, 30, (u, v, outColor) => {
    const wx = (u * 2 - 1) * SLAB_HALF_W;
    const sz = shoreZAt(wx, level);
    const wz = sz - 0.2 + v * (CANAL_SOUTH_Z - (sz - 0.2));
    shoreDistArr.push(Math.max(0, wz - sz + 0.14));
    outColor.setHex(0xffffff);
    return [wx, WATER_LEVEL_Y, wz];
  });
  waterGeo.setAttribute(
    'aShoreDist',
    new THREE.Float32BufferAttribute(shoreDistArr, 1),
  );

  const waterMat = new THREE.MeshLambertMaterial({
    vertexColors: true,
    side: THREE.DoubleSide,
  });

  const shallowCol = theme.isSnowy
    ? new THREE.Vector3(0.06, 0.76, 0.82)
    : new THREE.Vector3(0.05, 0.74, 0.77);
  const midCol = theme.isSnowy
    ? new THREE.Vector3(0.02, 0.34, 0.62)
    : new THREE.Vector3(0.015, 0.32, 0.56);
  const deepCol = theme.isSnowy
    ? new THREE.Vector3(0.012, 0.14, 0.36)
    : new THREE.Vector3(0.012, 0.15, 0.34);

  waterMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = waterTimeUniform;
    shader.uniforms.uWaveTex = { value: waterSim.texture };
    shader.uniforms.uShallow = { value: shallowCol };
    shader.uniforms.uMid = { value: midCol };
    shader.uniforms.uDeep = { value: deepCol };

    const common = `
      uniform sampler2D uWaveTex;
      uniform float uTime;
      varying vec3 vWaterPos;
      varying float vShore;
      vec2 canalUV(vec2 p) {
        return vec2((p.x + ${SLAB_HALF_W.toFixed(2)}) / ${(SLAB_HALF_W * 2).toFixed(2)}, (p.y - 7.5) / ${(CANAL_SOUTH_Z - 7.5).toFixed(2)});
      }
    `;

    shader.vertexShader =
      common +
      `attribute float aShoreDist;\n` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        vec3 transformed = position;
        vShore = aShoreDist;
        vec2 wp = position.xz;
        float wake = texture2D(uWaveTex, clamp(canalUV(wp), 0.0, 1.0)).a - 0.502;
        float swellH = 0.028 * sin(wp.x * 1.9 + uTime * 2.1) * sin(wp.y * 2.8 - uTime * 1.1)
                     + 0.018 * sin(wp.y * 4.6 + uTime * 3.0);
        float edgeFade = smoothstep(0.0, 0.55, vShore) * smoothstep(0.0, 0.35, min(${CANAL_SOUTH_Z.toFixed(2)} - wp.y, ${SLAB_HALF_W.toFixed(2)} - abs(wp.x)));
        transformed.y += (swellH + 0.19 * wake) * edgeFade;
        vWaterPos = transformed;
        `,
      );

    shader.fragmentShader =
      common +
      `
      uniform vec3 uShallow;
      uniform vec3 uMid;
      uniform vec3 uDeep;
      float wHash(vec2 p) {
        vec3 v = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
        v += dot(v, v.yzx + 33.33);
        return fract((v.x + v.y) * v.z);
      }
      float wNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(wHash(i), wHash(i + vec2(1.0, 0.0)), f.x),
          mix(wHash(i + vec2(0.0, 1.0)), wHash(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }
      ` +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec2 wp = vWaterPos.xz;
        vec4 wSample = texture2D(uWaveTex, clamp(canalUV(wp), 0.0, 1.0));
        vec2 wakeSlope = (wSample.rg - 0.502);
        float t = uTime * 0.52;
        vec2 st = wp * vec2(1.05, 1.95) + wakeSlope * 0.36;
        float swell = wNoise(st * 0.85 + vec2(0.68 * t, -0.45 * t));
        float fine = wNoise(st * 2.15 + vec2(-t, 0.58 * t) + swell * 1.65);
        float tiny = wNoise(st * 5.2 - vec2(0.5 * t, t) + 2.2 * fine);

        vec2 wave = vec2(sin(wp.x * 2.2 + wp.y * 1.8 + t * 3.1), cos(wp.y * 4.7 + t * 3.7 + swell * 3.8));
        vec2 slope = 0.065 * wave + 0.30 * vec2(fine - 0.5, swell - 0.5) + 0.13 * (tiny - 0.5) + wakeSlope * 0.62;
        vec3 N = normalize(vec3(slope.x, 1.0, slope.y));
        vec3 viewDir = normalize(vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]));
        vec3 R = reflect(-viewDir, N);

        float fres = pow(1.0 - clamp(dot(N, viewDir), 0.0, 1.0), 3.0);
        float glint = pow(max(dot(R, normalize(vec3(-0.46, 0.74, -0.58))), 0.0), 150.0);
        float shimmer = smoothstep(0.89, 0.99, fine * 0.44 + tiny * 0.56);

        vec3 skyRefl = mix(vec3(0.46, 0.74, 0.96), vec3(0.16, 0.48, 0.85), smoothstep(0.08, 0.65, R.y));
        float depth = smoothstep(0.12, 3.8, vShore + 0.42 * sin(wp.x * 0.85) + 0.36 * fine);
        float causticLine = pow(1.0 - abs(sin(6.5 * swell + 3.8 * fine + tiny * 1.4)), 5.4);

        vec3 lagoon = mix(uShallow, uMid, smoothstep(0.0, 0.56, depth));
        lagoon = mix(lagoon, uDeep, smoothstep(0.36, 1.0, depth));
        lagoon *= 0.85 + 0.20 * fine + 0.16 * swell;
        lagoon += vec3(0.16, 0.60, 0.68) * causticLine * (1.0 - depth * 0.72) * 0.36;

        vec3 waterCol = mix(lagoon, skyRefl, 0.04 + 0.30 * fres);
        float shoreFoam = 1.0 - smoothstep(0.0, 0.32, vShore + 0.16 * sin(wp.x * 3.8 + swell * 3.6 + t) + tiny * 0.14);
        float foamAmt = clamp(shoreFoam * 0.78 + wSample.b * (0.56 + tiny * 0.32), 0.0, 0.92);
        waterCol = mix(waterCol, vec3(0.86, 0.98, 1.0), foamAmt);
        waterCol += vec3(0.96, 0.99, 1.0) * (glint * 0.88 + shimmer * 0.40);
        diffuseColor.rgb = waterCol;
        `,
      );
  };

  const waterSurface = new THREE.Mesh(waterGeo, waterMat);
  waterSurface.receiveShadow = true;
  group.add(waterSurface);

  // 4. Luminous Gradient Cutaway Water Cross-Section Sides (Front + Left + Right)
  const waterSideMat = new THREE.MeshBasicMaterial({
    vertexColors: true,
    side: THREE.DoubleSide,
  });
  const topWaterHex = theme.isSnowy ? 0x1aaad6 : 0x16a4cc;
  const midWaterCol = new THREE.Color(theme.isSnowy ? 0x145d8e : 0x14658c);
  const botWaterCol = new THREE.Color(theme.isSnowy ? 0x0e3459 : 0x0f3b5c);

  for (const side of [-1, 0, 1]) {
    const hSegs = side === 0 ? 96 : 32;
    const sideGeo = buildColoredGrid(hSegs, 12, (u, v, outColor) => {
      const wx = side !== 0 ? side * SLAB_HALF_W : (u * 2 - 1) * SLAB_HALF_W;
      const sz = shoreZAt(wx, level) - 0.18;
      const wz = side !== 0 ? sz + u * (CANAL_SOUTH_Z - sz) : CANAL_SOUTH_Z;
      outColor
        .setHex(topWaterHex)
        .lerp(midWaterCol, smoothstep(0.0, 0.38, v))
        .lerp(botWaterCol, smoothstep(0.32, 1.0, v));
      if (v === 0) outColor.setHex(0x88e8f8); // bright crisp meniscus rim!
      outColor.multiplyScalar(
        0.91 + 0.06 * Math.cos(wx * 4.5 + wz * 5.0 + v * 4) + 0.03 * Math.sin(wx * 7 - wz * 11 - v * 6),
      );
      return [wx, WATER_LEVEL_Y + 0.01 - v * (WATER_LEVEL_Y - SLAB_BOTTOM_Y), wz];
    });
    const sideMesh = new THREE.Mesh(sideGeo, waterSideMat);
    group.add(sideMesh);
  }

  // Solid bottom cap underneath the slab so underside never looks hollow if tilted low
  const bottomCap = new THREE.Mesh(
    new THREE.PlaneGeometry(SLAB_HALF_W * 2, CANAL_SOUTH_Z - LAND_NORTH_Z),
    new THREE.MeshBasicMaterial({
      color: theme.isSnowy ? 0x1a334a : 0x3b302d,
      side: THREE.DoubleSide,
    }),
  );
  bottomCap.rotation.x = Math.PI / 2;
  bottomCap.position.set(0, SLAB_BOTTOM_Y, (LAND_NORTH_Z + CANAL_SOUTH_Z) * 0.5);
  group.add(bottomCap);

  // 5. Analytical GLSL Rounded-Rectangle SDF Grounded Drop Shadow beneath the floating island!
  const sdfShadowMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader: `
      varying vec2 vP;
      void main() {
        vP = position.xy;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec2 vP;
      void main() {
        vec2 r = abs(vP) - vec2(11.45, 11.65);
        float d = length(max(r, vec2(0.0)));
        float a = 0.21 * exp(-d * 1.25) + 0.13 * exp(-d * 0.38);
        gl_FragColor = vec4(0.11, 0.25, 0.39, a);
      }
    `,
  });
  const sdfShadow = new THREE.Mesh(new THREE.PlaneGeometry(38, 38), sdfShadowMat);
  sdfShadow.rotation.x = -Math.PI / 2;
  sdfShadow.position.set(0.4, SLAB_BOTTOM_Y - 0.16, 0.25);
  group.add(sdfShadow);

  return {
    group,
    waterTimeUniform,
    waterSim,
    dispose: () => {
      grainTex.dispose();
      waterSim.dispose();
    },
  };
}
