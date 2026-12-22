// Capa de visión: MediaPipe Tasks Vision en el dispositivo (ningún frame sale del móvil).
// URLs verificadas el 22-12-2026 (HTTP 200): paquete npm fijado y modelos oficiales de Google.
export const MEDIAPIPE = {
  bundle: 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs',
  wasm: 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm',
  handModel: 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
  poseModel: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task',
};

export class LandmarkSmoother {
  constructor(positionAlpha = 0.55, velocityCutoffHz = 8) {
    this.positionAlpha = positionAlpha;
    this.velocityCutoffHz = velocityCutoffHz;
    this.prev = new Map();
  }
  // Suaviza landmarks y velocidad normalizada; la velocidad usa un paso bajo temporal.
  process(key, landmarks, nowMs) {
    const prev = this.prev.get(key);
    if (!prev || nowMs - prev.t > 300) {
      const copy = landmarks.map(p => ({ x: p.x, y: p.y, z: p.z ?? 0 }));
      const velocities = copy.map(() => ({ x: 0, y: 0 }));
      this.prev.set(key, { t: nowMs, points: copy, velocities });
      return { landmarks: copy, velocities: copy.map(() => ({ x: 0, y: 0 })) };
    }
    const dt = Math.max(1, nowMs - prev.t) / 1000;
    const velocityAlpha = 1 - Math.exp(-2 * Math.PI * this.velocityCutoffHz * dt);
    const velocities = [], smoothed = [];
    for (let i = 0; i < landmarks.length; i++) {
      const p = landmarks[i], q = prev.points[i] || p;
      const s = {
        x: q.x + (p.x - q.x) * this.positionAlpha,
        y: q.y + (p.y - q.y) * this.positionAlpha,
        z: p.z ?? 0,
      };
      smoothed.push(s);
      const rawVelocity = { x: (s.x - q.x) / dt, y: (s.y - q.y) / dt };
      const previousVelocity = prev.velocities[i] || { x: 0, y: 0 };
      velocities.push({
        x: previousVelocity.x + (rawVelocity.x - previousVelocity.x) * velocityAlpha,
        y: previousVelocity.y + (rawVelocity.y - previousVelocity.y) * velocityAlpha,
      });
    }
    this.prev.set(key, { t: nowMs, points: smoothed, velocities });
    return { landmarks: smoothed, velocities };
  }
  reset() { this.prev.clear(); }
}

export class Vision {
  constructor() {
    this.handLandmarker = null;
    this.poseLandmarker = null;
    this.handSmoother = new LandmarkSmoother();
    this.poseSmoother = new LandmarkSmoother(0.5);
    this.lastVideoTime = -1;
  }
  async init({ hands = false, poses = false } = {}) {
    const vision = await import(/* @vite-ignore */ MEDIAPIPE.bundle);
    const fileset = await vision.FilesetResolver.forVisionTasks(MEDIAPIPE.wasm);
    const make = async (Task, model, extra) => {
      const base = { baseOptions: { modelAssetPath: model, delegate: 'GPU' }, runningMode: 'VIDEO', ...extra };
      try { return await Task.createFromOptions(fileset, base); }
      catch { base.baseOptions.delegate = 'CPU'; return Task.createFromOptions(fileset, base); }
    };
    if (hands && !this.handLandmarker)
      this.handLandmarker = await make(vision.HandLandmarker, MEDIAPIPE.handModel, { numHands: 2 });
    if (poses && !this.poseLandmarker)
      this.poseLandmarker = await make(vision.PoseLandmarker, MEDIAPIPE.poseModel, { numPoses: 2 });
  }
  // mirror=true cuando la cámara frontal se muestra espejada: se invierte x para
  // que los landmarks coincidan con lo que el jugador ve en pantalla.
  detectHands(video, mirror) {
    if (!this.handLandmarker || video.readyState < 2) return [];
    const now = performance.now();
    const result = this.handLandmarker.detectForVideo(video, now);
    return (result.landmarks || []).map((lm, i) => {
      const pts = mirror ? lm.map(p => ({ ...p, x: 1 - p.x })) : lm;
      const { landmarks, velocities } = this.handSmoother.process(`hand${i}`, pts, now);
      return { landmarks, velocities, handedness: result.handedness?.[i]?.[0]?.categoryName || '' };
    });
  }
  detectPoses(video, mirror) {
    if (!this.poseLandmarker || video.readyState < 2) return [];
    const now = performance.now();
    const result = this.poseLandmarker.detectForVideo(video, now);
    return (result.landmarks || []).map((lm, i) => {
      const pts = mirror ? lm.map(p => ({ ...p, x: 1 - p.x })) : lm;
      const { landmarks, velocities } = this.poseSmoother.process(`pose${i}`, pts, now);
      return { landmarks, velocities };
    });
  }
}

// ---- Landmarks sintéticos para el modo demo sin cámara ----
export function syntheticHand(point, type = 'fist') {
  const ext = { fist: [0, 0, 0, 0], palm: [1, 1, 1, 1], finger: [1, 0, 0, 0] }[type] || [0, 0, 0, 0];
  const lm = Array.from({ length: 21 }, () => ({ x: point.x, y: point.y + 0.12 }));
  [[6, 8, -0.03], [10, 12, -0.01], [14, 16, 0.01], [18, 20, 0.03]].forEach(([pip, tip, dx], i) => {
    lm[pip] = { x: point.x + dx, y: point.y + 0.02 };
    lm[tip] = ext[i] ? { x: point.x + dx, y: point.y - 0.09 } : { x: point.x + dx, y: point.y + 0.07 };
  });
  lm[0] = { x: point.x, y: point.y + 0.14 };
  return lm;
}

export function syntheticPose(cx, { punch = 0, guard = true, duck = 0, t = 0 } = {}) {
  const bob = Math.sin(t * 3 + cx * 10) * 0.006;
  const headY = 0.24 + duck * 0.12 + bob;
  const lm = Array.from({ length: 33 }, () => ({ x: cx, y: 0.65 }));
  lm[0] = { x: cx, y: headY };
  lm[11] = { x: cx - 0.07, y: 0.38 + duck * 0.06 }; lm[12] = { x: cx + 0.07, y: 0.38 + duck * 0.06 };
  const dir = cx < 0.5 ? 1 : -1;
  lm[15] = { x: cx - 0.05 + dir * punch * 0.34, y: guard ? 0.32 : 0.55 };
  lm[16] = { x: cx + 0.05, y: guard ? 0.32 : 0.55 };
  lm[13] = { x: cx - 0.1, y: 0.5 }; lm[14] = { x: cx + 0.1, y: 0.5 };
  lm[23] = { x: cx - 0.05, y: 0.62 }; lm[24] = { x: cx + 0.05, y: 0.62 };
  lm[25] = { x: cx - 0.07, y: 0.82 }; lm[26] = { x: cx + 0.07, y: 0.82 };
  lm[27] = { x: cx - 0.08, y: 0.98 }; lm[28] = { x: cx + 0.08, y: 0.98 };
  return lm;
}
