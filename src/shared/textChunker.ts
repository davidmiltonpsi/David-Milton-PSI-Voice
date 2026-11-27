import type { TextChunk, TtsEngineId } from './types';

export interface EngineChunkLimits {
  maxChars: number;
  maxBytes: number;
  targetChars: number;
}

/**
 * Per-engine safe character and UTF-8 byte limits.
 * - Google Cloud Text-to-Speech enforces a hard 5,000-byte limit per request (including SSML tags if used).
 *   We use a conservative 3,800-byte / 3,200-char ceiling so SSML wrappers and accented pt-BR UTF-8 chars never overflow.
 * - Gemini 3.8 TTS produces the most natural, consistent regional prosody in ~1,200–1,600 char blocks.
 */
export const ENGINE_CHUNK_LIMITS: Record<TtsEngineId, EngineChunkLimits> = {
  gemini: {
    maxChars: 1600,
    maxBytes: 2400,
    targetChars: 1200,
  },
  'google-cloud': {
    maxChars: 3200,
    maxBytes: 3800,
    targetChars: 2400,
  },
};

export const ACCENT_LAB_MAX_CHARS = 10000;

export function utf8ByteLength(input: string): number {
  return new TextEncoder().encode(input).length;
}

export function estimatePortugueseDurationSec(text: string, speakingRate = 1.0): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  if (words === 0) return 0;
  // Average Brazilian Portuguese narration speed is ~145 words per minute (~2.42 wps)
  const clampedRate = Math.max(0.65, Math.min(1.5, speakingRate || 1.0));
  return Number((words / (2.42 * clampedRate)).toFixed(1));
}

function fitsLimits(text: string, limits: EngineChunkLimits): boolean {
  return text.length <= limits.maxChars && utf8ByteLength(text) <= limits.maxBytes;
}

/**
 * Splits a paragraph into complete sentences without breaking abbreviations or cutting words.
 */
function splitIntoSentences(paragraph: string): string[] {
  const trimmed = paragraph.trim();
  if (!trimmed) return [];

  // Match sentence-ending punctuation followed by whitespace or end-of-string
  const matches = trimmed.match(/[^.!?…]+(?:[.!?…]+["»”')]*|$)/g);
  if (!matches) return [trimmed];
  return matches.map((s) => s.trim()).filter(Boolean);
}

/**
 * Splits an oversized single sentence cleanly on clause boundaries (;, :, —, ,) or
 * word boundaries as a last resort — NEVER cutting a word in half unless a single
 * uninterrupted token itself exceeds the API limit.
 */
function splitOversizedSentence(sentence: string, limits: EngineChunkLimits): string[] {
  if (fitsLimits(sentence, limits)) return [sentence];

  // Try clause boundaries first
  const clauseParts = sentence.split(/(?<=[;:,—–])\s+/).filter(Boolean);
  if (clauseParts.length > 1) {
    const grouped: string[] = [];
    let current = '';
    for (const part of clauseParts) {
      if (!fitsLimits(part, limits)) {
        if (current) {
          grouped.push(current);
          current = '';
        }
        grouped.push(...splitByWords(part, limits));
        continue;
      }
      const candidate = current ? `${current} ${part}` : part;
      if (fitsLimits(candidate, limits)) {
        current = candidate;
      } else {
        if (current) grouped.push(current);
        current = part;
      }
    }
    if (current) grouped.push(current);
    return grouped;
  }

  return splitByWords(sentence, limits);
}

function splitByWords(text: string, limits: EngineChunkLimits): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const result: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (fitsLimits(candidate, limits)) {
      current = candidate;
    } else {
      if (current) {
        result.push(current);
        current = '';
      }
      if (fitsLimits(word, limits)) {
        current = word;
      } else {
        // Extreme edge case: a single token with no whitespace longer than maxChars/maxBytes
        let slice = '';
        for (const ch of word) {
          if (!fitsLimits(slice + ch, limits)) {
            if (slice) result.push(slice);
            slice = ch;
          } else {
            slice += ch;
          }
        }
        current = slice;
      }
    }
  }

  if (current) result.push(current);
  return result;
}

/**
 * Intelligent long-text chunking engine supporting scripts up to 10,000+ characters.
 * - Prefers paragraph boundaries (\n\n)
 * - Falls back to complete sentences, then clauses, then whole words (never cutting words)
 * - Strictly guarantees every chunk obeys both character and UTF-8 byte limits
 * - Preserves exact sequential block order
 */
export function chunkLongText(
  rawText: string,
  engine: TtsEngineId,
  customLimits?: Partial<EngineChunkLimits>,
  speakingRate = 1.0
): TextChunk[] {
  const base = ENGINE_CHUNK_LIMITS[engine];
  const limits: EngineChunkLimits = {
    maxChars: customLimits?.maxChars ?? base.maxChars,
    maxBytes: customLimits?.maxBytes ?? base.maxBytes,
    targetChars: Math.min(
      customLimits?.targetChars ?? base.targetChars,
      customLimits?.maxChars ?? base.maxChars
    ),
  };

  const normalized = rawText.replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];

  const paragraphs = normalized
    .split(/\n\s*\n+/)
    .map((p) => p.replace(/\s*\n\s*/g, '\n').trim())
    .filter(Boolean);

  const chunks: Array<{ text: string; paragraphStart: boolean }> = [];
  let buffer = '';
  let bufferParagraphStart = true;

  const flushBuffer = () => {
    const cleaned = buffer.trim();
    if (cleaned) {
      chunks.push({ text: cleaned, paragraphStart: bufferParagraphStart });
    }
    buffer = '';
  };

  for (const para of paragraphs) {
    // If paragraph fits inside target/max limits, try combining with previous paragraph if compact
    if (fitsLimits(para, limits)) {
      if (!buffer) {
        buffer = para;
        bufferParagraphStart = true;
      } else {
        const joined = `${buffer}\n\n${para}`;
        if (
          joined.length <= limits.targetChars &&
          utf8ByteLength(joined) <= limits.maxBytes
        ) {
          buffer = joined;
        } else {
          flushBuffer();
          buffer = para;
          bufferParagraphStart = true;
        }
      }
      continue;
    }

    // Paragraph exceeds limits: flush current buffer first, then split by complete sentences
    flushBuffer();
    const sentences = splitIntoSentences(para);
    let isFirstInPara = true;

    for (const sentence of sentences) {
      const atomicPieces = splitOversizedSentence(sentence, limits);
      for (const piece of atomicPieces) {
        if (!buffer) {
          buffer = piece;
          bufferParagraphStart = isFirstInPara;
          isFirstInPara = false;
        } else {
          const candidate = `${buffer} ${piece}`;
          if (fitsLimits(candidate, limits) && candidate.length <= limits.targetChars) {
            buffer = candidate;
          } else if (fitsLimits(candidate, limits) && buffer.length < limits.targetChars * 0.45) {
            buffer = candidate;
          } else {
            flushBuffer();
            buffer = piece;
            bufferParagraphStart = isFirstInPara;
            isFirstInPara = false;
          }
        }
      }
    }
    flushBuffer();
  }

  flushBuffer();

  return chunks.map((item, idx) => ({
    index: idx,
    order: idx + 1,
    text: item.text,
    charCount: item.text.length,
    byteCount: utf8ByteLength(item.text),
    paragraphStart: item.paragraphStart,
    estimatedDurationSec: estimatePortugueseDurationSec(item.text, speakingRate),
  }));
}

export function summarizeChunks(chunks: TextChunk[]) {
  const totalChars = chunks.reduce((sum, c) => sum + c.charCount, 0);
  const totalBytes = chunks.reduce((sum, c) => sum + c.byteCount, 0);
  const totalEstimatedDurationSec = Number(
    chunks.reduce((sum, c) => sum + c.estimatedDurationSec, 0).toFixed(1)
  );
  const maxChunkChars = chunks.reduce((m, c) => Math.max(m, c.charCount), 0);
  const maxChunkBytes = chunks.reduce((m, c) => Math.max(m, c.byteCount), 0);

  return {
    chunkCount: chunks.length,
    totalChars,
    totalBytes,
    totalEstimatedDurationSec,
    maxChunkChars,
    maxChunkBytes,
  };
}
