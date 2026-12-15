// Tiếng nước và tiếng bọt khí tạo ngay trong trình duyệt, không cần tệp âm thanh.
export function createSound() {
  let ctx = null, master, filter, on = false, timer = 0;

  function build() {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);

    const buf = ctx.createBuffer(1, ctx.sampleRate * 6, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < d.length; i++) {
      last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
      d[i] = last * 3.2;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 520;
    const swell = ctx.createOscillator();
    const swellGain = ctx.createGain();
    swell.frequency.value = 0.09;
    swellGain.gain.value = 120;
    swell.connect(swellGain).connect(filter.frequency);
    src.connect(filter).connect(master);
    src.start();
    swell.start();
  }

  function bubble(delay = 0, vol = 0.12) {
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator(), g = ctx.createGain();
    const f = 260 + Math.random() * 500;
    o.frequency.setValueAtTime(f, t);
    o.frequency.exponentialRampToValueAtTime(f * 2.4, t + 0.09);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
    o.connect(g).connect(master);
    o.start(t);
    o.stop(t + 0.13);
  }

  return {
    toggle() {
      if (!ctx) build();
      on = !on;
      ctx.resume();
      master.gain.setTargetAtTime(on ? 0.5 : 0, ctx.currentTime, 0.4);
      clearInterval(timer);
      if (on) timer = setInterval(() => { if (Math.random() < 0.45 && !document.hidden) bubble(0, 0.04 + Math.random() * 0.05); }, 900);
      return on;
    },
    blip() {
      if (!on) return;
      bubble(0); bubble(0.09); bubble(0.2, 0.08);
    },
    // tiếng đóng dấu: một nhịp trầm, ngắn
    thud() {
      if (!on) return;
      const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.setValueAtTime(170, t);
      o.frequency.exponentialRampToValueAtTime(60, t + 0.12);
      g.gain.setValueAtTime(0.22, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      o.connect(g).connect(master);
      o.start(t);
      o.stop(t + 0.2);
    },
    depth(k) {
      if (on && filter) filter.frequency.setTargetAtTime(520 - k * 300, ctx.currentTime, 0.5);
    },
  };
}
