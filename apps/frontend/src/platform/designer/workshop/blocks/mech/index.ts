// The mechanics library: ready-made blocks a designer drops in. One file per mechanic; list it here.
import type { BlockKind } from '../types'
import { bid } from './bid'
import { drawUp } from './drawup'
import { fill } from './fill'
import { keep } from './keep'
import { over } from './over'
import { reveal } from './reveal'
import { turns } from './turns'

export const MECH_KINDS: BlockKind[] = [drawUp, fill, reveal, turns, bid, keep, over]
