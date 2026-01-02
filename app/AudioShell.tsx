'use client'

import { useEffect, useRef } from 'react'

const KEY = 'bgm_state_v1'

export default function AudioShell() {
  const audioRef = useRef<HTMLAudioElement | null>(null)

  useEffect(() => {
    const a = audioRef.current
    if (!a) return

    a.loop = true
    a.preload = 'auto'
    a.playsInline = true

    // restore time
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) || '{}')
      if (typeof saved.t === 'number' && isFinite(saved.t)) a.currentTime = Math.max(0, saved.t)
    } catch {}

    // attempt autoplay (muted)
    a.muted = true
    a.volume = 0
    a.play().catch(() => {})

    // unmute + ramp on first interaction
    const unlock = () => {
      const target = 0.55
      const start = Number.isFinite(a.volume) ? a.volume : 0
      const t0 = performance.now()
      const dur = 1200

      a.muted = false
      a.play().catch(() => {})

      const step = (now: number) => {
        const k = Math.min(Math.max((now - t0) / dur, 0), 1)
        a.volume = start + (target - start) * k
        if (k < 1) requestAnimationFrame(step)
      }
      requestAnimationFrame(step)

      window.removeEventListener('pointerdown', unlock)
      window.removeEventListener('keydown', unlock)
    }

    window.addEventListener('pointerdown', unlock)
    window.addEventListener('keydown', unlock)

    // persist time
    const id = window.setInterval(() => {
      try {
        localStorage.setItem(KEY, JSON.stringify({ t: a.currentTime || 0 }))
      } catch {}
    }, 500)

    return () => {
      window.clearInterval(id)
      window.removeEventListener('pointerdown', unlock)
      window.removeEventListener('keydown', unlock)
    }
  }, [])

  return <audio ref={audioRef} src="/B.mp3" />
}
