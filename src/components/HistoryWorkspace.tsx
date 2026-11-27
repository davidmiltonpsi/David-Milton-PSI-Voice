import React, { useMemo, useState } from 'react';
import { Archive, CheckCircle2, FolderOpen, Search, ShieldAlert, Trash2 } from 'lucide-react';
import { REGIONAL_ACCENT_PROFILES, getAccentProfile } from '../shared/accentEngine';
import type { RegionalAccentId, StudioProjectRecord } from '../shared/types';
import { deleteProjectById, getAudioUrl, getProjectZipUrl } from '../lib/api';
import { AudioPlayerBar } from './AudioPlayerBar';

interface HistoryWorkspaceProps {
  projects: StudioProjectRecord[];
  onOpenProject: (project: StudioProjectRecord) => void;
  onProjectDeleted: (projectId: string) => void;
  onGoToStudio: () => void;
}

export const HistoryWorkspace: React.FC<HistoryWorkspaceProps> = ({
  projects,
  onOpenProject,
  onProjectDeleted,
  onGoToStudio,
}) => {
  const [search, setSearch] = useState('');
  const [accentFilter, setAccentFilter] = useState<'ALL' | RegionalAccentId>('ALL');
  const [reviewFilter, setReviewFilter] = useState<'ALL' | 'EVALUATED' | 'PENDING'>('ALL');
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return projects.filter((p) => {
      if (accentFilter !== 'ALL' && p.direction.accentId !== accentFilter) return false;
      if (reviewFilter === 'EVALUATED' && !p.evaluation) return false;
      if (reviewFilter === 'PENDING' && p.evaluation) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.scriptText.toLowerCase().includes(q) ||
        p.voiceName.toLowerCase().includes(q) ||
        p.model.toLowerCase().includes(q)
      );
    });
  }, [projects, search, accentFilter, reviewFilter]);

  const handleDelete = async (projectId: string) => {
    setDeletingId(projectId);
    setErrorMsg(null);
    try {
      await deleteProjectById(projectId);
      onProjectDeleted(projectId);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao excluir projeto.');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            Projetos e Histórico de Gerações
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Produções persistidas no servidor com áudios WAV PCM, transcodificação MP3, arquivos ZIP de blocos e avaliações humanas registradas.
          </p>
        </div>

        <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
          {filtered.length} de {projects.length}{' '}
          {projects.length === 1 ? 'projeto' : 'projetos'}
        </span>
      </div>

      {/* Filters */}
      <div className="bg-white dark:bg-[#121821] border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search
            className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por título, trecho do roteiro, voz ou modelo..."
            aria-label="Buscar projetos"
            className="w-full pl-9 pr-3 py-2 text-sm bg-white dark:bg-[#0D131B] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700 dark:focus:ring-teal-500"
          />
        </div>

        <select
          aria-label="Filtrar por sotaque regional"
          value={accentFilter}
          onChange={(e) => setAccentFilter(e.target.value as 'ALL' | RegionalAccentId)}
          className="px-3 py-2 text-xs font-medium bg-white dark:bg-[#0D131B] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-100"
        >
          <option value="ALL">Todos os sotaques</option>
          {REGIONAL_ACCENT_PROFILES.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name} ({a.region})
            </option>
          ))}
        </select>

        <div
          className="inline-flex items-center p-1 bg-slate-100 dark:bg-[#0D131B] rounded-lg border border-slate-200 dark:border-slate-800"
          role="group"
          aria-label="Filtrar por status de avaliação humana"
        >
          {(
            [
              { id: 'ALL', label: 'Todos' },
              { id: 'EVALUATED', label: 'Avaliados' },
              { id: 'PENDING', label: 'Pendentes' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setReviewFilter(opt.id)}
              aria-pressed={reviewFilter === opt.id}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                reviewFilter === opt.id
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-50 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="text-sm text-red-800 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/70 rounded-lg px-4 py-3"
        >
          {errorMsg}
        </div>
      )}

      {/* Project List */}
      {filtered.length === 0 ? (
        <section className="bg-white dark:bg-[#121821] border border-slate-200 dark:border-slate-800 rounded-xl p-12 text-center space-y-3">
          <p className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            {projects.length === 0
              ? 'Nenhuma produção salva ainda'
              : 'Nenhum projeto corresponde aos filtros atuais'}
          </p>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
            {projects.length === 0
              ? 'Gere sua primeira narração no Estúdio Principal para salvá-la automaticamente aqui com controle de qualidade e exportação.'
              : 'Tente limpar os filtros de busca ou selecionar outro perfil regional.'}
          </p>
          {projects.length === 0 && (
            <button
              type="button"
              onClick={onGoToStudio}
              className="mt-2 px-4 py-2 text-sm font-medium text-white bg-teal-800 hover:bg-teal-900 dark:bg-teal-600 dark:hover:bg-teal-500 rounded-lg transition-colors cursor-pointer"
            >
              Ir para o Estúdio
            </button>
          )}
        </section>
      ) : (
        <div className="space-y-4">
          {filtered.map((project) => {
            const accent = getAccentProfile(project.direction.accentId);
            return (
              <article
                key={project.id}
                className="bg-white dark:bg-[#121821] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1 min-w-0">
                    <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                      {project.title}
                    </h2>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                      <span>{project.model}</span>
                      <span aria-hidden="true">·</span>
                      <span>{project.voiceName}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {accent.name} ({accent.region})
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {project.chunks.length}{' '}
                        {project.chunks.length === 1 ? 'bloco' : 'blocos'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{project.mergedDurationSec}s</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {new Date(project.createdAt).toLocaleString('pt-BR', {
                          dateStyle: 'short',
                          timeStyle: 'short',
                        })}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {project.evaluation ? (
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800 dark:text-emerald-400 mr-2 font-mono tabular-nums">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                        {project.evaluation.averageScore.toFixed(2)}/5 ({project.evaluation.reviewerName})
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-800 dark:text-amber-400 mr-2">
                        <ShieldAlert className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                        Sem avaliação humana
                      </span>
                    )}

                    <a
                      href={getProjectZipUrl(project.id, 'wav')}
                      download
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-[#0D131B] border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-md transition-colors"
                    >
                      <Archive className="w-3.5 h-3.5" />
                      ZIP
                    </a>
                    <button
                      type="button"
                      onClick={() => onOpenProject(project)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-teal-900 dark:text-teal-200 bg-teal-50 dark:bg-teal-950/50 hover:bg-teal-100 dark:hover:bg-teal-900/60 border border-teal-200 dark:border-teal-800/70 rounded-md transition-colors cursor-pointer"
                    >
                      <FolderOpen className="w-3.5 h-3.5" />
                      Abrir e Avaliar
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(project.id)}
                      disabled={deletingId === project.id}
                      aria-label={`Excluir projeto ${project.title}`}
                      className="inline-flex items-center justify-center p-1.5 text-slate-500 dark:text-slate-400 hover:text-red-700 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 border border-slate-200 dark:border-slate-800 rounded-md transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2 leading-relaxed">
                  {project.scriptText}
                </p>

                <AudioPlayerBar
                  compact
                  src={getAudioUrl(project.mergedFileId, 'wav')}
                  title={`Master — ${project.title}`}
                  metadataLine={`${project.model} · ${project.voiceName} · ${project.sampleRateHz} Hz`}
                  downloadWavUrl={getAudioUrl(
                    project.mergedFileId,
                    'wav',
                    true,
                    `${project.title}_master`
                  )}
                  downloadMp3Url={getAudioUrl(
                    project.mergedFileId,
                    'mp3',
                    true,
                    `${project.title}_master`
                  )}
                />

                {project.evaluation?.notes && (
                  <div className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-[#0D131B] border border-slate-200 dark:border-slate-800 rounded-lg px-3.5 py-2.5">
                    <strong className="text-slate-900 dark:text-slate-100">
                      Notas humanas ({project.evaluation.reviewerName}):
                    </strong>{' '}
                    {project.evaluation.notes}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
