import React, { useMemo, useState } from 'react';
import { RefreshCw, Search, ShieldCheck } from 'lucide-react';
import { GEMINI_OFFICIAL_VOICES, GEMINI_TTS_MODELS } from '../shared/accentEngine';
import type { GoogleCloudVoicesResponse, VoiceGender } from '../shared/types';

interface VoicesCatalogWorkspaceProps {
  cloudVoices: GoogleCloudVoicesResponse | null;
  loadingCloud: boolean;
  onRefreshCloudVoices: () => void;
  onUseVoiceInStudio: (engine: 'gemini' | 'google-cloud', voiceId: string) => void;
}

export const VoicesCatalogWorkspace: React.FC<VoicesCatalogWorkspaceProps> = ({
  cloudVoices,
  loadingCloud,
  onRefreshCloudVoices,
  onUseVoiceInStudio,
}) => {
  const [genderFilter, setGenderFilter] = useState<'ALL' | VoiceGender>('ALL');
  const [tierFilter, setTierFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const filteredGemini = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return GEMINI_OFFICIAL_VOICES.filter((v) => {
      if (genderFilter !== 'ALL' && v.gender !== genderFilter) return false;
      if (!q) return true;
      return (
        v.name.toLowerCase().includes(q) ||
        v.description.toLowerCase().includes(q) ||
        v.characteristics.some((c) => c.toLowerCase().includes(q))
      );
    });
  }, [genderFilter, searchQuery]);

  const cloudTiers = useMemo(() => {
    const tiers = Object.keys(cloudVoices?.tiers ?? {});
    const priorityOrder = ['Chirp 3 HD', 'Neural2', 'WaveNet', 'Studio', 'Standard'];
    return tiers.sort((a, b) => {
      const ia = priorityOrder.indexOf(a);
      const ib = priorityOrder.indexOf(b);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    });
  }, [cloudVoices]);

  const filteredCloud = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return (cloudVoices?.voices ?? []).filter((v) => {
      if (genderFilter !== 'ALL' && v.gender !== genderFilter) return false;
      if (tierFilter !== 'ALL' && v.tier !== tierFilter) return false;
      if (!q) return true;
      return (
        v.name.toLowerCase().includes(q) ||
        v.tier.toLowerCase().includes(q) ||
        v.characteristics.some((c) => c.toLowerCase().includes(q))
      );
    });
  }, [cloudVoices, genderFilter, tierFilter, searchQuery]);

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            Catálogo de Vozes e Motores TTS
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Vozes oficiais do Gemini TTS e descoberta dinâmica em tempo real na Google Cloud Text-to-Speech API (prioridade Chirp 3 HD, Neural2 e WaveNet).
          </p>
        </div>

        <button
          type="button"
          onClick={onRefreshCloudVoices}
          disabled={loadingCloud}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 bg-white dark:bg-[#121821] border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loadingCloud ? 'animate-spin' : ''}`} />
          {loadingCloud ? 'Consultando Google Cloud API...' : 'Atualizar Catálogo Google Cloud'}
        </button>
      </div>

      {/* Shared Filters Bar */}
      <div className="bg-white dark:bg-[#121821] border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="relative flex-1 min-w-[220px]">
          <Search
            className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filtrar por nome da voz, timbre ou característica..."
            aria-label="Filtrar vozes"
            className="w-full pl-9 pr-3 py-2 text-sm bg-white dark:bg-[#0D131B] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700 dark:focus:ring-teal-500"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div
            className="inline-flex items-center p-1 bg-slate-100 dark:bg-[#0D131B] rounded-lg border border-slate-200 dark:border-slate-800"
            role="group"
            aria-label="Filtrar por gênero"
          >
            {(
              [
                { id: 'ALL', label: 'Todos' },
                { id: 'FEMALE', label: 'Femininas' },
                { id: 'MALE', label: 'Masculinas' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setGenderFilter(opt.id)}
                aria-pressed={genderFilter === opt.id}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  genderFilter === opt.id
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-50 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {cloudTiers.length > 0 && (
            <select
              aria-label="Filtrar por camada Google Cloud TTS"
              value={tierFilter}
              onChange={(e) => setTierFilter(e.target.value)}
              className="px-3 py-2 text-xs font-medium bg-white dark:bg-[#0D131B] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-100"
            >
              <option value="ALL">Todas as camadas Cloud</option>
              {cloudTiers.map((tier) => (
                <option key={tier} value={tier}>
                  {tier} ({cloudVoices?.tiers[tier]})
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* Section 1: Gemini TTS Official Voices */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-50">
              Gemini TTS API (pt-BR Expressivo &amp; Sotaques Regionais)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Modelos oficiais ativos: {GEMINI_TTS_MODELS.map((m) => m.id).join(' · ')}
            </p>
          </div>
          <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
            {filteredGemini.length} vozes oficiais
          </span>
        </div>

        <div className="bg-white dark:bg-[#121821] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0D131B] text-xs font-semibold text-slate-600 dark:text-slate-400">
                  <th className="py-3 px-4">Voz</th>
                  <th className="py-3 px-4">Gênero</th>
                  <th className="py-3 px-4">Características Vocais</th>
                  <th className="py-3 px-4">Descrição</th>
                  <th className="py-3 px-4 text-right">Ação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                {filteredGemini.map((voice) => (
                  <tr
                    key={voice.id}
                    className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-3.5 px-4 font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      <div>{voice.name}</div>
                      <div className="font-mono text-[11px] font-normal text-slate-500 dark:text-slate-400">
                        24 kHz WAV PCM
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {voice.gender === 'FEMALE' ? 'Feminina' : 'Masculina'}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {voice.characteristics.join(' · ')}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-600 dark:text-slate-400 max-w-md">
                      {voice.description}
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onUseVoiceInStudio('gemini', voice.id)}
                        className="px-3 py-1.5 text-xs font-medium text-teal-900 dark:text-teal-200 bg-teal-50 dark:bg-teal-950/50 hover:bg-teal-100 dark:hover:bg-teal-900/60 border border-teal-200 dark:border-teal-800/70 rounded-md transition-colors cursor-pointer"
                      >
                        Usar no Estúdio
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Section 2: Google Cloud Text-to-Speech API Live Discovery */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-50">
              Google Cloud Text-to-Speech API (Descoberta Dinâmica pt-BR)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Ordem de prioridade: Chirp 3 HD → Neural2 → WaveNet. Nenhuma voz indisponível é exibida como funcional.
            </p>
          </div>
          <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
            {cloudVoices?.configured
              ? `${filteredCloud.length} de ${cloudVoices.totalCount} vozes reais`
              : 'Aguardando credencial GCP'}
          </span>
        </div>

        {cloudVoices?.configured && filteredCloud.length > 0 ? (
          <div className="bg-white dark:bg-[#121821] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0D131B] text-xs font-semibold text-slate-600 dark:text-slate-400">
                    <th className="py-3 px-4">ID Oficial da Voz</th>
                    <th className="py-3 px-4">Camada / Modelo</th>
                    <th className="py-3 px-4">Gênero</th>
                    <th className="py-3 px-4">Características</th>
                    <th className="py-3 px-4 text-right">Taxa Nativa</th>
                    <th className="py-3 px-4 text-right">Ação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                  {filteredCloud.map((voice) => (
                    <tr
                      key={voice.id}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-3 px-4 font-mono text-xs font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {voice.id}
                      </td>
                      <td className="py-3 px-4 text-xs font-medium text-teal-900 dark:text-teal-300 whitespace-nowrap">
                        {voice.tier}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {voice.gender === 'FEMALE'
                          ? 'Feminina'
                          : voice.gender === 'MALE'
                            ? 'Masculina'
                            : 'Neutra'}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-400">
                        {voice.characteristics.join(' · ')}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {voice.naturalSampleRateHertz ?? 24000} Hz
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onUseVoiceInStudio('google-cloud', voice.id)}
                          className="px-3 py-1.5 text-xs font-medium text-teal-900 dark:text-teal-200 bg-teal-50 dark:bg-teal-950/50 hover:bg-teal-100 dark:hover:bg-teal-900/60 border border-teal-200 dark:border-teal-800/70 rounded-md transition-colors cursor-pointer"
                        >
                          Usar no Estúdio
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div className="bg-white dark:bg-[#121821] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
            <div className="flex items-start gap-3">
              <ShieldCheck className="w-5 h-5 text-slate-500 dark:text-slate-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {cloudVoices?.configured
                    ? 'Nenhuma voz pt-BR corresponde ao filtro ou ocorreu erro na consulta'
                    : 'Catálogo Google Cloud Text-to-Speech aguardando credencial no servidor'}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  {cloudVoices?.error ||
                    'Por regra de transparência técnica, o Brasil Voice Studio jamais exibe vozes Chirp 3 HD, Neural2 ou WaveNet simuladas sem consulta real à API oficial.'}
                </p>
              </div>
            </div>

            {cloudVoices?.setupInstructions && cloudVoices.setupInstructions.length > 0 && (
              <div className="bg-slate-50 dark:bg-[#0D131B] border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-2">
                <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Como ativar a descoberta real do Google Cloud Text-to-Speech:
                </p>
                <ol className="text-xs text-slate-600 dark:text-slate-400 space-y-1.5 list-none">
                  {cloudVoices.setupInstructions.map((step) => (
                    <li key={step}>{step}</li>
                  ))}
                </ol>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
};
