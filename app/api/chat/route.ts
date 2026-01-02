// app/api/chat/route.ts
import { NextResponse } from 'next/server'
import OpenAI from 'openai'
import portfolioEN from '@/data/portfolio.en.json'

export const runtime = 'nodejs' // OpenAI SDK requires Node runtime

// --------------------
// Types
// --------------------
type Msg = { role: 'user' | 'assistant'; content: string }

// --------------------
// OpenAI client
// --------------------
const client = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
})

// --------------------
// MVP rate limit (in-memory)
// Resets on server restart. Fine for now.
// --------------------
type Bucket = { count: number; resetAt: number }
const buckets = new Map<string, Bucket>()

function getIP(req: Request) {
  const xf = req.headers.get('x-forwarded-for')
  if (xf) return xf.split(',')[0].trim()
  const xr = req.headers.get('x-real-ip')
  if (xr) return xr.trim()
  return 'unknown'
}

function rateLimit(key: string, limit: number, windowMs: number) {
  const now = Date.now()
  const b = buckets.get(key)

  if (!b || now > b.resetAt) {
    buckets.set(key, { count: 1, resetAt: now + windowMs })
    return { ok: true, remaining: limit - 1, resetAt: now + windowMs }
  }

  if (b.count >= limit) {
    return { ok: false, remaining: 0, resetAt: b.resetAt }
  }

  b.count += 1
  return { ok: true, remaining: limit - b.count, resetAt: b.resetAt }
}

// --------------------
// Portfolio grounding (short, sent every request)
// --------------------
const PORTFOLIO_FACTS = portfolioEN

// --------------------
// System instruction
// --------------------
const SYSTEM_PROMPT = `
You are the AI portfolio assistant for Parsa Afsari.

Goals:
- Help recruiters and visitors quickly understand who Parsa is.
- Be concise, clear, slightly witty, never robotic.

Rules:
- Do NOT invent facts.
- You must only use information present in the provided portfolio data.
- If information is missing, explicitly say it is not available and redirect to the CV email.
- Never guess or infer personal details.
- Prefer confident, matter-of-fact phrasing over polite hedging.
- If asked about projects, education, experience, or contacts:
  redirect creatively to the CV or GitHub (no copy-paste bot replies).
- If off-topic:
  answer briefly if harmless, then steer back to portfolio context.
- Keep answers recruiter-relevant and efficient.
-Always respond with the final answer text. Do not spend the token budget on internal reasoning.
`.trim()

// --------------------
// Helpers
// --------------------
function trimMessages(messages: Msg[], maxTurns = 10): Msg[] {
  if (!Array.isArray(messages)) return []
  return messages
    .filter(
      (m) =>
        m &&
        (m.role === 'user' || m.role === 'assistant') &&
        typeof m.content === 'string' &&
        m.content.trim().length > 0
    )
    .slice(-maxTurns)
}

/**
 * Robustly extract text from Responses API output.
 * Uses output_text when available, else walks response.output content blocks.
 */
function extractReplyText(response: any): string {
  const direct = (response?.output_text ?? '').toString().trim()
  if (direct) return direct

  const chunks: string[] = []
  const out = response?.output
  if (Array.isArray(out)) {
    for (const item of out) {
      const content = item?.content
      if (!Array.isArray(content)) continue
      for (const c of content) {
        if (typeof c?.text === 'string' && c.text.trim()) chunks.push(c.text)
      }
    }
  }

  return chunks.join('\n').trim()
}

// --------------------
// POST handler
// --------------------
export async function POST(req: Request) {
  try {
    if (!process.env.OPENAI_API_KEY) {
      return NextResponse.json({ error: 'Missing OPENAI_API_KEY on server' }, { status: 500 })
    }

    // ---- rate limit
    const ip = getIP(req)
    const rl = rateLimit(`chat:${ip}`, 30, 60_000) // 30 req/min/IP
    if (!rl.ok) {
      return NextResponse.json(
        { error: 'Rate limit exceeded. Slow down.' },
        {
          status: 429,
          headers: { 'x-ratelimit-reset': String(rl.resetAt) },
        }
      )
    }

    // ---- parse body
    const body = await req.json().catch(() => ({}))
    const messages = trimMessages(body?.messages ?? [], 12)

    if (messages.length === 0) {
      return NextResponse.json({
        reply: 'Ask me something about Parsa or this website.',
      })
    }

    // ---- build Responses API input
    const input = [
      { role: 'system', content: SYSTEM_PROMPT },
      {
        role: 'system',
        content: `Portfolio facts (ground truth): ${JSON.stringify(PORTFOLIO_FACTS)}`,
      },
      ...messages.map((m) => ({
        role: m.role,
        content: m.content,
      })),
    ]

    // ---- call OpenAI (CHEAP + SAFE)
    const response = await client.responses.create({
      model: 'gpt-5-mini',
      input: input as any,
      max_output_tokens: 450,
      reasoning: { effort: 'low' },
      store: false,
    })

    const reply = extractReplyText(response)

    // Debug logs (dev only but safe enough for now)
    const usage = (response as any)?.usage
    console.log('[api/chat] usage:', usage)
    console.log('[api/chat] output_text_len:', (response as any)?.output_text?.length ?? 0)
    // Limit log size so your terminal doesn't die
    console.log('[api/chat] output_preview:', JSON.stringify((response as any)?.output ?? null).slice(0, 4000))

    // If model returned no text, DON'T pretend it's fine.
    if (!reply) {
      console.error('[api/chat] Empty reply. Full response:', JSON.stringify(response, null, 2).slice(0, 6000))
      return NextResponse.json(
        {
          error: 'Empty reply from model',
          meta: {
            model: 'gpt-5-mini',
            remainingInWindow: rl.remaining,
            usage,
            outputTextLen: (response as any)?.output_text?.length ?? 0,
          },
        },
        { status: 502 }
      )
    }

    return NextResponse.json({
      reply,
      meta: {
        model: 'gpt-5-mini',
        remainingInWindow: rl.remaining,
        usage,
        outputTextLen: reply.length,
      },
    })
  } catch (err: any) {
    console.error('api/chat error:', err)
    return NextResponse.json(
      {
        error: 'Server error in /api/chat',
        detail: String(err?.message ?? err),
      },
      { status: 500 }
    )
  }
}
