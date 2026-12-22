/** An id written the way designers read it: "whenACardIsPlayed" shows as "When a card is played", "directionsToMove" as "Directions to move". */
export function humanName(id: string): string {
  const words = id.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2').replace(/[_\-.]+/g, ' ').trim().split(/\s+/).filter(Boolean)
  if (words.length < 2) return id
  const text = words.map(w => w.toLowerCase()).join(' ')
  return text[0].toUpperCase() + text.slice(1)
}
