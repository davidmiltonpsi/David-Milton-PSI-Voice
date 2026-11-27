import type { QualityEvaluation, QualityMetrics } from './types';

export const QUALITY_METRIC_DEFINITIONS: Array<{
  key: keyof QualityMetrics;
  label: string;
  description: string;
}> = [
  {
    key: 'naturalness',
    label: 'Naturalidade',
    description: 'Quão orgânica e humana soa a locução, sem artefatos robóticos.',
  },
  {
    key: 'clarity',
    label: 'Clareza',
    description: 'Dicção, inteligibilidade das consoantes e limpeza acústica do áudio.',
  },
  {
    key: 'fidelityToText',
    label: 'Fidelidade ao texto original',
    description: 'Leitura exata sem omissões, trocas ou inserção indevida de gírias.',
  },
  {
    key: 'regionalAccuracy',
    label: 'Precisão da pronúncia regional',
    description: 'Autenticidade da cadência e dos fonemas regionais sem caricatura.',
  },
  {
    key: 'fluency',
    label: 'Fluência',
    description: 'Ritmo contínuo, respiração natural e transições suaves entre blocos.',
  },
  {
    key: 'interpretation',
    label: 'Interpretação e atuação',
    description: 'Aderência à emoção, ênfases e pausas instruídas na direção vocal.',
  },
];

export const DEFAULT_QUALITY_METRICS: QualityMetrics = {
  naturalness: 4,
  clarity: 4,
  fidelityToText: 5,
  regionalAccuracy: 4,
  fluency: 4,
  interpretation: 4,
};

export function computeAverageQualityScore(metrics: QualityMetrics): number {
  const values = [
    metrics.naturalness,
    metrics.clarity,
    metrics.fidelityToText,
    metrics.regionalAccuracy,
    metrics.fluency,
    metrics.interpretation,
  ];
  const sum = values.reduce((acc, v) => acc + v, 0);
  return Number((sum / values.length).toFixed(2));
}

export function validateQualityMetrics(metrics: Partial<QualityMetrics>): {
  valid: boolean;
  error?: string;
} {
  for (const def of QUALITY_METRIC_DEFINITIONS) {
    const val = metrics[def.key];
    if (typeof val !== 'number' || !Number.isInteger(val) || val < 1 || val > 5) {
      return {
        valid: false,
        error: `A métrica "${def.label}" deve ser um número inteiro entre 1 e 5.`,
      };
    }
  }
  return { valid: true };
}

/**
 * Enforces the integrity rule: an evaluation can ONLY transition to 'human_evaluated'
 * when a real human reviewer submits explicit scores and confirms their review.
 */
export function createHumanQualityEvaluation(input: {
  reviewerName: string;
  metrics: QualityMetrics;
  notes: string;
  approvedForProduction: boolean;
  humanConfirmed: boolean;
}): QualityEvaluation {
  if (!input.humanConfirmed) {
    throw new Error(
      'Regra de integridade: um sotaque ou áudio nunca pode ser marcado como validado automaticamente sem confirmação humana real.'
    );
  }

  const trimmedReviewer = input.reviewerName.trim();
  if (trimmedReviewer.length < 2) {
    throw new Error('Informe o nome do avaliador humano (mínimo 2 caracteres).');
  }

  const check = validateQualityMetrics(input.metrics);
  if (!check.valid) {
    throw new Error(check.error);
  }

  return {
    status: 'human_evaluated',
    reviewerName: trimmedReviewer.slice(0, 80),
    evaluatedAt: new Date().toISOString(),
    metrics: { ...input.metrics },
    averageScore: computeAverageQualityScore(input.metrics),
    notes: input.notes.trim().slice(0, 2000),
    approvedForProduction: Boolean(input.approvedForProduction),
  };
}
