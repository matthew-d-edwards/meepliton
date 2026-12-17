import type { GameModule } from '@meepliton/contracts'
import type { CustomView } from '../../engine/types'
import CustomGame from './components/CustomGame'

const custom: GameModule<CustomView> = {
  gameId: 'custom',
  Component: CustomGame,
}

export default custom
