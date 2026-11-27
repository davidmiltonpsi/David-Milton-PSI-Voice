import {
  DEFAULT_DIRECTION,
  GEMINI_OFFICIAL_VOICES,
  getAccentProfile,
  getGeminiVoice,
} from '../src/shared/accentEngine';
import { ACCENT_LAB_MAX_CHARS, chunkLongText, summarizeChunks } from '../src/shared/textChunker';
import type {
  AccentLabComparison,
  AccentLabSample,
  ChunkGenerationRecord,
  DiagnosticTestResult,
  DirectionSettings,
  GeminiTtsModelId,
  MultiSpeakerConfig,
  RegionalAccentId,
  SpeakerMode,
  StudioProjectRecord,
  TtsEngineId,
  VoiceGender,
} from '../src/shared/types';
import {
  synthesizeWithGeminiMultiSpeaker,
  synthesizeWithGeminiSingle,
  type SynthesisAdapterResult,
} from './adapters/geminiTtsAdapter';
import {
  discoverGoogleCloudVoices,
  synthesizeWithGoogleCloud,
} from './adapters/googleCloudTtsAdapter';
import {
  encodeWavToMp3,
  stitchWavBuffers,
  verifyMp3Buffer,
  verifyWavBuffer,
} from './audioProcessor';
import { isGeminiConfigured } from './geminiClient';
import {
  generateRecordId,
  getProjectById,
  readAudioFile,
  saveAudioFile,
  saveLabComparison,
  upsertProject,
} from './storageStore';

export interface GenerateProjectInput {
  title: string;
  scriptText: string;
  speakerMode: SpeakerMode;
  engine: TtsEngineId;
  model: string;
  voiceId: string;
  direction: DirectionSettings;
  multiSpeaker?: MultiSpeakerConfig;
}

async function synthesizeSingleBlock(params: {
  text: string;
  speakerMode: SpeakerMode;
  engine: TtsEngineId;
  model: string;
  voiceId: string;
  direction: DirectionSettings;
  multiSpeaker?: MultiSpeakerConfig;
}): Promise<SynthesisAdapterResult> {
  if (params.engine === 'google-cloud') {
    if (params.speakerMode === 'multi') {
      throw new Error(
        'O modo multi-personagem requer o motor Gemini TTS (gemini-3.8-flash-tts).'
      );
    }
    return synthesizeWithGoogleCloud({
      text: params.text,
      voiceId: params.voiceId,
      direction: params.direction,
    });
  }

  const geminiModel: GeminiTtsModelId =
    params.model === 'gemini-3.8-flash-lite-tts'
      ? 'gemini-3.8-flash-lite-tts'
      : 'gemini-3.8-flash-tts';

  if (params.speakerMode === 'multi' && params.multiSpeaker) {
    return synthesizeWithGeminiMultiSpeaker({
      text: params.text,
      model: 'gemini-3.8-flash-tts',
      direction: params.direction,
      multiSpeaker: params.multiSpeaker,
    });
  }

  return synthesizeWithGeminiSingle({
    text: params.text,
    model: geminiModel,
    voiceId: params.voiceId,
    direction: params.direction,
  });
}

async function resolveVoiceMeta(engine: TtsEngineId, voiceId: string): Promise<{
  voiceName: string;
  voiceGender: VoiceGender;
}> {
  if (engine === 'gemini') {
    const voice = getGeminiVoice(voiceId);
    return { voiceName: voice.name, voiceGender: voice.gender };
  }
  const catalog = await discoverGoogleCloudVoices(false);
  const found = catalog.voices.find((v) => v.id === voiceId);
  if (!found) {
    throw new Error(`Voz "${voiceId}" não encontrada no Google Cloud TTS.`);
  }
  return { voiceName: found.name, voiceGender: found.gender };
}

export async function generateFullStudioProject(
  input: GenerateProjectInput
): Promise<StudioProjectRecord> {
  const script = input.scriptText.trim();
  if (!script) {
    throw new Error('O roteiro não pode estar vazio.');
  }
  if (script.length > 30000) {
    throw new Error('O roteiro excede o limite de 30.000 caracteres por projeto.');
  }

  // Validate accent exists
  getAccentProfile(input.direction.accentId);

  const chunks = chunkLongText(script, input.engine, undefined, input.direction.speakingRate);
  if (chunks.length === 0) {
    throw new Error('Nenhum bloco válido encontrado no roteiro.');
  }

  const voiceMeta =
    input.speakerMode === 'multi' && input.multiSpeaker
      ? {
          voiceName: `${input.multiSpeaker.speakerAName} (${input.multiSpeaker.speakerAVoiceId}) & ${input.multiSpeaker.speakerBName} (${input.multiSpeaker.speakerBVoiceId})`,
          voiceGender: 'NEUTRAL' as VoiceGender,
        }
      : await resolveVoiceMeta(input.engine, input.voiceId);

  const generatedRecords: ChunkGenerationRecord[] = [];
  const wavBuffers: Buffer[] = [];
  let actualModel = input.model;

  for (const chunk of chunks) {
    const result = await synthesizeSingleBlock({
      text: chunk.text,
      speakerMode: input.speakerMode,
      engine: input.engine,
      model: input.model,
      voiceId: input.voiceId,
      direction: input.direction,
      multiSpeaker: input.multiSpeaker,
    });

    actualModel = result.model;
    const fileId = generateRecordId(`chk${chunk.order}`);
    await saveAudioFile(fileId, 'wav', result.wavBuffer);
    wavBuffers.push(result.wavBuffer);

    generatedRecords.push({
      index: chunk.index,
      order: chunk.order,
      text: chunk.text,
      charCount: chunk.charCount,
      byteCount: chunk.byteCount,
      fileId,
      durationSec: result.durationSec,
      sampleRateHz: result.sampleRateHz,
      wavBytes: result.wavBuffer.length,
      engine: input.engine,
      model: result.model,
      voiceId: result.voiceId,
      voiceName: result.voiceName,
      accentId: input.direction.accentId,
      generatedAt: new Date().toISOString(),
      synthesisInstruction: result.synthesisInstruction,
    });
  }

  const stitched = await stitchWavBuffers(wavBuffers, input.direction.silenceGapMs);
  const mergedFileId = generateRecordId('master');
  await saveAudioFile(mergedFileId, 'wav', stitched.buffer);

  const now = new Date().toISOString();
  const project: StudioProjectRecord = {
    id: generateRecordId('proj'),
    title: input.title.trim().slice(0, 120) || 'Produção Brasil Voice Studio',
    createdAt: now,
    updatedAt: now,
    scriptText: script,
    speakerMode: input.speakerMode,
    engine: input.engine,
    model: actualModel,
    voiceId: input.voiceId,
    voiceName: voiceMeta.voiceName,
    voiceGender: voiceMeta.voiceGender,
    direction: input.direction,
    multiSpeaker: input.speakerMode === 'multi' ? input.multiSpeaker : undefined,
    chunks: generatedRecords,
    mergedFileId,
    mergedDurationSec: stitched.durationSec,
    mergedWavBytes: stitched.buffer.length,
    sampleRateHz: stitched.sampleRate,
    // Integrity rule: never auto-validated without real human evaluation
    evaluation: null,
  };

  return upsertProject(project);
}

/**
 * Regenerates ONE specific chunk without reprocessing the rest of the script,
 * then seamlessly re-stitches the full master WAV file.
 */
export async function regenerateSingleChunk(params: {
  projectId: string;
  chunkIndex: number;
  overrideText?: string;
  overrideDirection?: DirectionSettings;
}): Promise<StudioProjectRecord> {
  const project = await getProjectById(params.projectId);
  if (!project) {
    throw new Error('Projeto não encontrado.');
  }

  const targetIdx = project.chunks.findIndex((c) => c.index === params.chunkIndex);
  if (targetIdx < 0) {
    throw new Error(`Bloco ${params.chunkIndex + 1} não encontrado no projeto.`);
  }

  const existingChunk = project.chunks[targetIdx];
  const chunkText = (params.overrideText?.trim() || existingChunk.text).trim();
  const direction = params.overrideDirection ?? project.direction;

  const result = await synthesizeSingleBlock({
    text: chunkText,
    speakerMode: project.speakerMode,
    engine: project.engine,
    model: project.model,
    voiceId: project.voiceId,
    direction,
    multiSpeaker: project.multiSpeaker,
  });

  const newChunkFileId = generateRecordId(`chk${existingChunk.order}`);
  await saveAudioFile(newChunkFileId, 'wav', result.wavBuffer);

  const updatedChunks = [...project.chunks];
  updatedChunks[targetIdx] = {
    ...existingChunk,
    text: chunkText,
    charCount: chunkText.length,
    byteCount: new TextEncoder().encode(chunkText).length,
    fileId: newChunkFileId,
    durationSec: result.durationSec,
    sampleRateHz: result.sampleRateHz,
    wavBytes: result.wavBuffer.length,
    accentId: direction.accentId,
    generatedAt: new Date().toISOString(),
    synthesisInstruction: result.synthesisInstruction,
  };

  // Read all chunk buffers in exact order and re-stitch master
  const orderedBuffers: Buffer[] = [];
  for (const chunk of updatedChunks) {
    const buf = await readAudioFile(chunk.fileId, 'wav');
    if (!buf) {
      throw new Error(`Áudio do bloco ${chunk.order} não encontrado no armazenamento.`);
    }
    orderedBuffers.push(buf);
  }

  const stitched = await stitchWavBuffers(orderedBuffers, direction.silenceGapMs);
  const newMergedId = generateRecordId('master');
  await saveAudioFile(newMergedId, 'wav', stitched.buffer);

  const updatedProject: StudioProjectRecord = {
    ...project,
    updatedAt: new Date().toISOString(),
    direction,
    chunks: updatedChunks,
    scriptText: updatedChunks.map((c) => c.text).join('\n\n'),
    mergedFileId: newMergedId,
    mergedDurationSec: stitched.durationSec,
    mergedWavBytes: stitched.buffer.length,
    sampleRateHz: stitched.sampleRate,
    // Reset human evaluation because audio changed
    evaluation: null,
  };

  return upsertProject(updatedProject);
}

/**
 * LABORATÓRIO DE SOTAQUES: Generates up to 4 independent audio samples
 * comparing regional accents on the exact same test sentence.
 */
export async function runAccentLabComparison(params: {
  sentence: string;
  accentIds: RegionalAccentId[];
  gender: VoiceGender;
  engine: TtsEngineId;
  model: string;
  voiceId: string;
  direction?: Partial<DirectionSettings>;
}): Promise<AccentLabComparison> {
  const sentence = params.sentence.trim();
  if (!sentence) {
    throw new Error('Informe um texto ou frase de teste para o Laboratório de Sotaques.');
  }
  if (sentence.length > ACCENT_LAB_MAX_CHARS) {
    throw new Error(
      `O texto de teste no Laboratório deve ter no máximo ${ACCENT_LAB_MAX_CHARS.toLocaleString('pt-BR')} caracteres.`
    );
  }

  const uniqueAccents = Array.from(new Set(params.accentIds)).slice(0, 4);
  if (uniqueAccents.length === 0) {
    throw new Error('Selecione entre 1 e 4 sotaques regionais para comparar.');
  }

  const voiceMeta = await resolveVoiceMeta(params.engine, params.voiceId);
  const samples: AccentLabSample[] = [];
  let actualModel = params.model;

  for (const accentId of uniqueAccents) {
    const profile = getAccentProfile(accentId);
    const mergedDirection: DirectionSettings = {
      ...DEFAULT_DIRECTION,
      ...params.direction,
      accentId,
    };

    const chunks = chunkLongText(sentence, params.engine, undefined, mergedDirection.speakingRate);
    if (chunks.length === 0) {
      throw new Error('Nenhum bloco válido encontrado no texto de teste.');
    }

    const wavBuffers: Buffer[] = [];
    let firstResult: SynthesisAdapterResult | null = null;
    let lastResult: SynthesisAdapterResult | null = null;

    for (const chunk of chunks) {
      const res = await synthesizeSingleBlock({
        text: chunk.text,
        speakerMode: 'single',
        engine: params.engine,
        model: params.model,
        voiceId: params.voiceId,
        direction: mergedDirection,
      });
      if (!firstResult) firstResult = res;
      lastResult = res;
      wavBuffers.push(res.wavBuffer);
    }

    const metaResult = lastResult!;
    actualModel = metaResult.model;

    let finalBuffer: Buffer;
    let finalDurationSec: number;
    let finalSampleRateHz: number;

    if (wavBuffers.length === 1) {
      finalBuffer = wavBuffers[0];
      finalDurationSec = metaResult.durationSec;
      finalSampleRateHz = metaResult.sampleRateHz;
    } else {
      const stitched = await stitchWavBuffers(wavBuffers, mergedDirection.silenceGapMs);
      finalBuffer = stitched.buffer;
      finalDurationSec = stitched.durationSec;
      finalSampleRateHz = stitched.sampleRate;
    }

    const fileId = generateRecordId(`lab_${accentId.replace(/[^a-z0-9]/gi, '')}`);
    await saveAudioFile(fileId, 'wav', finalBuffer);

    samples.push({
      accentId,
      accentName: profile.name,
      region: profile.region,
      engine: params.engine,
      model: metaResult.model,
      voiceId: metaResult.voiceId,
      voiceName: metaResult.voiceName,
      voiceGender: voiceMeta.voiceGender,
      fileId,
      durationSec: finalDurationSec,
      sampleRateHz: finalSampleRateHz,
      wavBytes: finalBuffer.length,
      synthesisInstruction: firstResult!.synthesisInstruction,
      generatedAt: new Date().toISOString(),
    });
  }

  const comparison: AccentLabComparison = {
    id: generateRecordId('lab'),
    createdAt: new Date().toISOString(),
    sentence,
    gender: voiceMeta.voiceGender,
    engine: params.engine,
    model: actualModel,
    voiceId: params.voiceId,
    voiceName: voiceMeta.voiceName,
    samples,
  };

  return saveLabComparison(comparison);
}

/**
 * Executes real live diagnostic verification for each of the 11 mandatory test scenarios.
 */
export async function runMandatoryDiagnosticTest(testId: string): Promise<DiagnosticTestResult> {
  const start = Date.now();
  const elapsed = () => Date.now() - start;

  const ensureGemini = (): DiagnosticTestResult | null => {
    if (!isGeminiConfigured()) {
      return {
        testId,
        name: testId,
        status: 'needs_config',
        durationMs: elapsed(),
        summary: 'GEMINI_API_KEY não configurada no servidor.',
        details: { geminiConfigured: false },
      };
    }
    return null;
  };

  try {
    switch (testId) {
      case 'male-voice': {
        const guard = ensureGemini();
        if (guard) return guard;
        const voice = GEMINI_OFFICIAL_VOICES.find((v) => v.gender === 'MALE' && v.id === 'Charon')!;
        const res = await synthesizeWithGeminiSingle({
          text: 'Teste de voz masculina em português brasileiro no Brasil Voice Studio.',
          model: 'gemini-3.8-flash-tts',
          voiceId: voice.id,
          direction: { ...DEFAULT_DIRECTION, accentId: 'neutro-brasileiro' },
        });
        const wavCheck = verifyWavBuffer(res.wavBuffer);
        const fileId = generateRecordId('test_male');
        await saveAudioFile(fileId, 'wav', res.wavBuffer);
        return {
          testId,
          name: 'Geração de Voz Masculina',
          status: wavCheck.valid ? 'passed' : 'failed',
          durationMs: elapsed(),
          summary: `Voz masculina ${res.voiceName} (${res.model}) gerou ${res.durationSec}s de WAV PCM válido (${res.sampleRateHz} Hz).`,
          details: {
            voice: res.voiceName,
            gender: 'MALE',
            model: res.model,
            durationSec: res.durationSec,
            sampleRateHz: res.sampleRateHz,
            wavBytes: res.wavBuffer.length,
          },
          audioUrl: `/api/audio/${fileId}?format=wav`,
          mp3Url: `/api/audio/${fileId}?format=mp3`,
        };
      }

      case 'female-voice': {
        const guard = ensureGemini();
        if (guard) return guard;
        const voice = GEMINI_OFFICIAL_VOICES.find((v) => v.gender === 'FEMALE' && v.id === 'Kore')!;
        const res = await synthesizeWithGeminiSingle({
          text: 'Teste de voz feminina em português brasileiro com dicção limpa e natural.',
          model: 'gemini-3.8-flash-tts',
          voiceId: voice.id,
          direction: { ...DEFAULT_DIRECTION, accentId: 'neutro-brasileiro' },
        });
        const wavCheck = verifyWavBuffer(res.wavBuffer);
        const fileId = generateRecordId('test_female');
        await saveAudioFile(fileId, 'wav', res.wavBuffer);
        return {
          testId,
          name: 'Geração de Voz Feminina',
          status: wavCheck.valid ? 'passed' : 'failed',
          durationMs: elapsed(),
          summary: `Voz feminina ${res.voiceName} (${res.model}) gerou ${res.durationSec}s de WAV PCM válido (${res.sampleRateHz} Hz).`,
          details: {
            voice: res.voiceName,
            gender: 'FEMALE',
            model: res.model,
            durationSec: res.durationSec,
            sampleRateHz: res.sampleRateHz,
            wavBytes: res.wavBuffer.length,
          },
          audioUrl: `/api/audio/${fileId}?format=wav`,
          mp3Url: `/api/audio/${fileId}?format=mp3`,
        };
      }

      case 'pt-br-verification': {
        const guard = ensureGemini();
        if (guard) return guard;
        const res = await synthesizeWithGeminiSingle({
          text: 'Verificação oficial de saída em português brasileiro, respeitando acentuação gráfica, vogais nasais como pão e coração, e cadência natural do Brasil.',
          model: 'gemini-3.8-flash-tts',
          voiceId: 'Zephyr',
          direction: { ...DEFAULT_DIRECTION, accentId: 'neutro-brasileiro' },
        });
        const wavCheck = verifyWavBuffer(res.wavBuffer);
        const fileId = generateRecordId('test_ptbr');
        await saveAudioFile(fileId, 'wav', res.wavBuffer);
        return {
          testId,
          name: 'Verificação de Saída pt-BR',
          status: wavCheck.valid ? 'passed' : 'failed',
          durationMs: elapsed(),
          summary: `Áudio pt-BR sintetizado com ${res.voiceName} (${res.model}), ${res.durationSec}s, PCM 16-bit ${res.sampleRateHz} Hz.`,
          details: {
            language: 'pt-BR',
            model: res.model,
            voice: res.voiceName,
            durationSec: res.durationSec,
            validRiffPcm: wavCheck.valid,
          },
          audioUrl: `/api/audio/${fileId}?format=wav`,
          mp3Url: `/api/audio/${fileId}?format=mp3`,
        };
      }

      case 'accent-carioca':
      case 'accent-mineiro':
      case 'accent-paulista':
      case 'accent-gaucho': {
        const guard = ensureGemini();
        if (guard) return guard;
        const accentMap: Record<string, RegionalAccentId> = {
          'accent-carioca': 'carioca',
          'accent-mineiro': 'mineiro',
          'accent-paulista': 'paulista',
          'accent-gaucho': 'gaucho',
        };
        const accentId = accentMap[testId];
        const profile = getAccentProfile(accentId);
        const res = await synthesizeWithGeminiSingle({
          text: profile.sampleSentence,
          model: 'gemini-3.8-flash-tts',
          voiceId: accentId === 'carioca' || accentId === 'paulista' ? 'Kore' : 'Puck',
          direction: { ...DEFAULT_DIRECTION, accentId },
        });
        const wavCheck = verifyWavBuffer(res.wavBuffer);
        const fileId = generateRecordId(`test_${accentId}`);
        await saveAudioFile(fileId, 'wav', res.wavBuffer);
        return {
          testId,
          name: `Perfil Regional ${profile.name} (${profile.region})`,
          status: wavCheck.valid ? 'passed' : 'failed',
          durationMs: elapsed(),
          summary: `Amostra ${profile.name} gerada com ${res.voiceName} (${res.model}) em ${res.durationSec}s. Aguarda avaliação humana para validação qualitativa.`,
          details: {
            accent: profile.name,
            region: profile.region,
            model: res.model,
            voice: res.voiceName,
            durationSec: res.durationSec,
            humanReviewRequired: true,
          },
          audioUrl: `/api/audio/${fileId}?format=wav`,
          mp3Url: `/api/audio/${fileId}?format=mp3`,
        };
      }

      case 'long-text-stitch': {
        const guard = ensureGemini();
        if (guard) return guard;
        // 1. Validate 10,500+ char chunking algorithm strictly
        const para =
          'A engenharia de síntese de voz para textos extensos em português brasileiro exige divisão precisa por parágrafos e frases completas, sem jamais cortar palavras ao meio e preservando a ordem exata de leitura. ';
        const longScript = Array.from({ length: 55 }, (_, i) => `Parágrafo ${i + 1}. ${para}`).join(
          '\n\n'
        );
        const longChunks = chunkLongText(longScript, 'gemini');
        const summary = summarizeChunks(longChunks);

        // 2. Synthesize 2 real consecutive blocks and stitch them seamlessly into one WAV master
        const block1 = await synthesizeWithGeminiSingle({
          text: 'Primeiro bloco do teste de narração longa em português brasileiro, validando a emenda contínua.',
          model: 'gemini-3.8-flash-lite-tts',
          voiceId: 'Kore',
          direction: { ...DEFAULT_DIRECTION, accentId: 'neutro-brasileiro' },
        });
        const block2 = await synthesizeWithGeminiSingle({
          text: 'Segundo bloco conectado perfeitamente após pausa natural, formando uma trilha única sem cliques.',
          model: 'gemini-3.8-flash-lite-tts',
          voiceId: 'Kore',
          direction: { ...DEFAULT_DIRECTION, accentId: 'neutro-brasileiro' },
        });

        const stitched = await stitchWavBuffers([block1.wavBuffer, block2.wavBuffer], 240);
        const wavCheck = verifyWavBuffer(stitched.buffer);
        const fileId = generateRecordId('test_stitch');
        await saveAudioFile(fileId, 'wav', stitched.buffer);

        const passed =
          longScript.length >= 10000 &&
          longChunks.every((c) => c.charCount <= 1600 && c.byteCount <= 2400) &&
          wavCheck.valid &&
          stitched.durationSec >= Number((block1.durationSec + block2.durationSec).toFixed(1));

        return {
          testId,
          name: 'Fragmentação de Texto Longo (10.000+ chars) e Emenda de Áudio',
          status: passed ? 'passed' : 'failed',
          durationMs: elapsed(),
          summary: `Roteiro de ${longScript.length} caracteres dividido em ${summary.chunkCount} blocos (máx ${summary.maxChunkChars} chars / ${summary.maxChunkBytes} bytes) + emenda real de 2 blocos sintetizados (${stitched.durationSec}s).`,
          details: {
            testedScriptChars: longScript.length,
            chunkCount: summary.chunkCount,
            maxChunkChars: summary.maxChunkChars,
            maxChunkBytes: summary.maxChunkBytes,
            stitchedDurationSec: stitched.durationSec,
            stitchedWavBytes: stitched.buffer.length,
          },
          audioUrl: `/api/audio/${fileId}?format=wav`,
          mp3Url: `/api/audio/${fileId}?format=mp3`,
        };
      }

      case 'wav-export': {
        const guard = ensureGemini();
        if (guard) return guard;
        const res = await synthesizeWithGeminiSingle({
          text: 'Verificação binária de exportação WAV PCM linear de dezesseis bits.',
          model: 'gemini-3.8-flash-lite-tts',
          voiceId: 'Orus',
          direction: DEFAULT_DIRECTION,
        });
        const check = verifyWavBuffer(res.wavBuffer);
        const fileId = generateRecordId('test_wav');
        await saveAudioFile(fileId, 'wav', res.wavBuffer);
        return {
          testId,
          name: 'Exportação e Verificação Binária WAV PCM',
          status: check.valid ? 'passed' : 'failed',
          durationMs: elapsed(),
          summary: check.valid && check.metadata
            ? `Cabeçalho RIFF/WAVE PCM verificado: ${check.metadata.sampleRate} Hz, ${check.metadata.bitsPerSample}-bit, ${check.metadata.numChannels} canal, ${res.wavBuffer.length} bytes.`
            : check.error || 'Falha na validação WAV.',
          details: {
            validRiffPcm: check.valid,
            audioFormat: check.metadata?.audioFormat ?? 0,
            sampleRate: check.metadata?.sampleRate ?? 0,
            bitsPerSample: check.metadata?.bitsPerSample ?? 0,
            channels: check.metadata?.numChannels ?? 0,
            bytes: res.wavBuffer.length,
          },
          audioUrl: `/api/audio/${fileId}?format=wav`,
        };
      }

      case 'mp3-export': {
        const guard = ensureGemini();
        if (guard) return guard;
        const res = await synthesizeWithGeminiSingle({
          text: 'Verificação real de transcodificação para MP3 com codificador LAME.',
          model: 'gemini-3.8-flash-lite-tts',
          voiceId: 'Kore',
          direction: DEFAULT_DIRECTION,
        });
        const mp3Buf = await encodeWavToMp3(res.wavBuffer, 192);
        const mp3Check = verifyMp3Buffer(mp3Buf);
        const fileId = generateRecordId('test_mp3');
        await saveAudioFile(fileId, 'wav', res.wavBuffer);
        await saveAudioFile(fileId, 'mp3', mp3Buf);
        return {
          testId,
          name: 'Exportação e Codificação Real MP3 (libmp3lame)',
          status: mp3Check.valid ? 'passed' : 'failed',
          durationMs: elapsed(),
          summary: mp3Check.valid
            ? `MP3 real codificado (${mp3Check.headerType}, 192 kbps): WAV ${res.wavBuffer.length} bytes → MP3 ${mp3Buf.length} bytes.`
            : mp3Check.error || 'Falha na validação MP3.',
          details: {
            validMp3Stream: mp3Check.valid,
            headerType: mp3Check.headerType ?? 'unknown',
            sourceWavBytes: res.wavBuffer.length,
            encodedMp3Bytes: mp3Buf.length,
            compressionRatio: Number((res.wavBuffer.length / Math.max(1, mp3Buf.length)).toFixed(2)),
          },
          mp3Url: `/api/audio/${fileId}?format=mp3`,
        };
      }

      case 'api-error-handling': {
        // Real error propagation test: attempt synthesis with an invalid voice ID and ensure
        // the backend rejects cleanly with structured error instead of returning fake audio.
        let caughtMessage = '';
        try {
          await synthesizeSingleBlock({
            text: 'Teste de tratamento de erro.',
            speakerMode: 'single',
            engine: 'gemini',
            model: 'gemini-3.8-flash-tts',
            voiceId: 'INVALID_NONEXISTENT_VOICE_ID',
            direction: DEFAULT_DIRECTION,
          });
        } catch (err) {
          caughtMessage = err instanceof Error ? err.message : String(err);
        }

        const passed = caughtMessage.length > 0;
        return {
          testId,
          name: 'Tratamento de Falhas e Propagação de Erros de API',
          status: passed ? 'passed' : 'failed',
          durationMs: elapsed(),
          summary: passed
            ? `Falha controlada capturada e propagada sem áudio falso: "${caughtMessage}"`
            : 'O sistema não rejeitou uma solicitação inválida.',
          details: {
            errorPropagated: passed,
            errorMessage: caughtMessage,
            noSilentFallback: true,
          },
        };
      }

      default:
        throw new Error(`Teste diagnóstico desconhecido: ${testId}`);
    }
  } catch (err) {
    return {
      testId,
      name: testId,
      status: 'failed',
      durationMs: elapsed(),
      summary: err instanceof Error ? err.message : String(err),
      details: { error: err instanceof Error ? err.message : String(err) },
    };
  }
}
