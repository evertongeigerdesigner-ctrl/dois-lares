window.DoisLaresAudio = (() => {
  let ctx = null;
  let enabled = true;
  let haptics = true;

  function ensureCtx() {
    if (!ctx && (window.AudioContext || window.webkitAudioContext)) {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
    }
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }

  function tone(freq, dur = 0.08, type = 'sine', gainVal = 0.06, delay = 0) {
    if (!enabled) return;
    const c = ensureCtx();
    if (!c) return;
    const now = c.currentTime + delay;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    g.gain.setValueAtTime(0.001, now);
    g.gain.exponentialRampToValueAtTime(gainVal, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(g);
    g.connect(c.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  function vibe(ms = 12) {
    if (haptics && navigator.vibrate) {
      try { navigator.vibrate(ms); } catch {}
    }
  }

  return {
    setEnabled(v) { enabled = !!v; },
    setHaptics(v) { haptics = !!v; },
    tap() {
      vibe(10);
      tone(520, 0.055, 'sine', 0.045);
    },
    select() {
      vibe(14);
      tone(660, 0.07, 'triangle', 0.05);
      tone(880, 0.07, 'sine', 0.035, 0.04);
    },
    save() {
      vibe([14, 24, 18]);
      tone(523.25, 0.1, 'sine', 0.06, 0);
      tone(659.25, 0.1, 'sine', 0.06, 0.07);
      tone(783.99, 0.16, 'sine', 0.07, 0.14);
    },
    locked() {
      vibe([25, 30, 25]);
      tone(240, 0.09, 'triangle', 0.05, 0);
      tone(200, 0.11, 'triangle', 0.045, 0.07);
    },
    character() {
      vibe(12);
      tone(587.33, 0.08, 'sine', 0.05, 0);
      tone(783.99, 0.11, 'sine', 0.05, 0.06);
    },
    alert() {
      vibe(15);
      tone(698.46, 0.1, 'sine', 0.05, 0);
      tone(880, 0.13, 'sine', 0.05, 0.08);
    }
  };
})();
