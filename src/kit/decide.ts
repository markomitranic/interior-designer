import * as THREE from 'three'

export function decide(name: string, options: Record<string, () => THREE.Object3D>, { todo }: { todo?: string } = {}) {
  const decision = new THREE.Group()

  for (const [option, build] of Object.entries(options)) {
    const built = build()
    built.userData.decision = name
    built.userData.option = option
    built.userData.todo = todo
    decision.add(built)
  }

  return decision
}
