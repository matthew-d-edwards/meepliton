// The mechanics library: ready-made blocks a designer drops in. One file per mechanic; list it here.
import type { BlockKind } from '../types'
import { bid } from './bid'
import { deal } from './deal'
import { drawUp } from './drawup'
import { points } from './points'
import { reveal } from './reveal'
import { tricks } from './tricks'
import { turns } from './turns'

export const MECH_KINDS: BlockKind[] = [deal, drawUp, tricks, reveal, turns, points, bid]
