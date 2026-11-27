export type TtsEngineId = 'gemini' | 'google-cloud';

export type GeminiTtsModelId = 'gemini-3.8-flash-tts' | 'gemini-3.8-flash-lite-tts';

export type VoiceGender = 'FEMALE' | 'MALE' | 'NEUTRAL';

export type RegionalAccentId =
  | 'carioca'
  | 'paulista'
  | 'mineiro'
  | 'gaucho'
  | 'baiano'
  | 'pernambucano'
  | 'paranaense'
  | 'centro-oeste'
  | 'neutro-brasileiro';

export type EmotionId =
  | 'neutro-profissional'
  | 'acolhedor'
  | 'entusiasmado'
  | 'sereno'
  | 'dramatico'
  | 'jornalistico'
  | 'conversacional';

export type PacingId = 'pausado' | 'moderado' | 'natural' | 'dinamico';

export type PauseStyleId = 'sutil' | 'narrativo' | 'teatral';

export type SpeakerMode = 'single' | 'multi';

export type ExportAudioFormat = 'wav' | 'mp3';

export interface RegionalAccentProfile {
  id: RegionalAccentId;
  name: string;
  region: string;
  shortDescription: string;
  phoneticTraits: string[];
  prosodyGuidance: string;
  synthesisDirective: string;
  antiCaricatureGuard: string;
  sampleSentence: string;
}

export interface StudioVoice {
  id: string;
  name: string;
  engine: TtsEngineId;
  model: string;
  tier: string;
  gender: VoiceGender;
  languageCodes: string[];
  characteristics: string[];
  description: string;
  naturalSampleRateHertz?: number;
  supportsMultiSpeaker?: boolean;
  supportsAccentDirection?: boolean;
}

export interface DirectionSettings {
  accentId: RegionalAccentId;
  emotionId: EmotionId;
  pacingId: PacingId;
  pauseStyleId: PauseStyleId;
  actingNotes: string;
  emphasisInstructions: string;
  speakingRate: number; // 0.75 - 1.35 (used natively by Cloud TTS & mapped into direction for Gemini)
  silenceGapMs: number; // 0 - 800ms between stitched chunks
}

export interface MultiSpeakerConfig {
  speakerAName: string;
  speakerAVoiceId: string;
  speakerAAccentId: RegionalAccentId;
  speakerAStyle: string;
  speakerBName: string;
  speakerBVoiceId: string;
  speakerBAccentId: RegionalAccentId;
  speakerBStyle: string;
}

export interface TextChunk {
  index: number; // 0-based
  order: number; // 1-based display order
  text: string;
  charCount: number;
  byteCount: number;
  paragraphStart: boolean;
  estimatedDurationSec: number;
}

export interface ChunkGenerationRecord {
  index: number;
  order: number;
  text: string;
  charCount: number;
  byteCount: number;
  fileId: string;
  durationSec: number;
  sampleRateHz: number;
  wavBytes: number;
  engine: TtsEngineId;
  model: string;
  voiceId: string;
  voiceName: string;
  accentId: RegionalAccentId;
  generatedAt: string;
  synthesisInstruction: string;
}

export interface QualityMetrics {
  naturalness: number; // 1-5
  clarity: number; // 1-5
  fidelityToText: number; // 1-5
  regionalAccuracy: number; // 1-5
  fluency: number; // 1-5
  interpretation: number; // 1-5
}

export type ValidationStatus = 'pending_human_review' | 'human_evaluated';

export interface QualityEvaluation {
  status: ValidationStatus;
  reviewerName: string;
  evaluatedAt: string;
  metrics: QualityMetrics;
  averageScore: number;
  notes: string;
  approvedForProduction: boolean;
}

export interface StudioProjectRecord {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  scriptText: string;
  speakerMode: SpeakerMode;
  engine: TtsEngineId;
  model: string;
  voiceId: string;
  voiceName: string;
  voiceGender: VoiceGender;
  direction: DirectionSettings;
  multiSpeaker?: MultiSpeakerConfig;
  chunks: ChunkGenerationRecord[];
  mergedFileId: string;
  mergedDurationSec: number;
  mergedWavBytes: number;
  sampleRateHz: number;
  evaluation: QualityEvaluation | null;
}

export interface AccentLabSample {
  accentId: RegionalAccentId;
  accentName: string;
  region: string;
  engine: TtsEngineId;
  model: string;
  voiceId: string;
  voiceName: string;
  voiceGender: VoiceGender;
  fileId: string;
  durationSec: number;
  sampleRateHz: number;
  wavBytes: number;
  synthesisInstruction: string;
  generatedAt: string;
}

export interface AccentLabComparison {
  id: string;
  createdAt: string;
  sentence: string;
  gender: VoiceGender;
  engine: TtsEngineId;
  model: string;
  voiceId: string;
  voiceName: string;
  samples: AccentLabSample[];
}

export interface EngineConfigStatus {
  geminiConfigured: boolean;
  googleCloudTtsConfigured: boolean;
  ffmpegAvailable: boolean;
  referenceAudioAvailable: boolean;
  referenceAudioUrl: string;
  referenceAudioName: string;
  storageMode: 'local-studio-store';
  firebaseConfigured: boolean;
  defaultGeminiModel: GeminiTtsModelId;
  availableGeminiModels: Array<{
    id: GeminiTtsModelId;
    label: string;
    description: string;
    supportsMultiSpeaker: boolean;
  }>;
}

export interface GoogleCloudVoicesResponse {
  configured: boolean;
  totalCount: number;
  voices: StudioVoice[];
  tiers: Record<string, number>;
  error?: string;
  setupInstructions?: string[];
}

export interface DiagnosticTestResult {
  testId: string;
  name: string;
  status: 'passed' | 'failed' | 'needs_config';
  durationMs: number;
  summary: string;
  details: Record<string, string | number | boolean>;
  audioUrl?: string;
  mp3Url?: string;
}
