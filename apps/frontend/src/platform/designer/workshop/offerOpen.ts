// Opens the one question about a move (OfferPrompt.tsx) or about a button from anywhere: a thing's "Players can…", "Add a move", a to-do, a tile.
import type { LayoutName } from './grid/gridModel'

/** A move to ask about. `to` left out is the player's hand; `pick` lets the question choose from and to; `moveId` is a move already there, asked only what ends a go. */
export interface Offer { from: string; to?: string; pick?: boolean; stage?: string; moveId?: string; /** The kind of piece being moved. */ piece?: string }
export interface ButtonAt { layout: LayoutName; at?: { x: number; y: number } }

export const OFFER_OPEN = 'dz-open-offer'
export const BUTTON_OPEN = 'dz-open-button-ask'
export const openOffer = (o: Offer): void => { window.dispatchEvent(new CustomEvent<Offer>(OFFER_OPEN, { detail: o })) }
export const openButtonAsk = (w: ButtonAt): void => { window.dispatchEvent(new CustomEvent<ButtonAt>(BUTTON_OPEN, { detail: w })) }
