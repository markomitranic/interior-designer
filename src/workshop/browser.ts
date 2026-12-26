import * as THREE from 'three'
import * as kit from '../kit'

function createElement(tag: string) {
  if (tag !== 'canvas') throw new Error(`document.createElement('${tag}') doesn’t work in a workshop. Only 'canvas' does.`)
  return new OffscreenCanvas(300, 150)
}

async function fill(canvas: OffscreenCanvas, address: string) {
  const response = await fetch(address)
  if (!response.ok) throw new Error(`Can’t load ${address}.`)
  const picture = await createImageBitmap(await response.blob())
  Object.assign(canvas, { width: picture.width, height: picture.height })
  canvas.getContext('2d')!.drawImage(picture, 0, 0)
}

function load(this: THREE.ImageLoader, url: string, onLoad?: (image: HTMLImageElement) => void, _?: unknown, onError?: (error: unknown) => void) {
  const canvas = new OffscreenCanvas(1, 1)
  const image = canvas as unknown as HTMLImageElement
  const { manager } = this
  const address = manager.resolveURL(`${this.path}${url}`)

  manager.itemStart(address)
  fill(canvas, address)
    .then(() => onLoad?.(image), error => {
      onError?.(error)
      manager.itemError(address)
    })
    .finally(() => manager.itemEnd(address))
  return image
}

export function standInForPage() {
  globalThis.__three = THREE
  globalThis.__kit = kit
  Object.assign(globalThis, { document: { createElement } })
  THREE.ImageLoader.prototype.load = load
}
