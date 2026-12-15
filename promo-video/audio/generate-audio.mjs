import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";

const sampleRate = 48_000;
const duration = 36;
const frameCount = sampleRate * duration;
const beatLength = 60 / 114;
const barLength = beatLength * 4;

const chords = [
  [82.41, 123.47, 164.81, 196.0],
  [65.41, 130.81, 164.81, 196.0],
  [98.0, 146.83, 196.0, 246.94],
  [73.42, 110.0, 146.83, 185.0],
];

function makeNoise(length, seed) {
  const result = new Float32Array(length);
  let state = seed >>> 0;
  for (let index = 0; index < length; index += 1) {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    result[index] = (state >>> 0) / 2_147_483_648 - 1;
  }
  return result;
}

function createWave(samples) {
  const header = Buffer.alloc(44);
  const dataSize = samples.length * 2;
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + dataSize, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(2, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * 4, 28);
  header.writeUInt16LE(4, 32);
  header.writeUInt16LE(16, 34);
  header.write("data", 36);
  header.writeUInt32LE(dataSize, 40);

  const pcm = Buffer.alloc(dataSize);
  for (let index = 0; index < samples.length; index += 1) {
    const value = Math.max(-1, Math.min(1, samples[index]));
    pcm.writeInt16LE(Math.round(value * 32_767), index * 2);
  }
  return Buffer.concat([header, pcm]);
}

function envelope(time) {
  return Math.min(1, time / 1.1, (duration - time) / 1.6);
}

function soundtrack() {
  const noise = makeNoise(frameCount, 0x51a7e);
  const stereo = new Float32Array(frameCount * 2);
  const arpOrder = [0, 2, 1, 3, 2, 1, 3, 2];

  for (let frame = 0; frame < frameCount; frame += 1) {
    const time = frame / sampleRate;
    const beatIndex = Math.floor(time / beatLength);
    const beatPosition = time - beatIndex * beatLength;
    const eighthLength = beatLength / 2;
    const eighthIndex = Math.floor(time / eighthLength);
    const eighthPosition = time - eighthIndex * eighthLength;
    const chordPosition = time % barLength;
    const chordIndex = Math.floor(time / barLength) % chords.length;
    const chordFade = Math.min(1, chordPosition / 0.18, (barLength - chordPosition) / 0.18);
    const loudness = time < 2 ? 0.45 : time > 33 ? 0.62 : 1;
    const fade = Math.max(0, envelope(time));
    const frequencies = chords[chordIndex];

    let pad = 0;
    for (let note = 0; note < frequencies.length; note += 1) {
      const level = note === 0 ? 0.024 : 0.014;
      pad += level * Math.sin(2 * Math.PI * frequencies[note] * time);
    }
    pad *= chordFade * (0.86 + 0.14 * Math.sin((2 * Math.PI * time) / 7.2));

    const arpFrequency = frequencies[arpOrder[eighthIndex % arpOrder.length]] * 2;
    const arp = 0.029 * Math.exp(-8 * eighthPosition) * Math.sin(2 * Math.PI * arpFrequency * time);

    const kickEnvelope = Math.exp(-24 * beatPosition);
    const kickFrequency = 49 + 45 * Math.exp(-28 * beatPosition);
    const kick = 0.15 * kickEnvelope * Math.sin(2 * Math.PI * kickFrequency * beatPosition);

    const snareBeat = beatIndex % 4 === 1 || beatIndex % 4 === 3;
    const snare = snareBeat
      ? 0.045 * Math.exp(-32 * beatPosition) * (noise[frame] + 0.35 * Math.sin(2 * Math.PI * 180 * beatPosition))
      : 0;

    const hat = eighthPosition < 0.055
      ? 0.016 * Math.exp(-76 * eighthPosition) * noise[frame]
      : 0;

    const mix = (pad + arp + kick + snare + hat) * loudness * fade;
    const compressed = Math.tanh(mix * 1.8) / Math.tanh(1.8) * 0.82;
    const stereoIndex = frame * 2;
    stereo[stereoIndex] = compressed * 0.98;
    stereo[stereoIndex + 1] = compressed * 1.02;
  }

  return createWave(stereo);
}

function transitionWhoosh() {
  const effectFrames = Math.round(sampleRate * 0.9);
  const noise = makeNoise(effectFrames, 0x20f17);
  const stereo = new Float32Array(effectFrames * 2);

  for (let frame = 0; frame < effectFrames; frame += 1) {
    const time = frame / sampleRate;
    const progress = time / 0.9;
    const rise = Math.sin(Math.PI * progress) ** 1.5;
    const pitch = 1_100 - 650 * progress;
    const chirp = Math.sin(2 * Math.PI * pitch * time);
    const value = rise * (noise[frame] * 0.055 + chirp * 0.025);
    const index = frame * 2;
    stereo[index] = value * 0.96;
    stereo[index + 1] = value * 1.04;
  }

  return createWave(stereo);
}

await mkdir(resolve("assets"), { recursive: true });
await writeFile(resolve("assets", "music-bed.wav"), soundtrack());
await writeFile(resolve("assets", "transition-whoosh.wav"), transitionWhoosh());

console.log("Generated a 36-second electronic pulse bed and a short transition whoosh.");
