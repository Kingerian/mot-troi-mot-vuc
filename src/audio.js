/**
 * Nhạc hộp Giáng sinh + hiệu ứng chuông, tổng hợp hoàn toàn bằng Web Audio.
 * Jingle Bells là giai điệu công cộng (public domain).
 */

const EIGHTH_BPM = 108;
const EIGHTH = 60 / EIGHTH_BPM / 2; // một móc đơn
const BAR = EIGHTH * 8;

const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

// Giai điệu Jingle Bells (chorus) — mỗi vạch 8 móc đơn.
const MELODY_BARS = [
  [[76, 2], [76, 2], [76, 4]],
  [[76, 2], [76, 2], [76, 4]],
  [[76, 2], [79, 2], [72, 2], [74, 2]],
  [[76, 8]],
  [[77, 2], [77, 2], [77, 2], [77, 2]],
  [[77, 2], [76, 2], [76, 2], [76, 2]],
  [[76, 2], [74, 2], [74, 2], [76, 2]],
  [[74, 4], [79, 4]],
  [[76, 2], [76, 2], [76, 4]],
  [[76, 2], [76, 2], [76, 4]],
  [[76, 2], [79, 2], [72, 2], [74, 2]],
  [[76, 8]],
  [[77, 2], [77, 2], [77, 2], [77, 2]],
  [[77, 2], [76, 2], [76, 2], [76, 2]],
  [[79, 2], [79, 2], [77, 2], [74, 2]],
  [[72, 8]],
];

const CHORDS = [
  { root: 36, triad: [48, 52, 55] }, // C
  { root: 36, triad: [48, 52, 55] },
  { root: 36, triad: [48, 52, 55] },
  { root: 36, triad: [48, 52, 55] },
  { root: 41, triad: [53, 57, 60] }, // F
  { root: 36, triad: [48, 52, 55] },
  { root: 43, triad: [50, 55, 59] }, // G (bỏ nốt B thấp cho ấm)
  { root: 43, triad: [50, 55, 59] },
  { root: 36, triad: [48, 52, 55] },
  { root: 36, triad: [48, 52, 55] },
  { root: 36, triad: [48, 52, 55] },
  { root: 36, triad: [48, 52, 55] },
  { root: 41, triad: [53, 57, 60] },
  { root: 36, triad: [48, 52, 55] },
  { root: 43, triad: [50, 55, 59] },
  { root: 36, triad: [48, 52, 55] },
];

function buildEvents() {
  const events = [];
  MELODY_BARS.forEach((bar, barIndex) => {
    let t = barIndex * BAR;
    for (const [midi, dur] of bar) {
      events.push({ type: "melody", t, midi, dur });
      t += dur * EIGHTH;
    }
    const chord = CHORDS[barIndex];
    events.push({ type: "bass", t: barIndex * BAR, midi: chord.root, dur: 8 });
    chord.triad.forEach((midi, i) => {
      events.push({ type: "pad", t: barIndex * BAR + i * 0.018, midi, dur: 8 });
    });
  });
  return events.sort((a, b) => a.t - b.t);
}

const EVENTS = buildEvents();
const LOOP_LENGTH = MELODY_BARS.length * BAR;

export function createAudio() {
  let ctx = null;
  let master = null;
  let musicBus = null;
  let sfxBus = null;
  let delay = null;
  let enabled = true;
  let started = false;
  let timer = null;
  let loopStart = 0;
  let eventIndex = 0;

  function ensure() {
    if (ctx) return true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    try {
      ctx = new AC();
    } catch {
      return false;
    }

    master = ctx.createGain();
    master.gain.value = 0.9;

    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -16;
    compressor.knee.value = 18;
    compressor.ratio.value = 3.2;
    compressor.attack.value = 0.01;
    compressor.release.value = 0.25;

    master.connect(compressor);
    compressor.connect(ctx.destination);

    musicBus = ctx.createGain();
    musicBus.gain.value = 0.0001;
    musicBus.connect(master);

    sfxBus = ctx.createGain();
    sfxBus.gain.value = 0.5;
    sfxBus.connect(master);

    // Echo mềm kiểu hộp nhạc
    delay = ctx.createDelay(1.2);
    delay.delayTime.value = 0.34;
    const feedback = ctx.createGain();
    feedback.gain.value = 0.26;
    const wet = ctx.createGain();
    wet.gain.value = 0.17;
    const send = ctx.createGain();
    send.gain.value = 0.32;
    musicBus.connect(send);
    send.connect(delay);
    delay.connect(feedback);
    feedback.connect(delay);
    delay.connect(wet);
    wet.connect(master);

    return true;
  }

  function tone(dest, when, { freq, type = "sine", gain = 0.1, attack = 0.01, dur = 1.2, pan = 0, detune = 0, partial = 0 }) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), when + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur);

    const out = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (out) {
      out.pan.value = Math.max(-1, Math.min(1, pan));
      g.connect(out);
      out.connect(dest);
    } else {
      g.connect(dest);
    }

    const o1 = ctx.createOscillator();
    o1.type = type;
    o1.frequency.value = freq;
    o1.detune.value = detune;
    o1.connect(g);

    let o2 = null;
    let g2 = null;
    if (partial > 0) {
      o2 = ctx.createOscillator();
      o2.type = "sine";
      o2.frequency.value = freq * 2.005;
      g2 = ctx.createGain();
      g2.gain.value = partial;
      o2.connect(g2);
      g2.connect(g);
    }

    o1.start(when);
    o2?.start(when);
    o1.stop(when + dur + 0.06);
    o2?.stop(when + dur + 0.06);
  }

  function bell(dest, when, midi, { gain = 0.11, dur = 1.5, pan = 0, partial = 0.2 } = {}) {
    tone(dest, when, { freq: mtof(midi), type: "sine", gain, attack: 0.008, dur, pan, partial });
  }

  function playEvent(ev, when) {
    if (ev.type === "melody") {
      const pan = ((ev.midi - 72) / 18) * 0.35;
      bell(musicBus, when, ev.midi, { gain: 0.115, dur: ev.dur >= 4 ? 2.4 : 1.55, pan });
      bell(musicBus, when + 0.012, ev.midi + 12, { gain: 0.024, dur: 0.9, pan: -pan, partial: 0 });
      if (ev.dur >= 4) {
        bell(musicBus, when + EIGHTH * 2, ev.midi + 7, { gain: 0.035, dur: 1.4, pan: pan + 0.1, partial: 0.1 });
      }
    } else if (ev.type === "bass") {
      tone(musicBus, when, {
        freq: mtof(ev.midi),
        type: "sine",
        gain: 0.075,
        attack: 0.08,
        dur: ev.dur * EIGHTH + 0.25,
        partial: 0.22,
      });
    } else if (ev.type === "pad") {
      tone(musicBus, when, {
        freq: mtof(ev.midi),
        type: "triangle",
        gain: 0.019,
        attack: 0.35,
        dur: ev.dur * EIGHTH + 0.2,
        pan: (ev.midi - 54) / 20,
      });
    }
  }

  function tick() {
    if (!ctx || !enabled) return;
    const now = ctx.currentTime;
    if (loopStart === 0) loopStart = now + 0.12;
    if (loopStart + LOOP_LENGTH < now - 1) {
      loopStart = now + 0.12;
      eventIndex = 0;
    }
    let safety = 0;
    while (safety < 64) {
      const ev = EVENTS[eventIndex];
      const when = loopStart + ev.t;
      if (when > now + 0.5) break;
      if (when > now - 0.08) playEvent(ev, when);
      eventIndex += 1;
      if (eventIndex >= EVENTS.length) {
        eventIndex = 0;
        loopStart += LOOP_LENGTH;
      }
      safety += 1;
    }
  }

  function startScheduler() {
    if (timer) clearInterval(timer);
    loopStart = ctx.currentTime + 0.12;
    eventIndex = 0;
    tick();
    timer = window.setInterval(tick, 110);
  }

  function stopScheduler() {
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
  }

  async function start() {
    if (!ensure()) return false;
    started = true;
    try {
      if (ctx.state === "suspended") await ctx.resume();
    } catch {
      /* bỏ qua */
    }
    if (enabled) {
      musicBus.gain.cancelScheduledValues(ctx.currentTime);
      musicBus.gain.setValueAtTime(0.0001, ctx.currentTime);
      musicBus.gain.exponentialRampToValueAtTime(0.55, ctx.currentTime + 1.2);
      startScheduler();
    }
    return true;
  }

  function setEnabled(on) {
    enabled = Boolean(on);
    if (!ctx) return;
    const now = ctx.currentTime;
    musicBus.gain.cancelScheduledValues(now);
    sfxBus.gain.cancelScheduledValues(now);
    if (enabled) {
      if (ctx.state === "suspended") ctx.resume();
      musicBus.gain.setValueAtTime(Math.max(0.0001, musicBus.gain.value), now);
      musicBus.gain.exponentialRampToValueAtTime(0.55, now + 0.5);
      sfxBus.gain.setValueAtTime(Math.max(0.0001, sfxBus.gain.value), now);
      sfxBus.gain.exponentialRampToValueAtTime(0.5, now + 0.15);
      startScheduler();
    } else {
      musicBus.gain.setValueAtTime(Math.max(0.0001, musicBus.gain.value), now);
      musicBus.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
      sfxBus.gain.setValueAtTime(Math.max(0.0001, sfxBus.gain.value), now);
      sfxBus.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
      stopScheduler();
    }
  }

  function sfxRamp() {
    if (!ctx) return;
    if (sfxBus.gain.value < 0.45) {
      sfxBus.gain.cancelScheduledValues(ctx.currentTime);
      sfxBus.gain.setValueAtTime(0.5, ctx.currentTime);
    }
  }

  function sparkleOpen() {
    if (!ctx || !enabled) return;
    sfxRamp();
    const now = ctx.currentTime + 0.02;
    const notes = [72, 76, 79, 84, 88, 91, 96];
    notes.forEach((m, i) => {
      bell(sfxBus, now + i * 0.062, m, { gain: 0.075 - i * 0.005, dur: 1.3, pan: (i - 3) * 0.22 });
    });
    bell(sfxBus, now + notes.length * 0.062, 100, { gain: 0.035, dur: 2, partial: 0 });
  }

  function chime(step = 0) {
    if (!ctx || !enabled) return;
    sfxRamp();
    const now = ctx.currentTime + 0.01;
    const patterns = [
      [79, 84],
      [76, 84],
      [81, 88],
      [79, 86, 91],
      [84, 88, 91, 96],
    ];
    const pattern = patterns[Math.abs(step) % patterns.length];
    pattern.forEach((m, i) => {
      bell(sfxBus, now + i * 0.075, m, { gain: 0.05, dur: 1.1, pan: (i - 1) * 0.2, partial: 0.12 });
    });
  }

  function starBurst() {
    if (!ctx || !enabled) return;
    sfxRamp();
    const now = ctx.currentTime + 0.01;
    const notes = [84, 88, 91, 96, 91, 100, 103, 96, 108];
    notes.forEach((m, i) => {
      bell(sfxBus, now + i * 0.05 + Math.random() * 0.018, m, {
        gain: 0.045 + Math.random() * 0.02,
        dur: 1.1 + Math.random() * 0.5,
        pan: Math.random() * 1.6 - 0.8,
        partial: 0.15,
      });
    });
    tone(sfxBus, now, { freq: 523.25, type: "sine", gain: 0.05, attack: 0.05, dur: 1.4, partial: 0.3 });
  }

  return {
    start,
    setEnabled,
    isEnabled: () => enabled,
    isStarted: () => started,
    hasContext: () => Boolean(ctx),
    sparkleOpen,
    chime,
    starBurst,
  };
}
