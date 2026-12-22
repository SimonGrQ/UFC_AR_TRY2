# UFC AR 🥊

App web de realidad aumentada por cámara con dos modos de juego, usando computer
vision **en el propio dispositivo** (ningún frame de vídeo sale del móvil):

- **Modo A · Dedos vs Bot**: un luchador 3D procedural aparece sobre tu entorno
  real y le atacas con tu mano detectada por cámara.
- **Modo B · Duelo 2P en el mismo móvil**: dos personas frente a la cámara
  frontal pelean con golpes **en sombra, sin contacto**, puntuados por pose.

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
│   ├── vision.js           MediaPipe manos/poses + suavizado + sintéticos demo
│   ├── combat.js           Lógica pura testeable (golpes, daño, rondas, duelo)
│   ├── bot.js              Luchador 3D procedural + IA y dificultades
│   ├── mode-finger.js      Modo A
│   ├── mode-duel.js        Modo B
│   ├── hud.js              Vida/stamina/ronda/combo
│   └── audio.js            Sonido sintetizado WebAudio + vibración
├── assets/icons/
├── tests/combat.test.js    Tests con landmarks sintéticos (Node)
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
node tests/combat.test.js
```

Cubren clasificación de mano (puño/palma/índice), detección de golpe por
velocidad y proximidad, daño/bloqueo/esquiva/combo/KO, rondas y decisión, y el
duelo (asignación P1/P2, tracking, guardia, agachado y golpe en sombra) con
landmarks sintéticos.

## Limitaciones conocidas

- Sin anclaje SLAM ni oclusión: el bot no se «apoya» en superficies reales.
- El tracking depende de luz, distancia y que las manos/cuerpos estén en cuadro;
  con poca luz o movimientos muy rápidos puede perder landmarks.
- En el duelo, si los jugadores se cruzan, la identidad P1/P2 puede intercambiarse.
- La puntuación del duelo es por proximidad en pantalla, no por contacto real
  (a propósito: es un juego en sombra).
- Rendimiento objetivo ~30 fps en gama media; en móviles antiguos la inferencia
  puede bajar de ahí (se usa el modelo *lite* de pose y resolución adaptativa).
