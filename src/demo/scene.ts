import * as THREE from 'three'
import { decide } from 'interior-designer'
import { shelves } from './finishes.ts'
import { room } from './room.ts'
import { yard } from './yard.ts'
import { soderhamn } from './furniture/sofa.ts'
import { cesca } from './furniture/cesca.ts'
import { lisabo, lisaboChair } from './furniture/table.ts'
import { arcLamp, ph5 } from './furniture/lamps.ts'
import { millie } from './furniture/millie.ts'
import { bookcase, recordCabinet, turntable } from './furniture/storage.ts'
import { stove } from './furniture/stove.ts'
import { eamesLounge } from './furniture/lounge.ts'
import { ceramicBowl, fiddleLeafFig, lohalsRug, prints, stonewareVase } from './furniture/decor.ts'

const home = new THREE.Group()
home.name = 'Living and dining room'
home.userData.finishes = shelves
home.userData.place = { latitude: 55.73, longitude: 12.53, north: 0, timeZone: 'Europe/Copenhagen' }

home.add(
  ...room(),
  ...yard(),

  soderhamn(),
  ...prints(),
  arcLamp(),
  decide('Rug', {
    'LOHALS jute rug': () => lohalsRug(),
    'Bare oak': () => new THREE.Group(),
  }, { todo: '2026-12-01_10-00-00-000' }),
  decide('Reading corner', {
    'Eames lounge chair': () => eamesLounge(),
    'Fiddle leaf fig': () => fiddleLeafFig('Fiddle leaf fig 180 – reading corner'),
    'Leave it open': () => new THREE.Group(),
  }, { todo: '2026-12-01_10-05-00-000' }),
  recordCabinet(),
  turntable(),
  millie(),
  fiddleLeafFig('Fiddle leaf fig 180 – south west corner'),

  lisabo(),
  stonewareVase(),
  ceramicBowl(),
  cesca(),
  lisaboChair(),
  decide('Dining light', {
    'PH5': () => ph5('PH5 pendant Ø50'),
    'Two PH5 minis': () => new THREE.Group().add(
      ph5('PH5 mini Ø30 – west', { size: 0.6 }),
      ph5('PH5 mini Ø30 – east', { size: 0.6 }),
    ),
  }, { todo: '2026-12-01_10-10-00-000' }),
  bookcase(),
  stove(),
)

export default home
