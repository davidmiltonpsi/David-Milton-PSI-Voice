import React, { useEffect, useState } from 'react';
import { CheckCircle2, ClipboardCheck, ShieldAlert } from 'lucide-react';
import {
  DEFAULT_QUALITY_METRICS,
  QUALITY_METRIC_DEFINITIONS,
  computeAverageQualityScore,
} from '../shared/qualityRules';
import type { QualityEvaluation, QualityMetrics, StudioProjectRecord } from '../shared/types';
import { saveProjectEvaluation } from '../lib/api';

interface QualityPanelProps {
  project: StudioProjectRecord;
  onProjectUpdated: (updated: StudioProjectRecord) => void;
}

export const QualityPanel: React.FC<QualityPanelProps> = ({
  project,
  onProjectUpdated,
}) => {
  const existing: QualityEvaluation | null = project.evaluation;

  const [reviewerName, setReviewerName] = useState(existing?.reviewerName ?? '');
  const [metrics, setMetrics] = useState<QualityMetrics>(
    existing?.metrics ?? { ...DEFAULT_QUALITY_METRICS }
  );
  const [notes, setNotes] = useState(existing?.notes ?? '');
  const [approvedForProduction, setApprovedForProduction] = useState(
    existing?.approvedForProduction ?? false
  );
  const [humanConfirmed, setHumanConfirmed] = useState(Boolean(existing));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  useEffect(() => {
    setReviewerName(project.evaluation?.reviewerName ?? '');
    setMetrics(project.evaluation?.metrics ?? { ...DEFAULT_QUALITY_METRICS });
    setNotes(project.evaluation?.notes ?? '');
    setApprovedForProduction(project.evaluation?.approvedForProduction ?? false);
    setHumanConfirmed(Boolean(project.evaluation));
    setError(null);
    setSavedNotice(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project.id]);

  const averageScore = computeAverageQualityScore(metrics);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSavedNotice(null);

    if (!humanConfirmed) {
      setError(
        'Confirme que você ouviu o áudio e está registrando uma avaliação humana real.'
      );
      return;
    }
    if (reviewerName.trim().length < 2) {
      setError('Informe o nome do revisor humano (mínimo 2 caracteres).');
      return;
    }

    setSaving(true);
    try {
      const updated = await saveProjectEvaluation({
        projectId: project.id,
        reviewerName: reviewerName.trim(),
        metrics,
        notes,
        approvedForProduction,
        humanConfirmed,
      });
      onProjectUpdated(updated);
      setSavedNotice('Avaliação humana registrada com sucesso.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar avaliação.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section
      aria-labelledby="quality-panel-heading"
      className="bg-white dark:bg-[#121821] border border-slate-200 dark:border-slate-800 rounded-xl p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h3
            id="quality-panel-heading"
            className="font-display text-lg font-semibold text-slate-900 dark:text-slate-50"
          >
            Painel de Controle de Qualidade
          </h3>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Avaliação auditiva humana obrigatória. Nenhum sotaque ou locução é marcado como validado automaticamente.
          </p>
        </div>

        <div className="text-right">
          {existing ? (
            <div className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-800 dark:text-emerald-400">
              <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
              Avaliado por humano
            </div>
          ) : (
            <div className="inline-flex items-center gap-1.5 text-sm font-semibold text-amber-800 dark:text-amber-400">
              <ShieldAlert className="w-4 h-4 text-amber-700 dark:text-amber-400" />
              Aguardando revisão humana
            </div>
          )}
          <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums mt-0.5">
            {existing
              ? `Média registrada: ${existing.averageScore.toFixed(2)} / 5.00 · ${existing.reviewerName}`
              : `Prévia da média: ${averageScore.toFixed(2)} / 5.00`}
          </div>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="mt-5 space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-4">
          {QUALITY_METRIC_DEFINITIONS.map((metric) => {
            const val = metrics[metric.key];
            return (
              <div key={metric.key} className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor={`metric-${metric.key}`}
                    className="text-sm font-medium text-slate-900 dark:text-slate-100"
                  >
                    {metric.label}
                  </label>
                  <span className="font-mono text-sm font-semibold tabular-nums text-teal-800 dark:text-teal-400">
                    {val} / 5
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">{metric.description}</p>
                <div className="flex items-center gap-1.5 pt-1" role="group" aria-label={metric.label}>
                  {[1, 2, 3, 4, 5].map((score) => (
                    <button
                      key={score}
                      type="button"
                      id={score === val ? `metric-${metric.key}` : undefined}
                      onClick={() =>
                        setMetrics((prev) => ({ ...prev, [metric.key]: score }))
                      }
                      aria-pressed={val === score}
                      aria-label={`${metric.label}: nota ${score} de 5`}
                      className={`flex-1 py-1.5 text-xs font-mono font-semibold rounded-md border transition-colors cursor-pointer ${
                        val === score
                          ? 'bg-teal-800 dark:bg-teal-600 text-white border-teal-800 dark:border-teal-500'
                          : 'bg-white dark:bg-[#0D131B] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      {score}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div>
            <label
              htmlFor="quality-reviewer"
              className="block text-sm font-medium text-slate-900 dark:text-slate-100 mb-1.5"
            >
              Nome do Avaliador Humano
            </label>
            <input
              id="quality-reviewer"
              type="text"
              value={reviewerName}
              onChange={(e) => setReviewerName(e.target.value)}
              placeholder="Ex.: David Milton (Direção Vocal)"
              maxLength={80}
              className="w-full px-3.5 py-2 text-sm bg-white dark:bg-[#0D131B] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500"
            />
          </div>

          <div className="flex flex-col justify-end space-y-2.5">
            <label className="flex items-start gap-2.5 text-sm text-slate-800 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={humanConfirmed}
                onChange={(e) => setHumanConfirmed(e.target.checked)}
                className="mt-0.5 rounded border-slate-300 dark:border-slate-600 text-teal-600 focus:ring-teal-500"
              />
              <span>
                Confirmo que ouvi o áudio gerado e que estas notas representam uma avaliação humana real.
              </span>
            </label>

            <label className="flex items-start gap-2.5 text-sm text-slate-800 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={approvedForProduction}
                onChange={(e) => setApprovedForProduction(e.target.checked)}
                className="mt-0.5 rounded border-slate-300 dark:border-slate-600 text-teal-600 focus:ring-teal-500"
              />
              <span>Aprovar esta locução para entrega final em produção</span>
            </label>
          </div>
        </div>

        <div>
          <label
            htmlFor="quality-notes"
            className="block text-sm font-medium text-slate-900 dark:text-slate-100 mb-1.5"
          >
            Observações e Notas Técnicas de Pronúncia
          </label>
          <textarea
            id="quality-notes"
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            maxLength={2000}
            placeholder="Registre observações sobre entonação, vogais pré-tônicas, ritmo, pausas ou blocos que precisem de regeneração..."
            className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-[#0D131B] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500"
          />
        </div>

        {error && (
          <p
            className="text-sm text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/70 rounded-lg px-3.5 py-2.5"
            role="alert"
          >
            {error}
          </p>
        )}
        {savedNotice && (
          <p
            className="text-sm text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900/70 rounded-lg px-3.5 py-2.5"
            role="status"
          >
            {savedNotice}
          </p>
        )}

        <div className="flex items-center justify-between gap-4 pt-1">
          <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            Média calculada: {averageScore.toFixed(2)} / 5.00
          </p>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-teal-800 hover:bg-teal-900 dark:bg-teal-600 dark:hover:bg-teal-500 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
          >
            <ClipboardCheck className="w-4 h-4" />
            {saving ? 'Salvando avaliação...' : 'Salvar Avaliação Humana'}
          </button>
        </div>
      </form>
    </section>
  );
};
