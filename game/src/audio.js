// Golden Hour Flight — sound, all synthesized with WebAudio:
// engine drone, wind, ring chime and crash. No audio files, so the
// game stays fully static. One clear job: make noise.

export function createAudio() {
  const audio = {
    ctx: null,
    master: null,
    engineOsc: null,
    engineOsc2: null,
    engineGain: null,
    windGain: null,
    windSrc: null,
    muted: false,
    started: false,
  };

  function ensure() {
    if (audio.started) return;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    audio.ctx = ctx;
    audio.master = ctx.createGain();
    audio.master.gain.value = 0.5;
    audio.master.connect(ctx.destination);

    // Engine: two detuned saws through a lowpass.
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    filter.connect(audio.master);
    audio.engineGain = ctx.createGain();
    audio.engineGain.gain.value = 0;
    audio.engineGain.connect(filter);
    audio.engineOsc = ctx.createOscillator();
    audio.engineOsc.type = 'sawtooth';
    audio.engineOsc.frequency.value = 62;
    audio.engineOsc.connect(audio.engineGain);
    audio.engineOsc.start();
    audio.engineOsc2 = ctx.createOscillator();
    audio.engineOsc2.type = 'sawtooth';
    audio.engineOsc2.frequency.value = 93;
    audio.engineOsc2.connect(audio.engineGain);
    audio.engineOsc2.start();

    // Wind: looped noise buffer, gain follows speed.
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 700;
    windFilter.Q.value = 0.6;
    windFilter.connect(audio.master);
    audio.windGain = ctx.createGain();
    audio.windGain.gain.value = 0;
    audio.windGain.connect(windFilter);
    audio.windSrc = ctx.createBufferSource();
    audio.windSrc.buffer = buf;
    audio.windSrc.loop = true;
    audio.windSrc.connect(audio.windGain);
    audio.windSrc.start();

    audio.started = true;
  }

  function tone(freq, at, dur, type, vol) {
    if (!audio.started) return;
    const ctx = audio.ctx;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    g.gain.setValueAtTime(0, ctx.currentTime + at);
    g.gain.linearRampToValueAtTime(vol, ctx.currentTime + at + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + at + dur);
    osc.connect(g);
    g.connect(audio.master);
    osc.start(ctx.currentTime + at);
    osc.stop(ctx.currentTime + at + dur + 0.05);
  }

  return {
    ensure,
    // Call every frame: throttle 0..1, speed m/s, flying bool.
    update(throttle, speed, flying) {
      if (!audio.started) return;
      const t = audio.ctx.currentTime;
      const target = flying && !audio.muted ? 0.05 + throttle * 0.075 : 0;
      audio.engineGain.gain.setTargetAtTime(target, t, 0.1);
      audio.engineOsc.frequency.setTargetAtTime(52 + throttle * 68, t, 0.1);
      audio.engineOsc2.frequency.setTargetAtTime(78 + throttle * 102, t, 0.1);
      const wind = flying && !audio.muted ? Math.min(0.16, speed * 0.0021) : 0;
      audio.windGain.gain.setTargetAtTime(wind, t, 0.2);
    },
    chime() {
      if (!audio.started || audio.muted) return;
      tone(880, 0, 0.35, 'sine', 0.22);
      tone(1318, 0.09, 0.4, 'sine', 0.18);
    },
    land() {
      if (!audio.started || audio.muted) return;
      tone(523, 0, 0.3, 'sine', 0.2);
      tone(784, 0.1, 0.35, 'sine', 0.2);
    },
    crash() {
      if (!audio.started || audio.muted) return;
      const ctx = audio.ctx;
      const len = ctx.sampleRate * 0.5;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const g = ctx.createGain();
      g.gain.value = 0.5;
      src.connect(g);
      g.connect(audio.master);
      src.start();
      tone(55, 0, 0.7, 'sine', 0.4);
    },
    toggleMute() {
      audio.muted = !audio.muted;
      if (audio.master) audio.master.gain.value = audio.muted ? 0 : 0.5;
      return audio.muted;
    },
  };
}
