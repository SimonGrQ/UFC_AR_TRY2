// Modo B: duelo de 2 personas en el mismo móvil (cámara frontal, golpes en sombra).
import {
  POSE, createFighter, applyHit, regenStamina, Match,
  assignPlayers, trackPlayers, poseCenter, poseZones, isGuarding, isDucking, checkShadowHit,
} from './combat.js';

export class DuelMode {
  constructor({ hud, audio, rounds = 3, roundSeconds = 60, onFinish }) {
    this.hud = hud; this.audio = audio; this.onFinish = onFinish;
    this.fighters = [createFighter('Jugador 1'), createFighter('Jugador 2')];
    this.match = new Match({ rounds, roundSeconds });
    this.phase = 'calibration'; // calibration | fight | finished
    this.calibrationT = 0;
    this.centers = null;
    this.baselineHeadY = [null, null];
    this.cooldowns = [[0, 0], [0, 0]]; // por jugador y muñeca
    this.time = 0;
    this.finished = false;
    this.poses = null;
    this.lostTimer = 0;
    this.impacts = [];
    hud.show(['Jugador 1', 'Jugador 2']);
    hud.hint('Golpes EN SOMBRA, sin contacto. Mantened distancia y espacio libre alrededor.');
    hud.message('Calibración: colocaos cada uno a un lado', 2500);
  }

  // poseResults: [{landmarks, velocities}] del PoseLandmarker o sintéticos en demo.
  update(dt, poseResults) {
    if (this.finished) return;
    this.time += dt;
    const poses = (poseResults || []).map(p => p.landmarks);
    const velocities = (poseResults || []).map(p => p.velocities);

    if (poses.length < 2) {
      this.lostTimer += dt;
      if (this.phase === 'fight' && this.lostTimer > 0.8)
        this.hud.hint('⚠ Solo se detecta a una persona. Volved a encuadraros los dos.');
      this.poses = null;
      return;
    }
    this.lostTimer = 0;

    let ordered, orderedVel;
    if (!this.centers) {
      ordered = assignPlayers(poses);
      orderedVel = ordered.map(p => velocities[poses.indexOf(p)]);
    } else {
      ordered = trackPlayers(this.centers, poses);
      orderedVel = ordered.map(p => velocities[poses.indexOf(p)]);
    }
    this.poses = ordered;
    this.centers = ordered.map(poseCenter);

    if (this.phase === 'calibration') {
      this.calibrationT += dt;
      const left = Math.ceil(3 - this.calibrationT);
      this.hud.hint(`Calibrando… P1 a la izquierda, P2 a la derecha. Empezamos en ${Math.max(0, left)}`);
      if (this.calibrationT >= 3) {
        this.baselineHeadY = ordered.map(p => p[POSE.nose].y);
        this.phase = 'fight';
        this.audio.bell();
        this.hud.message('¡Pelea en sombra!', 1300);
        this.hud.hint('Muñeca rápida hacia cabeza/torso del rival = punto. Guardia arriba defiende; agáchate para esquivar.');
      }
      return;
    }

    regenStamina(this.fighters[0], dt); regenStamina(this.fighters[1], dt);
    this.cooldowns = this.cooldowns.map(row => row.map(c => Math.max(0, c - dt)));
    ordered.forEach((lm, i) => {
      this.fighters[i].blocking = isGuarding(lm);
      this.fighters[i].ducking = isDucking(lm, this.baselineHeadY[i]);
    });

    if (this.match.phase === 'fight') {
      [0, 1].forEach(attackerIdx => {
        const defenderIdx = 1 - attackerIdx;
        const zones = poseZones(ordered[defenderIdx]);
        [POSE.lWrist, POSE.rWrist].forEach((wristIdx, w) => {
          if (this.cooldowns[attackerIdx][w] > 0) return;
          const hit = checkShadowHit({
            wrist: ordered[attackerIdx][wristIdx],
            velocity: orderedVel[attackerIdx]?.[wristIdx],
            opponentZones: zones,
          });
          if (!hit) return;
          this.cooldowns[attackerIdx][w] = 0.45;
          this.fighters[attackerIdx].stats.thrown++;
          const result = applyHit(this.fighters[attackerIdx], this.fighters[defenderIdx], {
            type: 'jab', speed: hit.speed, zonePart: hit.zone.part, now: this.time,
          });
          this.impacts.push({ x: hit.zone.x, y: hit.zone.y, t: this.time, text: `P${attackerIdx + 1} -${result.damage}` });
          if (result.blocked) this.audio.block(); else { this.audio.hit(0.8); this.audio.vibrate(50); }
        });
      });
    }

    const event = this.match.update(dt, this.fighters);
    if (event === 'ko') {
      this.audio.ko();
      this.finish(`¡KO! Gana el Jugador ${this.match.winner + 1}`);
    } else if (event === 'roundEnd') {
      this.audio.bell();
      this.hud.message(`Fin de la ronda ${this.match.round}`, 2000);
    } else if (event === 'roundStart') {
      this.audio.bell();
      this.hud.message(`Ronda ${this.match.round}: ¡pelea!`, 1400);
    } else if (event === 'finished') {
      this.finish(this.match.winner === 'draw' ? 'Empate' :
        `Gana el Jugador ${this.match.winner + 1} por decisión`);
    }
    this.hud.update(this.fighters, this.match);
  }

  finish(title) {
    if (this.finished) return;
    this.finished = true;
    this.phase = 'finished';
    setTimeout(() => this.onFinish?.(title, this.fighters, this.match), 900);
  }

  drawOverlay(ctx, w, h) {
    ctx.save();
    if (this.poses) {
      const colors = ['#19b8d6', '#ff5964'];
      const bones = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28]];
      this.poses.forEach((lm, i) => {
        ctx.strokeStyle = colors[i]; ctx.lineWidth = 4; ctx.lineCap = 'round';
        bones.forEach(([a, b]) => {
          ctx.beginPath(); ctx.moveTo(lm[a].x * w, lm[a].y * h); ctx.lineTo(lm[b].x * w, lm[b].y * h); ctx.stroke();
        });
        [POSE.nose, POSE.lWrist, POSE.rWrist].forEach(idx => {
          ctx.beginPath(); ctx.arc(lm[idx].x * w, lm[idx].y * h, idx === 0 ? 9 : 13, 0, Math.PI * 2);
          ctx.fillStyle = colors[i]; ctx.fill();
          ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
        });
        ctx.font = `bold ${Math.max(16, w * 0.04)}px system-ui`;
        ctx.textAlign = 'center'; ctx.fillStyle = colors[i];
        ctx.fillText(`P${i + 1}`, lm[POSE.nose].x * w, lm[POSE.nose].y * h - 24);
        if (this.fighters[i].blocking) ctx.fillText('🛡', lm[POSE.nose].x * w + 34, lm[POSE.nose].y * h - 24);
      });
    }
    this.impacts = this.impacts.filter(i => this.time - i.t < 0.8);
    ctx.font = `bold ${Math.max(18, w * 0.045)}px system-ui`;
    ctx.textAlign = 'center';
    for (const i of this.impacts) {
      const age = this.time - i.t;
      ctx.globalAlpha = 1 - age / 0.8;
      ctx.fillStyle = '#ffd166'; ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.lineWidth = 4;
      ctx.strokeText(i.text, i.x * w, i.y * h - age * 60);
      ctx.fillText(i.text, i.x * w, i.y * h - age * 60);
    }
    ctx.restore();
  }
}
