'use client'

import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { useAnimations, useGLTF } from '@react-three/drei'
import * as THREE from 'three'

import ChatPanel from './_components/ChatPanel'

import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf'
pdfjsLib.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs'

function clamp01(x: number) {
  return Math.max(0, Math.min(1, x))
}
function smoothstep(t: number) {
  t = clamp01(t)
  return t * t * (3 - 2 * t)
}

const uiFont =
  '-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "Segoe UI", Roboto, Helvetica, Arial, sans-serif'

const CC_OWNER = '"Joseph" by Veterock.'

const PANEL_FADE_MS = 900
const ACCORDION_MS = 520

type Lang = 'EN' | 'IT'

const i18n = {
  EN: {
    title: 'Parsa Afsari\nengineering portfolio',
    leftTitle: 'Ask questions from my AI',
    leftSub: 'ANY QUESTION YOU HAVE',
    inputPh: 'Type a question…',
    send: 'Send',
    rightTitle: 'Frequent questions',
    rightSub: 'Click to expand.',
    footerHint: '.',
    skills: 'Skills',
    about: 'About this website',
    cv: 'CV',
    cvHint: 'CV',
    cvPages: (n: number, rendering: boolean) => (rendering ? 'Rendering…' : `${n || 1} page(s)`),
    reset: 'Reset',
    download: 'Download',
    close: 'Close',
    chatTemplateA:
      'any personal questions ? AI is trained with much data of real me so feel free to ask anything , it is acting as my representitive for now',
    aboutText: (ccOwner: string) =>
      `Thanks for visiting my website.\n` +
      `It will definitely be optimized and enhanced in the future.\n` +
      `Due to shortage of time and the January exam season, it was done within only 3 days with budget of a coffee and a pizza kebab.\n` +
      `Using Blender for the 3D environment and Three.js for the website and openAI API, I took the liberty to show a more creative side of myself rather than common portfolios.\n` +
      `If you're a recruiter, I'm definitely looking forward to hear from you.\n\n` +
      `3D model CC belongs to: ${ccOwner}`,
    skillLines: [
      { label: 'Programming Languages:', value: 'Python, C++' },
      { label: 'Databases:', value: 'PostgreSQL/PostGIS, MongoDB' },
      { label: 'Web and Backend:', value: 'Django, CherryPy, REST APIs, MQTT' },
      { label: 'Frontend and Visualization:', value: 'HTML, React, CesiumJS' },
      { label: 'DevOps:', value: 'Docker, Cloud VM Deployment' },
      { label: 'Data Science and AI:', value: 'Machine Learning, Data Processing, Geospatial Analytics' },
      { label: 'Languages:', value: 'Fluent in English, Intermediate in Italian' },
      {
        label: 'Soft Skills:',
        value: 'Adaptable in fast paced environments, quickly learning new tools and adjusting to evolving projects,',
      },
    ],
  },

  IT: {
    title: 'Parsa Afsari\nportfolio di ingegneria',
    leftTitle: 'Fai domande',
    leftSub: 'Interfaccia chat pronta. Il backend arriva dopo.',
    inputPh: 'Scrivi una domanda…',
    send: 'Invia',
    rightTitle: 'Domande frequenti',
    rightSub: 'Clicca per espandere.',
    footerHint: '.',
    skills: 'Competenze',
    about: 'Informazioni sul sito',
    cv: 'CV',
    cvHint: 'CV',
    cvPages: (n: number, rendering: boolean) => (rendering ? 'Rendering…' : `${n || 1} pagina/e`),
    reset: 'Reset',
    download: 'Scarica',
    close: 'Chiudi',
    chatTemplateA: 'Chiedimi qualsiasi cosa sulla stanza, sul CV o sul progetto. (Colleghiamo l’API dopo.)',
    aboutText: (ccOwner: string) =>
      `Grazie per aver visitato il mio sito.\n` +
      `Sarà sicuramente ottimizzato e migliorato in futuro.\n` +
      `Per mancanza di tempo e per la sessione d’esami di gennaio, è stato realizzato in soli 3 giorni.\n` +
      `Usando Blender per l’ambiente 3D e Three.js per il sito e openAI API, ho scelto di mostrare un lato più creativo rispetto ai portfolio tradizionali.\n` +
      `Se sei un recruiter, sarò felice di sentirti.\n\n` +
      `Modello 3D (CC) di: ${ccOwner}`,
    skillLines: [
      { label: 'Linguaggi di programmazione:', value: 'Python, C++' },
      { label: 'Database:', value: 'PostgreSQL/PostGIS, MongoDB' },
      { label: 'Web e Backend:', value: 'Django, CherryPy, REST APIs, MQTT' },
      { label: 'Frontend e Visualizzazione:', value: 'HTML, React, CesiumJS' },
      { label: 'DevOps:', value: 'Docker, Deploy su VM Cloud' },
      { label: 'Data Science e AI:', value: 'Machine Learning, Data Processing, Analisi Geospaziale' },
      { label: 'Lingue:', value: 'Fluente in inglese, Intermedio in italiano' },
      {
        label: 'Soft skills:',
        value: 'Adattabile in ambienti veloci, apprendo rapidamente nuovi strumenti e mi adatto a progetti in evoluzione,',
      },
    ],
  },
} as const

function Room({ onScene }: { onScene: (scene: THREE.Object3D) => void }) {
  const { scene } = useGLTF('/models/room.glb')
  useEffect(() => onScene(scene), [scene, onScene])
  return <primitive object={scene} />
}

function ScreenCVMaterial({ roomScene, enabled }: { roomScene: THREE.Object3D | null; enabled: boolean }) {
  const originalMatRef = useRef<THREE.Material | THREE.Material[] | null>(null)
  const texRef = useRef<THREE.CanvasTexture | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  const screenMesh = useMemo(() => {
    if (!roomScene) return null
    return roomScene.getObjectByName('screen') as THREE.Mesh | null
  }, [roomScene])

  const renderPDFToTexture = async () => {
    if (!canvasRef.current) canvasRef.current = document.createElement('canvas')
    const canvas = canvasRef.current
    const ctx = canvas.getContext('2d')
    if (!ctx) return null

    const pdf = await pdfjsLib.getDocument('/cv.pdf').promise
    const page = await pdf.getPage(1)

    const viewport = page.getViewport({ scale: 3.0 })
    canvas.width = Math.floor(viewport.width)
    canvas.height = Math.floor(viewport.height)

    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)

    await page.render({ canvasContext: ctx as any, viewport, background: '#ffffff' as any }).promise

    const tex = new THREE.CanvasTexture(canvas)
    tex.colorSpace = THREE.SRGBColorSpace
    tex.needsUpdate = true
    return tex
  }

  useEffect(() => {
    let cancelled = false
    const apply = async () => {
      if (!screenMesh) return
      if (!originalMatRef.current) originalMatRef.current = screenMesh.material as any

      if (!enabled) {
        screenMesh.material = originalMatRef.current as any
        ;(screenMesh.material as any).needsUpdate = true
        return
      }

      if (!texRef.current) {
        const tex = await renderPDFToTexture()
        if (cancelled || !tex) return
        texRef.current = tex
      }

      const mat = new THREE.MeshBasicMaterial({ map: texRef.current!, toneMapped: false })
      screenMesh.material = mat as any
      ;(screenMesh.material as any).needsUpdate = true
    }

    apply()
    return () => {
      cancelled = true
    }
  }, [screenMesh, enabled])

  return null
}

function CvOverlay({ open, onClose, lang }: { open: boolean; onClose: () => void; lang: Lang }) {
  const t = i18n[lang]
  const containerRef = useRef<HTMLDivElement | null>(null)
  const [pdfDoc, setPdfDoc] = useState<any>(null)
  const [numPages, setNumPages] = useState(0)
  const [zoom, setZoom] = useState(1.25)
  const [rendering, setRendering] = useState(false)

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const doc = await pdfjsLib.getDocument('/cv.pdf').promise
        if (cancelled) return
        setPdfDoc(doc)
        setNumPages(doc.numPages || 1)
      } catch (e) {
        console.error('Failed to load CV PDF', e)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (!open || !pdfDoc || !containerRef.current) return
    let cancelled = false

    ;(async () => {
      setRendering(true)
      const container = containerRef.current!
      container.innerHTML = ''

      for (let p = 1; p <= numPages; p++) {
        if (cancelled) break
        const page = await pdfDoc.getPage(p)
        const viewport = page.getViewport({ scale: 1.8 * zoom })

        const wrap = document.createElement('div')
        wrap.style.display = 'grid'
        wrap.style.placeItems = 'center'
        wrap.style.padding = '18px 0'

        const canvas = document.createElement('canvas')
        const ctx = canvas.getContext('2d')
        if (!ctx) continue

        canvas.width = Math.floor(viewport.width)
        canvas.height = Math.floor(viewport.height)

        ctx.fillStyle = '#ffffff'
        ctx.fillRect(0, 0, canvas.width, canvas.height)

        await page.render({ canvasContext: ctx as any, viewport, background: '#ffffff' as any }).promise
        if (cancelled) break

        canvas.style.width = 'min(1040px, 92vw)'
        canvas.style.height = 'auto'
        canvas.style.borderRadius = '12px'
        canvas.style.boxShadow = '0 18px 60px rgba(0,0,0,0.55)'
        canvas.style.border = '1px solid rgba(0,0,0,0.10)'

        wrap.appendChild(canvas)
        container.appendChild(wrap)
      }

      setRendering(false)
    })()

    return () => {
      cancelled = true
    }
  }, [open, zoom, pdfDoc, numPages])

  if (!open) return null

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 90000,
        background: 'rgba(0,0,0,0.72)',
        backdropFilter: 'blur(6px)',
        WebkitBackdropFilter: 'blur(6px)',
        display: 'grid',
        gridTemplateRows: 'auto 1fr',
      }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          padding: '12px 14px',
          borderBottom: '1px solid rgba(255,255,255,0.10)',
          background: 'rgba(0,0,0,0.55)',
          fontFamily: uiFont,
        }}
      >
        <div style={{ color: 'rgba(255,255,255,0.88)', fontWeight: 750, fontSize: 16 }}>
          {t.cvHint}{' '}
          <span style={{ marginLeft: 10, fontSize: 13, fontWeight: 600, color: 'rgba(255,255,255,0.55)' }}>
            {t.cvPages(numPages || 1, rendering)}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button onClick={() => setZoom((z) => Math.max(0.75, +(z - 0.15).toFixed(2)))} style={btnStyle}>
            −
          </button>
          <div style={{ color: 'rgba(255,255,255,0.75)', fontSize: 13, minWidth: 62, textAlign: 'center' }}>
            {Math.round(zoom * 100)}%
          </div>
          <button onClick={() => setZoom((z) => Math.min(2.2, +(z + 0.15).toFixed(2)))} style={btnStyle}>
            +
          </button>
          <button onClick={() => setZoom(1.25)} style={btnStyle}>
            {t.reset}
          </button>

          <a href="/cv.pdf" download style={{ ...btnStyle, textDecoration: 'none', display: 'inline-flex' }}>
            {t.download}
          </a>

          <button onClick={onClose} style={{ ...btnStyle, borderColor: 'rgba(255,255,255,0.18)' }}>
            {t.close}
          </button>
        </div>
      </div>

      <div ref={containerRef} style={{ overflowY: 'auto', padding: '18px 0 34px' }} />
    </div>
  )
}

const btnStyle: React.CSSProperties = {
  appearance: 'none',
  border: '1px solid rgba(255,255,255,0.14)',
  background: 'rgba(255,255,255,0.06)',
  color: 'rgba(255,255,255,0.88)',
  borderRadius: 10,
  padding: '8px 10px',
  fontSize: 13,
  fontWeight: 750,
  cursor: 'pointer',
  userSelect: 'none',
  fontFamily: uiFont,
}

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

function CenterTitle({ show, lang }: { show: boolean; lang: Lang }) {
  const t = i18n[lang]
  return (
    <div
      style={{
        position: 'fixed',
        top: 26,
        left: 0,
        right: 0,
        zIndex: 65000,
        pointerEvents: 'none',
        display: 'grid',
        placeItems: 'center',
        opacity: show ? 1 : 0,
        transition: `opacity ${PANEL_FADE_MS}ms ease`,
      }}
    >
      <div
        style={{
          fontFamily: uiFont,
          fontWeight: 900,
          letterSpacing: '-0.03em',
          lineHeight: 1.05,
          textAlign: 'center',
          color: 'rgba(255,255,255,0.94)',
          textShadow: '0 20px 70px rgba(0,0,0,0.65)',
          fontSize: 'clamp(30px, 3.2vw, 62px)',
          whiteSpace: 'pre-line',
        }}
      >
        {t.title}
      </div>
    </div>
  )
}

function LangToggle({ lang, setLang, show }: { lang: Lang; setLang: (l: Lang) => void; show: boolean }) {
  return (
    <div
      style={{
        position: 'fixed',
        top: 16,
        right: 16,
        zIndex: 80000,
        opacity: show ? 1 : 0,
        transition: `opacity ${PANEL_FADE_MS}ms ease`,
        pointerEvents: show ? 'auto' : 'none',
      }}
    >
      <button
        onClick={() => setLang(lang === 'EN' ? 'IT' : 'EN')}
        style={{
          border: '1px solid rgba(255,255,255,0.14)',
          background: 'rgba(0,0,0,0.35)',
          color: 'rgba(255,255,255,0.90)',
          borderRadius: 12,
          padding: '10px 12px',
          fontFamily: uiFont,
          fontSize: 13,
          fontWeight: 900,
          cursor: 'pointer',
          backdropFilter: 'blur(10px)',
          WebkitBackdropFilter: 'blur(10px)',
          boxShadow: '0 18px 50px rgba(0,0,0,0.45)',
        }}
      >
        {lang === 'EN' ? 'ENG / ITA' : 'ITA / ENG'}
      </button>
    </div>
  )
}

function FaqButton({ title, onClick }: { title: string; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      style={{
        width: '100%',
        textAlign: 'center',
        border: '1px solid rgba(255,255,255,0.12)',
        background: 'rgba(255,255,255,0.06)',
        color: 'rgba(255,255,255,0.92)',
        borderRadius: 16,
        padding: '16px 14px',
        fontFamily: uiFont,
        fontWeight: 850,
        fontSize: 16,
        cursor: 'pointer',
        userSelect: 'none',
      }}
    >
      {title}
    </button>
  )
}

function SkillLine({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ fontFamily: uiFont, color: 'rgba(255,255,255,0.90)', fontSize: 15, lineHeight: 1.55 }}>
      <span style={{ fontWeight: 900 }}>{label}</span> {value}
    </div>
  )
}

type FaqKey = 'skills' | 'about' | null

function ExpandCard({
  title,
  onCollapse,
  children,
  open,
}: {
  title: string
  onCollapse: () => void
  children: React.ReactNode
  open: boolean
}) {
  return (
    <div
      style={{
        border: '1px solid rgba(255,255,255,0.12)',
        background: 'rgba(255,255,255,0.06)',
        borderRadius: 16,
        overflow: 'hidden',
      }}
    >
      <div style={{ padding: 14, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <div style={{ fontFamily: uiFont, fontWeight: 950, fontSize: 18, color: 'rgba(255,255,255,0.94)' }}>
          {title}
        </div>
        <button
          onClick={onCollapse}
          style={{
            border: '1px solid rgba(255,255,255,0.14)',
            background: 'rgba(0,0,0,0.18)',
            color: 'rgba(255,255,255,0.88)',
            borderRadius: 12,
            padding: '9px 12px',
            fontFamily: uiFont,
            fontWeight: 950,
            cursor: 'pointer',
          }}
        >
          ▲
        </button>
      </div>

      <div
        style={{
          maxHeight: open ? 1200 : 0,
          opacity: open ? 1 : 0,
          transition: `max-height ${ACCORDION_MS}ms ease, opacity ${ACCORDION_MS}ms ease`,
          padding: open ? '0 14px 14px' : '0 14px 0',
        }}
      >
        {children}
      </div>
    </div>
  )
}

function RightFaqPanel({
  lang,
  active,
  setActive,
  onOpenCv,
  show,
}: {
  lang: Lang
  active: FaqKey
  setActive: (k: FaqKey) => void
  onOpenCv: () => void
  show: boolean
}) {
  const t = i18n[lang]
  const showMenu = active === null

  return (
    <PanelShell side="right" wide show={show}>
      <div
        style={{
          padding: '16px 16px 12px',
          borderBottom: '1px solid rgba(255,255,255,0.10)',
          background: 'rgba(0,0,0,0.30)',
        }}
      >
        <div style={{ fontFamily: uiFont, fontSize: 20, fontWeight: 950, color: 'rgba(255,255,255,0.94)' }}>
          {t.rightTitle}
        </div>
        <div style={{ fontFamily: uiFont, fontSize: 14, marginTop: 6, color: 'rgba(255,255,255,0.62)' }}>
          {t.rightSub}
        </div>
      </div>

      <div style={{ padding: 16, display: 'grid', gap: 12, alignContent: 'start', overflowY: 'auto' }}>
        {showMenu && (
          <>
            <FaqButton title={t.skills} onClick={() => setActive('skills')} />
            <FaqButton title={t.about} onClick={() => setActive('about')} />
            <FaqButton title={t.cv} onClick={() => onOpenCv()} />
          </>
        )}

        {active === 'skills' && (
          <ExpandCard title={t.skills} onCollapse={() => setActive(null)} open>
            <div style={{ display: 'grid', gap: 10 }}>
              {t.skillLines.map((s, idx) => (
                <SkillLine key={idx} label={s.label} value={s.value} />
              ))}
            </div>
          </ExpandCard>
        )}

        {active === 'about' && (
          <ExpandCard title={t.about} onCollapse={() => setActive(null)} open>
            <div
              style={{
                fontFamily: uiFont,
                color: 'rgba(255,255,255,0.82)',
                fontSize: 15,
                lineHeight: 1.65,
                whiteSpace: 'pre-line',
              }}
            >
              {t.aboutText(CC_OWNER)}
            </div>
          </ExpandCard>
        )}
      </div>

      <div
        style={{
          padding: 14,
          borderTop: '1px solid rgba(255,255,255,0.10)',
          background: 'rgba(0,0,0,0.28)',
          fontFamily: uiFont,
          fontSize: 13,
          color: 'rgba(255,255,255,0.60)',
        }}
      >
        {t.footerHint}
      </div>
    </PanelShell>
  )
}

function LaptopLidRig({ roomScene, introDone, cvOpen }: { roomScene: THREE.Object3D | null; introDone: boolean; cvOpen: boolean }) {
  const shell = useMemo(() => {
    if (!roomScene) return null
    return roomScene.getObjectByName('shell') as THREE.Object3D | null
  }, [roomScene])

  const baseQ = useRef<THREE.Quaternion | null>(null)
  const CLOSE_ANGLE = -Math.PI / 2

  const axisZ = useMemo(() => new THREE.Vector3(0, 0, 1), [])
  const rotQ = useMemo(() => new THREE.Quaternion(), [])
  const targetQ = useMemo(() => new THREE.Quaternion(), [])

  useFrame((_, delta) => {
    if (!shell) return
    if (!baseQ.current) {
      baseQ.current = shell.quaternion.clone()
      shell.quaternion.copy(baseQ.current)
      return
    }

    const wantsOpen = !introDone || cvOpen
    rotQ.setFromAxisAngle(axisZ, wantsOpen ? 0 : CLOSE_ANGLE)
    targetQ.copy(baseQ.current).multiply(rotQ)

    if (!introDone) {
      shell.quaternion.copy(targetQ)
      return
    }

    const speed = wantsOpen ? 10 : 3.2
    const t = 1 - Math.exp(-speed * delta)
    shell.quaternion.slerp(targetQ, t)
  })

  return null
}

function SmoothChairAndAvatarRotateOnIntroDone({
  roomScene,
  introDone,
  avatarExtraYawRef,
  yawDeg = -45,
  duration = 1.25,
}: {
  roomScene: THREE.Object3D | null
  introDone: boolean
  avatarExtraYawRef: React.MutableRefObject<number>
  yawDeg?: number
  duration?: number
}) {
  const chair = useMemo(() => {
    if (!roomScene) return null
    return roomScene.getObjectByName('chair') as THREE.Object3D | null
  }, [roomScene])

  const started = useRef(false)
  const done = useRef(false)
  const tRef = useRef(0)

  const chairStartY = useRef(0)
  const extraStart = useRef(0)

  const yawRad = useMemo(() => THREE.MathUtils.degToRad(yawDeg), [yawDeg])

  useFrame((_, delta) => {
    if (done.current) return
    if (!introDone) return
    if (!chair) return

    if (!started.current) {
      started.current = true
      tRef.current = 0
      chairStartY.current = chair.rotation.y
      extraStart.current = avatarExtraYawRef.current
    }

    tRef.current += delta
    const u = smoothstep(clamp01(tRef.current / duration))

    chair.rotation.y = chairStartY.current + yawRad * u
    avatarExtraYawRef.current = extraStart.current + yawRad * u

    if (tRef.current >= duration) {
      chair.rotation.y = chairStartY.current + yawRad
      avatarExtraYawRef.current = extraStart.current + yawRad
      done.current = true
    }
  })

  return null
}

function AvatarRig({
  introDone,
  pos,
  yawDeg = 0,
  extraYawRef,
  talkPulseRef, // ✅ added
}: {
  introDone: boolean
  pos: [number, number, number]
  yawDeg?: number
  extraYawRef: React.MutableRefObject<number>
  talkPulseRef: React.MutableRefObject<number>
}) {
  const gltf = useGLTF('/models/avatar.glb')
  const groupRef = useRef<THREE.Group>(null!)
  const { actions } = useAnimations(gltf.animations, groupRef)

  const AVATAR_SCALE = 0.0204

  // ✅ talking trigger state (ref-based so it won't re-render)
  const lastPulse = useRef(0)
  const talkUntil = useRef(0)

  useEffect(() => {
    const box = new THREE.Box3().setFromObject(gltf.scene)
    const size = new THREE.Vector3()
    const center = new THREE.Vector3()
    box.getSize(size)
    box.getCenter(center)
    if (!isFinite(size.x) || size.lengthSq() < 1e-8) return
    gltf.scene.position.sub(center)
  }, [gltf.scene])

  useFrame((_, delta) => {
    if (!groupRef.current) return
    groupRef.current.position.set(pos[0], pos[1], pos[2])
    groupRef.current.scale.setScalar(AVATAR_SCALE)

    const baseYaw = THREE.MathUtils.degToRad(yawDeg)
    const extraYaw = extraYawRef.current || 0
    groupRef.current.rotation.set(0, baseYaw + extraYaw, 0)

    // ✅ Trigger "talking" when ChatPanel says a reply arrived
    if (actions) {
      const pulse = talkPulseRef.current
      if (pulse && pulse !== lastPulse.current) {
        lastPulse.current = pulse
        talkUntil.current = performance.now() + 1600

        const talking = actions['talking']
        if (talking) {
          // fade out others
          Object.values(actions).forEach((a) => a && a !== talking && a.fadeOut(0.15))
          talking.reset().setLoop(THREE.LoopOnce, 1).fadeIn(0.12).play()
          talking.clampWhenFinished = true
        }
      }

      if (talkUntil.current && performance.now() > talkUntil.current) {
        talkUntil.current = 0
        const idle = actions['sitting idle']
        const typing = actions['typing']
        if (introDone) idle?.reset().setLoop(THREE.LoopRepeat, Infinity).fadeIn(0.18).play()
        else typing?.reset().setLoop(THREE.LoopRepeat, Infinity).fadeIn(0.18).play()
      }
    }
  })

  useEffect(() => {
    if (!actions) return
    Object.values(actions).forEach((a) => a?.stop())

    const typing = actions['typing']
    const idle = actions['sitting idle']

    if (!introDone) typing?.reset().setLoop(THREE.LoopRepeat, Infinity).fadeIn(0.2).play()
    else {
      if (idle) idle.reset().setLoop(THREE.LoopRepeat, Infinity).fadeIn(0.3).play()
      else typing?.reset().setLoop(THREE.LoopRepeat, Infinity).fadeIn(0.3).play()
    }

    return () => Object.values(actions).forEach((a) => a?.stop())
  }, [actions, introDone])

  return (
    <group ref={groupRef}>
      <primitive object={gltf.scene} />
    </group>
  )
}

function RoomIntroRig({ enabled, onDone }: { enabled: boolean; onDone: () => void }) {
  const P0 = useMemo(() => new THREE.Vector3(-3.465, 5.072, 2.024), [])
  const R0 = useMemo(() => new THREE.Euler(-1.8, -1.234, -1.813, 'XYZ'), [])

  const PA = useMemo(() => new THREE.Vector3(-3.465, 5.072, 2.024), [])
  const RA = useMemo(() => new THREE.Euler(-0.596, -0.616, -0.374, 'XYZ'), [])

  const PM = useMemo(() => new THREE.Vector3(0.592, 2.77, 3.286), [])
  const RM = useMemo(() => new THREE.Euler(-2.815, -1.053, -2.855, 'XYZ'), [])

  const q0 = useMemo(() => new THREE.Quaternion().setFromEuler(R0), [R0])
  const qA = useMemo(() => new THREE.Quaternion().setFromEuler(RA), [RA])
  const qM = useMemo(() => new THREE.Quaternion().setFromEuler(RM), [RM])

  const FADE_IN = 2.0
  const HOLD_AT_0 = 0.6
  const ROTATE_TO_A = 2.8
  const HOLD_AT_A = 1.0
  const ROTATE_BACK_0 = 2.4
  const HOLD_BACK_0 = 0.6
  const MOVE_TO_M = 4.2
  const HOLD_AT_M = 0.3

  const total = FADE_IN + HOLD_AT_0 + ROTATE_TO_A + HOLD_AT_A + ROTATE_BACK_0 + HOLD_BACK_0 + MOVE_TO_M + HOLD_AT_M

  const tRef = useRef(0)
  const done = useRef(false)

  useFrame(({ camera }, delta) => {
    if (!enabled || done.current) return
    tRef.current += delta
    const t = tRef.current

    if (t <= 0.02) {
      camera.position.copy(P0)
      camera.quaternion.copy(q0)
      return
    }

    const seg = (t0: number, dur: number) => clamp01((t - t0) / dur)
    let cursor = 0

    if (t < cursor + FADE_IN) return
    cursor += FADE_IN
    if (t < cursor + HOLD_AT_0) return
    cursor += HOLD_AT_0

    if (t < cursor + ROTATE_TO_A) {
      const u = smoothstep(seg(cursor, ROTATE_TO_A))
      camera.position.copy(P0)
      camera.quaternion.copy(new THREE.Quaternion().slerpQuaternions(q0, qA, u))
      return
    }
    cursor += ROTATE_TO_A

    if (t < cursor + HOLD_AT_A) {
      camera.position.copy(PA)
      camera.quaternion.copy(qA)
      return
    }
    cursor += HOLD_AT_A

    if (t < cursor + ROTATE_BACK_0) {
      const u = smoothstep(seg(cursor, ROTATE_BACK_0))
      camera.position.copy(P0)
      camera.quaternion.copy(new THREE.Quaternion().slerpQuaternions(qA, q0, u))
      return
    }
    cursor += ROTATE_BACK_0

    if (t < cursor + HOLD_BACK_0) {
      camera.position.copy(P0)
      camera.quaternion.copy(q0)
      return
    }
    cursor += HOLD_BACK_0

    if (t < cursor + MOVE_TO_M) {
      const u = smoothstep(seg(cursor, MOVE_TO_M))
      camera.position.lerpVectors(P0, PM, u)
      camera.quaternion.copy(new THREE.Quaternion().slerpQuaternions(q0, qM, u))
      return
    }

    camera.position.copy(PM)
    camera.quaternion.copy(qM)

    if (t >= total) {
      done.current = true
      onDone()
    }
  })

  return null
}

function CameraToggleRig({ enabled, target }: { enabled: boolean; target: 'menu' | 'laptop' }) {
  const PM = useMemo(() => new THREE.Vector3(0.592, 2.77, 3.286), [])
  const RM = useMemo(() => new THREE.Euler(-2.815, -1.053, -2.855, 'XYZ'), [])
  const qM = useMemo(() => new THREE.Quaternion().setFromEuler(RM), [RM])

  const PL = useMemo(() => new THREE.Vector3(4.0, 2.577, 4.939), [])
  const RL = useMemo(() => new THREE.Euler(-2.932, -0.015, -3.138, 'XYZ'), [])
  const qL = useMemo(() => new THREE.Quaternion().setFromEuler(RL), [RL])

  const dur = 1.2
  const animRef = useRef({
    active: false,
    t: 0,
    fromP: new THREE.Vector3(),
    toP: new THREE.Vector3(),
    fromQ: new THREE.Quaternion(),
    toQ: new THREE.Quaternion(),
  })
  const lastTarget = useRef<'menu' | 'laptop'>('menu')

  useFrame(({ camera }, delta) => {
    if (!enabled) return

    if (target !== lastTarget.current) {
      lastTarget.current = target
      animRef.current.active = true
      animRef.current.t = 0
      animRef.current.fromP.copy(camera.position)
      animRef.current.fromQ.copy(camera.quaternion)

      if (target === 'menu') {
        animRef.current.toP.copy(PM)
        animRef.current.toQ.copy(qM)
      } else {
        animRef.current.toP.copy(PL)
        animRef.current.toQ.copy(qL)
      }
    }

    if (!animRef.current.active) return

    animRef.current.t += delta
    const u = smoothstep(animRef.current.t / dur)

    camera.position.lerpVectors(animRef.current.fromP, animRef.current.toP, u)
    camera.quaternion.slerpQuaternions(animRef.current.fromQ, animRef.current.toQ, u)

    if (animRef.current.t >= dur) {
      animRef.current.active = false
      if (target === 'menu') {
        camera.position.copy(PM)
        camera.quaternion.copy(qM)
      } else {
        camera.position.copy(PL)
        camera.quaternion.copy(qL)
      }
    }
  })

  return null
}

export default function Home() {
  const [lang, setLang] = useState<Lang>('EN')

  const [sceneMounted, setSceneMounted] = useState(false)
  const [sceneOpacity, setSceneOpacity] = useState(0)

  const [introDone, setIntroDone] = useState(false)
  const [roomScene, setRoomScene] = useState<THREE.Object3D | null>(null)

  const [cvOpen, setCvOpen] = useState(false)
  const [activeFaq, setActiveFaq] = useState<FaqKey>(null)

  const AVATAR_POS: [number, number, number] = [3.942, 2.382, 3.9]
  const AVATAR_YAW_DEG = -10
  const avatarExtraYawRef = useRef(0)

  // ✅ added: pulse ref for talking trigger
  const talkPulseRef = useRef(0)

  const panelsVisible = introDone && !cvOpen

  useEffect(() => {
    const t = window.setTimeout(() => {
      setSceneMounted(true)
      window.setTimeout(() => setSceneOpacity(1), 60)
    }, 200)
    return () => window.clearTimeout(t)
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName?.toLowerCase()
      if (tag === 'input' || tag === 'textarea') return
      if (e.key === 'Escape') {
        setCvOpen(false)
        setActiveFaq(null)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    if (cvOpen) setActiveFaq(null)
  }, [cvOpen])

  const roomFog = { color: '#0b0b10', near: 0.7, far: 34.0 }
  const posL = useMemo(() => new THREE.Vector3(5.627, 3.662, 5.235), [])
  const posS = useMemo(() => new THREE.Vector3(-3.661, 2.918, -0.664), [])

  const t = i18n[lang]

  return (
    <div style={{ width: '100vw', height: '100vh', background: 'black', position: 'relative' }}>
      <LangToggle lang={lang} setLang={setLang} show={panelsVisible} />
      <CenterTitle show={panelsVisible} lang={lang} />

      <CvOverlay
        open={cvOpen}
        lang={lang}
        onClose={() => {
          setCvOpen(false)
          setActiveFaq(null)
        }}
      />

      {/* Left chat (now extracted) */}
      <ChatPanel
        lang={lang}
        show={panelsVisible}
        uiFont={uiFont}
        panelFadeMs={PANEL_FADE_MS}
        title={t.leftTitle}
        subtitle={t.leftSub}
        inputPlaceholder={t.inputPh}
        sendLabel={t.send}
        initialAssistantMessage={t.chatTemplateA}
        // ✅ when assistant replies, trigger talking
        onAssistantReply={() => {
          talkPulseRef.current = Date.now()
        }}
      />

      {/* Right FAQ */}
      <RightFaqPanel
        lang={lang}
        active={activeFaq}
        setActive={setActiveFaq}
        onOpenCv={() => setCvOpen(true)}
        show={panelsVisible}
      />

      {sceneMounted && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 0,
            opacity: sceneOpacity,
            transition: 'opacity 1200ms ease',
          }}
        >
          <Canvas
            shadows
            camera={{ position: [-3.465, 5.072, 2.024], fov: 60, near: 0.03, far: 220 }}
            gl={{ antialias: true }}
            onCreated={({ gl }) => {
              gl.outputColorSpace = THREE.SRGBColorSpace
              gl.toneMapping = THREE.ACESFilmicToneMapping
              gl.toneMappingExposure = 1.15
            }}
          >
            <color attach="background" args={['#050506']} />
            <fog attach="fog" args={[roomFog.color, roomFog.near, roomFog.far]} />

            <ambientLight intensity={0.42} />
            <directionalLight
              position={[2.5, 3.5, 2.0]}
              intensity={1.05}
              castShadow
              shadow-mapSize-width={1024}
              shadow-mapSize-height={1024}
            />
            <directionalLight position={[-2.8, 2.4, -2.2]} intensity={0.35} />
            <pointLight position={[0.6, 2.4, 1.0]} intensity={0.25} distance={22} decay={2} />
            <pointLight position={[posS.x, posS.y, posS.z]} color={'#ffd7a3'} intensity={1.35} distance={9} decay={2} />
            <spotLight
              position={[posL.x, posL.y, posL.z]}
              color={'#ffe1b6'}
              intensity={2.4}
              distance={14}
              angle={0.48}
              penumbra={0.6}
              decay={2}
            />

            <Suspense fallback={null}>
              <Room onScene={setRoomScene} />
            </Suspense>

            <Suspense fallback={null}>
              <AvatarRig
                introDone={introDone}
                pos={AVATAR_POS}
                yawDeg={AVATAR_YAW_DEG}
                extraYawRef={avatarExtraYawRef}
                talkPulseRef={talkPulseRef} // ✅ added
              />
            </Suspense>

            <SmoothChairAndAvatarRotateOnIntroDone
              roomScene={roomScene}
              introDone={introDone}
              avatarExtraYawRef={avatarExtraYawRef}
              yawDeg={-45}
              duration={1.25}
            />

            <LaptopLidRig roomScene={roomScene} introDone={introDone} cvOpen={cvOpen} />
            <ScreenCVMaterial roomScene={roomScene} enabled={cvOpen} />

            <RoomIntroRig enabled={!introDone} onDone={() => setIntroDone(true)} />
            <CameraToggleRig enabled={introDone} target={cvOpen ? 'laptop' : 'menu'} />
          </Canvas>
        </div>
      )}
    </div>
  )
}

useGLTF.preload('/models/room.glb')
useGLTF.preload('/models/avatar.glb')
