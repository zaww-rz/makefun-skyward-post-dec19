// audio-engine.js — procedural WebAudio: a puttering radial engine whose note
// follows the throttle, wind over the wings, ring chimes, the mail-drop
// whistle and the thump of a heavy arrival. No audio files, starts only after
// the pilot's first interaction, M mutes.

export function createAudioEngine() {
  let context = null;
  let engineOscillator = null;
  let engineGain = null;
  let windGain = null;
  let muted = false;

  function ensureContext() {
    if (context) {
      if (context.state === 'suspended') context.resume();
      return true;
    }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return false;
    context = new AudioCtor();

    // Engine: a low sawtooth through a muffling filter, putter from an LFO.
    engineOscillator = context.createOscillator();
    engineOscillator.type = 'sawtooth';
    engineOscillator.frequency.value = 62;
    const engineFilter = context.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 420;
    engineGain = context.createGain();
    engineGain.gain.value = 0;
    const putter = context.createOscillator();
    putter.frequency.value = 11;
    const putterDepth = context.createGain();
    putterDepth.gain.value = 0.35;
    putter.connect(putterDepth);
    putterDepth.connect(engineGain.gain);
    engineOscillator.connect(engineFilter).connect(engineGain).connect(context.destination);
    engineOscillator.start();
    putter.start();

    // Wind: looped filtered noise, gain follows airspeed.
    const noiseBuffer = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
    const samples = noiseBuffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    const windSource = context.createBufferSource();
    windSource.buffer = noiseBuffer;
    windSource.loop = true;
    const windFilter = context.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 780;
    windGain = context.createGain();
    windGain.gain.value = 0;
    windSource.connect(windFilter).connect(windGain).connect(context.destination);
    windSource.start();
    return true;
  }

  function tone(frequency, seconds, type = 'sine', volume = 0.16, slideTo = null, delay = 0) {
    if (!context || muted) return;
    const start = context.currentTime + delay;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, start);
    if (slideTo) oscillator.frequency.exponentialRampToValueAtTime(slideTo, start + seconds);
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start(start);
    oscillator.stop(start + seconds + 0.02);
  }

  function noiseBurst(seconds, volume, filterFrequency) {
    if (!context || muted) return;
    const buffer = context.createBuffer(1, context.sampleRate * seconds, context.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) {
      samples[i] = (Math.random() * 2 - 1) * (1 - i / samples.length);
    }
    const source = context.createBufferSource();
    source.buffer = buffer;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFrequency;
    const gain = context.createGain();
    gain.gain.value = volume;
    source.connect(filter).connect(gain).connect(context.destination);
    source.start();
  }

  return {
    unlock() { ensureContext(); },
    setMuted(value) {
      muted = value;
      if (engineGain) engineGain.gain.value = 0;
      if (windGain) windGain.gain.value = 0;
    },
    isMuted: () => muted,
    // Called every frame while flying: engine note and wind track the state.
    updateFlightSound(plane, flying) {
      if (!context || muted) return;
      const targetEngine = flying ? 0.028 + plane.throttle * 0.05 : 0;
      engineGain.gain.setTargetAtTime(targetEngine, context.currentTime, 0.12);
      engineOscillator.frequency.setTargetAtTime(
        48 + plane.throttle * 58 + plane.speedKt * 0.08, context.currentTime, 0.12);
      const targetWind = flying ? Math.max(0, (plane.speedKt - 60)) * 0.00045 : 0;
      windGain.gain.setTargetAtTime(targetWind, context.currentTime, 0.2);
    },
    ringThreaded(centredness) {
      const base = 660 + centredness * 220;
      tone(base, 0.34, 'sine', 0.2);
      tone(base * 1.5, 0.42, 'sine', 0.16, null, 0.07);
      tone(base * 2, 0.5, 'triangle', 0.1, null, 0.14);
    },
    ringMissed() { tone(220, 0.3, 'triangle', 0.14, 164); },
    cargoReleased() { tone(880, 0.55, 'sine', 0.1, 330); },
    cargoDelivered(bullseye) {
      tone(523, 0.25, 'triangle', 0.18);
      tone(659, 0.25, 'triangle', 0.18, null, 0.1);
      tone(bullseye ? 1047 : 784, 0.45, 'triangle', 0.2, null, 0.2);
    },
    cargoMissed() { tone(196, 0.4, 'triangle', 0.15, 130); },
    touchdown(grade) {
      noiseBurst(0.28, grade === 'greased' ? 0.12 : 0.3, 300);
      if (grade === 'greased') { tone(784, 0.3, 'sine', 0.14); tone(1175, 0.4, 'sine', 0.12, null, 0.12); }
    },
    crash() { noiseBurst(0.9, 0.5, 180); tone(90, 0.8, 'sawtooth', 0.2, 38); },
    stallWarning() { tone(1180, 0.12, 'square', 0.05); },
    fuelWarning() { tone(440, 0.16, 'square', 0.06); tone(440, 0.16, 'square', 0.06, null, 0.22); },
    sortieComplete() {
      [523, 659, 784, 1047].forEach((note, i) => tone(note, 0.4, 'triangle', 0.17, null, i * 0.13));
    },
  };
}
