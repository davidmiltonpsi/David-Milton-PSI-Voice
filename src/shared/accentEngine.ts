import type {
  DirectionSettings,
  EmotionId,
  GeminiTtsModelId,
  MultiSpeakerConfig,
  PacingId,
  PauseStyleId,
  RegionalAccentId,
  RegionalAccentProfile,
  StudioVoice,
} from './types';

export const GEMINI_TTS_MODELS: Array<{
  id: GeminiTtsModelId;
  label: string;
  description: string;
  supportsMultiSpeaker: boolean;
}> = [
  {
    id: 'gemini-3.8-flash-tts',
    label: 'Gemini 3.8 Flash TTS',
    description:
      'Modelo principal para direção vocal expressiva, sotaques regionais brasileiros, atuação e narração com múltiplos personagens.',
    supportsMultiSpeaker: true,
  },
  {
    id: 'gemini-3.8-flash-lite-tts',
    label: 'Gemini 3.8 Flash Lite TTS',
    description:
      'Modelo de baixa latência otimizado para leitura contínua de roteiros extensos com locutor único.',
    supportsMultiSpeaker: false,
  },
];

export const GEMINI_OFFICIAL_VOICES: StudioVoice[] = [
  {
    id: 'Kore',
    name: 'Kore',
    engine: 'gemini',
    model: 'gemini-3.8-flash-tts',
    tier: 'Gemini 3.8 TTS',
    gender: 'FEMALE',
    languageCodes: ['pt-BR'],
    characteristics: ['Clara', 'Articulada', 'Versátil'],
    description: 'Voz feminina equilibrada, nítida e de alta inteligibilidade para locução editorial, institucional e regional.',
    naturalSampleRateHertz: 24000,
    supportsMultiSpeaker: true,
    supportsAccentDirection: true,
  },
  {
    id: 'Zephyr',
    name: 'Zephyr',
    engine: 'gemini',
    model: 'gemini-3.8-flash-tts',
    tier: 'Gemini 3.8 TTS',
    gender: 'FEMALE',
    languageCodes: ['pt-BR'],
    characteristics: ['Brilhante', 'Conversacional', 'Acolhedora'],
    description: 'Voz feminina calorosa com fluidez natural para podcasts, entrevistas e narrativas envolventes.',
    naturalSampleRateHertz: 24000,
    supportsMultiSpeaker: true,
    supportsAccentDirection: true,
  },
  {
    id: 'Aoede',
    name: 'Aoede',
    engine: 'gemini',
    model: 'gemini-3.8-flash-tts',
    tier: 'Gemini 3.8 TTS',
    gender: 'FEMALE',
    languageCodes: ['pt-BR'],
    characteristics: ['Expressiva', 'Suave', 'Documental'],
    description: 'Voz feminina melódica com excelente nuance prosódica para audiolivros e sotaques cantados.',
    naturalSampleRateHertz: 24000,
    supportsMultiSpeaker: true,
    supportsAccentDirection: true,
  },
  {
    id: 'Leda',
    name: 'Leda',
    engine: 'gemini',
    model: 'gemini-3.8-flash-tts',
    tier: 'Gemini 3.8 TTS',
    gender: 'FEMALE',
    languageCodes: ['pt-BR'],
    characteristics: ['Jovem', 'Natural', 'Dinâmica'],
    description: 'Voz feminina espontânea, ideal para vídeos educacionais, comunicação direta e diálogos.',
    naturalSampleRateHertz: 24000,
    supportsMultiSpeaker: true,
    supportsAccentDirection: true,
  },
  {
    id: 'Puck',
    name: 'Puck',
    engine: 'gemini',
    model: 'gemini-3.8-flash-tts',
    tier: 'Gemini 3.8 TTS',
    gender: 'MALE',
    languageCodes: ['pt-BR'],
    characteristics: ['Expressivo', 'Ágil', 'Conversacional'],
    description: 'Voz masculina viva e natural, excelente para condução de diálogos, podcasts e locuções espontâneas.',
    naturalSampleRateHertz: 24000,
    supportsMultiSpeaker: true,
    supportsAccentDirection: true,
  },
  {
    id: 'Charon',
    name: 'Charon',
    engine: 'gemini',
    model: 'gemini-3.8-flash-tts',
    tier: 'Gemini 3.8 TTS',
    gender: 'MALE',
    languageCodes: ['pt-BR'],
    characteristics: ['Grave', 'Informativo', 'Firme'],
    description: 'Voz masculina encorpada e sóbria para documentários, narrações longas e telejornalismo.',
    naturalSampleRateHertz: 24000,
    supportsMultiSpeaker: true,
    supportsAccentDirection: true,
  },
  {
    id: 'Fenrir',
    name: 'Fenrir',
    engine: 'gemini',
    model: 'gemini-3.8-flash-tts',
    tier: 'Gemini 3.8 TTS',
    gender: 'MALE',
    languageCodes: ['pt-BR'],
    characteristics: ['Intenso', 'Enérgico', 'Teatral'],
    description: 'Voz masculina de forte presença vocal para trailers, interpretação dramática e anúncios.',
    naturalSampleRateHertz: 24000,
    supportsMultiSpeaker: true,
    supportsAccentDirection: true,
  },
  {
    id: 'Orus',
    name: 'Orus',
    engine: 'gemini',
    model: 'gemini-3.8-flash-tts',
    tier: 'Gemini 3.8 TTS',
    gender: 'MALE',
    languageCodes: ['pt-BR'],
    characteristics: ['Equilibrado', 'Natural', 'Corporativo'],
    description: 'Voz masculina serena e articulada, adequada para treinamentos, narrações institucionais e audiolivros.',
    naturalSampleRateHertz: 24000,
    supportsMultiSpeaker: true,
    supportsAccentDirection: true,
  },
];

export const REGIONAL_ACCENT_PROFILES: RegionalAccentProfile[] = [
  {
    id: 'carioca',
    name: 'Carioca',
    region: 'Rio de Janeiro',
    shortDescription:
      'Sotaque fluminense urbano contemporâneo, com S pós-vocálico palatalizado sutil, R gutural suave e cadência fluida.',
    phoneticTraits: [
      'Palatalização natural e medida do S em final de sílaba (/ʃ/ antes de consoante surda e pausa, /ʒ/ antes de sonora)',
      'R forte realizado como fricativa velar/glotal suave sem aspereza excessiva',
      'Ditongação leve em vogais tônicas seguidas de S final, mantendo plena clareza',
    ],
    prosodyGuidance:
      'Ritmo solto e melódico, entonação ascendente sutil em perguntas e conectividade fluida entre palavras.',
    synthesisDirective:
      'Speak in authentic Brazilian Portuguese (pt-BR) with a natural, contemporary Carioca (Rio de Janeiro) accent: gentle palatalization of syllable-final S, soft velar/glottal R, subtle melodic urban Rio cadence.',
    antiCaricatureGuard:
      'Keep the Carioca accent grounded and realistic like an educated Rio de Janeiro broadcaster. Never exaggerate the sh-sound or invent Carioca slang not present in the script.',
    sampleSentence:
      'Hoje pela manhã, as nuvens se abriram sobre a baía e o movimento nas ruas ganhou um ritmo tranquilo e acolhedor.',
  },
  {
    id: 'paulista',
    name: 'Paulista',
    region: 'São Paulo',
    shortDescription:
      'Pronúncia urbana de São Paulo com S alveolar claro, ritmo preciso e articulação objetiva das consoantes.',
    phoneticTraits: [
      'S em final de sílaba rigorosamente alveolar (/s/ ou /z/), sem chiado carioca',
      'R em final de sílaba como tepe alveolar suave ou leve aproximante sem exagero caipira',
      'Vogais médias fechadas (/e/, /o/) bem definidas e ataque consonantal nítido',
    ],
    prosodyGuidance:
      'Cadência direta, compasso equilibrado e ênfases precisas típicas da fala paulistana contemporânea.',
    synthesisDirective:
      'Speak in authentic Brazilian Portuguese (pt-BR) with a natural Paulista (São Paulo urban) accent: crisp alveolar syllable-final S, clean tap R, articulate urban São Paulo rhythm and direct intonation.',
    antiCaricatureGuard:
      'Keep the São Paulo accent natural and contemporary without stereotyped Italian-descendant or exaggerated rural caricatures. Do not add any extra interjections or slang.',
    sampleSentence:
      'Durante a reunião desta tarde, apresentamos os novos indicadores de qualidade e definimos as prioridades para o próximo trimestre.',
  },
  {
    id: 'mineiro',
    name: 'Mineiro',
    region: 'Minas Gerais',
    shortDescription:
      'Cadência acolhedora e cantada de Minas Gerais, com redução vocálica suave nas átonas finais e entonação afável.',
    phoneticTraits: [
      'S final alveolar suave e R forte aspirado/velar brando',
      'Redução e encadeamento natural de vogais átonas finais sem perder inteligibilidade',
      'Curva melódica levemente ondulada nas sílabas tônicas, transmitindo proximidade',
    ],
    prosodyGuidance:
      'Ritmo manso e musical, pausas respiratórias serenas e inflexão calorosa característica de Belo Horizonte e Minas Gerais.',
    synthesisDirective:
      'Speak in authentic Brazilian Portuguese (pt-BR) with a natural Mineiro (Minas Gerais) accent: warm melodic cadence, gentle vowel reduction at phrase endings, soft alveolar S, calm welcoming Minas intonation.',
    antiCaricatureGuard:
      'Deliver an authentic educated Mineiro speech melody without comedic caricature. Strictly never insert expressions like "uai", "trem", or "sô" unless explicitly written in the text.',
    sampleSentence:
      'Quando a tarde cai nas montanhas, o aroma do café recém-passado convida toda a família para uma conversa demorada na varanda.',
  },
  {
    id: 'gaucho',
    name: 'Gaúcho',
    region: 'Rio Grande do Sul',
    shortDescription:
      'Fala sul-rio-grandense com articulação clara de E e O finais, S alveolar firme e T/D menos palatalizados em vários contextos.',
    phoneticTraits: [
      'Menor redução das vogais finais E e O (pronúncia próxima de /e/ e /o/ claros em vez de /i/ e /u/)',
      'Articulação mais dental/alveolar de T e D antes de I, típica do sul do Brasil',
      'R vibrante ou tepe definido e S final alveolar nítido',
    ],
    prosodyGuidance:
      'Entonação firme, cadência bem marcada nas tônicas e curva prosódica sulista autêntica de Porto Alegre e interior gaúcho.',
    synthesisDirective:
      'Speak in authentic Brazilian Portuguese (pt-BR) with a natural Gaúcho (Rio Grande do Sul) accent: clearer final E and O vowels, subtle dental articulation on T/D, crisp alveolar S, grounded southern Brazilian intonation.',
    antiCaricatureGuard:
      'Maintain natural, dignified southern Brazilian speech without theatrical cowboy tropes. Strictly never add "bah", "tchê", or "tri" if not in the original script.',
    sampleSentence:
      'O vento fresco que atravessa o parque ao entardecer anuncia a chegada de mais uma semana de tempo firme em toda a região.',
  },
  {
    id: 'baiano',
    name: 'Baiano',
    region: 'Bahia',
    shortDescription:
      'Prosódia baiana expressiva com vogais pré-tônicas abertas, ritmo pausado e melodia cálida e envolvente.',
    phoneticTraits: [
      'Abertura natural das vogais médias pré-tônicas (/ɛ/ e /ɔ/) de forma equilibrada',
      'Ritmo silábico fluido com alongamento sutil nas vogais tônicas',
      'S pós-vocálico predominantemente alveolar suave com leve coloração regional em Salvador',
    ],
    prosodyGuidance:
      'Cadência solar, respiração tranquila e curva tonal expressiva sem pressa artificial.',
    synthesisDirective:
      'Speak in authentic Brazilian Portuguese (pt-BR) with a natural Baiano (Bahia) accent: open pre-tonic vowels, warm rhythmic cadence, gently sustained tonic vowels, authentic Salvador/Bahia melody.',
    antiCaricatureGuard:
      'Keep the Bahia accent respectful, articulate, and modern — never slow it down artificially into a stereotype and never insert slang like "oxente" or "meu rei" unless in the text.',
    sampleSentence:
      'A música ecoava suavemente pela praça histórica enquanto os artistas preparavam a exposição aberta ao público no fim da tarde.',
  },
  {
    id: 'pernambucano',
    name: 'Pernambucano',
    region: 'Pernambuco',
    shortDescription:
      'Pronúncia recifense e pernambucana com vogais pré-tônicas abertas, T/D dentais nítidos e S chiado sutil antes de consoantes.',
    phoneticTraits: [
      'Vogais pré-tônicas abertas (/ɛ/, /ɔ/) características do Nordeste oriental',
      'T e D frequentemente realizados como oclusivas dentais claras mesmo antes de I',
      'S pós-vocálico levemente palatalizado em encontros consonantais, típico do Recife',
    ],
    prosodyGuidance:
      'Entonação vibrante e articulada, excelente clareza silábica e ritmo nordestino urbano autêntico.',
    synthesisDirective:
      'Speak in authentic Brazilian Portuguese (pt-BR) with a natural Pernambucano (Recife / Pernambuco) accent: open pre-tonic E and O vowels, crisp dental T and D before I, subtle palatalized S in clusters, articulate Pernambuco prosody.',
    antiCaricatureGuard:
      'Deliver refined, authentic Pernambuco Portuguese without exaggeration or regional clichés. Read only the exact text provided.',
    sampleSentence:
      'As pontes iluminadas refletem o movimento tranquilo do rio e conectam bairros tradicionais ao polo de tecnologia da cidade.',
  },
  {
    id: 'paranaense',
    name: 'Paranaense',
    region: 'Paraná',
    shortDescription:
      'Fala paranaense equilibrada (eixo Curitiba e interior) com E final claro, consoantes limpas e entonação sóbria.',
    phoneticTraits: [
      'Pronúncia clara do E final (menos reduzido a /i/) especialmente na região de Curitiba',
      'S alveolar limpo e R em coda levemente retroflexo ou tepe suave conforme o contexto',
      'Articulação consonantal precisa e timbre vocal sóbrio',
    ],
    prosodyGuidance:
      'Cadência constante, tom polido e objetivo, excelente para narração informativa e corporativa sulista.',
    synthesisDirective:
      'Speak in authentic Brazilian Portuguese (pt-BR) with a natural Paranaense (Paraná / Curitiba) accent: clear final E articulation, clean alveolar S, subtle soft R, poised and clear southern Brazilian cadence.',
    antiCaricatureGuard:
      'Keep the Paraná accent subtle, refined, and faithful to real contemporary speakers. Never insert unscripted expressions like "piá" or "daí".',
    sampleSentence:
      'Os parques arborizados da capital oferecem espaços silenciosos para leitura, caminhada e encontros culturais durante todo o ano.',
  },
  {
    id: 'centro-oeste',
    name: 'Centro-Oeste',
    region: 'Centro-Oeste (GO / DF / MT / MS)',
    shortDescription:
      'Pronúncia límpida do Planalto Central e Centro-Oeste, unindo clareza articulatória, S alveolar e R pós-vocálico suave.',
    phoneticTraits: [
      'S final estritamente alveolar (/s/, /z/) e vogais bem projetadas',
      'R em final de sílaba levemente retroflexo suave sem sobrecarregar a dicção',
      'Equilíbrio prosódico natural que combina fluidez interiorana e clareza urbana de Brasília/Goiânia',
    ],
    prosodyGuidance:
      'Ritmo estável, entonação aberta e acolhedora com alta clareza de dicção.',
    synthesisDirective:
      'Speak in authentic Brazilian Portuguese (pt-BR) with a natural Centro-Oeste (Brasília / Goiás / Midwest Brazil) accent: crisp alveolar S, gentle soft retroflex R in syllable codas, open vowels, clear and steady Midwest cadence.',
    antiCaricatureGuard:
      'Keep the Midwest accent authentic and balanced without rural parody or adding unscripted regional filler words.',
    sampleSentence:
      'Sob o céu amplo do planalto, o projeto regional integra pesquisa ambiental, inovação agrícola e preservação das nascentes do cerrado.',
  },
  {
    id: 'neutro-brasileiro',
    name: 'Neutro Brasileiro',
    region: 'Padrão Nacional (pt-BR)',
    shortDescription:
      'Português brasileiro padrão de estúdio e radiodifusão nacional, com dicção cristalina e neutralidade regional.',
    phoneticTraits: [
      'S alveolar padrão sem marcas regionais pronunciadas',
      'Dicção limpa de vogais e consoantes para máxima compreensão em todo o país',
      'Ritmo equilibrado de locução profissional nacional',
    ],
    prosodyGuidance:
      'Prosódia limpa, natural e versátil, adequada para comunicação nacional, e-learning e narração corporativa.',
    synthesisDirective:
      'Speak in standard, natural broadcast Brazilian Portuguese (pt-BR) with a neutral national Brazilian accent: crisp diction, balanced vowels, natural studio pacing, free of strong regional markers.',
    antiCaricatureGuard:
      'Keep delivery genuinely human and natural, avoiding robotic intonation and never altering or adding words to the script.',
    sampleSentence:
      'Bem-vindos ao nosso programa especial sobre tecnologia, cultura e a diversidade sonora da língua portuguesa falada em todo o Brasil.',
  },
];

export const EMOTION_OPTIONS: Array<{
  id: EmotionId;
  label: string;
  directive: string;
}> = [
  {
    id: 'neutro-profissional',
    label: 'Neutro Profissional',
    directive: 'composed, clear, trustworthy studio delivery',
  },
  {
    id: 'acolhedor',
    label: 'Acolhedor e Empático',
    directive: 'warm, compassionate, reassuring, human tone',
  },
  {
    id: 'entusiasmado',
    label: 'Entusiasmado',
    directive: 'bright, upbeat, energetic yet controlled enthusiasm',
  },
  {
    id: 'sereno',
    label: 'Sereno e Contemplativo',
    directive: 'calm, reflective, gentle, unhurried emotional presence',
  },
  {
    id: 'dramatico',
    label: 'Dramático e Expressivo',
    directive: 'expressive dramatic storytelling with dynamic vocal weight and subtle tension',
  },
  {
    id: 'jornalistico',
    label: 'Jornalístico',
    directive: 'authoritative, objective Brazilian broadcast journalism tone',
  },
  {
    id: 'conversacional',
    label: 'Conversacional Natural',
    directive: 'relaxed, spontaneous one-on-one conversation tone',
  },
];

export const PACING_OPTIONS: Array<{
  id: PacingId;
  label: string;
  rate: number;
  directive: string;
}> = [
  {
    id: 'pausado',
    label: 'Pausado (0.88x)',
    rate: 0.88,
    directive: 'deliberate, unhurried narrative pacing with generous breathing room',
  },
  {
    id: 'moderado',
    label: 'Moderado (0.95x)',
    rate: 0.95,
    directive: 'measured, clear studio narration rhythm',
  },
  {
    id: 'natural',
    label: 'Natural (1.0x)',
    rate: 1.0,
    directive: 'natural everyday Brazilian Portuguese speaking tempo',
  },
  {
    id: 'dinamico',
    label: 'Dinâmico (1.12x)',
    rate: 1.12,
    directive: 'crisp, lively, engaging rhythm without rushing consonants',
  },
];

export const PAUSE_STYLE_OPTIONS: Array<{
  id: PauseStyleId;
  label: string;
  directive: string;
}> = [
  {
    id: 'sutil',
    label: 'Pausas Sutis',
    directive: 'natural light punctuation pauses and clean phrase flow',
  },
  {
    id: 'narrativo',
    label: 'Pausas Narrativas',
    directive: 'well-timed sentence pauses and natural emphasis on key ideas',
  },
  {
    id: 'teatral',
    label: 'Pausas e Ênfase Interpretativa',
    directive: 'expressive dramatic pauses before key turns and clear vocal emphasis on important words',
  },
];

export function getAccentProfile(accentId: RegionalAccentId): RegionalAccentProfile {
  const found = REGIONAL_ACCENT_PROFILES.find((a) => a.id === accentId);
  if (!found) {
    throw new Error(`Perfil de sotaque regional desconhecido: ${accentId}`);
  }
  return found;
}

export function getGeminiVoice(voiceId: string): StudioVoice {
  const found = GEMINI_OFFICIAL_VOICES.find((v) => v.id === voiceId);
  if (!found) {
    throw new Error(`Voz Gemini TTS desconhecida: ${voiceId}`);
  }
  return found;
}

export function getEmotionOption(emotionId: EmotionId) {
  return EMOTION_OPTIONS.find((e) => e.id === emotionId) ?? EMOTION_OPTIONS[0];
}

export function getPacingOption(pacingId: PacingId) {
  return PACING_OPTIONS.find((p) => p.id === pacingId) ?? PACING_OPTIONS[2];
}

export function getPauseStyleOption(pauseStyleId: PauseStyleId) {
  return PAUSE_STYLE_OPTIONS.find((p) => p.id === pauseStyleId) ?? PAUSE_STYLE_OPTIONS[1];
}

/**
 * Dynamically builds tailored synthesis style instructions combining a specific voice
 * with a Brazilian regional accent profile, emotion, pacing, pauses, and strict
 * fidelity/anti-caricature rules.
 */
export function buildSynthesisStylePrompt(params: {
  voiceName: string;
  voiceGender: string;
  direction: DirectionSettings;
}): string {
  const accent = getAccentProfile(params.direction.accentId);
  const emotion = getEmotionOption(params.direction.emotionId);
  const pacing = getPacingOption(params.direction.pacingId);
  const pauses = getPauseStyleOption(params.direction.pauseStyleId);

  const segments: string[] = [
    `Language: Brazilian Portuguese (pt-BR) exclusively.`,
    `Voice pairing: ${params.voiceName} (${params.voiceGender.toLowerCase()}) performing with ${accent.name} (${accent.region}) regional accent.`,
    accent.synthesisDirective,
    `Emotion & tone: ${emotion.directive}.`,
    `Rhythm & pacing: ${pacing.directive}.`,
    `Pauses & emphasis: ${pauses.directive}.`,
  ];

  if (params.direction.actingNotes.trim()) {
    segments.push(`Acting direction: ${params.direction.actingNotes.trim()}.`);
  }
  if (params.direction.emphasisInstructions.trim()) {
    segments.push(`Specific emphasis: ${params.direction.emphasisInstructions.trim()}.`);
  }

  segments.push(accent.antiCaricatureGuard);
  segments.push(
    'Strict fidelity rule: Read ONLY the exact Brazilian Portuguese words provided in the text. Do NOT add regional slang, extra greetings, filler words, or paraphrase.'
  );

  return segments.join(' ');
}

export interface ParsedMultiSpeakerTurn {
  speaker: string;
  text: string;
  accentId: RegionalAccentId;
  voiceId: string;
  stylePrompt: string;
}

/**
 * Parses a multi-speaker screenplay script ("NomeA: fala..." / "NomeB: fala...") into
 * ordered speaker turns tailored for Gemini 3.8 Flash TTS multiSpeakerVoiceConfig.
 */
export function parseMultiSpeakerScript(
  scriptText: string,
  config: MultiSpeakerConfig,
  baseDirection: DirectionSettings
): ParsedMultiSpeakerTurn[] {
  const lines = scriptText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const speakerALabel = config.speakerAName.trim() || 'Locutor A';
  const speakerBLabel = config.speakerBName.trim() || 'Locutor B';

  const voiceA = GEMINI_OFFICIAL_VOICES.find((v) => v.id === config.speakerAVoiceId) ?? GEMINI_OFFICIAL_VOICES[0];
  const voiceB = GEMINI_OFFICIAL_VOICES.find((v) => v.id === config.speakerBVoiceId) ?? GEMINI_OFFICIAL_VOICES[4];

  const styleA = buildSynthesisStylePrompt({
    voiceName: voiceA.name,
    voiceGender: voiceA.gender,
    direction: {
      ...baseDirection,
      accentId: config.speakerAAccentId,
      actingNotes: config.speakerAStyle || baseDirection.actingNotes,
    },
  });

  const styleB = buildSynthesisStylePrompt({
    voiceName: voiceB.name,
    voiceGender: voiceB.gender,
    direction: {
      ...baseDirection,
      accentId: config.speakerBAccentId,
      actingNotes: config.speakerBStyle || baseDirection.actingNotes,
    },
  });

  const turns: ParsedMultiSpeakerTurn[] = [];
  const lowerA = speakerALabel.toLowerCase();
  const lowerB = speakerBLabel.toLowerCase();

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const colonIdx = line.indexOf(':');
    let speaker = i % 2 === 0 ? speakerALabel : speakerBLabel;
    let utterance = line;

    if (colonIdx > 0 && colonIdx <= 32) {
      const candidate = line.slice(0, colonIdx).trim();
      const rest = line.slice(colonIdx + 1).trim();
      if (rest.length > 0) {
        const lowerCandidate = candidate.toLowerCase();
        if (lowerCandidate === lowerA || lowerCandidate === 'a' || lowerCandidate === 'locutor 1') {
          speaker = speakerALabel;
          utterance = rest;
        } else if (lowerCandidate === lowerB || lowerCandidate === 'b' || lowerCandidate === 'locutor 2') {
          speaker = speakerBLabel;
          utterance = rest;
        }
      }
    }

    const isA = speaker === speakerALabel;
    turns.push({
      speaker,
      text: `${speaker}: ${utterance}`,
      accentId: isA ? config.speakerAAccentId : config.speakerBAccentId,
      voiceId: isA ? voiceA.id : voiceB.id,
      stylePrompt: isA ? styleA : styleB,
    });
  }

  return turns;
}

export const DEFAULT_DIRECTION: DirectionSettings = {
  accentId: 'neutro-brasileiro',
  emotionId: 'neutro-profissional',
  pacingId: 'natural',
  pauseStyleId: 'narrativo',
  actingNotes: '',
  emphasisInstructions: '',
  speakingRate: 1.0,
  silenceGapMs: 220,
};

export const STUDIO_SAMPLE_SCRIPTS = {
  shortNews:
    'Boa noite. A partir desta semana, o Brasil Voice Studio reúne síntese neural em português brasileiro, controle fino de prosódia regional e exportação profissional em WAV PCM e MP3.',
  multiSpeaker: `Clara: Bem-vindos ao nosso estúdio! Hoje vamos comparar como a prosódia muda entre diferentes regiões do Brasil sem perder a naturalidade.
Lucas: Exatamente, Clara. O segredo está em respeitar a cadência, as vogais e o ritmo de cada estado, sem cair em caricaturas ou inventar gírias que não estão no roteiro.
Clara: E quando trabalhamos com roteiros longos, cada bloco pode ser ajustado separadamente e depois unido em uma narração contínua.`,
  longFormDocumentary: `O território brasileiro abriga uma das mais ricas tapeçarias fonéticas da língua portuguesa contemporânea. Do litoral atlântico às serras de Minas Gerais, passando pelos pampas do Rio Grande do Sul e pelas chapadas do Centro-Oeste, cada comunidade desenvolveu uma assinatura sonora própria que reflete séculos de encontro cultural, geografia e história oral.

Quando falamos em síntese de voz em português brasileiro de padrão profissional, reproduzir apenas palavras corretas já não basta. Um ouvinte nativo percebe em frações de segundo se a melodia da frase soa genuína ou artificial. A abertura das vogais pré-tônicas no Nordeste, a palatalização equilibrada do esse em final de sílaba no Rio de Janeiro, a clareza das vogais finais no Sul e a cadência acolhedora mineira constituem nuances sutis que dão humanidade à comunicação.

Ao mesmo tempo, existe uma linha tênue entre autenticidade regional e caricatura. Produções de áudio de alta qualidade — sejam audiolivros, documentários, cursos educacionais, podcasts ou peças institucionais — exigem rigor absoluto ao texto original. O narrador deve interpretar com verdade e musicalidade regional sem jamais inserir expressões, interjeições ou gírias que o autor não escreveu.

Em roteiros extensos que ultrapassam milhares de caracteres, o desafio técnico se amplia. É fundamental dividir o texto respeitando a respiração natural dos parágrafos e das frases completas, preservando a continuidade emocional entre um bloco e outro. Assim, se uma única frase precisar de novo ajuste de ênfase ou ritmo, ela pode ser regenerada isoladamente e reconectada à trilha principal com emenda limpa, pronta para masterização em WAV PCM ou distribuição em MP3.`,
};
