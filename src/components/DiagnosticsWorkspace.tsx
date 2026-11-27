import React, { useState } from 'react';
import { CheckCircle2, Loader2, Play, ShieldAlert, XCircle } from 'lucide-react';
import type { DiagnosticTestResult, EngineConfigStatus } from '../shared/types';
import { executeDiagnosticTest } from '../lib/api';

interface DiagnosticsWorkspaceProps {
  configStatus: EngineConfigStatus | null;
}

const MANDATORY_TESTS: Array<{
  id: string;
  label: string;
  category: string;
  description: string;
}> = [
  {
    id: 'male-voice',
    label: 'Geração de Voz Masculina',
    category: 'Vozes',
    description: 'Sintetiza pt-BR real usando voz masculina (Charon) em gemini-3.8-flash-tts e verifica RIFF WAV.',
  },
  {
    id: 'female-voice',
    label: 'Geração de Voz Feminina',
    category: 'Vozes',
    description: 'Sintetiza pt-BR real usando voz feminina (Kore) em gemini-3.8-flash-tts e verifica RIFF WAV.',
  },
  {
    id: 'pt-br-verification',
    label: 'Verificação de Saída pt-BR',
    category: 'Idioma',
    description: 'Valida saída em português brasileiro com vogais nasais, acentuação e cadência nacional.',
  },
  {
    id: 'accent-carioca',
    label: 'Perfil de Sotaque Carioca',
    category: 'Sotaques',
    description: 'Gera amostra real com perfil Carioca (Rio de Janeiro) sem caricatura e sem gírias externas.',
  },
  {
    id: 'accent-mineiro',
    label: 'Perfil de Sotaque Mineiro',
    category: 'Sotaques',
    description: 'Gera amostra real com perfil Mineiro (Minas Gerais) com cadência melódica natural.',
  },
  {
    id: 'accent-paulista',
    label: 'Perfil de Sotaque Paulista',
    category: 'Sotaques',
    description: 'Gera amostra real com perfil Paulista (São Paulo) com S alveolar limpo.',
  },
  {
    id: 'accent-gaucho',
    label: 'Perfil de Sotaque Gaúcho',
    category: 'Sotaques',
    description: 'Gera amostra real com perfil Gaúcho (Rio Grande do Sul) com vogais finais definidas.',
  },
  {
    id: 'long-text-stitch',
    label: 'Fragmentação de Texto Longo (10k+) e Emenda',
    category: 'Pipeline',
    description: 'Divide roteiro de 10.000+ caracteres respeitando limites de bytes/chars e emenda 2 blocos reais em WAV.',
  },
  {
    id: 'wav-export',
    label: 'Exportação e Verificação WAV PCM',
    category: 'Exportação',
    description: 'Valida cabeçalho RIFF/WAVE, audioFormat=1 (PCM linear), 16-bit e taxa de amostragem.',
  },
  {
    id: 'mp3-export',
    label: 'Exportação e Codificação Real MP3',
    category: 'Exportação',
    description: 'Transcodifica WAV para MP3 via libmp3lame (192 kbps) e verifica cabeçalho ID3/MPEG real.',
  },
  {
    id: 'api-error-handling',
    label: 'Tratamento de Falha e Erro de API',
    category: 'Resiliência',
    description: 'Confirma rejeição limpa e propagação de erro em solicitação inválida sem fallback falso.',
  },
];

export const DiagnosticsWorkspace: React.FC<DiagnosticsWorkspaceProps> = ({
  configStatus,
}) => {
  const [results, setResults] = useState<Record<string, DiagnosticTestResult>>({});
  const [runningId, setRunningId] = useState<string | null>(null);
  const [runningAll, setRunningAll] = useState(false);

  const runSingle = async (testId: string) => {
    setRunningId(testId);
    try {
      const res = await executeDiagnosticTest(testId);
      setResults((prev) => ({ ...prev, [testId]: res }));
    } catch (err) {
      setResults((prev) => ({
        ...prev,
        [testId]: {
          testId,
          name: testId,
          status: 'failed',
          durationMs: 0,
          summary: err instanceof Error ? err.message : 'Erro ao executar teste.',
          details: {},
        },
      }));
    } finally {
      setRunningId(null);
    }
  };

  const runAllTests = async () => {
    setRunningAll(true);
    for (const item of MANDATORY_TESTS) {
      setRunningId(item.id);
      try {
        const res = await executeDiagnosticTest(item.id);
        setResults((prev) => ({ ...prev, [item.id]: res }));
      } catch (err) {
        setResults((prev) => ({
          ...prev,
          [item.id]: {
            testId: item.id,
            name: item.label,
            status: 'failed',
            durationMs: 0,
            summary: err instanceof Error ? err.message : 'Falha na execução.',
            details: {},
          },
        }));
      }
    }
    setRunningId(null);
    setRunningAll(false);
  };

  const passedCount = Object.values(results).filter((r) => r.status === 'passed').length;
  const totalRun = Object.keys(results).length;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            Testes Obrigatórios e Transparência de Configuração
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Execute verificações reais de ponta a ponta nos motores TTS, perfis regionais, emenda de textos longos, codificação WAV/MP3 e propagação de erros.
          </p>
        </div>

        <div className="flex items-center gap-3">
          {totalRun > 0 && (
            <span className="font-mono text-xs tabular-nums text-slate-600 dark:text-slate-400">
              {passedCount} / {totalRun} aprovados
            </span>
          )}
          <button
            type="button"
            onClick={runAllTests}
            disabled={runningAll || runningId !== null}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-teal-800 hover:bg-teal-900 dark:bg-teal-600 dark:hover:bg-teal-500 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            {runningAll ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Executando suíte...
              </>
            ) : (
              <>
                <Play className="w-4 h-4" />
                Executar Todos os 11 Testes
              </>
            )}
          </button>
        </div>
      </div>

      {/* 11 Mandatory Tests Matrix */}
      <section className="bg-white dark:bg-[#121821] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="divide-y divide-slate-200 dark:divide-slate-800">
          {MANDATORY_TESTS.map((item, idx) => {
            const res = results[item.id];
            const isRunning = runningId === item.id;

            return (
              <div key={item.id} className="p-4 sm:p-5 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1 max-w-2xl">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs tabular-nums text-slate-400 dark:text-slate-500">
                        {String(idx + 1).padStart(2, '0')}.
                      </span>
                      <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {item.label}
                      </h2>
                      <span className="text-xs text-slate-400 dark:text-slate-600" aria-hidden="true">
                        ·
                      </span>
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        {item.category}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400">{item.description}</p>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    {res && (
                      <span
                        className={`inline-flex items-center gap-1.5 text-xs font-semibold font-mono tabular-nums ${
                          res.status === 'passed'
                            ? 'text-emerald-800 dark:text-emerald-400'
                            : res.status === 'needs_config'
                              ? 'text-amber-800 dark:text-amber-400'
                              : 'text-red-700 dark:text-red-400'
                        }`}
                      >
                        {res.status === 'passed' && <CheckCircle2 className="w-4 h-4" />}
                        {res.status === 'needs_config' && <ShieldAlert className="w-4 h-4" />}
                        {res.status === 'failed' && <XCircle className="w-4 h-4" />}
                        {res.status === 'passed'
                          ? `OK (${res.durationMs} ms)`
                          : res.status === 'needs_config'
                            ? 'Requer Config'
                            : 'Falhou'}
                      </span>
                    )}

                    <button
                      type="button"
                      onClick={() => runSingle(item.id)}
                      disabled={isRunning || runningAll}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-100 bg-white dark:bg-[#0D131B] border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 rounded-md transition-colors cursor-pointer"
                    >
                      {isRunning ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Play className="w-3.5 h-3.5" />
                      )}
                      {isRunning ? 'Testando...' : 'Testar'}
                    </button>
                  </div>
                </div>

                {res && (
                  <div className="bg-slate-50 dark:bg-[#0D131B] border border-slate-200 dark:border-slate-800 rounded-lg p-3.5 space-y-2.5">
                    <p className="text-xs text-slate-800 dark:text-slate-200 font-medium">
                      {res.summary}
                    </p>
                    {(res.audioUrl || res.mp3Url) && (
                      <div className="flex flex-wrap items-center gap-3">
                        <audio
                          controls
                          preload="metadata"
                          src={res.audioUrl || res.mp3Url}
                          aria-label={`Áudio do teste ${item.label}`}
                          className="h-9 max-w-sm"
                        />
                        {res.audioUrl && (
                          <a
                            href={`${res.audioUrl}&download=1`}
                            download
                            className="text-xs font-medium text-slate-700 dark:text-slate-300 underline underline-offset-2"
                          >
                            Baixar WAV
                          </a>
                        )}
                        {res.mp3Url && (
                          <a
                            href={`${res.mp3Url}&download=1`}
                            download
                            className="text-xs font-medium text-teal-800 dark:text-teal-400 underline underline-offset-2"
                          >
                            Baixar MP3
                          </a>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Configuration Transparency & External Setup Guide */}
      <section className="bg-white dark:bg-[#121821] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
        <div>
          <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-50">
            Transparência de Serviços e Guia de Credenciais
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Todas as chamadas às APIs externas ocorrem exclusivamente no backend Node.js. Nenhuma chave secreta é enviada ao navegador.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
          <div className="space-y-2">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              1. Gemini TTS API ({configStatus?.geminiConfigured ? 'Configurada' : 'Pendente'})
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Usa os modelos oficiais{' '}
              <code className="font-mono text-slate-800 dark:text-slate-200">
                gemini-3.8-flash-tts
              </code>
              ,{' '}
              <code className="font-mono text-slate-800 dark:text-slate-200">
                gemini-3.8-flash-lite-tts
              </code>{' '}
              e{' '}
              <code className="font-mono text-slate-800 dark:text-slate-200">
                gemini-3.5-transcribe
              </code>{' '}
              via SDK oficial{' '}
              <code className="font-mono text-slate-800 dark:text-slate-200">@google/genai</code> no
              servidor.
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Variável de ambiente no servidor:{' '}
              <code className="font-mono text-slate-700 dark:text-slate-300">GEMINI_API_KEY</code>{' '}
              (gerenciada no painel{' '}
              <strong className="text-slate-700 dark:text-slate-200">Settings &gt; Secrets</strong>).
            </p>
          </div>

          <div className="space-y-2">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              2. Google Cloud Text-to-Speech API (
              {configStatus?.googleCloudTtsConfigured ? 'Configurada' : 'Opcional / Não configurada'})
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Para habilitar a descoberta dinâmica de vozes{' '}
              <strong className="text-slate-800 dark:text-slate-200">Chirp 3 HD</strong>,{' '}
              <strong className="text-slate-800 dark:text-slate-200">Neural2</strong> e{' '}
              <strong className="text-slate-800 dark:text-slate-200">WaveNet</strong> (pt-BR):
            </p>
            <ol className="text-xs text-slate-600 dark:text-slate-400 space-y-1 list-decimal list-inside">
              <li>
                Ative{' '}
                <strong className="text-slate-800 dark:text-slate-200">
                  Cloud Text-to-Speech API
                </strong>{' '}
                no Google Cloud Console.
              </li>
              <li>Gere uma chave de API restrita ou token OAuth2 de conta de serviço.</li>
              <li>
                Defina{' '}
                <code className="font-mono text-slate-800 dark:text-slate-200">
                  GOOGLE_CLOUD_TTS_API_KEY
                </code>{' '}
                (ou{' '}
                <code className="font-mono text-slate-800 dark:text-slate-200">
                  GOOGLE_CLOUD_TTS_ACCESS_TOKEN
                </code>
                ) em{' '}
                <strong className="text-slate-800 dark:text-slate-200">Settings &gt; Secrets</strong>.
              </li>
            </ol>
          </div>

          <div className="space-y-2">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              3. Codificação Real de Áudio (WAV PCM, MP3 e ZIP)
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Status do FFmpeg no servidor:{' '}
              <strong className="text-slate-900 dark:text-slate-100">
                {configStatus?.ffmpegAvailable ? 'Disponível (libmp3lame + pcm_s16le)' : 'Indisponível'}
              </strong>
              . A exportação MP3 executa transcodificação real em 192 kbps CBR; blocos longos são unidos em PCM linear 16-bit 24 kHz com respiro configurável.
            </p>
          </div>

          <div className="space-y-2">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              4. Persistência de Projetos, Histórico e Áudio
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Como o provisionamento do Firebase foi recusado nesta sessão, projetos, avaliações humanas, comparações do Laboratório e arquivos WAV/MP3 são persistidos no armazenamento do servidor (
              <code className="font-mono text-slate-800 dark:text-slate-200">.studio-data/</code>). Caso deseje ativar Firebase Authentication, Cloud Firestore e Cloud Storage futuramente, basta aprovar o provisionamento Firebase no AI Studio.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
};
