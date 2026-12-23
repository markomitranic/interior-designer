import corgi from './corgi.svg'
import goat from './goat.svg'
import man from './man.svg'
import robot from './robot.svg'
import woman from './woman.svg'

const CLOSE = 2

const creatures = [
  { name: 'Robot vacuum', tall: 15, picture: robot },
  { name: 'Corgi', tall: 30, picture: corgi },
  { name: 'Goat', tall: 100, picture: goat },
  { name: 'Woman', tall: 176, picture: woman },
  { name: 'Man', tall: 200, picture: man },
]

export const creatureAt = (height: number) => creatures.find(({ tall }) => Math.abs(tall - height) <= CLOSE)
