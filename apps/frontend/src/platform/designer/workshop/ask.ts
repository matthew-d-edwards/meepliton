// Every question the Workshop asks can be opened from anywhere (a thing's "Players can…", "Add a move", a to-do's fix, a tile): it is
// asked for by name here and drawn by the one host that listens for that name.
import { useEffect, useState } from 'react'
import type { LayoutName } from './grid/gridModel'
import type { MadeAnswer } from './makeModel'

/** A move to ask about. `to` left out is the player's hand; `pick` lets the question choose from and to; `moveId` is a move already there, asked only what ends a go. */
export interface Offer { from: string; to?: string; pick?: boolean; stage?: string; moveId?: string; /** The kind of piece being moved. */ piece?: string; /** A button rather than a move; with a place, it is put on the table. */ button?: ButtonAt | true }
export interface ButtonAt { layout: LayoutName; at?: { x: number; y: number } }
export type AfterAllMode = 'deal' | 'todo' | 'wins' | 'fill' | 'hands' | 'runsOut'
export interface Point { x: number; y: number }

export interface Asks {
  offer: Offer
  afterAll: { mode: AfterAllMode; place?: string; why?: string }
  addMove: { stage?: string; at: Point }
  addEnd: Point
  library: true
  /** What a new thing asks; `done` makes it with the answers. */
  make: { itemId: string; layout: LayoutName; done: (a: MadeAnswer) => void }
}

export function ask<K extends keyof Asks>(name: K, about: Asks[K]): void { window.dispatchEvent(new CustomEvent<Asks[K]>(`dz-ask-${name}`, { detail: about })) }

/** What the host of this question has been asked about, and how it says it is done. */
export function useAsked<K extends keyof Asks>(name: K): [Asks[K] | null, (v: Asks[K] | null) => void] {
  const [about, setAbout] = useState<Asks[K] | null>(null)
  useEffect(() => {
    const on = (e: Event): void => setAbout(() => (e as CustomEvent<Asks[K]>).detail)
    window.addEventListener(`dz-ask-${name}`, on)
    return () => window.removeEventListener(`dz-ask-${name}`, on)
  }, [name])
  return [about, setAbout]
}

export const openOffer = (o: Offer): void => ask('offer', o)
export const openAfterAll = (mode: AfterAllMode, place?: string, why?: string): void => ask('afterAll', { mode, place, why })

/** Where a list opened from a control goes: under it, or at the point given. */
export const below = (from: HTMLElement | Point): Point => {
  if (!('getBoundingClientRect' in from)) return from
  const r = from.getBoundingClientRect()
  return { x: r.left, y: r.bottom + 4 }
}
