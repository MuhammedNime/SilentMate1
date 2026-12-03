import type { GameMove, MusicTrackId, ParsedGame, VideoSettings } from '../types/chess';
import { computeTimeline } from './videoFrameRenderer';

const SAMPLE_RATE = 44100;

let sharedAudioCtx: AudioContext | null = null;

function getLiveAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!sharedAudioCtx) {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (Ctx) sharedAudioCtx = new Ctx();
  }
  if (sharedAudioCtx && sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

function scheduleWoodTap(ctx: BaseAudioContext, dest: AudioNode, time: number, volume: number, heavy = false) {
  // Resonant low wood body
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(heavy ? 165 : 220, time);
  osc.frequency.exponentialRampToValueAtTime(heavy ? 68 : 95, time + 0.065);

  gain.gain.setValueAtTime(0.001, time);
  gain.gain.linearRampToValueAtTime(volume * (heavy ? 0.85 : 0.65), time + 0.004);
  gain.gain.exponentialRampToValueAtTime(0.001, time + 0.075);

  osc.connect(gain);
  gain.connect(dest);
  osc.start(time);
  osc.stop(time + 0.085);

  // Crisp transient click
  const clickLen = Math.floor(ctx.sampleRate * 0.025);
  const buf = ctx.createBuffer(1, clickLen, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < clickLen; i++) {
    data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (clickLen * 0.25));
  }
  const noise = ctx.createBufferSource();
  noise.buffer = buf;

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = heavy ? 1100 : 1650;
  filter.Q.value = 1.4;

  const nGain = ctx.createGain();
  nGain.gain.setValueAtTime(volume * (heavy ? 0.55 : 0.4), time);
  nGain.gain.exponentialRampToValueAtTime(0.001, time + 0.025);

  noise.connect(filter);
  filter.connect(nGain);
  nGain.connect(dest);
  noise.start(time);
}

function scheduleCheckPing(ctx: BaseAudioContext, dest: AudioNode, time: number, volume: number) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(880, time);
  osc.frequency.exponentialRampToValueAtTime(660, time + 0.22);

  gain.gain.setValueAtTime(0.001, time);
  gain.gain.linearRampToValueAtTime(volume * 0.38, time + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.001, time + 0.26);

  osc.connect(gain);
  gain.connect(dest);
  osc.start(time);
  osc.stop(time + 0.28);
}

function scheduleCheckmateChord(ctx: BaseAudioContext, dest: AudioNode, time: number, volume: number) {
  const freqs = [220, 277.18, 329.63, 440]; // A major dramatic finale chord
  for (const f of freqs) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(f, time);
    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(volume * 0.22, time + 0.06);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 1.6);
    osc.connect(gain);
    gain.connect(dest);
    osc.start(time);
    osc.stop(time + 1.65);
  }
}

function schedulePromotionShimmer(ctx: BaseAudioContext, dest: AudioNode, time: number, volume: number) {
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((f, idx) => {
    const t = time + idx * 0.045;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(f, t);
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(volume * 0.24, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
    osc.connect(gain);
    gain.connect(dest);
    osc.start(t);
    osc.stop(t + 0.3);
  });
}

export function playLiveMoveSound(move: Partial<GameMove>, volume = 0.7) {
  const ctx = getLiveAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime + 0.01;
  scheduleMoveSfx(ctx, ctx.destination, now, move, volume);
}

export function playLiveAudioTest(
  track: MusicTrackId,
  musicVolume = 0.5,
  sfxVolume = 0.7,
  soundEffects = true
) {
  const ctx = getLiveAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime + 0.02;

  if (soundEffects && sfxVolume > 0.01) {
    scheduleWoodTap(ctx, ctx.destination, now, sfxVolume, false);
    scheduleWoodTap(ctx, ctx.destination, now + 0.32, sfxVolume, true);
  }

  if (track !== 'none' && musicVolume > 0.01) {
    const freqs =
      track === 'electronic_pulse'
        ? [110, 220, 329.63]
        : track === 'grandmaster_piano'
        ? [261.63, 329.63, 392.0]
        : [146.83, 220.0, 261.63];
    freqs.forEach((f, idx) => {
      const t = now + idx * 0.08;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = track === 'electronic_pulse' ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(musicVolume * 0.16, t + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 1.1);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 1.15);
    });
  }
}

function scheduleMoveSfx(
  ctx: BaseAudioContext,
  dest: AudioNode,
  time: number,
  move: Partial<GameMove>,
  volume: number
) {
  if (move.isCheckmate) {
    scheduleWoodTap(ctx, dest, time, volume, true);
    scheduleCheckmateChord(ctx, dest, time + 0.05, volume);
    return;
  }
  if (move.isCastleKingside || move.isCastleQueenside) {
    scheduleWoodTap(ctx, dest, time, volume, false);
    scheduleWoodTap(ctx, dest, time + 0.09, volume, false);
    return;
  }
  if (move.captured || move.isEnPassant) {
    scheduleWoodTap(ctx, dest, time, volume, true);
  } else {
    scheduleWoodTap(ctx, dest, time, volume, false);
  }
  if (move.promotion) {
    schedulePromotionShimmer(ctx, dest, time + 0.03, volume);
  }
  if (move.isCheck) {
    scheduleCheckPing(ctx, dest, time + 0.04, volume);
  }
}

function scheduleCountdownTick(ctx: BaseAudioContext, dest: AudioNode, time: number, volume: number, finalTick = false) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(finalTick ? 987.77 : 659.25, time);
  gain.gain.setValueAtTime(0.001, time);
  gain.gain.linearRampToValueAtTime(volume * 0.25, time + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.001, time + 0.14);
  osc.connect(gain);
  gain.connect(dest);
  osc.start(time);
  osc.stop(time + 0.16);
}

export function playVoiceoverClipBase64(base64OrDataUrl: string, volume = 0.95) {
  const ctx = getLiveAudioContext();
  if (!ctx || !base64OrDataUrl) return;
  const rawB64 = base64OrDataUrl.includes(',') ? base64OrDataUrl.split(',')[1] : base64OrDataUrl;
  try {
    const bin = atob(rawB64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    ctx.decodeAudioData(bytes.buffer.slice(0)).then((decoded) => {
      const src = ctx.createBufferSource();
      src.buffer = decoded;
      const g = ctx.createGain();
      g.gain.value = volume;
      src.connect(g);
      g.connect(ctx.destination);
      src.start();
    }).catch(() => {});
  } catch {
    // ignore invalid base64
  }
}

function scheduleBackgroundMusic(
  ctx: OfflineAudioContext,
  dest: AudioNode,
  track: MusicTrackId,
  durationSec: number,
  volume: number,
  duckWindows: Array<{ start: number; end: number }> = []
) {
  if (track === 'none' || volume <= 0.01) return;

  const normalGain = volume * 0.42;
  const duckedGain = normalGain * 0.24;
  const musicBus = ctx.createGain();
  musicBus.gain.setValueAtTime(0.001, 0);
  musicBus.gain.linearRampToValueAtTime(normalGain, Math.min(1.2, durationSec * 0.2));

  // Duck background music cleanly whenever AI voiceover narration plays
  const sorted = [...duckWindows].sort((a, b) => a.start - b.start);
  for (const w of sorted) {
    const ds = Math.max(0.2, w.start - 0.12);
    const de = Math.min(durationSec - 0.2, w.end + 0.15);
    if (de <= ds) continue;
    musicBus.gain.setValueAtTime(normalGain, ds);
    musicBus.gain.linearRampToValueAtTime(duckedGain, Math.min(de, ds + 0.18));
    musicBus.gain.setValueAtTime(duckedGain, Math.max(ds + 0.18, de - 0.18));
    musicBus.gain.linearRampToValueAtTime(normalGain, de);
  }

  if (durationSec > 2.2) {
    musicBus.gain.setValueAtTime(normalGain, Math.max(0.5, durationSec - 1.5));
    musicBus.gain.linearRampToValueAtTime(0.001, durationSec - 0.05);
  }
  musicBus.connect(dest);

  // Chord progressions in Hz (D minor / A minor cinematic palette)
  const progressions: Record<Exclude<MusicTrackId, 'none'>, number[][]> = {
    cinematic_tension: [
      [146.83, 220.0, 261.63, 349.23], // Dm7
      [130.81, 196.0, 246.94, 329.63], // Cmaj7
      [116.54, 174.61, 220.0, 293.66], // Bbmaj7
      [110.0, 164.81, 220.0, 277.18], // A7
    ],
    grandmaster_piano: [
      [130.81, 196.0, 246.94, 329.63],
      [110.0, 164.81, 220.0, 293.66],
      [174.61, 220.0, 261.63, 349.23],
      [146.83, 196.0, 246.94, 329.63],
    ],
    electronic_pulse: [
      [110.0, 220.0, 261.63, 329.63],
      [130.81, 261.63, 329.63, 392.0],
      [146.83, 293.66, 349.23, 440.0],
      [123.47, 246.94, 293.66, 392.0],
    ],
    minimal_strings: [
      [146.83, 220.0, 293.66],
      [130.81, 196.0, 261.63],
      [116.54, 174.61, 233.08],
      [110.0, 164.81, 220.0],
    ],
  };

  const chords = progressions[track];
  const barLen = track === 'electronic_pulse' ? 2.1 : track === 'grandmaster_piano' ? 3.0 : 3.2;

  for (let t = 0, bar = 0; t < durationSec; t += barLen, bar++) {
    const chord = chords[bar % chords.length];
    const segEnd = Math.min(durationSec, t + barLen);

    if (track === 'cinematic_tension' || track === 'minimal_strings') {
      chord.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const g = ctx.createGain();
        osc.type = idx === 0 ? 'sawtooth' : 'triangle';
        osc.frequency.setValueAtTime(freq, t);

        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(idx === 0 ? 360 : 760, t);

        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(idx === 0 ? 0.22 : 0.12, t + 0.6);
        g.gain.setValueAtTime(idx === 0 ? 0.22 : 0.12, Math.max(t + 0.6, segEnd - 0.5));
        g.gain.linearRampToValueAtTime(0.001, segEnd);

        osc.connect(filter);
        filter.connect(g);
        g.connect(musicBus);
        osc.start(t);
        osc.stop(segEnd + 0.05);
      });
    } else if (track === 'grandmaster_piano') {
      const step = barLen / 4;
      chord.forEach((freq, idx) => {
        const noteStart = t + idx * step;
        if (noteStart >= durationSec) return;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq * 1.5, noteStart);
        g.gain.setValueAtTime(0.001, noteStart);
        g.gain.linearRampToValueAtTime(0.24, noteStart + 0.02);
        g.gain.exponentialRampToValueAtTime(0.001, Math.min(durationSec, noteStart + 1.8));
        osc.connect(g);
        g.connect(musicBus);
        osc.start(noteStart);
        osc.stop(Math.min(durationSec, noteStart + 1.85));
      });
    } else if (track === 'electronic_pulse') {
      const step = barLen / 8;
      for (let s = 0; s < 8; s++) {
        const nt = t + s * step;
        if (nt >= durationSec) break;
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const g = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(chord[s % chord.length], nt);
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(950, nt);
        filter.frequency.exponentialRampToValueAtTime(280, nt + step * 0.8);
        g.gain.setValueAtTime(0.001, nt);
        g.gain.linearRampToValueAtTime(0.18, nt + 0.01);
        g.gain.exponentialRampToValueAtTime(0.001, Math.min(durationSec, nt + step * 0.85));
        osc.connect(filter);
        filter.connect(g);
        g.connect(musicBus);
        osc.start(nt);
        osc.stop(Math.min(durationSec, nt + step * 0.9));
      }
    }
  }
}

function decodeBase64AudioToArrayBuffer(b64OrDataUrl: string): ArrayBuffer {
  const raw = b64OrDataUrl.includes(',') ? b64OrDataUrl.split(',')[1] : b64OrDataUrl;
  const bin = atob(raw);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes.buffer;
}

function scheduleChapterChime(ctx: BaseAudioContext, dest: AudioNode, time: number, volume: number) {
  const freqs = [440, 554.37, 659.25];
  freqs.forEach((f, idx) => {
    const t = time + idx * 0.06;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(f, t);
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(volume * 0.2, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
    osc.connect(g);
    g.connect(dest);
    osc.start(t);
    osc.stop(t + 0.48);
  });
}

function scheduleGhostPing(ctx: BaseAudioContext, dest: AudioNode, time: number, volume: number) {
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(523.25, time);
  osc.frequency.exponentialRampToValueAtTime(783.99, time + 0.16);
  g.gain.setValueAtTime(0.001, time);
  g.gain.linearRampToValueAtTime(volume * 0.18, time + 0.02);
  g.gain.exponentialRampToValueAtTime(0.001, time + 0.25);
  osc.connect(g);
  g.connect(dest);
  osc.start(time);
  osc.stop(time + 0.28);
}

export async function renderGameAudioBuffer(
  game: ParsedGame,
  settings: VideoSettings
): Promise<AudioBuffer> {
  const timeline = computeTimeline(game, settings);
  const totalSamples = Math.max(SAMPLE_RATE, Math.ceil(timeline.totalDuration * SAMPLE_RATE));
  const offline = new OfflineAudioContext(2, totalSamples, SAMPLE_RATE);

  const master = offline.createGain();
  master.gain.value = 0.9;
  master.connect(offline.destination);

  // Decode & schedule optional AI voiceover narration clips (for primary / chapter 0)
  const duckWindows: Array<{ start: number; end: number }> = [];
  if (settings.voiceoverEnabled && settings.voiceoverClips) {
    for (const slot of timeline.moveSlots) {
      if (slot.chapterIndex !== 0) continue;
      const b64 = settings.voiceoverClips[slot.ply];
      if (!b64) continue;
      try {
        const ab = decodeBase64AudioToArrayBuffer(b64);
        const decoded = await offline.decodeAudioData(ab);
        const startAt = Math.min(
          timeline.totalDuration - 0.2,
          slot.moveBeginSec + 0.08
        );
        const maxPlayDur = Math.max(0.4, timeline.totalDuration - startAt - 0.05);
        const playDur = Math.min(decoded.duration, maxPlayDur);

        const src = offline.createBufferSource();
        src.buffer = decoded;
        const vGain = offline.createGain();
        vGain.gain.value = 1.05;
        src.connect(vGain);
        vGain.connect(master);
        src.start(startAt, 0, playDur);

        duckWindows.push({ start: startAt, end: startAt + playDur });
      } catch {
        // skip corrupted/empty clip safely
      }
    }
  }

  scheduleBackgroundMusic(
    offline,
    master,
    settings.musicTrack,
    timeline.totalDuration,
    settings.musicVolume,
    duckWindows
  );

  if (settings.soundEffects && settings.sfxVolume > 0.01) {
    if (timeline.hookEnd > 0) {
      scheduleChapterChime(offline, master, 0.08, settings.sfxVolume * 0.9);
    }

    for (const tr of timeline.chapterTransitions) {
      if (tr.startSec + 0.1 < timeline.totalDuration) {
        scheduleChapterChime(offline, master, tr.startSec + 0.08, settings.sfxVolume * 0.85);
      }
    }

    for (let i = 0; i < timeline.moveSlots.length; i++) {
      const slot = timeline.moveSlots[i];
      const chapterGame = timeline.chapters[slot.chapterIndex]?.game || game;
      const move = chapterGame.moves[slot.plyIndex];
      if (!move) continue;

      if (slot.puzzleFreezeSec > 0) {
        const ticks = Math.floor(slot.puzzleFreezeSec);
        for (let t = 0; t < ticks; t++) {
          scheduleCountdownTick(
            offline,
            master,
            slot.startSec + t,
            settings.sfxVolume,
            t === ticks - 1
          );
        }
      }

      const glideDuration = Math.max(0.06, slot.glideEndSec - slot.moveBeginSec);
      const landTime = Math.min(timeline.totalDuration - 0.08, slot.moveBeginSec + glideDuration * 0.92);
      scheduleMoveSfx(offline, master, landTime, move, settings.sfxVolume);

      if (slot.ghostStartSec !== undefined && slot.ghostStartSec + 0.05 < timeline.totalDuration) {
        scheduleGhostPing(offline, master, slot.ghostStartSec, settings.sfxVolume);
      }
    }
  }

  return offline.startRendering();
}

export function audioBufferToWavArrayBuffer(buffer: AudioBuffer): ArrayBuffer {
  const numChannels = buffer.numberOfChannels;
  const sampleRate = buffer.sampleRate;
  const numSamples = buffer.length;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = numSamples * blockAlign;
  const arrayBuffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(arrayBuffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  const channels: Float32Array[] = [];
  for (let c = 0; c < numChannels; c++) {
    channels.push(buffer.getChannelData(c));
  }

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    for (let c = 0; c < numChannels; c++) {
      const sample = Math.max(-1, Math.min(1, channels[c][i]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }

  return arrayBuffer;
}
