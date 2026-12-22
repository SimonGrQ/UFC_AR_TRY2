// Tests del filtro de landmarks con muestras temporales sintéticas.
import assert from 'node:assert/strict';
import { LandmarkSmoother } from '../js/vision.js';

const smoother = new LandmarkSmoother(1, 1);
const sample = x => [{ x, y: 0.5 }];

assert.deepEqual(smoother.process('hand', sample(0.5), 0).velocities, [{ x: 0, y: 0 }]);
const firstMove = smoother.process('hand', sample(0.6), 100).velocities[0].x;
assert.ok(firstMove > 0 && firstMove < 1, 'el filtro atenúa el cambio inicial');
const sustainedMove = smoother.process('hand', sample(0.7), 200).velocities[0].x;
assert.ok(sustainedMove > firstMove && sustainedMove < 1, 'la velocidad se acerca al movimiento sostenido');
const stopped = smoother.process('hand', sample(0.7), 300).velocities[0].x;
assert.ok(stopped > 0 && stopped < sustainedMove, 'la velocidad filtrada decae al detenerse');
assert.deepEqual(smoother.process('hand', sample(0.7), 601).velocities, [{ x: 0, y: 0 }], 'un salto temporal reinicia el filtro');

console.log('ok - LandmarkSmoother: atenuación, respuesta sostenida y reinicio');
