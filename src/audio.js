// Original chiptune loop, sound effects and office ambience, all synthesized with Web Audio.
// Signal chain: music / sfx / ambience buses -> a shared room reverb -> compressor -> master.
let ac = null, master = null, comp = null, musicGain = null, musicFilter = null, sfxGain = null, ambGain = null;
let verb = null, verbSend = null, noiseBuf = null, roomSrc = null, roomGain = null, humGain = null;
let muted = false, playing = false, nextTime = 0, step = 0, timer = null;
let duckUntil = 0;

const VOL_KEY = 'cornerOffice.volume';
const vols = { music: 0.7, sfx: 0.85, amb: 0.6 };
try { Object.assign(vols, JSON.parse(localStorage.getItem(VOL_KEY) || '{}')); } catch { /* ignore */ }
const MUSIC_BASE = 0.26, SFX_BASE = 0.42, AMB_BASE = 0.5;

// ---------------------------------------------------------------- soundtrack data
// Original 8-bit themes. Melodies are eighth notes: a note name, '~' holds the previous note,
// '-' is a rest. Chords are one per bar; drums are 8 steps a bar (k kick, s snare, h hat, o open hat).
const TRACKS = {
  title: {
    bpm: 100, lead: 'pulse50', arp: 'pulse12', bass: 'bounce', drums: 'k.h.s.h.',
    chords: ['C', 'G', 'Am', 'F', 'C', 'G', 'F', 'G'],
    mel: `E5 ~ G5 ~ C6 ~ B5 C6 | D6 ~ B5 ~ G5 ~ - - | C6 ~ A5 ~ E5 ~ A5 B5 | C6 ~ A5 ~ F5 ~ - -
          E5 G5 C6 E6 D6 ~ C6 ~ | B5 ~ G5 ~ D5 ~ G5 ~ | A5 ~ C6 ~ F6 ~ E6 D6 | D6 ~ ~ ~ - - G5 -`,
  },
  day: {
    bpm: 116, lead: 'pulse25', arp: 'pulse12', bass: 'octave', drums: 'khshkhsh',
    chords: ['C', 'C', 'Am', 'Am', 'F', 'F', 'G', 'G', 'F', 'G', 'Em', 'Am', 'Dm', 'G', 'C', 'C'],
    mel: `E5 G5 C6 G5 E5 D5 C5 - | E5 - G5 A5 G5 E5 D5 - | A4 C5 E5 A5 G5 E5 C5 - | D5 E5 C5 A4 - - - -
          F5 A5 C6 A5 F5 E5 D5 - | C5 D5 F5 A5 G5 F5 E5 D5 | G5 B5 D6 B5 G5 F5 D5 - | B4 D5 G5 F5 E5 D5 - -
          A5 C6 A5 F5 A5 C6 F6 ~ | G5 B5 D6 B5 G5 ~ - - | E5 G5 B5 E6 D6 B5 G5 ~ | A5 ~ C6 ~ E6 ~ - -
          F5 A5 D6 ~ C6 A5 F5 ~ | G5 B5 D6 G6 F6 D6 B5 ~ | C6 ~ G5 ~ E5 ~ G5 ~ | C6 ~ ~ ~ - - - -`,
  },
  evening: {
    bpm: 84, lead: 'triangle', arp: 'pulse12', bass: 'long', drums: 'k...s..h',
    chords: ['Am', 'F', 'C', 'G', 'Am', 'F', 'E', 'E'],
    mel: `E5 ~ ~ C5 A4 ~ B4 C5 | A4 ~ ~ ~ - - C5 D5 | E5 ~ G5 ~ E5 ~ D5 C5 | D5 ~ ~ ~ B4 ~ - -
          C5 ~ E5 ~ A5 ~ G5 E5 | F5 ~ E5 ~ C5 ~ A4 ~ | B4 ~ ~ G#4 E4 ~ G#4 B4 | A4 ~ ~ ~ - - - -`,
  },
  party: {
    bpm: 140, lead: 'pulse25', arp: 'pulse12', bass: 'drive', drums: 'khsokhso',
    chords: ['G', 'Em', 'C', 'D', 'G', 'Em', 'C', 'D'],
    mel: `G5 G5 B5 D6 - D6 B5 G5 | E5 G5 B5 E6 - E6 D6 B5 | C6 ~ E6 ~ G6 ~ E6 C6 | D6 ~ F#6 ~ A6 ~ - -
          B5 D6 G6 D6 B5 D6 G6 D6 | G5 B5 E6 B5 G5 B5 E6 B5 | E6 D6 C6 B5 A5 G5 A5 B5 | A5 ~ F#5 ~ D5 ~ D6 -`,
  },
};
const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
function midi(n) { const m = /^([A-G])(#?)(\d)$/.exec(n); return 12 * (Number(m[3]) + 1) + NOTE[m[1]] + (m[2] ? 1 : 0); }
function chordTones(c) { const m = /^([A-G]#?)(m?)$/.exec(c); const r = 48 + NOTE[m[1][0]] + (m[1][1] ? 1 : 0); return [r, r + (m[2] ? 3 : 4), r + 7]; }
for (const tr of Object.values(TRACKS)) { // parse melodies into [midi, lengthInEighths] per step
  const toks = tr.mel.replace(/\|/g, ' ').trim().split(/\s+/);
  tr.notes = toks.map(() => null);
  toks.forEach((tk, i) => {
    if (tk === '~' || tk === '-') return;
    let len = 1; while (toks[i + len] === '~') len++;
    tr.notes[i] = [midi(tk), len];
  });
  tr.steps = toks.length; tr.eighth = 60 / tr.bpm / 2; tr.tones = tr.chords.map(chordTones);
}
let track = 'title', wantTrack = 'title';
const waves = {};

const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
const rnd = (a, b) => a + Math.random() * (b - a);

function impulse(sec, decay) {
  const len = Math.floor(ac.sampleRate * sec), b = ac.createBuffer(2, len, ac.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
  }
  return b;
}

export function initAudio() {
  if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ac = new AC();
  master = ac.createGain(); master.gain.value = muted ? 0 : 0.85;
  comp = ac.createDynamicsCompressor();
  comp.threshold.value = -16; comp.knee.value = 12; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.2;
  comp.connect(master); master.connect(ac.destination);
  verb = ac.createConvolver(); verb.buffer = impulse(1.4, 3.2);
  const verbOut = ac.createGain(); verbOut.gain.value = 0.5; verb.connect(verbOut); verbOut.connect(comp);
  verbSend = ac.createGain(); verbSend.gain.value = 1; verbSend.connect(verb);

  musicFilter = ac.createBiquadFilter(); musicFilter.type = 'lowpass'; musicFilter.frequency.value = 9000; musicFilter.Q.value = 0.5;
  musicGain = ac.createGain(); musicGain.gain.value = MUSIC_BASE * vols.music;
  musicFilter.connect(musicGain); musicGain.connect(comp);
  const mSend = ac.createGain(); mSend.gain.value = 0.14; musicGain.connect(mSend); mSend.connect(verbSend);

  sfxGain = ac.createGain(); sfxGain.gain.value = SFX_BASE * vols.sfx; sfxGain.connect(comp);
  const sSend = ac.createGain(); sSend.gain.value = 0.28; sfxGain.connect(sSend); sSend.connect(verbSend);

  ambGain = ac.createGain(); ambGain.gain.value = AMB_BASE * vols.amb; ambGain.connect(comp);
  const aSend = ac.createGain(); aSend.gain.value = 0.35; ambGain.connect(aSend); aSend.connect(verbSend);

  noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

  // NES-style pulse waves (12.5%, 25%, 50% duty) for the soundtrack
  for (const [k, d] of [['pulse12', 0.125], ['pulse25', 0.25], ['pulse50', 0.5]]) {
    const n = 40, re = new Float32Array(n), im = new Float32Array(n);
    for (let i = 1; i < n; i++) re[i] = (2 / (i * Math.PI)) * Math.sin(i * Math.PI * d);
    waves[k] = ac.createPeriodicWave(re, im);
  }
  playing = true; nextTime = ac.currentTime + 0.15; step = 0;
  // room tone: soft air-conditioning hiss and a low hum, always on under the ambience bus
  roomSrc = ac.createBufferSource(); roomSrc.buffer = noiseBuf; roomSrc.loop = true;
  const rf = ac.createBiquadFilter(); rf.type = 'lowpass'; rf.frequency.value = 520;
  roomGain = ac.createGain(); roomGain.gain.value = 0;
  roomSrc.connect(rf); rf.connect(roomGain); roomGain.connect(ambGain); roomSrc.start();
  const hum = ac.createOscillator(); hum.type = 'sine'; hum.frequency.value = 58;
  humGain = ac.createGain(); humGain.gain.value = 0;
  hum.connect(humGain); humGain.connect(ambGain); hum.start();
  if (!timer) timer = setInterval(pump, 60);
}

// The game pauses in a background tab (no animation frames), so the soundtrack and office noise do too.
// Suspending freezes the audio clock, so the music scheduler resumes exactly where it left off.
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (!ac) return;
    if (document.hidden) { if (ac.state === 'running') ac.suspend(); } else if (ac.state === 'suspended') ac.resume();
  });
}

// ---------------------------------------------------------------- volume
export function setVolume(kind, v) {
  vols[kind] = Math.max(0, Math.min(1, v));
  try { localStorage.setItem(VOL_KEY, JSON.stringify(vols)); } catch { /* ignore */ }
  if (!ac) return;
  const now = ac.currentTime;
  if (kind === 'music') musicGain.gain.setTargetAtTime(MUSIC_BASE * vols.music, now, 0.05);
  if (kind === 'sfx') sfxGain.gain.setTargetAtTime(SFX_BASE * vols.sfx, now, 0.05);
  if (kind === 'amb') ambGain.gain.setTargetAtTime(AMB_BASE * vols.amb, now, 0.05);
}
export const getVolumes = () => ({ ...vols });

// ---------------------------------------------------------------- voices
// tone: an oscillator with a quick attack and exponential decay. o.slide bends the pitch,
// o.vib adds vibrato (Hz), o.detune doubles it with a slightly detuned copy.
function tone(type, freq, t, dur, vol, dest, o = {}) {
  const osc = ac.createOscillator(), g = ac.createGain();
  if (waves[type]) osc.setPeriodicWave(waves[type]); else osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (o.slide) osc.frequency.exponentialRampToValueAtTime(o.slide, t + (o.slideT || dur));
  if (o.vib) {
    const lfo = ac.createOscillator(), lg = ac.createGain();
    lfo.frequency.value = o.vib; lg.gain.value = freq * (o.vibDepth || 0.015);
    lfo.connect(lg); lg.connect(osc.frequency); lfo.start(t); lfo.stop(t + dur + 0.05);
  }
  const atk = o.atk || 0.006;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + atk);
  if (o.hold) g.gain.setValueAtTime(vol, t + atk + o.hold);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  let out = g;
  if (o.lp) { const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.lp; g.connect(f); out = f; }
  osc.connect(g); out.connect(dest);
  osc.start(t); osc.stop(t + dur + 0.03);
  if (o.detune) tone(type, freq * (1 + o.detune), t, dur, vol * 0.6, dest, { ...o, detune: 0 });
}

// noise: filtered noise burst; o.sweep moves the filter frequency over the burst.
function noise(t, dur, vol, type, freq, dest, o = {}) {
  const src = ac.createBufferSource(); src.buffer = noiseBuf;
  src.playbackRate.value = o.rate || 1;
  const f = ac.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = o.q || 1;
  if (o.sweep) f.frequency.exponentialRampToValueAtTime(o.sweep, t + dur);
  const g = ac.createGain();
  const atk = o.atk || 0.002;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + atk);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f); f.connect(g); g.connect(dest);
  const off = Math.random() * Math.max(0, 1.9 - dur);
  src.start(t, off); src.stop(t + dur + 0.03);
}

// bell: a few inharmonic sine partials with long decays (elevator ding, gong, chimes).
function bell(freq, t, dur, vol, dest, partials = [[1, 1], [2.76, 0.35], [5.4, 0.15]]) {
  for (const [r, a] of partials) tone('sine', freq * r, t, dur / Math.sqrt(r), vol * a, dest, { atk: 0.003 });
}

function duck(sec = 0.6, depth = 0.45) {
  if (!musicGain) return;
  const now = ac.currentTime, base = MUSIC_BASE * vols.music;
  musicGain.gain.cancelScheduledValues(now);
  musicGain.gain.setTargetAtTime(base * depth, now, 0.03);
  musicGain.gain.setTargetAtTime(base, now + sec, 0.25);
  duckUntil = now + sec;
}

// ---------------------------------------------------------------- music
function scheduleStep(i, t) {
  // change themes only on a bar line, so the music never cuts mid-phrase
  if (i % 8 === 0 && wantTrack !== track) { track = wantTrack; step = i = 0; }
  const tr = TRACKS[track], E = tr.eighth, dest = musicFilter;
  const bar = Math.floor(i / 8) % tr.chords.length, e = i % 8;
  const ch = tr.tones[bar], root = ch[0];
  // lead
  const n = tr.notes[i % tr.steps];
  if (n) {
    const dur = E * (n[1] - 0.1);
    if (tr.lead === 'triangle') { tone('triangle', hz(n[0]), t, dur, 0.34, dest, { vib: n[1] > 2 ? 5 : 0, vibDepth: 0.008 }); tone('pulse12', hz(n[0]), t + E * 1.5, dur, 0.04, dest); }
    else tone(tr.lead, hz(n[0]), t, dur, 0.16, dest, { vib: n[1] > 2 ? 5.5 : 0, vibDepth: 0.01, hold: Math.max(0, dur - 0.08) * 0.6 });
  }
  // arpeggio (16ths on the party theme)
  const arpN = track === 'party' ? 2 : 1;
  for (let k = 0; k < arpN; k++) {
    const idx = e * arpN + k;
    tone(tr.arp, hz(ch[idx % 3] + 12), t + k * E / arpN, E / arpN * 0.8, track === 'evening' ? 0.035 : 0.05, dest);
  }
  // triangle bass
  if (tr.bass === 'octave') tone('triangle', hz(root - 12 + (e % 2 ? 12 : 0)), t, E * 0.9, 0.42, dest);
  else if (tr.bass === 'bounce') { if (e % 2 === 0) tone('triangle', hz(root - 12 + (e % 4 === 2 ? 7 : 0)), t, E * 1.8, 0.45, dest); }
  else if (tr.bass === 'long') { if (e % 4 === 0) tone('triangle', hz(root - 12 + (e === 4 ? 7 : 0)), t, E * 3.8, 0.4, dest, { hold: E * 2.5 }); }
  else if (tr.bass === 'drive') tone('triangle', hz(root - 12 + (e % 2 ? 12 : 0)), t, E * 0.7, 0.45, dest);
  // noise drums
  const d = tr.drums[e];
  if (d === 'k') { tone('triangle', 150, t, 0.12, 0.6, dest, { slide: 45 }); noise(t, 0.03, 0.12, 'lowpass', 900, dest); }
  else if (d === 's') noise(t, 0.12, 0.26, 'bandpass', 2000, dest, { q: 0.7 });
  else if (d === 'h') noise(t, 0.025, 0.07, 'highpass', 8000, dest);
  else if (d === 'o') noise(t, 0.12, 0.08, 'highpass', 7000, dest);
}

// ---------------------------------------------------------------- ambience
// main.js calls setScene() a few times a second with what is going on in the office.
const amb = { on: false, typing: 0, people: 0, night: false, power: false, party: false, drill: false, coffee: false, walking: false, speed: 1 };
let nextKey = 0, nextPhone = 0, nextPrinter = 0, nextStep = 0, nextChat = 0, alarmPhase = 0, nextAlarm = 0, nextParty = 0, stepFoot = 0;
export function setScene(o) {
  const was = { ...amb };
  Object.assign(amb, o);
  if (!ac) return;
  const now = ac.currentTime;
  const on = amb.on && !muted;
  roomGain.gain.setTargetAtTime(on ? (amb.power ? 0.012 : 0.05) : 0, now, 0.4);
  humGain.gain.setTargetAtTime(on && !amb.power ? 0.05 : 0, now, amb.power ? 0.05 : 0.6);
  // music: softer and darker at night, filtered while paused, gone during a power cut or a drill
  if (o.music) wantTrack = o.music;
  musicFilter.frequency.setTargetAtTime(o.paused ? 2600 : 12000, now, 0.3);
  if (now > duckUntil) musicGain.gain.setTargetAtTime(MUSIC_BASE * vols.music * (amb.power || amb.drill ? 0 : o.paused ? 0.75 : 1), now, 0.3);
  if (amb.power && !was.power && was.on) sfx('powerDown');
  if (!amb.power && was.power && amb.on) sfx('powerUp');
}

function ambience(now) {
  if (!amb.on || muted) return;
  const busy = !amb.power;
  // keyboards: a cluster of soft clicks per typing worker
  if (busy && amb.typing > 0 && now > nextKey) {
    const n = 1 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) {
      const tt = now + i * rnd(0.05, 0.09);
      noise(tt, 0.022, rnd(0.05, 0.09), 'bandpass', rnd(2600, 4200), ambGain, { q: 3 });
      tone('square', rnd(180, 260), tt, 0.015, 0.012, ambGain);
    }
    nextKey = now + rnd(0.12, 0.5) / Math.min(3, Math.sqrt(amb.typing) * 0.6 * amb.speed + 0.2);
  }
  // a phone somewhere rings twice
  if (busy && amb.people > 2 && !amb.night && now > nextPhone) {
    if (nextPhone) for (let r = 0; r < 2; r++) for (let k = 0; k < 8; k++) tone('square', k % 2 ? 1180 : 940, now + r * 0.6 + k * 0.045, 0.05, 0.018, ambGain, { lp: 2400 });
    nextPhone = now + rnd(22, 55) / amb.speed;
  }
  // the printer whirrs now and then
  if (busy && amb.people > 1 && now > nextPrinter) {
    if (nextPrinter) { noise(now, 1.1, 0.035, 'bandpass', 900, ambGain, { q: 2, atk: 0.15, sweep: 1300 }); for (let k = 0; k < 6; k++) noise(now + 0.12 + k * 0.15, 0.03, 0.03, 'bandpass', 2000, ambGain, { q: 4 }); }
    nextPrinter = now + rnd(18, 40) / amb.speed;
  }
  // murmurs: short, low, vowel-ish blips of people talking
  if (amb.people > 1 && now > nextChat) {
    const base = rnd(150, 260), n = 2 + Math.floor(Math.random() * 4);
    for (let k = 0; k < n; k++) tone('triangle', base * rnd(0.85, 1.25), now + k * rnd(0.08, 0.14), 0.09, 0.022, ambGain, { lp: 700, vib: 7 });
    nextChat = now + rnd(1.5, 5) / Math.min(3, 0.4 + amb.people * 0.12);
  }
  // the CEO's footsteps
  if (amb.walking && now > nextStep) {
    stepFoot ^= 1;
    noise(now, 0.05, 0.05, 'lowpass', stepFoot ? 420 : 360, ambGain, { q: 1.5 });
    tone('sine', stepFoot ? 95 : 85, now, 0.05, 0.05, ambGain, { slide: 60 });
    nextStep = now + 0.3 / Math.max(1, Math.sqrt(amb.speed));
  }
  // fire drill: the alarm keeps going while the drill runs
  if (amb.drill && now > nextAlarm) {
    alarmPhase ^= 1;
    tone('square', alarmPhase ? 960 : 780, now, 0.42, 0.06, sfxGain, { lp: 3000, hold: 0.3 });
    nextAlarm = now + 0.45;
  }
  // party: the odd party horn and clap over the party theme
  if (amb.party && now > nextParty) {
    if (Math.random() < 0.08) noise(now, 0.06, 0.06, 'bandpass', 1500, ambGain);
    if (Math.random() < 0.04) tone('sawtooth', 520, now, 0.5, 0.03, ambGain, { slide: 700, vib: 9, lp: 2000 });
    nextParty = now + TRACKS.party.eighth * 2;
  }
}

function pump() {
  if (!ac) return;
  if (playing) while (nextTime < ac.currentTime + 0.25) { scheduleStep(step, nextTime); step++; nextTime += TRACKS[track].eighth; }
  ambience(ac.currentTime + 0.02);
}

export function startMusic() {
  if (!ac || playing) return;
  playing = true; nextTime = ac.currentTime + 0.1; step = 0;
}

export function setMuted(v) {
  muted = v;
  if (master) master.gain.setTargetAtTime(v ? 0 : 0.85, ac.currentTime, 0.05);
}
export const isMuted = () => muted;

// ---------------------------------------------------------------- effects
let lastClick = 0;
export function sfx(name) {
  if (!ac || muted) return;
  const t = ac.currentTime + 0.01, D = sfxGain;
  switch (name) {
    case 'click': // soft UI tick
      if (t - lastClick < 0.03) return; lastClick = t;
      tone('triangle', 1500, t, 0.035, 0.18, D, { slide: 1100 }); noise(t, 0.012, 0.05, 'highpass', 5000, D); break;
    case 'tab':
      tone('triangle', 880, t, 0.05, 0.14, D); tone('triangle', 1320, t + 0.035, 0.06, 0.12, D); break;
    case 'open': // a modal slides in
      noise(t, 0.16, 0.06, 'bandpass', 600, D, { sweep: 3200, atk: 0.05, q: 1.2 }); tone('sine', hz(84), t + 0.08, 0.3, 0.09, D); tone('sine', hz(91), t + 0.12, 0.3, 0.06, D); break;
    case 'deny': // a button that cannot be used yet
      tone('square', 150, t, 0.09, 0.1, D, { lp: 900 }); tone('square', 120, t + 0.09, 0.12, 0.1, D, { lp: 900 }); break;
    case 'cash': // ka-ching
      noise(t, 0.06, 0.15, 'bandpass', 3200, D, { q: 2 });
      tone('square', hz(83), t + 0.03, 0.09, 0.14, D, { lp: 5000 });
      bell(hz(88), t + 0.1, 0.7, 0.2, D, [[1, 1], [2, 0.3], [3.01, 0.2]]);
      [76, 79, 84].forEach((n, i) => tone('triangle', hz(n), t + 0.14 + i * 0.05, 0.18, 0.12, D));
      duck(0.5); break;
    case 'caught': // referee whistle, then a thud
      tone('sine', 2300, t, 0.26, 0.16, D, { vib: 28, vibDepth: 0.04, hold: 0.15 });
      tone('sine', 2300, t + 0.32, 0.16, 0.14, D, { vib: 28, vibDepth: 0.04 });
      noise(t + 0.02, 0.2, 0.04, 'highpass', 6000, D);
      tone('sine', 140, t + 0.5, 0.18, 0.3, D, { slide: 60 }); duck(0.7); break;
    case 'alert': // two-tone office chime
      bell(hz(84), t, 0.6, 0.16, D); bell(hz(79), t + 0.18, 0.8, 0.16, D); duck(0.6, 0.6); break;
    case 'hire': // doorbell ding-dong and a sparkle
      bell(hz(81), t, 0.9, 0.18, D); bell(hz(77), t + 0.25, 1.1, 0.18, D);
      [88, 91, 96].forEach((n, i) => tone('sine', hz(n), t + 0.05 + i * 0.04, 0.12, 0.04, D)); break;
    case 'bad': // sad trombone
      [[67, 0.22], [66, 0.22], [65, 0.22], [64, 0.6]].reduce((tt, [n, d]) => { tone('sawtooth', hz(n - 12), tt, d, 0.08, D, { lp: 1200, vib: d > 0.3 ? 6 : 0, vibDepth: 0.02, hold: d * 0.5 }); return tt + d * 0.9; }, t);
      duck(1.4); break;
    case 'mission': { // fanfare with harmony and a shimmer
      const notes = [72, 76, 79, 84], hi = [76, 79, 84, 88];
      notes.forEach((n, i) => { tone('square', hz(n), t + i * 0.08, 0.16, 0.12, D, { lp: 4200, detune: 0.004 }); tone('triangle', hz(hi[i]), t + i * 0.08, 0.16, 0.1, D); });
      tone('square', hz(84), t + 0.32, 0.6, 0.12, D, { lp: 4200, vib: 6, hold: 0.25, detune: 0.004 }); tone('triangle', hz(88), t + 0.32, 0.6, 0.12, D, { vib: 6, hold: 0.25 });
      tone('triangle', hz(48), t + 0.32, 0.6, 0.3, D);
      for (let k = 0; k < 8; k++) tone('sine', hz(96 + (k % 4) * 2), t + 0.34 + k * 0.035, 0.1, 0.035, D);
      noise(t + 0.32, 0.5, 0.05, 'highpass', 8000, D);
      duck(1.2, 0.25); break;
    }
    case 'fix': // ratchet clicks, then a happy blip
      for (let k = 0; k < 4; k++) noise(t + k * 0.06, 0.03, 0.12, 'bandpass', 2600 + k * 200, D, { q: 5 });
      tone('square', hz(72), t + 0.27, 0.07, 0.1, D, { lp: 4000 }); tone('square', hz(79), t + 0.34, 0.14, 0.1, D, { lp: 4000 }); break;
    case 'ding': // elevator arrives
      bell(hz(88), t, 1.4, 0.12, D, [[1, 1], [2.0, 0.25], [4.1, 0.08]]); break;
    case 'gong':
      bell(110, t, 3, 0.35, D, [[1, 1], [1.48, 0.5], [2.17, 0.35], [2.9, 0.2], [4.3, 0.1]]); noise(t, 0.3, 0.05, 'bandpass', 500, D); break;
    case 'alarm': // first blast of the fire alarm
      for (let k = 0; k < 4; k++) tone('square', k % 2 ? 780 : 960, t + k * 0.22, 0.2, 0.07, D, { lp: 3000, hold: 0.12 }); duck(1); break;
    case 'powerDown':
      tone('sawtooth', 240, t, 0.9, 0.14, D, { slide: 30, lp: 1400 }); tone('sine', 60, t, 0.9, 0.2, D, { slide: 25 });
      noise(t + 0.85, 0.25, 0.2, 'lowpass', 400, D); break;
    case 'powerUp':
      noise(t, 0.08, 0.2, 'bandpass', 1500, D, { q: 3 });
      tone('sawtooth', 40, t + 0.08, 0.7, 0.1, D, { slide: 240, lp: 1400 }); tone('sine', hz(84), t + 0.7, 0.3, 0.1, D); break;
    case 'party':
      tone('sawtooth', 440, t, 0.5, 0.06, D, { slide: 660, vib: 10, lp: 2400 }); noise(t + 0.45, 0.06, 0.2, 'highpass', 3000, D);
      [72, 76, 79, 84, 88].forEach((n, i) => tone('triangle', hz(n), t + 0.5 + i * 0.06, 0.12, 0.1, D)); break;
    case 'pop': noise(t, 0.05, 0.25, 'bandpass', 2400, D, { sweep: 900, q: 2 }); tone('sine', 600, t, 0.05, 0.1, D, { slide: 1400 }); break;
    case 'fired': // the door shuts
      noise(t, 0.2, 0.35, 'lowpass', 300, D); tone('sine', 80, t, 0.25, 0.3, D, { slide: 40 }); noise(t + 0.08, 0.06, 0.08, 'bandpass', 2200, D, { q: 4 }); break;
    case 'promote':
      [72, 74, 76, 77, 79, 81, 83, 84].forEach((n, i) => tone('triangle', hz(n), t + i * 0.04, 0.1, 0.11, D));
      bell(hz(96), t + 0.34, 1, 0.1, D); duck(0.9, 0.35); break;
    case 'tech': // computer chatter, then a confirm
      for (let k = 0; k < 7; k++) tone('square', rnd(900, 2200), t + k * 0.04, 0.03, 0.06, D, { lp: 5000 });
      tone('square', hz(79), t + 0.32, 0.1, 0.1, D, { lp: 4000 }); tone('square', hz(86), t + 0.42, 0.25, 0.1, D, { lp: 4000, vib: 7 }); break;
    case 'coin': tone('square', hz(83), t, 0.06, 0.1, D, { lp: 5000 }); tone('square', hz(88), t + 0.06, 0.22, 0.1, D, { lp: 5000 }); break;
    case 'day': // morning: a rooster-free "good morning" chime
      [72, 79, 76, 84].forEach((n, i) => bell(hz(n), t + i * 0.16, 1.2, 0.1, D)); break;
    case 'dusk': // end of the work day
      [84, 79, 76, 72].forEach((n, i) => bell(hz(n), t + i * 0.2, 1.4, 0.09, D)); break;
    default: break;
  }
}
export const musicState = () => ({ track, wantTrack, playing, step, ctx: ac ? ac.state : null });
