import type { Object3D } from 'three'

export type Decision = { name: string, options: string[] }

export type Choices = Record<string, string>

const tagOf = (object: Object3D) => {
  const { decision, option } = object.userData
  return typeof decision === 'string' && typeof option === 'string' ? { decision, option } : null
}

export function findDecisions(model: Object3D) {
  const found = new Map<string, string[]>()

  model.traverse(object => {
    const tag = tagOf(object)
    if (!tag) return

    const options = found.get(tag.decision) ?? []
    if (!options.includes(tag.option)) options.push(tag.option)
    found.set(tag.decision, options)
  })

  return [...found].map(([name, options]): Decision => ({ name, options }))
}

export function chosenIn(decisions: Decision[], choices: Choices): Choices {
  return Object.fromEntries(decisions.map(({ name, options }) => [name, options.includes(choices[name]) ? choices[name] : options[0]]))
}

export function optionShows(object: Object3D, chosen: Choices) {
  const tag = tagOf(object)
  return !tag || chosen[tag.decision] === tag.option
}

export const isOption = (object: Object3D) => tagOf(object) !== null
