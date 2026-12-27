// Mapa 3D: o ônibus percorre os pontos recebidos e para no último. Não inventa posição.
import * as THREE from './three.module.min.js'
import { criarOnibus } from './onibus.js'

const T = 10 // lado de um ladrilho do mapa, em unidades da cena
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches

export function criarCena(box) {
  const renderer = new THREE.WebGLRenderer({ antialias: true })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  renderer.shadowMap.enabled = true
  box.replaceChildren(renderer.domElement)
  renderer.domElement.style.cssText = 'display:block;width:100%;height:100%;touch-action:none'
  box.insertAdjacentHTML('beforeend', '<a id="credit" href="https://www.openstreetmap.org/copyright">© OpenStreetMap</a>')

  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(45, 1, 0.1, 400)
  const sky = new THREE.HemisphereLight(0xffffff, 0x8a7a66, 1.6), sun = new THREE.DirectionalLight(0xffffff, 2)
  sun.castShadow = true
  sun.shadow.mapSize.set(1024, 1024)
  sun.shadow.normalBias = 0.01
  sun.shadow.bias = -0.0005
  Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 30 })
  scene.add(sky, sun, sun.target)
  const bus = criarOnibus(THREE)
  scene.add(bus.grupo)
  const land = new THREE.Group(), trail = new THREE.Group()
  scene.add(land, trail)

  let frame = null, curve = null, length = 0, at = 0, goal = 0, speed = 0, last = 0
  let yaw = 0.75, pitch = 0.42, dist = 6.5
  const look = new THREE.Vector3()

  const unit = (p) => { const s = Math.sin(p.lat * Math.PI / 180); return [(p.lon + 180) / 360, 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)] }
  const empty = (g) => { for (const m of [...g.children]) { g.remove(m); m.geometry.dispose(); m.material.map?.dispose(); m.material.dispose() } }

  // Escolhe um zoom em que a viagem toda cabe em poucos ladrilhos e monta o chão.
  function ground(us) {
    const xs = us.map((u) => u[0]), ys = us.map((u) => u[1])
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys)
    let z = 15
    while (z > 4 && Math.max(x1 - x0, y1 - y0) * 2 ** z > 5) z--
    const n = 2 ** z, a = Math.floor(x0 * n) - 1, b = Math.floor(x1 * n) + 1, c = Math.floor(y0 * n) - 1, d = Math.floor(y1 * n) + 1
    const id = [z, a, b, c, d].join()
    if (frame?.id === id) return
    frame = { id, n, a, c }
    empty(land)
    const loader = new THREE.TextureLoader()
    for (let x = a; x <= b; x++) for (let y = c; y <= d; y++) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(T, T), new THREE.MeshStandardMaterial({ color: 0xe9e2d8, roughness: 1 }))
      m.rotation.x = -Math.PI / 2
      m.position.set((x - a + 0.5) * T, 0, (y - c + 0.5) * T)
      m.receiveShadow = true
      land.add(m)
      loader.load(`https://tile.openstreetmap.org/${z}/${((x % n) + n) % n}/${y}.png`, (tx) => {
        if (frame.id !== id) { tx.dispose(); return }
        tx.colorSpace = THREE.SRGBColorSpace
        tx.anisotropy = renderer.capabilities.getMaxAnisotropy()
        m.material.map = tx; m.material.color.set(0xffffff); m.material.needsUpdate = true
      }, undefined, () => {})
    }
  }

  function setPoints(points) {
    const us = points.map(unit), before = length, wasAt = at, oldFrame = frame?.id
    ground(us)
    const v = us.map(([x, y]) => new THREE.Vector3((x * frame.n - frame.a) * T, 0, (y * frame.n - frame.c) * T))
    // Pontos praticamente no mesmo lugar (ônibus parado) atrapalham a curva.
    const path = v.filter((p, i) => !i || p.distanceTo(v[i - 1]) > 0.02)
    empty(trail)
    if (path.length > 1) {
      curve = new THREE.CatmullRomCurve3(path, false, 'centripetal')
      curve.arcLengthDivisions = Math.max(200, path.length * 20)
      length = curve.getLength()
      const line = new THREE.Mesh(new THREE.TubeGeometry(curve, Math.min(1500, path.length * 24), 0.07, 6), new THREE.MeshStandardMaterial({ color: 0xc22b21 }))
      line.scale.y = 0.4
      trail.add(line)
    } else { curve = null; length = 0; bus.grupo.position.copy(v[0]) }
    for (const p of path) {
      const dot = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.06, 20), new THREE.MeshStandardMaterial({ color: 0xffffff }))
      dot.position.copy(p); trail.add(dot)
    }
    const hour = new Date(points.at(-1).t).getHours(), night = hour >= 18 || hour < 6
    scene.background = new THREE.Color(night ? 0x182544 : 0xa9d4f2)
    scene.fog = new THREE.Fog(scene.background, 25, 75)
    sky.intensity = night ? 1.9 : 2; sun.intensity = night ? 1.5 : 2.4
    sun.color.set(night ? 0xd5defa : 0xfff3dc)
    bus.luzes(night)
    // Trecho já percorrido continua percorrido, mesmo se o mapa mudou de escala.
    at = before && oldFrame === frame.id ? Math.min(wasAt, length) : before ? length * 0.9 : 0
    drive(before ? 6 : 14)
    if (!before) look.copy(bus.grupo.position)
  }

  function drive(seconds) {
    goal = length
    if (calm) at = goal
    speed = Math.max(0.4, (goal - at) / seconds)
    place()
  }
  function place() {
    if (!curve) return
    const u = Math.min(1, at / length), dir = curve.getTangentAt(u)
    bus.grupo.position.copy(curve.getPointAt(u))
    bus.grupo.rotation.y = Math.atan2(dir.x, dir.z)
  }

  function resize() {
    const w = box.clientWidth, h = box.clientHeight
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
  }
  new ResizeObserver(resize).observe(box)
  resize()

  // Arrastar gira; pinça ou roda do mouse aproxima.
  const fingers = new Map(), el = renderer.domElement
  let gap = 0
  const zoom = (k) => { dist = Math.min(45, Math.max(4, dist * k)) }
  const spread = () => { const [p, q] = [...fingers.values()]; return Math.hypot(p.x - q.x, p.y - q.y) }
  el.onpointerdown = (e) => { el.setPointerCapture(e.pointerId); fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (fingers.size === 2) gap = spread() }
  el.onpointermove = (e) => {
    const f = fingers.get(e.pointerId)
    if (!f) return
    if (fingers.size === 1) {
      yaw -= (e.clientX - f.x) * 0.008
      pitch = Math.min(1.45, Math.max(0.12, pitch + (e.clientY - f.y) * 0.006))
    }
    f.x = e.clientX; f.y = e.clientY
    if (fingers.size === 2) { const g = spread(); if (g > 10) { zoom(gap / g); gap = g } }
  }
  el.onpointerup = el.onpointercancel = (e) => fingers.delete(e.pointerId)
  el.addEventListener('wheel', (e) => { e.preventDefault(); zoom(Math.exp(e.deltaY * 0.001)) }, { passive: false })

  renderer.setAnimationLoop((now) => {
    const dt = Math.min(0.05, (now - last) / 1000)
    last = now
    if (at < goal) {
      const step = Math.min(goal - at, speed * dt * Math.min(1, 0.15 + (goal - at) / (speed * 1.2)))
      at = goal - at < 0.003 ? goal : at + step
      place()
      for (const r of bus.rodas) r.rotation.x += Math.min(0.5, step / 0.13)
      bus.grupo.position.y = Math.abs(Math.sin(now * 0.012)) * 0.012
    }
    const p = bus.grupo.position
    look.lerp(p, 1 - Math.exp(-dt * 6))
    camera.position.set(look.x + Math.sin(yaw) * Math.cos(pitch) * dist, Math.sin(pitch) * dist + 0.4, look.z + Math.cos(yaw) * Math.cos(pitch) * dist)
    camera.lookAt(look.x, 0.5, look.z)
    sun.position.set(p.x + 5, 11, p.z + 4)
    sun.target.position.copy(p)
    renderer.render(scene, camera)
  })

  return { setPoints, replay() { at = 0; drive(14); look.copy(bus.grupo.position) } }
}
