import './styles.css'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'

// The browser window is a hole in the wall: the camera sits where your head is and the
// projection is skewed (off-axis) so the room behind the screen stays fixed in place.
const H = 1 // screen height in world units; width follows the window aspect
const DEPTH = 1.2
let W = H * innerWidth / innerHeight

const scene = new THREE.Scene()
const camera = new THREE.PerspectiveCamera()
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
renderer.setSize(innerWidth, innerHeight)
renderer.outputColorSpace = THREE.SRGBColorSpace
document.body.appendChild(renderer.domElement)

// Room: an open-fronted box, every inner face drawn with the sketchy outline texture
const tex = new THREE.TextureLoader().load('bg.png')
tex.colorSpace = THREE.SRGBColorSpace
const room = new THREE.Mesh(
  new THREE.BoxGeometry(1, 1, DEPTH).translate(0, 0, -DEPTH / 2),
  [...Array(4)].map(() => new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide }))
    .concat(new THREE.MeshBasicMaterial({ visible: false }), new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide })),
)
scene.add(room)

// TV on the floor playing the video
scene.add(new THREE.HemisphereLight(0xffffff, 0x444444, 2.2))
const sun = new THREE.DirectionalLight(0xffffff, 1.5)
sun.position.set(0.5, 1, 1)
scene.add(sun)
const video = Object.assign(document.createElement('video'), { src: 'video.mp4', muted: true, loop: true, playsInline: true, autoplay: true })
video.play().catch(() => addEventListener('pointerdown', () => video.play(), { once: true }))
const vtex = new THREE.VideoTexture(video)
vtex.colorSpace = THREE.SRGBColorSpace
const tv = new THREE.Group()
scene.add(tv)
new GLTFLoader().load('tv.glb', (g) => {
  g.scene.traverse((o) => { if (o.name === 'Screen') o.material = new THREE.MeshBasicMaterial({ map: vtex }) })
  tv.add(g.scene)
  layout()
})

function layout() {
  W = H * innerWidth / innerHeight
  room.scale.set(W, H, 1)
  const s = Math.min(W, H) * 1.1
  tv.scale.setScalar(s)
  tv.position.set(0, -H / 2, -DEPTH * 0.6)
  renderer.setSize(innerWidth, innerHeight)
}
layout()
addEventListener('resize', layout)

// Head position in world units, relative to the screen centre; z is distance from the screen
const head = new THREE.Vector3(0, 0, 1.4)
const target = head.clone()
addEventListener('pointermove', (e) => {
  if (tracking) return
  target.set((e.clientX / innerWidth - 0.5) * W * 1.2, -(e.clientY / innerHeight - 0.5) * H * 1.2, 1.4)
})

// Webcam head tracking with MediaPipe Face Landmarker (loaded only when asked)
let tracking = false
const btn = document.querySelector('#cam')
const msg = document.querySelector('#msg')
btn.onclick = async () => {
  btn.disabled = true
  msg.textContent = 'Loading face tracker…'
  try {
    const cdn = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14'
    const { FilesetResolver, FaceLandmarker } = await import(/* @vite-ignore */ cdn + '/vision_bundle.mjs')
    const files = await FilesetResolver.forVisionTasks(cdn + '/wasm')
    const face = await FaceLandmarker.createFromOptions(files, {
      baseOptions: { modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task', delegate: 'GPU' },
      runningMode: 'VIDEO', numFaces: 1,
    })
    const cam = Object.assign(document.createElement('video'), { muted: true, playsInline: true })
    cam.srcObject = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480 } })
    await cam.play()
    tracking = true
    btn.hidden = true
    msg.textContent = 'Move your head'
    const loop = () => {
      const r = face.detectForVideo(cam, performance.now())
      const p = r.faceLandmarks?.[0]
      if (p) {
        const l = p[33], rr = p[263] // outer eye corners
        const eye = Math.hypot(l.x - rr.x, l.y - rr.y)
        const cx = (l.x + rr.x) / 2, cy = (l.y + rr.y) / 2
        const z = THREE.MathUtils.clamp(0.16 / eye, 0.6, 3)
        target.set(-(cx - 0.5) * W * 2, -(cy - 0.5) * H * 2, z) // mirrored: webcam faces you
      }
      requestAnimationFrame(loop)
    }
    loop()
  } catch (err) {
    btn.disabled = false
    msg.textContent = 'Camera unavailable, using the mouse'
    console.error(err)
  }
}

// Off-axis projection through the screen rectangle (z = 0, size W x H)
function project() {
  const n = 0.05, f = 20
  camera.position.copy(head)
  const k = n / head.z
  camera.projectionMatrix.makePerspective((-W / 2 - head.x) * k, (W / 2 - head.x) * k, (H / 2 - head.y) * k, (-H / 2 - head.y) * k, n, f)
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
}

renderer.setAnimationLoop(() => {
  head.lerp(target, 0.12)
  project()
  renderer.render(scene, camera)
})
