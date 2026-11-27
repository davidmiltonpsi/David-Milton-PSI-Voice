import React, { useEffect, useRef, useState } from 'react';
import { Download, Pause, Play, Volume2 } from 'lucide-react';

interface AudioPlayerBarProps {
  src: string;
  title: string;
  metadataLine: string;
  downloadWavUrl?: string;
  downloadMp3Url?: string;
  compact?: boolean;
  externalPauseSignal?: number;
  onPlayStart?: () => void;
}

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const AudioPlayerBar: React.FC<AudioPlayerBarProps> = ({
  src,
  title,
  metadataLine,
  downloadWavUrl,
  downloadMp3Url,
  compact = false,
  externalPauseSignal,
  onPlayStart,
}) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(0);
    setErrorMsg(null);
  }, [src]);

  useEffect(() => {
    if (externalPauseSignal && audioRef.current && !audioRef.current.paused) {
      audioRef.current.pause();
      setIsPlaying(false);
    }
  }, [externalPauseSignal]);

  const togglePlay = async () => {
    const audio = audioRef.current;
    if (!audio) return;
    setErrorMsg(null);
    if (audio.paused) {
      onPlayStart?.();
      try {
        await audio.play();
        setIsPlaying(true);
      } catch {
        setErrorMsg('Não foi possível reproduzir este arquivo de áudio.');
      }
    } else {
      audio.pause();
      setIsPlaying(false);
    }
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const audio = audioRef.current;
    if (!audio) return;
    const val = Number(e.target.value);
    audio.currentTime = val;
    setCurrentTime(val);
  };

  return (
    <div
      className={`bg-slate-50 dark:bg-[#0D131B] border border-slate-200 dark:border-slate-800 rounded-lg ${
        compact ? 'p-3' : 'p-4'
      }`}
    >
      <audio
        ref={audioRef}
        src={src}
        preload="metadata"
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d)) setDuration(d);
        }}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onEnded={() => setIsPlaying(false)}
        onPause={() => setIsPlaying(false)}
        onPlay={() => setIsPlaying(true)}
        onError={() => setErrorMsg('Falha ao carregar fluxo de áudio.')}
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <button
            type="button"
            onClick={togglePlay}
            aria-label={isPlaying ? `Pausar ${title}` : `Reproduzir ${title}`}
            className="w-10 h-10 rounded-lg bg-teal-800 hover:bg-teal-900 dark:bg-teal-600 dark:hover:bg-teal-500 text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-teal-500 dark:focus-visible:ring-offset-[#0D131B]"
          >
            {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
          </button>

          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                {title}
              </p>
              <span className="font-mono text-xs tabular-nums text-slate-600 dark:text-slate-400 shrink-0">
                {formatTime(currentTime)} / {formatTime(duration)}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
              {metadataLine}
            </p>
          </div>
        </div>

        {(downloadWavUrl || downloadMp3Url) && (
          <div className="flex items-center gap-2 shrink-0">
            {downloadWavUrl && (
              <a
                href={downloadWavUrl}
                download
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-[#151D28] border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                WAV PCM
              </a>
            )}
            {downloadMp3Url && (
              <a
                href={downloadMp3Url}
                download
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-teal-900 dark:text-teal-200 bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 hover:bg-teal-100 dark:hover:bg-teal-900/60 rounded-md transition-colors whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                MP3
              </a>
            )}
          </div>
        )}
      </div>

      <div className="mt-3 flex items-center gap-2.5">
        <Volume2 className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" aria-hidden="true" />
        <input
          type="range"
          min={0}
          max={duration > 0 ? duration : 1}
          step={0.05}
          value={Math.min(currentTime, duration || 1)}
          onChange={handleSeek}
          aria-label={`Linha do tempo de ${title}`}
          className="w-full h-1.5 bg-slate-200 dark:bg-slate-800 rounded-lg cursor-pointer"
        />
      </div>

      {errorMsg && (
        <p className="mt-2 text-xs text-red-700 dark:text-red-400 font-medium" role="alert">
          {errorMsg}
        </p>
      )}
    </div>
  );
};
