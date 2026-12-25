/* ============================================================
   audio.js — Musiquita y efectos sintetizados con Web Audio API
   Sin archivos de audio: todo se genera en el navegador.
   ============================================================ */
(function () {
  'use strict';

  /* ---------- Utilidades de notas ---------- */
  const SEMI = { C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11 };
  function midi(name) {
    const m = /^([A-G][b#]?)(-?\d)$/.exec(name);
    return 12 * (parseInt(m[2], 10) + 1) + SEMI[m[1]];
  }
  function hz(m) { return 440 * Math.pow(2, (m - 69) / 12); }

  /* ---------- La canción (8 compases, 96 BPM, fa mayor) ---------- */
  const BPM = 96;
  const BEAT = 60 / BPM;
  const LOOP_BEATS = 32;
  const LOOP_DUR = LOOP_BEATS * BEAT; // 20 s

  // Acordes: bajo + notas del pad/arpegio
  const BARS = [
    { bass: 'F2',  chord: ['F3', 'A3', 'C4', 'E4'] },
    { bass: 'A2',  chord: ['A3', 'C4', 'E4', 'G4'] },
    { bass: 'Bb2', chord: ['Bb3', 'D4', 'F4', 'A4'] },
    { bass: 'C3',  chord: ['C4', 'E4', 'G4', 'C5'] },
    { bass: 'D3',  chord: ['D4', 'F4', 'A4', 'C5'] },
    { bass: 'Bb2', chord: ['Bb3', 'D4', 'F4', 'A4'] },
    { bass: 'G2',  chord: ['G3', 'Bb3', 'D4', 'F4'] },
    { bass: 'C3',  chord: ['C4', 'E4', 'G4', 'Bb4'] }
  ];

  // Melodía: [nota, tiempo en beats, duración en beats]
  const MELODY = [
    [['A4', 0, .5], ['C5', .5, .5], ['E5', 1, 1], ['D5', 2, .5], ['C5', 2.5, .5], ['A4', 3, 1]],
    [['G4', 0, .5], ['A4', .5, .5], ['C5', 1, 1], ['E5', 2, .5], ['D5', 2.5, .5], ['C5', 3, 1]],
    [['D5', 0, .5], ['F5', .5, .5], ['A5', 1, 1], ['G5', 2, .5], ['F5', 2.5, .5], ['D5', 3, 1]],
    [['E5', 0, .5], ['D5', .5, .5], ['C5', 1, 1], ['G4', 2, .5], ['C5', 2.5, .5], ['E5', 3, 1]],
    [['F5', 0, .5], ['E5', .5, .5], ['D5', 1, .5], ['C5', 1.5, .5], ['A4', 2, 1], ['D5', 3, 1]],
    [['D5', 0, .5], ['C5', .5, .5], ['Bb4', 1, .5], ['A4', 1.5, .5], ['F4', 2, 1], ['A4', 3, 1]],
    [['Bb4', 0, .5], ['D5', .5, .5], ['G5', 1, 1], ['F5', 2, .5], ['D5', 2.5, .5], ['Bb4', 3, 1]],
    [['C5', 0, .5], ['E5', .5, .5], ['G5', 1, .5], ['A5', 1.5, .5], ['G5', 2, 1], ['E5', 3, 1]]
  ];

  /* ---------- Estado ---------- */
  let ctx = null;
  let master = null;
  let musicBus = null;
  let sfxBus = null;
  let session = null;      // sesión de música activa
  let enabled = true;      // preferencia del usuario (música + sonidos)

  /* ---------- Inicialización perezosa del contexto ---------- */
  function ensureCtx() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try {
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.95;
      master.connect(ctx.destination);

      musicBus = ctx.createGain();
      musicBus.gain.value = 1.0;
      musicBus.connect(master);

      sfxBus = ctx.createGain();
      sfxBus.gain.value = 0.95;
      sfxBus.connect(master);
    } catch (err) {
      ctx = null;
    }
    return ctx;
  }

  /* ---------- Instrumentos ---------- */
  // Campanita / cajita de música: seno principal + brillo octavado
  function bell(dest, time, freq, dur, vol, opts) {
    opts = opts || {};
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), time + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0006, time + dur);
    g.connect(dest);

    const o1 = ctx.createOscillator();
    o1.type = 'sine';
    o1.frequency.value = freq;
    o1.connect(g);
    o1.start(time);
    o1.stop(time + dur + 0.06);

    const bright = opts.bright == null ? 0.22 : opts.bright;
    const o2 = ctx.createOscillator();
    o2.type = 'sine';
    o2.frequency.value = freq * 2;
    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.0001, time);
    g2.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol * bright), time + 0.006);
    g2.gain.exponentialRampToValueAtTime(0.0004, time + Math.min(dur, 0.5));
    o2.connect(g2);
    g2.connect(dest);
    o2.start(time);
    o2.stop(time + dur + 0.06);

    // tercer armónico muy suave para el "tlin" de cajita
    if (opts.shimmer !== false) {
      const o3 = ctx.createOscillator();
      o3.type = 'sine';
      o3.frequency.value = freq * 3.01;
      const g3 = ctx.createGain();
      g3.gain.setValueAtTime(0.0001, time);
      g3.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol * 0.07), time + 0.005);
      g3.gain.exponentialRampToValueAtTime(0.0003, time + 0.28);
      o3.connect(g3);
      g3.connect(dest);
      o3.start(time);
      o3.stop(time + 0.32);
    }
  }

  // Colchón suave (pad) para los acordes
  function pad(dest, time, notes, dur, vol) {
    notes.forEach(function (n, i) {
      const f = hz(midi(n));
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(vol, time + 0.5);
      g.gain.setValueAtTime(vol, time + Math.max(0.55, dur - 0.55));
      g.gain.linearRampToValueAtTime(0.0001, time + dur + 0.3);

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 760 + i * 70;
      lp.Q.value = 0.3;

      const o1 = ctx.createOscillator();
      o1.type = 'triangle';
      o1.frequency.value = f;
      o1.detune.value = -5;

      const o2 = ctx.createOscillator();
      o2.type = 'sine';
      o2.frequency.value = f;
      o2.detune.value = 6;

      o1.connect(lp);
      o2.connect(lp);
      lp.connect(g);
      g.connect(dest);

      o1.start(time);
      o2.start(time);
      o1.stop(time + dur + 0.4);
      o2.stop(time + dur + 0.4);
    });
  }

  function bass(dest, time, freq, dur, vol) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.exponentialRampToValueAtTime(vol, time + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0006, time + dur);
    g.connect(dest);

    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.value = freq;
    o.connect(g);
    o.start(time);
    o.stop(time + dur + 0.05);

    const o2 = ctx.createOscillator();
    o2.type = 'triangle';
    o2.frequency.value = freq * 2;
    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.0001, time);
    g2.gain.exponentialRampToValueAtTime(vol * 0.24, time + 0.02);
    g2.gain.exponentialRampToValueAtTime(0.0004, time + dur * 0.7);
    o2.connect(g2);
    g2.connect(dest);
    o2.start(time);
    o2.stop(time + dur + 0.05);
  }

  /* ---------- Programador de la música ---------- */
  function scheduleLoop(sess, loopStart) {
    if (!sess.alive) return;

    BARS.forEach(function (bar, b) {
      const barT = loopStart + b * 4 * BEAT;

      // pad: acorde cálido durante todo el compás
      pad(sess.gain, barT, bar.chord, 4 * BEAT - 0.1, 0.024);

      // bajo suavecito
      bass(sess.gain, barT, hz(midi(bar.bass)), 1.8 * BEAT, 0.075);

      // arpegio a contratiempo (como arpa)
      const arp = [bar.chord[1], bar.chord[2], bar.chord[3], bar.chord[2]];
      arp.forEach(function (n, i) {
        bell(sess.gain, barT + (i + 0.5) * BEAT, hz(midi(n)), 0.8, 0.038, { bright: 0.12, shimmer: false });
      });

      // melodía principal
      MELODY[b].forEach(function (ev) {
        const note = ev[0], off = ev[1], beats = ev[2];
        const dur = Math.min(1.5, Math.max(0.55, beats * BEAT * 2.2));
        bell(sess.gain, barT + off * BEAT, hz(midi(note)), dur, 0.11, { bright: 0.26 });
      });
    });

    const nextAt = loopStart + LOOP_DUR;
    const delay = Math.max(60, (nextAt - ctx.currentTime - 0.55) * 1000);
    const id = setTimeout(function () {
      if (!sess.alive || !ctx) return;
      // Si el navegador retardó el timer, retomamos sin pisar notas pasadas
      const start = Math.max(nextAt, ctx.currentTime + 0.06);
      scheduleLoop(sess, start);
    }, delay);
    sess.timers.push(id);
  }

  function startMusic() {
    if (!ctx || session || !enabled) return;
    if (ctx.state === 'suspended') { try { ctx.resume(); } catch (e) {} }

    const g = ctx.createGain();
    g.gain.value = 0.0001;
    g.connect(musicBus);

    const sess = { gain: g, alive: true, timers: [], loops: 0 };
    session = sess;

    const t0 = ctx.currentTime + 0.12;
    g.gain.exponentialRampToValueAtTime(1.0, t0 + 0.6);
    scheduleLoop(sess, t0);
  }

  function stopMusic() {
    if (!session) return;
    const s = session;
    session = null;
    s.alive = false;
    s.timers.forEach(clearTimeout);
    s.timers = [];
    try {
      const now = ctx.currentTime;
      s.gain.gain.cancelScheduledValues(now);
      s.gain.gain.setValueAtTime(Math.max(0.0001, s.gain.gain.value), now);
      s.gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
    } catch (e) {}
    setTimeout(function () {
      try { s.gain.disconnect(); } catch (e) {}
    }, 420);
  }

  /* ---------- Efectitos de sonido (SFX) ---------- */
  function ready() {
    if (!enabled) return null;
    if (!ensureCtx()) return null;
    if (ctx.state === 'suspended') { try { ctx.resume(); } catch (e) {} }
    return ctx;
  }

  // pequeño "blip" con barrido de tono
  function chirp(from, to, dur, vol, type, delay) {
    if (!ready()) return;
    const t = ctx.currentTime + (delay || 0.005);
    const o = ctx.createOscillator();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(from, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0005, t + dur + 0.03);
    o.connect(g);
    g.connect(sfxBus);
    o.start(t);
    o.stop(t + dur + 0.06);
  }

  const SFX = {
    select: function () {
      if (!ready()) return;
      const t = ctx.currentTime + 0.005;
      bell(sfxBus, t, hz(midi('A5')), 0.16, 0.075, { bright: 0.18, shimmer: false });
      bell(sfxBus, t + 0.055, hz(midi('E6')), 0.2, 0.06, { bright: 0.15, shimmer: false });
    },
    swap: function () {
      chirp(392, 587, 0.1, 0.09, 'sine');
      chirp(523, 784, 0.08, 0.035, 'triangle', 0.035);
    },
    correct: function () {
      chirp(440, 660, 0.09, 0.08, 'sine');
      if (!ready()) return;
      const t = ctx.currentTime + 0.07;
      bell(sfxBus, t, hz(midi('E6')), 0.32, 0.055, { bright: 0.2 });
      bell(sfxBus, t + 0.07, hz(midi('A6')), 0.36, 0.04, { bright: 0.2 });
    },
    shuffle: function () {
      if (!ready()) return;
      const t = ctx.currentTime + 0.01;
      ['A5', 'G5', 'E5', 'D5', 'C5', 'A4'].forEach(function (n, i) {
        bell(sfxBus, t + i * 0.055, hz(midi(n)), 0.22, 0.055, { bright: 0.15, shimmer: false });
      });
    },
    pop: function () {
      chirp(300, 520, 0.12, 0.08, 'sine');
    },
    win: function () {
      if (!ready()) return;
      const t = ctx.currentTime + 0.04;
      const seq = [['C5', 0], ['F5', 0.11], ['A5', 0.22], ['C6', 0.33], ['F6', 0.44]];
      seq.forEach(function (ev) {
        bell(sfxBus, t + ev[1], hz(midi(ev[0])), 0.75, 0.105, { bright: 0.3 });
      });
      [['A5', 0.72], ['C6', 0.72], ['F6', 0.72], ['A6', 0.72]].forEach(function (ev) {
        bell(sfxBus, t + ev[1], hz(midi(ev[0])), 1.9, 0.07, { bright: 0.25 });
      });
      [1319, 1760, 2093, 2637, 3136].forEach(function (f, i) {
        bell(sfxBus, t + 1.0 + i * 0.085, f, 0.6, 0.032, { bright: 0.1 });
      });
      // bajito festivo
      bass(sfxBus, t + 0.72, hz(midi('F2')), 1.6, 0.07);
    }
  };

  /* ---------- API pública ---------- */
  const SoundKit = {
    isEnabled: function () { return enabled; },
    isPlaying: function () { return !!session; },

    // Guarda la preferencia sin forzar audio (se usa al cargar la página)
    setPreference: function (on) {
      enabled = !!on;
      if (!enabled) stopMusic();
    },

    // Debe llamarse dentro de un gesto del usuario
    unlock: function () {
      if (!ensureCtx()) return;
      if (ctx.state === 'suspended') {
        try { ctx.resume(); } catch (e) {}
      }
      if (enabled && !session) startMusic();
    },

    toggle: function () {
      enabled = !enabled;
      if (enabled) {
        ensureCtx();
        if (ctx && ctx.state === 'suspended') { try { ctx.resume(); } catch (e) {} }
        startMusic();
      } else {
        stopMusic();
      }
      return enabled;
    },

    sfx: function (name) {
      if (!enabled) return;
      const fn = SFX[name];
      if (fn) { try { fn(); } catch (e) {} }
    }
  };

  // Si la pestaña vuelve a primer plano, retomar el audio si estaba activo
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden && ctx && enabled && session && ctx.state === 'suspended') {
      try { ctx.resume(); } catch (e) {}
    }
  });

  window.SoundKit = SoundKit;
})();
