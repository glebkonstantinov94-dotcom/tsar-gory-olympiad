import { useEffect, useRef } from 'react'

type Mode = 'idle' | 'appearing' | 'speaking' | 'listening' | 'thinking'

/** Голокамера: каркас куба, ядро, частицы, сканирующий слой, мягкое свечение. */
export default function Holo({ mode = 'idle', height = 720 }: { mode?: Mode; height?: number }) {
  const hostRef = useRef<HTMLDivElement>(null)
  const modeRef = useRef<Mode>(mode)
  modeRef.current = mode

  useEffect(() => {
    let disposed = false
    let raf = 0
    const host = hostRef.current!
    let cleanup: (() => void) | undefined

    ;(async () => {
      const THREE = await import('three')
      if (disposed) return

      const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
      renderer.setSize(host.clientWidth, host.clientHeight)
      renderer.setClearColor(0x000000, 0)
      renderer.toneMapping = THREE.ACESFilmicToneMapping
      renderer.toneMappingExposure = 1.25
      host.appendChild(renderer.domElement)

      const scene = new THREE.Scene()
      const camera = new THREE.PerspectiveCamera(40, host.clientWidth / host.clientHeight, 0.1, 100)
      camera.position.set(0, 0.06, 4.9)

      const root = new THREE.Group()
      scene.add(root)

      const GOLD = new THREE.Color('#f2c274')
      const ICE = new THREE.Color('#a9d6ea')

      const cubeGeo = new THREE.BoxGeometry(2.3, 2.3, 2.3)
      const edges = new THREE.LineSegments(
        new THREE.EdgesGeometry(cubeGeo),
        new THREE.LineBasicMaterial({ color: GOLD, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }),
      )
      root.add(edges)

      const innerEdges = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(2.14, 2.14, 2.14)),
        new THREE.LineBasicMaterial({ color: ICE, transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false }),
      )
      root.add(innerEdges)

      const nodeMat = new THREE.MeshBasicMaterial({ color: 0xffeccb, blending: THREE.AdditiveBlending, depthWrite: false })
      const nodes = new THREE.Group()
      const h = 1.15
      for (const x of [-h, h])
        for (const y of [-h, h])
          for (const z of [-h, h]) {
            const n = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 10), nodeMat)
            n.position.set(x, y, z)
            nodes.add(n)
          }
      root.add(nodes)

      const lattice = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.92, 1),
        new THREE.MeshBasicMaterial({ color: ICE, wireframe: true, transparent: true, opacity: 0.07, blending: THREE.AdditiveBlending, depthWrite: false }),
      )
      lattice.scale.setScalar(0.86)
      root.add(lattice)

      const coreUniforms = { uTime: { value: 0 }, uSpeech: { value: 0 }, uGold: { value: GOLD }, uIce: { value: ICE } }
      const core = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.6, 6),
        new THREE.ShaderMaterial({
          uniforms: coreUniforms,
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          vertexShader: /* glsl */ `
            uniform float uTime; uniform float uSpeech;
            varying vec3 vN; varying vec3 vV; varying float vWave;
            void main() {
              vec3 p = position;
              float n = sin(p.x * 6.0 + uTime * 1.4) * cos(p.y * 5.0 - uTime * 1.1) * sin(p.z * 7.0 + uTime * 0.8);
              p += normal * n * (0.03 + uSpeech * 0.07);
              vWave = n;
              vec4 w = modelMatrix * vec4(p, 1.0);
              vN = normalize(mat3(modelMatrix) * normal);
              vV = normalize(cameraPosition - w.xyz);
              gl_Position = projectionMatrix * viewMatrix * w;
            }
          `,
          fragmentShader: /* glsl */ `
            uniform vec3 uGold; uniform vec3 uIce; uniform float uTime; uniform float uSpeech;
            varying vec3 vN; varying vec3 vV; varying float vWave;
            void main() {
              float fres = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.1);
              float band = 0.5 + 0.5 * sin(vWave * 6.0 + uTime * 1.5);
              vec3 col = mix(uGold, uIce, clamp(fres * 0.85 + uSpeech * 0.2, 0.0, 1.0));
              float a = (0.06 + fres * 0.85) * (0.7 + band * 0.3);
              a *= 0.55 + uSpeech * 0.75;
              gl_FragColor = vec4(col, a);
            }
          `,
        }),
      )
      root.add(core)

      const nucleus = new THREE.Mesh(
        new THREE.SphereGeometry(0.3, 32, 32),
        new THREE.MeshBasicMaterial({ color: 0xfff3da, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }),
      )
      root.add(nucleus)

      const glowCanvas = document.createElement('canvas')
      glowCanvas.width = glowCanvas.height = 256
      const gctx = glowCanvas.getContext('2d')!
      const grad = gctx.createRadialGradient(128, 128, 0, 128, 128, 128)
      grad.addColorStop(0, 'rgba(255,240,210,0.95)')
      grad.addColorStop(0.25, 'rgba(242,194,116,0.4)')
      grad.addColorStop(0.6, 'rgba(120,150,200,0.1)')
      grad.addColorStop(1, 'rgba(0,0,0,0)')
      gctx.fillStyle = grad
      gctx.fillRect(0, 0, 256, 256)
      const glow = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(glowCanvas), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.7 }),
      )
      glow.scale.set(3.3, 3.3, 1)
      root.add(glow)

      const COUNT = 620
      const pos = new Float32Array(COUNT * 3)
      for (let i = 0; i < COUNT; i++) {
        pos[i * 3] = (Math.random() - 0.5) * 2.1
        pos[i * 3 + 1] = (Math.random() - 0.5) * 2.1
        pos[i * 3 + 2] = (Math.random() - 0.5) * 2.1
      }
      const pGeo = new THREE.BufferGeometry()
      pGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
      const particles = new THREE.Points(
        pGeo,
        new THREE.PointsMaterial({ color: 0xf6e3bd, size: 0.018, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true }),
      )
      root.add(particles)

      const scanCanvas = document.createElement('canvas')
      scanCanvas.width = 8
      scanCanvas.height = 128
      const sctx = scanCanvas.getContext('2d')!
      const sg = sctx.createLinearGradient(0, 0, 0, 128)
      sg.addColorStop(0, 'rgba(242,194,116,0)')
      sg.addColorStop(0.5, 'rgba(242,194,116,0.5)')
      sg.addColorStop(1, 'rgba(242,194,116,0)')
      sctx.fillStyle = sg
      sctx.fillRect(0, 0, 8, 128)
      const scan = new THREE.Mesh(
        new THREE.PlaneGeometry(2.4, 2.4),
        new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(scanCanvas), transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
      )
      scan.rotation.x = -Math.PI / 2
      root.add(scan)

      const clock = new THREE.Clock()
      let speech = 0
      let appear = 0

      const animate = () => {
        raf = requestAnimationFrame(animate)
        const dt = Math.min(clock.getDelta(), 0.05)
        const t = clock.elapsedTime
        const m = modeRef.current

        const ts = m === 'speaking' ? 1 : m === 'listening' ? 0.3 : 0.1
        speech += (ts - speech) * Math.min(1, dt * 5)
        const ta = m === 'appearing' ? 1 : m === 'idle' ? 0.5 : 1
        appear += (ta - appear) * Math.min(1, dt * 3)

        coreUniforms.uTime.value = t
        coreUniforms.uSpeech.value = speech

        root.rotation.y += dt * (m === 'thinking' ? 0.5 : 0.17)
        root.rotation.x = Math.sin(t * 0.24) * 0.05
        root.scale.setScalar(0.9 + appear * 0.1)

        const wobble = 1 + speech * (0.05 * Math.sin(t * 21) + 0.03 * Math.sin(t * 13.3))
        core.scale.setScalar(wobble)
        nucleus.scale.setScalar(0.92 + Math.sin(t * 6.3) * 0.05 + speech * 0.16)
        ;(nucleus.material as any).opacity = 0.5 + appear * 0.3 + speech * 0.2
        ;(glow.material as any).opacity = 0.45 + appear * 0.25 + speech * 0.2
        glow.scale.setScalar(3.3 * (0.94 + speech * 0.12))

        ;(edges.material as any).opacity = 0.28 + appear * 0.3 + speech * 0.12
        ;(innerEdges.material as any).opacity = 0.05 + appear * 0.08

        lattice.rotation.y -= dt * 0.22
        lattice.rotation.x += dt * 0.06

        particles.rotation.y -= dt * 0.05
        ;(particles.material as any).opacity = 0.25 + appear * 0.3

        scan.position.y = Math.sin(t * 0.55) * 1.05
        ;(scan.material as any).opacity = 0.05 + appear * 0.08

        renderer.render(scene, camera)
      }
      animate()

      const onResize = () => {
        const w = host.clientWidth
        const hh = host.clientHeight
        renderer.setSize(w, hh)
        camera.aspect = w / hh
        camera.updateProjectionMatrix()
      }
      window.addEventListener('resize', onResize)

      cleanup = () => {
        window.removeEventListener('resize', onResize)
        cancelAnimationFrame(raf)
        renderer.dispose()
        scene.traverse((o: any) => {
          o.geometry?.dispose?.()
          if (o.material) {
            const mats = Array.isArray(o.material) ? o.material : [o.material]
            mats.forEach((mm: any) => {
              mm.map?.dispose?.()
              mm.dispose?.()
            })
          }
        })
        if (renderer.domElement.parentNode === host) host.removeChild(renderer.domElement)
      }
    })()

    return () => {
      disposed = true
      cleanup?.()
    }
  }, [])

  return <div ref={hostRef} style={{ width: '100%', height }} aria-hidden />
}
