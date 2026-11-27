import type {
  AccentLabComparison,
  DiagnosticTestResult,
  DirectionSettings,
  EngineConfigStatus,
  GoogleCloudVoicesResponse,
  MultiSpeakerConfig,
  QualityMetrics,
  RegionalAccentId,
  SpeakerMode,
  StudioProjectRecord,
  TextChunk,
  TtsEngineId,
  VoiceGender,
} from '../shared/types';

async function apiFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });

  const text = await res.text();
  let json: Record<string, unknown> = {};
  if (text) {
    try {
      json = JSON.parse(text) as Record<string, unknown>;
    } catch {
      if (!res.ok) {
        throw new Error(`Erro HTTP ${res.status}: ${text.slice(0, 180)}`);
      }
    }
  }

  if (!res.ok) {
    const errMsg =
      typeof json.error === 'string'
        ? json.error
        : `Falha na requisição (${res.status}).`;
    throw new Error(errMsg);
  }

  return json as unknown as T;
}

export function fetchConfigStatus(): Promise<EngineConfigStatus> {
  return apiFetch<EngineConfigStatus>('/api/config/status');
}

export function fetchGoogleCloudVoices(refresh = false): Promise<GoogleCloudVoicesResponse> {
  return apiFetch<GoogleCloudVoicesResponse>(
    `/api/voices/google-cloud${refresh ? '?refresh=1' : ''}`
  );
}

export function transcribeReferenceAudio(): Promise<{
  filename: string;
  model: string;
  transcript: string;
}> {
  return apiFetch('/api/transcribe/reference', { method: 'POST' });
}

export function previewTextChunks(params: {
  text: string;
  engine: TtsEngineId;
  speakingRate: number;
}): Promise<{
  chunks: TextChunk[];
  summary: {
    chunkCount: number;
    totalChars: number;
    totalBytes: number;
    totalEstimatedDurationSec: number;
    maxChunkChars: number;
    maxChunkBytes: number;
  };
}> {
  return apiFetch('/api/chunk-preview', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export function generateStudioProject(params: {
  title: string;
  scriptText: string;
  speakerMode: SpeakerMode;
  engine: TtsEngineId;
  model: string;
  voiceId: string;
  direction: DirectionSettings;
  multiSpeaker?: MultiSpeakerConfig;
}): Promise<StudioProjectRecord> {
  return apiFetch<StudioProjectRecord>('/api/tts/generate', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export function regenerateProjectChunk(params: {
  projectId: string;
  chunkIndex: number;
  overrideText?: string;
  overrideDirection?: DirectionSettings;
}): Promise<StudioProjectRecord> {
  return apiFetch<StudioProjectRecord>('/api/tts/regenerate-chunk', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export function fetchProjects(): Promise<{ projects: StudioProjectRecord[] }> {
  return apiFetch('/api/projects');
}

export function deleteProjectById(projectId: string): Promise<{ deleted: boolean }> {
  return apiFetch(`/api/projects/${encodeURIComponent(projectId)}`, {
    method: 'DELETE',
  });
}

export function saveProjectEvaluation(params: {
  projectId: string;
  reviewerName: string;
  metrics: QualityMetrics;
  notes: string;
  approvedForProduction: boolean;
  humanConfirmed: boolean;
}): Promise<StudioProjectRecord> {
  return apiFetch<StudioProjectRecord>(
    `/api/projects/${encodeURIComponent(params.projectId)}/evaluation`,
    {
      method: 'POST',
      body: JSON.stringify({
        reviewerName: params.reviewerName,
        metrics: params.metrics,
        notes: params.notes,
        approvedForProduction: params.approvedForProduction,
        humanConfirmed: params.humanConfirmed,
      }),
    }
  );
}

export function fetchLabComparisons(): Promise<{ comparisons: AccentLabComparison[] }> {
  return apiFetch('/api/lab/comparisons');
}

export function runAccentComparison(params: {
  sentence: string;
  accentIds: RegionalAccentId[];
  gender: VoiceGender;
  engine: TtsEngineId;
  model: string;
  voiceId: string;
  direction?: Partial<DirectionSettings>;
}): Promise<AccentLabComparison> {
  return apiFetch<AccentLabComparison>('/api/lab/compare', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export function executeDiagnosticTest(testId: string): Promise<DiagnosticTestResult> {
  return apiFetch<DiagnosticTestResult>('/api/diagnostics/run-test', {
    method: 'POST',
    body: JSON.stringify({ testId }),
  });
}

export function getAudioUrl(
  fileId: string,
  format: 'wav' | 'mp3',
  download = false,
  name?: string
): string {
  const params = new URLSearchParams({ format });
  if (download) params.set('download', '1');
  if (name) params.set('name', name);
  return `/api/audio/${encodeURIComponent(fileId)}?${params.toString()}`;
}

export function getProjectZipUrl(projectId: string, format: 'wav' | 'mp3'): string {
  return `/api/projects/${encodeURIComponent(projectId)}/export/zip?format=${format}`;
}
