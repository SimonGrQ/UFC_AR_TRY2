// Tests de la lógica de combate con landmarks sintéticos. Ejecutar: node tests/combat.test.js
import assert from 'node:assert/strict';
import {
  ATTACKS, createFighter, classifyHand, evaluateStrike, applyHit, accuracy,
  Match, assignPlayers, trackPlayers, poseZones, isGuarding, isDucking, checkShadowHit,
} from '../js/combat.js';

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log(`ok - ${name}`); };

// Mano sintética: muñeca en (0.5,0.8); dedos extendidos o cerrados según flags.
function hand({ index = false, middle = false, ring = false, pinky = false } = {}) {
  const lm = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.8 }));
  const set = (pip, tip, ext, x) => {
    lm[pip] = { x, y: 0.62 };
    lm[tip] = ext ? { x, y: 0.38 } : { x, y: 0.72 }; // cerrada: punta cerca de la muñeca
  };
  set(6, 8, index, 0.44); set(10, 12, middle, 0.48); set(14, 16, ring, 0.52); set(18, 20, pinky, 0.56);
  return lm;
}

// Pose sintética centrada en cx, con muñecas y cabeza configurables.
function pose(cx, { wristY = 0.35, headY = 0.25 } = {}) {
  const lm = Array.from({ length: 33 }, () => ({ x: cx, y: 0.6 }));
  lm[0] = { x: cx, y: headY };
  lm[11] = { x: cx - 0.07, y: 0.38 }; lm[12] = { x: cx + 0.07, y: 0.38 };
  lm[15] = { x: cx - 0.05, y: wristY }; lm[16] = { x: cx + 0.05, y: wristY };
  lm[23] = { x: cx - 0.05, y: 0.62 }; lm[24] = { x: cx + 0.05, y: 0.62 };
  return lm;
}

test('classifyHand: puño, palma e índice', () => {
  assert.equal(classifyHand(hand()), 'fist');
  assert.equal(classifyHand(hand({ index: true, middle: true, ring: true, pinky: true })), 'palm');
  assert.equal(classifyHand(hand({ index: true })), 'finger');
  assert.equal(classifyHand(null), null);
});

test('evaluateStrike exige velocidad y proximidad', () => {
  const zones = [{ x: 0.5, y: 0.35, r: 0.13, part: 'head' }];
  assert.ok(evaluateStrike({ point: { x: 0.5, y: 0.35 }, velocity: { x: 1.4, y: 0 }, type: 'fist', zones }));
  assert.equal(evaluateStrike({ point: { x: 0.5, y: 0.35 }, velocity: { x: 0.2, y: 0 }, type: 'fist', zones }), null, 'lento no golpea');
  assert.equal(evaluateStrike({ point: { x: 0.1, y: 0.9 }, velocity: { x: 2, y: 0 }, type: 'fist', zones }), null, 'fuera de zona no golpea');
});

test('applyHit: daño, cabeza, bloqueo, esquiva y combo', () => {
  const a = createFighter('A'), b = createFighter('B');
  const hit = applyHit(a, b, { type: 'fist', speed: 1.5, zonePart: 'head', now: 0 });
  assert.ok(hit.damage > ATTACKS.fist.baseDamage, 'cabeza+velocidad amplifican');
  assert.ok(b.health < 100 && a.stats.landed === 1 && a.combo === 1);
  applyHit(a, b, { type: 'fist', speed: 1.5, zonePart: 'torso', now: 1 });
  assert.equal(a.combo, 2, 'combo dentro de ventana');
  applyHit(a, b, { type: 'fist', speed: 1.5, zonePart: 'torso', now: 10 });
  assert.equal(a.combo, 1, 'combo caduca');
  b.blocking = true;
  const before = b.health;
  const blocked = applyHit(a, b, { type: 'cross', speed: 1.5, zonePart: 'torso', now: 11 });
  assert.ok(blocked.blocked && before - b.health < 5, 'bloqueo reduce daño');
  b.blocking = false; b.ducking = true;
  const ducked = applyHit(a, b, { type: 'jab', speed: 1.5, zonePart: 'head', now: 12 });
  assert.equal(ducked.damage, 0, 'agachado esquiva golpe a la cabeza');
});

test('KO y precisión', () => {
  const a = createFighter('A'), b = createFighter('B');
  b.health = 3; a.stats.thrown = 4;
  const r = applyHit(a, b, { type: 'kick', speed: 2, zonePart: 'head', now: 0 });
  assert.ok(r.ko && b.health === 0);
  assert.equal(accuracy(a), 25);
});

test('Match: KO termina, rondas y decisión', () => {
  const a = createFighter('A'), b = createFighter('B');
  const m = new Match({ rounds: 3, roundSeconds: 60 });
  b.health = 0;
  assert.equal(m.update(0.1, [a, b]), 'ko');
  assert.equal(m.winner, 0);

  const c = createFighter('C'), d = createFighter('D');
  const m2 = new Match({ rounds: 1, roundSeconds: 1 });
  d.health = 60;
  assert.equal(m2.update(1.1, [c, d]), 'roundEnd');
  assert.equal(m2.roundWins[0], 1);
  assert.equal(m2.update(4.1, [c, d]), 'finished');
  assert.equal(m2.winner, 0);
});

test('Duelo: asignación P1/P2 y tracking por proximidad', () => {
  const left = pose(0.3), right = pose(0.7);
  const [p1, p2] = assignPlayers([right, left]);
  assert.ok(p1[0].x < p2[0].x, 'P1 a la izquierda');
  // En el siguiente frame el detector devuelve el orden invertido: identidad estable.
  const left2 = pose(0.32), right2 = pose(0.68);
  const [t1, t2] = trackPlayers([{ x: 0.3, y: 0.62 }, { x: 0.7, y: 0.62 }], [right2, left2]);
  assert.ok(t1[0].x < 0.5 && t2[0].x > 0.5);
  assert.equal(assignPlayers([left]), null, 'con una persona no hay duelo');
});

test('Duelo: zonas, guardia, agachado y golpe en sombra', () => {
  const rival = pose(0.7);
  const zones = poseZones(rival);
  assert.equal(zones[0].part, 'head');
  assert.ok(isGuarding(pose(0.3, { wristY: 0.3 })), 'manos arriba = guardia');
  assert.ok(!isGuarding(pose(0.3, { wristY: 0.7 })), 'manos abajo = sin guardia');
  assert.ok(isDucking(pose(0.3, { headY: 0.38 }), 0.25), 'cabeza baja = agachado');
  assert.ok(!isDucking(pose(0.3), 0.25));
  const hit = checkShadowHit({ wrist: { x: 0.7, y: 0.25 }, velocity: { x: 1.6, y: 0 }, opponentZones: zones });
  assert.ok(hit && hit.zone.part === 'head', 'muñeca rápida en la cabeza puntúa');
  assert.equal(checkShadowHit({ wrist: { x: 0.7, y: 0.25 }, velocity: { x: 0.3, y: 0 }, opponentZones: zones }), null, 'sin velocidad no puntúa');
});

console.log(`\n${passed} tests superados`);
