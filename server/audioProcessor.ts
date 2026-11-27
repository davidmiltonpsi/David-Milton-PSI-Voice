import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { promisify } from 'node:util';
import JSZip from 'jszip';

const execFileAsync = promisify(execFile);

export interface WavMetadata {
  audioFormat: number; // 1 = PCM
  numChannels: number;
  sampleRate: number;
  bitsPerSample: number;
  byteRate: number;
  blockAlign: number;
  dataOffset: number;
  dataSize: number;
  durationSec: number;
}

/**
 * Parses a RIFF/WAVE binary buffer by scanning its chunks cleanly (handles optional
 * non-standard chunks such as LIST/fact before data).
 */
export function parseWavBuffer(buffer: Buffer): WavMetadata {
  if (buffer.length < 44) {
    throw new Error('Buffer WAV inválido: menor que 44 bytes.');
  }
  if (buffer.toString('ascii', 0, 4) !== 'RIFF' || buffer.toString('ascii', 8, 12) !== 'WAVE') {
    throw new Error('Buffer WAV inválido: cabeçalho RIFF/WAVE ausente.');
  }

  let offset = 12;
  let audioFormat = 0;
  let numChannels = 0;
  let sampleRate = 0;
  let byteRate = 0;
  let blockAlign = 0;
  let bitsPerSample = 0;
  let dataOffset = -1;
  let dataSize = 0;
  let foundFmt = false;

  while (offset + 8 <= buffer.length) {
    const chunkId = buffer.toString('ascii', offset, offset + 4);
    const chunkSize = buffer.readUInt32LE(offset + 4);
    const chunkStart = offset + 8;

    if (chunkId === 'fmt ') {
      if (chunkStart + 16 > buffer.length) {
        throw new Error('Chunk fmt incompleto no arquivo WAV.');
      }
      audioFormat = buffer.readUInt16LE(chunkStart);
      numChannels = buffer.readUInt16LE(chunkStart + 2);
      sampleRate = buffer.readUInt32LE(chunkStart + 4);
      byteRate = buffer.readUInt32LE(chunkStart + 8);
      blockAlign = buffer.readUInt16LE(chunkStart + 12);
      bitsPerSample = buffer.readUInt16LE(chunkStart + 14);
      foundFmt = true;
    } else if (chunkId === 'data') {
      dataOffset = chunkStart;
      dataSize = Math.min(chunkSize, buffer.length - chunkStart);
      break;
    }

    // Chunks are word-aligned (even byte boundaries)
    offset = chunkStart + chunkSize + (chunkSize % 2);
  }

  if (!foundFmt || dataOffset < 0) {
    throw new Error('Arquivo WAV malformado: chunks fmt ou data não encontrados.');
  }

  const computedByteRate = byteRate || (sampleRate * numChannels * bitsPerSample) / 8;
  const durationSec = computedByteRate > 0 ? Number((dataSize / computedByteRate).toFixed(2)) : 0;

  return {
    audioFormat,
    numChannels,
    sampleRate,
    bitsPerSample,
    byteRate: computedByteRate,
    blockAlign,
    dataOffset,
    dataSize,
    durationSec,
  };
}

export function verifyWavBuffer(buffer: Buffer): {
  valid: boolean;
  metadata?: WavMetadata;
  error?: string;
} {
  try {
    const meta = parseWavBuffer(buffer);
    if (meta.audioFormat !== 1) {
      return { valid: false, error: `Formato WAV não-PCM detectado (audioFormat=${meta.audioFormat}).` };
    }
    if (meta.dataSize <= 0) {
      return { valid: false, error: 'Arquivo WAV sem amostras de áudio no chunk data.' };
    }
    return { valid: true, metadata: meta };
  } catch (err) {
    return { valid: false, error: err instanceof Error ? err.message : String(err) };
  }
}

export function extractPcmFromWav(buffer: Buffer): { pcm: Buffer; metadata: WavMetadata } {
  const metadata = parseWavBuffer(buffer);
  const pcm = buffer.subarray(metadata.dataOffset, metadata.dataOffset + metadata.dataSize);
  return { pcm, metadata };
}

/**
 * Wraps raw signed 16-bit little-endian PCM bytes in a standard 44-byte RIFF/WAVE header.
 */
export function createWavBuffer(
  pcmData: Buffer,
  sampleRate = 24000,
  numChannels = 1,
  bitsPerSample = 16
): Buffer {
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const byteRate = sampleRate * blockAlign;
  const header = Buffer.alloc(44);

  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(36 + pcmData.length, 4);
  header.write('WAVE', 8, 'ascii');
  header.write('fmt ', 12, 'ascii');
  header.writeUInt32LE(16, 16); // PCM fmt chunk size
  header.writeUInt16LE(1, 20); // AudioFormat = 1 (PCM)
  header.writeUInt16LE(numChannels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36, 'ascii');
  header.writeUInt32LE(pcmData.length, 40);

  return Buffer.concat([header, pcmData]);
}

/**
 * Verifies that a buffer is a genuinely encoded MP3 stream (ID3v2 tag or valid MPEG sync frame).
 */
export function verifyMp3Buffer(buffer: Buffer): {
  valid: boolean;
  headerType?: 'ID3v2' | 'MPEG-Frame';
  bytes: number;
  error?: string;
} {
  if (buffer.length < 128) {
    return { valid: false, bytes: buffer.length, error: 'Arquivo MP3 muito pequeno ou vazio.' };
  }

  // Must NOT be a renamed WAV file
  if (buffer.toString('ascii', 0, 4) === 'RIFF') {
    return {
      valid: false,
      bytes: buffer.length,
      error: 'Detectado cabeçalho RIFF/WAV em arquivo rotulado como MP3.',
    };
  }

  if (buffer.toString('ascii', 0, 3) === 'ID3') {
    return { valid: true, headerType: 'ID3v2', bytes: buffer.length };
  }

  // Check for MPEG audio frame sync word (11 set bits: 0xFF followed by 0xE0 mask)
  if (buffer[0] === 0xff && (buffer[1] & 0xe0) === 0xe0) {
    return { valid: true, headerType: 'MPEG-Frame', bytes: buffer.length };
  }

  return {
    valid: false,
    bytes: buffer.length,
    error: 'Cabeçalho MP3 (ID3 ou sync frame MPEG) não encontrado.',
  };
}

let ffmpegChecked: boolean | null = null;

export async function isFfmpegAvailable(): Promise<boolean> {
  if (ffmpegChecked !== null) return ffmpegChecked;
  try {
    await execFileAsync('ffmpeg', ['-version'], { timeout: 5000 });
    ffmpegChecked = true;
  } catch {
    ffmpegChecked = false;
  }
  return ffmpegChecked;
}

/**
 * Normalizes any WAV/MP3 audio buffer into canonical 24kHz mono 16-bit signed linear PCM WAV
 * using ffmpeg (argument array, no shell interpolation).
 */
export async function normalizeToStudioWav(inputBuffer: Buffer, inputExt = 'wav'): Promise<Buffer> {
  if (inputExt === 'wav') {
    const check = verifyWavBuffer(inputBuffer);
    if (
      check.valid &&
      check.metadata &&
      check.metadata.sampleRate === 24000 &&
      check.metadata.numChannels === 1 &&
      check.metadata.bitsPerSample === 16
    ) {
      return inputBuffer;
    }
  }

  const tmpId = crypto.randomBytes(10).toString('hex');
  const tmpDir = os.tmpdir();
  const safeExt = inputExt.replace(/[^a-z0-9]/gi, '') || 'wav';
  const inPath = path.join(tmpDir, `bvs-in-${tmpId}.${safeExt}`);
  const outPath = path.join(tmpDir, `bvs-norm-${tmpId}.wav`);

  try {
    await fs.writeFile(inPath, inputBuffer);
    await execFileAsync(
      'ffmpeg',
      [
        '-y',
        '-hide_banner',
        '-loglevel',
        'error',
        '-i',
        inPath,
        '-acodec',
        'pcm_s16le',
        '-ar',
        '24000',
        '-ac',
        '1',
        outPath,
      ],
      { timeout: 30000 }
    );
    return await fs.readFile(outPath);
  } finally {
    await fs.rm(inPath, { force: true }).catch(() => {});
    await fs.rm(outPath, { force: true }).catch(() => {});
  }
}

/**
 * Performs real broadcast-grade MP3 transcoding using ffmpeg + libmp3lame (192kbps CBR).
 * Never renames a WAV file.
 */
export async function encodeWavToMp3(wavBuffer: Buffer, bitrateKbps = 192): Promise<Buffer> {
  const wavCheck = verifyWavBuffer(wavBuffer);
  if (!wavCheck.valid) {
    throw new Error(`Entrada WAV inválida para codificação MP3: ${wavCheck.error}`);
  }

  const available = await isFfmpegAvailable();
  if (!available) {
    throw new Error('Codificador ffmpeg não está disponível no ambiente do servidor.');
  }

  const tmpId = crypto.randomBytes(10).toString('hex');
  const tmpDir = os.tmpdir();
  const inPath = path.join(tmpDir, `bvs-wav-${tmpId}.wav`);
  const outPath = path.join(tmpDir, `bvs-mp3-${tmpId}.mp3`);

  try {
    await fs.writeFile(inPath, wavBuffer);
    await execFileAsync(
      'ffmpeg',
      [
        '-y',
        '-hide_banner',
        '-loglevel',
        'error',
        '-i',
        inPath,
        '-codec:a',
        'libmp3lame',
        '-b:a',
        `${bitrateKbps}k`,
        '-ar',
        String(wavCheck.metadata?.sampleRate || 24000),
        '-ac',
        String(wavCheck.metadata?.numChannels || 1),
        '-write_xing',
        '1',
        outPath,
      ],
      { timeout: 60000 }
    );

    const mp3Buffer = await fs.readFile(outPath);
    const mp3Check = verifyMp3Buffer(mp3Buffer);
    if (!mp3Check.valid) {
      throw new Error(`Falha na verificação do arquivo MP3 codificado: ${mp3Check.error}`);
    }
    return mp3Buffer;
  } finally {
    await fs.rm(inPath, { force: true }).catch(() => {});
    await fs.rm(outPath, { force: true }).catch(() => {});
  }
}

/**
 * Seamlessly stitches multiple WAV PCM chunks into one continuous WAV master
 * with configurable silence padding between blocks.
 */
export async function stitchWavBuffers(
  wavBuffers: Buffer[],
  silenceGapMs = 220
): Promise<{ buffer: Buffer; durationSec: number; sampleRate: number }> {
  if (wavBuffers.length === 0) {
    throw new Error('Nenhum bloco de áudio fornecido para concatenação.');
  }

  if (wavBuffers.length === 1) {
    const normalized = await normalizeToStudioWav(wavBuffers[0], 'wav');
    const meta = parseWavBuffer(normalized);
    return {
      buffer: normalized,
      durationSec: meta.durationSec,
      sampleRate: meta.sampleRate,
    };
  }

  const targetSampleRate = 24000;
  const targetChannels = 1;
  const bitsPerSample = 16;
  const bytesPerSample = bitsPerSample / 8;

  const clampedGapMs = Math.max(0, Math.min(2000, Math.round(silenceGapMs)));
  const silenceSamples = Math.round((targetSampleRate * clampedGapMs) / 1000);
  const silenceBuffer = Buffer.alloc(silenceSamples * targetChannels * bytesPerSample);

  const pcmSegments: Buffer[] = [];

  for (let i = 0; i < wavBuffers.length; i++) {
    const normalized = await normalizeToStudioWav(wavBuffers[i], 'wav');
    const { pcm } = extractPcmFromWav(normalized);
    pcmSegments.push(pcm);
    if (i < wavBuffers.length - 1 && silenceBuffer.length > 0) {
      pcmSegments.push(silenceBuffer);
    }
  }

  const combinedPcm = Buffer.concat(pcmSegments);
  const mergedWav = createWavBuffer(combinedPcm, targetSampleRate, targetChannels, bitsPerSample);
  const meta = parseWavBuffer(mergedWav);

  return {
    buffer: mergedWav,
    durationSec: meta.durationSec,
    sampleRate: meta.sampleRate,
  };
}

/**
 * Builds a real ZIP archive containing every individual audio block plus a manifest.json.
 */
export async function createBlocksZipArchive(params: {
  projectTitle: string;
  format: 'wav' | 'mp3';
  manifest: Record<string, unknown>;
  blocks: Array<{ filename: string; buffer: Buffer }>;
}): Promise<Buffer> {
  const zip = new JSZip();
  zip.file('manifest.json', JSON.stringify(params.manifest, null, 2));

  for (const block of params.blocks) {
    zip.file(block.filename, block.buffer);
  }

  return await zip.generateAsync({
    type: 'nodebuffer',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });
}
