import * as THREE from 'three'

export function decide(name: string, options: Record<string, () => THREE.Object3D>) {
  const decision = new THREE.Group()

  for (const [option, build] of Object.entries(options)) {
    const built = build()
    built.userData.decision = name
    built.userData.option = option
    decision.add(built)
  }

  return decision
}
