import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_DIRECTION,
  GEMINI_OFFICIAL_VOICES,
  REGIONAL_ACCENT_PROFILES,
  buildSynthesisStylePrompt,
  getAccentProfile,
  parseMultiSpeakerScript,
} from '../src/shared/accentEngine';
import {
  ACCENT_LAB_MAX_CHARS,
  ENGINE_CHUNK_LIMITS,
  chunkLongText,
  summarizeChunks,
  utf8ByteLength,
} from '../src/shared/textChunker';
import {
  DEFAULT_QUALITY_METRICS,
  computeAverageQualityScore,
  createHumanQualityEvaluation,
} from '../src/shared/qualityRules';
import { classifyCloudTtsTier } from '../server/adapters/googleCloudTtsAdapter';
import { resolveWorkspaceTabShortcut } from '../src/shared/shortcuts';

test('Brazilian Accent Engine contains all 9 required regional profiles with anti-caricature rules', () => {
  const expectedIds = [
    'carioca',
    'paulista',
    'mineiro',
    'gaucho',
    'baiano',
    'pernambucano',
    'paranaense',
    'centro-oeste',
    'neutro-brasileiro',
  ];
  assert.equal(REGIONAL_ACCENT_PROFILES.length, 9);
  for (const id of expectedIds) {
    const profile = getAccentProfile(id as (typeof REGIONAL_ACCENT_PROFILES)[number]['id']);
    assert.ok(profile.synthesisDirective.includes('pt-BR'));
    assert.ok(profile.antiCaricatureGuard.length > 25);
    assert.ok(profile.phoneticTraits.length >= 2);
  }
});

test('Dynamic synthesis instruction pairs any voice with any regional profile without adding slang', () => {
  const prompt = buildSynthesisStylePrompt({
    voiceName: 'Kore',
    voiceGender: 'FEMALE',
    direction: {
      ...DEFAULT_DIRECTION,
      accentId: 'mineiro',
      emotionId: 'acolhedor',
      pacingId: 'pausado',
      actingNotes: 'Narradora de audiolivro',
    },
  });
  assert.ok(prompt.includes('Kore'));
  assert.ok(prompt.includes('Mineiro'));
  assert.ok(prompt.includes('pt-BR'));
  assert.ok(prompt.includes('Do NOT add regional slang'));
  assert.ok(prompt.includes('Narradora de audiolivro'));
});

test('Gemini official voices include both male and female pt-BR compatible voices', () => {
  const females = GEMINI_OFFICIAL_VOICES.filter((v) => v.gender === 'FEMALE');
  const males = GEMINI_OFFICIAL_VOICES.filter((v) => v.gender === 'MALE');
  assert.ok(females.length >= 3);
  assert.ok(males.length >= 3);
});

test('Multi-speaker screenplay parser assigns distinct accents and voices per turn', () => {
  const turns = parseMultiSpeakerScript(
    'Clara: Olá do Rio de Janeiro!\nLucas: Olá de Minas Gerais!',
    {
      speakerAName: 'Clara',
      speakerAVoiceId: 'Kore',
      speakerAAccentId: 'carioca',
      speakerAStyle: 'Brilhante',
      speakerBName: 'Lucas',
      speakerBVoiceId: 'Puck',
      speakerBAccentId: 'mineiro',
      speakerBStyle: 'Calmo',
    },
    DEFAULT_DIRECTION
  );
  assert.equal(turns.length, 2);
  assert.equal(turns[0].speaker, 'Clara');
  assert.equal(turns[0].accentId, 'carioca');
  assert.equal(turns[1].speaker, 'Lucas');
  assert.equal(turns[1].accentId, 'mineiro');
});

test('Intelligent long-text chunking supports 10,000+ chars, respects byte/char limits, and never cuts words', () => {
  const paragraph =
    'A preservação da prosódia brasileira em audiolivros de longa duração requer divisão cuidadosa por parágrafos e sentenças completas, respeitando acentuação gráfica como coração, ação, bênção e manhãs tranquilas.';
  const script = Array.from({ length: 60 }, (_, idx) => `Bloco ${idx + 1}. ${paragraph}`).join('\n\n');
  assert.ok(script.length > 10000, `Script length should exceed 10,000 chars, got ${script.length}`);

  for (const engine of ['gemini', 'google-cloud'] as const) {
    const chunks = chunkLongText(script, engine);
    const limits = ENGINE_CHUNK_LIMITS[engine];
    const summary = summarizeChunks(chunks);

    assert.ok(chunks.length >= 4);
    assert.equal(summary.chunkCount, chunks.length);

    chunks.forEach((chunk, i) => {
      assert.equal(chunk.index, i);
      assert.equal(chunk.order, i + 1);
      assert.ok(chunk.charCount <= limits.maxChars, `Exceeded maxChars on ${engine}`);
      assert.ok(utf8ByteLength(chunk.text) <= limits.maxBytes, `Exceeded maxBytes on ${engine}`);
      assert.equal(chunk.byteCount, utf8ByteLength(chunk.text));
    });

    // Verify exact word preservation (no word cut in half)
    const originalWords = script.trim().split(/\s+/);
    const reconstructedWords = chunks
      .map((c) => c.text)
      .join(' ')
      .trim()
      .split(/\s+/);
    assert.deepEqual(reconstructedWords, originalWords);
  }
});

test('Accent Lab supports up to 10,000 characters and safely partitions max-length input for stitching', () => {
  assert.equal(ACCENT_LAB_MAX_CHARS, 10000);
  const unitSentence =
    'A prosódia regional brasileira exige naturalidade, clareza vocálica e fidelidade absoluta ao texto original. ';
  const maxLabText = unitSentence
    .repeat(Math.ceil(ACCENT_LAB_MAX_CHARS / unitSentence.length))
    .slice(0, ACCENT_LAB_MAX_CHARS)
    .trim();
  assert.ok(maxLabText.length <= ACCENT_LAB_MAX_CHARS);
  assert.ok(maxLabText.length >= 9900);

  for (const engine of ['gemini', 'google-cloud'] as const) {
    const chunks = chunkLongText(maxLabText, engine);
    const limits = ENGINE_CHUNK_LIMITS[engine];
    assert.ok(chunks.length >= 3, `Expected multi-chunk partitioning for ${engine}`);
    for (const chunk of chunks) {
      assert.ok(chunk.charCount <= limits.maxChars);
      assert.ok(chunk.byteCount <= limits.maxBytes);
    }
  }
});

test('Google Cloud TTS tier priority ranks Chirp 3 HD > Neural2 > WaveNet', () => {
  const chirp = classifyCloudTtsTier('pt-BR-Chirp3-HD-Aoede');
  const neural2 = classifyCloudTtsTier('pt-BR-Neural2-A');
  const wavenet = classifyCloudTtsTier('pt-BR-Wavenet-B');
  assert.equal(chirp.tier, 'Chirp 3 HD');
  assert.equal(neural2.tier, 'Neural2');
  assert.equal(wavenet.tier, 'WaveNet');
  assert.ok(chirp.priority < neural2.priority);
  assert.ok(neural2.priority < wavenet.priority);
});

test('Quality evaluation strictly rejects automatic validation without real human confirmation', () => {
  assert.throws(() => {
    createHumanQualityEvaluation({
      reviewerName: 'AutoBot',
      metrics: DEFAULT_QUALITY_METRICS,
      notes: 'Tentativa automática',
      approvedForProduction: true,
      humanConfirmed: false,
    });
  }, /confirmação humana real/i);

  const validEval = createHumanQualityEvaluation({
    reviewerName: 'David Milton',
    metrics: {
      naturalness: 5,
      clarity: 5,
      fidelityToText: 5,
      regionalAccuracy: 4,
      fluency: 5,
      interpretation: 4,
    },
    notes: 'Sotaque mineiro natural e sem exageros.',
    approvedForProduction: true,
    humanConfirmed: true,
  });
  assert.equal(validEval.status, 'human_evaluated');
  assert.equal(validEval.averageScore, computeAverageQualityScore(validEval.metrics));
  assert.equal(validEval.averageScore, 4.67);
});

test('Global workspace keyboard shortcuts map Ctrl+1..5 and Alt+1..5 safely without hijacking ABNT2 AltGr', () => {
  const base = {
    ctrlKey: false,
    altKey: false,
    metaKey: false,
    shiftKey: false,
    isAltGraph: false,
    isEditableTarget: false,
  };

  assert.equal(resolveWorkspaceTabShortcut({ ...base, ctrlKey: true, key: '1', code: 'Digit1' }), 'studio');
  assert.equal(resolveWorkspaceTabShortcut({ ...base, ctrlKey: true, key: '2', code: 'Digit2' }), 'lab');
  assert.equal(resolveWorkspaceTabShortcut({ ...base, ctrlKey: true, key: '3', code: 'Digit3' }), 'voices');
  assert.equal(resolveWorkspaceTabShortcut({ ...base, ctrlKey: true, key: '4', code: 'Digit4' }), 'history');
  assert.equal(resolveWorkspaceTabShortcut({ ...base, ctrlKey: true, key: '5', code: 'Digit5' }), 'diagnostics');

  // Ctrl+1..5 still works when focused in script textarea
  assert.equal(
    resolveWorkspaceTabShortcut({ ...base, ctrlKey: true, key: '2', code: 'Digit2', isEditableTarget: true }),
    'lab'
  );

  // Alt+1..5 works outside inputs, ignored inside editable inputs (macOS Option symbols)
  assert.equal(resolveWorkspaceTabShortcut({ ...base, altKey: true, key: '3', code: 'Digit3' }), 'voices');
  assert.equal(
    resolveWorkspaceTabShortcut({ ...base, altKey: true, key: '3', code: 'Digit3', isEditableTarget: true }),
    null
  );

  // ABNT2 AltGr (Ctrl+Alt or AltGraph) must NOT switch tabs so users can type ¹, ², ³
  assert.equal(
    resolveWorkspaceTabShortcut({ ...base, ctrlKey: true, altKey: true, key: '2', code: 'Digit2' }),
    null
  );
  assert.equal(
    resolveWorkspaceTabShortcut({ ...base, ctrlKey: true, isAltGraph: true, key: '1', code: 'Digit1' }),
    null
  );

  // Unmodified digits, Shift/Meta combinations, and out-of-range digits are ignored
  assert.equal(resolveWorkspaceTabShortcut({ ...base, key: '1', code: 'Digit1' }), null);
  assert.equal(resolveWorkspaceTabShortcut({ ...base, ctrlKey: true, shiftKey: true, key: '1', code: 'Digit1' }), null);
  assert.equal(resolveWorkspaceTabShortcut({ ...base, metaKey: true, key: '2', code: 'Digit2' }), null);
  assert.equal(resolveWorkspaceTabShortcut({ ...base, ctrlKey: true, key: '9', code: 'Digit9' }), null);
});
