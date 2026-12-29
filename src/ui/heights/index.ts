import chair from './chair.svg'
import corgi from './corgi.svg'
import couch from './couch.svg'
import man from './man.svg'
import robot from './robot.svg'
import woman from './woman.svg'

const HOLDS = 5

export const stops = [
  { name: 'Robot vacuum', height: 15, picture: robot },
  { name: 'Corgi', height: 40, picture: corgi },
  { name: 'Sitting on a couch', height: 100, picture: couch },
  { name: 'Sitting on a chair', height: 130, picture: chair },
  { name: 'Woman', height: 175, picture: woman },
  { name: 'Man', height: 200, picture: man },
]

export const stopAt = (height: number) => stops.find(stop => Math.abs(stop.height - height) <= HOLDS)

export function held(turned: number) {
  const near = stops.find(stop => Math.abs(stop.height - turned) < HOLDS * 2)
  if (!near) return turned
  const past = turned - near.height
  return near.height + Math.sign(past) * Math.max(0, Math.abs(past) - HOLDS) * 2
}
