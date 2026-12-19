import * as THREE from 'three'
import type { ScenePlaceholder } from './types'

const num = (p: ScenePlaceholder['parameters'], key: string, fallback: number): number => {
  const v = p?.[key]
  return typeof v === 'number' ? v : fallback
}

/** Rebuild a built-in three.js geometry from the type and parameters the capture recorded. */
export function placeholderGeometry(item: ScenePlaceholder): THREE.BufferGeometry {
  const p = item.parameters
  switch (item.geometry) {
    case 'SphereGeometry':
      return new THREE.SphereGeometry(num(p, 'radius', 1), num(p, 'widthSegments', 48), num(p, 'heightSegments', 32))
    case 'IcosahedronGeometry':
      return new THREE.IcosahedronGeometry(num(p, 'radius', 1), num(p, 'detail', 0))
    case 'OctahedronGeometry':
      return new THREE.OctahedronGeometry(num(p, 'radius', 1), num(p, 'detail', 0))
    case 'DodecahedronGeometry':
      return new THREE.DodecahedronGeometry(num(p, 'radius', 1), num(p, 'detail', 0))
    case 'TetrahedronGeometry':
      return new THREE.TetrahedronGeometry(num(p, 'radius', 1), num(p, 'detail', 0))
    case 'TorusGeometry':
      return new THREE.TorusGeometry(num(p, 'radius', 1), num(p, 'tube', 0.4), num(p, 'radialSegments', 24), num(p, 'tubularSegments', 96))
    case 'TorusKnotGeometry':
      return new THREE.TorusKnotGeometry(num(p, 'radius', 1), num(p, 'tube', 0.3), num(p, 'tubularSegments', 128), num(p, 'radialSegments', 16), num(p, 'p', 2), num(p, 'q', 3))
    case 'CylinderGeometry':
      return new THREE.CylinderGeometry(num(p, 'radiusTop', 1), num(p, 'radiusBottom', 1), num(p, 'height', 1), num(p, 'radialSegments', 32))
    case 'ConeGeometry':
      return new THREE.ConeGeometry(num(p, 'radius', 1), num(p, 'height', 1), num(p, 'radialSegments', 32))
    case 'CapsuleGeometry':
      return new THREE.CapsuleGeometry(num(p, 'radius', 0.5), num(p, 'height', 1), num(p, 'capSegments', 8), num(p, 'radialSegments', 16))
    case 'PlaneGeometry':
      return new THREE.PlaneGeometry(num(p, 'width', 1), num(p, 'height', 1))
    case 'CircleGeometry':
      return new THREE.CircleGeometry(num(p, 'radius', 1), num(p, 'segments', 48))
    case 'RingGeometry':
      return new THREE.RingGeometry(num(p, 'innerRadius', 0.5), num(p, 'outerRadius', 1), num(p, 'thetaSegments', 48))
    case 'BoxGeometry':
      return new THREE.BoxGeometry(num(p, 'width', 1), num(p, 'height', 1), num(p, 'depth', 1))
    default:
      // Custom BufferGeometry (no parameters): a sphere marks where it was.
      return new THREE.IcosahedronGeometry(0.5, 3)
  }
}
