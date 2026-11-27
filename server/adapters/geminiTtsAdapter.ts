import { getGeminiClient } from '../geminiClient';
import {
  buildSynthesisStylePrompt,
  getGeminiVoice,
  parseMultiSpeakerScript,
} from '../../src/shared/accentEngine';
import type {
  DirectionSettings,
  GeminiTtsModelId,
  MultiSpeakerConfig,
} from '../../src/shared/types';
import { parseWavBuffer, createWavBuffer, verifyWavBuffer } from '../audioProcessor';

export interface GeminiSynthesizeSingleRequest {
  text: string;
  model: GeminiTtsModelId;
  voiceId: string;
  direction: DirectionSettings;
}

export interface GeminiSynthesizeMultiRequest {
  text: string;
  model: GeminiTtsModelId;
  direction: DirectionSettings;
  multiSpeaker: MultiSpeakerConfig;
}

export interface SynthesisAdapterResult {
  wavBuffer: Buffer;
  durationSec: number;
  sampleRateHz: number;
  model: string;
  voiceId: string;
  voiceName: string;
  synthesisInstruction: string;
}

async function withRetry<T>(fn: () => Promise<T>, maxAttempts = 3): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isRetryable =
        msg.includes('503') ||
        msg.includes('500') ||
        msg.includes('429') ||
        msg.includes('UNAVAILABLE') ||
        msg.includes('DEADLINE_EXCEEDED') ||
        msg.includes('fetch failed');
      if (!isRetryable || attempt === maxAttempts) {
        throw err;
      }
      const backoffMs = 450 * Math.pow(2, attempt - 1);
      await new Promise((r) => setTimeout(r, backoffMs));
    }
  }
  throw lastErr;
}

function decodeGeminiAudioPart(base64Data: string, mimeType?: string): Buffer {
  const raw = Buffer.from(base64Data, 'base64');
  // Gemini 3.8 unary TTS returns a complete 24kHz mono 16-bit WAV file.
  // If a response ever returns headerless L16 PCM, wrap it into valid RIFF WAV.
  const wavCheck = verifyWavBuffer(raw);
  if (wavCheck.valid) {
    return raw;
  }
  if (mimeType && mimeType.toLowerCase().includes('l16')) {
    return createWavBuffer(raw, 24000, 1, 16);
  }
  // If raw bytes do not start with RIFF, wrap as 24kHz mono 16-bit PCM
  if (raw.length > 0 && raw.length % 2 === 0) {
    return createWavBuffer(raw, 24000, 1, 16);
  }
  throw new Error(`Resposta de áudio inesperada do Gemini TTS (mimeType=${mimeType ?? 'desconhecido'}).`);
}

export async function synthesizeWithGeminiSingle(
  req: GeminiSynthesizeSingleRequest
): Promise<SynthesisAdapterResult> {
  const ai = getGeminiClient();
  const voice = getGeminiVoice(req.voiceId);
  const model: GeminiTtsModelId =
    req.model === 'gemini-3.8-flash-lite-tts' ? 'gemini-3.8-flash-lite-tts' : 'gemini-3.8-flash-tts';

  const stylePrompt = buildSynthesisStylePrompt({
    voiceName: voice.name,
    voiceGender: voice.gender,
    direction: req.direction,
  });

  const response = await withRetry(() =>
    ai.models.generateContent({
      model,
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: req.text,
              speechMetadata: {
                style: stylePrompt,
              },
            } as unknown as { text: string },
          ],
        },
      ],
      config: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: {
              voiceName: voice.id,
            },
          },
        },
      },
    })
  );

  const inlinePart = response.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data)?.inlineData;
  if (!inlinePart?.data) {
    throw new Error(
      `O modelo ${model} não retornou dados de áudio para o bloco solicitado. Verifique o roteiro ou tente novamente.`
    );
  }

  const wavBuffer = decodeGeminiAudioPart(inlinePart.data, inlinePart.mimeType);
  const meta = parseWavBuffer(wavBuffer);

  return {
    wavBuffer,
    durationSec: meta.durationSec,
    sampleRateHz: meta.sampleRate,
    model,
    voiceId: voice.id,
    voiceName: voice.name,
    synthesisInstruction: stylePrompt,
  };
}

export async function synthesizeWithGeminiMultiSpeaker(
  req: GeminiSynthesizeMultiRequest
): Promise<SynthesisAdapterResult> {
  const ai = getGeminiClient();
  // Multi-speaker screenplay direction requires gemini-3.8-flash-tts
  const model: GeminiTtsModelId = 'gemini-3.8-flash-tts';

  const voiceA = getGeminiVoice(req.multiSpeaker.speakerAVoiceId);
  const voiceB = getGeminiVoice(req.multiSpeaker.speakerBVoiceId);
  const speakerAName = req.multiSpeaker.speakerAName.trim() || 'Locutor A';
  const speakerBName = req.multiSpeaker.speakerBName.trim() || 'Locutor B';

  const turns = parseMultiSpeakerScript(req.text, req.multiSpeaker, req.direction);
  if (turns.length === 0) {
    throw new Error('Roteiro multi-personagem vazio.');
  }

  const parts = turns.map((turn) => ({
    text: turn.text,
    speechMetadata: {
      speaker: turn.speaker,
      style: turn.stylePrompt,
    },
  })) as unknown as Array<{ text: string }>;

  const response = await withRetry(() =>
    ai.models.generateContent({
      model,
      contents: [
        {
          role: 'user',
          parts,
        },
      ],
      config: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          multiSpeakerVoiceConfig: {
            speakerVoiceConfigs: [
              {
                speaker: speakerAName,
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName: voiceA.id },
                },
              },
              {
                speaker: speakerBName,
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName: voiceB.id },
                },
              },
            ],
          },
        },
      },
    })
  );

  const inlinePart = response.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data)?.inlineData;
  if (!inlinePart?.data) {
    throw new Error(
      `O modelo ${model} não retornou áudio para a cena multi-personagem.`
    );
  }

  const wavBuffer = decodeGeminiAudioPart(inlinePart.data, inlinePart.mimeType);
  const meta = parseWavBuffer(wavBuffer);

  return {
    wavBuffer,
    durationSec: meta.durationSec,
    sampleRateHz: meta.sampleRate,
    model,
    voiceId: `${voiceA.id}+${voiceB.id}`,
    voiceName: `${speakerAName} (${voiceA.name}) & ${speakerBName} (${voiceB.name})`,
    synthesisInstruction: `Multi-speaker (${speakerAName}: ${req.multiSpeaker.speakerAAccentId} / ${speakerBName}: ${req.multiSpeaker.speakerBAccentId})`,
  };
}

/**
 * Transcribes a pre-recorded pt-BR audio file using gemini-3.5-transcribe.
 */
export async function transcribeAudioBuffer(
  audioBuffer: Buffer,
  mimeType = 'audio/mp3'
): Promise<string> {
  const ai = getGeminiClient();
  const base64Audio = audioBuffer.toString('base64');

  const response = await withRetry(() =>
    ai.models.generateContent({
      model: 'gemini-3.5-transcribe',
      contents: {
        parts: [
          {
            inlineData: {
              mimeType,
              data: base64Audio,
            },
          },
          {
            text: 'Transcreva exatamente este áudio em português brasileiro (pt-BR), mantendo pontuação natural e fidelidade integral ao que foi falado. Retorne apenas a transcrição limpa.',
          },
        ],
      },
    })
  );

  const text = response.text?.trim();
  if (!text) {
    throw new Error('Não foi possível extrair transcrição do áudio enviado.');
  }
  return text;
}
