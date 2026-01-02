// app/room/_components/ChatPanel.tsx
'use client'

import React, { useEffect, useRef, useState } from 'react'

type Lang = 'EN' | 'IT'
type ChatMsg = { role: 'user' | 'assistant'; text: string }

const uiFont =
  '-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "Segoe UI", Roboto, Helvetica, Arial, sans-serif'

const PANEL_FADE_MS = 900

function PanelShell({
  children,
  side,
  wide = false,
  show = true,
}: {
  children: React.ReactNode
  side: 'left' | 'right'
  wide?: boolean
  show?: boolean
}) {
  return (
    <div
      style={{
        position: 'fixed',
        top: 18,
        bottom: 18,
        width: wide ? 'min(560px, 48vw)' : 'min(460px, 45vw)',
        [side]: 18,
        zIndex: 70000,
        borderRadius: 18,
        border: '1px solid rgba(255,255,255,0.12)',
        background: 'rgba(0,0,0,0.48)',
        backdropFilter: 'blur(10px)',
        WebkitBackdropFilter: 'blur(10px)',
        boxShadow: '0 22px 70px rgba(0,0,0,0.55)',
        overflow: 'hidden',
        display: 'grid',
        gridTemplateRows: 'auto 1fr auto',

        opacity: show ? 1 : 0,
        transition: `opacity ${PANEL_FADE_MS}ms ease`,
        pointerEvents: show ? 'auto' : 'none',
      }}
    >
      {children}
    </div>
  )
}

const t = {
  EN: {
    leftTitle: 'Ask questions from my AI',
    leftSub: 'ever wondered how a live pdf could feel like ? this could be it! ask some questions about me.',
    inputPh: 'Type a question…',
    send: 'Send',
    boot:
      'Ask anything about me, my work, or why this website is a 3D room instead of the usual beige LinkedIn wallpaper.',
  },
  IT: {
    leftTitle: 'Fai domande alla mia AI',
    leftSub: 'i sei mai chiesto come potrebbe sembrare un PDF vivo?\n' +
        'Potrebbe essere proprio questo. Fai qualche domanda su di me.',
    inputPh: 'Scrivi una domanda…',
    send: 'Invia',
    boot:
      'Chiedimi qualsiasi cosa su Parsa, i suoi progetti, o perché questo sito è una stanza 3D invece del solito portfolio grigio.',
  },
} as const

export default function ChatPanel({
  lang,
  show,
  onAssistantReply,
}: {
  lang: Lang
  show: boolean
  onAssistantReply?: () => void
}) {
  const [messages, setMessages] = useState<ChatMsg[]>([{ role: 'assistant', text: t[lang].boot }])
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const listRef = useRef<HTMLDivElement | null>(null)

  // reset welcome message when language changes (only if user hasn't chatted)
  useEffect(() => {
    setMessages((prev) => {
      if (prev.length === 1 && prev[0].role === 'assistant') return [{ role: 'assistant', text: t[lang].boot }]
      return prev
    })
  }, [lang])

  useEffect(() => {
    const el = listRef.current
    if (!el) return
    el.scrollTop = el.scrollHeight
  }, [messages, busy])

  async function send() {
    const text = draft.trim()
    if (!text || busy) return

    setDraft('')
    setError(null)

    // IMPORTANT: build nextMessages synchronously so the API gets the latest user input
    const nextMessages: ChatMsg[] = [...messages, { role: 'user', text }]

    // optimistic UI
    setMessages(nextMessages)
    setBusy(true)

    try {
      // convert to API format from the up-to-date array (NOT stale state)
      const apiMessages = nextMessages.slice(-10).map((m) => ({ role: m.role, content: m.text }))

      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: 'gpt-5-mini', // cheapest sensible default
          messages: apiMessages,
          lang,
        }),
      })

      const data = await res.json().catch(() => ({}))

      if (!res.ok) {
        const msg = data?.error || `API error (${res.status})`
        throw new Error(msg)
      }

            const reply = (data?.reply ?? '').toString().trim()
      setMessages((m) => [...m, { role: 'assistant', text: reply || '…' }])
      onAssistantReply?.()
    } catch (e: any) {
      console.error(e)
      setError(e?.message || 'Chat failed.')
      setMessages((m) => [
        ...m,
        {
          role: 'assistant',
          text:
            lang === 'IT'
              ? 'Errore. Il backend sta facendo il drama. Riprova.'
              : 'Error. Backend decided to be dramatic. Try again.',
        },
      ])
    } finally {
      setBusy(false)
    }
  }

  return (
    <PanelShell side="left" wide show={show}>
      <div
        style={{
          padding: '16px 16px 12px',
          borderBottom: '1px solid rgba(255,255,255,0.10)',
          background: 'rgba(0,0,0,0.30)',
        }}
      >
        <div style={{ fontFamily: uiFont, fontSize: 20, fontWeight: 950, color: 'rgba(255,255,255,0.94)' }}>
          {t[lang].leftTitle}
        </div>
        <div style={{ fontFamily: uiFont, fontSize: 14, marginTop: 6, color: 'rgba(255,255,255,0.62)' }}>
          {t[lang].leftSub}
        </div>
      </div>

      <div
        ref={listRef}
        style={{
          padding: 16,
          overflowY: 'auto',
          display: 'grid',
          gap: 12,
          alignContent: 'start',
        }}
      >
        {messages.map((m, i) => {
          const isUser = m.role === 'user'
          return (
            <div
              key={i}
              style={{
                justifySelf: isUser ? 'end' : 'start',
                maxWidth: '92%',
                borderRadius: 16,
                padding: '12px 14px',
                fontFamily: uiFont,
                fontSize: 15,
                lineHeight: 1.45,
                color: 'rgba(255,255,255,0.92)',
                background: isUser ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.07)',
                border: '1px solid rgba(255,255,255,0.12)',
                whiteSpace: 'pre-wrap',
              }}
            >
              {m.text}
            </div>
          )
        })}

        {busy && (
          <div
            style={{
              justifySelf: 'start',
              maxWidth: '92%',
              borderRadius: 16,
              padding: '12px 14px',
              fontFamily: uiFont,
              fontSize: 15,
              lineHeight: 1.45,
              color: 'rgba(255,255,255,0.75)',
              background: 'rgba(255,255,255,0.06)',
              border: '1px solid rgba(255,255,255,0.10)',
            }}
          >
            {lang === 'IT' ? 'Sto pensando…' : 'Thinking…'}
          </div>
        )}

        {error && <div style={{ fontFamily: uiFont, fontSize: 12, color: 'rgba(255,120,120,0.9)' }}>{error}</div>}
      </div>

      <div
        style={{
          padding: 14,
          borderTop: '1px solid rgba(255,255,255,0.10)',
          background: 'rgba(0,0,0,0.28)',
          display: 'grid',
          gridTemplateColumns: '1fr auto',
          gap: 12,
        }}
      >
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={t[lang].inputPh}
          onKeyDown={(e) => {
            if (e.key === 'Enter') send()
          }}
          disabled={busy}
          style={{
            width: '100%',
            borderRadius: 12,
            border: '1px solid rgba(255,255,255,0.14)',
            background: 'rgba(255,255,255,0.07)',
            color: 'rgba(255,255,255,0.92)',
            padding: '12px 14px',
            fontFamily: uiFont,
            fontSize: 15,
            outline: 'none',
            opacity: busy ? 0.85 : 1,
          }}
        />
        <button
          onClick={send}
          disabled={busy}
          style={{
            borderRadius: 12,
            border: '1px solid rgba(255,255,255,0.14)',
            background: 'rgba(255,255,255,0.12)',
            color: 'rgba(255,255,255,0.94)',
            padding: '12px 14px',
            fontFamily: uiFont,
            fontSize: 15,
            fontWeight: 950,
            cursor: busy ? 'not-allowed' : 'pointer',
            opacity: busy ? 0.6 : 1,
          }}
        >
          {t[lang].send}
        </button>
      </div>
    </PanelShell>
  )
}
