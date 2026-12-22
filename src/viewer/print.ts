import type * as THREE from 'three'

export async function print(renderer: THREE.WebGLRenderer, exposed: THREE.WebGLRenderTarget, options: ImageEncodeOptions) {
  const { width, height } = exposed
  const pixels = new Uint8Array(width * height * 4)
  await renderer.readRenderTargetPixelsAsync(exposed, 0, 0, width, height, pixels)

  const image = new ImageData(width, height)
  for (let row = 0; row < height; row++) image.data.set(pixels.subarray((height - 1 - row) * width * 4, (height - row) * width * 4), row * width * 4)

  const paper = new OffscreenCanvas(width, height)
  paper.getContext('2d')!.putImageData(image, 0, 0)
  return paper.convertToBlob(options)
}
