import * as THREE from 'three'
import { decide } from 'interior-designer'
import { room } from './room.js'
import { yard } from './yard.js'
import { soderhamn } from './furniture/sofa.js'
import { cesca } from './furniture/cesca.js'
import { lisabo } from './furniture/table.js'
import { arcLamp, ph5 } from './furniture/lamps.js'
import { millie } from './furniture/millie.js'
import { bookcase, recordCabinet } from './furniture/storage.js'
import { stove } from './furniture/stove.js'
import { eamesLounge } from './furniture/lounge.js'
import { ceramicBowl, fiddleLeafFig, lohalsRug, prints, stonewareVase } from './furniture/decor.js'

const home = new THREE.Group()
home.name = 'Living and dining room'

home.add(
  ...room(),
  ...yard(),

  soderhamn(),
  ...prints(),
  arcLamp(),
  decide('Rug', {
    'LOHALS jute rug': () => lohalsRug(),
    'Bare oak': () => new THREE.Group(),
  }),
  decide('Reading corner', {
    'Eames lounge chair': () => eamesLounge(),
    'Fiddle leaf fig': () => fiddleLeafFig('Fiddle leaf fig 180 – reading corner'),
    'Leave it open': () => new THREE.Group(),
  }),
  recordCabinet(),
  millie(),
  fiddleLeafFig('Fiddle leaf fig 180 – south west corner'),

  lisabo(),
  stonewareVase(),
  ceramicBowl(),
  cesca('Cesca chair 46×57 – north west'),
  cesca('Cesca chair 46×57 – north east'),
  cesca('Cesca chair 46×57 – south west'),
  cesca('Cesca chair 46×57 – south east'),
  decide('Dining light', {
    'PH5': () => ph5('PH5 pendant Ø50'),
    'Two PH5 minis': () => new THREE.Group().add(
      ph5('PH5 mini Ø30 – west', { size: 0.6 }),
      ph5('PH5 mini Ø30 – east', { size: 0.6 }),
    ),
  }),
  bookcase(),
  stove(),
)

export default home
