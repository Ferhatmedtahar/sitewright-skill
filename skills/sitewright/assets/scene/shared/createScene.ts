import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { placeholderGeometry } from './geometry'
import { sceneConfig } from './scene.config'
import type { SceneConfig, SceneLight } from './types'

export interface SceneHandle {
  scene: THREE.Scene
  camera: THREE.PerspectiveCamera
  renderer: THREE.WebGLRenderer
  /** Called every frame with elapsed seconds: put rotation, scroll-linked camera moves and pointer effects here. */
  onFrame(callback: (elapsed: number, delta: number) => void): void
  dispose(): void
}

function addLight(scene: THREE.Scene, l: SceneLight): void {
  let light: THREE.Light
  switch (l.type) {
    case 'AmbientLight':
      light = new THREE.AmbientLight(l.color, l.intensity)
      break
    case 'HemisphereLight':
      light = new THREE.HemisphereLight(l.color, '#444444', l.intensity)
      break
    case 'PointLight':
      light = new THREE.PointLight(l.color, l.intensity)
      break
    case 'SpotLight':
      light = new THREE.SpotLight(l.color, l.intensity)
      break
    default:
      light = new THREE.DirectionalLight(l.color, l.intensity)
  }
  light.position.set(...l.position)
  scene.add(light)
}

/**
 * Plain three.js version of the captured scene for Vue and Svelte: camera,
 * lights and background from the capture, then the models, the shape dump, or
 * placeholder shapes. Sized to its container.
 */
export function createScene(container: HTMLElement, config: SceneConfig = sceneConfig): SceneHandle {
  const scene = new THREE.Scene()
  if (config.background) scene.background = new THREE.Color(config.background)
  const { camera: c } = config
  const camera = new THREE.PerspectiveCamera(c.fov, 1, c.near, c.far)
  camera.position.set(...c.position)
  camera.rotation.set(...c.rotation)

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: config.background === null })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
  renderer.domElement.style.display = 'block'
  renderer.domElement.style.width = '100%'
  renderer.domElement.style.height = '100%'
  container.appendChild(renderer.domElement)

  for (const l of config.lights) addLight(scene, l)

  const disposables: { dispose(): void }[] = []
  if (config.models.length) {
    const loader = new GLTFLoader()
    for (const url of config.models) {
      loader.load(url, (gltf) => scene.add(gltf.scene), undefined, () => console.warn(`[scene] could not load ${url}`))
    }
  } else if (config.shapes) {
    new THREE.ObjectLoader().load(config.shapes, (object) => scene.add(object), undefined, () => console.warn(`[scene] could not load ${config.shapes}`))
  } else {
    for (const item of config.placeholders) {
      const geometry = placeholderGeometry(item)
      const material = new THREE.MeshStandardMaterial({ color: item.color, roughness: item.roughness, metalness: item.metalness })
      const mesh = new THREE.Mesh(geometry, material)
      mesh.position.set(...item.position)
      mesh.rotation.set(...item.rotation)
      mesh.scale.set(...item.scale)
      scene.add(mesh)
      disposables.push(geometry, material)
    }
  }

  const resize = () => {
    const w = container.clientWidth || 1
    const h = container.clientHeight || 1
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
  }
  resize()
  const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null
  observer?.observe(container)

  const callbacks: ((elapsed: number, delta: number) => void)[] = []
  let last = 0
  renderer.setAnimationLoop((time: number) => {
    const elapsed = time / 1000
    const delta = last ? elapsed - last : 0
    last = elapsed
    for (const cb of callbacks) cb(elapsed, delta)
    renderer.render(scene, camera)
  })

  return {
    scene,
    camera,
    renderer,
    onFrame(callback) {
      callbacks.push(callback)
    },
    dispose() {
      renderer.setAnimationLoop(null)
      observer?.disconnect()
      for (const d of disposables) d.dispose()
      renderer.dispose()
      renderer.domElement.remove()
    },
  }
}
