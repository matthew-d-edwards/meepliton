/** Drop target ids for the places in the tray (kept apart from the table's own, which share the Things list's drags). */
export const dropId = (placeId: string): string => `drop:tray:place:${placeId}`
