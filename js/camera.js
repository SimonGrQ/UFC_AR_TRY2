// Capa de cámara: getUserMedia con errores claros en español.
export class CameraError extends Error {}

export function cameraSupport() {
  if (!window.isSecureContext)
    return 'La cámara requiere HTTPS o localhost. Sirve la app por HTTPS (ver README) o usa el modo demo sin cámara.';
  if (!navigator.mediaDevices?.getUserMedia)
    return 'Este navegador no permite acceder a la cámara (getUserMedia no disponible). Usa el modo demo sin cámara.';
  return null;
}

export async function startCamera(video, facingMode = 'user') {
  const problem = cameraSupport();
  if (problem) throw new CameraError(problem);
  stopCamera(video);
  const portrait = window.matchMedia?.('(orientation: portrait)').matches ?? innerHeight > innerWidth;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        facingMode,
        width: { ideal: portrait ? 720 : 1280 },
        height: { ideal: portrait ? 1280 : 720 },
        frameRate: { ideal: 30, max: 30 },
      },
    });
    video.srcObject = stream;
    video.classList.toggle('mirrored', facingMode === 'user');
    await video.play();
    return stream;
  } catch (err) {
    const messages = {
      NotAllowedError: 'Permiso de cámara denegado. Actívalo en los ajustes del navegador para jugar en AR, o usa el modo demo.',
      NotFoundError: 'No se ha encontrado ninguna cámara en este dispositivo. Usa el modo demo sin cámara.',
      NotReadableError: 'La cámara está ocupada por otra app. Ciérrala e inténtalo de nuevo.',
      OverconstrainedError: 'La cámara no admite la configuración pedida. Prueba con la otra cámara o el modo demo.',
    };
    throw new CameraError(messages[err.name] || `No se pudo abrir la cámara (${err.name}). Usa el modo demo sin cámara.`);
  }
}

export function stopCamera(video) {
  const stream = video?.srcObject;
  if (stream) stream.getTracks().forEach(t => t.stop());
  if (video) video.srcObject = null;
}
