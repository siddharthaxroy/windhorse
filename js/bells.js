// Bell sounds, made from arithmetic rather than recordings.
//
// The whole sit is played as ONE long audio track: settling in, bell, quiet, bell. Phones
// put web pages to sleep when the screen locks, but keep playing audio, so the
// closing bell does not depend on the page being awake.

export const SAMPLE_RATE = 22050;
export const CLIP_SEC = 14; // room for a bell to fade away completely
const OPEN_ENDED_SEC = 4 * 3600; // interval bells stop after this on open sits

// Each partial: [frequency ratio, loudness, fade time in seconds].
// The ratios are not whole numbers, which is what makes metal sound like metal.
export const VOICES = {
  bowl: {
    label: 'Tibetan singing bowl',
    pitch: 174,
    beat: 0.9, // Hz between paired tones: the slow "wah-wah" shimmer
    attack: 0.012,
    partials: [[1, 1, 4.2], [2.74, 0.55, 2.8], [5.18, 0.26, 1.6], [8.2, 0.1, 0.8], [11.7, 0.04, 0.4]],
  },
  temple: {
    label: 'Zen temple bell (keisu)',
    pitch: 262,
    beat: 0.5,
    attack: 0.004,
    partials: [[1, 1, 3.6], [2.0, 0.35, 2.6], [2.83, 0.5, 2.0], [4.9, 0.28, 1.1], [7.6, 0.14, 0.5]],
  },
  tingsha: {
    label: 'Tingsha chimes',
    pitch: 1180,
    beat: 4,
    attack: 0.002,
    partials: [[1, 1, 2.4], [2.68, 0.4, 1.3], [4.9, 0.12, 0.5]],
  },
};

// Android may treat a truly silent track as "not playing" and put the page to
// sleep. A 40 Hz hum at 0.2% strength counts as sound but cannot be heard.
const hum = (i) => 0.002 * Math.sin((2 * Math.PI * 40 * i) / SAMPLE_RATE);

const toInt16 = (x) => Math.round(Math.max(-1, Math.min(1, x)) * 32767);

export function renderBell(voiceName, strength = 1) {
  const voice = VOICES[voiceName];
  const length = SAMPLE_RATE * CLIP_SEC;
  const mix = new Float32Array(length);
  for (const [ratio, level, fade] of voice.partials) {
    const w1 = (2 * Math.PI * voice.pitch * ratio) / SAMPLE_RATE;
    const w2 = w1 + (2 * Math.PI * voice.beat) / SAMPLE_RATE;
    for (let i = 0; i < length; i++) {
      mix[i] += level * Math.exp(-i / (fade * SAMPLE_RATE)) * (0.6 * Math.sin(w1 * i) + 0.4 * Math.sin(w2 * i));
    }
  }
  let peak = 0;
  for (let i = 0; i < length; i++) {
    const t = i / SAMPLE_RATE;
    mix[i] *= Math.min(1, t / voice.attack) * Math.min(1, (CLIP_SEC - t) / 2);
    peak = Math.max(peak, Math.abs(mix[i]));
  }
  const scale = (0.85 * strength) / peak;
  return Int16Array.from(mix, (x, i) => toInt16(x * scale + hum(i)));
}

/** When the bells ring, in seconds from the start. */
export function bellTimes(plannedSec, intervalSec) {
  const end = plannedSec ?? OPEN_ENDED_SEC;
  const times = [{ at: 0, kind: 'main' }];
  if (intervalSec) {
    // Skip an interval bell that would run into the closing one.
    for (let t = intervalSec; t <= end - CLIP_SEC; t += intervalSec) times.push({ at: t, kind: 'interval' });
  }
  if (plannedSec !== null) times.push({ at: plannedSec, kind: 'main' });
  return times;
}

function wavHeader(dataBytes) {
  const view = new DataView(new ArrayBuffer(44));
  const text = (at, s) => [...s].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  text(0, 'RIFF'); view.setUint32(4, 36 + dataBytes, true); text(8, 'WAVEfmt ');
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, SAMPLE_RATE, true); view.setUint32(28, SAMPLE_RATE * 2, true);
  view.setUint16(32, 2, true); view.setUint16(34, 16, true);
  text(36, 'data'); view.setUint32(40, dataBytes, true);
  return view;
}

const wav = (parts, seconds) => new Blob([wavHeader(seconds * SAMPLE_RATE * 2), ...parts], { type: 'audio/wav' });

const cache = new Map();
function bellBlob(voice, strength) {
  const key = `${voice}/${strength}`;
  if (!cache.has(key)) cache.set(key, new Blob([renderBell(voice, strength)]));
  return cache.get(key);
}

let quietMinute;
/** Whole seconds of quiet. Built from one reused minute, so it costs no memory. */
function quiet(seconds) {
  quietMinute ??= new Blob([Int16Array.from({ length: SAMPLE_RATE * 60 }, (_, i) => toInt16(hum(i)))]);
  const parts = Array(Math.floor(seconds / 60)).fill(quietMinute);
  if (seconds % 60) parts.push(quietMinute.slice(0, (seconds % 60) * SAMPLE_RATE * 2));
  return parts;
}

export function buildTrack({ plannedSec, intervalSec, settleSec = 0, voice }) {
  const parts = quiet(settleSec);
  let at = 0;
  for (const bell of bellTimes(plannedSec, intervalSec)) {
    parts.push(...quiet(bell.at - at), bellBlob(voice, bell.kind === 'main' ? 1 : 0.4));
    at = bell.at + CLIP_SEC;
  }
  if (plannedSec === null && at < OPEN_ENDED_SEC) {
    parts.push(...quiet(OPEN_ENDED_SEC - at));
    at = OPEN_ENDED_SEC;
  }
  return wav(parts, settleSec + at);
}

/** One audio element for everything, so bells never overlap. */
export function createPlayer(audio) {
  let url = null;
  let isTrack = false;
  const play = (blob, volume) => {
    if (url) URL.revokeObjectURL(url);
    url = URL.createObjectURL(blob);
    audio.src = url;
    audio.volume = volume;
    return audio.play();
  };
  return {
    playTrack(options, volume) {
      isTrack = true;
      return play(buildTrack(options), volume);
    },
    ring(voice, volume) {
      isTrack = false;
      return play(wav([bellBlob(voice, 1)], CLIP_SEC), volume);
    },
    pause: () => audio.pause(),
    resume: () => audio.play(),
    /** Is a sit's track loaded and still going? */
    trackActive: () => isTrack && !audio.ended && !audio.error,
    trackPlaying: () => isTrack && !audio.paused && !audio.ended && !audio.error,
    /** Pull the audio back in line with the clock if they have drifted apart. */
    align(seconds) {
      if (isTrack && Number.isFinite(audio.duration) && seconds < audio.duration && Math.abs(audio.currentTime - seconds) > 2) {
        audio.currentTime = seconds;
      }
    },
  };
}
