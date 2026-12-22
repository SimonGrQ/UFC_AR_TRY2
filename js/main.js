// Arranque y orquestación: menú, cámara/visión, bucle de juego, demo y resultados.
import * as THREE from 'three';
import { startCamera, stopCamera, CameraError } from './camera.js';
import { Vision, syntheticHand, syntheticPose } from './vision.js';
import { FingerMode } from './mode-finger.js';
import { DuelMode } from './mode-duel.js';
import { Hud } from './hud.js';
import { GameAudio } from './audio.js';
import { accuracy } from './combat.js';

const $ = (id) => document.getElementById(id);
const els = {
  menu: $('menu'), game: $('game'), results: $('results'), error: $('menu-error'),
  video: $('camera-video'), demoBg: $('demo-bg'), gl: $('gl'), overlay: $('overlay'),
  loading: $('loading'), demoControls: $('demo-controls'),
};
const hud = new Hud();
const audio = new GameAudio();
const vision = new Vision();

let renderer, scene, camera3d;
let mode = null;          // FingerMode | DuelMode
let modeKind = null;      // 'finger' | 'duel'
let demo = false;
let paused = false;
let raf = null;
let lastT = 0;
let mirror = false;
let lastConfig = null;

// Estado demo (ratón/táctil)
const demoPointer = { x: 0.5, y: 0.55, vx: 0, vy: 0, active: false, lastX: 0.5, lastY: 0.55, lastT: 0 };
let demoAttack = 'fist';
const demoDuel = { punch: [0, 0], punchVel: [0, 0] };

function initThree() {
  if (renderer) return;
  renderer = new THREE.WebGLRenderer({ canvas: els.gl, alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  scene = new THREE.Scene();
  camera3d = new THREE.PerspectiveCamera(55, 1, 0.1, 50);
  camera3d.position.set(0, 0.15, 0);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x33415e, 1.15));
  const key = new THREE.DirectionalLight(0xffffff, 1.6);
  key.position.set(2, 4, 3); scene.add(key);
  const rim = new THREE.DirectionalLight(0x19b8d6, 0.7);
  rim.position.set(-3, 2, -2); scene.add(rim);
  resize();
}
function resize() {
  const w = innerWidth, h = innerHeight;
  renderer?.setSize(w, h, false);
  if (camera3d) { camera3d.aspect = w / h; camera3d.updateProjectionMatrix(); }
  els.overlay.width = w * Math.min(devicePixelRatio, 2);
  els.overlay.height = h * Math.min(devicePixelRatio, 2);
}
addEventListener('resize', resize);
addEventListener('orientationchange', resize);
window.visualViewport?.addEventListener('resize', resize);

function showError(message) {
  els.error.textContent = message;
  els.error.classList.remove('hidden');
  els.error.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

async function startGame(kind, useDemo) {
  audio.unlock();
  els.error.classList.add('hidden');
  modeKind = kind; demo = useDemo; paused = false;
  lastConfig = { kind, useDemo };
  const rounds = Number($('rounds').value);
  const roundSeconds = Number($('round-seconds').value);

  els.menu.classList.add('hidden');
  els.results.classList.add('hidden');
  els.game.classList.remove('hidden');
  els.demoBg.classList.toggle('hidden', !useDemo);
  els.video.classList.toggle('hidden', useDemo);
  els.demoControls.classList.toggle('hidden', !(useDemo && kind === 'finger'));
  initThree();
  resize();

  try {
    if (!useDemo) {
      els.loading.textContent = 'Abriendo cámara…';
      els.loading.classList.remove('hidden');
      const facing = kind === 'duel' ? 'user' : $('camera-a').value;
      mirror = facing === 'user';
      await startCamera(els.video, facing);
      els.loading.textContent = 'Cargando modelos de visión (se procesa en tu móvil)…';
      await vision.init({ hands: kind === 'finger', poses: kind === 'duel' });
      els.loading.classList.add('hidden');
    }
  } catch (err) {
    els.loading.classList.add('hidden');
    quitToMenu();
    showError(err instanceof CameraError ? err.message :
      `No se pudieron cargar los modelos de visión (${err.message}). Comprueba tu conexión o usa el modo demo sin cámara.`);
    return;
  }

  const onFinish = (title, fighters, match) => showResults(title, fighters, match);
  if (kind === 'finger') {
    mode = new FingerMode({
      scene, hud, audio, difficulty: $('difficulty').value,
      rounds, roundSeconds, onFinish,
    });
    if (useDemo) hud.hint('Demo: mueve el ratón o el dedo rápido sobre el bot para golpear. Elige ataque abajo; Bloqueo te protege.');
  } else {
    mode = new DuelMode({ hud, audio, rounds, roundSeconds, onFinish });
    if (useDemo) hud.hint('Demo: toca la mitad izquierda para que golpee P1 y la derecha para P2 (o teclas A / L).');
  }
  lastT = performance.now();
  cancelAnimationFrame(raf);
  raf = requestAnimationFrame(loop);
}

function demoHands() {
  const type = demoAttack === 'block' ? 'palm' : demoAttack;
  const velocity = demoAttack === 'block' ? { x: 0, y: 0 } : { x: demoPointer.vx, y: demoPointer.vy };
  const landmarks = syntheticHand(demoPointer, type);
  const velocities = landmarks.map(() => velocity);
  return [{ landmarks, velocities, type }];
}

function demoPoses(t) {
  return [0.28, 0.72].map((cx, i) => {
    const landmarks = syntheticPose(cx, { punch: demoDuel.punch[i], t });
    const velocities = landmarks.map(() => ({ x: 0, y: 0 }));
    const dir = i === 0 ? 1 : -1;
    velocities[15] = { x: dir * demoDuel.punchVel[i], y: 0 };
    return { landmarks, velocities };
  });
}

function loop(nowMs) {
  raf = requestAnimationFrame(loop);
  const dt = Math.min(0.05, (nowMs - lastT) / 1000 || 0.016);
  lastT = nowMs;
  if (paused || !mode) return;
  const t = nowMs / 1000;

  // Decaimiento de la velocidad del puntero demo y de los puñetazos demo.
  demoPointer.vx *= Math.pow(0.001, dt); demoPointer.vy *= Math.pow(0.001, dt);
  demoDuel.punch = demoDuel.punch.map((p, i) => {
    const next = Math.max(0, p - dt * 2.4);
    demoDuel.punchVel[i] = (next - p) / Math.max(dt, 0.001) * -1 * (p > 0.85 ? 0 : 1) + demoDuel.punchVel[i] * 0.5;
    return next;
  });

  if (modeKind === 'finger') {
    const hands = demo ? demoHands() : vision.detectHands(els.video, mirror);
    mode.update(dt, t, hands);
    drawHandCursors(hands);
    if (mode.shake > 0) {
      els.gl.style.transform = `translate(${(Math.random() - 0.5) * 14 * mode.shake}px, ${(Math.random() - 0.5) * 10 * mode.shake}px)`;
    } else els.gl.style.transform = '';
    renderer.render(scene, camera3d);
  } else {
    const poses = demo ? demoPoses(t) : vision.detectPoses(els.video, mirror);
    mode.update(dt, poses);
    renderer.clear();
  }
  drawOverlay();
}

function drawHandCursors(hands) {
  const ctx = els.overlay.getContext('2d');
  const w = els.overlay.width, h = els.overlay.height;
  ctx.clearRect(0, 0, w, h);
  ctx.save();
  hands.forEach(hand => {
    const p = hand.landmarks[9];
    ctx.beginPath(); ctx.arc(p.x * w, p.y * h, Math.max(16, w * 0.035), 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,89,100,.35)'; ctx.fill();
    ctx.strokeStyle = '#ff5964'; ctx.lineWidth = 3; ctx.stroke();
    ctx.font = `${Math.max(20, w * 0.045)}px system-ui`;
    ctx.textAlign = 'center'; ctx.fillText('🥊', p.x * w, p.y * h + 8);
  });
  ctx.restore();
}

function drawOverlay() {
  const ctx = els.overlay.getContext('2d');
  if (modeKind === 'duel') ctx.clearRect(0, 0, els.overlay.width, els.overlay.height);
  mode?.drawOverlay(ctx, els.overlay.width, els.overlay.height);
}

function showResults(title, fighters, match) {
  $('results-title').textContent = title;
  $('results-body').innerHTML = fighters.map(f => `
    <div class="stat-card"><h3>${f.name}</h3><table>
      <tr><td>Vida restante</td><td>${Math.round(f.health)}%</td></tr>
      <tr><td>Golpes lanzados</td><td>${f.stats.thrown}</td></tr>
      <tr><td>Golpes conectados</td><td>${f.stats.landed}</td></tr>
      <tr><td>Precisión</td><td>${accuracy(f)}%</td></tr>
      <tr><td>Daño infligido</td><td>${Math.round(f.stats.damageDealt)}</td></tr>
      <tr><td>Combo máximo</td><td>x${f.maxCombo}</td></tr>
      <tr><td>Golpes bloqueados</td><td>${f.stats.blocked}</td></tr>
    </table></div>`).join('') +
    `<p class="tagline">Rondas ganadas: ${match.roundWins[0]} — ${match.roundWins[1]}</p>`;
  stopGame();
  els.results.classList.remove('hidden');
}

function stopGame() {
  cancelAnimationFrame(raf); raf = null;
  stopCamera(els.video);
  if (mode?.bot) mode.bot.dispose(scene);
  mode = null;
  hud.hide();
  els.game.classList.add('hidden');
}
function quitToMenu() {
  stopGame();
  els.results.classList.add('hidden');
  els.menu.classList.remove('hidden');
}

// ---- Entrada demo ----
function pointerPos(e) {
  const touch = e.touches?.[0] || e.changedTouches?.[0];
  const x = (touch ? touch.clientX : e.clientX) / innerWidth;
  const y = (touch ? touch.clientY : e.clientY) / innerHeight;
  return { x, y };
}
els.game.addEventListener('pointermove', (e) => {
  if (!demo) return;
  const { x, y } = pointerPos(e);
  const now = performance.now();
  const dt = Math.max(8, now - demoPointer.lastT) / 1000;
  demoPointer.vx = (x - demoPointer.lastX) / dt;
  demoPointer.vy = (y - demoPointer.lastY) / dt;
  demoPointer.x = x; demoPointer.y = y;
  demoPointer.lastX = x; demoPointer.lastY = y; demoPointer.lastT = now;
});
els.game.addEventListener('pointerdown', (e) => {
  if (!demo || modeKind !== 'duel') return;
  if (e.target.closest('button')) return;
  const { x } = pointerPos(e);
  const i = x < 0.5 ? 0 : 1;
  demoDuel.punch[i] = 1;
  demoDuel.punchVel[i] = 2.6;
});
addEventListener('keydown', (e) => {
  if (!demo) return;
  const key = e.key.toLowerCase();
  if (modeKind === 'duel' && (key === 'a' || key === 'l')) {
    const i = key === 'a' ? 0 : 1;
    demoDuel.punch[i] = 1; demoDuel.punchVel[i] = 2.6;
  }
  const attacks = { 1: 'fist', 2: 'palm', 3: 'finger', 4: 'block' };
  if (attacks[key]) setDemoAttack(attacks[key]);
});
function setDemoAttack(attack) {
  demoAttack = attack;
  document.querySelectorAll('#demo-controls button').forEach(b =>
    b.classList.toggle('active', b.dataset.attack === attack));
}
document.querySelectorAll('#demo-controls button').forEach(b =>
  b.addEventListener('click', () => setDemoAttack(b.dataset.attack)));
setDemoAttack('fist');

// ---- Botones ----
$('start-finger').addEventListener('click', () => startGame('finger', false));
$('demo-finger').addEventListener('click', () => startGame('finger', true));
$('start-duel').addEventListener('click', () => startGame('duel', false));
$('demo-duel').addEventListener('click', () => startGame('duel', true));
$('quit-btn').addEventListener('click', quitToMenu);
$('menu-btn').addEventListener('click', quitToMenu);
$('rematch-btn').addEventListener('click', () => lastConfig && startGame(lastConfig.kind, lastConfig.useDemo));
$('pause-btn').addEventListener('click', (e) => {
  paused = !paused;
  e.currentTarget.textContent = paused ? '▶' : '⏸';
  hud.message(paused ? 'Pausa' : '¡Sigue!', 900);
});

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('sw.js').catch(() => { /* PWA opcional */ });
}
