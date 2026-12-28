import chair from './chair.svg'
import corgi from './corgi.svg'
import man from './man.svg'
import robot from './robot.svg'
import woman from './woman.svg'

const CLOSE = 10

const creatures = [
  { name: 'Robot vacuum', tall: 15, picture: robot },
  { name: 'Corgi', tall: 30, picture: corgi },
  { name: 'Chair', tall: 80, picture: chair },
  { name: 'Woman', tall: 168, picture: woman },
  { name: 'Man', tall: 181, picture: man },
]

const nearest = (height: number) => creatures.toSorted((a, b) => Math.abs(a.tall - height) - Math.abs(b.tall - height))[0]

export function creatureAt(height: number) {
  const creature = nearest(height)
  return Math.abs(creature.tall - height) <= CLOSE ? creature : undefined
}

export const bodyAt = (height: number) => nearest(height).picture
