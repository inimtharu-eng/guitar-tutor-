import type { BeginnerLesson, GuitarStringInfo } from '../types';

export const GUITAR_STRINGS: GuitarStringInfo[] = [
  {
    index: 0,
    stringNumber: 6,
    note: 'E2',
    label: 'Low E',
    frequency: 82.41,
    mnemonicWord: 'Eddie',
    description: 'Thickest string (closest to your chin)',
  },
  {
    index: 1,
    stringNumber: 5,
    note: 'A2',
    label: 'A',
    frequency: 110.0,
    mnemonicWord: 'Ate',
    description: '5th string — bass note for A & C chords',
  },
  {
    index: 2,
    stringNumber: 4,
    note: 'D3',
    label: 'D',
    frequency: 146.83,
    mnemonicWord: 'Dynamite',
    description: '4th string — bass note for D & Dm chords',
  },
  {
    index: 3,
    stringNumber: 3,
    note: 'G3',
    label: 'G',
    frequency: 196.0,
    mnemonicWord: 'Good',
    description: '3rd string — warm middle voice',
  },
  {
    index: 4,
    stringNumber: 2,
    note: 'B3',
    label: 'B',
    frequency: 246.94,
    mnemonicWord: 'Bye',
    description: '2nd string — bright treble tone',
  },
  {
    index: 5,
    stringNumber: 1,
    note: 'E4',
    label: 'High e',
    frequency: 329.63,
    mnemonicWord: 'Eddie',
    description: 'Thinnest string (closest to the floor)',
  },
];

export const BUZZ_FREE_RULES = [
  {
    title: 'Use the very tips of your fingers',
    detail:
      'Keep your knuckles curved like holding a small ball so your finger pads do not accidentally touch and mute the string underneath.',
  },
  {
    title: 'Press right behind the metal fret wire',
    detail:
      'Place your fingertip just before the metal fret bar (closer to the guitar body, not in the middle of the box). It takes half the pressure and stops buzzing.',
  },
  {
    title: 'Rest your thumb behind the neck',
    detail:
      'Keep your thumb flat behind the middle of the neck rather than squeezing like a baseball bat — this gives your fingers instant reach and power.',
  },
] as const;

export const TRANSITION_TIPS: Record<string, string> = {
  'Em->Am':
    'Both chords have almost the same shape! Move fingers 2 & 3 down one string together, then drop finger 1 onto fret 1 of the B string.',
  'Am->Em':
    'Lift finger 1 and hop fingers 2 & 3 up one string together as a glued pair.',
  'A->D':
    'Keep finger 1 (Index) sliding smoothly along the G string at fret 2 as your anchor while fingers 2 & 3 open into the D triangle.',
  'D->A':
    'Leave finger 1 on fret 2 of the G string and tuck fingers 2 & 3 neatly under it into fret 2.',
  'D->E':
    'Slide finger 1 back from fret 2 to fret 1 on the G string without lifting it off the string, then drop fingers 2 & 3 on strings 5 & 4.',
  'E->A':
    'Lift finger 1 and shift your hand slightly right to stack fingers 1, 2, 3 inside fret 2.',
  'G->C':
    'Move fingers 2 & 1 down one string together as a single unit, then place finger 1 on fret 1 of the B string.',
  'C->G':
    'Lift finger 1 and swing fingers 3 & 2 up toward the thick E & A strings together — aim for the bass note first!',
  'C->Am':
    'Super easy anchor! Keep fingers 1 and 2 completely frozen on the neck — only move finger 3 from the A string to fret 2 of the G string.',
  'Am->C':
    'Keep fingers 1 and 2 frozen in place — just reach finger 3 up to fret 3 of the A string!',
  'G->D':
    'Keep your ring finger (3) near the B/high-e strings and aim finger 1 for fret 2 of the G string first.',
  'D->Em':
    'Lift everything cleanly and drop fingers 2 & 3 together onto fret 2 of the A & D strings.',
  'Em->C':
    'Keep finger 2 (Middle) glued on fret 2 of the D string! Just add finger 1 (B string fret 1) and finger 3 (A string fret 3).',
  'C->Em':
    'Keep finger 2 glued on fret 2 of the D string, lift fingers 1 & 3, and drop finger 3 below finger 2 on fret 2 of the A string.',
  'Am->F-easy':
    'Keep finger 2 on fret 2 of the G string! Drop finger 3 to fret 3 of the D string and flatten finger 1 across the top two strings.',
};

export function getTransitionTip(fromId: string, toId: string): string | null {
  return (
    TRANSITION_TIPS[`${fromId}->${toId}`] ??
    TRANSITION_TIPS[`${toId}->${fromId}`] ??
    null
  );
}

export const BEGINNER_LESSONS: BeginnerLesson[] = [
  {
    id: 'stage1-em-am',
    stage: 1,
    stageTitle: 'Stage 1 · Your First Two Chords',
    title: 'Em & Am Slow Switch',
    subtitle: 'E Minor is the easiest chord on guitar — only 2 fingers!',
    goalText: 'Strum once on beat 1, then take 3 full beats to move calmly to the next chord.',
    steps: [
      'Start with E Minor (Em): place Middle (2) on A string fret 2, Ring (3) on D string fret 2. Strum all 6 strings.',
      'To switch to A Minor (Am), hop fingers 2 & 3 down one string and add Index (1) on B string fret 1.',
      'Strum only strings 5 down to 1 for Am (skip the thickest E string).',
    ],
    anchorTip: 'Move fingers 2 & 3 together like a glued pair — do not separate them!',
    chordIds: ['Em', 'Am'],
    recommendedBpm: 50,
    strumsPerBar: 1,
    targetCycles: 6,
  },
  {
    id: 'stage1-am-c',
    stage: 1,
    stageTitle: 'Stage 1 · Your First Two Chords',
    title: 'The One-Finger Anchor: Am ↔ C',
    subtitle: 'Learn the secret guitarists use to switch effortlessly: anchor fingers.',
    goalText: 'Keep Index (1) and Middle (2) glued to the guitar while ONLY Ring (3) moves.',
    steps: [
      'Form A Minor cleanly and check that each string rings without buzzing.',
      'Without lifting Index (1) or Middle (2), move ONLY your Ring finger (3) to fret 3 of the A string.',
      'Congratulations — you just made C Major with one single finger motion!',
    ],
    anchorTip: 'Fingers 1 & 2 never leave the fretboard between Am and C.',
    chordIds: ['Am', 'C'],
    recommendedBpm: 55,
    strumsPerBar: 2,
    targetCycles: 8,
  },
  {
    id: 'stage2-a-d',
    stage: 2,
    stageTitle: 'Stage 2 · Classic Rock & Pop Open Chords',
    title: 'A Major ↔ D Major',
    subtitle: 'Two bright, happy major chords heard in thousands of songs.',
    goalText: 'Keep your Index finger grounded on the G string while switching cleanly.',
    steps: [
      'For A Major, tuck fingers 1, 2, 3 neatly in fret 2 on strings D, G, B. Skip the thick low E string.',
      'For D Major, form a small triangle at frets 2-3-2 and strum only the bottom 4 strings.',
      'Use 2 strums + 2 switch beats so your fingers never feel rushed.',
    ],
    anchorTip: 'Let your Index finger stay close to fret 2 of the G string as a pivot.',
    chordIds: ['A', 'D'],
    recommendedBpm: 58,
    strumsPerBar: 2,
    targetCycles: 8,
  },
  {
    id: 'stage2-a-d-e',
    stage: 2,
    stageTitle: 'Stage 2 · Classic Rock & Pop Open Chords',
    title: 'Three-Chord Rock Foundation: A → D → E',
    subtitle: 'Your first 3-chord progression — used in classic blues, rock, and pop.',
    goalText: 'Complete 8 smooth cycles with a 1-beat switch gap.',
    steps: [
      'Play A Major (5 strings) → D Major (4 strings) → E Major (all 6 strings!).',
      'Going from D to E: keep Index (1) touching the G string and slide it back from fret 2 to fret 1.',
      'Keep your strumming hand moving steadily even while your left hand switches.',
    ],
    anchorTip: 'Slide your Index finger along the G string between D (fret 2) and E (fret 1).',
    chordIds: ['A', 'D', 'E'],
    recommendedBpm: 62,
    strumsPerBar: 3,
    targetCycles: 8,
  },
  {
    id: 'stage3-g-c',
    stage: 3,
    stageTitle: 'Stage 3 · Campfire Song Essentials',
    title: 'The Big Reach: G Major ↔ C Major',
    subtitle: 'The most important switch in acoustic guitar — take it slow first.',
    goalText: 'Land your lowest bass finger first so the chord rings right on beat 1.',
    steps: [
      'For G Major, put Middle (2) on Low E fret 3, Index (1) on A fret 2, Ring (3) on High e fret 3.',
      'Switch to C by dropping fingers 2 & 1 down one string and reaching Ring (3) to A fret 3.',
      'Start at 55 BPM with 2 switch beats; speed comes naturally after clean accuracy.',
    ],
    anchorTip: 'Lead with your bass finger first — listeners hear the lowest note on beat 1!',
    chordIds: ['G', 'C'],
    recommendedBpm: 55,
    strumsPerBar: 2,
    targetCycles: 8,
  },
  {
    id: 'stage3-g-c-d',
    stage: 3,
    stageTitle: 'Stage 3 · Campfire Song Essentials',
    title: 'Campfire Trio: G → C → D',
    subtitle: 'Hundreds of famous folk, country, and pop songs use just these 3 chords.',
    goalText: 'Link G, C, and D smoothly with 3 strums + 1 switch beat.',
    steps: [
      'Count "1 - 2 - 3 - Switch!" out loud to lock your brain into the beat.',
      'Look ahead at the highlighted "NEXT" card on beat 3 before you lift your fingers.',
      'Aim for steady timing rather than playing loud or fast.',
    ],
    anchorTip: 'Keep your eyes on the NEXT card during beat 3 so your fingers prepare early.',
    chordIds: ['G', 'C', 'D'],
    recommendedBpm: 65,
    strumsPerBar: 3,
    targetCycles: 8,
  },
  {
    id: 'stage4-four-chord-pop',
    stage: 4,
    stageTitle: 'Stage 4 · Real 4-Chord Songs',
    title: 'The Famous 4-Chord Song: G → D → Em → C',
    subtitle: 'Play the exact progression behind dozens of hit pop songs!',
    goalText: 'Flow through all 4 chords without stopping the beat.',
    steps: [
      'Notice the easy anchor between Em and C: Middle finger (2) stays planted on D string fret 2!',
      'Keep your strumming relaxed — brush gently across the strings with your pick or thumb.',
      'Once 68 BPM feels easy, bump up by +5 BPM using the completion screen.',
    ],
    anchorTip: 'Glue Middle finger (2) on D string fret 2 when moving from Em to C.',
    chordIds: ['G', 'D', 'Em', 'C'],
    recommendedBpm: 68,
    strumsPerBar: 3,
    targetCycles: 6,
  },
  {
    id: 'stage4-em-c-g-d',
    stage: 4,
    stageTitle: 'Stage 4 · Real 4-Chord Songs',
    title: 'Emotional Pop Ballad: Em → C → G → D',
    subtitle: 'A moody minor-to-major progression that sounds great even slowly.',
    goalText: 'Build smooth 4-chord confidence at 72 BPM.',
    steps: [
      'Use the Em → C Middle-finger anchor to make the first switch instant.',
      'On C → G, lift gently and aim Middle (2) straight for fret 3 of the Low E string.',
      'Listen closely (or turn on Mic Listen) to check every chord rings cleanly.',
    ],
    anchorTip: 'Keep your fingers hovering just 1 cm above the strings when switching — never fly far away.',
    chordIds: ['Em', 'C', 'G', 'D'],
    recommendedBpm: 72,
    strumsPerBar: 3,
    targetCycles: 8,
  },
  {
    id: 'stage5-easy-f',
    stage: 5,
    stageTitle: 'Stage 5 · Easy F & Seamless Flow',
    title: 'Conquer Easy F: C → G → Am → F (Easy)',
    subtitle: 'Introduce your first mini-barre chord without hurting your hand.',
    goalText: 'Play the classic C-G-Am-F progression using beginner-friendly Easy F.',
    steps: [
      'For Easy F, press only the bottom 4 strings (skip thick E & A strings).',
      'Flatten your Index finger slightly across fret 1 of the B and High e strings.',
      'From Am → Easy F, keep Middle finger (2) anchored on G string fret 2!',
    ],
    anchorTip: 'Roll your Index finger slightly onto its firmer side edge so both top strings ring clear.',
    chordIds: ['C', 'G', 'Am', 'F-easy'],
    recommendedBpm: 64,
    strumsPerBar: 3,
    targetCycles: 6,
  },
  {
    id: 'stage5-blind-flow',
    stage: 5,
    stageTitle: 'Stage 5 · Easy F & Seamless Flow',
    title: 'No-Gap Continuous Flow (4 Strums)',
    subtitle: 'Switch chords right on beat 1 with zero switch gap — just like a real song!',
    goalText: 'Play all 4 beats per bar from memory with Diagrams hidden.',
    steps: [
      'We switch to "4 strums" mode and hide diagrams so you play purely from muscle memory.',
      'Lift your fingers on the tiny "and" right after beat 4 so your new shape lands on beat 1.',
      'If it feels too fast, drop BPM by 10 — smoothness always beats speed!',
    ],
    anchorTip: 'Think of lifting slightly early on the "and of 4" — open strings ringing for a split second sound totally natural in real guitar playing!',
    chordIds: ['G', 'D', 'Em', 'C'],
    recommendedBpm: 70,
    strumsPerBar: 4,
    targetCycles: 8,
    hideDiagrams: true,
  },
];

export function getLessonById(id: string | undefined): BeginnerLesson | undefined {
  if (!id) return undefined;
  return BEGINNER_LESSONS.find((lesson) => lesson.id === id);
}

export function findLessonMatchingChords(
  chordIds: string[],
  strumsPerBar?: number
): BeginnerLesson | undefined {
  const matches = BEGINNER_LESSONS.filter(
    (lesson) =>
      lesson.chordIds.length === chordIds.length &&
      lesson.chordIds.every((id, idx) => id === chordIds[idx])
  );
  if (matches.length === 0) return undefined;
  if (typeof strumsPerBar === 'number') {
    const exactStrum = matches.find((l) => l.strumsPerBar === strumsPerBar);
    if (exactStrum) return exactStrum;
  }
  return matches[0];
}

export function getRecommendedNextLesson(completedLessonIds: string[]): BeginnerLesson {
  if (completedLessonIds.length === 0) {
    return BEGINNER_LESSONS[0];
  }

  let highestDoneIdx = -1;
  BEGINNER_LESSONS.forEach((lesson, idx) => {
    if (completedLessonIds.includes(lesson.id)) {
      highestDoneIdx = idx;
    }
  });

  for (let i = highestDoneIdx + 1; i < BEGINNER_LESSONS.length; i += 1) {
    if (!completedLessonIds.includes(BEGINNER_LESSONS[i].id)) {
      return BEGINNER_LESSONS[i];
    }
  }

  return (
    BEGINNER_LESSONS.find((l) => !completedLessonIds.includes(l.id)) ??
    BEGINNER_LESSONS[BEGINNER_LESSONS.length - 1]
  );
}

export function getAdjacentLessons(
  lessonId: string | undefined,
  completedLessonIds: string[]
): {
  currentIndex: number;
  prevLesson: BeginnerLesson | null;
  nextLesson: BeginnerLesson | null;
} {
  if (lessonId) {
    const idx = BEGINNER_LESSONS.findIndex((l) => l.id === lessonId);
    if (idx !== -1) {
      return {
        currentIndex: idx,
        prevLesson: idx > 0 ? BEGINNER_LESSONS[idx - 1] : null,
        nextLesson: idx + 1 < BEGINNER_LESSONS.length ? BEGINNER_LESSONS[idx + 1] : null,
      };
    }
  }

  const nextUncompleted = getRecommendedNextLesson(completedLessonIds);

  return {
    currentIndex: -1,
    prevLesson: null,
    nextLesson: nextUncompleted,
  };
}
