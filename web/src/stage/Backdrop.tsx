import { useEffect, useRef } from 'react'

/** Многослойный космический фон: туманности, пыль, лучи, скан-линии. */
export default function Backdrop() {
  const dustRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = dustRef.current!
    const ctx = canvas.getContext('2d')!
    let raf = 0
    let w = 0
    let h = 0

    type P = { x: number; y: number; z: number; r: number; vx: number; vy: number; a: number }
    type Comet = { x: number; y: number; vx: number; vy: number; life: number; len: number }
    let ps: P[] = []
    let comets: Comet[] = []
    let nextComet = performance.now() + 4000

    const build = () => {
      const dpr = Math.min(window.devicePixelRatio, 2)
      w = canvas.clientWidth
      h = canvas.clientHeight
      canvas.width = w * dpr
      canvas.height = h * dpr
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ps = Array.from({ length: 240 }, () => ({
        x: Math.random() * w,
        y: Math.random() * h,
        z: 0.2 + Math.random() * 0.8,
        r: 0.35 + Math.random() * 1.1,
        vx: (Math.random() - 0.5) * 0.12,
        vy: -0.02 - Math.random() * 0.08,
        a: 0.10 + Math.random() * 0.35,
      }))
    }

    const draw = () => {
      raf = requestAnimationFrame(draw)
      ctx.clearRect(0, 0, w, h)

      // редкие падающие звёзды
      if (performance.now() > nextComet) {
        comets.push({
          x: Math.random() * w * 0.8,
          y: -40,
          vx: 1.6 + Math.random() * 1.4,
          vy: 0.9 + Math.random() * 0.8,
          life: 1,
          len: 120 + Math.random() * 160,
        })
        nextComet = performance.now() + 9000 + Math.random() * 14000
      }
      comets = comets.filter((c) => c.life > 0)
      for (const c of comets) {
        c.x += c.vx
        c.y += c.vy
        c.life -= 0.006
        const tailX = c.x - c.vx * (c.len / 10)
        const tailY = c.y - c.vy * (c.len / 10)
        const g = ctx.createLinearGradient(c.x, c.y, tailX, tailY)
        g.addColorStop(0, `rgba(255,246,228,${0.85 * c.life})`)
        g.addColorStop(0.4, `rgba(228,176,74,${0.35 * c.life})`)
        g.addColorStop(1, 'rgba(228,176,74,0)')
        ctx.strokeStyle = g
        ctx.lineWidth = 1.6
        ctx.beginPath()
        ctx.moveTo(c.x, c.y)
        ctx.lineTo(tailX, tailY)
        ctx.stroke()
      }
      for (const p of ps) {
        p.x += p.vx * p.z
        p.y += p.vy * p.z
        if (p.y < -10) p.y = h + 10
        if (p.x < -10) p.x = w + 10
        if (p.x > w + 10) p.x = -10
        const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r * 3.2)
        g.addColorStop(0, `rgba(240,226,196,${p.a})`)
        g.addColorStop(1, 'rgba(240,226,196,0)')
        ctx.fillStyle = g
        ctx.beginPath()
        ctx.arc(p.x, p.y, p.r * 3.2, 0, Math.PI * 2)
        ctx.fill()
      }
    }

    window.addEventListener('resize', build)
    build()
    draw()
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', build)
    }
  }, [])

  return (
    <div className="backdrop" aria-hidden>
      <div className="bd-base" />
      <div className="bd-nebula bd-n1" />
      <div className="bd-nebula bd-n2" />
      <div className="bd-nebula bd-n3" />
      <canvas ref={dustRef} className="bd-dust" />
      <div className="bd-rays" />
      <div className="bd-floor" />
    </div>
  )
}
