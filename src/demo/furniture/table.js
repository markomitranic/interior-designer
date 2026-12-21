import { model } from '../models.js'
import { named } from '../shapes.js'

const table = await model('lisabo')

export function lisabo() {
  return named('Lisabo table 140×78', [table.clone()])
}
