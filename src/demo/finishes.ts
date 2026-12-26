import { finishes, type FinishSpec } from 'interior-designer'
import { oak, oakFloor } from './materials.ts'

const picture = (file: string) => new URL(`./assets/${file}.webp`, import.meta.url)

const klint = (page: string, color: string, note: string): FinishSpec => ({
  color,
  gloss: 7,
  note,
  facts: { Maker: 'Klint', Colour: `${color}, measured from Klint’s own swatch` },
  links: { Klint: `https://klint.com/paint/${page}` },
})

const palet = (design: string, [first, second]: [number, number], where: string): FinishSpec => ({
  texture: { color: picture(`palet-${design.replaceAll(' ', '-')}-${first}-${second}-colour`), normal: picture('palet-normal'), roughness: picture('palet-surface') },
  size: [8 * 0.151, 6 * 0.151],
  note: `Glazed ceramic, for walls only. Used in ${where}.`,
  facts: { Maker: 'Palet', Design: design, Glazes: `${first} and ${second}`, Size: '149 × 149 × 5.5 mm, 2 mm joint', Colour: 'Measured from photos of that room' },
  links: { Palet: `https://palet.shop/shop?design=${design.replaceAll(' ', '-')}&color-1=${first}&color-2=${second}` },
})

const walls = {
  Paint: {
    'Klint 27 Oatmilk': klint('oatmilk', '#f2efe4', 'White with a hint of yellow.'),
    'Klint 92 Hygge': klint('hygge', '#f1e9dc', 'The lightest beige, with a touch of red. For dim rooms and rooms that face north.'),
    'Klint 148 Dune': klint('dune', '#cdc1b3', 'A warm, sandy beige.'),
    'Klint 1 Julia': klint('julia', '#d3b374', 'Golden yellow.'),
    'Klint 68 Santa Fe': klint('santa-fe', '#c38663', 'Sun-warm terracotta.'),
    'Klint 136 Chocolát': klint('chocolat', '#93675a', 'A deep, warm brown with red in it. Good for a bedroom.'),
    'Klint 14 Dusty': klint('dusty', '#b89c91', 'Between pink and grey.'),
    'Klint 67 Rioja': klint('rioja', '#5f272a', 'Wine red.'),
    'Klint 43 Serene': klint('serene', '#c0c4b7', 'Greyish green with a twist of olive.'),
    'Klint 98 Borneo': klint('borneo', '#586a5e', 'Deep green. Goes with a warm beige.'),
    'Klint 4 Himla': klint('himla', '#b1bfc8', 'A light, quiet blue.'),
    'Klint 6 Kattegatt': klint('kattegatt', '#6d8399', 'A calm sea blue.'),
  },
  Tiles: {
    'White tiles 12.5×12.5': {
      texture: { color: picture('white-tiles-colour'), normal: picture('white-tiles-normal'), roughness: picture('white-tiles-surface') },
      size: 1,
      note: 'Glazed, with a grey joint. For a bathroom or behind a kitchen counter.',
    },
    'Palet marble light 331 269': palet('marble light', [331, 269], 'a HØLTE kitchen in London'),
    'Palet rain 361 181': palet('rain', [361, 181], 'a kitchen in Middelfart'),
    'Palet brick vertical 320 181': palet('brick vertical', [320, 181], 'the bathroom of Museum Villa'),
    'Palet rain light 359 250': palet('rain light', [359, 250], 'the Baboon showroom in Rotterdam'),
    'Palet marble light 350 202': palet('marble light', [350, 202], 'a kitchen in Vancouver'),
  },
  Wood: {
    'Oak veneer': { material: oak, note: 'Smooth oak panels.' },
  },
}

const floors = {
  Wood: {
    'Oak planks': { material: oakFloor, note: 'What the room has now.' },
    'Herringbone parquet': {
      texture: { color: picture('herringbone-parquet-colour'), normal: picture('herringbone-parquet-normal') },
      size: 3.4,
      gloss: 20,
      note: 'Small wooden blocks laid in zigzag.',
    },
  },
  Tiles: {
    'Marble checks 35×35': {
      texture: { color: picture('marble-checks-colour'), normal: picture('marble-checks-normal'), roughness: picture('marble-checks-surface') },
      size: 2.1,
      note: 'Black and rose marble.',
    },
  },
  Concrete: {
    'Smooth concrete': {
      color: '#c4c1d4',
      texture: { color: picture('smooth-concrete-colour'), normal: picture('smooth-concrete-normal'), roughness: picture('smooth-concrete-surface') },
      size: 2.4,
      note: 'Poured in one piece, with no joints.',
    },
  },
}

export const shelves = await finishes({ walls, floors })
