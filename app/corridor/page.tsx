'use client'

import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { PointerLockControls, OrbitControls, useGLTF } from '@react-three/drei'
import * as THREE from 'three'

function Room() {
  const { scene } = useGLTF('/models/corridor.glb')
  return <primitive object={scene} />
}

function CenterMessage({
  text,
  opacity,
  zIndex = 10000,
}: {
  text: string
  opacity: number
  zIndex?: number
}) {
  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        display: 'grid',
        placeItems: 'center',
        pointerEvents: 'none',
        zIndex,
        opacity,
        transition: 'opacity 1500ms ease',
      }}
    >
      <div
        style={{
          maxWidth: 900,
          padding: '0 24px',
          textAlign: 'center',
          color: 'rgba(255,255,255,0.92)',
          fontFamily:
            '-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
          fontWeight: 500,
          letterSpacing: '-0.02em',
          lineHeight: 1.25,
          fontSize: 'clamp(20px, 3.0vw, 40px)',
          textShadow: '0 8px 40px rgba(0,0,0,0.6)',
          whiteSpace: 'pre-line',
        }}
      >
        {text}
      </div>
    </div>
  )
}

/** HUD stats updater (must run inside Canvas) */
function CameraStatsUpdater({
  enabled,
  onUpdate,
}: {
  enabled: boolean
  onUpdate: (s: string) => void
}) {
  const last = useRef('')

  useFrame(({ camera }) => {
    if (!enabled) return

    const p = camera.position
    const r = camera.rotation
    const yawDeg = THREE.MathUtils.radToDeg(r.y)

    const dir = new THREE.Vector3()
    camera.getWorldDirection(dir)
    const target = new THREE.Vector3().copy(p).add(dir.multiplyScalar(1.0))

    const s = `pos: [${p.x.toFixed(3)}, ${p.y.toFixed(3)}, ${p.z.toFixed(3)}]
rot: [${r.x.toFixed(3)}, ${r.y.toFixed(3)}, ${r.z.toFixed(3)}]
yaw(deg): ${yawDeg.toFixed(1)}
lookAt: [${target.x.toFixed(3)}, ${target.y.toFixed(3)}, ${target.z.toFixed(3)}]`

    if (s !== last.current) {
      last.current = s
      onUpdate(s)
    }
  })

  return null
}

/**
 * FPS-ish free movement:
 * - Click to lock mouse (PointerLockControls)
 * - WASD move
 * - Shift = faster
 * - Space = up, Ctrl = down (debug fly mode)
 */
function FreeFlyControls({
  enabled,
  speed = 2.2,
  sprint = 4.2,
}: {
  enabled: boolean
  speed?: number
  sprint?: number
}) {
  const keys = useRef<Record<string, boolean>>({})
  const v = useMemo(() => new THREE.Vector3(), [])
  const dir = useMemo(() => new THREE.Vector3(), [])
  const right = useMemo(() => new THREE.Vector3(), [])
  const up = useMemo(() => new THREE.Vector3(0, 1, 0), [])
  const { camera } = useThree()

  useEffect(() => {
    const down = (e: KeyboardEvent) => (keys.current[e.code] = true)
    const upk = (e: KeyboardEvent) => (keys.current[e.code] = false)
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', upk)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', upk)
    }
  }, [])

  useFrame((_, delta) => {
    if (!enabled) return

    const k = keys.current
    const isSprint = !!(k.ShiftLeft || k.ShiftRight)
    const spd = isSprint ? sprint : speed
    const step = spd * delta

    // forward direction (flattened)
    camera.getWorldDirection(dir)
    dir.y = 0
    dir.normalize()

    // right direction
    right.copy(dir).cross(up).normalize()

    v.set(0, 0, 0)

    if (k.KeyW) v.add(dir)
    if (k.KeyS) v.sub(dir)
    if (k.KeyD) v.add(right)
    if (k.KeyA) v.sub(right)

    // fly vertical (debug)
    if (k.Space) v.y += 1
    if (k.ControlLeft || k.ControlRight) v.y -= 1

    if (v.lengthSq() > 0) {
      v.normalize().multiplyScalar(step)
      camera.position.add(v)
    }
  })

  return null
}

export default function Home() {
  const [sceneMounted, setSceneMounted] = useState(false)
  const [introOpacity, setIntroOpacity] = useState(0)
  const [sceneOpacity, setSceneOpacity] = useState(0)

  // HUD
  const [camStats, setCamStats] = useState('')
  const [hudVisible, setHudVisible] = useState(true)

  // controls mode: "free" (pointer lock + wasd) or "orbit"
  const [mode, setMode] = useState<'free' | 'orbit'>('free')

  // audio
  const audioRef = useRef<HTMLAudioElement | null>(null)

  useEffect(() => {
    setIntroOpacity(1)

    const tMount = window.setTimeout(() => {
      setSceneMounted(true)
      window.setTimeout(() => setSceneOpacity(1), 60)

      // muted autoplay attempt
      const a = audioRef.current
      if (a) {
        a.loop = true
        a.currentTime = 0
        a.muted = true
        a.volume = 0
        a.play().catch(() => {})
      }
    }, 250)

    return () => window.clearTimeout(tMount)
  }, [])

  // silent unmute + volume ramp on first interaction (no UI)
  useEffect(() => {
    const handler = () => {
      const a = audioRef.current
      if (!a) return

      a.play().catch(() => {})
      a.muted = false

      const target = 0.55
      const start = a.volume || 0
      const t0 = performance.now()
      const dur = 1200

      const step = (now: number) => {
        const k = Math.min((now - t0) / dur, 1)
        a.volume = start + (target - start) * k
        if (k < 1) requestAnimationFrame(step)
      }
      requestAnimationFrame(step)

      window.removeEventListener('pointerdown', handler)
      window.removeEventListener('keydown', handler)
    }

    window.addEventListener('pointerdown', handler)
    window.addEventListener('keydown', handler)

    return () => {
      window.removeEventListener('pointerdown', handler)
      window.removeEventListener('keydown', handler)
    }
  }, [])

  // Copy/Print helpers + hotkeys + toggles
  useEffect(() => {
    const copy = async () => {
      const txt = camStats || ''
      if (!txt) return
      try {
        await navigator.clipboard.writeText(txt)
        console.log('[HUD] Copied camera stats to clipboard.')
      } catch {
        console.log('[HUD] Clipboard blocked. Printing instead:\n' + txt)
      }
    }

    const print = () => {
      const txt = camStats || ''
      if (!txt) return
      console.log('[HUD] Camera stats:\n' + txt)
    }

    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName?.toLowerCase()
      if (tag === 'input' || tag === 'textarea') return

      if (e.code === 'KeyC') copy()
      if (e.code === 'KeyP') print()

      // H = toggle HUD
      if (e.code === 'KeyH') setHudVisible(v => !v)

      // O = toggle orbit/free
      if (e.code === 'KeyO') setMode(m => (m === 'free' ? 'orbit' : 'free'))
    }

    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [camStats])

  // fog tuned so it doesn't turn into a black oil spill again
  const roomFog = useMemo(() => ({ color: '#0b0b10', near: 1.0, far: 32.0 }), [])

  return (
    <div style={{ width: '100vw', height: '100vh', background: 'black', position: 'relative' }}>
      <audio ref={audioRef} src="/B.mp3" preload="auto" playsInline />

      {/* Keep your texts */}
      <CenterMessage text={'Dear visitor, welcome'} opacity={introOpacity} zIndex={10001} />
      <CenterMessage
        text={"You're taking a tour inside my room.\nFeel free to walk in and ask any questions."}
        opacity={0} // kept, hidden in debug mode
        zIndex={10002}
      />

      {/* HUD */}
      {hudVisible && (
        <div
          style={{
            position: 'fixed',
            top: 14,
            left: 14,
            zIndex: 10005,
            color: 'rgba(255,255,255,0.9)',
            fontFamily:
              'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace',
            fontSize: 12,
            lineHeight: 1.35,
            padding: '10px 12px',
            background: 'rgba(0,0,0,0.55)',
            border: '1px solid rgba(255,255,255,0.14)',
            borderRadius: 10,
            whiteSpace: 'pre',
            maxWidth: 'min(620px, 92vw)',
          }}
        >
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 8, flexWrap: 'wrap' }}>
            <button
              onClick={async () => {
                const txt = camStats || ''
                if (!txt) return
                try {
                  await navigator.clipboard.writeText(txt)
                } catch {}
              }}
              style={btnStyle}
              title="Copy HUD text (hotkey: C)"
            >
              Copy (C)
            </button>

            <button
              onClick={() => {
                const txt = camStats || ''
                if (!txt) return
                console.log('[HUD] Camera stats:\n' + txt)
              }}
              style={btnStyle}
              title="Print HUD text to console (hotkey: P)"
            >
              Print (P)
            </button>

            <button onClick={() => setHudVisible(false)} style={btnStyle} title="Hide HUD (hotkey: H)">
              Hide (H)
            </button>

            <button
              onClick={() => setMode(m => (m === 'free' ? 'orbit' : 'free'))}
              style={btnStyle}
              title="Toggle controls (hotkey: O)"
            >
              Mode: {mode === 'free' ? 'Free' : 'Orbit'} (O)
            </button>

            <div style={{ opacity: 0.75, fontSize: 11 }}>
              Free: click to lock mouse, WASD, Shift sprint, Space/Ctrl fly | Orbit: LMB rotate, RMB pan, Wheel zoom
            </div>
          </div>

          {camStats || '...'}
        </div>
      )}

      {sceneMounted && (
        <div
          style={{
            width: '100%',
            height: '100%',
            opacity: sceneOpacity,
            transition: 'opacity 800ms ease',
          }}
        >
          <Canvas
            shadows
            camera={{
              position: [0, 1.6, 3.2],
              fov: 60,
              near: 0.03,
              far: 180,
            }}
            gl={{ antialias: true }}
            onCreated={({ gl }) => {
              gl.outputColorSpace = THREE.SRGBColorSpace
              gl.toneMapping = THREE.ACESFilmicToneMapping
              gl.toneMappingExposure = 1.05
            }}
          >
            <color attach="background" args={['#050506']} />
            <fog attach="fog" args={[roomFog.color, roomFog.near, roomFog.far]} />

            <ambientLight intensity={0.32} />
            <directionalLight
              position={[2.5, 3.5, 2.0]}
              intensity={0.85}
              castShadow
              shadow-mapSize-width={1024}
              shadow-mapSize-height={1024}
            />
            <pointLight position={[-2, 1.6, -1]} intensity={0.35} distance={18} />

            <Suspense fallback={null}>
              <Room />
            </Suspense>

            {/* Controls */}
            {mode === 'free' ? (
              <>
                <PointerLockControls />
                <FreeFlyControls enabled />
              </>
            ) : (
              <OrbitControls enableDamping dampingFactor={0.08} rotateSpeed={0.6} zoomSpeed={0.9} panSpeed={0.65} />
            )}

            <CameraStatsUpdater enabled onUpdate={setCamStats} />
          </Canvas>
        </div>
      )}
    </div>
  )
}

const btnStyle: React.CSSProperties = {
  pointerEvents: 'auto',
  padding: '6px 10px',
  borderRadius: 8,
  border: '1px solid rgba(255,255,255,0.18)',
  background: 'rgba(255,255,255,0.06)',
  color: 'rgba(255,255,255,0.92)',
  cursor: 'pointer',
  fontSize: 12,
}

// Optional preload to reduce stutter
useGLTF.preload('/models/corridor.glb')
