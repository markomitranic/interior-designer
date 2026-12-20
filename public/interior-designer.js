import { Group } from 'three'

export function decide(name, options) {
  const decision = new Group()

  for (const [option, build] of Object.entries(options)) {
    const built = build()
    built.userData.decision = name
    built.userData.option = option
    decision.add(built)
  }

  return decision
}
