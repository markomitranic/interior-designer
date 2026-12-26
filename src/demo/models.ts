import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

const loader = new GLTFLoader().setDRACOLoader(new DRACOLoader().setDecoderPath('/three/addons/libs/draco/gltf/'))

export async function model(file: string) {
  const { scene } = await loader.loadAsync(new URL(`./assets/models/${file}.glb`, import.meta.url).href)
  return scene
}
