import type { Object3D } from 'three'

export type Decision = { name: string, options: string[], todo?: string }

export type Choices = Record<string, string>

const tagOf = (object: Object3D) => {
  const { decision, option, todo } = object.userData
  return typeof decision === 'string' && typeof option === 'string' ? { decision, option, todo: typeof todo === 'string' ? todo : undefined } : null
}

export function findDecisions(model: Object3D) {
  const found = new Map<string, Decision>()

  model.traverse(object => {
    const tag = tagOf(object)
    if (!tag) return

    const decision = found.get(tag.decision) ?? { name: tag.decision, options: [], todo: tag.todo }
    if (!decision.options.includes(tag.option)) decision.options.push(tag.option)
    found.set(tag.decision, decision)
  })

  return [...found.values()]
}

export function chosenIn(decisions: Decision[], choices: Choices): Choices {
  return Object.fromEntries(decisions.map(({ name, options }) => [name, options.includes(choices[name]) ? choices[name] : options[0]]))
}

export function optionShows(object: Object3D, chosen: Choices) {
  const tag = tagOf(object)
  return !tag || chosen[tag.decision] === tag.option
}

export const isOption = (object: Object3D) => tagOf(object) !== null
