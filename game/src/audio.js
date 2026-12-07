// Every sound is synthesised with WebAudio — no audio files, nothing
// fetched. The audio context is created lazily on the first sound, so the
// page never asks for audio before the player has interacted.

export function createAudio() {
  let context = null;
  let master = null;
  let muted = false;

  function ensure() {
    if (context) {
      if (context.state === 'suspended') void context.resume();
      return true;
    }
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      context = new AudioContext();
      master = context.createGain();
      master.gain.value = 0.5;
      master.connect(context.destination);
      return true;
    } catch {
      return false;
    }
  }

  // A short oscillator burst with a falling pitch and a gain envelope.
  function tone(startFreq, endFreq, duration, type, volume, when = 0) {
    if (!ensure() || muted) return;
    const t0 = context.currentTime + when;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, endFreq), t0 + duration);
    gain.gain.setValueAtTime(volume, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + duration);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t0);
    osc.stop(t0 + duration + 0.02);
  }

  // Filtered white noise, the body of the crowd cheer.
  function noise(duration, volume, filterFreq, when = 0) {
    if (!ensure() || muted) return;
    const t0 = context.currentTime + when;
    const length = Math.floor(context.sampleRate * duration);
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    const source = context.createBufferSource();
    source.buffer = buffer;
    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    filter.Q.value = 0.8;
    const gain = context.createGain();
    gain.gain.setValueAtTime(volume, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + duration);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start(t0);
  }

  return {
    get muted() {
      return muted;
    },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    unlock() {
      ensure();
    },
    kick() {
      tone(160, 48, 0.14, 'sine', 0.9);
      noise(0.06, 0.25, 900);
    },
    pass() {
      tone(520, 340, 0.07, 'triangle', 0.35);
    },
    tackle() {
      noise(0.09, 0.3, 500);
      tone(120, 70, 0.09, 'sine', 0.4);
    },
    save() {
      tone(300, 180, 0.12, 'triangle', 0.4);
      noise(0.12, 0.2, 1200);
    },
    bar() {
      tone(880, 620, 0.25, 'square', 0.18);
    },
    whistle(long = false) {
      // Two-tone whistle: a short blast, then (for kickoff/full time) a longer one.
      tone(2350, 2150, 0.22, 'square', 0.16);
      tone(2350, 2150, long ? 0.55 : 0.18, 'square', 0.16, 0.28);
    },
    cheer() {
      noise(1.6, 0.5, 1000);
      noise(1.2, 0.3, 2400, 0.1);
    },
    blip() {
      tone(660, 880, 0.08, 'sine', 0.3);
    },
  };
}
