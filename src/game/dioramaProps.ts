import * as THREE from 'three';
import { createRng } from './levelGenerator';
import { LevelConfig, ThemePalette } from './types';

export interface ExtraTexturePack {
  grassTexture: THREE.CanvasTexture;
  waterCausticsTexture: THREE.CanvasTexture;
  cobbleTexture: THREE.CanvasTexture;
  woodPlankTexture: THREE.CanvasTexture;
  stripeTexture: THREE.CanvasTexture;
  roadTexture: THREE.CanvasTexture;
  crosswalkTexture: THREE.CanvasTexture;
  shadowTexture: THREE.CanvasTexture;
  badgeTextures: Map<number, THREE.CanvasTexture>;
  dispose: () => void;
}

export function createRichTextures(maxAnisotropy: number): ExtraTexturePack {
  // 1. Crisp miniature asphalt road with fine grain, crisp curbs & warm dashed lane markings
  const roadCanvas = document.createElement('canvas');
  roadCanvas.width = 256;
  roadCanvas.height = 256;
  const rctx = roadCanvas.getContext('2d')!;
  rctx.fillStyle = '#475466';
  rctx.fillRect(0, 0, 256, 256);
  // Soft tire-track shading along lanes for authentic road depth
  rctx.fillStyle = 'rgba(30, 40, 54, 0.14)';
  rctx.fillRect(42, 0, 56, 256);
  rctx.fillRect(158, 0, 56, 256);
  for (let i = 0; i < 900; i++) {
    const x = (i * 89) % 256;
    const y = (i * 151) % 256;
    rctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.05)' : 'rgba(18,26,38,0.08)';
    rctx.fillRect(x, y, 2, 2);
  }
  // Crisp painted edge lines
  rctx.fillStyle = '#eef3f8';
  rctx.fillRect(10, 0, 7, 256);
  rctx.fillRect(239, 0, 7, 256);
  // Warm golden dashed center dividers
  rctx.fillStyle = '#ffda75';
  for (let y = 10; y < 256; y += 64) {
    rctx.beginPath();
    rctx.roundRect(123, y, 10, 36, 4);
    rctx.fill();
  }
  const roadTexture = new THREE.CanvasTexture(roadCanvas);
  roadTexture.colorSpace = THREE.SRGBColorSpace;
  roadTexture.wrapS = THREE.RepeatWrapping;
  roadTexture.wrapT = THREE.RepeatWrapping;
  roadTexture.anisotropy = maxAnisotropy;

  // 2. Crisp rounded zebra crosswalk
  const cwCanvas = document.createElement('canvas');
  cwCanvas.width = 256;
  cwCanvas.height = 128;
  const cwctx = cwCanvas.getContext('2d')!;
  cwctx.clearRect(0, 0, 256, 128);
  cwctx.fillStyle = '#f8fafc';
  for (let x = 20; x < 236; x += 36) {
    cwctx.beginPath();
    cwctx.roundRect(x, 16, 22, 96, 6);
    cwctx.fill();
  }
  const crosswalkTexture = new THREE.CanvasTexture(cwCanvas);
  crosswalkTexture.colorSpace = THREE.SRGBColorSpace;
  crosswalkTexture.anisotropy = maxAnisotropy;

  // 3. Soft radial contact shadow (rich ambient occlusion under cars, trees, buildings)
  const shCanvas = document.createElement('canvas');
  shCanvas.width = 128;
  shCanvas.height = 128;
  const shctx = shCanvas.getContext('2d')!;
  const grad = shctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  grad.addColorStop(0, 'rgba(22, 36, 56, 0.56)');
  grad.addColorStop(0.55, 'rgba(22, 36, 56, 0.28)');
  grad.addColorStop(1, 'rgba(22, 36, 56, 0)');
  shctx.fillStyle = grad;
  shctx.fillRect(0, 0, 128, 128);
  const shadowTexture = new THREE.CanvasTexture(shCanvas);

  // 4. Candy red-and-white diagonal stripe texture (for barrier arms, awnings & lighthouse)
  const stCanvas = document.createElement('canvas');
  stCanvas.width = 128;
  stCanvas.height = 128;
  const stctx = stCanvas.getContext('2d')!;
  stctx.fillStyle = '#fffdf8';
  stctx.fillRect(0, 0, 128, 128);
  stctx.fillStyle = '#e8483c';
  for (let i = -128; i < 256; i += 32) {
    stctx.beginPath();
    stctx.moveTo(i, 0);
    stctx.lineTo(i + 15, 0);
    stctx.lineTo(i + 15 + 128, 128);
    stctx.lineTo(i + 128, 128);
    stctx.closePath();
    stctx.fill();
  }
  const stripeTexture = new THREE.CanvasTexture(stCanvas);
  stripeTexture.colorSpace = THREE.SRGBColorSpace;
  stripeTexture.wrapS = THREE.RepeatWrapping;
  stripeTexture.wrapT = THREE.RepeatWrapping;
  stripeTexture.anisotropy = maxAnisotropy;

  // 5. Tactile miniature grass / snow-mottled meadow canvas texture (neutral bright white tintable)
  const gCanvas = document.createElement('canvas');
  gCanvas.width = 256;
  gCanvas.height = 256;
  const gctx = gCanvas.getContext('2d')!;
  gctx.fillStyle = '#f2f2f2';
  gctx.fillRect(0, 0, 256, 256);
  const grng = createRng(1337);
  for (let i = 0; i < 280; i++) {
    const x = grng() * 256;
    const y = grng() * 256;
    const r = 4 + grng() * 14;
    gctx.fillStyle =
      grng() > 0.5 ? 'rgba(255,255,255,0.16)' : 'rgba(130,150,145,0.11)';
    gctx.beginPath();
    gctx.arc(x, y, r, 0, Math.PI * 2);
    gctx.fill();
  }
  // Tiny delicate grass/snow sparkles
  for (let i = 0; i < 240; i++) {
    const x = grng() * 256;
    const y = grng() * 256;
    gctx.fillStyle =
      grng() > 0.5 ? 'rgba(255,255,255,0.35)' : 'rgba(95,120,105,0.14)';
    gctx.fillRect(x, y, 2, 4);
  }
  const grassTexture = new THREE.CanvasTexture(gCanvas);
  grassTexture.colorSpace = THREE.SRGBColorSpace;
  grassTexture.wrapS = THREE.RepeatWrapping;
  grassTexture.wrapT = THREE.RepeatWrapping;
  grassTexture.repeat.set(4, 4);
  grassTexture.anisotropy = maxAnisotropy;

  // 6. Luminous crystal-clear turquoise water caustics (crisp sunlit cellular web + glints!)
  const wCanvas = document.createElement('canvas');
  wCanvas.width = 256;
  wCanvas.height = 256;
  const wctx = wCanvas.getContext('2d')!;
  const wGrad = wctx.createLinearGradient(0, 0, 0, 256);
  wGrad.addColorStop(0, '#6ceaff');
  wGrad.addColorStop(0.45, '#29bde9');
  wGrad.addColorStop(1, '#1289c9');
  wctx.fillStyle = wGrad;
  wctx.fillRect(0, 0, 256, 256);

  // Subtle soft aqua depth bands
  const wrng = createRng(909);
  for (let i = 0; i < 16; i++) {
    const cx = wrng() * 256;
    const cy = wrng() * 256;
    const rad = 22 + wrng() * 34;
    const rg = wctx.createRadialGradient(cx, cy, 2, cx, cy, rad);
    rg.addColorStop(0, 'rgba(180, 250, 255, 0.22)');
    rg.addColorStop(1, 'rgba(180, 250, 255, 0)');
    wctx.fillStyle = rg;
    wctx.beginPath();
    wctx.arc(cx, cy, rad, 0, Math.PI * 2);
    wctx.fill();
  }

  // Tileable jittered grid cellular caustic web (clean geometric shimmer, zero scribbles!)
  const cols = 6;
  const rows = 6;
  const cellW = 256 / cols;
  const cellH = 256 / rows;
  const pts: { x: number; y: number }[][] = [];
  for (let r = 0; r < rows; r++) {
    const rowPts: { x: number; y: number }[] = [];
    for (let c = 0; c < cols; c++) {
      rowPts.push({
        x: (c + 0.2 + wrng() * 0.6) * cellW,
        y: (r + 0.2 + wrng() * 0.6) * cellH,
      });
    }
    pts.push(rowPts);
  }
  const drawCausticEdge = (
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    stroke: string,
    width: number,
  ) => {
    wctx.strokeStyle = stroke;
    wctx.lineWidth = width;
    wctx.lineCap = 'round';
    wctx.beginPath();
    wctx.moveTo(x1, y1);
    wctx.lineTo(x2, y2);
    wctx.stroke();
  };
  for (let pass = 0; pass < 2; pass++) {
    const stroke =
      pass === 0 ? 'rgba(185, 250, 255, 0.28)' : 'rgba(240, 254, 255, 0.42)';
    const width = pass === 0 ? 5.5 : 1.8;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const p = pts[r][c];
        const right = pts[r][(c + 1) % cols];
        const down = pts[(r + 1) % rows][c];
        const rx = right.x + (c + 1 === cols ? 256 : 0);
        const dy = down.y + (r + 1 === rows ? 256 : 0);
        drawCausticEdge(p.x, p.y, rx, right.y, stroke, width);
        drawCausticEdge(p.x, p.y, down.x, dy, stroke, width);
        if (c === cols - 1) {
          drawCausticEdge(p.x - 256, p.y, right.x, right.y, stroke, width);
        }
        if (r === rows - 1) {
          drawCausticEdge(p.x, p.y - 256, down.x, down.y, stroke, width);
        }
      }
    }
  }
  // Crisp sunlit specular sparkles at caustic intersections
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const p = pts[r][c];
      wctx.fillStyle = 'rgba(255, 255, 255, 0.58)';
      wctx.beginPath();
      wctx.arc(p.x, p.y, 2.2, 0, Math.PI * 2);
      wctx.fill();
    }
  }
  const waterCausticsTexture = new THREE.CanvasTexture(wCanvas);
  waterCausticsTexture.colorSpace = THREE.SRGBColorSpace;
  waterCausticsTexture.wrapS = THREE.RepeatWrapping;
  waterCausticsTexture.wrapT = THREE.RepeatWrapping;
  waterCausticsTexture.repeat.set(4.5, 1.15);
  waterCausticsTexture.anisotropy = maxAnisotropy;

  // 7. Warm cobblestone sidewalk / plaza tile texture
  const cCanvas = document.createElement('canvas');
  cCanvas.width = 256;
  cCanvas.height = 256;
  const cctx = cCanvas.getContext('2d')!;
  cctx.fillStyle = '#ddd4c5';
  cctx.fillRect(0, 0, 256, 256);
  const crng = createRng(404);
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const offset = (row % 2) * 16;
      const x = (col * 32 + offset) % 256;
      const y = row * 32;
      const shade = 235 + Math.floor(crng() * 18);
      cctx.fillStyle = `rgb(${shade}, ${shade - 6}, ${shade - 16})`;
      cctx.beginPath();
      cctx.roundRect(x + 2, y + 2, 27, 27, 6);
      cctx.fill();
    }
  }
  const cobbleTexture = new THREE.CanvasTexture(cCanvas);
  cobbleTexture.colorSpace = THREE.SRGBColorSpace;
  cobbleTexture.wrapS = THREE.RepeatWrapping;
  cobbleTexture.wrapT = THREE.RepeatWrapping;
  cobbleTexture.repeat.set(3, 3);
  cobbleTexture.anisotropy = maxAnisotropy;

  // 8. Warm timber pier planks texture
  const pCanvas = document.createElement('canvas');
  pCanvas.width = 128;
  pCanvas.height = 128;
  const pctx = pCanvas.getContext('2d')!;
  pctx.fillStyle = '#b98252';
  pctx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 16) {
    pctx.fillStyle = y % 32 === 0 ? '#c7905e' : '#b27b4b';
    pctx.fillRect(0, y + 1, 128, 14);
    pctx.fillStyle = 'rgba(70,40,20,0.35)';
    pctx.fillRect(0, y, 128, 1.5);
  }
  const woodPlankTexture = new THREE.CanvasTexture(pCanvas);
  woodPlankTexture.colorSpace = THREE.SRGBColorSpace;
  woodPlankTexture.wrapS = THREE.RepeatWrapping;
  woodPlankTexture.wrapT = THREE.RepeatWrapping;
  woodPlankTexture.anisotropy = maxAnisotropy;

  // 9. Crisp Gate number badge sprites [1]..[8]
  const badgeTextures = new Map<number, THREE.CanvasTexture>();
  for (let n = 1; n <= 8; n++) {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, 128, 128);
    // Soft drop shadow
    ctx.fillStyle = 'rgba(26, 44, 66, 0.25)';
    ctx.beginPath();
    ctx.arc(64, 68, 54, 0, Math.PI * 2);
    ctx.fill();
    // Crisp white disc with deep navy ring
    ctx.fillStyle = '#fffdf9';
    ctx.beginPath();
    ctx.arc(64, 62, 52, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 9;
    ctx.strokeStyle = '#25384f';
    ctx.stroke();
    ctx.fillStyle = '#1b2e44';
    ctx.font = '900 62px Fredoka, Nunito, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(n), 64, 65);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAnisotropy;
    badgeTextures.set(n, tex);
  }

  return {
    grassTexture,
    waterCausticsTexture,
    cobbleTexture,
    woodPlankTexture,
    stripeTexture,
    roadTexture,
    crosswalkTexture,
    shadowTexture,
    badgeTextures,
    dispose: () => {
      grassTexture.dispose();
      waterCausticsTexture.dispose();
      cobbleTexture.dispose();
      woodPlankTexture.dispose();
      stripeTexture.dispose();
      roadTexture.dispose();
      crosswalkTexture.dispose();
      shadowTexture.dispose();
      badgeTextures.forEach((t) => t.dispose());
    },
  };
}

/**
 * Helper to create a beveled rounded rectangular prism using ExtrudeGeometry
 * so miniature architecture and vehicles feel plump and toy-sculpted instead of boxy.
 */
export function createRoundedBoxGeo(
  width: number,
  height: number,
  depth: number,
  radius = 0.08,
  bevel = 0.05,
): THREE.ExtrudeGeometry {
  const hw = Math.max(0.05, width * 0.5 - bevel);
  const hh = Math.max(0.05, height * 0.5 - bevel);
  const r = Math.min(radius, hw * 0.7, hh * 0.7);

  const shape = new THREE.Shape();
  shape.moveTo(-hw + r, -hh);
  shape.lineTo(hw - r, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
  shape.lineTo(hw, hh - r);
  shape.quadraticCurveTo(hw, hh, hw - r, hh);
  shape.lineTo(-hw + r, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
  shape.lineTo(-hw, -hh + r);
  shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);

  const extrudeDepth = Math.max(0.04, depth - bevel * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: extrudeDepth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 6,
  });
  geo.center();
  return geo;
}

/** Exquisite European/Alpine gable-roofed bakery/cafe with eaves, flower boxes, awning & chimney. */
export function createCraftedCottage(
  w: number,
  h: number,
  d: number,
  wallHex: number,
  roofHex: number,
  hasCafePatio: boolean,
  hasChimney: boolean,
  textures: ExtraTexturePack,
): { group: THREE.Group; chimneyTop?: THREE.Vector3 } {
  const g = new THREE.Group();

  // Ground contact shadow
  const sh = new THREE.Mesh(
    new THREE.PlaneGeometry(w * 1.6, d * 1.6),
    new THREE.MeshBasicMaterial({
      map: textures.shadowTexture,
      transparent: true,
      depthWrite: false,
      opacity: 0.48,
    }),
  );
  sh.rotation.x = -Math.PI / 2;
  sh.position.y = 0.015;
  g.add(sh);

  // Deep stone foundation plinth skirt (seats cleanly into rolling hills with zero floating corners!)
  const plinth = new THREE.Mesh(
    new THREE.BoxGeometry(w + 0.16, 0.74, d + 0.16),
    new THREE.MeshLambertMaterial({ color: 0xb6c2cf }),
  );
  plinth.position.y = -0.15; // top at +0.22, roots down to -0.52
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  g.add(plinth);

  // Main beveled stucco wall (clean storybook matte Lambert)
  const wallGeo = createRoundedBoxGeo(w, h, d, 0.08, 0.04);
  const wall = new THREE.Mesh(
    wallGeo,
    new THREE.MeshLambertMaterial({ color: wallHex }),
  );
  wall.position.y = 0.2 + h * 0.5;
  wall.castShadow = true;
  wall.receiveShadow = true;
  g.add(wall);

  // Corner wooden timber trim beams (half-timbered cozy charm!)
  const timberMat = new THREE.MeshLambertMaterial({ color: 0x7d533c });
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, h + 0.02, 0.1), timberMat);
      post.position.set(sx * (w * 0.5 - 0.02), 0.2 + h * 0.5, sz * (d * 0.5 - 0.02));
      g.add(post);
    }
  }
  const midBeam = new THREE.Mesh(
    new THREE.BoxGeometry(w + 0.06, 0.09, d + 0.06),
    timberMat,
  );
  midBeam.position.y = 0.2 + h * 0.52;
  g.add(midBeam);

  // Pitched Gable Roof built with ExtrudeGeometry (authentic eaves overhang!)
  const roofH = h * 0.62;
  const roofShape = new THREE.Shape();
  roofShape.moveTo(-(w * 0.5 + 0.24), 0);
  roofShape.lineTo(0, roofH);
  roofShape.lineTo(w * 0.5 + 0.24, 0);
  roofShape.closePath();

  const gableFill = new THREE.Mesh(
    new THREE.ExtrudeGeometry(roofShape, { depth: d, bevelEnabled: false }),
    new THREE.MeshStandardMaterial({ color: wallHex, roughness: 0.72 }),
  );
  gableFill.geometry.center();
  gableFill.position.y = 0.2 + h + roofH * 0.45;
  gableFill.scale.set(0.82, 0.9, 0.98);
  g.add(gableFill);

  const roofSlopeLen = Math.hypot(w * 0.5 + 0.28, roofH + 0.08);
  const roofAngle = Math.atan2(roofH, w * 0.5 + 0.24);
  const roofMat = new THREE.MeshStandardMaterial({ color: roofHex, roughness: 0.55 });
  for (const side of [-1, 1]) {
    const slab = new THREE.Mesh(
      new THREE.BoxGeometry(roofSlopeLen, 0.13, d + 0.42),
      roofMat,
    );
    slab.position.set(
      side * (w * 0.25 + 0.12),
      0.2 + h + roofH * 0.52,
      0,
    );
    slab.rotation.z = -side * roofAngle;
    slab.castShadow = true;
    slab.receiveShadow = true;
    g.add(slab);
  }
  // Roof ridge cap
  const ridge = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.08, d + 0.44, 8),
    new THREE.MeshStandardMaterial({ color: 0xfff8eb, roughness: 0.5 }),
  );
  ridge.rotation.x = Math.PI / 2;
  ridge.position.y = 0.2 + h + roofH + 0.02;
  g.add(ridge);

  // Warm glowing mullioned windows + flower boxes
  const winMat = new THREE.MeshStandardMaterial({
    color: 0xfff3c4,
    emissive: 0xffcf6b,
    emissiveIntensity: 0.55,
    roughness: 0.15,
  });
  const frameMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.45 });
  const flowerColors = [0xff6b81, 0xffca3a, 0xff8fab];
  const winXs = [-w * 0.27, w * 0.27];
  for (let i = 0; i < winXs.length; i++) {
    const wx = winXs[i];
    const wy = 0.2 + h * 0.72;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.44, 0.06), frameMat);
    frame.position.set(wx, wy, d * 0.5 + 0.01);
    const pane = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.35, 0.08), winMat);
    pane.position.set(wx, wy, d * 0.5 + 0.02);
    // Window crossbars
    const barV = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.36, 0.09), frameMat);
    barV.position.set(wx, wy, d * 0.5 + 0.025);
    const barH = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.04, 0.09), frameMat);
    barH.position.set(wx, wy, d * 0.5 + 0.025);
    // Tiny flower box underneath
    const fBox = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.11, 0.15), timberMat);
    fBox.position.set(wx, wy - 0.25, d * 0.5 + 0.08);
    g.add(frame, pane, barV, barH, fBox);
    for (let f = -1; f <= 1; f++) {
      const bloom = new THREE.Mesh(
        new THREE.SphereGeometry(0.065, 6, 6),
        new THREE.MeshStandardMaterial({
          color: flowerColors[(i + f + 3) % flowerColors.length],
          roughness: 0.5,
        }),
      );
      bloom.position.set(wx + f * 0.12, wy - 0.16, d * 0.5 + 0.1);
      g.add(bloom);
    }
  }

  // Arched wooden front door + warm porch lamp
  const door = new THREE.Mesh(
    new THREE.BoxGeometry(0.44, 0.66, 0.08),
    new THREE.MeshStandardMaterial({ color: 0x8f553c, roughness: 0.6 }),
  );
  door.position.set(0, 0.52, d * 0.5 + 0.02);
  const knob = new THREE.Mesh(
    new THREE.SphereGeometry(0.035, 6, 6),
    new THREE.MeshStandardMaterial({ color: 0xffd166, metalness: 0.6, roughness: 0.25 }),
  );
  knob.position.set(0.14, 0.5, d * 0.5 + 0.07);
  g.add(door, knob);

  // Striped scalloped shop awning
  const awning = new THREE.Mesh(
    new THREE.BoxGeometry(w * 0.94, 0.12, 0.58),
    new THREE.MeshStandardMaterial({ map: textures.stripeTexture, roughness: 0.48 }),
  );
  awning.position.set(0, 0.2 + h * 0.48, d * 0.5 + 0.26);
  awning.rotation.x = 0.28;
  awning.castShadow = true;
  g.add(awning);

  // Optional cute outdoor cafe umbrella & bistro table right in front!
  if (hasCafePatio) {
    const patio = new THREE.Group();
    patio.position.set(w * 0.34, 0, d * 0.5 + 0.72);
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.025, 0.95, 6),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 }),
    );
    pole.position.y = 0.48;
    const table = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.24, 0.05, 10),
      new THREE.MeshStandardMaterial({ color: 0xfff8eb, roughness: 0.5 }),
    );
    table.position.y = 0.36;
    const canopy = new THREE.Mesh(
      new THREE.ConeGeometry(0.48, 0.24, 8),
      new THREE.MeshStandardMaterial({ map: textures.stripeTexture, roughness: 0.5 }),
    );
    canopy.position.y = 0.98;
    canopy.castShadow = true;
    patio.add(pole, table, canopy);
    g.add(patio);
  }

  let chimneyTop: THREE.Vector3 | undefined;
  if (hasChimney) {
    const chimney = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, 0.85, 0.36),
      new THREE.MeshStandardMaterial({ color: 0xc95a42, roughness: 0.8 }),
    );
    chimney.position.set(w * 0.26, 0.2 + h + roofH * 0.58, -d * 0.18);
    chimney.castShadow = true;
    const chimneyLip = new THREE.Mesh(
      new THREE.BoxGeometry(0.44, 0.1, 0.44),
      new THREE.MeshStandardMaterial({ color: 0xeadfd0, roughness: 0.7 }),
    );
    chimneyLip.position.set(w * 0.26, 0.2 + h + roofH * 0.58 + 0.44, -d * 0.18);
    g.add(chimney, chimneyLip);
    chimneyTop = new THREE.Vector3(
      w * 0.26,
      0.2 + h + roofH * 0.58 + 0.52,
      -d * 0.18,
    );
  }

  return { group: g, chimneyTop };
}

/** Detailed multi-tier striped Lighthouse with balcony railings & lantern mullions (echoing reference video!). */
export function createDetailedLighthouse(
  textures: ExtraTexturePack,
): { group: THREE.Group; beacon: THREE.Object3D } {
  const g = new THREE.Group();

  // Rocky terraced promontory plinth underneath
  const rockMat = new THREE.MeshStandardMaterial({
    color: 0x8ea0b2,
    roughness: 0.88,
    flatShading: true,
  });
  const mound = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.75, 0.75, 9), rockMat);
  mound.position.y = 0.36;
  mound.castShadow = true;
  mound.receiveShadow = true;
  g.add(mound);

  const stoneBase = new THREE.Mesh(
    new THREE.CylinderGeometry(0.92, 1.08, 0.55, 12),
    new THREE.MeshStandardMaterial({ color: 0xe6edf5, roughness: 0.72 }),
  );
  stoneBase.position.y = 0.96;
  stoneBase.castShadow = true;
  g.add(stoneBase);

  // Cute wooden lighthouse door
  const door = new THREE.Mesh(
    new THREE.BoxGeometry(0.34, 0.52, 0.12),
    new THREE.MeshStandardMaterial({ color: 0x8f553c, roughness: 0.65 }),
  );
  door.position.set(0, 0.96, 0.98);
  g.add(door);

  // Bold red & white horizontal banded tower (5 clean stacked drums so stripes look super crisp!)
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xfffdf9, roughness: 0.48 });
  const redMat = new THREE.MeshStandardMaterial({ color: 0xe5463b, roughness: 0.45 });
  const bands = 5;
  for (let i = 0; i < bands; i++) {
    const rBot = 0.86 - i * 0.062;
    const rTop = 0.86 - (i + 1) * 0.062;
    const seg = new THREE.Mesh(
      new THREE.CylinderGeometry(rTop, rBot, 0.58, 16),
      i % 2 === 0 ? redMat : whiteMat,
    );
    seg.position.y = 1.52 + i * 0.57;
    seg.castShadow = true;
    g.add(seg);
  }

  // Observation balcony deck + tiny iron railing ring & posts
  const deckY = 4.22;
  const deck = new THREE.Mesh(
    new THREE.CylinderGeometry(0.84, 0.66, 0.2, 16),
    new THREE.MeshStandardMaterial({ color: 0x2b3c4f, roughness: 0.45, metalness: 0.3 }),
  );
  deck.position.y = deckY;
  deck.castShadow = true;
  g.add(deck);

  const railRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.78, 0.035, 8, 20),
    new THREE.MeshStandardMaterial({ color: 0x2b3c4f, roughness: 0.4 }),
  );
  railRing.rotation.x = Math.PI / 2;
  railRing.position.y = deckY + 0.32;
  g.add(railRing);
  for (let p = 0; p < 8; p++) {
    const a = (p / 8) * Math.PI * 2;
    const post = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.025, 0.28, 6),
      new THREE.MeshStandardMaterial({ color: 0x2b3c4f }),
    );
    post.position.set(Math.cos(a) * 0.78, deckY + 0.18, Math.sin(a) * 0.78);
    g.add(post);
  }

  // Warm glowing glass lantern room with mullions
  const lantern = new THREE.Mesh(
    new THREE.CylinderGeometry(0.48, 0.48, 0.68, 12),
    new THREE.MeshStandardMaterial({
      color: 0xfff8cc,
      emissive: 0xffd166,
      emissiveIntensity: 1.15,
      roughness: 0.12,
    }),
  );
  lantern.position.y = deckY + 0.44;
  g.add(lantern);

  const dome = new THREE.Mesh(
    new THREE.ConeGeometry(0.62, 0.68, 14),
    redMat,
  );
  dome.position.y = deckY + 1.1;
  dome.castShadow = true;
  const finial = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 10, 8),
    new THREE.MeshStandardMaterial({ color: 0xffd166, metalness: 0.5, roughness: 0.2 }),
  );
  finial.position.y = deckY + 1.48;
  g.add(dome, finial);

  // Rotating warm lighthouse light cone
  const beacon = new THREE.Group();
  beacon.position.y = deckY + 0.44;
  const beam = new THREE.Mesh(
    new THREE.ConeGeometry(0.65, 2.8, 12, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0xfff4b8,
      transparent: true,
      opacity: 0.2,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  beam.rotation.z = Math.PI / 2;
  beam.position.x = 1.65;
  beacon.add(beam);
  g.add(beacon);

  return { group: g, beacon };
}

/**
 * Builds a custom 6-ring faceted sculpted rock outcrop with moss or snow cap
 * baked via vertex colors (artisanal miniature boulder silhouette, zero primitive cone/sphere feel!).
 */
export function createSculptedRock(
  theme: ThemePalette,
  rng: () => number,
  rx: number,
  ry: number,
  rz: number,
): THREE.Mesh {
  const sides = rng() > 0.5 ? 6 : 7;
  const twist = (rng() - 0.5) * 0.75;
  const leanX = (rng() - 0.5) * 0.35;
  const capRadius = 0.42 + rng() * 0.36;
  const rings: [number, number][] = [
    [-0.75, 1.18],
    [-0.05, 0.94],
    [0.38, capRadius],
    [0.49, capRadius * 1.05],
    [0.6, capRadius * 0.72],
    [0.65, 0.0],
  ];

  const ringPts: THREE.Vector3[][] = rings.map(([yNorm, radNorm], rIdx) => {
    const pts: THREE.Vector3[] = [];
    for (let s = 0; s < sides; s++) {
      const ang = (s / sides) * Math.PI * 2 + twist + (rIdx === 0 ? 0.24 : 0);
      const jitter = 1 + 0.16 * Math.sin(s * 3.7 + rIdx * 1.9 + twist * 7);
      pts.push(
        new THREE.Vector3(
          rx * (radNorm * jitter * Math.cos(ang) + yNorm * leanX),
          ry * (yNorm + 0.07 * Math.sin(ang * 2 + twist) * radNorm),
          rz * radNorm * jitter * Math.sin(ang),
        ),
      );
    }
    return pts;
  });

  const positions: number[] = [];
  const colors: number[] = [];
  const rockPalette = theme.isSnowy
    ? [0x58718a, 0x67829c, 0x4b647d]
    : [0x6e7d87, 0x7c8b91, 0x5f6e78];
  const rockCol = new THREE.Color(rockPalette[Math.floor(rng() * rockPalette.length)]);
  const capCol = new THREE.Color(
    theme.isSnowy ? 0xf3f9ff : theme.groundHex,
  ).lerp(new THREE.Color(0xffffff), theme.isSnowy ? 0.2 : 0.12);

  for (let rIdx = 0; rIdx < rings.length - 1; rIdx++) {
    const isCap = rIdx >= 2;
    const col = isCap ? capCol : rockCol;
    for (let s = 0; s < sides; s++) {
      const sn = (s + 1) % sides;
      const a = ringPts[rIdx][s];
      const b = ringPts[rIdx][sn];
      const c = ringPts[rIdx + 1][sn];
      const d = ringPts[rIdx + 1][s];
      for (const pt of [a, d, b, b, d, c]) {
        positions.push(pt.x, pt.y, pt.z);
        colors.push(col.r, col.g, col.b);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const mesh = new THREE.Mesh(
    geo,
    new THREE.MeshLambertMaterial({ vertexColors: true }),
  );
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** Sculpted corner rocky outcrop cluster framing the back hillside ridges! */
export function createCornerHillCluster(
  theme: ThemePalette,
  rng: () => number,
): THREE.Group {
  const g = new THREE.Group();
  const rockDefs = [
    { x: 0, y: 0.35, z: 0, rx: 1.05, ry: 1.45, rz: 0.95 },
    { x: 1.15, y: 0.15, z: 0.55, rx: 0.78, ry: 0.98, rz: 0.72 },
    { x: -0.95, y: 0.1, z: 0.85, rx: 0.68, ry: 0.82, rz: 0.65 },
    { x: 0.45, y: 0.05, z: -0.95, rx: 0.62, ry: 0.78, rz: 0.58 },
  ];
  for (const rd of rockDefs) {
    const rock = createSculptedRock(theme, rng, rd.rx, rd.ry, rd.rz);
    rock.position.set(rd.x, rd.y, rd.z);
    rock.rotation.y = rng() * Math.PI * 2;
    g.add(rock);
  }
  return g;
}

/** Cute floating bunch of 3 colorful party balloons (direct nod to frame 00:23 of reference video!). */
export function createBalloonCluster(): THREE.Group {
  const g = new THREE.Group();
  const colors = [0xff595e, 0xffca3a, 0x38b6ff];
  const offsets = [
    { x: -0.18, y: 1.35, z: 0.06 },
    { x: 0.16, y: 1.52, z: -0.05 },
    { x: 0.02, y: 1.22, z: -0.16 },
  ];
  const strMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  colors.forEach((hex, idx) => {
    const off = offsets[idx];
    const balloon = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 12, 10),
      new THREE.MeshStandardMaterial({ color: hex, roughness: 0.25, metalness: 0.05 }),
    );
    balloon.scale.set(0.92, 1.12, 0.92);
    balloon.position.set(off.x, off.y, off.z);
    balloon.castShadow = true;
    const str = new THREE.Mesh(
      new THREE.CylinderGeometry(0.012, 0.012, off.y - 0.15, 4),
      strMat,
    );
    str.position.set(off.x * 0.5, off.y * 0.5, off.z * 0.5);
    g.add(balloon, str);
  });
  return g;
}

/** Charming glowing vintage miniature streetlamp. */
export function createStreetLamp(): THREE.Group {
  const g = new THREE.Group();
  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x2c3e50,
    roughness: 0.45,
    metalness: 0.35,
  });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 0.22, 8), ironMat);
  base.position.y = 0.11;
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 1.35, 8), ironMat);
  pole.position.y = 0.82;
  pole.castShadow = true;
  const globe = new THREE.Mesh(
    new THREE.SphereGeometry(0.14, 10, 8),
    new THREE.MeshStandardMaterial({
      color: 0xfff8d6,
      emissive: 0xffd97d,
      emissiveIntensity: 0.9,
      roughness: 0.15,
    }),
  );
  globe.position.y = 1.56;
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.12, 8), ironMat);
  cap.position.y = 1.71;
  g.add(base, pole, globe, cap);
  return g;
}

/** Charming town square mini fountain with animated splashing water dome. */
export function createTownFountain(textures: ExtraTexturePack): THREE.Group {
  const g = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0xeae5dc, roughness: 0.72 });
  const plaza = new THREE.Mesh(
    new THREE.CylinderGeometry(1.45, 1.5, 0.08, 16),
    new THREE.MeshStandardMaterial({ map: textures.cobbleTexture, roughness: 0.8 }),
  );
  plaza.position.y = 0.04;
  plaza.receiveShadow = true;
  const basin = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.15, 8, 18), stoneMat);
  basin.rotation.x = Math.PI / 2;
  basin.position.y = 0.22;
  basin.castShadow = true;
  const water = new THREE.Mesh(
    new THREE.CylinderGeometry(0.7, 0.7, 0.16, 16),
    new THREE.MeshStandardMaterial({
      color: 0x38c9f0,
      roughness: 0.14,
      metalness: 0.1,
    }),
  );
  water.position.y = 0.2;
  const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, 0.65, 10), stoneMat);
  spout.position.y = 0.45;
  const spray = new THREE.Mesh(
    new THREE.SphereGeometry(0.22, 10, 8),
    new THREE.MeshBasicMaterial({ color: 0xd9f9ff, transparent: true, opacity: 0.85 }),
  );
  spray.position.y = 0.88;
  g.add(plaza, basin, water, spout, spray);
  return g;
}

/** Adorable miniature traffic officer mascot standing on a striped podium waving a baton! */
export function createTrafficOfficerMascot(): {
  group: THREE.Group;
  rightArm: THREE.Group;
} {
  const g = new THREE.Group();
  // Striped traffic podium
  const podium = new THREE.Mesh(
    new THREE.CylinderGeometry(0.42, 0.48, 0.28, 12),
    new THREE.MeshStandardMaterial({ color: 0xfff8eb, roughness: 0.6 }),
  );
  podium.position.y = 0.14;
  podium.castShadow = true;
  const band = new THREE.Mesh(
    new THREE.CylinderGeometry(0.45, 0.46, 0.09, 12),
    new THREE.MeshStandardMaterial({ color: 0x3b82f6, roughness: 0.5 }),
  );
  band.position.y = 0.14;
  g.add(podium, band);

  // Cute chibi navy uniform body
  const body = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.18, 0.24, 6, 10),
    new THREE.MeshStandardMaterial({ color: 0x224c80, roughness: 0.55 }),
  );
  body.position.y = 0.55;
  body.castShadow = true;
  // Bright yellow safety vest stripe
  const vest = new THREE.Mesh(
    new THREE.CylinderGeometry(0.19, 0.19, 0.16, 10),
    new THREE.MeshStandardMaterial({
      color: 0xd9f99d,
      emissive: 0x84cc16,
      emissiveIntensity: 0.25,
      roughness: 0.45,
    }),
  );
  vest.position.y = 0.56;
  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 12, 10),
    new THREE.MeshStandardMaterial({ color: 0xffe2c6, roughness: 0.55 }),
  );
  head.position.y = 0.92;
  const cap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.2, 0.17, 0.11, 10),
    new THREE.MeshStandardMaterial({ color: 0x1d3f6b, roughness: 0.45 }),
  );
  cap.position.y = 1.08;
  const visor = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.04, 0.16),
    new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.3 }),
  );
  visor.position.set(0, 1.03, 0.14);

  // Articulated waving right arm holding a glowing lollipop stop-go baton!
  const rightArm = new THREE.Group();
  rightArm.position.set(0.22, 0.68, 0);
  const arm = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.055, 0.2, 4, 6),
    new THREE.MeshStandardMaterial({ color: 0x224c80, roughness: 0.55 }),
  );
  arm.position.set(0.08, 0.08, 0);
  arm.rotation.z = -0.6;
  const baton = new THREE.Mesh(
    new THREE.CylinderGeometry(0.032, 0.032, 0.34, 8),
    new THREE.MeshStandardMaterial({
      color: 0xff595e,
      emissive: 0xff3b3b,
      emissiveIntensity: 0.7,
      roughness: 0.2,
    }),
  );
  baton.position.set(0.2, 0.28, 0);
  baton.rotation.z = -0.35;
  rightArm.add(arm, baton);

  g.add(body, vest, head, cap, visor, rightArm);
  return { group: g, rightArm };
}

/** Exquisite chibi town resident with colorful winter/sun beanie + pom-pom, scarf, backpack & rosy charm! */
export function createDetailedPedestrian(
  hatHex: number,
  coatHex: number,
  scarfHex: number,
): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.145, 0.22, 6, 10),
    new THREE.MeshStandardMaterial({ color: coatHex, roughness: 0.62 }),
  );
  body.position.y = 0.25;
  body.castShadow = true;

  // Cozy wrap scarf
  const scarf = new THREE.Mesh(
    new THREE.TorusGeometry(0.12, 0.042, 6, 10),
    new THREE.MeshStandardMaterial({ color: scarfHex, roughness: 0.7 }),
  );
  scarf.rotation.x = Math.PI / 2;
  scarf.position.y = 0.43;

  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.145, 12, 10),
    new THREE.MeshStandardMaterial({ color: 0xffe2c6, roughness: 0.55 }),
  );
  head.position.y = 0.56;

  // Cute knit beanie + fluffy pom-pom on top (echoing the hatted penguins in the reference video!)
  const hat = new THREE.Mesh(
    new THREE.SphereGeometry(0.155, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.58),
    new THREE.MeshStandardMaterial({ color: hatHex, roughness: 0.58 }),
  );
  hat.position.y = 0.6;
  const pom = new THREE.Mesh(
    new THREE.SphereGeometry(0.055, 8, 8),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.75 }),
  );
  pom.position.y = 0.77;

  // Tiny dark eyes + rosy cheeks
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x1e293b });
  const eyeGeo = new THREE.SphereGeometry(0.022, 6, 6);
  const eL = new THREE.Mesh(eyeGeo, eyeMat);
  eL.position.set(-0.05, 0.57, 0.13);
  const eR = new THREE.Mesh(eyeGeo, eyeMat);
  eR.position.set(0.05, 0.57, 0.13);

  // Cute stubby coat sleeves + little backpack!
  const armMat = new THREE.MeshStandardMaterial({ color: coatHex, roughness: 0.62 });
  const armGeo = new THREE.CapsuleGeometry(0.04, 0.12, 4, 6);
  const armL = new THREE.Mesh(armGeo, armMat);
  armL.position.set(-0.17, 0.3, 0.01);
  armL.rotation.z = 0.28;
  const armR = new THREE.Mesh(armGeo, armMat);
  armR.position.set(0.17, 0.3, 0.01);
  armR.rotation.z = -0.28;

  const pack = new THREE.Mesh(
    new THREE.BoxGeometry(0.16, 0.18, 0.1),
    new THREE.MeshStandardMaterial({ color: scarfHex, roughness: 0.65 }),
  );
  pack.position.set(0, 0.3, -0.14);

  g.add(body, scarf, head, hat, pom, eL, eR, armL, armR, pack);
  return g;
}

/** Cozy striped miniature market / flower / hot-cocoa kiosk stall with goods counter! */
export function createMarketStall(
  accentHex: number,
  textures: ExtraTexturePack,
): THREE.Group {
  const g = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x9c6644, roughness: 0.78 });
  const creamMat = new THREE.MeshStandardMaterial({ color: 0xfff8eb, roughness: 0.65 });

  // Soft contact shadow
  const sh = new THREE.Mesh(
    new THREE.PlaneGeometry(1.9, 1.5),
    new THREE.MeshBasicMaterial({
      map: textures.shadowTexture,
      transparent: true,
      depthWrite: false,
      opacity: 0.44,
    }),
  );
  sh.rotation.x = -Math.PI / 2;
  sh.position.y = 0.014;
  g.add(sh);

  // Wooden booth counter
  const counter = new THREE.Mesh(createRoundedBoxGeo(1.24, 0.54, 0.72, 0.06, 0.02), woodMat);
  counter.position.set(0, 0.27, 0);
  counter.castShadow = true;
  counter.receiveShadow = true;
  const topSlab = new THREE.Mesh(createRoundedBoxGeo(1.34, 0.08, 0.82, 0.04, 0.02), creamMat);
  topSlab.position.set(0, 0.56, 0);
  g.add(counter, topSlab);

  // 4 corner canopy posts
  for (const sx of [-0.54, 0.54]) {
    for (const sz of [-0.28, 0.28]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.04, 1.12, 6), woodMat);
      post.position.set(sx, 0.76, sz);
      post.castShadow = true;
      g.add(post);
    }
  }

  // Sloped striped canopy roof
  const awning = new THREE.Mesh(
    createRoundedBoxGeo(1.48, 0.14, 1.06, 0.05, 0.02),
    new THREE.MeshStandardMaterial({
      map: textures.stripeTexture,
      color: accentHex,
      roughness: 0.48,
    }),
  );
  awning.position.set(0, 1.32, 0.04);
  awning.rotation.x = 0.16;
  awning.castShadow = true;
  g.add(awning);

  // Colorful tiny goods / pastry / fruit baskets on top of the counter
  const goodsColors = [0xff6b6b, 0xffd166, 0x52b788, 0xff9ebb];
  for (let i = 0; i < 4; i++) {
    const item = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 8, 8),
      new THREE.MeshStandardMaterial({ color: goodsColors[i], roughness: 0.42 }),
    );
    item.scale.set(1.1, 0.75, 1.0);
    item.position.set(-0.39 + i * 0.26, 0.66, 0.08);
    g.add(item);
  }
  return g;
}

/** Charming miniature timber-and-iron park bench. */
export function createParkBench(): THREE.Group {
  const g = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: 0xb67647, roughness: 0.72 });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x2c3e50, roughness: 0.5, metalness: 0.35 });
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.07, 0.32), woodMat);
  seat.position.set(0, 0.26, 0);
  seat.castShadow = true;
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.24, 0.06), woodMat);
  back.position.set(0, 0.44, -0.14);
  back.rotation.x = -0.15;
  back.castShadow = true;
  for (const sx of [-0.38, 0.38]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.26, 0.28), ironMat);
    leg.position.set(sx, 0.13, 0);
    g.add(leg);
  }
  g.add(seat, back);
  return g;
}

/** Crisp cream-white miniature wooden picket fence segment. */
export function createPicketFenceSegment(length = 1.9): THREE.Group {
  const g = new THREE.Group();
  const fenceMat = new THREE.MeshStandardMaterial({ color: 0xfffaf0, roughness: 0.62 });
  const count = Math.max(3, Math.round(length / 0.26));
  const step = length / (count - 1);
  for (let i = 0; i < count; i++) {
    const picket = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.34, 0.05), fenceMat);
    picket.position.set(-length * 0.5 + i * step, 0.17, 0);
    picket.castShadow = true;
    g.add(picket);
  }
  const railTop = new THREE.Mesh(new THREE.BoxGeometry(length, 0.045, 0.04), fenceMat);
  railTop.position.set(0, 0.25, 0);
  const railBot = new THREE.Mesh(new THREE.BoxGeometry(length, 0.045, 0.04), fenceMat);
  railBot.position.set(0, 0.1, 0);
  g.add(railTop, railBot);
  return g;
}

/** Wooden canal pier with bollards and cozy nautical detail. */
export function createCanalPier(textures: ExtraTexturePack): THREE.Group {
  const g = new THREE.Group();
  const deck = new THREE.Mesh(
    new THREE.BoxGeometry(2.2, 0.14, 1.9),
    new THREE.MeshStandardMaterial({ map: textures.woodPlankTexture, roughness: 0.78 }),
  );
  deck.position.set(0, -0.14, 0.85);
  deck.castShadow = true;
  deck.receiveShadow = true;
  g.add(deck);

  const postMat = new THREE.MeshStandardMaterial({ color: 0x7a4e32, roughness: 0.85 });
  for (const sx of [-0.95, 0.95]) {
    for (const sz of [0.2, 1.65]) {
      const pile = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.1, 1.05, 8), postMat);
      pile.position.set(sx, -0.45, sz);
      pile.castShadow = true;
      g.add(pile);
    }
  }
  return g;
}

/** Helper to test road clearance accurately before placing props. */
export function isSpotNearRoad(
  x: number,
  z: number,
  level: LevelConfig,
  clearance = 1.4,
): boolean {
  if (z > level.canalZ - 1.55) return true;
  for (const seg of level.roads) {
    const minX = Math.min(seg.x1, seg.x2) - seg.width * 0.5 - clearance;
    const maxX = Math.max(seg.x1, seg.x2) + seg.width * 0.5 + clearance;
    const minZ = Math.min(seg.z1, seg.z2) - seg.width * 0.5 - clearance;
    const maxZ = Math.max(seg.z1, seg.z2) + seg.width * 0.5 + clearance;
    if (x >= minX && x <= maxX && z >= minZ && z <= maxZ) return true;
  }
  if (level.tramZ !== null && Math.abs(z - level.tramZ) < 0.95 + clearance) {
    return true;
  }
  return false;
}
