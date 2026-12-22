<a id="espanol"></a>

# UFC AR 🥊

[English version](#english)

App web de realidad aumentada por cámara con dos modos de juego, usando computer
vision **en el propio dispositivo** (ningún frame de vídeo sale del móvil):

- **Modo A · Dedos vs Bot**: un luchador 3D procedural aparece sobre tu entorno
  real y le atacas con tu mano detectada por cámara.
- **Modo B · Duelo 2P en el mismo móvil**: dos personas frente a la cámara
  frontal pelean con golpes **en sombra, sin contacto**, puntuados por pose.
- Compatible con el móvil en **vertical y horizontal**, con controles adaptados
  al tamaño y orientación de pantalla.

> La «AR» es *camera passthrough* (`getUserMedia`) + overlay Three.js + tracking
> con MediaPipe. En iPhone/Safari no hay WebXR `immersive-ar`, así que no hay
> anclaje SLAM ni oclusión real: el bot se superpone a la imagen de la cámara.

## Cómo jugar

### Modo A — Dedos vs Bot
1. Elige dificultad y cámara (trasera recomendada) y pulsa **Jugar con cámara**.
2. Tu mano se detecta con MediaPipe HandLandmarker (hasta 2 manos):
   - ✊ **Puño en movimiento** = puñetazo (daño alto).
   - ✋ **Palma abierta en movimiento** = golpe de palma.
   - ☝ **Solo el índice extendido** = finger jab (rápido, daño bajo).
   - ✋ **Palma quieta frente a la cámara** = bloqueo (reduce el daño recibido).
3. Golpea la cabeza o el torso del bot con velocidad: el daño crece con la
   velocidad y si aciertas en la cabeza. Encadena combos, cuida la stamina.
4. El bot esquiva, bloquea y contraataca (jab, cross, patada). Hay rondas,
   temporizador, KO, decisión y pantalla de estadísticas.

### Modo B — Duelo 2P
1. Colocaos **lado a lado** frente a la cámara frontal, a 1,5–2,5 m, con
   espacio libre alrededor. **Prohibido el contacto físico.**
2. Calibración de 3 s: Jugador 1 a la izquierda, Jugador 2 a la derecha. La
   identidad se mantiene por proximidad entre frames; si os cruzáis o uno sale
   de cuadro, la app avisa.
3. Puntúa la **muñeca rápida** que entra en la zona de cabeza/torso del rival
   en pantalla (golpe en sombra). **Guardia** con ambas manos arriba reduce el
   daño; **agacharse** esquiva los golpes a la cabeza.
4. Rondas configurables (1/3/5 × 30/60/90 s), KO, decisión, estadísticas y revancha.

### Modo demo sin cámara
Ambos modos tienen demo jugable con ratón/táctil y landmarks sintéticos, sin
pedir permisos: en el Modo A mueve el puntero rápido sobre el bot y elige el
ataque con los botones (teclas 1–4); en el Modo B toca cada mitad de la
pantalla (o teclas A/L) para que golpee cada jugador.

## Requisitos

- Navegador moderno con WebGL y `getUserMedia` (Safari iOS 15+, Chrome Android).
- Se puede jugar con el móvil en vertical o en horizontal; la interfaz se adapta
  al girar el dispositivo.
- **HTTPS o `localhost`** para la cámara (exigencia del navegador).
- Conexión la primera vez para descargar Three.js y los modelos de MediaPipe
  desde CDN (ver «Vendorizar» para uso offline).
- Buena luz y fondo sin demasiadas personas para un tracking estable.

## Servir por HTTPS

La cámara no funciona abriendo `index.html` como archivo (`file://`). Opciones:

```bash
# Local (localhost cuenta como contexto seguro)
npx serve .            # o: python3 -m http.server 8000
# abre http://localhost:3000  (o :8000)
```

Para jugar en el móvil necesitas HTTPS real. Despliega la carpeta tal cual en
cualquier hosting estático con HTTPS, por ejemplo:

- **GitHub Pages**: sube el proyecto a un repo y activa Pages.
- **Netlify / Vercel**: arrastra la carpeta o conecta el repo; sin build.
- **Túnel para probar**: `npx localtunnel --port 3000` o similar sobre tu servidor local.

## Privacidad

- El vídeo se procesa **localmente** con MediaPipe Tasks Vision (wasm/GPU en el
  dispositivo). No se sube, graba ni comparte ningún frame.
- El service worker cachea solo la shell de la app (HTML/CSS/JS/iconos), nunca vídeo.
- Sin cuentas, sin analítica, sin assets con copyright ni imagen de luchadores reales.

## Arquitectura

```
ufc-ar/
├── index.html              Menú, juego y resultados
├── manifest.webmanifest    PWA instalable
├── sw.js                   Service worker (shell)
├── css/styles.css
├── js/
│   ├── main.js             Orquestación, bucle, demo, resultados
│   ├── camera.js           getUserMedia y errores en español
│   ├── vision.js           MediaPipe manos/poses + filtro paso bajo + demo
│   ├── combat.js           Lógica pura testeable (golpes, daño, rondas, duelo)
│   ├── bot.js              Luchador 3D procedural + IA y dificultades
│   ├── mode-finger.js      Modo A
│   ├── mode-duel.js        Modo B
│   ├── hud.js              Vida/stamina/ronda/combo
│   └── audio.js            Sonido sintetizado WebAudio + vibración
├── assets/icons/
├── tests/combat.test.js    Tests con landmarks sintéticos (Node)
├── tests/vision.test.js    Tests del filtro de movimiento (Node)
└── README.md
```

Dependencias por CDN, con versión fijada (URLs verificadas el 22-12-2026):

- Three.js `0.160.0` — `https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js`
- MediaPipe Tasks Vision `0.10.14` — `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs`
  y wasm en `.../@mediapipe/tasks-vision@0.10.14/wasm`
- Modelos oficiales de Google:
  - `https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task`
  - `https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task`

## Vendorizar modelos para uso offline

1. Descarga el paquete `@mediapipe/tasks-vision@0.10.14` (bundle + carpeta
   `wasm/`), `three.module.js` y los dos archivos `.task` de arriba.
2. Guárdalos, por ejemplo, en `vendor/` y `models/` dentro del proyecto.
3. Cambia las rutas en `js/vision.js` (constante `MEDIAPIPE`) y el import map de
   `index.html` (`three`) a esas rutas locales.
4. Añade los archivos a la lista `SHELL` de `sw.js` si quieres que la PWA los cachee.

## Tests

```bash
npm test
```

Cubren clasificación de mano (puño/palma/índice), detección de golpe por
velocidad y proximidad, daño/bloqueo/esquiva/combo/KO, rondas y decisión, y el
duelo (asignación P1/P2, tracking, guardia, agachado y golpe en sombra), además
de la respuesta temporal del filtro de movimiento, con landmarks sintéticos.

## Limitaciones conocidas

- Sin anclaje SLAM ni oclusión: el bot no se «apoya» en superficies reales.
- El tracking depende de luz, distancia y que las manos/cuerpos estén en cuadro;
  con poca luz o movimientos muy rápidos puede perder landmarks.
- El filtro paso bajo reduce el jitter, aunque puede suavizar brevemente los
  cambios de velocidad más bruscos.
- En el duelo, si los jugadores se cruzan, la identidad P1/P2 puede intercambiarse.
- La puntuación del duelo es por proximidad en pantalla, no por contacto real
  (a propósito: es un juego en sombra).
- Rendimiento objetivo ~30 fps en gama media; en móviles antiguos la inferencia
  puede bajar de ahí (se usa el modelo *lite* de pose y la resolución solicitada
  se ajusta a la orientación vertical u horizontal).

---

<a id="english"></a>

# UFC AR 🥊 — English

[Español](#espanol)

A camera-based augmented reality web app with two game modes, using **on-device**
computer vision (no video frames leave your phone):

- **Mode A · Fingers vs Bot**: a procedural 3D fighter appears over your real
  surroundings; attack it with your hand tracked by the camera.
- **Mode B · 2-player Duel on one phone**: two people face the front camera and
  fight with **shadow punches, no physical contact**, scored by pose.
- Works in **portrait and landscape**, with controls adapted to the screen
  size and orientation.

> The "AR" is *camera passthrough* (`getUserMedia`) + a Three.js overlay +
> MediaPipe tracking. iPhone/Safari does not support WebXR `immersive-ar`, so
> there is no SLAM anchoring or real occlusion: the bot is overlaid on the camera
> image.

## How to play

### Mode A — Fingers vs Bot
1. Choose a difficulty and camera (rear camera recommended), then tap **Play with camera**.
2. Your hand is detected with MediaPipe HandLandmarker (up to 2 hands):
   - ✊ **Moving fist** = punch (high damage).
   - ✋ **Moving open palm** = palm strike.
   - ☝ **Index finger only extended** = finger jab (fast, low damage).
   - ✋ **Still open palm facing the camera** = block (reduces incoming damage).
3. Hit the bot's head or torso with speed: damage increases with speed and when
   you land a head hit. Build combos and manage your stamina.
4. The bot dodges, blocks, and counters (jab, cross, kick). Includes rounds,
   timer, KO, decision, and a statistics screen.

### Mode B — 2-player Duel
1. Stand **side by side** in front of the front camera, 1.5–2.5 m away, with
   clear space around you. **No physical contact.**
2. During the 3-second calibration: Player 1 stands on the left, Player 2 on
   the right. Identity is tracked by proximity between frames; the app warns if
   you cross paths or someone leaves the frame.
3. Scores a **fast wrist** entering the opponent's head/torso zone on screen
   (shadow punch). **Guarding** with both hands up reduces damage; **ducking**
   avoids head punches.
4. Configurable rounds (1/3/5 × 30/60/90 s), KO, decision, stats, and rematch.

### Camera-free demo mode
Both modes include a playable demo with mouse/touch and synthetic landmarks,
without requesting permissions: in Mode A, move the pointer quickly over the bot
and choose an attack with the buttons (keys 1–4); in Mode B, tap either half of
the screen (or press A/L) to make each player punch.

## Requirements

- A modern browser with WebGL and `getUserMedia` (Safari iOS 15+, Chrome Android).
- Works in portrait or landscape; the interface adapts when the device rotates.
- **HTTPS or `localhost`** for camera access (a browser requirement).
- An internet connection the first time to download Three.js and MediaPipe
  models from a CDN (see "Vendor models" for offline use).
- Good lighting and a background without too many people for stable tracking.

## Serving over HTTPS

The camera does not work when opening `index.html` as a file (`file://`). Options:

```bash
# Local (localhost is a secure context)
npx serve .            # or: python3 -m http.server 8000
# open http://localhost:3000  (or :8000)
```

To play on a phone, you need real HTTPS. Deploy the folder as-is to any static
HTTPS host, for example:

- **GitHub Pages**: push the project to a repository and enable Pages.
- **Netlify / Vercel**: drag the folder or connect the repository; no build required.
- **Tunnel for testing**: `npx localtunnel --port 3000` or similar with your local server.

## Privacy

- Video is processed **locally** with MediaPipe Tasks Vision (WASM/GPU on the
  device). No frames are uploaded, recorded, or shared.
- The service worker caches only the app shell (HTML/CSS/JS/icons), never video.
- No accounts, analytics, copyrighted assets, or images of real fighters.

## Architecture

```
ufc-ar/
├── index.html              Menu, game, and results
├── manifest.webmanifest    Installable PWA
├── sw.js                   Service worker (shell)
├── css/styles.css
├── js/
│   ├── main.js             Orchestration, loop, demo, results
│   ├── camera.js           getUserMedia and Spanish error messages
│   ├── vision.js           MediaPipe hands/poses + low-pass filter + demo
│   ├── combat.js           Testable pure logic (strikes, damage, rounds, duel)
│   ├── bot.js              Procedural 3D fighter + AI and difficulty
│   ├── mode-finger.js      Mode A
│   ├── mode-duel.js        Mode B
│   ├── hud.js              Health/stamina/round/combo
│   └── audio.js            WebAudio synthesized sound + vibration
├── assets/icons/
├── tests/combat.test.js    Tests with synthetic landmarks
├── tests/vision.test.js    Movement filter tests
└── README.md
```

Dependencies are loaded from pinned CDNs (URLs verified on 2026-12-22):

- Three.js `0.160.0` — `https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js`
- MediaPipe Tasks Vision `0.10.14` — `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs`
  and WASM at `.../@mediapipe/tasks-vision@0.10.14/wasm`
- Official Google models:
  - `https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task`
  - `https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task`

## Vendor models for offline use

1. Download `@mediapipe/tasks-vision@0.10.14` (bundle + `wasm/` folder),
   `three.module.js`, and the two `.task` files above.
2. Save them, for example, in `vendor/` and `models/` inside the project.
3. Change the paths in `js/vision.js` (the `MEDIAPIPE` constant) and the import
   map in `index.html` (`three`) to those local paths.
4. Add the files to the `SHELL` list in `sw.js` if you want the PWA to cache them.

## Tests

```bash
npm test
```

Tests cover hand classification (fist/palm/index finger), strike detection by
speed and proximity, damage/block/dodge/combo/KO, rounds and decisions, the duel
(P1/P2 assignment, tracking, guard, ducking, and shadow punches), and the
movement filter's time response using synthetic landmarks.

## Known limitations

- No SLAM anchoring or occlusion: the bot is not attached to real surfaces.
- Tracking depends on lighting, distance, and keeping hands/bodies in frame; in
  low light or very fast movements, landmarks may be lost.
- The low-pass filter reduces jitter, but may briefly smooth very abrupt changes
  in speed.
- In the duel, if players cross paths, P1/P2 identity may switch.
- Duel scoring is based on on-screen proximity, not real contact (intentionally:
  it is a shadow-fighting game).
- Target performance is ~30 fps on mid-range devices; inference may be slower
  on older phones (the lite pose model is used, and the requested camera
  resolution adapts to portrait or landscape orientation).
