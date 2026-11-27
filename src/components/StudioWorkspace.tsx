import React, { useMemo, useState } from 'react';
import {
  Archive,
  Download,
  FileAudio,
  FileText,
  Loader2,
  Mic,
  RefreshCw,
  SlidersHorizontal,
  Users,
  Wand2,
} from 'lucide-react';
import {
  DEFAULT_DIRECTION,
  EMOTION_OPTIONS,
  GEMINI_OFFICIAL_VOICES,
  GEMINI_TTS_MODELS,
  PACING_OPTIONS,
  PAUSE_STYLE_OPTIONS,
  REGIONAL_ACCENT_PROFILES,
  STUDIO_SAMPLE_SCRIPTS,
  buildSynthesisStylePrompt,
  getAccentProfile,
} from '../shared/accentEngine';
import { chunkLongText, summarizeChunks } from '../shared/textChunker';
import type {
  DirectionSettings,
  EngineConfigStatus,
  GeminiTtsModelId,
  GoogleCloudVoicesResponse,
  MultiSpeakerConfig,
  RegionalAccentId,
  SpeakerMode,
  StudioProjectRecord,
  TtsEngineId,
} from '../shared/types';
import {
  generateStudioProject,
  getAudioUrl,
  getProjectZipUrl,
  regenerateProjectChunk,
  transcribeReferenceAudio,
} from '../lib/api';
import { AudioPlayerBar } from './AudioPlayerBar';
import { QualityPanel } from './QualityPanel';

interface StudioWorkspaceProps {
  configStatus: EngineConfigStatus | null;
  cloudVoices: GoogleCloudVoicesResponse | null;
  activeProject: StudioProjectRecord | null;
  onProjectCreated: (project: StudioProjectRecord) => void;
  onProjectUpdated: (project: StudioProjectRecord) => void;
  sessionResetKey: number;
  selectedVoicePreset?: { engine: TtsEngineId; voiceId: string; nonce: number } | null;
}

const DEFAULT_MULTI_SPEAKER: MultiSpeakerConfig = {
  speakerAName: 'Clara',
  speakerAVoiceId: 'Kore',
  speakerAAccentId: 'carioca',
  speakerAStyle: 'Apresentadora calorosa e articulada',
  speakerBName: 'Lucas',
  speakerBVoiceId: 'Puck',
  speakerBAccentId: 'mineiro',
  speakerBStyle: 'Convidado sereno e conversacional',
};

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const StudioWorkspace: React.FC<StudioWorkspaceProps> = ({
  configStatus,
  cloudVoices,
  activeProject,
  onProjectCreated,
  onProjectUpdated,
  sessionResetKey,
  selectedVoicePreset,
}) => {
  const [title, setTitle] = useState('Narração Regional pt-BR');
  const [scriptText, setScriptText] = useState(STUDIO_SAMPLE_SCRIPTS.shortNews);
  const [speakerMode, setSpeakerMode] = useState<SpeakerMode>('single');
  const [engine, setEngine] = useState<TtsEngineId>('gemini');
  const [geminiModel, setGeminiModel] = useState<GeminiTtsModelId>('gemini-3.8-flash-tts');
  const [voiceId, setVoiceId] = useState('Kore');
  const [direction, setDirection] = useState<DirectionSettings>({ ...DEFAULT_DIRECTION });
  const [multiSpeaker, setMultiSpeaker] = useState<MultiSpeakerConfig>({
    ...DEFAULT_MULTI_SPEAKER,
  });

  const [generating, setGenerating] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [regeneratingChunkIdx, setRegeneratingChunkIdx] = useState<number | null>(null);
  const [editingChunkIdx, setEditingChunkIdx] = useState<number | null>(null);
  const [editingChunkText, setEditingChunkText] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [showInstructionPreview, setShowInstructionPreview] = useState(false);
  const [showChunkPreview, setShowChunkPreview] = useState(false);

  React.useEffect(() => {
    if (selectedVoicePreset) {
      setEngine(selectedVoicePreset.engine);
      setVoiceId(selectedVoicePreset.voiceId);
      if (selectedVoicePreset.engine === 'google-cloud') {
        setSpeakerMode('single');
      }
      setStatusMsg(`Voz ${selectedVoicePreset.voiceId} selecionada no estúdio.`);
    }
  }, [selectedVoicePreset]);

  React.useEffect(() => {
    if (sessionResetKey > 0) {
      setTitle('Nova Produção pt-BR');
      setScriptText('');
      setSpeakerMode('single');
      setDirection({ ...DEFAULT_DIRECTION });
      setErrorMsg(null);
      setStatusMsg(null);
    }
  }, [sessionResetKey]);

  const engineVoices = useMemo(() => {
    if (engine === 'gemini') return GEMINI_OFFICIAL_VOICES;
    return cloudVoices?.voices ?? [];
  }, [engine, cloudVoices]);

  const activeVoice = useMemo(
    () => engineVoices.find((v) => v.id === voiceId) ?? engineVoices[0] ?? null,
    [engineVoices, voiceId]
  );

  const selectedAccent = useMemo(
    () => getAccentProfile(direction.accentId),
    [direction.accentId]
  );

  const chunkPreview = useMemo(() => {
    const chunks = chunkLongText(scriptText, engine, undefined, direction.speakingRate);
    return {
      chunks,
      summary: summarizeChunks(chunks),
    };
  }, [scriptText, engine, direction.speakingRate]);

  const synthesisPromptPreview = useMemo(() => {
    const vName = activeVoice?.name ?? voiceId;
    const vGender = activeVoice?.gender ?? 'FEMALE';
    return buildSynthesisStylePrompt({
      voiceName: vName,
      voiceGender: vGender,
      direction,
    });
  }, [activeVoice, voiceId, direction]);

  const handleEngineSwitch = (nextEngine: TtsEngineId) => {
    setEngine(nextEngine);
    setErrorMsg(null);
    if (nextEngine === 'gemini') {
      setVoiceId(GEMINI_OFFICIAL_VOICES[0].id);
    } else {
      setSpeakerMode('single');
      const firstCloud = cloudVoices?.voices[0];
      setVoiceId(firstCloud ? firstCloud.id : '');
    }
  };

  const handleSpeakerModeSwitch = (mode: SpeakerMode) => {
    setSpeakerMode(mode);
    if (mode === 'multi') {
      setEngine('gemini');
      setGeminiModel('gemini-3.8-flash-tts');
      if (!scriptText.includes(':')) {
        setScriptText(STUDIO_SAMPLE_SCRIPTS.multiSpeaker);
      }
    }
  };

  const handleTranscribeReference = async () => {
    setTranscribing(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await transcribeReferenceAudio();
      setScriptText(res.transcript);
      setTitle('Roteiro transcrito — David_186fee74');
      setStatusMsg(
        `Áudio de referência transcrito com ${res.model} (${res.transcript.length} caracteres).`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Falha ao transcrever o áudio de referência.'
      );
    } finally {
      setTranscribing(false);
    }
  };

  const handleLoadLongSample = () => {
    const base = STUDIO_SAMPLE_SCRIPTS.longFormDocumentary;
    const expanded = [
      `Capítulo 1 — Geografia Sonora do Brasil\n\n${base}`,
      `Capítulo 2 — Prosódia e Identidade Regional\n\n${base}`,
      `Capítulo 3 — Padrões de Estúdio e Fidelidade Textual\n\n${base}`,
      `Capítulo 4 — Masterização para Audiolivros e Documentários\n\n${base}`,
      `Capítulo 5 — Direção Vocal e Controle de Qualidade Humano\n\n${base}`,
    ].join('\n\n');
    setTitle('Documentário Fonético Brasileiro (10.000+ caracteres)');
    setSpeakerMode('single');
    setScriptText(expanded);
    setShowChunkPreview(true);
    setStatusMsg(
      `Roteiro longo carregado (${expanded.length.toLocaleString('pt-BR')} caracteres). Pronto para inspeção de blocos ou síntese.`
    );
  };

  const handleGenerate = async () => {
    setErrorMsg(null);
    setStatusMsg(null);

    if (!scriptText.trim()) {
      setErrorMsg('Digite ou carregue um roteiro em português brasileiro antes de gerar o áudio.');
      return;
    }

    if (engine === 'google-cloud' && (!cloudVoices?.configured || !activeVoice)) {
      setErrorMsg(
        'Google Cloud Text-to-Speech não está configurado ou não há voz disponível. Configure GOOGLE_CLOUD_TTS_API_KEY ou selecione Gemini TTS.'
      );
      return;
    }

    setGenerating(true);
    try {
      const project = await generateStudioProject({
        title: title.trim() || 'Produção Brasil Voice Studio',
        scriptText,
        speakerMode,
        engine,
        model: engine === 'gemini' ? geminiModel : activeVoice?.tier ?? 'Google Cloud TTS',
        voiceId: activeVoice?.id ?? voiceId,
        direction,
        multiSpeaker: speakerMode === 'multi' ? multiSpeaker : undefined,
      });

      onProjectCreated(project);
      setStatusMsg(
        `Produção concluída: ${project.chunks.length} ${
          project.chunks.length === 1 ? 'bloco sintetizado' : 'blocos sintetizados e emendados'
        } (${project.mergedDurationSec}s · ${project.sampleRateHz} Hz).`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao sintetizar o áudio.');
    } finally {
      setGenerating(false);
    }
  };

  const handleRegenerateChunk = async (chunkIdx: number, customText?: string) => {
    if (!activeProject) return;
    setRegeneratingChunkIdx(chunkIdx);
    setErrorMsg(null);
    setStatusMsg(null);

    try {
      const updated = await regenerateProjectChunk({
        projectId: activeProject.id,
        chunkIndex: chunkIdx,
        overrideText: customText,
        overrideDirection: direction,
      });
      onProjectUpdated(updated);
      setEditingChunkIdx(null);
      setStatusMsg(
        `Bloco ${chunkIdx + 1} regenerado isoladamente e trilha completa reemendada (${updated.mergedDurationSec}s).`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : `Erro ao regenerar o bloco ${chunkIdx + 1}.`
      );
    } finally {
      setRegeneratingChunkIdx(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Studio Context Bar */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            Estúdio de Síntese Vocal
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Direção de sotaques brasileiros (pt-BR), múltiplos personagens, fragmentação inteligente de roteiros longos e masterização real em WAV PCM e MP3.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
          {!configStatus ? (
            <span>Verificando serviços de síntese...</span>
          ) : (
            <>
              <span>
                Gemini TTS: {configStatus.geminiConfigured ? 'Ativo' : 'Requer GEMINI_API_KEY'}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Google Cloud TTS:{' '}
                {configStatus.googleCloudTtsConfigured
                  ? `${cloudVoices?.totalCount ?? 0} vozes pt-BR`
                  : 'Não configurado'}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Codificador MP3:{' '}
                {configStatus.ffmpegAvailable ? 'FFmpeg LAME 192 kbps' : 'Indisponível'}
              </span>
            </>
          )}
        </div>
      </div>

      {/* Reference Audio Attachment Bar */}
      {configStatus?.referenceAudioAvailable && (
        <div className="bg-white dark:bg-[#121821] border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 flex items-center justify-center shrink-0">
              <FileAudio className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Áudio de Referência Anexado — {configStatus.referenceAudioName}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Ouça a gravação original em pt-BR ou transcreva diretamente para o editor de roteiro via gemini-3.5-transcribe.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <audio
              controls
              preload="metadata"
              src={configStatus.referenceAudioUrl}
              aria-label="Reprodutor do áudio de referência David_186fee74.mp3"
              className="h-9 max-w-[260px]"
            />
            <button
              type="button"
              onClick={handleTranscribeReference}
              disabled={transcribing}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-teal-900 dark:text-teal-200 bg-teal-50 dark:bg-teal-950/60 hover:bg-teal-100 dark:hover:bg-teal-900/60 border border-teal-200 dark:border-teal-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60"
            >
              {transcribing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <FileText className="w-3.5 h-3.5" />
              )}
              {transcribing ? 'Transcrevendo...' : 'Transcrever para o Roteiro'}
            </button>
          </div>
        </div>
      )}

      {/* Main 2-Column Studio Workbench */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN (7 cols): Script Editor, Chunk Analysis & Master Audio */}
        <div className="lg:col-span-7 space-y-6">
          <section className="bg-white dark:bg-[#121821] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
            {/* Project Title + Speaker Mode Segmented Switch */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex-1 min-w-0">
                <label
                  htmlFor="studio-project-title"
                  className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1"
                >
                  Título do Projeto
                </label>
                <input
                  id="studio-project-title"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ex.: Documentário Sotaques do Brasil"
                  className="w-full px-3 py-2 text-sm font-medium bg-white dark:bg-[#0D131B] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>

              <div className="shrink-0">
                <span className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                  Modo de Locução
                </span>
                <div
                  className="inline-flex items-center p-1 bg-slate-100 dark:bg-[#0D131B] rounded-lg border border-slate-200 dark:border-slate-800"
                  role="group"
                  aria-label="Modo de locução"
                >
                  <button
                    type="button"
                    onClick={() => handleSpeakerModeSwitch('single')}
                    aria-pressed={speakerMode === 'single'}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      speakerMode === 'single'
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-50 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    <Mic className="w-3.5 h-3.5" />
                    Locutor Único
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSpeakerModeSwitch('multi')}
                    aria-pressed={speakerMode === 'multi'}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      speakerMode === 'multi'
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-50 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    <Users className="w-3.5 h-3.5" />
                    Multi-Personagem
                  </button>
                </div>
              </div>
            </div>

            {/* Multi-speaker screenplay configuration */}
            {speakerMode === 'multi' && (
              <div className="bg-slate-50 dark:bg-[#0D131B] border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    Elenco Dual-Speaker (Gemini 3.8 Flash TTS)
                  </p>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    Use o formato &ldquo;Nome: fala&rdquo; em cada linha do roteiro
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Character A */}
                  <div className="space-y-2">
                    <label
                      htmlFor="speaker-a-name"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      Personagem A
                    </label>
                    <input
                      id="speaker-a-name"
                      type="text"
                      value={multiSpeaker.speakerAName}
                      onChange={(e) =>
                        setMultiSpeaker((prev) => ({ ...prev, speakerAName: e.target.value }))
                      }
                      className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-[#121821] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-md"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        aria-label="Voz do Personagem A"
                        value={multiSpeaker.speakerAVoiceId}
                        onChange={(e) =>
                          setMultiSpeaker((prev) => ({
                            ...prev,
                            speakerAVoiceId: e.target.value,
                          }))
                        }
                        className="px-2 py-1.5 text-xs bg-white dark:bg-[#121821] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-md"
                      >
                        {GEMINI_OFFICIAL_VOICES.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.name} ({v.gender === 'FEMALE' ? 'F' : 'M'})
                          </option>
                        ))}
                      </select>
                      <select
                        aria-label="Sotaque do Personagem A"
                        value={multiSpeaker.speakerAAccentId}
                        onChange={(e) =>
                          setMultiSpeaker((prev) => ({
                            ...prev,
                            speakerAAccentId: e.target.value as RegionalAccentId,
                          }))
                        }
                        className="px-2 py-1.5 text-xs bg-white dark:bg-[#121821] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-md"
                      >
                        {REGIONAL_ACCENT_PROFILES.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <input
                      type="text"
                      aria-label="Estilo do Personagem A"
                      value={multiSpeaker.speakerAStyle}
                      onChange={(e) =>
                        setMultiSpeaker((prev) => ({ ...prev, speakerAStyle: e.target.value }))
                      }
                      placeholder="Direção de atuação do Personagem A"
                      className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-[#121821] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded-md"
                    />
                  </div>

                  {/* Character B */}
                  <div className="space-y-2">
                    <label
                      htmlFor="speaker-b-name"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      Personagem B
                    </label>
                    <input
                      id="speaker-b-name"
                      type="text"
                      value={multiSpeaker.speakerBName}
                      onChange={(e) =>
                        setMultiSpeaker((prev) => ({ ...prev, speakerBName: e.target.value }))
                      }
                      className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-[#121821] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-md"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        aria-label="Voz do Personagem B"
                        value={multiSpeaker.speakerBVoiceId}
                        onChange={(e) =>
                          setMultiSpeaker((prev) => ({
                            ...prev,
                            speakerBVoiceId: e.target.value,
                          }))
                        }
                        className="px-2 py-1.5 text-xs bg-white dark:bg-[#121821] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-md"
                      >
                        {GEMINI_OFFICIAL_VOICES.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.name} ({v.gender === 'FEMALE' ? 'F' : 'M'})
                          </option>
                        ))}
                      </select>
                      <select
                        aria-label="Sotaque do Personagem B"
                        value={multiSpeaker.speakerBAccentId}
                        onChange={(e) =>
                          setMultiSpeaker((prev) => ({
                            ...prev,
                            speakerBAccentId: e.target.value as RegionalAccentId,
                          }))
                        }
                        className="px-2 py-1.5 text-xs bg-white dark:bg-[#121821] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-md"
                      >
                        {REGIONAL_ACCENT_PROFILES.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <input
                      type="text"
                      aria-label="Estilo do Personagem B"
                      value={multiSpeaker.speakerBStyle}
                      onChange={(e) =>
                        setMultiSpeaker((prev) => ({ ...prev, speakerBStyle: e.target.value }))
                      }
                      placeholder="Direção de atuação do Personagem B"
                      className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-[#121821] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded-md"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Script Editor */}
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                <label
                  htmlFor="studio-script-textarea"
                  className="text-sm font-semibold text-slate-900 dark:text-slate-100"
                >
                  Roteiro em Português Brasileiro (pt-BR)
                </label>

                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setSpeakerMode('single');
                      setScriptText(selectedAccent.sampleSentence);
                    }}
                    className="text-teal-800 dark:text-teal-400 hover:text-teal-950 dark:hover:text-teal-300 font-medium underline underline-offset-2 cursor-pointer"
                  >
                    Frase do Sotaque
                  </button>
                  <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                    ·
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      handleSpeakerModeSwitch('multi');
                      setScriptText(STUDIO_SAMPLE_SCRIPTS.multiSpeaker);
                    }}
                    className="text-teal-800 dark:text-teal-400 hover:text-teal-950 dark:hover:text-teal-300 font-medium underline underline-offset-2 cursor-pointer"
                  >
                    Exemplo Diálogo
                  </button>
                  <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                    ·
                  </span>
                  <button
                    type="button"
                    onClick={handleLoadLongSample}
                    className="text-teal-800 dark:text-teal-400 hover:text-teal-950 dark:hover:text-teal-300 font-medium underline underline-offset-2 cursor-pointer"
                  >
                    Roteiro Longo (10k+ chars)
                  </button>
                </div>
              </div>

              <textarea
                id="studio-script-textarea"
                rows={9}
                value={scriptText}
                onChange={(e) => setScriptText(e.target.value)}
                placeholder="Digite ou cole seu roteiro em português brasileiro. Roteiros extensos (acima de 10.000 caracteres) são divididos automaticamente por parágrafos e frases completas..."
                className="w-full px-4 py-3 text-[15px] leading-relaxed bg-white dark:bg-[#0D131B] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500"
              />

              {/* Live Chunking & Byte Budget Telemetry Strip */}
              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-400">
                <div className="flex flex-wrap items-center gap-2 font-mono tabular-nums">
                  <span>{chunkPreview.summary.totalChars.toLocaleString('pt-BR')} caracteres</span>
                  <span aria-hidden="true">·</span>
                  <span>{chunkPreview.summary.totalBytes.toLocaleString('pt-BR')} bytes UTF-8</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {chunkPreview.summary.chunkCount}{' '}
                    {chunkPreview.summary.chunkCount === 1 ? 'bloco' : 'blocos'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>~{chunkPreview.summary.totalEstimatedDurationSec}s est.</span>
                </div>

                <button
                  type="button"
                  onClick={() => setShowChunkPreview((prev) => !prev)}
                  className="text-xs font-medium text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white underline underline-offset-2 cursor-pointer"
                >
                  {showChunkPreview
                    ? 'Ocultar mapa de blocos'
                    : `Inspecionar divisão (${chunkPreview.summary.chunkCount})`}
                </button>
              </div>
            </div>

            {/* Collapsible Intelligent Chunking Preview */}
            {showChunkPreview && chunkPreview.chunks.length > 0 && (
              <div className="border-t border-slate-200 dark:border-slate-800 pt-4 space-y-2.5">
                <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    Mapa de Fragmentação Inteligente ({engine === 'gemini' ? 'Gemini TTS' : 'Google Cloud TTS'})
                  </span>
                  <span className="font-mono tabular-nums">
                    Máx. por bloco: {chunkPreview.summary.maxChunkChars} chars / {chunkPreview.summary.maxChunkBytes} bytes
                  </span>
                </div>
                <div className="max-h-56 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
                  {chunkPreview.chunks.map((c) => (
                    <div key={c.index} className="px-3.5 py-2.5 text-xs bg-slate-50/50 dark:bg-[#0D131B]">
                      <div className="flex items-center justify-between font-mono tabular-nums text-slate-500 dark:text-slate-400 mb-1">
                        <span className="font-semibold text-slate-800 dark:text-slate-200">
                          Bloco {c.order}
                        </span>
                        <span>
                          {c.charCount} chars · {c.byteCount} B · ~{c.estimatedDurationSec}s
                        </span>
                      </div>
                      <p className="text-slate-700 dark:text-slate-300 line-clamp-2 leading-relaxed">
                        {c.text}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Errors & Status */}
            {errorMsg && (
              <div
                role="alert"
                className="text-sm text-red-800 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/70 rounded-lg px-4 py-3"
              >
                {errorMsg}
              </div>
            )}
            {statusMsg && (
              <div
                role="status"
                className="text-sm text-emerald-900 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900/70 rounded-lg px-4 py-3"
              >
                {statusMsg}
              </div>
            )}

            {/* Primary Synthesis Action */}
            <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-slate-100 dark:border-slate-800">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {engine === 'gemini' ? (
                  <span>
                    Motor: <strong className="text-slate-800 dark:text-slate-200">{geminiModel}</strong> · Voz:{' '}
                    <strong className="text-slate-800 dark:text-slate-200">
                      {speakerMode === 'multi'
                        ? `${multiSpeaker.speakerAName} & ${multiSpeaker.speakerBName}`
                        : activeVoice?.name ?? voiceId}
                    </strong>{' '}
                    · Sotaque:{' '}
                    <strong className="text-slate-800 dark:text-slate-200">
                      {selectedAccent.name}
                    </strong>
                  </span>
                ) : (
                  <span>
                    Motor: <strong className="text-slate-800 dark:text-slate-200">Google Cloud TTS</strong> · Voz:{' '}
                    <strong className="text-slate-800 dark:text-slate-200">
                      {activeVoice?.name || 'Indisponível'}
                    </strong>
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={handleGenerate}
                disabled={generating}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-teal-800 hover:bg-teal-900 dark:bg-teal-600 dark:hover:bg-teal-500 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-teal-500 dark:focus-visible:ring-offset-[#121821]"
              >
                {generating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Sintetizando{' '}
                    {chunkPreview.summary.chunkCount > 1
                      ? `${chunkPreview.summary.chunkCount} blocos...`
                      : 'áudio...'}
                  </>
                ) : (
                  <>
                    <Wand2 className="w-4 h-4" />
                    Gerar Narração pt-BR
                  </>
                )}
              </button>
            </div>
          </section>

          {/* Active Generated Project Master & Per-Chunk Regeneration */}
          {activeProject && (
            <section
              aria-labelledby="master-output-heading"
              className="bg-white dark:bg-[#121821] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5"
            >
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <h2
                    id="master-output-heading"
                    className="font-display text-lg font-semibold text-slate-900 dark:text-slate-50"
                  >
                    Master Contínua — {activeProject.title}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono tabular-nums">
                    {activeProject.model} · {activeProject.voiceName} · Sotaque{' '}
                    {getAccentProfile(activeProject.direction.accentId).name} ·{' '}
                    {activeProject.chunks.length}{' '}
                    {activeProject.chunks.length === 1 ? 'bloco' : 'blocos'} ·{' '}
                    {activeProject.mergedDurationSec}s · {activeProject.sampleRateHz} Hz ·{' '}
                    {formatBytes(activeProject.mergedWavBytes)}
                  </p>
                </div>

                {/* ZIP Batch Export Controls */}
                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href={getProjectZipUrl(activeProject.id, 'wav')}
                    download
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-[#151D28] border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap"
                  >
                    <Archive className="w-3.5 h-3.5" />
                    ZIP Blocos (WAV)
                  </a>
                  <a
                    href={getProjectZipUrl(activeProject.id, 'mp3')}
                    download
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-teal-900 dark:text-teal-200 bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 hover:bg-teal-100 dark:hover:bg-teal-900/60 rounded-md transition-colors whitespace-nowrap"
                  >
                    <Archive className="w-3.5 h-3.5" />
                    ZIP Blocos (MP3)
                  </a>
                </div>
              </div>

              <AudioPlayerBar
                src={getAudioUrl(activeProject.mergedFileId, 'wav')}
                title={`Narração Completa (${activeProject.chunks.length} ${
                  activeProject.chunks.length === 1 ? 'bloco' : 'blocos unidos'
                })`}
                metadataLine={`${activeProject.model} · ${activeProject.voiceName} · WAV PCM 16-bit ${activeProject.sampleRateHz} Hz`}
                downloadWavUrl={getAudioUrl(
                  activeProject.mergedFileId,
                  'wav',
                  true,
                  `${activeProject.title}_completo`
                )}
                downloadMp3Url={getAudioUrl(
                  activeProject.mergedFileId,
                  'mp3',
                  true,
                  `${activeProject.title}_completo`
                )}
              />

              {/* Individual Blocks with Single-Chunk Regeneration */}
              <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Blocos Individuais ({activeProject.chunks.length})
                  </h3>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    Regenere qualquer bloco sem reprocessar o roteiro inteiro
                  </span>
                </div>

                <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
                  {activeProject.chunks.map((chunk) => {
                    const isRegen = regeneratingChunkIdx === chunk.index;
                    const isEditing = editingChunkIdx === chunk.index;

                    return (
                      <div key={chunk.fileId} className="p-4 bg-white dark:bg-[#0D131B] space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-400">
                            <strong className="text-slate-900 dark:text-slate-100">
                              Bloco {chunk.order}
                            </strong>{' '}
                            · {chunk.durationSec}s · {chunk.charCount} chars · {chunk.byteCount} B ·{' '}
                            {chunk.voiceName} ({chunk.model})
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <a
                              href={getAudioUrl(
                                chunk.fileId,
                                'wav',
                                true,
                                `${activeProject.title}_bloco_${chunk.order}`
                              )}
                              download
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-md"
                            >
                              <Download className="w-3 h-3" />
                              WAV
                            </a>
                            <a
                              href={getAudioUrl(
                                chunk.fileId,
                                'mp3',
                                true,
                                `${activeProject.title}_bloco_${chunk.order}`
                              )}
                              download
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-teal-900 dark:text-teal-200 border border-teal-200 dark:border-teal-800 bg-teal-50/70 dark:bg-teal-950/60 hover:bg-teal-100 dark:hover:bg-teal-900/60 rounded-md"
                            >
                              <Download className="w-3 h-3" />
                              MP3
                            </a>
                            <button
                              type="button"
                              onClick={() => {
                                if (isEditing) {
                                  setEditingChunkIdx(null);
                                } else {
                                  setEditingChunkIdx(chunk.index);
                                  setEditingChunkText(chunk.text);
                                }
                              }}
                              className="px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-md cursor-pointer"
                            >
                              {isEditing ? 'Cancelar' : 'Editar texto'}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleRegenerateChunk(
                                  chunk.index,
                                  isEditing ? editingChunkText : undefined
                                )
                              }
                              disabled={isRegen}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-white bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 dark:hover:bg-slate-600 disabled:opacity-60 rounded-md cursor-pointer"
                            >
                              {isRegen ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <RefreshCw className="w-3 h-3" />
                              )}
                              {isRegen ? 'Regenerando...' : 'Regenerar Bloco'}
                            </button>
                          </div>
                        </div>

                        {isEditing ? (
                          <textarea
                            rows={3}
                            value={editingChunkText}
                            onChange={(e) => setEditingChunkText(e.target.value)}
                            aria-label={`Editar texto do Bloco ${chunk.order}`}
                            className="w-full px-3 py-2 text-xs leading-relaxed bg-white dark:bg-[#121821] text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-500"
                          />
                        ) : (
                          <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                            {chunk.text}
                          </p>
                        )}

                        <audio
                          controls
                          preload="metadata"
                          src={getAudioUrl(chunk.fileId, 'wav')}
                          aria-label={`Ouvir Bloco ${chunk.order}`}
                          className="w-full h-9"
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>
          )}
        </div>

        {/* RIGHT COLUMN (5 cols): TTS Engine, Voice, Brazilian Accent Engine & Vocal Direction */}
        <aside className="lg:col-span-5 lg:sticky lg:top-20 space-y-6">
          {/* Engine & Voice Selection */}
          <section className="bg-white dark:bg-[#121821] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-50">
                Motor TTS e Seleção de Voz
              </h2>
              <SlidersHorizontal className="w-4 h-4 text-slate-400 dark:text-slate-500" aria-hidden="true" />
            </div>

            {/* Engine Switcher */}
            <div
              className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 dark:bg-[#0D131B] rounded-lg border border-slate-200 dark:border-slate-800"
              role="group"
              aria-label="Selecionar motor TTS"
            >
              <button
                type="button"
                onClick={() => handleEngineSwitch('gemini')}
                aria-pressed={engine === 'gemini'}
                className={`py-2 px-3 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  engine === 'gemini'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-50 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                Gemini TTS API
              </button>
              <button
                type="button"
                onClick={() => handleEngineSwitch('google-cloud')}
                aria-pressed={engine === 'google-cloud'}
                className={`py-2 px-3 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  engine === 'google-cloud'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-50 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                Google Cloud TTS
              </button>
            </div>

            {engine === 'gemini' ? (
              <>
                <div>
                  <label
                    htmlFor="gemini-model-select"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Modelo Oficial Gemini TTS
                  </label>
                  <select
                    id="gemini-model-select"
                    value={speakerMode === 'multi' ? 'gemini-3.8-flash-tts' : geminiModel}
                    disabled={speakerMode === 'multi'}
                    onChange={(e) => setGeminiModel(e.target.value as GeminiTtsModelId)}
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-[#0D131B] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500 disabled:bg-slate-50 dark:disabled:bg-slate-900/60"
                  >
                    {GEMINI_TTS_MODELS.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label} ({m.id})
                      </option>
                    ))}
                  </select>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    {GEMINI_TTS_MODELS.find((m) => m.id === geminiModel)?.description}
                  </p>
                </div>

                {speakerMode === 'single' && (
                  <div>
                    <label
                      htmlFor="studio-voice-select"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                    >
                      Voz Principal (pt-BR)
                    </label>
                    <select
                      id="studio-voice-select"
                      value={voiceId}
                      onChange={(e) => setVoiceId(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-white dark:bg-[#0D131B] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500"
                    >
                      <optgroup label="Vozes Femininas">
                        {GEMINI_OFFICIAL_VOICES.filter((v) => v.gender === 'FEMALE').map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.name} — {v.characteristics.join(', ')}
                          </option>
                        ))}
                      </optgroup>
                      <optgroup label="Vozes Masculinas">
                        {GEMINI_OFFICIAL_VOICES.filter((v) => v.gender === 'MALE').map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.name} — {v.characteristics.join(', ')}
                          </option>
                        ))}
                      </optgroup>
                    </select>
                    {activeVoice && (
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
                        {activeVoice.description}
                      </p>
                    )}
                  </div>
                )}
              </>
            ) : (
              <div className="space-y-3">
                {cloudVoices?.configured && cloudVoices.voices.length > 0 ? (
                  <div>
                    <label
                      htmlFor="cloud-voice-select"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                    >
                      Voz Google Cloud pt-BR ({cloudVoices.totalCount} descobertas na API)
                    </label>
                    <select
                      id="cloud-voice-select"
                      value={voiceId}
                      onChange={(e) => setVoiceId(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-white dark:bg-[#0D131B] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500"
                    >
                      {cloudVoices.voices.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.name} [{v.tier} · {v.gender === 'FEMALE' ? 'Feminina' : v.gender === 'MALE' ? 'Masculina' : 'Neutra'}]
                        </option>
                      ))}
                    </select>
                    {activeVoice && (
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
                        {activeVoice.description}
                      </p>
                    )}
                  </div>
                ) : (
                  <div className="bg-slate-50 dark:bg-[#0D131B] border border-slate-200 dark:border-slate-800 rounded-lg p-3.5 text-xs text-slate-700 dark:text-slate-300 space-y-1.5">
                    <p className="font-semibold text-slate-900 dark:text-slate-100">
                      Google Cloud Text-to-Speech não configurado
                    </p>
                    <p>
                      {cloudVoices?.error ||
                        'Defina GOOGLE_CLOUD_TTS_API_KEY no servidor para listar dinamicamente as vozes reais Chirp 3 HD, Neural2 e WaveNet.'}
                    </p>
                    <p className="text-slate-500 dark:text-slate-400">
                      Consulte a aba <strong>Vozes</strong> ou <strong>Testes</strong> para ver o passo a passo de ativação no Google Cloud.
                    </p>
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Brazilian Accent Engine (9 Regional Profiles) */}
          <section className="bg-white dark:bg-[#121821] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-50">
                  Motor de Sotaques Brasileiros
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  9 perfis regionais pt-BR sem caricatura e sem inserção de gírias externas.
                </p>
              </div>
            </div>

            <div
              className="grid grid-cols-3 gap-2"
              role="radiogroup"
              aria-label="Selecionar sotaque regional brasileiro"
            >
              {REGIONAL_ACCENT_PROFILES.map((profile) => {
                const selected = direction.accentId === profile.id;
                return (
                  <button
                    key={profile.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() =>
                      setDirection((prev) => ({ ...prev, accentId: profile.id }))
                    }
                    className={`text-left px-3 py-2.5 rounded-lg border transition-colors cursor-pointer ${
                      selected
                        ? 'bg-teal-800 dark:bg-teal-600 text-white border-teal-800 dark:border-teal-500'
                        : 'bg-white dark:bg-[#0D131B] text-slate-800 dark:text-slate-200 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <div className="text-xs font-semibold truncate">{profile.name}</div>
                    <div
                      className={`text-[11px] truncate mt-0.5 ${
                        selected ? 'text-teal-100' : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {profile.region}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Selected Accent Linguistic Profile */}
            <div className="bg-slate-50 dark:bg-[#0D131B] border border-slate-200 dark:border-slate-800 rounded-lg p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  {selectedAccent.name} · {selectedAccent.region}
                </p>
                <button
                  type="button"
                  onClick={() => setShowInstructionPreview((v) => !v)}
                  className="text-[11px] font-medium text-teal-800 dark:text-teal-400 hover:underline cursor-pointer"
                >
                  {showInstructionPreview ? 'Ocultar diretriz' : 'Ver diretriz dinâmica'}
                </button>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {selectedAccent.shortDescription}
              </p>
              <ul className="text-[11px] text-slate-600 dark:text-slate-400 space-y-1 list-disc list-inside">
                {selectedAccent.phoneticTraits.map((trait) => (
                  <li key={trait}>{trait}</li>
                ))}
              </ul>
              {showInstructionPreview && (
                <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
                  <p className="text-[11px] font-mono text-slate-600 dark:text-slate-400 leading-relaxed break-words">
                    {synthesisPromptPreview}
                  </p>
                </div>
              )}
            </div>
          </section>

          {/* Direction: Emotion, Pacing, Pauses, Acting & Stitching Gap */}
          <section className="bg-white dark:bg-[#121821] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-50">
              Direção Vocal, Emoção e Ritmo
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label
                  htmlFor="direction-emotion"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  Emoção e Intenção
                </label>
                <select
                  id="direction-emotion"
                  value={direction.emotionId}
                  onChange={(e) =>
                    setDirection((prev) => ({
                      ...prev,
                      emotionId: e.target.value as DirectionSettings['emotionId'],
                    }))
                  }
                  className="w-full px-3 py-2 text-xs bg-white dark:bg-[#0D131B] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500"
                >
                  {EMOTION_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="direction-pacing"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  Ritmo Narrativo
                </label>
                <select
                  id="direction-pacing"
                  value={direction.pacingId}
                  onChange={(e) => {
                    const nextId = e.target.value as DirectionSettings['pacingId'];
                    const pacingObj = PACING_OPTIONS.find((p) => p.id === nextId);
                    setDirection((prev) => ({
                      ...prev,
                      pacingId: nextId,
                      speakingRate: pacingObj?.rate ?? 1.0,
                    }));
                  }}
                  className="w-full px-3 py-2 text-xs bg-white dark:bg-[#0D131B] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500"
                >
                  {PACING_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="direction-pause"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  Pausas e Ênfase
                </label>
                <select
                  id="direction-pause"
                  value={direction.pauseStyleId}
                  onChange={(e) =>
                    setDirection((prev) => ({
                      ...prev,
                      pauseStyleId: e.target.value as DirectionSettings['pauseStyleId'],
                    }))
                  }
                  className="w-full px-3 py-2 text-xs bg-white dark:bg-[#0D131B] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500"
                >
                  {PAUSE_STYLE_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label
                    htmlFor="direction-silence-gap"
                    className="text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Respiro entre Blocos
                  </label>
                  <span className="font-mono text-xs tabular-nums text-slate-600 dark:text-slate-400">
                    {direction.silenceGapMs} ms
                  </span>
                </div>
                <input
                  id="direction-silence-gap"
                  type="range"
                  min={0}
                  max={800}
                  step={20}
                  value={direction.silenceGapMs}
                  onChange={(e) =>
                    setDirection((prev) => ({
                      ...prev,
                      silenceGapMs: Number(e.target.value),
                    }))
                  }
                  className="w-full mt-2"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="direction-acting"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Instruções de Interpretação e Atuação (opcional)
              </label>
              <input
                id="direction-acting"
                type="text"
                value={direction.actingNotes}
                onChange={(e) =>
                  setDirection((prev) => ({ ...prev, actingNotes: e.target.value }))
                }
                placeholder="Ex.: Voz de documentário histórico, calorosa e firme nas conclusões"
                className="w-full px-3 py-2 text-xs bg-white dark:bg-[#0D131B] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
            </div>

            <div>
              <label
                htmlFor="direction-emphasis"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Ênfase em Palavras ou Trechos (opcional)
              </label>
              <input
                id="direction-emphasis"
                type="text"
                value={direction.emphasisInstructions}
                onChange={(e) =>
                  setDirection((prev) => ({ ...prev, emphasisInstructions: e.target.value }))
                }
                placeholder="Ex.: Destacar suavemente os números e a última frase do parágrafo"
                className="w-full px-3 py-2 text-xs bg-white dark:bg-[#0D131B] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
            </div>
          </section>
        </aside>
      </div>

      {/* Full-width Quality Evaluation Panel below the Studio Workbench */}
      {activeProject && (
        <QualityPanel project={activeProject} onProjectUpdated={onProjectUpdated} />
      )}
    </div>
  );
};
