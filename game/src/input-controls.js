// input-controls.js — keyboard and mouse for the pilot: pitch, bank, throttle
// lever, cargo release, camera, pause and mute. Held keys become smooth
// control deflections; one-shot keys become queued actions for the main loop.

export function createPilotInput(canvas, onAction) {
  const held = new Set();
  const input = {
    pitch: 0, bank: 0, throttleDelta: 0,
    mouseSteerX: 0, mouseSteerY: 0, mouseActiveUntil: 0,
    held,
  };

  const actionKeys = {
    Space: 'drop-cargo', KeyC: 'toggle-camera', KeyP: 'toggle-pause',
    KeyM: 'toggle-mute', Enter: 'confirm', KeyH: 'toggle-help',
  };

  window.addEventListener('keydown', (event) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
      event.preventDefault();
    }
    if (event.repeat) return;
    held.add(event.code);
    const action = actionKeys[event.code];
    if (action) onAction(action);
  });
  window.addEventListener('keyup', (event) => held.delete(event.code));
  window.addEventListener('blur', () => held.clear());

  // Mouse steer: offset from canvas centre deflects bank and pitch gently,
  // so the mouse flies the aeroplane and the keyboard trims it.
  canvas.addEventListener('pointermove', (event) => {
    const rect = canvas.getBoundingClientRect();
    const nx = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((event.clientY - rect.top) / rect.height) * 2 - 1;
    input.mouseSteerX = Math.abs(nx) < 0.08 ? 0 : nx;
    input.mouseSteerY = Math.abs(ny) < 0.08 ? 0 : ny;
    input.mouseActiveUntil = performance.now() + 2600;
  });
  canvas.addEventListener('pointerdown', () => onAction('confirm-or-drop'));
  canvas.addEventListener('wheel', (event) => {
    event.preventDefault();
    input.throttleDelta += event.deltaY < 0 ? 0.55 : -0.55;
  }, { passive: false });

  // Read once per fixed step: merge keyboard deflections with mouse steer.
  input.readControls = (nowMs) => {
    const keyPitch = (held.has('KeyW') || held.has('ArrowUp') ? 1 : 0)
      - (held.has('KeyS') || held.has('ArrowDown') ? 1 : 0);
    const keyBank = (held.has('KeyD') || held.has('ArrowRight') ? 1 : 0)
      - (held.has('KeyA') || held.has('ArrowLeft') ? 1 : 0);
    const mouseLive = nowMs < input.mouseActiveUntil;
    input.pitch = clampControl(keyPitch + (mouseLive ? -input.mouseSteerY * 0.75 : 0));
    input.bank = clampControl(keyBank + (mouseLive ? input.mouseSteerX * 0.85 : 0));
    const keyThrottle = (held.has('ShiftLeft') || held.has('ShiftRight') || held.has('KeyR') ? 0.85 : 0)
      - (held.has('ControlLeft') || held.has('ControlRight') || held.has('KeyF') ? 0.85 : 0);
    const wheel = input.throttleDelta;
    input.throttleDelta = 0;
    return { pitch: input.pitch, bank: input.bank, throttleDelta: keyThrottle + wheel };
  };

  return input;
}

function clampControl(value) {
  return Math.max(-1, Math.min(1, value));
}

// The control card shown on the title screen and the H help overlay.
export const CONTROL_LINES = [
  ['W / S or ↑ / ↓', 'pitch — climb / descend'],
  ['A / D or ← / →', 'bank — turn left / right'],
  ['Shift / Ctrl or R / F', 'throttle up / down'],
  ['Mouse', 'steer gently · wheel = throttle'],
  ['Space or Click', 'drop the mail sack'],
  ['C', 'chase / cockpit camera'],
  ['P · M · H', 'pause · mute · help'],
  ['Enter', 'take off / restart'],
];
