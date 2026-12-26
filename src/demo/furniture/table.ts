import { model } from '../models.ts'
import { about, named } from '../shapes.ts'

const [table, chair] = await Promise.all([model('lisabo'), model('lisabo-chair')])

export function lisabo() {
  return about(named('Lisabo table 140×78', [table.clone()]), {
    heldBy: 'floor',
    kind: 'Tables',
    note: 'Ash veneer top on solid birch legs.',
    facts: { Maker: 'IKEA', Designer: 'K Hagberg/M Hagberg', Article: '702.943.39' },
    links: { IKEA: 'https://www.ikea.com/gb/en/p/lisabo-table-ash-veneer-70294339/' },
  })
}

export function lisaboChair() {
  return about(named('Lisabo chair 46×51', [chair.clone()]), {
    heldBy: 'floor',
    kind: 'Seating',
    note: 'The table’s own chair, kept in the library to try instead of the Cescas.',
    facts: { Maker: 'IKEA', Designer: 'K Hagberg/M Hagberg', Article: '004.572.35', 'Seat height': '45 cm' },
    links: { IKEA: 'https://www.ikea.com/gb/en/p/lisabo-chair-ash-00457235/' },
  })
}
