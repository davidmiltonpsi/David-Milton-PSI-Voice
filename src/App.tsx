import { useCallback, useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import {
  fetchConfigStatus,
  fetchGoogleCloudVoices,
  fetchLabComparisons,
  fetchProjects,
} from './lib/api';
import type {
  AccentLabComparison,
  EngineConfigStatus,
  GoogleCloudVoicesResponse,
  StudioProjectRecord,
} from './shared/types';
import { AccentLabWorkspace } from './components/AccentLabWorkspace';
import { DiagnosticsWorkspace } from './components/DiagnosticsWorkspace';
import { HistoryWorkspace } from './components/HistoryWorkspace';
import { StudioWorkspace } from './components/StudioWorkspace';
import { TopBar, type WorkspaceTab } from './components/TopBar';
import { VoicesCatalogWorkspace } from './components/VoicesCatalogWorkspace';
import {
  isEditableEventTarget,
  resolveWorkspaceTabShortcut,
} from './shared/shortcuts';

export default function App() {
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    try {
      const saved = window.localStorage.getItem('bvs_theme');
      if (saved === 'light' || saved === 'dark') return saved;
    } catch {
      // Ignore storage access errors
    }
    return 'dark';
  });
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('studio');
  const [configStatus, setConfigStatus] = useState<EngineConfigStatus | null>(null);
  const [cloudVoices, setCloudVoices] = useState<GoogleCloudVoicesResponse | null>(null);
  const [loadingCloud, setLoadingCloud] = useState(false);
  const [projects, setProjects] = useState<StudioProjectRecord[]>([]);
  const [activeProject, setActiveProject] = useState<StudioProjectRecord | null>(null);
  const [comparisons, setComparisons] = useState<AccentLabComparison[]>([]);
  const [sessionResetKey, setSessionResetKey] = useState(0);
  const [selectedVoicePreset, setSelectedVoicePreset] = useState<{
    engine: 'gemini' | 'google-cloud';
    voiceId: string;
    nonce: number;
  } | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      window.localStorage.setItem('bvs_theme', theme);
    } catch {
      // Ignore storage errors
    }
  }, [theme]);

  const loadInitialData = useCallback(async () => {
    try {
      const [status, cloud, projRes, labRes] = await Promise.all([
        fetchConfigStatus(),
        fetchGoogleCloudVoices(false),
        fetchProjects(),
        fetchLabComparisons(),
      ]);
      setConfigStatus(status);
      setCloudVoices(cloud);
      setProjects(projRes.projects);
      if (projRes.projects.length > 0) {
        setActiveProject((prev) => prev ?? projRes.projects[0]);
      }
      setComparisons(labRes.comparisons);
    } catch (err) {
      console.error('Erro ao inicializar Brasil Voice Studio:', err);
    }
  }, []);

  useEffect(() => {
    loadInitialData();
  }, [loadInitialData]);

  const handleRefreshCloudVoices = async () => {
    setLoadingCloud(true);
    try {
      const data = await fetchGoogleCloudVoices(true);
      setCloudVoices(data);
    } finally {
      setLoadingCloud(false);
    }
  };

  const handleProjectCreated = (project: StudioProjectRecord) => {
    setActiveProject(project);
    setProjects((prev) => [project, ...prev.filter((p) => p.id !== project.id)]);
  };

  const handleProjectUpdated = (updated: StudioProjectRecord) => {
    setActiveProject((prev) => (prev?.id === updated.id ? updated : prev));
    setProjects((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
  };

  const handleProjectDeleted = (projectId: string) => {
    setProjects((prev) => prev.filter((p) => p.id !== projectId));
    setActiveProject((prev) => (prev?.id === projectId ? null : prev));
  };

  const handleComparisonCreated = (comp: AccentLabComparison) => {
    setComparisons((prev) => [comp, ...prev]);
  };

  const handleSelectTab = useCallback((tab: WorkspaceTab) => {
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      const targetTab = resolveWorkspaceTabShortcut({
        key: event.key,
        code: event.code,
        ctrlKey: event.ctrlKey,
        altKey: event.altKey,
        metaKey: event.metaKey,
        shiftKey: event.shiftKey,
        isAltGraph:
          typeof event.getModifierState === 'function' &&
          event.getModifierState('AltGraph'),
        isEditableTarget: isEditableEventTarget(event.target),
      });
      if (targetTab) {
        event.preventDefault();
        handleSelectTab(targetTab);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleSelectTab]);

  const handleNewSession = () => {
    setActiveProject(null);
    setSessionResetKey((k) => k + 1);
    handleSelectTab('studio');
  };

  const handleOpenProjectInStudio = (project: StudioProjectRecord) => {
    setActiveProject(project);
    handleSelectTab('studio');
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F7F8] dark:bg-[#0B0F14] text-slate-900 dark:text-slate-100 transition-colors">
      <TopBar
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        onNewSession={handleNewSession}
      />

      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {activeTab === 'studio' && (
          <StudioWorkspace
            configStatus={configStatus}
            cloudVoices={cloudVoices}
            activeProject={activeProject}
            onProjectCreated={handleProjectCreated}
            onProjectUpdated={handleProjectUpdated}
            sessionResetKey={sessionResetKey}
            selectedVoicePreset={selectedVoicePreset}
          />
        )}

        {activeTab === 'lab' && (
          <AccentLabWorkspace
            comparisons={comparisons}
            onComparisonCreated={handleComparisonCreated}
          />
        )}

        {activeTab === 'voices' && (
          <VoicesCatalogWorkspace
            cloudVoices={cloudVoices}
            loadingCloud={loadingCloud}
            onRefreshCloudVoices={handleRefreshCloudVoices}
            onUseVoiceInStudio={(engine, voiceId) => {
              setSelectedVoicePreset({ engine, voiceId, nonce: Date.now() });
              handleSelectTab('studio');
            }}
          />
        )}

        {activeTab === 'history' && (
          <HistoryWorkspace
            projects={projects}
            onOpenProject={handleOpenProjectInStudio}
            onProjectDeleted={handleProjectDeleted}
            onGoToStudio={() => handleSelectTab('studio')}
          />
        )}

        {activeTab === 'diagnostics' && (
          <DiagnosticsWorkspace configStatus={configStatus} />
        )}
      </main>

      <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10161F] mt-12">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
          <span>Brasil Voice Studio · Português Brasileiro (pt-BR)</span>
          <div className="flex flex-wrap items-center gap-4">
            <span>
              Atalhos: Ctrl+1–5 · Gemini TTS · Google Cloud TTS · WAV PCM 24 kHz &amp; MP3 192 kbps
            </span>
            <button
              type="button"
              onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800/80 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 rounded-md transition-colors whitespace-nowrap cursor-pointer"
            >
              {theme === 'dark' ? (
                <>
                  <Sun className="w-3.5 h-3.5 text-amber-400" />
                  Tema Claro
                </>
              ) : (
                <>
                  <Moon className="w-3.5 h-3.5 text-slate-600" />
                  Tema Escuro
                </>
              )}
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
