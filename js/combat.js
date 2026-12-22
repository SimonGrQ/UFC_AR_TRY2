// Lógica de combate pura: sin DOM, sin cámara, sin Three.js. Testeable con Node.
// Coordenadas normalizadas de pantalla: x,y en [0,1], y crece hacia abajo.

export const ATTACKS = {
  fist:   { label: 'Puñetazo',    baseDamage: 9, minSpeed: 0.9, staminaCost: 10, cooldown: 0.35 },
  palm:   { label: 'Golpe de palma', baseDamage: 6, minSpeed: 0.7, staminaCost: 7, cooldown: 0.30 },
  finger: { label: 'Finger jab',  baseDamage: 4, minSpeed: 0.6, staminaCost: 4, cooldown: 0.22 },
  jab:    { label: 'Jab',         baseDamage: 7, minSpeed: 0.8, staminaCost: 8, cooldown: 0.35 },
  cross:  { label: 'Cross',       baseDamage: 11, minSpeed: 0.9, staminaCost: 13, cooldown: 0.5 },
  kick:   { label: 'Patada',      baseDamage: 13, minSpeed: 0.9, staminaCost: 16, cooldown: 0.7 },
};

export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const speedOf = (v) => Math.hypot(v.x, v.y);

export function createFighter(name) {
  return {
    name, health: 100, stamina: 100, blocking: false, ducking: false,
    combo: 0, maxCombo: 0, lastHitAt: -Infinity,
    stats: { thrown: 0, landed: 0, blocked: 0, damageDealt: 0 },
  };
}

export function regenStamina(fighter, dt, rate = 14) {
  fighter.stamina = Math.min(100, fighter.stamina + rate * dt);
}

// Clasifica la mano a partir de 21 landmarks de MediaPipe HandLandmarker.
// Dedo extendido: la punta está más lejos de la muñeca que la articulación PIP.
export function classifyHand(lm) {
  if (!lm || lm.length < 21) return null;
  const wrist = lm[0];
  const fingers = [ // [punta, pip]
    [8, 6], [12, 10], [16, 14], [20, 18],
  ];
  const extended = fingers.map(([tip, pip]) => dist(lm[tip], wrist) > dist(lm[pip], wrist) * 1.08);
  const count = extended.filter(Boolean).length;
  if (extended[0] && count === 1) return 'finger';
  if (count >= 3) return 'palm';
  if (count <= 1) return 'fist';
  return 'palm';
}

// Zona objetivo circular {x,y,r,part}. Devuelve la zona golpeada o null.
export function evaluateStrike({ point, velocity, type, zones }) {
  const profile = ATTACKS[type];
  if (!profile || !point || !velocity) return null;
  const speed = speedOf(velocity);
  if (speed < profile.minSpeed) return null;
  for (const zone of zones) {
    if (dist(point, zone) <= zone.r) return { zone, speed, type };
  }
  return null;
}

// Aplica daño de un impacto. Devuelve {damage, blocked, ko}.
export function applyHit(attacker, defender, { type, speed = 1, zonePart = 'torso', now = 0 }) {
  const profile = ATTACKS[type] || ATTACKS.jab;
  const speedBonus = Math.min(1.8, 0.7 + speed * 0.45);
  const zoneBonus = zonePart === 'head' ? 1.35 : 1;
  let damage = profile.baseDamage * speedBonus * zoneBonus;
  let blocked = false;
  if (defender.blocking) { damage *= 0.25; blocked = true; defender.stats.blocked++; }
  if (defender.ducking && zonePart === 'head') damage = 0; // esquiva agachándose
  damage = Math.round(damage * 10) / 10;
  defender.health = Math.max(0, defender.health - damage);
  attacker.stamina = Math.max(0, attacker.stamina - profile.staminaCost);
  attacker.stats.landed++;
  attacker.stats.damageDealt += damage;
  if (now - attacker.lastHitAt <= 2.5) attacker.combo++; else attacker.combo = 1;
  attacker.lastHitAt = now;
  attacker.maxCombo = Math.max(attacker.maxCombo, attacker.combo);
  return { damage, blocked, ko: defender.health <= 0 };
}

export function accuracy(fighter) {
  return fighter.stats.thrown ? Math.round((fighter.stats.landed / fighter.stats.thrown) * 100) : 0;
}

// Máquina de rondas: KO, fin de ronda, decisión por vida/daño.
export class Match {
  constructor({ rounds = 3, roundSeconds = 60 } = {}) {
    this.totalRounds = rounds;
    this.roundSeconds = roundSeconds;
    this.round = 1;
    this.timeLeft = roundSeconds;
    this.phase = 'fight'; // fight | roundEnd | finished
    this.winner = null;   // 0 | 1 | 'draw'
    this.roundWins = [0, 0];
    this.restTimer = 0;
  }
  // fighters: [f0, f1]. Devuelve evento: null | 'ko' | 'roundEnd' | 'finished'
  update(dt, fighters) {
    if (this.phase === 'finished') return null;
    if (this.phase === 'roundEnd') {
      this.restTimer -= dt;
      if (this.restTimer <= 0) {
        if (this.round >= this.totalRounds) return this.finishByDecision(fighters);
        this.round++;
        this.timeLeft = this.roundSeconds;
        fighters.forEach(f => { f.health = 100; f.stamina = 100; f.combo = 0; });
        this.phase = 'fight';
        return 'roundStart';
      }
      return null;
    }
    const koIndex = fighters.findIndex(f => f.health <= 0);
    if (koIndex !== -1) {
      this.winner = 1 - koIndex;
      this.phase = 'finished';
      return 'ko';
    }
    this.timeLeft -= dt;
    if (this.timeLeft <= 0) {
      this.timeLeft = 0;
      const [a, b] = fighters;
      if (a.health !== b.health) this.roundWins[a.health > b.health ? 0 : 1]++;
      else if (a.stats.damageDealt !== b.stats.damageDealt)
        this.roundWins[a.stats.damageDealt > b.stats.damageDealt ? 0 : 1]++;
      this.phase = 'roundEnd';
      this.restTimer = 4;
      return 'roundEnd';
    }
    return null;
  }
  finishByDecision(fighters) {
    this.phase = 'finished';
    if (this.roundWins[0] !== this.roundWins[1])
      this.winner = this.roundWins[0] > this.roundWins[1] ? 0 : 1;
    else if (fighters[0].stats.damageDealt !== fighters[1].stats.damageDealt)
      this.winner = fighters[0].stats.damageDealt > fighters[1].stats.damageDealt ? 0 : 1;
    else this.winner = 'draw';
    return 'finished';
  }
}

// ---------- Duelo 2P: poses ----------
// Índices MediaPipe Pose: 0 nariz, 11/12 hombros, 15/16 muñecas, 23/24 caderas.
export const POSE = { nose: 0, lShoulder: 11, rShoulder: 12, lWrist: 15, rWrist: 16, lHip: 23, rHip: 24 };

export function poseCenter(lm) {
  return { x: (lm[POSE.lHip].x + lm[POSE.rHip].x) / 2, y: (lm[POSE.lHip].y + lm[POSE.rHip].y) / 2 };
}

// Asigna P1 (izquierda en pantalla) y P2 (derecha) en la calibración.
export function assignPlayers(poses) {
  if (!poses || poses.length < 2) return null;
  const sorted = [...poses].sort((a, b) => poseCenter(a).x - poseCenter(b).x);
  return [sorted[0], sorted[1]];
}

// Mantiene identidad por proximidad al centro anterior. Devuelve [p1, p2] o null.
export function trackPlayers(prevCenters, poses) {
  if (!poses || poses.length < 2 || !prevCenters) return null;
  const centers = poses.map(poseCenter);
  const direct = dist(prevCenters[0], centers[0]) + dist(prevCenters[1], centers[1]);
  const crossed = dist(prevCenters[0], centers[1]) + dist(prevCenters[1], centers[0]);
  return crossed < direct ? [poses[1], poses[0]] : [poses[0], poses[1]];
}

export function poseZones(lm) {
  const shoulderMid = { x: (lm[POSE.lShoulder].x + lm[POSE.rShoulder].x) / 2, y: (lm[POSE.lShoulder].y + lm[POSE.rShoulder].y) / 2 };
  const hipMid = poseCenter(lm);
  const torso = { x: (shoulderMid.x + hipMid.x) / 2, y: (shoulderMid.y + hipMid.y) / 2 };
  const width = Math.max(0.08, dist(lm[POSE.lShoulder], lm[POSE.rShoulder]));
  return [
    { x: lm[POSE.nose].x, y: lm[POSE.nose].y, r: width * 0.55, part: 'head' },
    { x: torso.x, y: torso.y, r: width * 0.95, part: 'torso' },
  ];
}

// Guardia: ambas muñecas a la altura de la cara/hombros o por encima.
export function isGuarding(lm) {
  const shoulderY = Math.min(lm[POSE.lShoulder].y, lm[POSE.rShoulder].y);
  return lm[POSE.lWrist].y <= shoulderY + 0.04 && lm[POSE.rWrist].y <= shoulderY + 0.04;
}

// Agachado respecto a la Y de cabeza calibrada (y crece hacia abajo).
export function isDucking(lm, baselineHeadY) {
  return baselineHeadY != null && lm[POSE.nose].y > baselineHeadY + 0.07;
}

// Golpe en sombra: muñeca rápida dentro de la zona del rival. Sin contacto real.
export function checkShadowHit({ wrist, velocity, opponentZones, minSpeed = 0.85 }) {
  if (!wrist || !velocity || speedOf(velocity) < minSpeed) return null;
  for (const zone of opponentZones) {
    if (dist(wrist, zone) <= zone.r) return { zone, speed: speedOf(velocity) };
  }
  return null;
}
