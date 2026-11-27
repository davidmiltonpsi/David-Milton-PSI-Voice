import test from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import {
  createBlocksZipArchive,
  createWavBuffer,
  encodeWavToMp3,
  parseWavBuffer,
  stitchWavBuffers,
  verifyMp3Buffer,
  verifyWavBuffer,
} from '../server/audioProcessor';

function generateSinePcm(durationSec: number, freqHz = 440, sampleRate = 24000): Buffer {
  const numSamples = Math.round(durationSec * sampleRate);
  const buf = Buffer.alloc(numSamples * 2);
  for (let i = 0; i < numSamples; i++) {
    const sample = Math.round(Math.sin((2 * Math.PI * freqHz * i) / sampleRate) * 12000);
    buf.writeInt16LE(sample, i * 2);
  }
  return buf;
}

test('WAV PCM creation, parsing, and verification produce valid 16-bit RIFF/WAVE', () => {
  const pcm = generateSinePcm(0.5, 440, 24000);
  const wav = createWavBuffer(pcm, 24000, 1, 16);
  const check = verifyWavBuffer(wav);
  assert.equal(check.valid, true);
  assert.ok(check.metadata);
  assert.equal(check.metadata.audioFormat, 1);
  assert.equal(check.metadata.sampleRate, 24000);
  assert.equal(check.metadata.numChannels, 1);
  assert.equal(check.metadata.bitsPerSample, 16);
  assert.equal(check.metadata.durationSec, 0.5);
});

test('Multi-chunk WAV stitching merges blocks seamlessly with configured silence gap', async () => {
  const block1 = createWavBuffer(generateSinePcm(0.5, 440, 24000), 24000, 1, 16);
  const block2 = createWavBuffer(generateSinePcm(0.5, 550, 24000), 24000, 1, 16);
  const block3 = createWavBuffer(generateSinePcm(0.5, 660, 24000), 24000, 1, 16);

  const stitched = await stitchWavBuffers([block1, block2, block3], 250);
  const meta = parseWavBuffer(stitched.buffer);
  // 3 * 0.5s + 2 * 0.25s = 2.0s exact
  assert.equal(meta.durationSec, 2.0);
  assert.equal(meta.sampleRate, 24000);
  assert.equal(meta.audioFormat, 1);
});

test('Real MP3 encoding via ffmpeg/libmp3lame produces valid MPEG/ID3 stream (not renamed WAV)', async () => {
  const wav = createWavBuffer(generateSinePcm(0.8, 440, 24000), 24000, 1, 16);
  const mp3 = await encodeWavToMp3(wav, 192);

  const mp3Check = verifyMp3Buffer(mp3);
  assert.equal(mp3Check.valid, true, mp3Check.error);
  assert.notEqual(mp3.toString('ascii', 0, 4), 'RIFF');

  // Verify that passing a renamed WAV buffer is rejected by verifyMp3Buffer
  const fakeMp3Check = verifyMp3Buffer(wav);
  assert.equal(fakeMp3Check.valid, false);
});

test('ZIP export bundles all individual audio blocks and manifest.json', async () => {
  const b1 = createWavBuffer(generateSinePcm(0.2, 440, 24000), 24000, 1, 16);
  const b2 = createWavBuffer(generateSinePcm(0.2, 520, 24000), 24000, 1, 16);

  const zipBuf = await createBlocksZipArchive({
    projectTitle: 'Teste',
    format: 'wav',
    manifest: { blockCount: 2, format: 'WAV' },
    blocks: [
      { filename: 'bloco_01_mineiro.wav', buffer: b1 },
      { filename: 'bloco_02_mineiro.wav', buffer: b2 },
    ],
  });

  const parsed = await JSZip.loadAsync(zipBuf);
  assert.ok(parsed.file('manifest.json'));
  assert.ok(parsed.file('bloco_01_mineiro.wav'));
  assert.ok(parsed.file('bloco_02_mineiro.wav'));
});
