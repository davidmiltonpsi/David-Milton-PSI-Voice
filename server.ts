import 'dotenv/config';
import express from 'express';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import {
  DEFAULT_DIRECTION,
  GEMINI_OFFICIAL_VOICES,
  GEMINI_TTS_MODELS,
  REGIONAL_ACCENT_PROFILES,
} from './src/shared/accentEngine';
import { createHumanQualityEvaluation } from './src/shared/qualityRules';
import { chunkLongText, summarizeChunks } from './src/shared/textChunker';
import type {
  DirectionSettings,
  EngineConfigStatus,
  RegionalAccentId,
  TtsEngineId,
} from './src/shared/types';
import { transcribeAudioBuffer } from './server/adapters/geminiTtsAdapter';
import {
  discoverGoogleCloudVoices,
  isGoogleCloudTtsConfigured,
} from './server/adapters/googleCloudTtsAdapter';
import {
  createBlocksZipArchive,
  encodeWavToMp3,
  isFfmpegAvailable,
} from './server/audioProcessor';
import { isGeminiConfigured } from './server/geminiClient';
import {
  assertSafeId,
  deleteProject,
  getProjectById,
  listLabComparisons,
  listProjects,
  readAudioFile,
  saveAudioFile,
  updateProjectEvaluation,
} from './server/storageStore';
import {
  generateFullStudioProject,
  regenerateSingleChunk,
  runAccentLabComparison,
  runMandatoryDiagnosticTest,
} from './server/ttsOrchestrator';

const PORT = 3000;
const REFERENCE_AUDIO_REL = path.join('public', 'assets', 'aistudio', 'David_186fee74.mp3');
const REFERENCE_AUDIO_PUBLIC_URL = '/assets/aistudio/David_186fee74.mp3';

function sanitizeFilename(input: string): string {
  return (
    input
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 60) || 'brasil_voice_studio'
  );
}

async function createApp() {
  const app = express();
  app.use(express.json({ limit: '4mb' }));

  // Serve static public assets (including uploaded reference audio)
  app.use('/assets', express.static(path.resolve(process.cwd(), 'public', 'assets')));

  // 1. Engine & Environment Status (never exposes secret values)
  app.get('/api/config/status', async (_req, res) => {
    try {
      const ffmpegAvailable = await isFfmpegAvailable();
      let referenceAudioAvailable = false;
      try {
        await fs.access(path.resolve(process.cwd(), REFERENCE_AUDIO_REL));
        referenceAudioAvailable = true;
      } catch {
        referenceAudioAvailable = false;
      }

      const payload: EngineConfigStatus = {
        geminiConfigured: isGeminiConfigured(),
        googleCloudTtsConfigured: isGoogleCloudTtsConfigured(),
        ffmpegAvailable,
        referenceAudioAvailable,
        referenceAudioUrl: REFERENCE_AUDIO_PUBLIC_URL,
        referenceAudioName: 'David_186fee74.mp3',
        storageMode: 'local-studio-store',
        firebaseConfigured: false,
        defaultGeminiModel: 'gemini-3.8-flash-tts',
        availableGeminiModels: GEMINI_TTS_MODELS,
      };
      res.json(payload);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Erro interno.' });
    }
  });

  // 2. Official Gemini TTS voices & regional accent profiles
  app.get('/api/voices/gemini', (_req, res) => {
    res.json({
      models: GEMINI_TTS_MODELS,
      voices: GEMINI_OFFICIAL_VOICES,
      accents: REGIONAL_ACCENT_PROFILES,
    });
  });

  // 3. Dynamic Google Cloud Text-to-Speech Voice Discovery
  app.get('/api/voices/google-cloud', async (req, res) => {
    try {
      const forceRefresh = req.query.refresh === '1' || req.query.refresh === 'true';
      const data = await discoverGoogleCloudVoices(forceRefresh);
      res.json(data);
    } catch (err) {
      res.status(502).json({
        configured: isGoogleCloudTtsConfigured(),
        totalCount: 0,
        voices: [],
        tiers: {},
        error: err instanceof Error ? err.message : 'Falha ao consultar Google Cloud TTS.',
      });
    }
  });

  // 4. Transcribe user's attached reference audio (David_186fee74.mp3) via gemini-3.5-transcribe
  app.post('/api/transcribe/reference', async (_req, res) => {
    try {
      const absPath = path.resolve(process.cwd(), REFERENCE_AUDIO_REL);
      const buffer = await fs.readFile(absPath);
      const transcript = await transcribeAudioBuffer(buffer, 'audio/mp3');
      res.json({
        filename: 'David_186fee74.mp3',
        model: 'gemini-3.5-transcribe',
        transcript,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Falha ao transcrever o áudio de referência.',
      });
    }
  });

  // 5. Intelligent Long-Text Chunk Preview
  app.post('/api/chunk-preview', (req, res) => {
    try {
      const text = typeof req.body?.text === 'string' ? req.body.text : '';
      const engine: TtsEngineId =
        req.body?.engine === 'google-cloud' ? 'google-cloud' : 'gemini';
      const speakingRate =
        typeof req.body?.speakingRate === 'number' ? req.body.speakingRate : 1.0;

      const chunks = chunkLongText(text, engine, undefined, speakingRate);
      const summary = summarizeChunks(chunks);
      res.json({ chunks, summary });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro na análise de blocos.' });
    }
  });

  // 6. Full Project Synthesis (Single-speaker or Multi-speaker, Long-text Chunking + Stitching)
  app.post('/api/tts/generate', async (req, res) => {
    try {
      const body = req.body ?? {};
      const title = typeof body.title === 'string' ? body.title : 'Produção de Voz pt-BR';
      const scriptText = typeof body.scriptText === 'string' ? body.scriptText : '';
      const speakerMode = body.speakerMode === 'multi' ? 'multi' : 'single';
      const engine: TtsEngineId = body.engine === 'google-cloud' ? 'google-cloud' : 'gemini';
      const model =
        typeof body.model === 'string' && body.model.trim()
          ? body.model.trim()
          : 'gemini-3.8-flash-tts';
      const voiceId = typeof body.voiceId === 'string' && body.voiceId.trim() ? body.voiceId.trim() : 'Kore';

      const direction: DirectionSettings = {
        ...DEFAULT_DIRECTION,
        ...(typeof body.direction === 'object' && body.direction ? body.direction : {}),
      };

      const project = await generateFullStudioProject({
        title,
        scriptText,
        speakerMode,
        engine,
        model,
        voiceId,
        direction,
        multiSpeaker: speakerMode === 'multi' ? body.multiSpeaker : undefined,
      });

      res.status(201).json(project);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Falha na síntese de áudio.';
      const status = msg.includes('não pode estar vazio') || msg.includes('desconhecid') ? 400 : 500;
      res.status(status).json({ error: msg });
    }
  });

  // 7. Regenerate a single chunk without reprocessing the entire script
  app.post('/api/tts/regenerate-chunk', async (req, res) => {
    try {
      const projectId = assertSafeId(String(req.body?.projectId ?? ''), 'projectId');
      const chunkIndex = Number(req.body?.chunkIndex);
      if (!Number.isInteger(chunkIndex) || chunkIndex < 0) {
        res.status(400).json({ error: 'chunkIndex inválido.' });
        return;
      }

      const updated = await regenerateSingleChunk({
        projectId,
        chunkIndex,
        overrideText: typeof req.body?.overrideText === 'string' ? req.body.overrideText : undefined,
        overrideDirection:
          typeof req.body?.overrideDirection === 'object' && req.body.overrideDirection
            ? { ...DEFAULT_DIRECTION, ...req.body.overrideDirection }
            : undefined,
      });

      res.json(updated);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Falha ao regenerar bloco.',
      });
    }
  });

  // 8. Laboratório de Sotaques (up to 4 accents side-by-side)
  app.get('/api/lab/comparisons', async (_req, res) => {
    try {
      const items = await listLabComparisons();
      res.json({ comparisons: items });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Erro ao listar comparações.' });
    }
  });

  app.post('/api/lab/compare', async (req, res) => {
    try {
      const body = req.body ?? {};
      const sentence = typeof body.sentence === 'string' ? body.sentence : '';
      const accentIds: RegionalAccentId[] = Array.isArray(body.accentIds)
        ? body.accentIds.filter((a: unknown): a is RegionalAccentId => typeof a === 'string')
        : [];
      const engine: TtsEngineId = body.engine === 'google-cloud' ? 'google-cloud' : 'gemini';
      const model =
        typeof body.model === 'string' && body.model.trim()
          ? body.model.trim()
          : 'gemini-3.8-flash-tts';
      const voiceId = typeof body.voiceId === 'string' && body.voiceId.trim() ? body.voiceId.trim() : 'Kore';
      const gender = body.gender === 'MALE' ? 'MALE' : 'FEMALE';

      const comparison = await runAccentLabComparison({
        sentence,
        accentIds,
        gender,
        engine,
        model,
        voiceId,
        direction: typeof body.direction === 'object' ? body.direction : undefined,
      });

      res.status(201).json(comparison);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Falha ao gerar amostras comparativas.';
      const status = msg.includes('Selecione') || msg.includes('Informe') ? 400 : 500;
      res.status(status).json({ error: msg });
    }
  });

  // 9. Audio Streaming & Real Transcoding Download (WAV PCM or real MP3 via libmp3lame)
  app.get('/api/audio/:fileId', async (req, res) => {
    try {
      const fileId = assertSafeId(req.params.fileId, 'fileId');
      const format = req.query.format === 'mp3' ? 'mp3' : 'wav';
      const isDownload = req.query.download === '1' || req.query.download === 'true';
      const customName =
        typeof req.query.name === 'string' && req.query.name.trim()
          ? sanitizeFilename(req.query.name.trim())
          : fileId;

      if (format === 'wav') {
        const wavBuf = await readAudioFile(fileId, 'wav');
        if (!wavBuf) {
          res.status(404).json({ error: 'Arquivo de áudio WAV não encontrado.' });
          return;
        }
        res.setHeader('Content-Type', 'audio/wav');
        res.setHeader('Content-Length', String(wavBuf.length));
        res.setHeader('Cache-Control', 'private, max-age=3600');
        if (isDownload) {
          res.setHeader('Content-Disposition', `attachment; filename="${customName}.wav"`);
        }
        res.send(wavBuf);
        return;
      }

      // Real MP3 transcoding (cached once encoded)
      let mp3Buf = await readAudioFile(fileId, 'mp3');
      if (!mp3Buf) {
        const wavBuf = await readAudioFile(fileId, 'wav');
        if (!wavBuf) {
          res.status(404).json({ error: 'Arquivo base WAV não encontrado para codificação MP3.' });
          return;
        }
        mp3Buf = await encodeWavToMp3(wavBuf, 192);
        await saveAudioFile(fileId, 'mp3', mp3Buf);
      }

      res.setHeader('Content-Type', 'audio/mpeg');
      res.setHeader('Content-Length', String(mp3Buf.length));
      res.setHeader('Cache-Control', 'private, max-age=3600');
      if (isDownload) {
        res.setHeader('Content-Disposition', `attachment; filename="${customName}.mp3"`);
      }
      res.send(mp3Buf);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Erro ao servir áudio.' });
    }
  });

  // 10. ZIP Export of all individual blocks (WAV PCM or real MP3) + manifest.json
  app.get('/api/projects/:projectId/export/zip', async (req, res) => {
    try {
      const projectId = assertSafeId(req.params.projectId, 'projectId');
      const format = req.query.format === 'mp3' ? 'mp3' : 'wav';
      const project = await getProjectById(projectId);
      if (!project) {
        res.status(404).json({ error: 'Projeto não encontrado.' });
        return;
      }

      const blocks: Array<{ filename: string; buffer: Buffer }> = [];
      for (const chunk of project.chunks) {
        const padded = String(chunk.order).padStart(2, '0');
        if (format === 'wav') {
          const buf = await readAudioFile(chunk.fileId, 'wav');
          if (!buf) {
            throw new Error(`Bloco ${chunk.order} ausente no armazenamento.`);
          }
          blocks.push({ filename: `bloco_${padded}_${chunk.accentId}.wav`, buffer: buf });
        } else {
          let mp3Buf = await readAudioFile(chunk.fileId, 'mp3');
          if (!mp3Buf) {
            const wavBuf = await readAudioFile(chunk.fileId, 'wav');
            if (!wavBuf) throw new Error(`Bloco ${chunk.order} ausente no armazenamento.`);
            mp3Buf = await encodeWavToMp3(wavBuf, 192);
            await saveAudioFile(chunk.fileId, 'mp3', mp3Buf);
          }
          blocks.push({ filename: `bloco_${padded}_${chunk.accentId}.mp3`, buffer: mp3Buf });
        }
      }

      const zipBuffer = await createBlocksZipArchive({
        projectTitle: project.title,
        format,
        manifest: {
          projectId: project.id,
          title: project.title,
          createdAt: project.createdAt,
          engine: project.engine,
          model: project.model,
          voice: project.voiceName,
          accent: project.direction.accentId,
          exportFormat: format.toUpperCase(),
          blockCount: project.chunks.length,
          totalDurationSec: project.mergedDurationSec,
          blocks: project.chunks.map((c) => ({
            order: c.order,
            charCount: c.charCount,
            byteCount: c.byteCount,
            durationSec: c.durationSec,
            textPreview: c.text.slice(0, 120),
          })),
        },
        blocks,
      });

      const safeTitle = sanitizeFilename(project.title);
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Length', String(zipBuffer.length));
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${safeTitle}_blocos_${format}.zip"`
      );
      res.send(zipBuffer);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Erro ao gerar ZIP.' });
    }
  });

  // 11. Projects & Generation History CRUD
  app.get('/api/projects', async (_req, res) => {
    try {
      const projects = await listProjects();
      res.json({ projects });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Erro ao listar projetos.' });
    }
  });

  app.get('/api/projects/:projectId', async (req, res) => {
    try {
      const projectId = assertSafeId(req.params.projectId, 'projectId');
      const project = await getProjectById(projectId);
      if (!project) {
        res.status(404).json({ error: 'Projeto não encontrado.' });
        return;
      }
      res.json(project);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao buscar projeto.' });
    }
  });

  app.delete('/api/projects/:projectId', async (req, res) => {
    try {
      const projectId = assertSafeId(req.params.projectId, 'projectId');
      const deleted = await deleteProject(projectId);
      if (!deleted) {
        res.status(404).json({ error: 'Projeto não encontrado.' });
        return;
      }
      res.json({ deleted: true, projectId });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao excluir projeto.' });
    }
  });

  // 12. Quality Evaluation Panel (strictly requires real human confirmation)
  app.post('/api/projects/:projectId/evaluation', async (req, res) => {
    try {
      const projectId = assertSafeId(req.params.projectId, 'projectId');
      const body = req.body ?? {};
      const evaluation = createHumanQualityEvaluation({
        reviewerName: typeof body.reviewerName === 'string' ? body.reviewerName : '',
        metrics: body.metrics,
        notes: typeof body.notes === 'string' ? body.notes : '',
        approvedForProduction: Boolean(body.approvedForProduction),
        humanConfirmed: Boolean(body.humanConfirmed),
      });

      const updated = await updateProjectEvaluation(projectId, evaluation);
      res.json(updated);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Erro ao salvar avaliação humana.',
      });
    }
  });

  // 13. Mandatory Tests Live Runner
  app.post('/api/diagnostics/run-test', async (req, res) => {
    try {
      const testId = typeof req.body?.testId === 'string' ? req.body.testId.trim() : '';
      if (!testId) {
        res.status(400).json({ error: 'testId é obrigatório.' });
        return;
      }
      const result = await runMandatoryDiagnosticTest(testId);
      res.json(result);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Erro ao executar teste diagnóstico.',
      });
    }
  });

  // Mount Vite middleware in dev or serve static dist in production
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Brasil Voice Studio running at http://localhost:${PORT}`);
  });
}

createApp().catch((err) => {
  console.error('Failed to start Brasil Voice Studio server:', err);
  process.exit(1);
});
