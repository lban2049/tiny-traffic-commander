import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createRng } from './levelGenerator';
import { isSpotNearRoad } from './dioramaProps';
import { shoreZAt, terrainHeightAt } from './terrainWater';
import { LevelConfig } from './types';

// Reusable scratch transforms (zero GC inside animation loop)
const _m = new THREE.Matrix4();
const _p = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const _e = new THREE.Euler();
const _c = new THREE.Color();

/** Helper to paint uniform vertex color onto a geometry and convert to non-indexed for safe merging. */
function coloredPart(geo: THREE.BufferGeometry, hex: number): THREE.BufferGeometry {
  const nonIndexed = geo.index ? geo.toNonIndexed() : geo.clone();
  const count = nonIndexed.attributes.position.count;
  const col = new THREE.Color(hex);
  const arr = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    arr[i * 3] = col.r;
    arr[i * 3 + 1] = col.g;
    arr[i * 3 + 2] = col.b;
  }
  nonIndexed.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  // Ensure matching attribute set (position, normal, color) before merging
  for (const key of Object.keys(nonIndexed.attributes)) {
    if (key !== 'position' && key !== 'normal' && key !== 'color') {
      nonIndexed.deleteAttribute(key);
    }
  }
  if (!nonIndexed.attributes.normal) {
    nonIndexed.computeVertexNormals();
  }
  geo.dispose();
  return nonIndexed;
}

/**
 * Mark sentinel vertex color (R < 0) so our custom onBeforeCompile vertex shader
 * replaces ONLY marked parts (coat/beanie) with per-instance color while keeping
 * skin, eyes, rosy cheeks, pom-pom, shoes & scarf crisp!
 */
function markInstanceTintable(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const nonIndexed = geo.index ? geo.toNonIndexed() : geo.clone();
  const count = nonIndexed.attributes.position.count;
  const arr = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    arr[i * 3] = -1.0; // Sentinel: shader reads instanceColor!
    arr[i * 3 + 1] = 1.0;
    arr[i * 3 + 2] = 1.0;
  }
  nonIndexed.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  for (const key of Object.keys(nonIndexed.attributes)) {
    if (key !== 'position' && key !== 'normal' && key !== 'color') {
      nonIndexed.deleteAttribute(key);
    }
  }
  if (!nonIndexed.attributes.normal) {
    nonIndexed.computeVertexNormals();
  }
  geo.dispose();
  return nonIndexed;
}

function createTintableLambertMat(): THREE.MeshLambertMaterial {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      '#include <color_vertex>',
      `#include <color_vertex>
      #ifdef USE_INSTANCING_COLOR
        vColor.xyz = color.r < 0.0 ? instanceColor : color.xyz;
      #endif
      `,
    );
  };
  return mat;
}

interface ResidentAgent {
  mode: 'stroll' | 'mingle' | 'crosswalk';
  x: number;
  z: number;
  y: number;
  startX: number;
  startZ: number;
  endX: number;
  endZ: number;
  yaw: number;
  t: number;
  dir: number;
  speed: number;
  stridePhase: number;
  scale: number;
  cheerOffset: number;
  coatHex: number;
  hatHex: number;
}

export interface ArticulatedCrowdRig {
  group: THREE.Group;
  update: (dt: number, elapsedSec: number, excitement: number) => void;
  dispose: () => void;
}

/**
 * Builds an 80-resident articulated 6-part InstancedMesh crowd:
 * - Separate InstancedMeshes for Body+Scarf+Backpack, Head+Eyes+Cheeks, Beanie+PomPom,
 *   Left Arm, Right Arm, Left Foot, Right Foot!
 * - Swinging arms, stepping feet, bouncy waddle gait, neighbor avoidance & reactive traffic cheering!
 */
export function buildArticulatedCrowd(level: LevelConfig): ArticulatedCrowdRig {
  const group = new THREE.Group();
  const rng = createRng(level.seed ^ 0x9e3779b9);

  // Build composite vertex-colored geometries for each articulated limb/part
  const torsoGeo = (() => {
    const coat = markInstanceTintable(new THREE.CapsuleGeometry(0.135, 0.19, 5, 10));
    coat.translate(0, 0.25, 0);
    const scarf = coloredPart(new THREE.TorusGeometry(0.115, 0.038, 6, 10), 0xfff8e6);
    scarf.rotateX(Math.PI / 2);
    scarf.translate(0, 0.41, 0);
    const pack = coloredPart(new THREE.BoxGeometry(0.15, 0.16, 0.095), 0xe69f4c);
    pack.translate(0, 0.27, -0.135);
    const merged = mergeGeometries([coat, scarf, pack], false);
    coat.dispose();
    scarf.dispose();
    pack.dispose();
    return merged!;
  })();

  const headGeo = (() => {
    const skull = coloredPart(new THREE.SphereGeometry(0.142, 10, 8), 0xffe4c8);
    const eL = coloredPart(new THREE.SphereGeometry(0.021, 6, 6), 0x1b2638);
    eL.translate(-0.048, 0.015, 0.128);
    const eR = coloredPart(new THREE.SphereGeometry(0.021, 6, 6), 0x1b2638);
    eR.translate(0.048, 0.015, 0.128);
    const cheekL = coloredPart(new THREE.SphereGeometry(0.026, 6, 6), 0xff9b9b);
    cheekL.scale(1.1, 0.7, 0.6);
    cheekL.translate(-0.082, -0.02, 0.115);
    const cheekR = coloredPart(new THREE.SphereGeometry(0.026, 6, 6), 0xff9b9b);
    cheekR.scale(1.1, 0.7, 0.6);
    cheekR.translate(0.082, -0.02, 0.115);
    const merged = mergeGeometries([skull, eL, eR, cheekL, cheekR], false);
    skull.dispose();
    eL.dispose();
    eR.dispose();
    cheekL.dispose();
    cheekR.dispose();
    return merged!;
  })();

  const hatGeo = (() => {
    const beanie = markInstanceTintable(
      new THREE.SphereGeometry(0.154, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.56),
    );
    beanie.translate(0, 0.035, 0);
    const brim = coloredPart(new THREE.TorusGeometry(0.146, 0.026, 6, 12), 0xffffff);
    brim.rotateX(Math.PI / 2);
    brim.translate(0, 0.042, 0);
    const pom = coloredPart(new THREE.SphereGeometry(0.052, 7, 7), 0xffffff);
    pom.translate(0, 0.2, 0);
    const merged = mergeGeometries([beanie, brim, pom], false);
    beanie.dispose();
    brim.dispose();
    pom.dispose();
    return merged!;
  })();

  const armGeo = (() => {
    const sleeve = markInstanceTintable(new THREE.CapsuleGeometry(0.038, 0.125, 4, 6));
    sleeve.translate(0, -0.085, 0);
    const mitten = coloredPart(new THREE.SphereGeometry(0.042, 6, 6), 0xfff5e4);
    mitten.translate(0, -0.16, 0);
    const merged = mergeGeometries([sleeve, mitten], false);
    sleeve.dispose();
    mitten.dispose();
    return merged!;
  })();

  const footGeo = (() => {
    const shoe = coloredPart(new THREE.SphereGeometry(0.056, 7, 6), 0x3b2f2f);
    shoe.scale(0.85, 0.65, 1.35);
    shoe.translate(0, 0.038, 0.02);
    return shoe;
  })();

  // Build resident spawn roster across sidewalks, promenade, plazas, and crosswalk corners
  const coatPalette = [
    0x2f5d8c, 0xd65a4f, 0x3b8c6e, 0xe08e36, 0x6b5b95, 0x2b7a9b, 0xc95a7e, 0x456b50,
  ];
  const hatPalette = [
    0xff595e, 0xffca3a, 0x38b6ff, 0x52b788, 0xff924c, 0xb57edc, 0xff758f, 0x2ec4b6,
  ];

  const agents: ResidentAgent[] = [];

  const addStrollLine = (
    sx: number,
    sz: number,
    ex: number,
    ez: number,
    count: number,
  ) => {
    // Split candidate line into strictly road-free sidewalk segments so decorative
    // townsfolk NEVER clip into asphalt or bridges on any multi-road level archetype!
    const totalLen = Math.hypot(ex - sx, ez - sz);
    const steps = Math.max(12, Math.ceil(totalLen * 3.5));
    const safeSpans: { t0: number; t1: number }[] = [];
    let spanStart: number | null = null;

    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const px = sx + (ex - sx) * t;
      const pz = sz + (ez - sz) * t;
      const safe = !isSpotNearRoad(px, pz, level, 0.62) && pz <= shoreZAt(px, level) - 0.35;
      if (safe && spanStart === null) {
        spanStart = t;
      } else if (!safe && spanStart !== null) {
        const tEnd = (s - 1) / steps;
        if ((tEnd - spanStart) * totalLen >= 1.45) {
          safeSpans.push({ t0: spanStart, t1: tEnd });
        }
        spanStart = null;
      }
    }
    if (spanStart !== null && (1 - spanStart) * totalLen >= 1.45) {
      safeSpans.push({ t0: spanStart, t1: 1 });
    }
    if (safeSpans.length === 0) return;

    const spanTotal = safeSpans.reduce((acc, sp) => acc + (sp.t1 - sp.t0), 0);
    for (const sp of safeSpans) {
      const segCount = Math.max(1, Math.round(count * ((sp.t1 - sp.t0) / spanTotal)));
      const segSx = sx + (ex - sx) * sp.t0;
      const segSz = sz + (ez - sz) * sp.t0;
      const segEx = sx + (ex - sx) * sp.t1;
      const segEz = sz + (ez - sz) * sp.t1;
      const segLen = Math.max(1.2, Math.hypot(segEx - segSx, segEz - segSz));
      for (let k = 0; k < segCount; k++) {
        const t = (k + 0.15 + rng() * 0.7) / segCount;
        const x = segSx + (segEx - segSx) * t;
        const z = segSz + (segEz - segSz) * t;
        const dir = rng() > 0.5 ? 1 : -1;
        agents.push({
          mode: 'stroll',
          x,
          z,
          y: terrainHeightAt(x, z, level),
          startX: segSx,
          startZ: segSz,
          endX: segEx,
          endZ: segEz,
          yaw: Math.atan2((segEx - segSx) * dir, (segEz - segSz) * dir),
          t,
          dir,
          speed: (0.72 + rng() * 0.45) / segLen,
          stridePhase: rng() * Math.PI * 2,
          scale: 0.88 + rng() * 0.22,
          cheerOffset: rng() * Math.PI * 2,
          coatHex: coatPalette[Math.floor(rng() * coatPalette.length)],
          hatHex: hatPalette[Math.floor(rng() * hatPalette.length)],
        });
      }
    }
  };

  // Busy canal promenade & main avenue sidewalks (auto-clipped to stay strictly off roads!)
  addStrollLine(-10.8, 7.25, 10.8, 7.25, 18);
  addStrollLine(-10.5, -2.85, 10.5, -2.85, 14);
  addStrollLine(-10.5, 1.28, 10.5, 1.28, 14);
  // North-south sidewalks flanking central road
  addStrollLine(-2.35, -10.5, -2.35, 6.8, 6);
  addStrollLine(2.35, -10.5, 2.35, 6.8, 6);

  // Mingling / sightseeing / crosswalk-cheering townsfolk (26 extra residents!)
  const socialSpots = [
    // Around fountain plaza
    { x: 4.7, z: 3.3, yaw: 0.9, mode: 'mingle' as const },
    { x: 5.1, z: 2.9, yaw: -2.1, mode: 'mingle' as const },
    { x: 6.9, z: 4.9, yaw: -1.4, mode: 'mingle' as const },
    { x: 7.2, z: 4.5, yaw: 1.7, mode: 'mingle' as const },
    { x: 5.8, z: 5.9, yaw: Math.PI, mode: 'mingle' as const },
    // Outside cafes & cottages
    { x: -4.9, z: -3.6, yaw: 0.3, mode: 'mingle' as const },
    { x: -5.4, z: -3.5, yaw: -0.6, mode: 'mingle' as const },
    { x: 4.8, z: -3.6, yaw: -0.3, mode: 'mingle' as const },
    { x: 5.3, z: -3.5, yaw: 0.5, mode: 'mingle' as const },
    { x: -6.9, z: 5.6, yaw: 0.1, mode: 'mingle' as const },
    { x: -3.6, z: 5.3, yaw: 0.4, mode: 'mingle' as const },
    // Canal sightseeing rail viewers
    { x: -8.4, z: 7.52, yaw: 0.0, mode: 'mingle' as const },
    { x: -7.9, z: 7.52, yaw: 0.12, mode: 'mingle' as const },
    { x: -4.8, z: 7.55, yaw: -0.1, mode: 'mingle' as const },
    { x: 4.8, z: 7.55, yaw: 0.1, mode: 'mingle' as const },
    { x: 7.6, z: 7.52, yaw: -0.15, mode: 'mingle' as const },
    { x: 8.1, z: 7.52, yaw: 0.05, mode: 'mingle' as const },
    // Crosswalk spectators cheering at the main intersection!
    { x: -2.4, z: -3.1, yaw: 0.78, mode: 'crosswalk' as const },
    { x: 2.4, z: -3.1, yaw: -0.78, mode: 'crosswalk' as const },
    { x: -2.4, z: 1.55, yaw: 2.35, mode: 'crosswalk' as const },
    { x: 2.85, z: 1.45, yaw: -2.2, mode: 'crosswalk' as const },
    // Lighthouse & hill overlook viewers
    { x: 7.4, z: -5.4, yaw: -1.1, mode: 'mingle' as const },
    { x: -7.3, z: -5.6, yaw: 1.0, mode: 'mingle' as const },
  ];

  for (const sp of socialSpots) {
    if (isSpotNearRoad(sp.x, sp.z, level, 0.35)) continue;
    const clampedZ = Math.min(sp.z, shoreZAt(sp.x, level) - 0.32);
    agents.push({
      mode: sp.mode,
      x: sp.x,
      z: clampedZ,
      y: terrainHeightAt(sp.x, clampedZ, level),
      startX: sp.x,
      startZ: clampedZ,
      endX: sp.x,
      endZ: clampedZ,
      yaw: sp.yaw,
      t: 0,
      dir: 1,
      speed: 0,
      stridePhase: rng() * Math.PI * 2,
      scale: 0.88 + rng() * 0.22,
      cheerOffset: rng() * Math.PI * 2,
      coatHex: coatPalette[Math.floor(rng() * coatPalette.length)],
      hatHex: hatPalette[Math.floor(rng() * hatPalette.length)],
    });
  }

  const count = agents.length;
  const tintMat = createTintableLambertMat();
  const solidMat = new THREE.MeshLambertMaterial({ vertexColors: true });

  const bodyInst = new THREE.InstancedMesh(torsoGeo, tintMat, count);
  const headInst = new THREE.InstancedMesh(headGeo, solidMat, count);
  const hatInst = new THREE.InstancedMesh(hatGeo, tintMat, count);
  const armLInst = new THREE.InstancedMesh(armGeo, tintMat, count);
  const armRInst = new THREE.InstancedMesh(armGeo, tintMat, count);
  const footLInst = new THREE.InstancedMesh(footGeo, solidMat, count);
  const footRInst = new THREE.InstancedMesh(footGeo, solidMat, count);

  const allMeshes = [
    bodyInst,
    headInst,
    hatInst,
    armLInst,
    armRInst,
    footLInst,
    footRInst,
  ];
  for (const im of allMeshes) {
    im.castShadow = true;
    im.receiveShadow = true;
    im.frustumCulled = false;
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    group.add(im);
  }

  for (let i = 0; i < count; i++) {
    const a = agents[i];
    _c.setHex(a.coatHex);
    bodyInst.setColorAt(i, _c);
    armLInst.setColorAt(i, _c);
    armRInst.setColorAt(i, _c);
    _c.setHex(a.hatHex);
    hatInst.setColorAt(i, _c);
  }
  if (bodyInst.instanceColor) bodyInst.instanceColor.needsUpdate = true;
  if (armLInst.instanceColor) armLInst.instanceColor.needsUpdate = true;
  if (armRInst.instanceColor) armRInst.instanceColor.needsUpdate = true;
  if (hatInst.instanceColor) hatInst.instanceColor.needsUpdate = true;

  const update = (dt: number, elapsedSec: number, excitement: number) => {
    const safeDt = Math.min(dt, 0.08);
    const cheerBoost = Math.min(1, excitement);

    for (let i = 0; i < count; i++) {
      const a = agents[i];
      let walking = false;

      if (a.mode === 'stroll') {
        walking = true;
        a.t += a.dir * a.speed * safeDt;
        if (a.t >= 1) {
          a.t = 1;
          a.dir = -1;
        } else if (a.t <= 0) {
          a.t = 0;
          a.dir = 1;
        }
        const tx = a.startX + (a.endX - a.startX) * a.t;
        const tz = a.startZ + (a.endZ - a.startZ) * a.t;
        const dx = tx - a.x;
        const dz = tz - a.z;
        a.x = tx;
        a.z = tz;
        a.y = terrainHeightAt(a.x, a.z, level);
        if (Math.abs(dx) + Math.abs(dz) > 0.0001) {
          a.yaw = Math.atan2(dx, dz);
        }
        a.stridePhase += safeDt * (7.5 + a.speed * 18);
      } else {
        a.stridePhase += safeDt * (3.8 + cheerBoost * 6.5);
      }

      const sc = a.scale;
      const sinYaw = Math.sin(a.yaw);
      const cosYaw = Math.cos(a.yaw);
      const rightX = cosYaw;
      const rightZ = -sinYaw;

      const stride = walking ? Math.sin(a.stridePhase) : 0;
      const hop = walking
        ? Math.abs(Math.sin(a.stridePhase)) * 0.055
        : a.mode === 'crosswalk' || cheerBoost > 0.2
          ? Math.abs(Math.sin(elapsedSec * 6.2 + a.cheerOffset)) * (0.04 + 0.1 * cheerBoost)
          : Math.abs(Math.sin(elapsedSec * 2.4 + a.cheerOffset)) * 0.025;
      const waddleRoll = walking
        ? stride * 0.09
        : Math.sin(elapsedSec * 3.1 + a.cheerOffset) * 0.05;

      const baseY = a.y + hop * sc;

      // 1. Torso
      _p.set(a.x, baseY, a.z);
      _e.set(0, a.yaw, waddleRoll, 'YXZ');
      _q.setFromEuler(_e);
      _s.set(sc, sc, sc);
      _m.compose(_p, _q, _s);
      bodyInst.setMatrixAt(i, _m);

      // 2. Head & 3. Hat
      const headLook = walking
        ? Math.sin(a.stridePhase * 0.5) * 0.08
        : Math.sin(elapsedSec * 1.9 + a.cheerOffset) * 0.25;
      _p.set(a.x, baseY + 0.54 * sc, a.z);
      _e.set(0, a.yaw + headLook, waddleRoll * 0.7, 'YXZ');
      _q.setFromEuler(_e);
      _m.compose(_p, _q, _s);
      headInst.setMatrixAt(i, _m);
      hatInst.setMatrixAt(i, _m);

      // 4. Left & Right Arms (swing when walking, wave high when cheering!)
      const waveUp =
        a.mode === 'crosswalk'
          ? 2.25 + Math.sin(elapsedSec * 9.5 + a.cheerOffset) * 0.45
          : cheerBoost > 0.25
            ? cheerBoost * (2.1 + Math.sin(elapsedSec * 10 + a.cheerOffset) * 0.4)
            : 0;
      const swingL = walking ? stride * 0.75 : 0;
      const swingR = walking ? -stride * 0.75 : 0;

      // Left arm (+right side in local -X)
      _p.set(
        a.x - rightX * 0.16 * sc,
        baseY + 0.37 * sc,
        a.z - rightZ * 0.16 * sc,
      );
      _e.set(swingL, a.yaw, 0.25 + waveUp * 0.9, 'YXZ');
      _q.setFromEuler(_e);
      _m.compose(_p, _q, _s);
      armLInst.setMatrixAt(i, _m);

      // Right arm
      _p.set(
        a.x + rightX * 0.16 * sc,
        baseY + 0.37 * sc,
        a.z + rightZ * 0.16 * sc,
      );
      _e.set(swingR, a.yaw, -0.25 - waveUp * 0.9, 'YXZ');
      _q.setFromEuler(_e);
      _m.compose(_p, _q, _s);
      armRInst.setMatrixAt(i, _m);

      // 5. Left & Right Feet (alternating forward/back step)
      const stepL = walking ? -stride * 0.09 * sc : 0;
      const liftL = walking ? Math.max(0, -stride) * 0.045 * sc : 0;
      const stepR = walking ? stride * 0.09 * sc : 0;
      const liftR = walking ? Math.max(0, stride) * 0.045 * sc : 0;

      _p.set(
        a.x - rightX * 0.068 * sc + sinYaw * stepL,
        a.y + liftL,
        a.z - rightZ * 0.068 * sc + cosYaw * stepL,
      );
      _e.set(0, a.yaw, 0, 'YXZ');
      _q.setFromEuler(_e);
      _m.compose(_p, _q, _s);
      footLInst.setMatrixAt(i, _m);

      _p.set(
        a.x + rightX * 0.068 * sc + sinYaw * stepR,
        a.y + liftR,
        a.z + rightZ * 0.068 * sc + cosYaw * stepR,
      );
      _m.compose(_p, _q, _s);
      footRInst.setMatrixAt(i, _m);
    }

    for (const im of allMeshes) {
      im.instanceMatrix.needsUpdate = true;
    }
  };

  // Run one initial pose placement immediately so frame 0 is posed cleanly
  update(0.016, 0, 0);

  return {
    group,
    update,
    dispose: () => {
      torsoGeo.dispose();
      headGeo.dispose();
      hatGeo.dispose();
      armGeo.dispose();
      footGeo.dispose();
      tintMat.dispose();
      solidMat.dispose();
    },
  };
}

/**
 * Custom GLSL Soft-Shaded Puff & Seasonal Atmospheric Particle System (`THREE.Points`):
 * Renders silky lit-sphere puffs (with warm sunlit top + cool sky bottom shading) for
 * bursts, exhaust wisps, chimney smoke, and gentle seasonal drifting petals/snowflakes!
 */
export interface SoftShaderParticles {
  points: THREE.Points;
  spawnBurst: (
    x: number,
    y: number,
    z: number,
    count: number,
    colors: number[],
    speed: number,
    size: number,
    gravity?: number,
  ) => void;
  spawnAmbientMote: (
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    size: number,
    colorHex: number,
    maxLife: number,
  ) => void;
  clear: () => void;
  update: (dt: number, pixelRatio: number) => void;
  dispose: () => void;
}

interface PuffSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  size: number;
  gravity: number;
  r: number;
  g: number;
  b: number;
}

export function createSoftShaderParticles(maxCount = 420): SoftShaderParticles {
  const positions = new Float32Array(maxCount * 3);
  const colors = new Float32Array(maxCount * 3);
  const styles = new Float32Array(maxCount * 2); // [size, opacity]

  const slots: PuffSlot[] = [];
  for (let i = 0; i < maxCount; i++) {
    slots.push({
      active: false,
      x: 0,
      y: -99,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      life: 0,
      maxLife: 1,
      size: 0,
      gravity: 0,
      r: 1,
      g: 1,
      b: 1,
    });
  }

  const geo = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage);
  const colAttr = new THREE.BufferAttribute(colors, 3).setUsage(THREE.DynamicDrawUsage);
  const styAttr = new THREE.BufferAttribute(styles, 2).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', posAttr);
  geo.setAttribute('aColor', colAttr);
  geo.setAttribute('aStyle', styAttr);

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uPixelRatio: { value: 1 },
    },
    vertexShader: `
      attribute vec3 aColor;
      attribute vec2 aStyle;
      uniform float uPixelRatio;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        vColor = aColor;
        vAlpha = aStyle.y;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = max(1.0, aStyle.x * uPixelRatio);
      }
    `,
    fragmentShader: `
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        if (vAlpha <= 0.005) discard;
        vec2 uv = gl_PointCoord * 2.0 - 1.0;
        float r2 = dot(uv, uv);
        if (r2 > 1.0) discard;
        // Soft spherical top-warm / bottom-cool toy-puff lighting!
        float shade = clamp(0.76 - 0.28 * uv.y - 0.08 * uv.x, 0.35, 1.0);
        vec3 coolShadow = vColor * vec3(0.68, 0.78, 0.92);
        vec3 lit = mix(coolShadow, min(vec3(1.0), vColor * 1.08), shade);
        float alpha = vAlpha * (1.0 - smoothstep(0.18, 1.0, r2));
        gl_FragColor = vec4(lit, alpha);
      }
    `,
  });

  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.renderOrder = 3;

  let cursor = 0;

  const spawnBurst = (
    x: number,
    y: number,
    z: number,
    count: number,
    palette: number[],
    speed: number,
    size: number,
    gravity = 5.5,
  ) => {
    for (let i = 0; i < count; i++) {
      const slot = slots[cursor];
      cursor = (cursor + 1) % maxCount;
      const angle = Math.random() * Math.PI * 2;
      const horiz = (0.3 + Math.random() * 0.7) * speed;
      const col = _c.setHex(palette[Math.floor(Math.random() * palette.length)]);
      slot.active = true;
      slot.x = x + (Math.random() - 0.5) * 0.32;
      slot.y = y + Math.random() * 0.22;
      slot.z = z + (Math.random() - 0.5) * 0.32;
      slot.vx = Math.cos(angle) * horiz;
      slot.vy = (0.5 + Math.random() * 0.75) * speed;
      slot.vz = Math.sin(angle) * horiz;
      slot.life = 0;
      slot.maxLife = 0.5 + Math.random() * 0.42;
      slot.size = size * (10.0 + Math.random() * 8.0);
      slot.gravity = gravity;
      slot.r = col.r;
      slot.g = col.g;
      slot.b = col.b;
    }
  };

  const spawnAmbientMote = (
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    size: number,
    colorHex: number,
    maxLife: number,
  ) => {
    const slot = slots[cursor];
    cursor = (cursor + 1) % maxCount;
    const col = _c.setHex(colorHex);
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.z = z;
    slot.vx = vx;
    slot.vy = vy;
    slot.vz = vz;
    slot.life = 0;
    slot.maxLife = maxLife;
    slot.size = size;
    slot.gravity = 0;
    slot.r = col.r;
    slot.g = col.g;
    slot.b = col.b;
  };

  const clear = () => {
    for (let i = 0; i < maxCount; i++) {
      slots[i].active = false;
      styles[i * 2] = 0;
      styles[i * 2 + 1] = 0;
    }
    styAttr.needsUpdate = true;
  };

  const update = (dt: number, pixelRatio: number) => {
    mat.uniforms.uPixelRatio.value = pixelRatio;
    for (let i = 0; i < maxCount; i++) {
      const s = slots[i];
      if (!s.active) {
        styles[i * 2 + 1] = 0;
        continue;
      }
      s.life += dt;
      if (s.life >= s.maxLife) {
        s.active = false;
        styles[i * 2] = 0;
        styles[i * 2 + 1] = 0;
        continue;
      }
      s.vy -= s.gravity * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;
      const t = s.life / s.maxLife;
      const fadeIn = Math.min(1, t * 5);
      const fadeOut = 1 - t * t;
      positions[i * 3] = s.x;
      positions[i * 3 + 1] = s.y;
      positions[i * 3 + 2] = s.z;
      colors[i * 3] = s.r;
      colors[i * 3 + 1] = s.g;
      colors[i * 3 + 2] = s.b;
      styles[i * 2] = s.size * (0.75 + 0.5 * t);
      styles[i * 2 + 1] = fadeIn * fadeOut * 0.9;
    }
    posAttr.needsUpdate = true;
    colAttr.needsUpdate = true;
    styAttr.needsUpdate = true;
  };

  return {
    points,
    spawnBurst,
    spawnAmbientMote,
    clear,
    update,
    dispose: () => {
      geo.dispose();
      mat.dispose();
    },
  };
}
