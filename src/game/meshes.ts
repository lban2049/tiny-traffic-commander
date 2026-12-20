import * as THREE from 'three';
import { ArticulatedCrowdRig, buildArticulatedCrowd } from './crowdSystem';
import {
  createBalloonCluster,
  createCanalPier,
  createCornerHillCluster,
  createCraftedCottage,
  createDetailedLighthouse,
  createMarketStall,
  createParkBench,
  createPicketFenceSegment,
  createRichTextures,
  createRoundedBoxGeo,
  createSculptedRock,
  createStreetLamp,
  createTownFountain,
  createTrafficOfficerMascot,
  ExtraTexturePack,
  isSpotNearRoad,
} from './dioramaProps';
import { createRng } from './levelGenerator';
import {
  buildSculptedIsland,
  SculptedIslandRig,
  shoreZAt,
  terrainHeightAt,
  WATER_LEVEL_Y,
} from './terrainWater';
import { GateSpec, LevelConfig, ThemePalette, VehicleType } from './types';

export type ProceduralTexturePack = ExtraTexturePack;

export function createProceduralTextures(
  maxAnisotropy: number,
): ProceduralTexturePack {
  return createRichTextures(maxAnisotropy);
}

export interface VehicleVisualRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  wheels: THREE.Object3D[];
  leftBlinker: THREE.Mesh;
  rightBlinker: THREE.Mesh;
  brakeLights: THREE.Mesh[];
  sirenLeft?: THREE.Mesh;
  sirenRight?: THREE.Mesh;
  moodGroup: THREE.Group;
  moodFill: THREE.Mesh;
  moodRingMat: THREE.MeshBasicMaterial;
  breakdownBadge: THREE.Group;
  vipCrown: THREE.Group;
  hitCollider: THREE.Mesh;
  prevSpeed: number;
  prevHeading: number;
  pitchAnim: number;
  rollAnim: number;
}

// Shared static vehicle sub-part geometries & materials
const sharedWheelGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.17, 16);
sharedWheelGeo.rotateZ(Math.PI / 2);
sharedWheelGeo.name = 'shared';
const sharedHubGeo = new THREE.CylinderGeometry(0.115, 0.115, 0.185, 12);
sharedHubGeo.rotateZ(Math.PI / 2);
sharedHubGeo.name = 'shared';
const sharedTireMat = new THREE.MeshStandardMaterial({
  color: 0x26303d,
  roughness: 0.85,
  metalness: 0.05,
});
const sharedHubMat = new THREE.MeshStandardMaterial({
  color: 0xf7f4ec,
  roughness: 0.3,
  metalness: 0.32,
});
const sharedGlassMat = new THREE.MeshStandardMaterial({
  color: 0x2a4a68,
  roughness: 0.1,
  metalness: 0.42,
});
const sharedHeadlightMat = new THREE.MeshStandardMaterial({
  color: 0xfff8cf,
  emissive: 0xffe48f,
  emissiveIntensity: 0.85,
  roughness: 0.15,
});
const sharedChromeMat = new THREE.MeshStandardMaterial({
  color: 0xedf2f7,
  roughness: 0.22,
  metalness: 0.55,
});
const sharedGrilleMat = new THREE.MeshStandardMaterial({
  color: 0x2c394a,
  roughness: 0.55,
  metalness: 0.25,
});

function createWheel(x: number, y: number, z: number): THREE.Group {
  const w = new THREE.Group();
  const tire = new THREE.Mesh(sharedWheelGeo, sharedTireMat);
  tire.castShadow = true;
  const hub = new THREE.Mesh(sharedHubGeo, sharedHubMat);
  w.add(tire, hub);
  w.position.set(x, y, z);
  return w;
}

/**
 * Builds an adorable beveled 10-14 part composite 3D toy vehicle using ExtrudeGeometry
 * with rounded edges, chrome grille, round headlamps, side mirrors, wheel arches, and cute roof props.
 */
export function createVehicleMesh(
  carId: number,
  type: VehicleType,
  colorHex: number,
  length: number,
  width: number,
  textures: ProceduralTexturePack,
): VehicleVisualRig {
  const root = new THREE.Group();
  root.userData.carId = carId;

  // Soft radial contact shadow flush on road
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(width * 1.55, length * 1.32),
    new THREE.MeshBasicMaterial({
      map: textures.shadowTexture,
      transparent: true,
      depthWrite: false,
      opacity: 0.62,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  root.add(shadow);

  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const paintMat = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness: 0.34,
    metalness: 0.08,
  });
  const creamMat = new THREE.MeshStandardMaterial({
    color: 0xfffaf0,
    roughness: 0.45,
    metalness: 0.05,
  });
  const brakeMat = new THREE.MeshStandardMaterial({
    color: 0xe5484d,
    emissive: 0xc92a2a,
    emissiveIntensity: 0.25,
    roughness: 0.22,
  });
  const leftBlinkMat = new THREE.MeshStandardMaterial({
    color: 0xffb703,
    emissive: 0xff9f1c,
    emissiveIntensity: 0.0,
    roughness: 0.2,
  });
  const rightBlinkMat = leftBlinkMat.clone();

  // Beveled plump main chassis (rounded ExtrudeGeometry!)
  const chassisH =
    type === 'bus' ? 0.56 : type === 'bakery' || type === 'ambulance' ? 0.5 : 0.38;
  const chassis = new THREE.Mesh(
    createRoundedBoxGeo(width, chassisH, length, 0.12, 0.055),
    paintMat,
  );
  chassis.position.y = 0.22 + chassisH * 0.5;
  chassis.castShadow = true;
  chassis.receiveShadow = true;
  bodyGroup.add(chassis);

  // Sculpted chrome front & rear bumpers + front radiator grille
  const bumperFront = new THREE.Mesh(
    createRoundedBoxGeo(width * 0.94, 0.13, 0.12, 0.04, 0.025),
    sharedChromeMat,
  );
  bumperFront.position.set(0, 0.25, length * 0.5 + 0.02);
  const bumperRear = bumperFront.clone();
  bumperRear.position.z = -length * 0.5 - 0.02;
  const grille = new THREE.Mesh(
    new THREE.BoxGeometry(width * 0.42, 0.13, 0.05),
    sharedGrilleMat,
  );
  grille.position.set(0, 0.39, length * 0.5 + 0.01);
  bodyGroup.add(bumperFront, bumperRear, grille);

  // Cute rounded side wing mirrors
  const mirrorGeo = new THREE.SphereGeometry(0.065, 8, 8);
  const mirrorL = new THREE.Mesh(mirrorGeo, paintMat);
  mirrorL.position.set(-width * 0.54, 0.22 + chassisH + 0.05, length * 0.14);
  const mirrorR = new THREE.Mesh(mirrorGeo, paintMat);
  mirrorR.position.set(width * 0.54, 0.22 + chassisH + 0.05, length * 0.14);
  bodyGroup.add(mirrorL, mirrorR);

  let sirenLeft: THREE.Mesh | undefined;
  let sirenRight: THREE.Mesh | undefined;

  if (type === 'hatchback' || type === 'taxi') {
    const cabin = new THREE.Mesh(
      createRoundedBoxGeo(width * 0.84, 0.38, length * 0.56, 0.1, 0.05),
      type === 'taxi' ? paintMat : creamMat,
    );
    cabin.position.set(0, 0.22 + chassisH + 0.15, -0.06);
    cabin.castShadow = true;
    bodyGroup.add(cabin);

    // Glossy recessed wrap-around windows
    const glass = new THREE.Mesh(
      createRoundedBoxGeo(width * 0.87, 0.24, length * 0.49, 0.06, 0.02),
      sharedGlassMat,
    );
    glass.position.set(0, 0.22 + chassisH + 0.15, -0.04);
    bodyGroup.add(glass);

    if (type === 'taxi') {
      // Glowing roof TAXI beacon + side checker accent stripe
      const sign = new THREE.Mesh(
        createRoundedBoxGeo(0.4, 0.16, 0.2, 0.04, 0.02),
        new THREE.MeshStandardMaterial({
          color: 0xfff3b0,
          emissive: 0xffd166,
          emissiveIntensity: 0.75,
          roughness: 0.2,
        }),
      );
      sign.position.set(0, 0.22 + chassisH + 0.41, -0.02);
      const checkerBand = new THREE.Mesh(
        new THREE.BoxGeometry(width + 0.02, 0.09, length * 0.86),
        sharedGrilleMat,
      );
      checkerBand.position.set(0, 0.42, 0);
      bodyGroup.add(sign, checkerBand);
    } else {
      // Cute woven roof rack + pastel travel suitcase!
      const rack = new THREE.Mesh(
        new THREE.BoxGeometry(width * 0.68, 0.04, 0.5),
        sharedChromeMat,
      );
      rack.position.set(0, 0.22 + chassisH + 0.36, -0.1);
      const luggage = new THREE.Mesh(
        createRoundedBoxGeo(0.48, 0.16, 0.34, 0.04, 0.02),
        new THREE.MeshStandardMaterial({ color: 0xe89954, roughness: 0.58 }),
      );
      luggage.position.set(0, 0.22 + chassisH + 0.45, -0.12);
      luggage.castShadow = true;
      bodyGroup.add(rack, luggage);
    }
  } else if (type === 'bakery') {
    const topBox = new THREE.Mesh(
      createRoundedBoxGeo(width * 0.94, 0.48, length * 0.88, 0.1, 0.045),
      creamMat,
    );
    topBox.position.set(0, 0.22 + chassisH + 0.2, -0.05);
    topBox.castShadow = true;
    bodyGroup.add(topBox);

    const windshield = new THREE.Mesh(
      createRoundedBoxGeo(width * 0.88, 0.31, 0.18, 0.05, 0.02),
      sharedGlassMat,
    );
    windshield.position.set(0, 0.22 + chassisH + 0.14, length * 0.41);
    bodyGroup.add(windshield);

    // Side serving window awning
    const sideAwning = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.09, length * 0.48),
      new THREE.MeshStandardMaterial({ map: textures.stripeTexture, roughness: 0.45 }),
    );
    sideAwning.position.set(width * 0.52, 0.22 + chassisH + 0.28, -0.12);
    sideAwning.rotation.z = -0.32;
    bodyGroup.add(sideAwning);

    // Adorable double-scoop strawberry & mint ice-cream mascot on roof!
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(0.19, 0.38, 12),
      new THREE.MeshStandardMaterial({ color: 0xe6af6b, roughness: 0.68 }),
    );
    cone.rotation.x = Math.PI;
    cone.position.set(0, 0.22 + chassisH + 0.58, -0.1);
    const scoop1 = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 14, 12),
      new THREE.MeshStandardMaterial({ color: 0xff8fab, roughness: 0.4 }),
    );
    scoop1.position.set(0, 0.22 + chassisH + 0.82, -0.1);
    scoop1.castShadow = true;
    const scoop2 = new THREE.Mesh(
      new THREE.SphereGeometry(0.15, 12, 10),
      new THREE.MeshStandardMaterial({ color: 0x9bf6d0, roughness: 0.4 }),
    );
    scoop2.position.set(0.05, 0.22 + chassisH + 1.02, -0.08);
    bodyGroup.add(cone, scoop1, scoop2);
  } else if (type === 'bus') {
    const upper = new THREE.Mesh(
      createRoundedBoxGeo(width * 0.96, 0.52, length * 0.95, 0.12, 0.05),
      creamMat,
    );
    upper.position.set(0, 0.22 + chassisH + 0.22, 0);
    upper.castShadow = true;
    bodyGroup.add(upper);

    const glassBand = new THREE.Mesh(
      createRoundedBoxGeo(width * 0.99, 0.3, length * 0.84, 0.06, 0.02),
      sharedGlassMat,
    );
    glassBand.position.set(0, 0.22 + chassisH + 0.21, 0.05);
    bodyGroup.add(glassBand);

    // Cute glowing destination sign + twin AC pods on roof
    const destSign = new THREE.Mesh(
      new THREE.BoxGeometry(width * 0.66, 0.1, 0.06),
      new THREE.MeshStandardMaterial({
        color: 0xffd166,
        emissive: 0xffb703,
        emissiveIntensity: 0.7,
      }),
    );
    destSign.position.set(0, 0.22 + chassisH + 0.38, length * 0.48);
    const ac1 = new THREE.Mesh(
      createRoundedBoxGeo(0.56, 0.12, 0.48, 0.04, 0.02),
      sharedChromeMat,
    );
    ac1.position.set(0, 0.22 + chassisH + 0.53, 0.45);
    const ac2 = ac1.clone();
    ac2.position.z = -0.45;
    bodyGroup.add(destSign, ac1, ac2);
  } else {
    // Ambulance
    const topBox = new THREE.Mesh(
      createRoundedBoxGeo(width * 0.94, 0.48, length * 0.88, 0.1, 0.045),
      creamMat,
    );
    topBox.position.set(0, 0.22 + chassisH + 0.2, -0.04);
    topBox.castShadow = true;
    bodyGroup.add(topBox);

    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(width + 0.03, 0.14, length * 0.9),
      new THREE.MeshStandardMaterial({ color: 0xef476f, roughness: 0.38 }),
    );
    stripe.position.set(0, 0.48, 0);
    bodyGroup.add(stripe);

    const windshield = new THREE.Mesh(
      createRoundedBoxGeo(width * 0.88, 0.3, 0.18, 0.05, 0.02),
      sharedGlassMat,
    );
    windshield.position.set(0, 0.22 + chassisH + 0.14, length * 0.42);
    bodyGroup.add(windshield);

    // Dual flashing siren beacons on roof
    sirenLeft = new THREE.Mesh(
      createRoundedBoxGeo(0.24, 0.16, 0.18, 0.04, 0.02),
      new THREE.MeshStandardMaterial({
        color: 0xff3b3b,
        emissive: 0xff2222,
        emissiveIntensity: 1.25,
        roughness: 0.15,
      }),
    );
    sirenLeft.position.set(-0.19, 0.22 + chassisH + 0.51, 0.24);
    sirenRight = new THREE.Mesh(
      createRoundedBoxGeo(0.24, 0.16, 0.18, 0.04, 0.02),
      new THREE.MeshStandardMaterial({
        color: 0x3b82f6,
        emissive: 0x2563eb,
        emissiveIntensity: 1.25,
        roughness: 0.15,
      }),
    );
    sirenRight.position.set(0.19, 0.22 + chassisH + 0.51, 0.24);
    bodyGroup.add(sirenLeft, sirenRight);
  }

  // Round glowing cute headlamps + round brake taillights
  const lampGeo = new THREE.CylinderGeometry(0.085, 0.085, 0.06, 12);
  lampGeo.rotateX(Math.PI / 2);
  const hlL = new THREE.Mesh(lampGeo, sharedHeadlightMat);
  hlL.position.set(-width * 0.33, 0.41, length * 0.5 + 0.01);
  const hlR = hlL.clone();
  hlR.position.x = width * 0.33;
  bodyGroup.add(hlL, hlR);

  const blL = new THREE.Mesh(lampGeo, brakeMat);
  blL.position.set(-width * 0.33, 0.41, -length * 0.5 - 0.01);
  const blR = new THREE.Mesh(lampGeo, brakeMat);
  blR.position.set(width * 0.33, 0.41, -length * 0.5 - 0.01);
  bodyGroup.add(blL, blR);

  const blinkGeo = new THREE.SphereGeometry(0.065, 8, 8);
  const leftBlinker = new THREE.Mesh(blinkGeo, leftBlinkMat);
  leftBlinker.position.set(width * 0.46, 0.42, length * 0.44);
  const rightBlinker = new THREE.Mesh(blinkGeo, rightBlinkMat);
  rightBlinker.position.set(-width * 0.46, 0.42, length * 0.44);
  bodyGroup.add(leftBlinker, rightBlinker);

  // 4 chunky wheels
  const wheelZ = length * 0.31;
  const wheelX = width * 0.48;
  const wheels = [
    createWheel(-wheelX, 0.22, wheelZ),
    createWheel(wheelX, 0.22, wheelZ),
    createWheel(-wheelX, 0.22, -wheelZ),
    createWheel(wheelX, 0.22, -wheelZ),
  ];
  wheels.forEach((w) => root.add(w));

  // Floating 3D patience mood indicator above vehicle roof
  const moodGroup = new THREE.Group();
  const moodY = type === 'bakery' ? 2.1 : type === 'bus' ? 1.82 : 1.54;
  moodGroup.position.set(0, moodY, 0);
  moodGroup.visible = false;
  const moodBack = new THREE.Mesh(
    new THREE.BoxGeometry(0.86, 0.17, 0.16),
    new THREE.MeshBasicMaterial({ color: 0xffffff }),
  );
  const moodRingMat = new THREE.MeshBasicMaterial({ color: 0x22c55e });
  const moodFill = new THREE.Mesh(
    new THREE.BoxGeometry(0.76, 0.1, 0.18),
    moodRingMat,
  );
  moodGroup.add(moodBack, moodFill);
  root.add(moodGroup);

  // Floating breakdown hazard marker (visible when car stalls — click to repair!)
  const breakdownBadge = new THREE.Group();
  breakdownBadge.position.set(0, moodY + 0.36, 0);
  breakdownBadge.visible = false;
  const hazardTri = new THREE.Mesh(
    new THREE.ConeGeometry(0.32, 0.52, 3),
    new THREE.MeshStandardMaterial({
      color: 0xff6b2b,
      emissive: 0xea580c,
      emissiveIntensity: 0.72,
      roughness: 0.28,
    }),
  );
  const hazardBar = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 0.22, 0.36),
    new THREE.MeshBasicMaterial({ color: 0xffffff }),
  );
  hazardBar.position.y = 0.02;
  breakdownBadge.add(hazardTri, hazardBar);
  root.add(breakdownBadge);

  // Gleaming golden VIP convoy crown emblem above roof
  const vipCrown = new THREE.Group();
  vipCrown.position.set(0, moodY + 0.14, 0);
  vipCrown.visible = false;
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xffd166,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.58,
    roughness: 0.22,
    metalness: 0.5,
  });
  const crownBase = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.2, 0.14, 6),
    goldMat,
  );
  const crownGem = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.14, 0),
    new THREE.MeshStandardMaterial({
      color: 0xfffbeb,
      emissive: 0xfde68a,
      emissiveIntensity: 0.85,
      roughness: 0.15,
    }),
  );
  crownGem.position.y = 0.16;
  vipCrown.add(crownBase, crownGem);
  root.add(vipCrown);

  // Generous invisible hit collider on layer 1 for easy clicking to boost/repair
  const hitCollider = new THREE.Mesh(
    new THREE.BoxGeometry(width * 1.45, 1.35, length * 1.25),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitCollider.position.y = 0.65;
  hitCollider.layers.set(1);
  hitCollider.userData = { interactType: 'car', carId };
  root.add(hitCollider);

  return {
    root,
    bodyGroup,
    wheels,
    leftBlinker,
    rightBlinker,
    brakeLights: [blL, blR],
    sirenLeft,
    sirenRight,
    moodGroup,
    moodFill,
    moodRingMat,
    breakdownBadge,
    vipCrown,
    hitCollider,
    prevSpeed: 0,
    prevHeading: 0,
    pitchAnim: 0,
    rollAnim: 0,
  };
}

export interface TramVisualRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
}

/**
 * Miniature vintage red-and-cream storybook streetcar (aligned along +X axis).
 */
export function createTramMesh(textures: ProceduralTexturePack): TramVisualRig {
  const root = new THREE.Group();

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(5.1, 1.85),
    new THREE.MeshBasicMaterial({
      map: textures.shadowTexture,
      transparent: true,
      depthWrite: false,
      opacity: 0.58,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  root.add(shadow);

  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const redMat = new THREE.MeshStandardMaterial({
    color: 0xd94848,
    roughness: 0.34,
    metalness: 0.12,
  });
  const creamMat = new THREE.MeshStandardMaterial({
    color: 0xfff7e6,
    roughness: 0.42,
    metalness: 0.05,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: 0x5c6878,
    roughness: 0.55,
    metalness: 0.25,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xf4c44e,
    roughness: 0.25,
    metalness: 0.65,
  });

  // Lower crimson carriage body
  const lower = new THREE.Mesh(
    createRoundedBoxGeo(4.35, 0.54, 1.24, 0.14, 0.05),
    redMat,
  );
  lower.position.y = 0.48;
  lower.castShadow = true;
  lower.receiveShadow = true;
  bodyGroup.add(lower);

  // Cream upper cabin + panoramic dark glass window strip
  const upper = new THREE.Mesh(
    createRoundedBoxGeo(4.18, 0.62, 1.18, 0.12, 0.045),
    creamMat,
  );
  upper.position.y = 1.02;
  upper.castShadow = true;
  bodyGroup.add(upper);

  const glass = new THREE.Mesh(
    createRoundedBoxGeo(3.96, 0.36, 1.22, 0.06, 0.02),
    sharedGlassMat,
  );
  glass.position.y = 1.02;
  bodyGroup.add(glass);

  // Curved clerestory roof
  const roof = new THREE.Mesh(
    createRoundedBoxGeo(4.24, 0.18, 1.26, 0.1, 0.04),
    roofMat,
  );
  roof.position.y = 1.38;
  roof.castShadow = true;
  bodyGroup.add(roof);

  // Overhead pantograph arm & brass bell dome
  const pantoBase = new THREE.Mesh(
    new THREE.BoxGeometry(0.75, 0.1, 0.52),
    sharedChromeMat,
  );
  pantoBase.position.y = 1.5;
  const pantoArmA = new THREE.Mesh(
    new THREE.BoxGeometry(0.06, 0.52, 0.06),
    sharedChromeMat,
  );
  pantoArmA.position.set(-0.18, 1.72, 0);
  pantoArmA.rotation.z = -0.35;
  const pantoArmB = pantoArmA.clone();
  pantoArmB.position.set(0.18, 1.72, 0);
  pantoArmB.rotation.z = 0.35;
  const pantoTop = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.05, 0.88),
    brassMat,
  );
  pantoTop.position.y = 1.95;
  bodyGroup.add(pantoBase, pantoArmA, pantoArmB, pantoTop);

  // Warm glowing headlamps at both ends (+X and -X)
  const lampGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.08, 12);
  lampGeo.rotateZ(Math.PI / 2);
  const frontLamp = new THREE.Mesh(lampGeo, sharedHeadlightMat);
  frontLamp.position.set(2.2, 0.55, 0);
  const backLamp = frontLamp.clone();
  backLamp.position.x = -2.2;
  bodyGroup.add(frontLamp, backLamp);

  // Brass bumper guards
  const bumpGeo = createRoundedBoxGeo(0.14, 0.16, 1.12, 0.04, 0.02);
  const bF = new THREE.Mesh(bumpGeo, brassMat);
  bF.position.set(2.22, 0.28, 0);
  const bB = bF.clone();
  bB.position.x = -2.22;
  bodyGroup.add(bF, bB);

  // Steel bogie wheels resting on rails
  const bogieGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.12, 12);
  bogieGeo.rotateX(Math.PI / 2);
  for (const wx of [-1.45, -0.85, 0.85, 1.45]) {
    for (const wz of [-0.42, 0.42]) {
      const wheel = new THREE.Mesh(bogieGeo, sharedTireMat);
      wheel.position.set(wx, 0.18, wz);
      root.add(wheel);
    }
  }

  return { root, bodyGroup };
}

export interface GateVisualRig {
  gateId: string;
  intersectionId: string;
  root: THREE.Group;
  redLampMat: THREE.MeshStandardMaterial;
  yellowLampMat: THREE.MeshStandardMaterial;
  greenLampMat: THREE.MeshStandardMaterial;
  pedWalkLampMat: THREE.MeshStandardMaterial;
  pedStopLampMat: THREE.MeshStandardMaterial;
  roadBarMat: THREE.MeshBasicMaterial;
  hitCollider: THREE.Mesh;
}

export interface IntersectionVisualRig {
  intersectionId: string;
  root: THREE.Group;
  badgeSprite: THREE.Sprite;
  hoverRing: THREE.Mesh;
  ewFlowMat: THREE.MeshBasicMaterial;
  nsFlowMat: THREE.MeshBasicMaterial;
  walkRingMat: THREE.MeshBasicMaterial;
  hitCollider: THREE.Mesh;
}

/**
 * Builds a realistic miniature L-shaped cantilever 3-color traffic light mast:
 * - No barrier arms! Clean urban steel pole with overhead cantilever arm
 * - 3 distinct Red / Yellow / Green glowing signal lenses (readable from isometric angles)
 * - Sidewalk-mounted Pedestrian Walk / Stop signal box beside the zebra crosswalk
 * - Flush illuminated stop-line & directional chevron on the asphalt
 */
export function createGateMesh(
  spec: GateSpec,
  _textures: ProceduralTexturePack,
): GateVisualRig {
  const root = new THREE.Group();
  root.position.set(spec.x, 0, spec.z);
  root.rotation.y = Math.atan2(spec.dirX, spec.dirZ);

  // Flush illuminated road stop-line + directional chevron cleanly above asphalt (y = 0.086)
  const roadBarMat = new THREE.MeshBasicMaterial({
    color: spec.initialGreen ? 0x16c768 : 0xf03e3e,
    transparent: true,
    opacity: 0.94,
  });
  const stopBar = new THREE.Mesh(new THREE.PlaneGeometry(1.44, 0.22), roadBarMat);
  stopBar.rotation.x = -Math.PI / 2;
  stopBar.position.set(0, 0.086, 0);
  root.add(stopBar);

  const arrowShape = new THREE.Shape();
  arrowShape.moveTo(0, 0.42);
  arrowShape.lineTo(0.32, 0.04);
  arrowShape.lineTo(0.13, 0.04);
  arrowShape.lineTo(0.13, -0.32);
  arrowShape.lineTo(-0.13, -0.32);
  arrowShape.lineTo(-0.13, 0.04);
  arrowShape.lineTo(-0.32, 0.04);
  arrowShape.closePath();
  const arrowGeo = new THREE.ShapeGeometry(arrowShape);
  arrowGeo.rotateX(Math.PI / 2);
  const arrowMesh = new THREE.Mesh(arrowGeo, roadBarMat);
  arrowMesh.position.set(0, 0.088, -0.82);
  root.add(arrowMesh);

  // Sidewalk-anchored L-shaped cantilever mast
  const postX = -1.08;
  const poleMat = new THREE.MeshStandardMaterial({
    color: 0x35475c,
    roughness: 0.42,
    metalness: 0.28,
  });
  const housingMat = new THREE.MeshStandardMaterial({
    color: 0x222f40,
    roughness: 0.38,
    metalness: 0.22,
  });

  // Stone base plinth
  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.29, 0.32, 10),
    new THREE.MeshLambertMaterial({ color: 0xe6edf5 }),
  );
  base.position.set(postX, 0.16, 0);
  base.castShadow = true;
  root.add(base);

  // Vertical steel pole
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.068, 0.078, 2.52, 10),
    poleMat,
  );
  pole.position.set(postX, 1.38, 0);
  pole.castShadow = true;
  root.add(pole);

  // Decorative elbow joint + horizontal cantilever overhead arm extending over the lane
  const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.095, 8, 8), poleMat);
  elbow.position.set(postX, 2.62, 0);
  root.add(elbow);

  const armLen = 1.28;
  const overheadArm = new THREE.Mesh(
    new THREE.CylinderGeometry(0.056, 0.064, armLen, 10),
    poleMat,
  );
  overheadArm.rotation.z = Math.PI / 2;
  overheadArm.position.set(postX + armLen * 0.5, 2.62, 0);
  overheadArm.castShadow = true;
  root.add(overheadArm);

  // Horizontal 3-color signal housing hanging cleanly over the approach lane
  const headX = postX + 0.88;
  const headY = 2.34;
  const headBox = new THREE.Mesh(
    createRoundedBoxGeo(1.16, 0.4, 0.3, 0.05, 0.025),
    housingMat,
  );
  headBox.position.set(headX, headY, 0);
  headBox.castShadow = true;
  root.add(headBox);

  // Crisp sunny-yellow top visor cap matching storybook city style
  const visorCap = new THREE.Mesh(
    createRoundedBoxGeo(1.22, 0.075, 0.36, 0.03, 0.015),
    new THREE.MeshLambertMaterial({ color: 0xffc83d }),
  );
  visorCap.position.set(headX, headY + 0.21, 0);
  root.add(visorCap);

  // 3 distinct glowing circular lenses (RED / YELLOW / GREEN) protruding front & back for instant isometric readability
  const redLampMat = new THREE.MeshStandardMaterial({
    color: 0xff3b3b,
    emissive: 0xff2222,
    emissiveIntensity: 1.45,
    roughness: 0.16,
  });
  const yellowLampMat = new THREE.MeshStandardMaterial({
    color: 0x5c4b1e,
    emissive: 0xffb703,
    emissiveIntensity: 0.0,
    roughness: 0.16,
  });
  const greenLampMat = new THREE.MeshStandardMaterial({
    color: 0x1e4731,
    emissive: 0x14d468,
    emissiveIntensity: 0.0,
    roughness: 0.16,
  });

  const lensGeo = new THREE.CylinderGeometry(0.132, 0.132, 0.38, 16);
  lensGeo.rotateX(Math.PI / 2);

  const redLens = new THREE.Mesh(lensGeo, redLampMat);
  redLens.position.set(headX - 0.34, headY, 0);
  const yellowLens = new THREE.Mesh(lensGeo, yellowLampMat);
  yellowLens.position.set(headX, headY, 0);
  const greenLens = new THREE.Mesh(lensGeo, greenLampMat);
  greenLens.position.set(headX + 0.34, headY, 0);
  root.add(redLens, yellowLens, greenLens);

  // Sidewalk Pedestrian Walk/Stop Signal Box mounted lower on the pole beside the zebra crosswalk
  const pedBox = new THREE.Mesh(
    createRoundedBoxGeo(0.24, 0.44, 0.24, 0.03, 0.015),
    housingMat,
  );
  pedBox.position.set(postX, 1.24, 0.14);
  pedBox.castShadow = true;
  root.add(pedBox);

  const pedStopLampMat = new THREE.MeshStandardMaterial({
    color: 0x5c2b2e,
    emissive: 0xff4d4f,
    emissiveIntensity: 0.0,
    roughness: 0.2,
  });
  const pedWalkLampMat = new THREE.MeshStandardMaterial({
    color: 0x22dd77,
    emissive: 0x16c768,
    emissiveIntensity: 1.15,
    roughness: 0.2,
  });

  const pedLensGeo = new THREE.CylinderGeometry(0.075, 0.075, 0.28, 12);
  pedLensGeo.rotateZ(Math.PI / 2);
  const pedStopLens = new THREE.Mesh(pedLensGeo, pedStopLampMat);
  pedStopLens.position.set(postX, 1.34, 0.14);
  const pedWalkLens = new THREE.Mesh(pedLensGeo, pedWalkLampMat);
  pedWalkLens.position.set(postX, 1.14, 0.14);
  root.add(pedStopLens, pedWalkLens);

  // Clicking the signal mast toggles its parent intersection phase
  const hitCollider = new THREE.Mesh(
    new THREE.BoxGeometry(2.1, 3.1, 1.9),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitCollider.position.set(-0.45, 1.5, 0);
  hitCollider.layers.set(1);
  hitCollider.userData = {
    interactType: 'intersection',
    intersectionId: spec.intersectionId,
  };
  root.add(hitCollider);

  return {
    gateId: spec.id,
    intersectionId: spec.intersectionId,
    root,
    redLampMat,
    yellowLampMat,
    greenLampMat,
    pedWalkLampMat,
    pedStopLampMat,
    roadBarMat,
    hitCollider,
  };
}

/**
 * Clickable Intersection Controller Hub placed cleanly at each crossroad center:
 * - Soft glowing asphalt flow strips (EW vs NS) + emerald pedestrian-walk ring during all_red
 * - Hover highlight halo + upright numbered hotkey badge [1], [2]
 */
export function createIntersectionHubMesh(
  id: string,
  index: number,
  x: number,
  z: number,
  halfSize: number,
  textures: ProceduralTexturePack,
): IntersectionVisualRig {
  const root = new THREE.Group();
  root.position.set(x, 0, z);

  // Subtle asphalt directional flow ribbons right on the intersection pad
  const ewFlowMat = new THREE.MeshBasicMaterial({
    color: 0x22dd77,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
  });
  const nsFlowMat = new THREE.MeshBasicMaterial({
    color: 0x22dd77,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
  });

  const stripLen = halfSize * 1.48;
  const ewStrip = new THREE.Mesh(new THREE.PlaneGeometry(stripLen, 0.34), ewFlowMat);
  ewStrip.rotation.x = -Math.PI / 2;
  ewStrip.position.y = 0.068;
  const nsStrip = new THREE.Mesh(new THREE.PlaneGeometry(0.34, stripLen), nsFlowMat);
  nsStrip.rotation.x = -Math.PI / 2;
  nsStrip.position.y = 0.069;
  root.add(ewStrip, nsStrip);

  // Emerald walk-phase perimeter ring when all-red pedestrian phase is active
  const walkRingMat = new THREE.MeshBasicMaterial({
    color: 0x34d399,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
  });
  const walkRing = new THREE.Mesh(
    new THREE.RingGeometry(halfSize * 0.72, halfSize * 0.88, 28),
    walkRingMat,
  );
  walkRing.rotation.x = -Math.PI / 2;
  walkRing.position.y = 0.074;
  root.add(walkRing);

  // Interactive hover highlight halo
  const hoverRing = new THREE.Mesh(
    new THREE.RingGeometry(halfSize * 0.92, halfSize * 1.08, 32),
    new THREE.MeshBasicMaterial({
      color: 0xffd166,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
    }),
  );
  hoverRing.rotation.x = -Math.PI / 2;
  hoverRing.position.y = 0.078;
  root.add(hoverRing);

  // Crisp numbered intersection hotkey badge [1], [2] anchored close to road center (no isometric offset drift)
  const badgeTex = textures.badgeTextures.get(index);
  const badgeSprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: badgeTex,
      transparent: true,
      depthTest: false,
    }),
  );
  badgeSprite.position.set(0, 0.68, 0);
  badgeSprite.scale.set(0.8, 0.8, 1);
  badgeSprite.renderOrder = 5;
  root.add(badgeSprite);

  // Generous invisible click collider spanning the whole intersection box
  const hitCollider = new THREE.Mesh(
    new THREE.BoxGeometry(halfSize * 2.1, 2.8, halfSize * 2.1),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitCollider.position.set(0, 1.2, 0);
  hitCollider.layers.set(1);
  hitCollider.userData = {
    interactType: 'intersection',
    intersectionId: id,
  };
  root.add(hitCollider);

  return {
    intersectionId: id,
    root,
    badgeSprite,
    hoverRing,
    ewFlowMat,
    nsFlowMat,
    walkRingMat,
    hitCollider,
  };
}

export interface CrosswalkPedestrianRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftFoot: THREE.Mesh;
  rightFoot: THREE.Mesh;
  flagClothMat: THREE.MeshLambertMaterial;
  moodGroup: THREE.Group;
  moodFill: THREE.Mesh;
  moodFillMat: THREE.MeshBasicMaterial;
}

/**
 * Interactive crosswalk villager with a raised bright yellow safety flag so players can
 * spot waiting & crossing pedestrians instantly from the orthographic miniature view.
 */
export function createCrosswalkPedestrianMesh(
  coatHex: number,
  hatHex: number,
  textures: ProceduralTexturePack,
): CrosswalkPedestrianRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  // Soft ground shadow
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(0.68, 0.68),
    new THREE.MeshBasicMaterial({
      map: textures.shadowTexture,
      transparent: true,
      depthWrite: false,
      opacity: 0.45,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.015;
  root.add(shadow);

  const coatMat = new THREE.MeshLambertMaterial({ color: coatHex });
  const hatMat = new THREE.MeshLambertMaterial({ color: hatHex });
  const skinMat = new THREE.MeshLambertMaterial({ color: 0xffd7ba });
  const scarfMat = new THREE.MeshLambertMaterial({ color: 0xfff8eb });
  const shoeMat = new THREE.MeshLambertMaterial({ color: 0x3b2f2f });
  const eyeMat = new THREE.MeshLambertMaterial({ color: 0x1e293b });
  const cheekMat = new THREE.MeshLambertMaterial({ color: 0xff8fa3 });

  // Coat torso
  const torso = new THREE.Mesh(
    new THREE.CylinderGeometry(0.115, 0.165, 0.34, 10),
    coatMat,
  );
  torso.position.y = 0.28;
  torso.castShadow = true;
  bodyGroup.add(torso);

  // Cozy scarf collar
  const scarf = new THREE.Mesh(
    new THREE.TorusGeometry(0.105, 0.038, 7, 12),
    scarfMat,
  );
  scarf.rotation.x = Math.PI / 2;
  scarf.position.y = 0.45;
  bodyGroup.add(scarf);

  // Tiny school/market backpack
  const pack = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.19, 0.1),
    new THREE.MeshLambertMaterial({ color: 0xe3b26f }),
  );
  pack.position.set(0, 0.31, -0.14);
  pack.castShadow = true;
  bodyGroup.add(pack);

  // Head + rosy cheeks + eyes
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.155, 10, 8), skinMat);
  head.position.y = 0.61;
  head.castShadow = true;
  bodyGroup.add(head);

  const eyeGeo = new THREE.SphereGeometry(0.022, 6, 5);
  const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
  eyeL.position.set(-0.052, 0.625, 0.138);
  const eyeR = new THREE.Mesh(eyeGeo, eyeMat);
  eyeR.position.set(0.052, 0.625, 0.138);
  bodyGroup.add(eyeL, eyeR);

  const cheekGeo = new THREE.SphereGeometry(0.026, 6, 5);
  const cheekL = new THREE.Mesh(cheekGeo, cheekMat);
  cheekL.position.set(-0.088, 0.59, 0.12);
  const cheekR = new THREE.Mesh(cheekGeo, cheekMat);
  cheekR.position.set(0.088, 0.59, 0.12);
  bodyGroup.add(cheekL, cheekR);

  // Beanie + pom-pom
  const beanie = new THREE.Mesh(
    new THREE.SphereGeometry(0.16, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.56),
    hatMat,
  );
  beanie.position.y = 0.64;
  beanie.castShadow = true;
  const pom = new THREE.Mesh(new THREE.SphereGeometry(0.052, 7, 6), scarfMat);
  pom.position.y = 0.815;
  bodyGroup.add(beanie, pom);

  // Articulated Left Arm
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.165, 0.42, 0);
  const armMeshL = new THREE.Mesh(
    new THREE.CylinderGeometry(0.04, 0.036, 0.22, 7),
    coatMat,
  );
  armMeshL.position.y = -0.1;
  const handL = new THREE.Mesh(new THREE.SphereGeometry(0.044, 6, 6), scarfMat);
  handL.position.y = -0.21;
  leftArm.add(armMeshL, handL);
  bodyGroup.add(leftArm);

  // Articulated Right Arm holding a bright sunny-yellow crosswalk safety flag!
  const rightArm = new THREE.Group();
  rightArm.position.set(0.165, 0.42, 0);
  const armMeshR = new THREE.Mesh(
    new THREE.CylinderGeometry(0.04, 0.036, 0.22, 7),
    coatMat,
  );
  armMeshR.position.y = -0.1;
  const handR = new THREE.Mesh(new THREE.SphereGeometry(0.044, 6, 6), scarfMat);
  handR.position.y = -0.21;
  rightArm.add(armMeshR, handR);

  // Yellow safety crosswalk flag (lifted high when crossing or signaling!)
  const flagGroup = new THREE.Group();
  flagGroup.position.set(0, -0.2, 0.04);
  flagGroup.rotation.x = Math.PI; // points upward when arm raises!
  const flagPole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.016, 0.016, 0.62, 6),
    new THREE.MeshLambertMaterial({ color: 0xffffff }),
  );
  flagPole.position.y = 0.28;
  const flagClothMat = new THREE.MeshLambertMaterial({
    color: 0xffd22b,
    emissive: 0xffb703,
    emissiveIntensity: 0.25,
    side: THREE.DoubleSide,
  });
  const flagCloth = new THREE.Mesh(
    new THREE.ConeGeometry(0.16, 0.34, 3),
    flagClothMat,
  );
  flagCloth.rotation.z = -Math.PI / 2;
  flagCloth.position.set(0.16, 0.46, 0);
  flagGroup.add(flagPole, flagCloth);
  rightArm.add(flagGroup);
  bodyGroup.add(rightArm);

  // Stepping feet
  const footGeo = new THREE.SphereGeometry(0.062, 7, 6);
  footGeo.scale(0.85, 0.65, 1.35);
  const leftFoot = new THREE.Mesh(footGeo, shoeMat);
  leftFoot.position.set(-0.075, 0.042, 0.02);
  const rightFoot = new THREE.Mesh(footGeo, shoeMat);
  rightFoot.position.set(0.075, 0.042, 0.02);
  bodyGroup.add(leftFoot, rightFoot);

  // Subtle floating status/patience bar above head when waiting impatiently
  const moodGroup = new THREE.Group();
  moodGroup.position.set(0, 1.24, 0);
  moodGroup.visible = false;
  const moodBg = new THREE.Mesh(
    new THREE.PlaneGeometry(0.66, 0.13),
    new THREE.MeshBasicMaterial({ color: 0x1e293b, side: THREE.DoubleSide }),
  );
  const moodFillMat = new THREE.MeshBasicMaterial({
    color: 0xfacc15,
    side: THREE.DoubleSide,
  });
  const moodFill = new THREE.Mesh(new THREE.PlaneGeometry(0.58, 0.08), moodFillMat);
  moodFill.position.z = 0.01;
  moodGroup.add(moodBg, moodFill);
  root.add(moodGroup);

  bodyGroup.scale.setScalar(1.16);

  return {
    root,
    bodyGroup,
    leftArm,
    rightArm,
    leftFoot,
    rightFoot,
    flagClothMat,
    moodGroup,
    moodFill,
    moodFillMat,
  };
}

export interface AnimatedPropRef {
  windmillBlades?: THREE.Object3D;
  beaconLight?: THREE.Object3D;
  ducky?: THREE.Object3D;
  sailboat?: THREE.Object3D;
  officerArm?: THREE.Object3D;
  officerGroup?: THREE.Object3D;
  balloons: { obj: THREE.Object3D; baseY: number }[];
  flags: THREE.Object3D[];
  trees: THREE.Object3D[];
  clouds: { group: THREE.Group; baseX: number; speed: number; phase: number }[];
  chimneyTops: THREE.Vector3[];
  tramCrossingLamps: THREE.MeshStandardMaterial[];
  islandRig?: SculptedIslandRig;
  crowdRig?: ArticulatedCrowdRig;
  dispose: () => void;
}

function createWindmillLandmark(
  roofHex: number,
  textures: ProceduralTexturePack,
): { group: THREE.Group; blades: THREE.Object3D } {
  const g = new THREE.Group();
  const sh = new THREE.Mesh(
    new THREE.PlaneGeometry(3.1, 3.1),
    new THREE.MeshBasicMaterial({
      map: textures.shadowTexture,
      transparent: true,
      depthWrite: false,
      opacity: 0.45,
    }),
  );
  sh.rotation.x = -Math.PI / 2;
  sh.position.y = 0.015;
  g.add(sh);

  const stonePlinth = new THREE.Mesh(
    new THREE.CylinderGeometry(0.95, 1.12, 0.55, 10),
    new THREE.MeshStandardMaterial({ color: 0xbac3cc, roughness: 0.85 }),
  );
  stonePlinth.position.y = 0.27;
  stonePlinth.castShadow = true;
  g.add(stonePlinth);

  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(0.58, 0.92, 2.35, 12),
    new THREE.MeshStandardMaterial({ color: 0xfff8eb, roughness: 0.68 }),
  );
  body.position.y = 1.65;
  body.castShadow = true;
  g.add(body);

  const door = new THREE.Mesh(
    new THREE.BoxGeometry(0.36, 0.56, 0.14),
    new THREE.MeshStandardMaterial({ color: 0x8f553c, roughness: 0.65 }),
  );
  door.position.set(0, 0.85, 0.88);
  g.add(door);

  const cap = new THREE.Mesh(
    new THREE.ConeGeometry(0.76, 0.85, 12),
    new THREE.MeshStandardMaterial({ color: roofHex, roughness: 0.48 }),
  );
  cap.position.y = 3.22;
  cap.castShadow = true;
  g.add(cap);

  const blades = new THREE.Group();
  blades.position.set(0, 2.6, 0.68);
  const hub = new THREE.Mesh(
    new THREE.CylinderGeometry(0.15, 0.15, 0.22, 10),
    new THREE.MeshStandardMaterial({ color: 0x7c4d3a, roughness: 0.6 }),
  );
  hub.rotation.x = Math.PI / 2;
  blades.add(hub);

  const sailMat = new THREE.MeshStandardMaterial({ color: 0xffd166, roughness: 0.52 });
  const armMat = new THREE.MeshStandardMaterial({ color: 0x7a4e36, roughness: 0.7 });
  for (let i = 0; i < 4; i++) {
    const arm = new THREE.Group();
    arm.rotation.z = (i * Math.PI) / 2;
    const spar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.48, 0.06), armMat);
    spar.position.y = 0.74;
    const sail = new THREE.Mesh(new THREE.BoxGeometry(0.36, 1.04, 0.04), sailMat);
    sail.position.set(0.2, 0.84, 0.02);
    sail.castShadow = true;
    arm.add(spar, sail);
    blades.add(arm);
  }
  g.add(blades);
  return { group: g, blades };
}

function createLushTree(
  foliageHex: number,
  isSnowy: boolean,
  textures: ProceduralTexturePack,
  scale = 1,
): THREE.Group {
  const g = new THREE.Group();

  const sh = new THREE.Mesh(
    new THREE.PlaneGeometry(1.45, 1.45),
    new THREE.MeshBasicMaterial({
      map: textures.shadowTexture,
      transparent: true,
      depthWrite: false,
      opacity: 0.42,
    }),
  );
  sh.rotation.x = -Math.PI / 2;
  sh.position.y = 0.015;
  g.add(sh);

  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.19, 0.85, 8),
    new THREE.MeshLambertMaterial({ color: 0x805334 }),
  );
  trunk.position.y = 0.25; // Roots down to -0.175 for sloped hills
  trunk.castShadow = true;
  g.add(trunk);

  const leafMat = new THREE.MeshLambertMaterial({ color: foliageHex });

  if (isSnowy) {
    // 4-tier snow-dusted alpine pine tree
    const tiers = [
      { r: 0.62, h: 0.8, y: 0.86 },
      { r: 0.5, h: 0.72, y: 1.3 },
      { r: 0.36, h: 0.62, y: 1.68 },
    ];
    for (const t of tiers) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(t.r, t.h, 8), leafMat);
      cone.position.y = t.y;
      cone.castShadow = true;
      cone.receiveShadow = true;
      g.add(cone);
    }
    const snowCap = new THREE.Mesh(
      new THREE.ConeGeometry(0.27, 0.44, 8),
      new THREE.MeshLambertMaterial({ color: 0xf7fbff }),
    );
    snowCap.position.y = 1.92;
    g.add(snowCap);
  } else {
    // Multi-cluster fluffy sculptural canopy (4 overlapping puffs!)
    const puffs = [
      { x: 0, y: 0.98, z: 0, r: 0.52 },
      { x: 0.28, y: 1.15, z: 0.14, r: 0.38 },
      { x: -0.25, y: 1.08, z: -0.15, r: 0.36 },
      { x: 0.04, y: 1.38, z: -0.05, r: 0.34 },
    ];
    for (const p of puffs) {
      const mesh = new THREE.Mesh(new THREE.DodecahedronGeometry(p.r, 1), leafMat);
      mesh.position.set(p.x, p.y, p.z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      g.add(mesh);
    }
  }

  g.scale.setScalar(scale);
  return g;
}

function createFlowerBush(bushHex: number, bloomHex: number): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshLambertMaterial({ color: bushHex });
  const b1 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28, 1), mat);
  b1.position.set(0, 0.18, 0);
  b1.castShadow = true;
  b1.receiveShadow = true;
  const b2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22, 1), mat);
  b2.position.set(0.22, 0.15, 0.08);
  g.add(b1, b2);

  const fMat = new THREE.MeshLambertMaterial({ color: bloomHex });
  const spots = [
    { x: 0.05, y: 0.38, z: 0.16 },
    { x: -0.16, y: 0.32, z: -0.08 },
    { x: 0.28, y: 0.3, z: 0.06 },
  ];
  for (const s of spots) {
    const fl = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 6), fMat);
    fl.position.set(s.x, s.y, s.z);
    g.add(fl);
  }
  return g;
}

function createRubberDucky(): THREE.Group {
  const g = new THREE.Group();
  const yellowMat = new THREE.MeshStandardMaterial({ color: 0xffd633, roughness: 0.25 });
  const beakMat = new THREE.MeshStandardMaterial({ color: 0xff7b29, roughness: 0.35 });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), yellowMat);
  body.scale.set(1, 0.78, 1.28);
  body.position.y = 0.16;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.21, 12, 10), yellowMat);
  head.position.set(0, 0.44, 0.22);
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.17, 8), beakMat);
  beak.rotation.x = Math.PI / 2;
  beak.position.set(0, 0.41, 0.44);
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.19, 6), yellowMat);
  tail.rotation.x = -0.7;
  tail.position.set(0, 0.29, -0.35);
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x1e293b });
  const eL = new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 6), eyeMat);
  eL.position.set(-0.11, 0.48, 0.35);
  const eR = eL.clone();
  eR.position.x = 0.11;
  g.add(body, head, beak, tail, eL, eR);
  return g;
}

function createSnowman(): THREE.Group {
  const g = new THREE.Group();
  const snowMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.65 });
  const b1 = new THREE.Mesh(new THREE.SphereGeometry(0.4, 12, 10), snowMat);
  b1.position.y = 0.36;
  b1.castShadow = true;
  const b2 = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), snowMat);
  b2.position.y = 0.88;
  b2.castShadow = true;
  const scarf = new THREE.Mesh(
    new THREE.TorusGeometry(0.22, 0.055, 6, 12),
    new THREE.MeshStandardMaterial({ color: 0xe63946, roughness: 0.65 }),
  );
  scarf.rotation.x = Math.PI / 2;
  scarf.position.y = 0.68;
  const nose = new THREE.Mesh(
    new THREE.ConeGeometry(0.06, 0.22, 8),
    new THREE.MeshStandardMaterial({ color: 0xff7b29, roughness: 0.5 }),
  );
  nose.rotation.x = Math.PI / 2;
  nose.position.set(0, 0.88, 0.3);
  const crown = new THREE.Mesh(
    new THREE.CylinderGeometry(0.15, 0.12, 0.15, 6),
    new THREE.MeshStandardMaterial({ color: 0xffca3a, roughness: 0.22, metalness: 0.45 }),
  );
  crown.position.y = 1.18;
  g.add(b1, b2, scarf, nose, crown);
  return g;
}

function createFluffyCloud(): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.9,
    transparent: true,
    opacity: 0.82,
  });
  const puffs = [
    { x: 0, y: 0, z: 0, r: 0.65 },
    { x: 0.55, y: -0.08, z: 0.1, r: 0.48 },
    { x: -0.52, y: -0.06, z: -0.08, r: 0.5 },
    { x: 0.15, y: 0.22, z: -0.1, r: 0.44 },
  ];
  for (const p of puffs) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(p.r, 10, 8), mat);
    m.position.set(p.x, p.y, p.z);
    g.add(m);
  }
  return g;
}

/**
 * Builds the exquisitely crafted miniature 3D diorama:
 * - Layered cutaway island slab + luminous water caustics canal + floating ducky & sailboat
 * - Sculpted back-corner hills & rocky outcrops
 * - Gable-roofed European cottages with flower boxes, cafe patio umbrellas & rising chimney smoke
 * - Detailed 5-band red/white Lighthouse + spinning Windmill + Cobblestone Fountain Plaza
 * - Waving Traffic Officer Mascot, Streetlamps, Balloons, Fluttering Flags & 20+ Hatted Pedestrians!
 */
export function buildDioramaEnvironment(
  level: LevelConfig,
  textures: ProceduralTexturePack,
): { group: THREE.Group; animated: AnimatedPropRef } {
  const group = new THREE.Group();
  const theme: ThemePalette = level.theme;
  const rng = createRng(level.seed ^ 0x517cc1b7);

  // 1. Sculpted Heightfield Island + Baked Cool-Blue HBAO + 10-Strata Cutaway + GLSL Wave Water + SDF Shadow!
  const islandRig = buildSculptedIsland(level, textures.cobbleTexture);
  group.add(islandRig.group);

  // 2. 80-Resident Articulated 7-Part InstancedMesh Crowd!
  const crowdRig = buildArticulatedCrowd(level);
  group.add(crowdRig.group);

  const animated: AnimatedPropRef = {
    balloons: [],
    flags: [],
    trees: [],
    clouds: [],
    chimneyTops: [],
    tramCrossingLamps: [],
    islandRig,
    crowdRig,
    dispose: () => {
      islandRig.dispose();
      crowdRig.dispose();
    },
  };

  // Wooden canal pier + bobbing yellow rubber ducky + sailboat / ice floes!
  const pierSpots = [6.4, -6.6];
  for (const px of pierSpots) {
    if (!isSpotNearRoad(px, 8.5, level, 1.5)) {
      const pier = createCanalPier(textures);
      pier.position.set(px, 0, shoreZAt(px, level) - 0.1);
      group.add(pier);
      break;
    }
  }

  const ducky = createRubberDucky();
  ducky.position.set(7.6, WATER_LEVEL_Y, 10.45);
  ducky.rotation.y = -0.85;
  group.add(ducky);
  animated.ducky = ducky;

  if (theme.isSnowy) {
    for (let i = 0; i < 6; i++) {
      const floe = new THREE.Mesh(
        new THREE.CylinderGeometry(0.42 + rng() * 0.38, 0.48 + rng() * 0.38, 0.16, 6),
        new THREE.MeshLambertMaterial({ color: 0xf4fbff }),
      );
      floe.position.set(-8.8 + i * 3.4, WATER_LEVEL_Y + 0.03, 9.9 + (rng() - 0.5) * 1.4);
      floe.rotation.y = rng() * Math.PI;
      group.add(floe);
    }
  } else {
    const boat = new THREE.Group();
    const hull = new THREE.Mesh(
      createRoundedBoxGeo(0.58, 0.22, 1.1, 0.08, 0.03),
      new THREE.MeshLambertMaterial({ color: 0xe85648 }),
    );
    const mast = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.03, 0.95, 6),
      new THREE.MeshLambertMaterial({ color: 0x7c4e32 }),
    );
    mast.position.y = 0.52;
    const sail = new THREE.Mesh(
      new THREE.ConeGeometry(0.38, 0.78, 3),
      new THREE.MeshLambertMaterial({ color: 0xfffdf8 }),
    );
    sail.position.set(0, 0.58, 0.08);
    boat.add(hull, mast, sail);
    boat.position.set(-7.6, WATER_LEVEL_Y + 0.02, 10.2);
    boat.rotation.y = 0.85;
    group.add(boat);
    animated.sailboat = boat;
  }

  // 3. Roads, Cobblestone Sidewalks, Canal Bridges & Crosswalks (clean storybook Lambert, zero Z-fighting!)
  const isWet = level.weather === 'rain';
  const sidewalkMat = new THREE.MeshLambertMaterial({
    map: textures.cobbleTexture,
    color: theme.sidewalkHex,
  });
  const intersectionMat = new THREE.MeshLambertMaterial({
    color: isWet ? 0x3b485b : 0x475466,
  });
  const bridgeRailMat = new THREE.MeshLambertMaterial({
    color: 0xd97648,
  });

  for (const seg of level.roads) {
    const dx = seg.x2 - seg.x1;
    const dz = seg.z2 - seg.z1;
    const len = Math.hypot(dx, dz);
    const midX = (seg.x1 + seg.x2) * 0.5;
    const midZ = (seg.z1 + seg.z2) * 0.5;
    const isHorizontal = Math.abs(dx) > Math.abs(dz);

    if (!seg.isBridge) {
      const curb = new THREE.Mesh(
        new THREE.BoxGeometry(
          isHorizontal ? len : seg.width + 1.05,
          0.06,
          isHorizontal ? seg.width + 1.05 : len,
        ),
        sidewalkMat,
      );
      curb.position.set(midX, -0.015, midZ);
      curb.receiveShadow = true;
      group.add(curb);
    } else {
      const deck = new THREE.Mesh(
        new THREE.BoxGeometry(seg.width + 0.68, 0.26, len),
        sidewalkMat,
      );
      deck.position.set(midX, -0.115, midZ);
      deck.castShadow = true;
      deck.receiveShadow = true;
      group.add(deck);

      // Stone bridge piers resting into the turquoise water!
      for (const side of [-1, 1]) {
        for (const pz of [-len * 0.28, len * 0.28]) {
          const pier = new THREE.Mesh(
            new THREE.CylinderGeometry(0.22, 0.28, 1.85, 8),
            new THREE.MeshLambertMaterial({ color: 0xb6c1cc }),
          );
          pier.position.set(midX + side * (seg.width * 0.42), -1.05, midZ + pz);
          group.add(pier);
        }

        const rail = new THREE.Mesh(
          new THREE.BoxGeometry(0.16, 0.38, len),
          bridgeRailMat,
        );
        rail.position.set(midX + side * (seg.width * 0.5 + 0.24), 0.21, midZ);
        rail.castShadow = true;
        group.add(rail);

        for (const pz of [-len * 0.38, 0, len * 0.38]) {
          const post = new THREE.Mesh(
            new THREE.BoxGeometry(0.24, 0.52, 0.24),
            new THREE.MeshLambertMaterial({ color: 0xf4ece0 }),
          );
          post.position.set(midX + side * (seg.width * 0.5 + 0.24), 0.26, midZ + pz);
          post.castShadow = true;
          group.add(post);
        }
      }
    }

    const texClone = textures.roadTexture.clone();
    texClone.needsUpdate = true;
    texClone.repeat.set(1, Math.max(1, len / 4.2));
    const roadMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(seg.width, len),
      new THREE.MeshLambertMaterial({
        map: texClone,
        color: isWet ? 0xcad6e4 : 0xffffff,
      }),
    );
    roadMesh.rotation.x = -Math.PI / 2;
    if (isHorizontal) roadMesh.rotation.z = Math.PI / 2;
    roadMesh.position.set(midX, isHorizontal ? 0.042 : 0.048, midZ);
    roadMesh.receiveShadow = true;
    group.add(roadMesh);
  }

  for (const box of level.intersections) {
    const pad = new THREE.Mesh(
      new THREE.PlaneGeometry(box.halfSize * 2, box.halfSize * 2),
      intersectionMat,
    );
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(box.x, 0.058, box.z);
    pad.receiveShadow = true;
    group.add(pad);

    const cwOffsets = [
      { ox: 0, oz: -box.halfSize - 0.36, rot: 0 },
      { ox: 0, oz: box.halfSize + 0.36, rot: 0 },
      { ox: -box.halfSize - 0.36, oz: 0, rot: Math.PI / 2 },
      { ox: box.halfSize + 0.36, oz: 0, rot: Math.PI / 2 },
    ];
    for (const cw of cwOffsets) {
      const zMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(3.1, 0.78),
        new THREE.MeshBasicMaterial({
          map: textures.crosswalkTexture,
          transparent: true,
          opacity: 0.94,
          depthWrite: false,
        }),
      );
      zMesh.rotation.x = -Math.PI / 2;
      zMesh.rotation.z = cw.rot;
      zMesh.position.set(box.x + cw.ox, 0.072, box.z + cw.oz);
      group.add(zMesh);
    }
  }

  // 3b. Vintage Tramway Steel Rails, Wooden Sleepers & Flashing Railway Crossing Posts!
  if (level.tramZ !== null) {
    const tz = level.tramZ;
    const gravelBed = new THREE.Mesh(
      new THREE.PlaneGeometry(23.2, 1.72),
      new THREE.MeshLambertMaterial({ color: 0x9aa4b0 }),
    );
    gravelBed.rotation.x = -Math.PI / 2;
    gravelBed.position.set(0, 0.036, tz);
    gravelBed.receiveShadow = true;
    group.add(gravelBed);

    const sleeperGeo = new THREE.BoxGeometry(0.18, 0.035, 1.32);
    const sleeperMat = new THREE.MeshLambertMaterial({ color: 0x7a543c });
    for (let sx = -11.3; sx <= 11.35; sx += 0.72) {
      const sl = new THREE.Mesh(sleeperGeo, sleeperMat);
      sl.position.set(sx, 0.06, tz);
      sl.receiveShadow = true;
      group.add(sl);
    }

    const railGeo = new THREE.BoxGeometry(23.4, 0.045, 0.075);
    const railMat = new THREE.MeshStandardMaterial({
      color: 0xd2dce6,
      roughness: 0.28,
      metalness: 0.72,
    });
    const northRail = new THREE.Mesh(railGeo, railMat);
    northRail.position.set(0, 0.082, tz - 0.42);
    const southRail = new THREE.Mesh(railGeo, railMat);
    southRail.position.set(0, 0.082, tz + 0.42);
    group.add(northRail, southRail);

    // Place striped railway crossing warning posts next to each N-S road crossing the tramway
    const crossXs: number[] = [];
    for (const seg of level.roads) {
      if (Math.abs(seg.x1 - seg.x2) < 0.25) {
        const minZ = Math.min(seg.z1, seg.z2);
        const maxZ = Math.max(seg.z1, seg.z2);
        if (tz >= minZ && tz <= maxZ) {
          if (!crossXs.some((cx) => Math.abs(cx - seg.x1) < 0.8)) {
            crossXs.push(seg.x1);
          }
        }
      }
    }

    const postPoleMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.45 });
    const postHeadMat = new THREE.MeshStandardMaterial({ color: 0x263242, roughness: 0.55 });
    for (const cx of crossXs) {
      for (const side of [-1, 1]) {
        const post = new THREE.Group();
        post.position.set(cx + side * 2.15, 0.04, tz + 0.96);

        const pole = new THREE.Mesh(
          new THREE.CylinderGeometry(0.06, 0.075, 1.55, 8),
          postPoleMat,
        );
        pole.position.y = 0.77;
        pole.castShadow = true;
        post.add(pole);

        const crossBar = new THREE.Mesh(
          new THREE.BoxGeometry(0.56, 0.16, 0.12),
          postHeadMat,
        );
        crossBar.position.y = 1.48;
        post.add(crossBar);

        for (const lx of [-0.16, 0.16]) {
          const lampMat = new THREE.MeshStandardMaterial({
            color: 0x552226,
            emissive: 0xff2b2b,
            emissiveIntensity: 0.0,
            roughness: 0.2,
          });
          const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), lampMat);
          lamp.position.set(lx, 1.48, 0.08);
          post.add(lamp);
          animated.tramCrossingLamps.push(lampMat);
        }

        group.add(post);
      }
    }
  }

  // 4. Sculpted Rock Outcrops, Elevated Landmarks & Ground-Hugging Cozy Village Architecture!
  const placedPositions: { x: number; z: number; r: number }[] = [];
  const canPlace = (x: number, z: number, r: number, roadPad = 0.55): boolean => {
    if (Math.abs(x) > 10.8 || z < -10.8 || z > 6.85) return false;
    if (isSpotNearRoad(x, z, level, r + roadPad)) return false;
    for (const p of placedPositions) {
      if (Math.hypot(p.x - x, p.z - z) < p.r + r + 0.14) return false;
    }
    return true;
  };

  // Sculpted faceted corner rock outcrops crowning the elevated rear ridges!
  const hillSpots = [
    { x: -10.0, z: -10.0, rot: 0.2 },
    { x: 10.0, z: -10.0, rot: -0.6 },
  ];
  for (const hs of hillSpots) {
    if (canPlace(hs.x, hs.z, 1.25)) {
      const hill = createCornerHillCluster(theme, rng);
      const gy = terrainHeightAt(hs.x, hs.z, level);
      hill.position.set(hs.x, gy - 0.15, hs.z);
      hill.rotation.y = hs.rot;
      group.add(hill);
      placedPositions.push({ x: hs.x, z: hs.z, r: 1.4 });
    }
  }

  // Hero Striped Lighthouse perched majestically on the elevated coastal bluff!
  const lighthouseSpots =
    level.intersections.length >= 2
      ? [
          { x: 9.2, z: -5.4 },
          { x: -9.2, z: -5.4 },
          { x: 9.4, z: -9.8 },
          { x: -9.4, z: -9.8 },
        ]
      : [
          { x: 9.2, z: -6.2 },
          { x: 9.3, z: 4.9 },
          { x: -9.2, z: -6.2 },
        ];
  for (const sp of lighthouseSpots) {
    if (canPlace(sp.x, sp.z, 1.25)) {
      const lh = createDetailedLighthouse(textures);
      const gy = terrainHeightAt(sp.x, sp.z, level);
      lh.group.position.set(sp.x, gy - 0.12, sp.z);
      group.add(lh.group);
      animated.beaconLight = lh.beacon;
      placedPositions.push({ x: sp.x, z: sp.z, r: 1.4 });
      break;
    }
  }

  // Spinning Windmill perched on the scenic northwest hill knoll!
  const windmillSpots = [
    { x: -9.0, z: -6.0 },
    { x: -9.0, z: 4.8 },
    { x: 0, z: -9.2 },
  ];
  for (const sp of windmillSpots) {
    if (canPlace(sp.x, sp.z, 1.15)) {
      const wm = createWindmillLandmark(theme.roofHexes[0], textures);
      const gy = terrainHeightAt(sp.x, sp.z, level);
      wm.group.position.set(sp.x, gy - 0.08, sp.z);
      wm.group.rotation.y = 0.55;
      group.add(wm.group);
      animated.windmillBlades = wm.blades;
      placedPositions.push({ x: sp.x, z: sp.z, r: 1.25 });
      break;
    }
  }

  // Town Fountain Plaza in a prominent sunny quadrant
  const fountainSpots = [
    { x: 5.8, z: 4.3 },
    { x: -5.8, z: 4.3 },
    { x: 0, z: 4.6 },
  ];
  let fountainPos: { x: number; z: number } | null = null;
  for (const sp of fountainSpots) {
    if (canPlace(sp.x, sp.z, 1.35)) {
      const fountain = createTownFountain(textures);
      const gy = terrainHeightAt(sp.x, sp.z, level);
      fountain.position.set(sp.x, gy, sp.z);
      group.add(fountain);
      placedPositions.push({ x: sp.x, z: sp.z, r: 1.4 });
      fountainPos = sp;
      break;
    }
  }

  // Adorable Traffic Officer Mascot standing right near the main intersection corner!
  const officerSpots = [
    { x: 2.55, z: 1.85 },
    { x: -2.55, z: 1.85 },
    { x: 0, z: 2.35 },
  ];
  for (const sp of officerSpots) {
    if (!isSpotNearRoad(sp.x, sp.z, level, 0.5)) {
      const officer = createTrafficOfficerMascot();
      officer.group.position.set(sp.x, terrainHeightAt(sp.x, sp.z, level), sp.z);
      officer.group.rotation.y = -0.65;
      group.add(officer.group);
      animated.officerGroup = officer.group;
      animated.officerArm = officer.rightArm;
      placedPositions.push({ x: sp.x, z: sp.z, r: 0.65 });
      break;
    }
  }

  // Rich cluster of crafted half-timbered cottages, bakeries & cafes across ALL 4 quadrants!
  const buildingCandidates = [
    { x: -5.1, z: -5.3, rot: 0.0 },
    { x: 5.1, z: -5.3, rot: -0.08 },
    { x: -7.2, z: 4.2, rot: 0.08 },
    { x: 9.2, z: 4.2, rot: -0.35 },
    { x: -4.2, z: -8.8, rot: 0.1 },
    { x: 4.4, z: -8.8, rot: -0.1 },
    { x: -4.1, z: 4.2, rot: 0.0 },
    { x: -8.6, z: -9.0, rot: 0.3 },
    { x: 8.6, z: -3.4, rot: -Math.PI / 2 },
    { x: -8.6, z: -3.4, rot: Math.PI / 2 },
    { x: 3.8, z: 4.3, rot: 0.05 },
    { x: 0.0, z: -8.0, rot: 0.0 },
  ];

  let bIdx = 0;
  for (const cand of buildingCandidates) {
    if (bIdx >= 7) break;
    if (!canPlace(cand.x, cand.z, 1.15, 0.55)) continue;
    const w = 1.65 + rng() * 0.5;
    const h = 1.2 + rng() * 0.55;
    const d = 1.38 + rng() * 0.36;
    const wallHex = theme.buildingHexes[bIdx % theme.buildingHexes.length];
    const roofHex = theme.roofHexes[(bIdx + level.level) % theme.roofHexes.length];
    const hasChimney = bIdx < 4;
    const hasCafePatio = bIdx % 2 === 0;
    const built = createCraftedCottage(
      w,
      h,
      d,
      wallHex,
      roofHex,
      hasCafePatio,
      hasChimney,
      textures,
    );
    const gy = terrainHeightAt(cand.x, cand.z, level);
    built.group.position.set(cand.x, gy, cand.z);
    built.group.rotation.y = cand.rot;
    group.add(built.group);
    placedPositions.push({ x: cand.x, z: cand.z, r: 1.3 });

    // Optional cute white picket fence beside select cottages
    if (bIdx % 2 === 1 && canPlace(cand.x + 1.55, cand.z + 0.55, 0.45, 0.4)) {
      const fx = cand.x + 1.55;
      const fz = cand.z + 0.55;
      const fence = createPicketFenceSegment(1.55);
      fence.position.set(fx, terrainHeightAt(fx, fz, level), fz);
      fence.rotation.y = cand.rot;
      group.add(fence);
      placedPositions.push({ x: fx, z: fz, r: 0.55 });
    }

    if (built.chimneyTop) {
      const worldChimney = built.chimneyTop
        .clone()
        .applyAxisAngle(new THREE.Vector3(0, 1, 0), cand.rot)
        .add(new THREE.Vector3(cand.x, gy, cand.z));
      animated.chimneyTops.push(worldChimney);
    }
    bIdx++;
  }

  // Striped cozy Market / Flower / Cocoa Kiosk Stalls!
  const stallCandidates = [
    { x: -3.6, z: 6.1, rot: 0.0, color: 0xffffff },
    { x: 3.4, z: 5.9, rot: -0.25, color: 0xffe4b5 },
    { x: 7.8, z: 2.8, rot: -0.45, color: 0xd9f5ff },
    { x: -7.4, z: 2.9, rot: 0.4, color: 0xffe0ec },
    { x: 7.4, z: -8.6, rot: -0.3, color: 0xffffff },
  ];
  let stallCount = 0;
  for (const sc of stallCandidates) {
    if (stallCount >= 3) break;
    if (!canPlace(sc.x, sc.z, 0.72, 0.45)) continue;
    const stall = createMarketStall(sc.color, textures);
    stall.position.set(sc.x, terrainHeightAt(sc.x, sc.z, level), sc.z);
    stall.rotation.y = sc.rot;
    group.add(stall);
    placedPositions.push({ x: sc.x, z: sc.z, r: 0.85 });
    stallCount++;
  }

  // Park benches tucked cozily around the fountain plaza & waterfront promenade!
  const benchCandidates = [
    ...(fountainPos
      ? [
          { x: fountainPos.x - 1.75, z: fountainPos.z, rot: Math.PI / 2 },
          { x: fountainPos.x + 1.75, z: fountainPos.z, rot: -Math.PI / 2 },
          { x: fountainPos.x, z: fountainPos.z + 1.75, rot: Math.PI },
        ]
      : []),
    { x: -5.4, z: 6.75, rot: 0 },
    { x: 8.6, z: 6.75, rot: 0 },
  ];
  for (const bc of benchCandidates) {
    if (!canPlace(bc.x, bc.z, 0.42, 0.35)) continue;
    const bench = createParkBench();
    bench.position.set(bc.x, terrainHeightAt(bc.x, bc.z, level), bc.z);
    bench.rotation.y = bc.rot;
    group.add(bench);
    placedPositions.push({ x: bc.x, z: bc.z, r: 0.46 });
  }

  // Snowman with golden crown Easter egg (in snowy theme)
  if (theme.isSnowy) {
    const snowSpots = [
      { x: -3.2, z: 5.2 },
      { x: 3.4, z: 5.2 },
      { x: -8.2, z: 5.6 },
    ];
    for (const sp of snowSpots) {
      if (canPlace(sp.x, sp.z, 0.55, 0.45)) {
        const sm = createSnowman();
        sm.position.set(sp.x, terrainHeightAt(sp.x, sp.z, level), sp.z);
        sm.rotation.y = 0.25;
        group.add(sm);
        placedPositions.push({ x: sp.x, z: sp.z, r: 0.65 });
        break;
      }
    }
  }

  // Vintage glowing streetlamps lining the main avenues & canal promenade
  const lampCandidates = [
    { x: -5.4, z: -2.8 },
    { x: 5.4, z: -2.8 },
    { x: -5.4, z: 1.4 },
    { x: 5.4, z: 1.4 },
    { x: -2.6, z: -5.4 },
    { x: 2.6, z: 5.4 },
    { x: -7.8, z: 7.05 },
    { x: 7.8, z: 7.05 },
  ];
  for (const lc of lampCandidates) {
    if (isSpotNearRoad(lc.x, lc.z, level, 0.45)) continue;
    const lamp = createStreetLamp();
    lamp.position.set(lc.x, terrainHeightAt(lc.x, lc.z, level), lc.z);
    group.add(lamp);
    placedPositions.push({ x: lc.x, z: lc.z, r: 0.32 });
  }

  // Cheerful bobbing balloon clusters
  const balloonSpots = [
    { x: -3.1, z: 6.7 },
    { x: 4.5, z: -3.3 },
    { x: 7.3, z: 5.8 },
  ];
  for (const bs of balloonSpots) {
    if (!isSpotNearRoad(bs.x, bs.z, level, 0.45)) {
      const bCluster = createBalloonCluster();
      const baseY = terrainHeightAt(bs.x, bs.z, level);
      bCluster.position.set(bs.x, baseY, bs.z);
      group.add(bCluster);
      animated.balloons.push({ obj: bCluster, baseY });
    }
  }

  // 5. Lush dense tree groves, sculpted boulders, colorful flower bushes & fluttering pennants!
  const curatedTreeSpots = [
    { x: -10.1, z: -3.6 },
    { x: -9.8, z: 2.8 },
    { x: -9.9, z: 5.9 },
    { x: -6.8, z: -9.6 },
    { x: -2.9, z: -9.8 },
    { x: 2.9, z: -9.8 },
    { x: 7.2, z: -9.6 },
    { x: 10.2, z: -3.5 },
    { x: 10.2, z: 2.5 },
    { x: 10.1, z: 6.0 },
    { x: 3.1, z: 3.1 },
    { x: -3.1, z: 3.1 },
    { x: -7.4, z: -7.4 },
    { x: 7.3, z: -7.4 },
    { x: -5.6, z: 5.9 },
    { x: 7.8, z: 5.7 },
  ];
  for (const ct of curatedTreeSpots) {
    if (!canPlace(ct.x, ct.z, 0.48, 0.45)) continue;
    const foliageHex =
      theme.foliageHexes[Math.floor(rng() * theme.foliageHexes.length)];
    const tree = createLushTree(
      foliageHex,
      theme.isSnowy,
      textures,
      0.86 + rng() * 0.36,
    );
    tree.position.set(ct.x, terrainHeightAt(ct.x, ct.z, level), ct.z);
    tree.rotation.y = rng() * Math.PI * 2;
    group.add(tree);
    animated.trees.push(tree);
    placedPositions.push({ x: ct.x, z: ct.z, r: 0.56 });
  }

  for (let i = 0; i < 150; i++) {
    const tx = -10.5 + rng() * 21.0;
    const tz = -10.5 + rng() * 17.1;
    if (!canPlace(tx, tz, 0.48, 0.45)) continue;
    const foliageHex =
      theme.foliageHexes[Math.floor(rng() * theme.foliageHexes.length)];
    const tree = createLushTree(
      foliageHex,
      theme.isSnowy,
      textures,
      0.76 + rng() * 0.42,
    );
    tree.position.set(tx, terrainHeightAt(tx, tz, level), tz);
    tree.rotation.y = rng() * Math.PI * 2;
    group.add(tree);
    animated.trees.push(tree);
    placedPositions.push({ x: tx, z: tz, r: 0.56 });
    if (animated.trees.length >= 42) break;
  }

  // Artisanal faceted moss/snow-capped boulders tucked into hillside slopes & park edges!
  let rockCount = 0;
  for (let i = 0; i < 65; i++) {
    const rx = -10.6 + rng() * 21.2;
    const rz = -10.6 + rng() * 16.5;
    const h = terrainHeightAt(rx, rz, level);
    if (h < 0.25) continue; // Concentrate sculpted rocks along elevated hills & knolls
    if (!canPlace(rx, rz, 0.42, 0.4)) continue;
    const sz = 0.28 + rng() * 0.36;
    const rock = createSculptedRock(
      theme,
      rng,
      sz * (0.9 + rng() * 0.5),
      sz * (0.8 + rng() * 1.1),
      sz * (0.8 + rng() * 0.45),
    );
    rock.position.set(rx, h + sz * 0.15, rz);
    rock.rotation.y = rng() * Math.PI * 2;
    group.add(rock);
    placedPositions.push({ x: rx, z: rz, r: sz * 0.9 });
    rockCount++;
    if (rockCount >= 18) break;
  }

  // Dotted colorful flower bushes & garden hedges filling edges warmly
  const bloomPalette = [0xff6b81, 0xffd166, 0xff9ebb, 0xffffff, 0x72efdd];
  let bushCount = 0;
  for (let i = 0; i < 120; i++) {
    const bx = -10.4 + rng() * 20.8;
    const bz = -10.4 + rng() * 17.1;
    if (!canPlace(bx, bz, 0.28, 0.32)) continue;
    const bush = createFlowerBush(
      theme.foliageHexes[Math.floor(rng() * theme.foliageHexes.length)],
      bloomPalette[i % bloomPalette.length],
    );
    bush.position.set(bx, terrainHeightAt(bx, bz, level), bz);
    bush.rotation.y = rng() * Math.PI * 2;
    group.add(bush);
    placedPositions.push({ x: bx, z: bz, r: 0.3 });
    bushCount++;
    if (bushCount >= 44) break;
  }

  // Colorful fluttering flags along the canal promenade & town squares
  const flagColors = [0xff595e, 0xffca3a, 0x38b6ff, 0x52b788, 0xff924c];
  const flagSpots = [
    { x: -10.0, z: 7.25 },
    { x: -6.4, z: 7.25 },
    { x: -3.2, z: 7.25 },
    { x: 3.2, z: 7.25 },
    { x: 6.4, z: 7.25 },
    { x: 10.0, z: 7.25 },
  ];
  flagSpots.forEach((sp, idx) => {
    if (isSpotNearRoad(sp.x, sp.z, level, 0.5)) return;
    const flagGroup = new THREE.Group();
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.032, 1.38, 6),
      new THREE.MeshLambertMaterial({ color: 0xffffff }),
    );
    pole.position.y = 0.69;
    const cloth = new THREE.Mesh(
      new THREE.ConeGeometry(0.25, 0.56, 3),
      new THREE.MeshLambertMaterial({
        color: flagColors[idx % flagColors.length],
      }),
    );
    cloth.rotation.z = -Math.PI / 2;
    cloth.position.set(0.28, 1.18, 0);
    flagGroup.add(pole, cloth);
    flagGroup.position.set(sp.x, terrainHeightAt(sp.x, sp.z, level), sp.z);
    group.add(flagGroup);
    animated.flags.push(cloth);
  });

  // Soft fluffy drifting miniature clouds floating gracefully around the high perimeter
  const cloudDefs = [
    { x: -13.8, y: 8.6, z: -12.0, scale: 1.15, speed: 0.35 },
    { x: 4.5, y: 9.2, z: -13.8, scale: 0.95, speed: 0.28 },
    { x: 15.8, y: 9.2, z: -12.5, scale: 1.05, speed: 0.32 },
  ];
  for (let i = 0; i < cloudDefs.length; i++) {
    const cd = cloudDefs[i];
    const cloud = createFluffyCloud();
    cloud.position.set(cd.x, cd.y, cd.z);
    cloud.scale.setScalar(cd.scale);
    group.add(cloud);
    animated.clouds.push({
      group: cloud,
      baseX: cd.x,
      speed: cd.speed,
      phase: i * 2.1,
    });
  }

  return { group, animated };
}
