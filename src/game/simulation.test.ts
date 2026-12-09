import assert from 'node:assert/strict';
import test from 'node:test';
import { CHARACTER_CLASSES } from './classes';
import {
  DEFAULT_PROGRESSION,
  applyRunReward,
  calculateRunCredits,
  isClassUnlocked,
  purchaseCharacterClass,
} from './progression';
import {
  WEAPONS,
  activateBreaker,
  createEmptyInput,
  createInitialSimState,
  damagePlayer,
  stepSimulation,
  triggerClassSkill,
} from './simulation';

test('Progression Economy: Only Runner is free, purchasing Engineer deducts 500 Credits, and run rewards compute accurately', () => {
  assert.equal(isClassUnlocked(DEFAULT_PROGRESSION, 'runner'), true);
  assert.equal(isClassUnlocked(DEFAULT_PROGRESSION, 'engineer'), false);
  assert.equal(isClassUnlocked(DEFAULT_PROGRESSION, 'hacker'), false);
  assert.equal(CHARACTER_CLASSES.runner.cost, 0);
  assert.equal(CHARACTER_CLASSES.engineer.cost, 500);
  assert.equal(CHARACTER_CLASSES.recon.cost, 800);
  assert.equal(CHARACTER_CLASSES.medic.cost, 1000);
  assert.equal(CHARACTER_CLASSES.vanguard.cost, 1500);
  assert.equal(CHARACTER_CLASSES.hacker.cost, 2000);

  // Cannot buy Engineer with 0 credits
  const failRes = purchaseCharacterClass(DEFAULT_PROGRESSION, 'engineer');
  assert.equal(failRes.ok, false);
  assert.equal(isClassUnlocked(failRes.next, 'engineer'), false);

  // Earn credits from a cleared stage
  const breakdown = calculateRunCredits({
    survivalTime: 60,
    breakersActivated: 3,
    monsterStuns: 4,
    revivesCompleted: 1,
    stage: 1,
    victory: true,
  });
  assert.ok(breakdown.totalEarned >= 800, `Expected >= 800 credits, got ${breakdown.totalEarned}`);
  assert.ok(breakdown.stageClearBonus > 0);

  const afterRun = applyRunReward(DEFAULT_PROGRESSION, breakdown.totalEarned, 1);
  assert.equal(afterRun.highestStage, 2);

  // Now purchase Engineer for 500 Credits
  const buyRes = purchaseCharacterClass(afterRun, 'engineer');
  assert.equal(buyRes.ok, true);
  assert.equal(buyRes.next.credits, afterRun.credits - 500);
  assert.equal(isClassUnlocked(buyRes.next, 'engineer'), true);
});

test('Empty-handed start, scavenging weapons with limited ammo, Cryo Rifle chill, and Flashlight battery drain', () => {
  const sim = createInitialSimState({ classId: 'runner', squadMode: 'solo', stage: 1 });
  sim.phase = 'playing';
  sim.graceTimer = 0;

  // Player starts empty-handed
  assert.equal(sim.player.activeWeapon, 'unarmed');
  assert.equal(sim.player.ownedWeapons.length, 0);
  assert.equal(sim.player.ammo.cryo_rifle, 0);

  // Walk onto the Cryo Rifle pickup
  const cryoSup = sim.supplies.find((s) => s.kind === 'weapon_cryo_rifle');
  assert.ok(cryoSup, 'Map must contain a lootable Cryo Rifle');
  sim.player.x = cryoSup.x;
  sim.player.z = cryoSup.z;
  stepSimulation(sim, createEmptyInput(), 0.016);

  assert.equal(cryoSup.collected, true);
  assert.equal(sim.player.activeWeapon, 'cryo_rifle');
  assert.equal(sim.player.ammo.cryo_rifle, WEAPONS.cryo_rifle.pickupAmmo);

  // Shoot nearest monster with Cryo Rifle -> consumes 1 limited ammo & applies frost slow!
  const target = sim.monsters[0];
  target.x = sim.player.x;
  target.z = sim.player.z - 5.0;
  sim.player.yaw = 0;
  const fireInput = createEmptyInput();
  fireInput.attackPressed = true;
  stepSimulation(sim, fireInput, 0.016);

  assert.equal(sim.player.ammo.cryo_rifle, WEAPONS.cryo_rifle.pickupAmmo - 1);
  assert.ok(target.slowTimer > 4.0, 'Cryo Rifle must heavily slow target monster');

  // Flashlight drains battery when on & toggles off with [F]
  const startBattery = sim.player.flashlightBattery;
  for (let i = 0; i < 20; i++) stepSimulation(sim, createEmptyInput(), 0.05);
  assert.ok(sim.player.flashlightBattery < startBattery, 'Flashlight must drain battery over time');

  const toggleInput = createEmptyInput();
  toggleInput.flashlightTogglePressed = true;
  stepSimulation(sim, toggleInput, 0.016);
  assert.equal(sim.player.flashlightOn, false);
});

test('Multi-monster swarm scaling, Juggernaut instant barricade shatter, Mimic disguise & Hacker EMP', () => {
  const simStage1 = createInitialSimState({ stage: 1, squadMode: 'solo' });
  const simStage4 = createInitialSimState({ stage: 4, squadMode: 'solo' });
  assert.equal(simStage1.monsters.length, 3);
  assert.equal(simStage4.monsters.length, 6);

  // Spawn Juggernaut, Phantom, Mimic explicitly
  const sim = createInitialSimState(
    { classId: 'hacker', squadMode: 'solo', stage: 2 },
    { monsterArchetypes: ['juggernaut', 'phantom', 'mimic', 'banshee'] },
  );
  sim.phase = 'playing';
  sim.graceTimer = 0;

  const jugg = sim.monsters.find((m) => m.archetype === 'juggernaut')!;
  const phantom = sim.monsters.find((m) => m.archetype === 'phantom')!;
  const mimic = sim.monsters.find((m) => m.archetype === 'mimic')!;

  assert.equal(mimic.disguised, true);
  assert.equal(mimic.behavior, 'DISGUISED');

  // Place Phantom, Mimic, and a trap within Hacker EMP range
  phantom.x = sim.player.x + 5;
  phantom.z = sim.player.z;
  mimic.x = sim.player.x - 6;
  mimic.z = sim.player.z;
  sim.traps[0].x = sim.player.x + 3;
  sim.traps[0].z = sim.player.z;
  sim.traps[0].armed = true;

  const activated = triggerClassSkill(sim);
  assert.equal(activated, true);
  assert.equal(sim.traps[0].armed, false, 'Hacker [Q] must remotely disable nearby traps');
  assert.equal(mimic.disguised, false, 'Hacker [Q] must reveal disguised Mimic');
  assert.ok(phantom.jammedTimer > 5, 'Hacker [Q] must jam Phantom');
  assert.ok(mimic.jammedTimer > 5, 'Hacker [Q] must jam Mimic');

  // Juggernaut shatters a closed barricade instantly on smash!
  const bar = sim.barricades[0];
  bar.state = 'closed';
  bar.hp = bar.maxHp;
  jugg.behavior = 'SMASHING_BARRICADE';
  jugg.targetBarricadeId = bar.id;
  jugg.stateTimer = 0.01;
  stepSimulation(sim, createEmptyInput(), 0.05);
  assert.equal(bar.state, 'broken', 'Juggernaut must shatter closed barricades instantly');
});

test('Medic survives 1 lethal hit, Engineer escapes traps 50% faster, and Dramatic Death Sequence triggers defeat', () => {
  const medSim = createInitialSimState({ classId: 'medic', squadMode: 'solo' });
  medSim.phase = 'playing';
  assert.equal(medSim.player.cheatDeathAvailable, true);
  damagePlayer(medSim, 200);
  assert.equal(medSim.player.status, 'alive', 'Medic must survive 1 lethal hit');
  assert.equal(medSim.player.cheatDeathAvailable, false);
  assert.ok(medSim.player.adrenalineTimer >= 4.0);

  // Second lethal hit triggers slow-motion Dramatic Death Sequence -> Defeat with Credits
  medSim.player.invulnerableTimer = 0;
  damagePlayer(medSim, 200);
  assert.equal(medSim.player.status, 'dying');
  for (let i = 0; i < 45; i++) {
    stepSimulation(medSim, createEmptyInput(), 0.05);
  }
  assert.equal(medSim.phase, 'defeat');
  assert.ok(medSim.endStats !== null);
  assert.ok(medSim.endStats.credits.totalEarned >= 0);

  // Engineer escapes traps 50% faster than Runner
  const runSim = createInitialSimState({ classId: 'runner', squadMode: 'solo' });
  const engSim = createInitialSimState({ classId: 'engineer', squadMode: 'solo' });
  runSim.phase = 'playing';
  engSim.phase = 'playing';
  runSim.player.trappedById = runSim.traps[0].id;
  engSim.player.trappedById = engSim.traps[0].id;
  const holdC = createEmptyInput();
  holdC.escapeHeld = true;
  for (let i = 0; i < 10; i++) {
    stepSimulation(runSim, holdC, 0.05);
    stepSimulation(engSim, holdC, 0.05);
  }
  assert.ok(
    engSim.player.trapEscapeProgress > runSim.player.trapEscapeProgress * 1.4,
    'Engineer must escape traps 50% faster',
  );
});

test('All Energy Nodes trigger OVERDRIVE, Runway Blast Door crushes monsters, and Helicopter Cutscene awards Victory Credits', () => {
  const sim = createInitialSimState({ classId: 'runner', squadMode: 'bots', botCount: 2, stage: 1 });
  sim.phase = 'playing';
  sim.graceTimer = 0;

  for (const brk of sim.breakers) {
    activateBreaker(sim, brk.id, 'OPERATIVE');
  }
  assert.equal(sim.extractionUnlocked, true);
  assert.ok(sim.monsters.every((m) => m.overdrive), 'All monsters must enter OVERDRIVE when nodes complete');

  // Sprint onto the Outdoor Extraction Runway past the Containment Blast Door threshold
  sim.player.x = sim.map.helipad.helipadX;
  sim.player.z = sim.map.helipad.crushDoorZ + 0.5;
  stepSimulation(sim, createEmptyInput(), 0.05);

  assert.equal(sim.phase, 'extracting');
  assert.equal(sim.cutscene.active, true);

  // Step through 5 seconds of the real-time 3D Helicopter Extraction Cutscene
  for (let i = 0; i < 110; i++) {
    stepSimulation(sim, createEmptyInput(), 0.05);
    if (sim.phase === 'victory') break;
  }

  assert.equal(sim.cutscene.monstersCrushed, true, 'Containment blast door must crush pursuing monsters');
  assert.ok(sim.cutscene.helicopterAltitude > 12, 'Rescue helicopter must lift off from helipad');
  assert.equal(sim.phase, 'victory');
  assert.ok(sim.endStats !== null);
  assert.ok(sim.endStats.credits.stageClearBonus >= 450);
  assert.ok(sim.endStats.credits.totalEarned > 700);
});
