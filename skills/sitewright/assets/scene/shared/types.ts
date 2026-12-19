export type Vec3 = [number, number, number]

export type SceneLightType = 'AmbientLight' | 'DirectionalLight' | 'PointLight' | 'SpotLight' | 'HemisphereLight'

export interface SceneLight {
  type: SceneLightType
  color: string
  intensity: number
  position: Vec3
}

/** A stand-in shape built from the captured mesh list (geometry type, parameters, colour, transform). */
export interface ScenePlaceholder {
  geometry: string
  parameters: Record<string, number | boolean> | null
  color: string
  roughness: number
  metalness: number
  position: Vec3
  rotation: Vec3
  scale: Vec3
}

export interface SceneSound {
  src: string
  loop: boolean
}

export interface SceneConfig {
  camera: { fov: number; near: number; far: number; position: Vec3; rotation: Vec3 }
  /** Hex colour, or null for a transparent canvas over the page. */
  background: string | null
  lights: SceneLight[]
  /** glTF / GLB files to load (local reference copies until you swap in your own). */
  models: string[]
  /** three.js JSON with the shapes read from the live scene, when there were no model files. */
  shapes: string | null
  /** Used only when there are no models and no shapes. */
  placeholders: ScenePlaceholder[]
  sounds: SceneSound[]
}
