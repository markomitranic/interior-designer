import * as THREE from 'three'
import { decide } from 'interior-designer'
import { DEPTH, room } from './room.js'
import { yard } from './yard.js'
import { soderhamn } from './furniture/sofa.js'
import { cesca } from './furniture/cesca.js'
import { lisabo } from './furniture/table.js'
import { arcLamp, ph5 } from './furniture/lamps.js'
import { millie } from './furniture/millie.js'
import { bookcase, recordCabinet } from './furniture/storage.js'
import { stove } from './furniture/stove.js'
import { eamesLounge } from './furniture/lounge.js'
import { fiddleLeafFig, lohalsRug, prints } from './furniture/decor.js'

const north = -DEPTH / 2

const home = new THREE.Group()
home.name = 'Living and dining room'

home.add(
  ...room(),
  ...yard(),

  soderhamn(-1.52, north + 0.515),
  ...prints(-1.52, north),
  arcLamp(0.12, north + 0.25, -2.72),
  decide('Rug', {
    'LOHALS jute rug': () => lohalsRug(-1.35, -0.4),
    'Bare oak': () => new THREE.Group(),
  }),
  decide('Reading corner', {
    'Eames lounge chair': () => eamesLounge(-0.55, 0.75, -2.6),
    'Fiddle leaf fig': () => fiddleLeafFig(-0.5, 0.9),
    'Leave it open': () => new THREE.Group(),
  }),
  recordCabinet(-2.78, 0.25, Math.PI / 2),
  millie(-2.78, 0.7, -0.33),
  fiddleLeafFig(-2.6, 1.85),

  lisabo(1.45, 0.35),
  cesca('Cesca chair 46×57 – north west', 1.1, -0.2, 0),
  cesca('Cesca chair 46×57 – north east', 1.8, -0.2, 0),
  cesca('Cesca chair 46×57 – south west', 1.1, 0.9, Math.PI),
  cesca('Cesca chair 46×57 – south east', 1.8, 0.9, Math.PI),
  decide('Dining light', {
    'PH5': () => ph5('PH5 pendant Ø50', 1.45, 0.35),
    'Two PH5 minis': () => new THREE.Group().add(
      ph5('PH5 mini Ø30 – west', 1.1, 0.35, { size: 0.6 }),
      ph5('PH5 mini Ø30 – east', 1.8, 0.35, { size: 0.6 }),
    ),
  }),
  bookcase(1.6, north + 0.17),
  stove(2.55, 1.8, -2.36),
)

export default home
