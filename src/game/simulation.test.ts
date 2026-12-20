import test from 'node:test';
import assert from 'node:assert/strict';
import { CHAPTERS, generateLevel } from './levelGenerator';
import { resolvePointerInteractTarget } from './pointerTargets';
import { TrafficSimulation } from './simulation';

test('100-level 10-chapter generator + infinite L101+ produces valid deterministic levels across all 8 archetypes', () => {
  assert.equal(CHAPTERS.length, 10, 'must define 10 distinct chapters for L1..L100');

  const seenArchetypes = new Set<string>();
  const seenRules = new Set<string>();

  for (let lvl = 1; lvl <= 120; lvl++) {
    const cfg = generateLevel(lvl, 'campaign');
    const cfgRepeat = generateLevel(lvl, 'campaign');

    assert.equal(cfg.seed, cfgRepeat.seed, `Level ${lvl} must be deterministic`);
    assert.equal(cfg.level, lvl);
    assert.equal(cfg.isBossLevel, lvl % 5 === 0, `Level ${lvl} boss cadence every 5 levels`);
    assert.ok(cfg.targetCars >= 12, `Level ${lvl} targetCars valid`);
    assert.ok(cfg.baseSpawnInterval >= 1.1, `Level ${lvl} spawn interval asymptotically fair`);
    assert.ok(cfg.routes.length >= 2, `Level ${lvl} has valid routes`);
    assert.ok(cfg.intersections.length >= 1 && cfg.intersections.length <= 4, `Level ${lvl} intersection count 1..4`);

    for (const r of cfg.routes) {
      assert.ok(r.totalLength > 10, `Level ${lvl} route ${r.id} spans diorama`);
      assert.ok(r.stops.length >= 1, `Level ${lvl} route ${r.id} has gate stops`);
    }

    seenArchetypes.add(cfg.archetype);
    for (const rule of cfg.rules) seenRules.add(rule.id);
  }

  assert.equal(seenArchetypes.size, 8, 'all 8 road archetypes appear across 100 levels');
  assert.ok(seenRules.size >= 7, 'all 7 rule modifiers appear across 100 levels');

  // Spot-check key structural milestones
  const l1 = generateLevel(1);
  assert.equal(l1.archetype, 'sunny-cross');
  const l7 = generateLevel(7);
  assert.equal(l7.archetype, 'tram-boulevard');
  assert.ok(l7.tramZ !== null, 'L7 tram-boulevard has tramZ corridor');
  assert.ok(l7.rules.some((r) => r.id === 'tram_line'), 'L7 activates tram_line rule');

  const l17 = generateLevel(17);
  assert.equal(l17.archetype, 'tri-hub');
  assert.equal(l17.intersections.length, 3, 'tri-hub has 3 intersections');

  const l51 = generateLevel(51);
  assert.equal(l51.archetype, 'metro-grid');
  assert.equal(l51.intersections.length, 4, 'metro-grid has 4 intersections');
});

test('intersection phase switching uses yellow clearance, stops cars on red, and clears on green', () => {
  const sim = new TrafficSimulation(1);
  sim.loadLevel(1, 'playing');
  sim.vehicles = [];
  sim.pedestrians = [];

  const mainInt = sim.intersections.get('int-c')!;
  assert.ok(mainInt, 'Level 1 has main intersection int-c');
  assert.equal(mainInt.phase, 'ew', 'Level 1 starts in East-West green phase');
  assert.equal(sim.gates.get('g-west')!.signal, 'green');
  assert.equal(sim.gates.get('g-north')!.signal, 'red');

  // Toggle intersection -> enters yellow clearance on EW before switching to NS green
  sim.toggleIntersectionPhase('int-c');
  assert.equal(mainInt.transitioning, true, 'toggling EW->NS enters yellow clearance');
  assert.equal(sim.gates.get('g-west')!.signal, 'yellow');
  assert.equal(sim.gates.get('g-north')!.signal, 'red');

  // Advance 1.2s so yellow finishes and NS turns green while EW turns red
  for (let i = 0; i < 24; i++) sim.step(0.05);
  assert.equal(mainInt.transitioning, false);
  assert.equal(mainInt.phase, 'ns');
  assert.equal(sim.gates.get('g-west')!.signal, 'red');
  assert.equal(sim.gates.get('g-north')!.signal, 'green');

  // Spawn an eastbound car while EW is red -> must stop cleanly behind stop line
  sim.vehicles = [];
  const car = sim.spawnVehicleOnRoute('r-w-e', 5.0, 'hatchback');
  assert.ok(car, 'car should spawn');
  for (let i = 0; i < 80; i++) sim.step(0.05);

  const route = sim.routeMap.get('r-w-e')!;
  const stopS = route.stops[0].stopS;
  assert.ok(car.stopped, 'car must stop at red light');
  assert.ok(car.distance + car.length * 0.5 <= stopS + 0.3, 'car front stays behind stop line');

  // Double-tap intersection during yellow cuts yellow short immediately into EW green
  sim.vehicles = [car];
  sim.pedestrians = [];
  sim.toggleIntersectionPhase('int-c');
  assert.equal(mainInt.transitioning, true);
  sim.toggleIntersectionPhase('int-c');
  assert.equal(mainInt.transitioning, false);
  assert.equal(mainInt.phase, 'ew');
  assert.equal(sim.gates.get('g-west')!.signal, 'green');

  for (let i = 0; i < 120; i++) sim.step(0.05);
  assert.equal(car.cleared, true, 'car clears map once EW light turns green');
  assert.ok(sim.cleared >= 1, 'clearing car increments cleared count');
  assert.ok(sim.score > 0, 'clearing car awards score');
});

test('cutting yellow short into an occupied intersection triggers bonk collision and deducts shield', () => {
  const sim = new TrafficSimulation(1);
  sim.loadLevel(1, 'playing');
  sim.vehicles = [];
  sim.pedestrians = [];

  const westCar = sim.spawnVehicleOnRoute('r-w-e', 9.2, 'hatchback');
  const northCar = sim.spawnVehicleOnRoute('r-n-s', 8.3, 'hatchback');
  assert.ok(westCar && northCar);

  sim.toggleIntersectionPhase('int-c');
  sim.toggleIntersectionPhase('int-c');
  assert.equal(sim.intersections.get('int-c')!.phase, 'ns');

  const initialShields = sim.shields;
  let bonkDetected = false;
  for (let i = 0; i < 60; i++) {
    sim.step(0.05);
    const events = sim.drainEvents();
    if (events.some((e) => e.type === 'car_bonk')) bonkDetected = true;
  }

  assert.equal(bonkDetected, true, 'cutting yellow short into occupied box should cause collision');
  assert.equal(sim.shields, initialShields - 1, 'collision should deduct one shield');
});

test('level survives opening seconds without input and reaches victory when target cleared', () => {
  const sim = new TrafficSimulation(1);
  sim.loadLevel(1, 'playing');

  for (let i = 0; i < 80; i++) {
    sim.step(0.05);
  }
  assert.equal(sim.phase, 'playing', 'game must survive opening seconds without input');
  assert.equal(sim.shields, sim.config.maxShields, 'no unfair early damage without input');

  sim.cleared = sim.config.targetCars - 1;
  sim.vehicles = [];
  sim.pedestrians = [];
  sim.spawnVehicleOnRoute('r-w-e', 18.0, 'taxi');
  for (let i = 0; i < 40; i++) {
    sim.step(0.05);
  }
  assert.equal(sim.phase, 'victory', 'reaching targetCars transitions to victory');
  assert.ok(sim.computeStars() >= 1 && sim.computeStars() <= 3);
});

test('pedestrians obey walk signal: wait when road is green, cross safely in all-red walk phase (+50 pts)', () => {
  const sim = new TrafficSimulation(1);
  sim.loadLevel(1, 'playing');
  sim.vehicles = [];
  sim.pedestrians = [];

  const westGate = sim.gates.get('g-west')!;
  assert.equal(westGate.signal, 'green');
  assert.equal(westGate.pedGreen, false);

  const ped = sim.spawnPedestrianAtCrosswalk('cw-g-west');
  assert.ok(ped, 'pedestrian should spawn at west crosswalk');
  assert.equal(ped.state, 'waiting');

  for (let i = 0; i < 20; i++) sim.step(0.05);
  assert.equal(ped.state, 'waiting', 'pedestrian waits while walk light is red');
  assert.equal(sim.pedestriansGuided, 0);

  sim.setAllGatesRed();
  assert.equal(westGate.signal, 'red');
  assert.equal(westGate.pedGreen, true);

  let clearedEvent = false;
  for (let i = 0; i < 80; i++) {
    sim.step(0.05);
    const evs = sim.drainEvents();
    if (evs.some((e) => e.type === 'pedestrian_cleared')) clearedEvent = true;
  }

  assert.equal(clearedEvent, true, 'safe crossing emits pedestrian_cleared event');
  assert.equal(sim.pedestriansGuided, 1, 'safe crossing increments pedestriansGuided');
  assert.ok(sim.score >= 50, 'safe crossing awards +50 bonus points');
});

test('switching green into a crossing pedestrian triggers pedestrian_bonk, deducts shield, and sets failReason', () => {
  const sim = new TrafficSimulation(1);
  sim.loadLevel(1, 'playing');
  sim.vehicles = [];
  sim.pedestrians = [];
  sim.shields = 1;

  sim.setAllGatesRed();
  const ped = sim.spawnPedestrianAtCrosswalk('cw-g-west')!;
  assert.ok(ped);
  ped.state = 'crossing';
  const cw = sim.crosswalks.find((c) => c.id === 'cw-g-west')!;
  ped.startX = cw.x1;
  ped.startZ = cw.z1;
  ped.endX = cw.x2;
  ped.endZ = cw.z2;
  ped.progress = 0.62;
  ped.x = cw.x1;
  ped.z = cw.z1 + (cw.z2 - cw.z1) * ped.progress;
  ped.speed = 0.05;

  sim.toggleIntersectionPhase('int-c');
  assert.equal(sim.gates.get('g-west')!.signal, 'green');
  const car = sim.spawnVehicleOnRoute('r-w-e', 7.4, 'taxi');
  assert.ok(car);

  let pedBonk = false;
  for (let i = 0; i < 50; i++) {
    sim.step(0.05);
    const evs = sim.drainEvents();
    if (evs.some((e) => e.type === 'pedestrian_bonk')) pedBonk = true;
  }

  assert.equal(pedBonk, true, 'car hitting crossing pedestrian emits pedestrian_bonk');
  assert.equal(sim.shields, 0, 'hitting pedestrian deducts a shield');
  assert.equal(sim.phase, 'gameover', 'losing final shield triggers gameover');
  assert.equal(sim.failReason, 'pedestrian', 'failReason indicates pedestrian collision');
});

test('vintage tram warns, crosses northern rail corridor, and bonks a car stuck on the rails', () => {
  const sim = new TrafficSimulation(7);
  sim.loadLevel(7, 'playing');
  sim.vehicles = [];
  sim.pedestrians = [];
  sim.shields = 1;
  assert.ok(sim.config.tramZ !== null, 'L7 has northern tramway');

  // Place a car directly on the tramway along the east-northbound route
  const nsRoute = sim.config.routes.find((r) => r.tramStopS !== undefined)!;
  assert.ok(nsRoute, 'L7 has a north-south route crossing the tram corridor');
  const car = sim.spawnVehicleOnRoute(nsRoute.id, nsRoute.tramStopS! + 1.5, 'hatchback')!;
  assert.ok(car);
  car.x = -3.95;
  car.z = sim.config.tramZ!;
  car.brokenDown = true; // stalled right on the tracks

  // Trigger tram crossing heading +X across car's X position
  sim.tram.active = true;
  sim.tram.state = 'crossing';
  sim.tram.dir = 1;
  sim.tram.x = car.x - 2.6;
  sim.tram.z = sim.config.tramZ!;
  sim.tram.speed = 7.4;

  let bonked = false;
  for (let i = 0; i < 20; i++) {
    sim.step(0.05);
    const evs = sim.drainEvents();
    if (evs.some((e) => e.type === 'car_bonk')) bonked = true;
  }

  assert.equal(bonked, true, 'tram hitting stalled car on tracks triggers car_bonk');
  assert.equal(sim.phase, 'gameover');
  assert.equal(sim.failReason, 'tram', 'tram collision sets failReason to tram');
});

test('wet roads reduce braking deceleration compared to dry roads', () => {
  // Dry level 1 vs Rain wet-roads level 11
  const drySim = new TrafficSimulation(1);
  drySim.loadLevel(1, 'playing');
  drySim.vehicles = [];
  drySim.pedestrians = [];
  // Flip EW to red immediately
  drySim.toggleIntersectionPhase('int-c');
  drySim.toggleIntersectionPhase('int-c');

  const wetSim = new TrafficSimulation(11);
  wetSim.loadLevel(11, 'playing');
  assert.ok(wetSim.hasRule('wet_roads'), 'Level 11 introduces wet_roads rule');
  wetSim.vehicles = [];
  wetSim.pedestrians = [];
  wetSim.toggleIntersectionPhase('int-c');
  wetSim.toggleIntersectionPhase('int-c');

  const dryCar = drySim.spawnVehicleOnRoute('r-w-e', 7.2, 'taxi')!;
  const wetCar = wetSim.spawnVehicleOnRoute('r-w-e', 7.2, 'taxi')!;
  dryCar.speed = 4.6;
  wetCar.speed = 4.6;

  // Step 0.25s of braking
  for (let i = 0; i < 5; i++) {
    drySim.step(0.05);
    wetSim.step(0.05);
  }

  assert.ok(
    wetCar.speed > dryCar.speed,
    `wet road car (${wetCar.speed.toFixed(2)}) decelerates slower than dry road car (${dryCar.speed.toFixed(2)})`,
  );
});

test('clicking a broken-down car repairs it (+120) and clicking a healthy car triggers Traffic Whistle lane boost', () => {
  const sim = new TrafficSimulation(14);
  sim.loadLevel(14, 'playing');
  sim.vehicles = [];
  sim.pedestrians = [];

  const routeId = sim.config.routes[0].id;
  const lead = sim.spawnVehicleOnRoute(routeId, 8.0, 'hatchback')!;
  const follower = sim.spawnVehicleOnRoute(routeId, 5.2, 'taxi')!;
  assert.ok(lead && follower);

  // Break down lead car -> clicking it repairs it and awards +120
  lead.brokenDown = true;
  lead.speed = 0;
  const scoreBeforeRepair = sim.score;
  const repaired = sim.boostVehicle(lead.id);
  assert.equal(repaired, true);
  assert.equal(lead.brokenDown, false, 'clicking broken car repairs it');
  assert.equal(sim.repairsCount, 1);
  assert.ok(sim.score >= scoreBeforeRepair + 120, 'repair awards +120 bonus points');

  // Clicking healthy lead car triggers Traffic Whistle lane-boost on lead + follower behind it
  lead.boostTimer = 0;
  follower.boostTimer = 0;
  const whistled = sim.boostVehicle(lead.id);
  assert.equal(whistled, true);
  assert.ok(lead.boostTimer > 1.0, 'lead car gets boost');
  assert.ok(follower.boostTimer > 1.0, 'follower behind lead car also gets Traffic Whistle boost');
});

test('Green Wave bonus triggers when a vehicle glides non-stop across 2 intersections', () => {
  // Level 4 twin-avenue has 2 intersections along r-w-e-top
  const sim = new TrafficSimulation(4);
  sim.loadLevel(4, 'playing');
  sim.vehicles = [];
  sim.pedestrians = [];

  // Set both intersections to EW green immediately
  for (const inter of sim.intersections.values()) {
    if (inter.phase !== 'ew') {
      sim.toggleIntersectionPhase(inter.id);
      sim.toggleIntersectionPhase(inter.id);
    }
  }

  const route = sim.config.routes.find((r) => r.stops.length >= 2)!;
  assert.ok(route, 'Level 4 has a 2-intersection route');
  const car = sim.spawnVehicleOnRoute(route.id, 1.0, 'taxi')!;
  assert.ok(car);

  let greenWaveSeen = false;
  for (let i = 0; i < 160; i++) {
    sim.step(0.05);
    const evs = sim.drainEvents();
    if (evs.some((e) => e.type === 'green_wave')) greenWaveSeen = true;
  }

  assert.equal(greenWaveSeen, true, 'non-stop multi-intersection glide emits green_wave event');
  assert.ok(sim.greenWaveCount >= 1, 'greenWaveCount increments');
});

test('Endless Shift mode scales through infinite waves without terminating in campaign victory', () => {
  const sim = new TrafficSimulation(1);
  sim.loadLevel(1, 'playing', 0, 'endless');
  assert.equal(sim.config.mode, 'endless');

  // Simulate clearing 24 vehicles (2 full waves in endless mode)
  sim.shields = sim.config.maxShields - 1;
  sim.cleared = 24;
  sim.step(0.05);

  assert.equal(sim.phase, 'playing', 'Endless mode never ends in campaign victory');
  assert.equal(sim.waveIndex, 3, '24 cleared cars reaches wave 3');
  assert.equal(sim.shields, sim.config.maxShields, 'clearing 2 endless waves restores 1 shield heart');
});

test('broken-down car inside an intersection takes click priority over the intersection collider, while healthy cars do not', () => {
  const sim = new TrafficSimulation(14);
  sim.loadLevel(14, 'playing');
  sim.vehicles = [];
  sim.pedestrians = [];

  const route = sim.config.routes[0];
  const stop = route.stops[0];
  const car = sim.spawnVehicleOnRoute(route.id, stop.stopS + 2.2, 'taxi')!;
  assert.ok(car);

  const intersectionId = sim.config.intersections[0].id;
  // Simulate a raycast that hits BOTH the intersection box (first) AND the car inside it (second)
  const overlappingHits = [
    { interactType: 'intersection', intersectionId },
    { interactType: 'car', carId: car.id },
  ];

  // Healthy car inside intersection -> intersection still wins so light toggling works cleanly
  const healthyTarget = resolvePointerInteractTarget(overlappingHits, sim.vehicles);
  assert.deepEqual(healthyTarget, { kind: 'intersection', intersectionId });

  // Car breaks down inside intersection -> repair_car MUST win over intersection!
  car.brokenDown = true;
  car.speed = 0;
  const brokenTarget = resolvePointerInteractTarget(overlappingHits, sim.vehicles);
  assert.deepEqual(brokenTarget, { kind: 'repair_car', carId: car.id });

  // Clicking the resolved repair target repairs the car and lets it resume and clear the intersection
  const scoreBefore = sim.score;
  const repaired = sim.boostVehicle(brokenTarget.carId);
  assert.equal(repaired, true);
  assert.equal(car.brokenDown, false);
  assert.ok(sim.score >= scoreBefore + 120);

  // After repair, clicking overlapping hits goes back to toggling the intersection
  const afterRepairTarget = resolvePointerInteractTarget(overlappingHits, sim.vehicles);
  assert.deepEqual(afterRepairTarget, { kind: 'intersection', intersectionId });

  // Ensure downstream intersections along the route are green so the repaired car can drive straight to exit
  const firstGate = sim.gates.get(stop.gateId)!;
  for (const inter of sim.intersections.values()) {
    if (inter.phase !== firstGate.axis) {
      sim.toggleIntersectionPhase(inter.id);
      sim.toggleIntersectionPhase(inter.id);
    }
  }

  // Car accelerates out of the intersection and clears
  for (let i = 0; i < 140; i++) sim.step(0.05);
  assert.equal(car.cleared, true, 'repaired car resumes driving and clears the map');
});

