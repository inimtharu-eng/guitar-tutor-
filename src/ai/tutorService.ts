import { CHORDS } from '../data/chords';
import { getTransitionTip } from '../data/curriculum';
import type {
  LearnerProfileSnapshot,
  ProgressStore,
  RecommendedDrill,
  TutorMessage,
  TutorSettings,
} from '../types';
import { evaluateLearnerProgress } from '../utils/progressStore';

const STORAGE_KEY_TUTOR_SETTINGS = 'fretswitch_tutor_settings_v1';

export const DEFAULT_TUTOR_SETTINGS: TutorSettings = {
  provider: 'offline',
  openRouterKey: '',
  openRouterModel: 'openrouter/free',
  groqKey: '',
  groqModel: 'qwen/qwen3-32b',
};

export function loadTutorSettings(): TutorSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_TUTOR_SETTINGS);
    if (!raw) return { ...DEFAULT_TUTOR_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<TutorSettings>;
    return {
      provider:
        parsed.provider === 'openrouter' ||
        parsed.provider === 'groq' ||
        parsed.provider === 'offline'
          ? parsed.provider
          : 'offline',
      openRouterKey: typeof parsed.openRouterKey === 'string' ? parsed.openRouterKey : '',
      openRouterModel:
        typeof parsed.openRouterModel === 'string' && parsed.openRouterModel.trim()
          ? parsed.openRouterModel.trim()
          : DEFAULT_TUTOR_SETTINGS.openRouterModel,
      groqKey: typeof parsed.groqKey === 'string' ? parsed.groqKey : '',
      groqModel:
        typeof parsed.groqModel === 'string' && parsed.groqModel.trim()
          ? parsed.groqModel.trim()
          : DEFAULT_TUTOR_SETTINGS.groqModel,
    };
  } catch {
    return { ...DEFAULT_TUTOR_SETTINGS };
  }
}

export function saveTutorSettings(settings: TutorSettings): void {
  try {
    localStorage.setItem(STORAGE_KEY_TUTOR_SETTINGS, JSON.stringify(settings));
  } catch {
    // ignore storage errors
  }
}

const VALID_CHORD_IDS = new Set(CHORDS.map((c) => c.id));

export function buildTutorSystemPrompt(snapshot: LearnerProfileSnapshot): string {
  return [
    'You are FretSwitch Coach, a warm, encouraging, patient guitar tutor helping an ABSOLUTE BEGINNER who has ZERO music theory background.',
    'Rules:',
    '- Use plain, everyday English. If you mention a guitar word (like fret, barre, open string, BPM), briefly explain it in parentheses.',
    '- Keep replies focused, scannable, and under ~180 words with short bullet points.',
    '- Always use the student progress data below to evaluate their actual playing, celebrate specific progress, and pinpoint 1 concrete next improvement.',
    '- Available chord IDs in the app: A, C, D, E, G, F-easy, F, B, Am, Dm, Em, Bm, Cm, Fm, F#m, Gm.',
    '- Whenever recommending a practice drill, include ONE final line on its own using this exact format (valid JSON, no markdown fences around it):',
    '[DRILL:{"title":"Short Drill Title","reason":"1 short sentence why","chordIds":["A","D"],"bpm":55,"strumsPerBar":2,"targetCycles":8}]',
    '',
    'STUDENT LIVE PROGRESS SNAPSHOT:',
    JSON.stringify(snapshot),
  ].join('\n');
}

export function parseDrillFromReply(rawText: string): {
  cleanText: string;
  drill?: RecommendedDrill;
} {
  // Strip any accidental reasoning tags (e.g. <think>...</think>) from open models like Qwen
  const withoutThink = rawText.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  const drillMatch = withoutThink.match(/\[DRILL:(\{[\s\S]*?\})\]/);
  if (!drillMatch) {
    return { cleanText: withoutThink };
  }

  const cleanText = withoutThink.replace(drillMatch[0], '').trim();
  try {
    const parsed = JSON.parse(drillMatch[1]) as Partial<RecommendedDrill>;
    const rawIds = Array.isArray(parsed.chordIds) ? parsed.chordIds : [];
    const validIds = rawIds
      .map((id) => String(id))
      .filter((id) => VALID_CHORD_IDS.has(id))
      .slice(0, 4);

    if (validIds.length < 2) {
      return { cleanText };
    }

    const bpm = Math.max(40, Math.min(140, Math.round(Number(parsed.bpm) || 55)));
    const strumsPerBar = Math.max(1, Math.min(4, Math.round(Number(parsed.strumsPerBar) || 2)));
    const targetCycles = Math.max(4, Math.min(20, Math.round(Number(parsed.targetCycles) || 8)));

    return {
      cleanText,
      drill: {
        title: parsed.title ? String(parsed.title) : `Practice ${validIds.join(' → ')}`,
        reason: parsed.reason ? String(parsed.reason) : 'Tailored drill from your AI Guitar Tutor.',
        chordIds: validIds,
        bpm,
        strumsPerBar,
        targetCycles,
      },
    };
  } catch {
    return { cleanText };
  }
}

export function generateOfflineCoachReply(
  question: string,
  snapshot: LearnerProfileSnapshot,
  store: ProgressStore
): { content: string; drill?: RecommendedDrill; providerLabel: string } {
  const q = question.toLowerCase();
  const evaluation = evaluateLearnerProgress(store);
  const providerLabel = 'Smart Coach (Offline)';

  // 1. Check if asking about a specific chord
  const chordMatch = CHORDS.find((c) => {
    const sym = c.symbol.toLowerCase();
    const name = c.name.toLowerCase();
    return (
      q.includes(`${sym} chord`) ||
      q.includes(`play ${sym}`) ||
      q.includes(`how to ${sym}`) ||
      q.includes(name)
    );
  });

  if (chordMatch && (q.includes('how') || q.includes('play') || q.includes('finger') || q.includes('chord'))) {
    const stringNames = ['Low E (6th)', 'A (5th)', 'D (4th)', 'G (3rd)', 'B (2nd)', 'High e (1st)'];
    const fingerNames = ['', 'Index (1)', 'Middle (2)', 'Ring (3)', 'Pinky (4)'];
    const placementLines = chordMatch.frets
      .map((fret, idx) => {
        if (fret === -1) return `- **${stringNames[idx]}**: Mute / skip (don't strum)`;
        if (fret === 0) return `- **${stringNames[idx]}**: Play open (no finger)`;
        const fName = fingerNames[chordMatch.fingers[idx]] || 'Finger';
        return `- **${stringNames[idx]}**: Press **fret ${fret}** with **${fName}**`;
      })
      .join('\n');

    return {
      providerLabel,
      content: [
        `Here is how to play **${chordMatch.name} (${chordMatch.symbol})**:`,
        placementLines,
        '',
        `**Coach Tip:** ${chordMatch.tip}`,
      ].join('\n'),
      drill: {
        title: `Practice ${chordMatch.symbol} with a friendly partner`,
        reason: `Pair ${chordMatch.symbol} at a comfortable beginner speed so your fingers memorize the shape.`,
        chordIds: chordMatch.id === 'Em' ? ['Em', 'Am'] : [chordMatch.id, chordMatch.id === 'D' ? 'A' : 'D'],
        bpm: 55,
        strumsPerBar: 2,
        targetCycles: 6,
      },
    };
  }

  // 2. Buzzing / dead strings / muted sound
  if (q.includes('buzz') || q.includes('mute') || q.includes('dead') || q.includes('clean') || q.includes('ring')) {
    return {
      providerLabel,
      content: [
        'String buzz happens to every beginner — here are the **3 quick fixes**:',
        '1. **Slide closer to the metal fret wire:** Don\'t press in the center of the box. Put your fingertip right behind the metal fret bar toward the guitar body.',
        '2. **Arch your fingers like holding a tennis ball:** Use the very tips of your fingers so the fleshy pad doesn\'t accidentally brush the string below.',
        '3. **Do the 1-string pluck test:** Hold your chord and pluck each string slowly one by one. Whichever string buzzes tells you the exact finger to adjust!',
        '',
        `Try testing your current chords (**${snapshot.currentChords.join(' → ')}**) slowly with **Mic Listen** on.`,
      ].join('\n'),
      drill: evaluation.recommendedDrill,
    };
  }

  // 3. Sore fingertips / hand pain
  if (q.includes('hurt') || q.includes('pain') || q.includes('sore') || q.includes('finger')) {
    return {
      providerLabel,
      content: [
        'Mild fingertip tenderness is completely normal during your first 2–3 weeks while your skin builds soft calluses!',
        '- **Keep sessions short & daily:** 10 minutes every day beats 1 hour once a week.',
        '- **Don\'t death-grip the neck:** Place your fingertip right behind the metal fret wire — you need far less pressure than you think.',
        '- **Check wrist posture:** Keep your wrist relaxed and straight; if you feel sharp wrist pain, take a 2-minute break and shake your hand out.',
      ].join('\n'),
    };
  }

  // 4. Switching faster / timing / rhythm
  if (q.includes('switch') || q.includes('fast') || q.includes('slow') || q.includes('rhythm') || q.includes('beat')) {
    const pairTip =
      snapshot.currentChords.length >= 2
        ? getTransitionTip(snapshot.currentChords[0], snapshot.currentChords[1])
        : null;
    return {
      providerLabel,
      content: [
        'Here is how beginners unlock smooth, effortless chord changes:',
        '- **Use switch beats (`1+3 sw` or `2+2 sw`):** Give yourself 2–3 beats to move calmly instead of panicking.',
        '- **Look ahead early:** Look at the amber `NEXT` chord card *before* you lift your fingers.',
        pairTip
          ? `- **Your current pair trick (${snapshot.currentChords[0]} → ${snapshot.currentChords[1]}):** ${pairTip}`
          : '- **Keep fingers close:** Hover your fingertips just 1 cm above the strings when moving.',
        '- **Never speed up until it feels easy:** Slow & clean builds muscle memory 3x faster than fast & sloppy.',
      ].join('\n'),
      drill: evaluation.recommendedDrill,
    };
  }

  // 5. Tuning / strings
  if (q.includes('tune') || q.includes('tuner') || q.includes('string')) {
    return {
      providerLabel,
      content: [
        'An out-of-tune guitar makes even perfect chords sound wrong! Always tune before practicing:',
        '- **Standard 6 strings (thickest to thinnest):** **E – A – D – G – B – e** (*"Eddie Ate Dynamite, Good Bye Eddie"*).',
        '- Open the **Tuner** tab at the top, turn on your microphone, and pluck one string at a time.',
        '- Turn the tuning peg **slowly** until the needle hits the green **In Tune** center zone.',
      ].join('\n'),
    };
  }

  // 6. Progress evaluation / review / what next (default rich evaluation)
  const lines: string[] = [];
  lines.push(
    `**Your Progress Evaluation — ${snapshot.stageLabel} (${snapshot.skillScore}/100)**`
  );

  if (snapshot.totalSessions === 0) {
    lines.push(
      'You are right at Day 0 — the best place to build clean habits from scratch!'
    );
    lines.push(
      '- **Step 1:** Open the **Tuner** tab and tune your 6 strings to green.'
    );
    lines.push(
      '- **Step 2:** Check **Day-0 Basics** in the **Learn** tab to hear each string and learn how chord diagrams work.'
    );
    lines.push(
      '- **Step 3:** Start with our gentlest first drill below (**Em ↔ Am at 50 BPM** with 3 full switch beats!).'
    );
  } else {
    lines.push(
      `You've completed **${snapshot.totalSessions} session${snapshot.totalSessions === 1 ? '' : 's'}** (${snapshot.totalSwitches} total chord switches, ${snapshot.streakDays}-day streak).`
    );

    if (snapshot.strongChords.length > 0) {
      lines.push(`- **What's going well:** Your cleanest chords so far are **${snapshot.strongChords.join(', ')}**.`);
    }

    if (snapshot.weakTransitions.length > 0) {
      const weakest = snapshot.weakTransitions[0];
      lines.push(
        `- **Main focus area:** **${weakest.pair}** (avg clarity ${weakest.clarity}%, best ${weakest.bestBpm} BPM). Slowing down 5 BPM with extra switch beats will make this click quickly.`
      );
    } else if (snapshot.weakChords.length > 0) {
      const wc = snapshot.weakChords[0];
      lines.push(
        `- **Main focus area:** **${wc.chordId}** (avg clarity ${wc.clarity}%). Check that every fingertip sits right behind the metal fret wire.`
      );
    }

    lines.push(`- **Next Step:** ${evaluation.recommendedDrill.reason}`);
  }

  return {
    providerLabel,
    content: lines.join('\n'),
    drill: evaluation.recommendedDrill,
  };
}

export interface TutorResponse {
  content: string;
  providerLabel: string;
  drill?: RecommendedDrill;
  warning?: string;
}

export async function askGuitarTutor(
  question: string,
  recentMessages: TutorMessage[],
  snapshot: LearnerProfileSnapshot,
  settings: TutorSettings,
  store: ProgressStore
): Promise<TutorResponse> {
  if (settings.provider === 'offline') {
    return generateOfflineCoachReply(question, snapshot, store);
  }

  const systemPrompt = buildTutorSystemPrompt(snapshot);
  const chatHistory = recentMessages.slice(-6).map((m) => ({
    role: m.role,
    content: m.content,
  }));
  const messages = [
    { role: 'system' as const, content: systemPrompt },
    ...chatHistory,
    { role: 'user' as const, content: question },
  ];

  const isOpenRouter = settings.provider === 'openrouter';
  const apiKey = isOpenRouter ? settings.openRouterKey.trim() : settings.groqKey.trim();
  const model = isOpenRouter ? settings.openRouterModel : settings.groqModel;

  // If no key entered in browser, try Vercel /api/tutor proxy first; if unavailable, fall back cleanly to Offline Coach
  if (!apiKey) {
    try {
      const proxyRes = await fetch('/api/tutor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider: settings.provider, model, messages }),
      });
      if (proxyRes.ok) {
        const data = (await proxyRes.json()) as { content?: string; model?: string };
        if (data.content) {
          const parsed = parseDrillFromReply(data.content);
          return {
            content: parsed.cleanText,
            drill: parsed.drill,
            providerLabel: isOpenRouter ? 'OpenRouter AI' : 'Groq AI',
          };
        }
      }
    } catch {
      // ignore — local dev has no /api/tutor unless deployed on Vercel
    }

    const fallback = generateOfflineCoachReply(question, snapshot, store);
    return {
      ...fallback,
      warning: `No ${isOpenRouter ? 'OpenRouter' : 'Groq'} API key added yet — answered using Built-in Smart Coach. Add your free key in Tutor Settings anytime!`,
    };
  }

  const endpoint = isOpenRouter
    ? 'https://openrouter.ai/api/v1/chat/completions'
    : 'https://api.groq.com/openai/v1/chat/completions';

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${apiKey}`,
  };
  if (isOpenRouter) {
    headers['HTTP-Referer'] = window.location.origin;
    headers['X-Title'] = 'FretSwitch AI Guitar Tutor';
  }

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model,
        messages,
        temperature: 0.6,
        max_tokens: 450,
      }),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      const reason =
        res.status === 401
          ? 'Your API key looks invalid — double-check it in Tutor Settings.'
          : res.status === 429
            ? 'Free rate limit reached for a moment — wait a minute or switch provider.'
            : `API error (${res.status})${errText ? `: ${errText.slice(0, 100)}` : ''}`;
      const fallback = generateOfflineCoachReply(question, snapshot, store);
      return {
        ...fallback,
        warning: `${reason} Showing Built-in Smart Coach reply below.`,
      };
    }

    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const rawContent = data.choices?.[0]?.message?.content?.trim();

    if (!rawContent) {
      const fallback = generateOfflineCoachReply(question, snapshot, store);
      return {
        ...fallback,
        warning: 'The AI returned an empty response. Showing Built-in Smart Coach reply below.',
      };
    }

    const parsed = parseDrillFromReply(rawContent);
    return {
      content: parsed.cleanText,
      drill: parsed.drill,
      providerLabel: isOpenRouter ? `OpenRouter (${model})` : `Groq (${model})`,
    };
  } catch {
    const fallback = generateOfflineCoachReply(question, snapshot, store);
    return {
      ...fallback,
      warning: 'Could not reach the AI server (check internet connection). Answered with Built-in Smart Coach.',
    };
  }
}
