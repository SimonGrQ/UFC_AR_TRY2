// Modo A: mano/dedos reales contra el bot 3D.
import { ATTACKS, createFighter, classifyHand, evaluateStrike, applyHit, regenStamina, Match, speedOf } from './combat.js';
import { Bot } from './bot.js';

export class FingerMode {
  constructor({ scene, hud, audio, difficulty = 'normal', rounds = 3, roundSeconds = 60, onFinish }) {
    this.hud = hud; this.audio = audio; this.onFinish = onFinish;
    this.player = createFighter('Tú');
    this.botFighter = createFighter('Bot');
    this.bot = new Bot(scene, difficulty);
    this.match = new Match({ rounds, roundSeconds });
    this.cooldowns = [0, 0];
    this.time = 0;
    this.finished = false;
    this.shake = 0;
    this.impacts = []; // {x,y,t,text}
    hud.show(['Tú', `Bot · ${difficulty}`]);
    hud.hint('Puño = puñetazo · Palma = golpe · Índice = finger jab · Palma quieta frente a cámara = bloqueo');
    hud.message('¡Pelea!', 1200);
    audio.bell();
  }

  // hands: [{landmarks, velocities, type?}] — type forzado en demo.
  update(dt, t, hands) {
    if (this.finished) { this.bot.update(dt, t, false); return; }
    this.time += dt;
    regenStamina(this.player, dt); regenStamina(this.botFighter, dt);
    this.cooldowns = this.cooldowns.map(c => Math.max(0, c - dt));

    // Bloqueo del jugador: palma abierta y lenta frente a cámara.
    this.player.blocking = hands.some(h => {
      const type = h.type || classifyHand(h.landmarks);
      const v = h.velocities?.[9] || { x: 0, y: 0 };
      return type === 'palm' && speedOf(v) < 0.35;
    });
    this.botFighter.blocking = this.bot.state === 'block';

    hands.slice(0, 2).forEach((hand, i) => this.tryPlayerStrike(hand, i));

    const launched = this.bot.update(dt, t, this.match.phase === 'fight');
    if (launched) this.botStrike(launched.type);

    const event = this.match.update(dt, [this.player, this.botFighter]);
    this.handleMatchEvent(event);
    this.hud.update([this.player, this.botFighter], this.match);
    this.shake = Math.max(0, this.shake - dt * 4);
  }

  tryPlayerStrike(hand, index) {
    if (this.match.phase !== 'fight' || this.cooldowns[index] > 0) return;
    const type = hand.type || classifyHand(hand.landmarks);
    if (!type) return;
    const pointIndex = type === 'finger' ? 8 : 9; // punta del índice o nudillos
    const point = hand.landmarks[pointIndex];
    const velocity = hand.velocities?.[pointIndex] || { x: 0, y: 0 };
    const hit = evaluateStrike({ point, velocity, type, zones: this.bot.zones() });
    const speed = speedOf(velocity);
    if (!hit) {
      if (speed >= ATTACKS[type].minSpeed * 1.6) { // golpe al aire
        this.player.stats.thrown++;
        this.cooldowns[index] = ATTACKS[type].cooldown;
        this.audio.whiff();
      }
      return;
    }
    this.player.stats.thrown++;
    this.cooldowns[index] = ATTACKS[type].cooldown;
    if (this.player.stamina < ATTACKS[type].staminaCost) {
      this.hud.message('¡Sin stamina!', 700);
      return;
    }
    const reaction = this.bot.reactToIncoming();
    if (reaction === 'dodge') {
      this.hud.message('¡El bot esquiva!', 800);
      this.audio.whiff();
      return;
    }
    this.botFighter.blocking = reaction === 'block';
    const result = applyHit(this.player, this.botFighter, {
      type, speed: hit.speed, zonePart: hit.zone.part, now: this.time,
    });
    this.bot.onHit(result.damage);
    this.impacts.push({ x: hit.zone.x, y: hit.zone.y, t: this.time, text: `-${result.damage}` });
    if (result.blocked) { this.audio.block(); this.hud.message('Bloqueado', 700); }
    else { this.audio.hit(0.7 + hit.speed * 0.4); this.audio.vibrate(35); }
    if (this.player.combo >= 3) this.hud.message(`¡Combo x${this.player.combo}!`, 900);
  }

  botStrike(type) {
    this.botFighter.stats.thrown++;
    this.audio.whiff();
    // El golpe del bot conecta salvo bloqueo del jugador (prob. según stamina).
    const result = applyHit(this.botFighter, this.player, {
      type, speed: 1.1, zonePart: Math.random() < 0.45 ? 'head' : 'torso', now: this.time,
    });
    const scaled = Math.round(result.damage * this.bot.cfg.damage * 10) / 10;
    this.player.health = Math.max(0, this.player.health + result.damage - scaled);
    if (result.blocked) { this.audio.block(); this.hud.message('¡Bloqueado!', 800); }
    else {
      this.audio.hit(1); this.audio.vibrate(90); this.shake = 1;
      this.hud.message(`${ATTACKS[type].label} del bot: -${scaled}`, 900);
    }
  }

  handleMatchEvent(event) {
    if (!event) return;
    if (event === 'ko') {
      this.audio.ko();
      if (this.botFighter.health <= 0) this.bot.setState('ko');
      this.finish(this.match.winner === 0 ? '¡KO! Has ganado' : 'KO. El bot gana');
    } else if (event === 'roundEnd') {
      this.audio.bell();
      this.hud.message(`Fin de la ronda ${this.match.round}`, 2000);
    } else if (event === 'roundStart') {
      this.audio.bell();
      this.hud.message(`Ronda ${this.match.round}: ¡pelea!`, 1400);
    } else if (event === 'finished') {
      this.finish(this.match.winner === 0 ? 'Victoria por decisión' :
        this.match.winner === 1 ? 'El bot gana por decisión' : 'Empate');
    }
  }

  finish(title) {
    if (this.finished) return;
    this.finished = true;
    setTimeout(() => this.onFinish?.(title, [this.player, this.botFighter], this.match), 900);
  }

  drawOverlay(ctx, w, h) {
    this.impacts = this.impacts.filter(i => this.time - i.t < 0.8);
    ctx.save();
    ctx.font = `bold ${Math.max(18, w * 0.045)}px system-ui`;
    ctx.textAlign = 'center';
    for (const i of this.impacts) {
      const age = this.time - i.t;
      ctx.globalAlpha = 1 - age / 0.8;
      ctx.fillStyle = '#ffd166';
      ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.lineWidth = 4;
      const y = i.y * h - age * 60;
      ctx.strokeText(i.text, i.x * w, y);
      ctx.fillText(i.text, i.x * w, y);
      ctx.beginPath();
      ctx.arc(i.x * w, i.y * h, 14 + age * 55, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255,209,102,.8)'; ctx.lineWidth = 3; ctx.stroke();
    }
    ctx.restore();
  }
}
