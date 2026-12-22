import type { Item } from '../viewer/viewer'
import { NEW_PIECE } from './todos'

export type Product = { number: string, name: string, type: string, size: string, price: string, link: string, photo: string }

type Listed = {
  itemNo: string
  name: string
  typeName: string
  itemMeasureReferenceText?: string
  filterClass?: string
  pipUrl: string
  mainImageUrl: string
  salesPrice?: { current: { prefix: string, wholeNumber: string, separator: string, decimals: string, suffix: string } }
}

type Page = { searchResultPage: { products: { main: { items: { product: Listed }[] } } } }

const SEARCH = 'https://sik.search.blue.cdtapps.com'
const RESULTS = '24'
const MARKET = 'ikea-market'

const markets = [
  'at/de', 'au/en', 'be/nl', 'ca/en', 'ch/de', 'cz/cs', 'de/de', 'dk/da', 'ee/et', 'es/es', 'fi/fi', 'fr/fr', 'gb/en', 'hr/hr', 'hu/hu', 'ie/en', 'in/en', 'it/it',
  'jp/ja', 'kr/ko', 'lt/lt', 'lv/lv', 'nl/nl', 'no/no', 'nz/en', 'pl/pl', 'pt/pt', 'ro/ro', 'rs/sr', 'se/sv', 'si/sl', 'sk/sk', 'us/en',
]

const parts = [
  'doors and fronts', 'drawer and cabinet interiors', 'fittings', 'furniture covers', 'glass tops', 'handles and knobs', 'integrated lighting', 'kitchen interiors',
  'lamp accessories', 'legs', 'lids', 'sofa components', 'wardrobe interiors',
]

const regionOf = (market: string) => market.slice(0, 2).toUpperCase()

const countryNames = new Intl.DisplayNames('en', { type: 'region' })

export const countries = markets
  .map(market => ({ market, name: countryNames.of(regionOf(market))! }))
  .sort((a, b) => a.name.localeCompare(b.name))

const timeZonesIn = (market: string) => (new Intl.Locale('und', { region: regionOf(market) }) as Intl.Locale & { getTimeZones?: () => string[] }).getTimeZones?.() ?? []

export function readMarket() {
  const kept = localStorage.getItem(MARKET)
  if (kept && markets.includes(kept)) return kept

  const { timeZone } = Intl.DateTimeFormat().resolvedOptions()
  return markets.find(market => timeZonesIn(market).includes(timeZone)) ?? 'gb/en'
}

export const keepMarket = (market: string) => localStorage.setItem(MARKET, market)

const isPart = ({ name, filterClass }: Listed) => name === 'KOMPLEMENT' || parts.includes(filterClass ?? '')

function productOf({ itemNo, name, typeName, itemMeasureReferenceText, pipUrl, mainImageUrl, salesPrice }: Listed): Product {
  const { prefix, wholeNumber, separator, decimals, suffix } = salesPrice?.current ?? { prefix: '', wholeNumber: '', separator: '', decimals: '', suffix: '' }

  return {
    number: itemNo,
    name,
    type: typeName,
    size: itemMeasureReferenceText?.replace(/(?<=\d)x(?=\d)/g, '×') ?? '',
    price: [prefix, wholeNumber, separator, decimals, suffix].join(''),
    link: pipUrl,
    photo: mainImageUrl,
  }
}

export async function searchIkea(market: string, words: string) {
  const response = await fetch(`${SEARCH}/${market}/search-result-page?${new URLSearchParams({ types: 'PRODUCT', size: RESULTS, q: words })}`)
  if (!response.ok) throw new Error(`IKEA answered with ${response.status}`)

  const page: Page = await response.json()
  return page.searchResultPage.products.main.items
    .map(({ product }) => product)
    .sort((a, b) => Number(isPart(a)) - Number(isPart(b)))
    .map(productOf)
}

export const photoAt = ({ photo }: Product, size: 's3' | 's4') => photo.replace(/_s\d(?=\.\w+$)/, `_${size}`)

export async function photoFileOf(product: Product) {
  const response = await fetch(photoAt(product, 's4')).catch(() => null)
  return response?.ok ? new File([await response.blob()], `${product.number}.jpg`) : null
}

const dotted = (number: string) => number.replace(/^(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3')

export const requestFor = ({ number, name, type, size, link }: Product) =>
  `${NEW_PIECE}${[name, type, size, `IKEA ${dotted(number)}`].filter(Boolean).join(', ')}\n${link}`

export function requestedIn(text: string) {
  const [, name, digits] = text.startsWith(NEW_PIECE) && text.slice(NEW_PIECE.length).match(/^(.+), IKEA ([\d.]+)\n/) || []
  if (!digits) return null

  const number = digits.replaceAll('.', '')
  return { name, number, photo: `1.1-${number}.jpg` }
}

export const isDelivered = (number: string, items: Item[]) =>
  items.some(({ about }) => [...about.facts, ...about.links].some(([, value]) => value.replace(/[\s.]/g, '').includes(number)))
