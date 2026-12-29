/**
 * Optional Vercel Serverless Function (/api/tutor).
 * When deployed to Vercel, you can set OPENROUTER_API_KEY or GROQ_API_KEY
 * in Vercel Project Environment Variables so visitors can use the AI Tutor
 * without entering an API key in the browser.
 */
interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

interface TutorRequestBody {
  provider?: 'openrouter' | 'groq';
  model?: string;
  messages?: ChatMessage[];
}

export default async function handler(req: { method?: string; body?: TutorRequestBody }, res: {
  status: (code: number) => { json: (data: unknown) => void };
}) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const body = req.body ?? {};
  const provider = body.provider === 'groq' ? 'groq' : 'openrouter';
  const messages = Array.isArray(body.messages) ? body.messages : [];

  if (messages.length === 0) {
    res.status(400).json({ error: 'Missing messages' });
    return;
  }

  const apiKey =
    provider === 'groq' ? process.env.GROQ_API_KEY : process.env.OPENROUTER_API_KEY;

  if (!apiKey) {
    res.status(503).json({ error: `Server ${provider} API key not configured` });
    return;
  }

  const endpoint =
    provider === 'groq'
      ? 'https://api.groq.com/openai/v1/chat/completions'
      : 'https://openrouter.ai/api/v1/chat/completions';

  const model =
    body.model || (provider === 'groq' ? 'qwen/qwen3-32b' : 'openrouter/free');

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${apiKey}`,
  };
  if (provider === 'openrouter') {
    headers['X-Title'] = 'FretSwitch AI Guitar Tutor';
  }

  try {
    const upstream = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model,
        messages,
        temperature: 0.6,
        max_tokens: 450,
      }),
    });

    if (!upstream.ok) {
      const detail = await upstream.text().catch(() => '');
      res.status(upstream.status).json({ error: detail.slice(0, 200) });
      return;
    }

    const data = (await upstream.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = data.choices?.[0]?.message?.content ?? '';
    res.status(200).json({ content, model });
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : 'Upstream AI request failed',
    });
  }
}
