import type {
  DirectionSettings,
  GoogleCloudVoicesResponse,
  StudioVoice,
  VoiceGender,
} from '../../src/shared/types';
import { getAccentProfile } from '../../src/shared/accentEngine';
import { normalizeToStudioWav, parseWavBuffer } from '../audioProcessor';
import type { SynthesisAdapterResult } from './geminiTtsAdapter';

const CLOUD_TTS_BASE = 'https://texttospeech.googleapis.com/v1';

interface RawGoogleCloudVoice {
  languageCodes?: string[];
  name?: string;
  ssmlGender?: 'MALE' | 'FEMALE' | 'NEUTRAL' | 'SSML_VOICE_GENDER_UNSPECIFIED';
  naturalSampleRateHertz?: number;
}

export function isGoogleCloudTtsConfigured(): boolean {
  const apiKey = process.env.GOOGLE_CLOUD_TTS_API_KEY?.trim();
  const token = process.env.GOOGLE_CLOUD_TTS_ACCESS_TOKEN?.trim();
  return Boolean((apiKey && apiKey.length > 5) || (token && token.length > 10));
}

function buildCloudTtsAuth(endpointPath: string): { url: string; headers: Record<string, string> } {
  const apiKey = process.env.GOOGLE_CLOUD_TTS_API_KEY?.trim();
  const accessToken = process.env.GOOGLE_CLOUD_TTS_ACCESS_TOKEN?.trim();

  if (accessToken) {
    return {
      url: `${CLOUD_TTS_BASE}${endpointPath}`,
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
    };
  }

  if (apiKey) {
    const sep = endpointPath.includes('?') ? '&' : '?';
    return {
      url: `${CLOUD_TTS_BASE}${endpointPath}${sep}key=${encodeURIComponent(apiKey)}`,
      headers: {
        'Content-Type': 'application/json',
      },
    };
  }

  throw new Error(
    'Google Cloud Text-to-Speech não configurado. Defina GOOGLE_CLOUD_TTS_API_KEY ou GOOGLE_CLOUD_TTS_ACCESS_TOKEN nas variáveis de ambiente do servidor.'
  );
}

export function classifyCloudTtsTier(voiceName: string): {
  tier: string;
  priority: number;
  characteristics: string[];
} {
  const upper = voiceName.toUpperCase();
  if (upper.includes('CHIRP3-HD') || upper.includes('CHIRP-HD') || upper.includes('CHIRP')) {
    return {
      tier: 'Chirp 3 HD',
      priority: 1,
      characteristics: ['Alta Definição', 'Prosódia Conversacional', 'Baixa Artificialidade'],
    };
  }
  if (upper.includes('NEURAL2')) {
    return {
      tier: 'Neural2',
      priority: 2,
      characteristics: ['Neural Estúdio', 'Suporta SSML', 'Consistência em Textos Longos'],
    };
  }
  if (upper.includes('WAVENET')) {
    return {
      tier: 'WaveNet',
      priority: 3,
      characteristics: ['WaveNet Clássica', 'Suporta SSML', 'Controle de Velocidade'],
    };
  }
  if (upper.includes('STUDIO')) {
    return {
      tier: 'Studio',
      priority: 4,
      characteristics: ['Locução Editorial', 'Alta Fidelidade'],
    };
  }
  return {
    tier: 'Standard',
    priority: 5,
    characteristics: ['Padrão pt-BR'],
  };
}

function mapGender(raw?: string): VoiceGender {
  if (raw === 'MALE') return 'MALE';
  if (raw === 'FEMALE') return 'FEMALE';
  return 'NEUTRAL';
}

export const GOOGLE_CLOUD_SETUP_INSTRUCTIONS = [
  '1. Acesse o Google Cloud Console e ative a API "Cloud Text-to-Speech API" (texttospeech.googleapis.com) no seu projeto.',
  '2. Crie uma chave de API restrita à Cloud Text-to-Speech API (ou um token OAuth2 de conta de serviço com escopo cloud-platform).',
  '3. Configure a variável de ambiente GOOGLE_CLOUD_TTS_API_KEY (ou GOOGLE_CLOUD_TTS_ACCESS_TOKEN) no painel Settings > Secrets do servidor.',
  '4. Clique em "Atualizar Catálogo da API" — o estúdio consultará dinamicamente as vozes reais pt-BR (Chirp 3 HD, Neural2 e WaveNet) sem dados simulados.',
];

let cachedVoices: { fetchedAt: number; payload: GoogleCloudVoicesResponse } | null = null;
const CACHE_TTL_MS = 5 * 60 * 1000;

/**
 * Dynamically queries the Official Google Cloud Text-to-Speech API for live pt-BR voices.
 * Strictly NEVER invents or displays unavailable/mock voices when unconfigured.
 */
export async function discoverGoogleCloudVoices(forceRefresh = false): Promise<GoogleCloudVoicesResponse> {
  if (!isGoogleCloudTtsConfigured()) {
    return {
      configured: false,
      totalCount: 0,
      voices: [],
      tiers: {},
      error:
        'GOOGLE_CLOUD_TTS_API_KEY não está configurada no servidor. Nenhuma voz simulada é exibida.',
      setupInstructions: GOOGLE_CLOUD_SETUP_INSTRUCTIONS,
    };
  }

  if (!forceRefresh && cachedVoices && Date.now() - cachedVoices.fetchedAt < CACHE_TTL_MS) {
    return cachedVoices.payload;
  }

  const { url, headers } = buildCloudTtsAuth('/voices?languageCode=pt-BR');
  const res = await fetch(url, { method: 'GET', headers });

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    let message = `Erro ${res.status} ao consultar Google Cloud Text-to-Speech API.`;
    try {
      const parsed = JSON.parse(body);
      if (parsed?.error?.message) {
        message = `Google Cloud TTS (${res.status}): ${parsed.error.message}`;
      }
    } catch {
      if (body) message += ` ${body.slice(0, 200)}`;
    }
    return {
      configured: true,
      totalCount: 0,
      voices: [],
      tiers: {},
      error: message,
      setupInstructions: GOOGLE_CLOUD_SETUP_INSTRUCTIONS,
    };
  }

  const data = (await res.json()) as { voices?: RawGoogleCloudVoice[] };
  const rawVoices = Array.isArray(data.voices) ? data.voices : [];

  const ptBrVoices = rawVoices
    .filter((v) => v.name && (v.languageCodes?.includes('pt-BR') || v.name.startsWith('pt-BR-')))
    .map((v) => {
      const name = v.name as string;
      const { tier, priority, characteristics } = classifyCloudTtsTier(name);
      const gender = mapGender(v.ssmlGender);
      const voice: StudioVoice & { _priority: number } = {
        id: name,
        name,
        engine: 'google-cloud',
        model: tier,
        tier,
        gender,
        languageCodes: v.languageCodes ?? ['pt-BR'],
        characteristics,
        description: `Voz oficial Google Cloud ${tier} (${gender === 'FEMALE' ? 'Feminina' : gender === 'MALE' ? 'Masculina' : 'Neutra'}) · ${v.naturalSampleRateHertz ?? 24000} Hz`,
        naturalSampleRateHertz: v.naturalSampleRateHertz ?? 24000,
        supportsMultiSpeaker: false,
        supportsAccentDirection: false,
        _priority: priority,
      };
      return voice;
    })
    .sort((a, b) => {
      if (a._priority !== b._priority) return a._priority - b._priority;
      return a.name.localeCompare(b.name);
    });

  const tiers: Record<string, number> = {};
  const cleanVoices: StudioVoice[] = ptBrVoices.map(({ _priority, ...voice }) => {
    void _priority;
    tiers[voice.tier] = (tiers[voice.tier] || 0) + 1;
    return voice;
  });

  const payload: GoogleCloudVoicesResponse = {
    configured: true,
    totalCount: cleanVoices.length,
    voices: cleanVoices,
    tiers,
  };

  cachedVoices = { fetchedAt: Date.now(), payload };
  return payload;
}

function escapeSsml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function buildSsmlInput(text: string, pauseStyleId: DirectionSettings['pauseStyleId']): string {
  const breakMs = pauseStyleId === 'teatral' ? 520 : pauseStyleId === 'narrativo' ? 320 : 180;
  const paragraphs = text
    .split(/\n\s*\n+/)
    .map((p) => p.trim())
    .filter(Boolean);
  const body = paragraphs
    .map((p) => `<p>${escapeSsml(p)}</p>`)
    .join(`<break time="${breakMs}ms"/>`);
  return `<speak>${body}</speak>`;
}

export async function synthesizeWithGoogleCloud(params: {
  text: string;
  voiceId: string;
  direction: DirectionSettings;
}): Promise<SynthesisAdapterResult> {
  if (!isGoogleCloudTtsConfigured()) {
    throw new Error(
      'Google Cloud Text-to-Speech API não configurada. Defina GOOGLE_CLOUD_TTS_API_KEY no servidor para sintetizar com Chirp 3 HD, Neural2 ou WaveNet.'
    );
  }

  // Validate voice exists in live discovery catalog
  const catalog = await discoverGoogleCloudVoices(false);
  const voiceObj = catalog.voices.find((v) => v.id === params.voiceId);
  if (!voiceObj) {
    throw new Error(
      `A voz "${params.voiceId}" não está disponível no catálogo ativo do Google Cloud TTS pt-BR.`
    );
  }

  const { tier } = classifyCloudTtsTier(voiceObj.id);
  const isChirp = tier === 'Chirp 3 HD';
  const accent = getAccentProfile(params.direction.accentId);

  const { url, headers } = buildCloudTtsAuth('/text:synthesize');

  // Chirp 3 HD voices use plain text input; Neural2 and WaveNet support SSML pauses & speakingRate
  const input = isChirp
    ? { text: params.text }
    : { ssml: buildSsmlInput(params.text, params.direction.pauseStyleId) };

  const audioConfig: Record<string, unknown> = {
    audioEncoding: 'LINEAR16',
    sampleRateHertz: 24000,
  };

  if (!isChirp) {
    audioConfig.speakingRate = Math.max(0.5, Math.min(2.0, params.direction.speakingRate || 1.0));
  }

  const response = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      input,
      voice: {
        languageCode: 'pt-BR',
        name: voiceObj.id,
      },
      audioConfig,
    }),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    let msg = `Google Cloud TTS retornou erro HTTP ${response.status}.`;
    try {
      const parsed = JSON.parse(errText);
      if (parsed?.error?.message) {
        msg = `Google Cloud TTS (${response.status}): ${parsed.error.message}`;
      }
    } catch {
      if (errText) msg += ` ${errText.slice(0, 200)}`;
    }
    throw new Error(msg);
  }

  const json = (await response.json()) as { audioContent?: string };
  if (!json.audioContent) {
    throw new Error('Google Cloud TTS não retornou audioContent na resposta.');
  }

  const rawBuffer = Buffer.from(json.audioContent, 'base64');
  const wavBuffer = await normalizeToStudioWav(rawBuffer, 'wav');
  const meta = parseWavBuffer(wavBuffer);

  return {
    wavBuffer,
    durationSec: meta.durationSec,
    sampleRateHz: meta.sampleRate,
    model: `Google Cloud ${tier}`,
    voiceId: voiceObj.id,
    voiceName: voiceObj.name,
    synthesisInstruction: isChirp
      ? `Google Cloud ${tier} (${voiceObj.id}) · pt-BR nativo (perfil de referência: ${accent.name})`
      : `Google Cloud ${tier} (${voiceObj.id}) · SSML pausas=${params.direction.pauseStyleId}, rate=${params.direction.speakingRate}x (perfil de referência: ${accent.name})`,
  };
}
