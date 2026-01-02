'use client'

import { Suspense, useEffect, useMemo, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import { useRouter } from 'next/navigation'

declare global {
  interface Window {
    __AUDIO__?: {
      ensurePlay: () => void
      rampTo: (target: number, ms: number) => void
      isReady: () => boolean
    }
  }
}

/** ===== Corridor waypoints (YOUR COORDS) ===== */
const START_POS = new THREE.Vector3(-0.144, 1.334, 0.75)
const START_LOOK = new THREE.Vector3(-0.126, 1.226, -0.244)

const MAIN_DOOR_POS = new THREE.Vector3(-0.051, 1.334, -4.404)
const MAIN_DOOR_LOOK = new THREE.Vector3(0.942, 1.246, -4.479)

const MAIN_DOOR_FORWARD = new THREE.Vector3().subVectors(MAIN_DOOR_LOOK, MAIN_DOOR_POS).normalize()
const INSIDE_DOOR_POS = new THREE.Vector3().copy(MAIN_DOOR_POS).add(MAIN_DOOR_FORWARD.multiplyScalar(0.9))

function Corridor() {
  const { scene } = useGLTF('/models/corridor.glb')

  useEffect(() => {
    scene.traverse((obj: any) => {
      if (!obj?.isMesh) return
      if (obj.name !== 'Cube') return

      const mats = Array.isArray(obj.material) ? obj.material : [obj.material]
      for (const m of mats) {
        if (!m) continue
        if (m.color) m.color.setRGB(1, 1, 1)
        if ('emissive' in m && m.emissive) m.emissive.setRGB(0.25, 0.25, 0.25)
        if ('emissiveIntensity' in m) m.emissiveIntensity = 1
        if ('roughness' in m) m.roughness = 0.28
        if ('metalness' in m) m.metalness = 0.0
        m.needsUpdate = true
      }
    })
  }, [scene])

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

function SubtitleLine({
  text,
  opacity,
  zIndex = 10001,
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
          marginTop: 86,
          textAlign: 'center',
          color: 'rgba(255,255,255,0.75)',
          fontFamily:
            '-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
          fontWeight: 500,
          letterSpacing: '-0.01em',
          lineHeight: 1.2,
          fontSize: 'clamp(13px, 1.6vw, 18px)',
          textShadow: '0 8px 40px rgba(0,0,0,0.6)',
          padding: '0 24px',
        }}
      >
        {text}
      </div>
    </div>
  )
}

/** ===== Cinematic corridor camera ===== */
function CorridorCinematic({
  enabled,
  onEntered,
}: {
  enabled: boolean
  onEntered: () => void
}) {
  const { camera } = useThree()

  const tRef = useMemo(() => ({ t: 0 }), [])
  const phaseRef = useMemo(() => ({ phase: 'init' as 'init' | 'walk' | 'enter' | 'done' }), [])

  const p = useMemo(() => new THREE.Vector3(), [])
  const look = useMemo(() => new THREE.Vector3(), [])
  const tmp = useMemo(() => new THREE.Vector3(), [])

  const HOLD_AT_START = 0.55
  const WALK_DUR = 7.5
  const ENTER_DUR = 1.6

  useFrame((_, delta) => {
    if (!enabled) return
    const dt = Math.min(Math.max(delta, 0), 0.05)

    if (phaseRef.phase === 'init') {
      camera.position.copy(START_POS)
      camera.lookAt(START_LOOK)
      tRef.t += dt
      if (tRef.t >= HOLD_AT_START) {
        phaseRef.phase = 'walk'
        tRef.t = 0
      }
      return
    }

    if (phaseRef.phase === 'walk') {
      tRef.t += dt
      const k = THREE.MathUtils.clamp(tRef.t / WALK_DUR, 0, 1)
      const eased = k * k * (3 - 2 * k)

      p.lerpVectors(START_POS, MAIN_DOOR_POS, eased)
      camera.position.copy(p)

      look.lerpVectors(START_LOOK, MAIN_DOOR_LOOK, eased)
      camera.lookAt(look)

      if (k >= 1) {
        phaseRef.phase = 'enter'
        tRef.t = 0
      }
      return
    }

    if (phaseRef.phase === 'enter') {
      tRef.t += dt
      const k = THREE.MathUtils.clamp(tRef.t / ENTER_DUR, 0, 1)
      const eased = k * k * (3 - 2 * k)

      p.lerpVectors(MAIN_DOOR_POS, INSIDE_DOOR_POS, eased)
      camera.position.copy(p)

      tmp.copy(MAIN_DOOR_POS).add(
        new THREE.Vector3()
          .subVectors(MAIN_DOOR_LOOK, MAIN_DOOR_POS)
          .normalize()
          .multiplyScalar(2.0),
      )
      look.lerpVectors(MAIN_DOOR_LOOK, tmp, eased * 0.65)
      camera.lookAt(look)

      if (k >= 1) {
        phaseRef.phase = 'done'
        onEntered()
      }
      return
    }
  })

  return null
}

export default function Home() {
  const router = useRouter()

  const [sceneMounted, setSceneMounted] = useState(false)
  const [sceneOpacity, setSceneOpacity] = useState(0)

  const [introOpacity, setIntroOpacity] = useState(0)
  const [clickOpacity, setClickOpacity] = useState(0)
  const [tourOpacity, setTourOpacity] = useState(0)

  const [cinematicEnabled, setCinematicEnabled] = useState(false)

  const [blackFade, setBlackFade] = useState(true)
  const [finalFadeOut, setFinalFadeOut] = useState(false)

  // Intro timing (your last version minus 1s)
  useEffect(() => {
    setIntroOpacity(1)
    setClickOpacity(1)

    const tMount = window.setTimeout(() => setSceneMounted(true), 650)

    const FADE_IN = 1500
    const EXTRA_FADE_IN = 1500
    const HOLD = 3000
    const TOTAL_MINUS = 1000

    const tFadeOutStart = window.setTimeout(() => {
      setIntroOpacity(0)
      setClickOpacity(0)

      setBlackFade(false)
      setSceneOpacity(1)

      window.setTimeout(() => setCinematicEnabled(true), 1500)
    }, Math.max(400, FADE_IN + EXTRA_FADE_IN + HOLD - TOTAL_MINUS))

    return () => {
      window.clearTimeout(tMount)
      window.clearTimeout(tFadeOutStart)
    }
  }, [])

  // Click-to-sound: talk to AudioShell (persistent audio)
  useEffect(() => {
    const handler = () => {
      const A = window.__AUDIO__
      if (A?.isReady()) {
        A.ensurePlay()
        A.rampTo(0.55, 1100)
      }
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

  const handleCinematicEntered = () => {
    setCinematicEnabled(false)

    setTourOpacity(1)
    window.setTimeout(() => setTourOpacity(0), 2600)

    // fade to black + then navigate to /room
    window.setTimeout(() => {
      setFinalFadeOut(true)
      setSceneOpacity(0)

      // wait for fade to mostly complete, then redirect
      window.setTimeout(() => {
        router.push('/room')
      }, 900)
    }, 3200)
  }

  const fogCfg = useMemo(() => {
    return { color: '#0a0b12', near: 0.25, far: 9.0 }
  }, [])

  return (
    <div style={{ width: '100vw', height: '100vh', background: 'black', position: 'relative' }}>
      {/* black veil at start */}
      <div
        style={{
          position: 'fixed',
          inset: 0,
          pointerEvents: 'none',
          zIndex: 9998,
          background: 'black',
          opacity: blackFade ? 1 : 0,
          transition: 'opacity 1500ms ease',
        }}
      />

      <CenterMessage text={'welcome dear visitor'} opacity={introOpacity} zIndex={10001} />
      <SubtitleLine text={'click for sound'} opacity={clickOpacity} zIndex={10002} />

      <CenterMessage
        text={"You're taking a tour inside my room.\nFeel free to walk in and ask any questions."}
        opacity={tourOpacity}
        zIndex={10003}
      />

      {/* final fade out before route change */}
      <div
        style={{
          position: 'fixed',
          inset: 0,
          pointerEvents: 'none',
          zIndex: 10004,
          background: 'black',
          opacity: finalFadeOut ? 1 : 0,
          transition: 'opacity 1100ms ease',
        }}
      />

      {sceneMounted && (
        <div
          style={{
            width: '100%',
            height: '100%',
            opacity: sceneOpacity,
            transition: 'opacity 1500ms ease',
          }}
        >
          <Canvas
            shadows
            camera={{
              position: [START_POS.x, START_POS.y, START_POS.z],
              fov: 60,
              near: 0.03,
              far: 180,
            }}
            gl={{ antialias: true }}
            onCreated={({ gl, camera }) => {
              // Prevent the "first frame looks at ground" snap:
              camera.position.copy(START_POS)
              camera.lookAt(START_LOOK)
              camera.updateProjectionMatrix()

              gl.outputColorSpace = THREE.SRGBColorSpace
              gl.toneMapping = THREE.ACESFilmicToneMapping
              gl.toneMappingExposure = 0.98
            }}
          >
            <color attach="background" args={['#090a12']} />
            <fog attach="fog" args={[fogCfg.color, fogCfg.near, fogCfg.far]} />

            <ambientLight intensity={0.22} />
            <directionalLight
              position={[2.5, 3.5, 2.0]}
              intensity={0.58}
              castShadow
              shadow-mapSize-width={1024}
              shadow-mapSize-height={1024}
            />
            <pointLight position={[-2, 1.6, -1]} intensity={0.22} distance={12} />

            <Suspense fallback={null}>
              <Corridor />
            </Suspense>

            <CorridorCinematic enabled={cinematicEnabled} onEntered={handleCinematicEntered} />
          </Canvas>
        </div>
      )}
    </div>
  )
}

useGLTF.preload('/models/corridor.glb')
