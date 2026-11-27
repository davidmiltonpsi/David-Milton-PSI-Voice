import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import type {
  AccentLabComparison,
  QualityEvaluation,
  StudioProjectRecord,
} from '../src/shared/types';

const DATA_ROOT = path.resolve(process.cwd(), '.studio-data');
const AUDIO_DIR = path.join(DATA_ROOT, 'audio');
const PROJECTS_FILE = path.join(DATA_ROOT, 'projects.json');
const LAB_FILE = path.join(DATA_ROOT, 'lab-comparisons.json');

const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]{4,80}$/;

async function ensureDirs(): Promise<void> {
  await fs.mkdir(AUDIO_DIR, { recursive: true });
}

export function assertSafeId(id: string, label = 'ID'): string {
  if (typeof id !== 'string' || !SAFE_ID_REGEX.test(id)) {
    throw new Error(`${label} inválido.`);
  }
  return id;
}

function resolveConfinedAudioPath(filename: string): string {
  const resolvedBase = path.resolve(AUDIO_DIR);
  const resolvedTarget = path.resolve(AUDIO_DIR, filename);
  if (!resolvedTarget.startsWith(resolvedBase + path.sep)) {
    throw new Error('Caminho de arquivo de áudio inválido.');
  }
  return resolvedTarget;
}

export function generateRecordId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(5).toString('hex')}`;
}

export async function saveAudioFile(fileId: string, ext: 'wav' | 'mp3', buffer: Buffer): Promise<string> {
  await ensureDirs();
  const safeId = assertSafeId(fileId, 'fileId');
  const safeExt = ext === 'mp3' ? 'mp3' : 'wav';
  const targetPath = resolveConfinedAudioPath(`${safeId}.${safeExt}`);
  await fs.writeFile(targetPath, buffer);
  return targetPath;
}

export async function readAudioFile(fileId: string, ext: 'wav' | 'mp3'): Promise<Buffer | null> {
  await ensureDirs();
  const safeId = assertSafeId(fileId, 'fileId');
  const safeExt = ext === 'mp3' ? 'mp3' : 'wav';
  const targetPath = resolveConfinedAudioPath(`${safeId}.${safeExt}`);
  try {
    return await fs.readFile(targetPath);
  } catch {
    return null;
  }
}

export async function deleteAudioFile(fileId: string): Promise<void> {
  await ensureDirs();
  const safeId = assertSafeId(fileId, 'fileId');
  for (const ext of ['wav', 'mp3'] as const) {
    const targetPath = resolveConfinedAudioPath(`${safeId}.${ext}`);
    await fs.rm(targetPath, { force: true }).catch(() => {});
  }
}

async function readJsonArray<T>(filePath: string): Promise<T[]> {
  await ensureDirs();
  try {
    const raw = await fs.readFile(filePath, 'utf-8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

async function writeJsonArray<T>(filePath: string, data: T[]): Promise<void> {
  await ensureDirs();
  const tmpPath = `${filePath}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  await fs.writeFile(tmpPath, JSON.stringify(data, null, 2), 'utf-8');
  await fs.rename(tmpPath, filePath);
}

export async function listProjects(): Promise<StudioProjectRecord[]> {
  const items = await readJsonArray<StudioProjectRecord>(PROJECTS_FILE);
  return items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function getProjectById(projectId: string): Promise<StudioProjectRecord | null> {
  const safeId = assertSafeId(projectId, 'projectId');
  const items = await listProjects();
  return items.find((p) => p.id === safeId) ?? null;
}

export async function upsertProject(project: StudioProjectRecord): Promise<StudioProjectRecord> {
  assertSafeId(project.id, 'projectId');
  const items = await readJsonArray<StudioProjectRecord>(PROJECTS_FILE);
  const idx = items.findIndex((p) => p.id === project.id);
  if (idx >= 0) {
    items[idx] = project;
  } else {
    items.unshift(project);
  }
  await writeJsonArray(PROJECTS_FILE, items.slice(0, 100));
  return project;
}

export async function updateProjectEvaluation(
  projectId: string,
  evaluation: QualityEvaluation
): Promise<StudioProjectRecord> {
  const safeId = assertSafeId(projectId, 'projectId');
  const items = await readJsonArray<StudioProjectRecord>(PROJECTS_FILE);
  const idx = items.findIndex((p) => p.id === safeId);
  if (idx < 0) {
    throw new Error('Projeto não encontrado para avaliação.');
  }
  items[idx] = {
    ...items[idx],
    evaluation,
    updatedAt: new Date().toISOString(),
  };
  await writeJsonArray(PROJECTS_FILE, items);
  return items[idx];
}

export async function deleteProject(projectId: string): Promise<boolean> {
  const safeId = assertSafeId(projectId, 'projectId');
  const items = await readJsonArray<StudioProjectRecord>(PROJECTS_FILE);
  const target = items.find((p) => p.id === safeId);
  if (!target) return false;

  const remaining = items.filter((p) => p.id !== safeId);
  await writeJsonArray(PROJECTS_FILE, remaining);

  // Clean up associated audio artifacts
  await deleteAudioFile(target.mergedFileId).catch(() => {});
  for (const chunk of target.chunks) {
    await deleteAudioFile(chunk.fileId).catch(() => {});
  }
  return true;
}

export async function listLabComparisons(): Promise<AccentLabComparison[]> {
  const items = await readJsonArray<AccentLabComparison>(LAB_FILE);
  return items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function saveLabComparison(comp: AccentLabComparison): Promise<AccentLabComparison> {
  assertSafeId(comp.id, 'comparisonId');
  const items = await readJsonArray<AccentLabComparison>(LAB_FILE);
  items.unshift(comp);
  await writeJsonArray(LAB_FILE, items.slice(0, 40));
  return comp;
}
