import { useEffect, useRef } from 'react'

/** Медленное звёздное поле с параллаксом. Дёшево и без зависимостей. */
export default function Starfield({ density = 340 }: { density?: number }) {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = ref.current!
    const ctx = canvas.getContext('2d')!
    let raf = 0
    let w = 0
    let h = 0
    let dpr = 1

    type Star = { x: number; y: number; z: number; r: number; tw: number; ph: number }
    let stars: Star[] = []

    const build = () => {
      dpr = Math.min(window.devicePixelRatio, 2)
      w = canvas.clientWidth
      h = canvas.clientHeight
      canvas.width = w * dpr
      canvas.height = h * dpr
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      stars = Array.from({ length: density }, () => ({
        x: Math.random() * w,
        y: Math.random() * h,
        z: 0.25 + Math.random() * 0.75,
        r: 0.4 + Math.random() * 1.5,
        tw: 0.4 + Math.random() * 1.6,
        ph: Math.random() * Math.PI * 2,
      }))
    }

    let mx = 0
    let my = 0
    const onMove = (e: MouseEvent) => {
      mx = (e.clientX / window.innerWidth - 0.5) * 2
      my = (e.clientY / window.innerHeight - 0.5) * 2
    }
    window.addEventListener('mousemove', onMove)
    window.addEventListener('resize', build)
    build()

    let t = 0
    const draw = () => {
      raf = requestAnimationFrame(draw)
      t += 0.006
      ctx.clearRect(0, 0, w, h)
      for (const s of stars) {
        const px = s.x + mx * 14 * s.z
        const py = s.y + my * 10 * s.z
        const a = (0.16 + 0.5 * s.z) * (0.65 + 0.35 * Math.sin(t * s.tw + s.ph))
        ctx.beginPath()
        ctx.fillStyle = `rgba(${226 + s.z * 22}, ${232 + s.z * 16}, 255, ${a})`
        ctx.arc(px, py, s.r * s.z * 1.6, 0, Math.PI * 2)
        ctx.fill()
      }
    }
    draw()

    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('resize', build)
    }
  }, [density])

  return <canvas ref={ref} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} />
}
