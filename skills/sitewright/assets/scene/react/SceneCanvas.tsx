import { Component, Suspense, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { Canvas, useLoader } from '@react-three/fiber'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { placeholderGeometry } from './geometry'
import { sceneConfig } from './scene.config'
import type { SceneLight, ScenePlaceholder } from './types'

/** Keeps a missing or broken model file from taking the whole page down. */
class SceneErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch(error: unknown) {
    console.warn('[scene] could not load a model', error)
  }
  render() {
    return this.state.failed ? null : this.props.children
  }
}

function Model({ url }: { url: string }) {
  const gltf = useLoader(GLTFLoader, url)
  return <primitive object={gltf.scene} />
}

/** Shapes read from the live scene (three.js JSON), for scenes built in code with no model files. */
function Shapes({ url }: { url: string }) {
  const [object, setObject] = useState<THREE.Object3D | null>(null)
  useEffect(() => {
    let cancelled = false
    new THREE.ObjectLoader()
      .loadAsync(url)
      .then((o) => {
        if (!cancelled) setObject(o)
      })
      .catch(() => console.warn(`[scene] could not load ${url}`))
    return () => {
      cancelled = true
    }
  }, [url])
  return object ? <primitive object={object} /> : null
}

function Placeholder({ item }: { item: ScenePlaceholder }) {
  const geometry = useMemo(() => placeholderGeometry(item), [item])
  useEffect(() => () => geometry.dispose(), [geometry])
  return (
    <mesh geometry={geometry} position={item.position} rotation={item.rotation} scale={item.scale}>
      <meshStandardMaterial color={item.color} roughness={item.roughness} metalness={item.metalness} />
    </mesh>
  )
}

function Light({ light }: { light: SceneLight }) {
  switch (light.type) {
    case 'AmbientLight':
      return <ambientLight color={light.color} intensity={light.intensity} />
    case 'HemisphereLight':
      return <hemisphereLight color={light.color} intensity={light.intensity} position={light.position} />
    case 'PointLight':
      return <pointLight color={light.color} intensity={light.intensity} position={light.position} />
    case 'SpotLight':
      return <spotLight color={light.color} intensity={light.intensity} position={light.position} />
    default:
      return <directionalLight color={light.color} intensity={light.intensity} position={light.position} />
  }
}

export interface SceneCanvasProps {
  className?: string
  /** Extra scene content: your own models, animated groups (useFrame), controls. */
  children?: ReactNode
}

/**
 * The captured 3D scene as a React Three Fiber canvas: camera, lights and
 * background from the capture, then the models, the shape dump, or placeholder
 * shapes. It fills its parent, so size and position the wrapper where the
 * original canvas sat (see .sitewright/CAPTURE_NOTES.md, "3D scene").
 */
export function SceneCanvas({ className, children }: SceneCanvasProps) {
  const { camera, background, lights, models, shapes, placeholders } = sceneConfig
  const hasContent = models.length > 0 || Boolean(shapes)
  return (
    <div className={className} style={{ position: 'relative', width: '100%', height: '100%' }}>
      <Canvas
        dpr={[1, 2]}
        gl={{ antialias: true, alpha: background === null }}
        camera={{ fov: camera.fov, near: camera.near, far: camera.far, position: camera.position, rotation: camera.rotation }}
      >
        {background ? <color attach="background" args={[background]} /> : null}
        {lights.map((l, i) => (
          <Light key={i} light={l} />
        ))}
        <SceneErrorBoundary>
          <Suspense fallback={null}>
            {models.map((url) => (
              <Model key={url} url={url} />
            ))}
          </Suspense>
        </SceneErrorBoundary>
        {!models.length && shapes ? <Shapes url={shapes} /> : null}
        {!hasContent ? placeholders.map((item, i) => <Placeholder key={i} item={item} />) : null}
        {children}
      </Canvas>
    </div>
  )
}
