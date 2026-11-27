import React, { useMemo, useState } from 'react';
import { Check, FlaskConical, Loader2 } from 'lucide-react';
import {
  GEMINI_OFFICIAL_VOICES,
  GEMINI_TTS_MODELS,
  REGIONAL_ACCENT_PROFILES,
} from '../shared/accentEngine';
import { ACCENT_LAB_MAX_CHARS, chunkLongText } from '../shared/textChunker';
import type {
  AccentLabComparison,
  GeminiTtsModelId,
  RegionalAccentId,
  VoiceGender,
} from '../shared/types';
import { getAudioUrl, runAccentComparison } from '../lib/api';
import { AudioPlayerBar } from './AudioPlayerBar';

interface AccentLabWorkspaceProps {
  comparisons: AccentLabComparison[];
  onComparisonCreated: (comp: AccentLabComparison) => void;
}

const LAB_SENTENCE_PRESETS = [
  {
    label: 'Cotidiano e Clima',
    text: 'Hoje cedo o sol abriu depois da chuva, deixando as ruas tranquilas e o cheiro de café fresco espalhado pela vizinhança.',
  },
  {
    label: 'Jornalístico / Nacional',
    text: 'As equipes técnicas concluíram os testes de qualidade nesta tarde e confirmaram que o sistema está pronto para operação em todo o Brasil.',
  },
  {
    label: 'Vogais e Consoantes pt-BR',
    text: 'Durante o encontro em Belo Horizonte, os pesquisadores observaram como o ritmo, as vogais abertas e a pronúncia do esse variam entre cada estado.',
  },
];

export const AccentLabWorkspace: React.FC<AccentLabWorkspaceProps> = ({
  comparisons,
  onComparisonCreated,
}) => {
  const [sentence, setSentence] = useState(LAB_SENTENCE_PRESETS[0].text);
  const [selectedAccents, setSelectedAccents] = useState<RegionalAccentId[]>([
    'carioca',
    'paulista',
    'mineiro',
    'gaucho',
  ]);
  const [gender, setGender] = useState<VoiceGender>('FEMALE');
  const [model, setModel] = useState<GeminiTtsModelId>('gemini-3.8-flash-tts');
  const [voiceId, setVoiceId] = useState('Kore');
  const [running, setRunning] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [activeComparison, setActiveComparison] = useState<AccentLabComparison | null>(
    comparisons[0] ?? null
  );
  const [playingSampleKey, setPlayingSampleKey] = useState<string | null>(null);
  const [pauseCounter, setPauseCounter] = useState(0);

  React.useEffect(() => {
    if (!activeComparison && comparisons.length > 0) {
      setActiveComparison(comparisons[0]);
    }
  }, [comparisons, activeComparison]);

  const filteredVoices = useMemo(
    () => GEMINI_OFFICIAL_VOICES.filter((v) => v.gender === gender),
    [gender]
  );

  const estimatedLabChunks = useMemo(
    () => (sentence.trim() ? chunkLongText(sentence, 'gemini').length : 0),
    [sentence]
  );

  const handleGenderChange = (nextGender: VoiceGender) => {
    setGender(nextGender);
    const matching = GEMINI_OFFICIAL_VOICES.filter((v) => v.gender === nextGender);
    if (matching.length > 0) {
      setVoiceId(matching[0].id);
    }
  };

  const toggleAccent = (id: RegionalAccentId) => {
    setErrorMsg(null);
    setSelectedAccents((prev) => {
      if (prev.includes(id)) {
        return prev.filter((item) => item !== id);
      }
      if (prev.length >= 4) {
        setErrorMsg('Selecione no máximo 4 sotaques regionais por rodada comparativa.');
        return prev;
      }
      return [...prev, id];
    });
  };

  const handleRunComparison = async () => {
    setErrorMsg(null);
    if (!sentence.trim()) {
      setErrorMsg('Digite uma frase de teste para comparar os sotaques.');
      return;
    }
    if (selectedAccents.length === 0) {
      setErrorMsg('Selecione pelo menos 1 e no máximo 4 sotaques regionais.');
      return;
    }

    setRunning(true);
    try {
      const comp = await runAccentComparison({
        sentence: sentence.trim(),
        accentIds: selectedAccents,
        gender,
        engine: 'gemini',
        model,
        voiceId,
      });
      onComparisonCreated(comp);
      setActiveComparison(comp);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Erro ao gerar amostras comparativas.'
      );
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
          Laboratório de Sotaques
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Compare lado a lado até 4 sotaques brasileiros usando exatamente a mesma frase e voz, com rotulagem transparente de modelo e download individual.
        </p>
      </div>

      {/* Lab Configuration Workbench */}
      <section className="bg-white dark:bg-[#121821] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-6">
        {/* Step 1: Single Test Sentence */}
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
            <label
              htmlFor="lab-test-sentence"
              className="text-sm font-semibold text-slate-900 dark:text-slate-100"
            >
              1. Texto ou Frase de Teste (pt-BR)
            </label>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              {LAB_SENTENCE_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => setSentence(preset.text)}
                  className="text-teal-800 dark:text-teal-400 hover:text-teal-950 dark:hover:text-teal-300 font-medium underline underline-offset-2 cursor-pointer"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <textarea
            id="lab-test-sentence"
            rows={4}
            value={sentence}
            onChange={(e) => setSentence(e.target.value)}
            maxLength={ACCENT_LAB_MAX_CHARS}
            placeholder="Digite uma frase ou trecho (até 10.000 caracteres) em português brasileiro para comparar naturalidade e pronúncia entre regiões..."
            className="w-full px-4 py-3 text-[15px] leading-relaxed bg-white dark:bg-[#0D131B] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-teal-500"
          />
          <div className="mt-1 flex flex-wrap items-center justify-end gap-2 font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
            <span>
              {sentence.length.toLocaleString('pt-BR')} /{' '}
              {ACCENT_LAB_MAX_CHARS.toLocaleString('pt-BR')} caracteres
            </span>
            {estimatedLabChunks > 1 && (
              <>
                <span aria-hidden="true">·</span>
                <span>{estimatedLabChunks} blocos automáticos</span>
              </>
            )}
          </div>
        </div>

        {/* Step 2: Select up to 4 Regional Accents */}
        <div>
          <div className="flex items-center justify-between gap-2 mb-2.5">
            <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              2. Selecione até 4 Sotaques Regionais
            </span>
            <span className="font-mono text-xs tabular-nums text-slate-600 dark:text-slate-400">
              {selectedAccents.length} / 4 selecionados
            </span>
          </div>

          <div
            className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5"
            role="group"
            aria-label="Seleção de até 4 sotaques regionais"
          >
            {REGIONAL_ACCENT_PROFILES.map((profile) => {
              const isSelected = selectedAccents.includes(profile.id);
              const disabled = !isSelected && selectedAccents.length >= 4;
              return (
                <button
                  key={profile.id}
                  type="button"
                  onClick={() => toggleAccent(profile.id)}
                  aria-pressed={isSelected}
                  disabled={disabled}
                  className={`flex items-start justify-between gap-2 text-left px-3 py-2.5 rounded-lg border transition-colors cursor-pointer disabled:cursor-not-allowed ${
                    isSelected
                      ? 'bg-teal-800 dark:bg-teal-600 text-white border-teal-800 dark:border-teal-500'
                      : disabled
                        ? 'bg-slate-50 dark:bg-[#0D131B]/60 text-slate-400 dark:text-slate-600 border-slate-200 dark:border-slate-800/70'
                        : 'bg-white dark:bg-[#0D131B] text-slate-800 dark:text-slate-200 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold truncate">{profile.name}</div>
                    <div
                      className={`text-[11px] truncate ${
                        isSelected
                          ? 'text-teal-100'
                          : disabled
                            ? 'text-slate-400 dark:text-slate-600'
                            : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {profile.region}
                    </div>
                  </div>
                  {isSelected && <Check className="w-3.5 h-3.5 shrink-0 mt-0.5" />}
                </button>
              );
            })}
          </div>
        </div>

        {/* Step 3: Choose Male or Female Voice & Model */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div>
            <span className="block text-xs font-semibold text-slate-900 dark:text-slate-100 mb-1.5">
              3. Gênero da Voz
            </span>
            <div
              className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 dark:bg-[#0D131B] rounded-lg border border-slate-200 dark:border-slate-800"
              role="group"
              aria-label="Escolher gênero da voz"
            >
              <button
                type="button"
                onClick={() => handleGenderChange('FEMALE')}
                aria-pressed={gender === 'FEMALE'}
                className={`py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  gender === 'FEMALE'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-50 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                Voz Feminina
              </button>
              <button
                type="button"
                onClick={() => handleGenderChange('MALE')}
                aria-pressed={gender === 'MALE'}
                className={`py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  gender === 'MALE'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-50 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                Voz Masculina
              </button>
            </div>
          </div>

          <div>
            <label
              htmlFor="lab-voice-select"
              className="block text-xs font-semibold text-slate-900 dark:text-slate-100 mb-1.5"
            >
              Voz Selecionada
            </label>
            <select
              id="lab-voice-select"
              value={voiceId}
              onChange={(e) => setVoiceId(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-white dark:bg-[#0D131B] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500"
            >
              {filteredVoices.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name} — {v.characteristics.join(', ')}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="lab-model-select"
              className="block text-xs font-semibold text-slate-900 dark:text-slate-100 mb-1.5"
            >
              Modelo TTS
            </label>
            <select
              id="lab-model-select"
              value={model}
              onChange={(e) => setModel(e.target.value as GeminiTtsModelId)}
              className="w-full px-3 py-2 text-sm bg-white dark:bg-[#0D131B] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500"
            >
              {GEMINI_TTS_MODELS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label} ({m.id})
                </option>
              ))}
            </select>
          </div>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="text-sm text-red-800 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/70 rounded-lg px-4 py-3"
          >
            {errorMsg}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-slate-100 dark:border-slate-800">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Cada sotaque será sintetizado em uma chamada independente para comparação fiel lado a lado.
          </p>
          <button
            type="button"
            onClick={handleRunComparison}
            disabled={running}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-teal-800 hover:bg-teal-900 dark:bg-teal-600 dark:hover:bg-teal-500 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            {running ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Gerando {selectedAccents.length} amostras independentes...
              </>
            ) : (
              <>
                <FlaskConical className="w-4 h-4" />
                Gerar Comparação ({selectedAccents.length}{' '}
                {selectedAccents.length === 1 ? 'sotaque' : 'sotaques'})
              </>
            )}
          </button>
        </div>
      </section>

      {/* Side-by-Side Comparison Grid */}
      {activeComparison ? (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-50">
                Comparação Lado a Lado
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 line-clamp-3">
                Texto testado: &ldquo;{activeComparison.sentence}&rdquo;
              </p>
            </div>
            <div className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
              Voz: {activeComparison.voiceName} · Modelo: {activeComparison.model} ·{' '}
              {activeComparison.samples.length} amostras
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {activeComparison.samples.map((sample) => {
              const key = `${activeComparison.id}_${sample.accentId}`;
              return (
                <article
                  key={sample.fileId}
                  className="bg-white dark:bg-[#121821] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-50">
                        {sample.accentName}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {sample.region} · Voz {sample.voiceName} (
                        {sample.voiceGender === 'FEMALE' ? 'Feminina' : 'Masculina'})
                      </p>
                    </div>
                    <div className="text-right font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300">
                      <div>{sample.model}</div>
                      <div className="text-slate-400 dark:text-slate-500">
                        {sample.durationSec}s · {sample.sampleRateHz} Hz
                      </div>
                    </div>
                  </div>

                  <AudioPlayerBar
                    compact
                    src={getAudioUrl(sample.fileId, 'wav')}
                    title={`${sample.accentName} — ${sample.voiceName}`}
                    metadataLine={`Modelo: ${sample.model} · Voz: ${sample.voiceId} · WAV PCM ${sample.sampleRateHz} Hz`}
                    downloadWavUrl={getAudioUrl(
                      sample.fileId,
                      'wav',
                      true,
                      `lab_${sample.accentId}_${sample.voiceName}`
                    )}
                    downloadMp3Url={getAudioUrl(
                      sample.fileId,
                      'mp3',
                      true,
                      `lab_${sample.accentId}_${sample.voiceName}`
                    )}
                    externalPauseSignal={playingSampleKey !== key ? pauseCounter : undefined}
                    onPlayStart={() => {
                      setPlayingSampleKey(key);
                      setPauseCounter((c) => c + 1);
                    }}
                  />

                  <details className="text-xs text-slate-500 dark:text-slate-400">
                    <summary className="cursor-pointer font-medium text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white">
                      Instrução de síntese aplicada
                    </summary>
                    <p className="mt-2 font-mono text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed bg-slate-50 dark:bg-[#0D131B] p-2.5 rounded-md border border-slate-200 dark:border-slate-800">
                      {sample.synthesisInstruction}
                    </p>
                  </details>
                </article>
              );
            })}
          </div>
        </section>
      ) : (
        <section className="bg-white dark:bg-[#121821] border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center space-y-2">
          <p className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            Nenhuma comparação gerada nesta sessão
          </p>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-lg mx-auto">
            Digite sua frase de teste acima, escolha até 4 sotaques brasileiros e clique em &ldquo;Gerar Comparação&rdquo; para ouvir e baixar cada região lado a lado.
          </p>
        </section>
      )}

      {/* Previous Lab Runs Selector */}
      {comparisons.length > 1 && (
        <section className="bg-white dark:bg-[#121821] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Rodadas Anteriores do Laboratório ({comparisons.length})
          </h3>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {comparisons.map((comp) => {
              const isCurrent = activeComparison?.id === comp.id;
              return (
                <button
                  key={comp.id}
                  type="button"
                  onClick={() => setActiveComparison(comp)}
                  className={`w-full text-left py-2.5 px-3 rounded-lg flex flex-wrap items-center justify-between gap-2 transition-colors cursor-pointer ${
                    isCurrent
                      ? 'bg-teal-50/70 dark:bg-teal-950/50 text-teal-950 dark:text-teal-200'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/60 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <span className="text-xs font-medium truncate max-w-xl">
                    &ldquo;{comp.sentence}&rdquo;
                  </span>
                  <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                    {comp.samples.map((s) => s.accentName).join(', ')} · {comp.voiceName} · {comp.model}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
};
