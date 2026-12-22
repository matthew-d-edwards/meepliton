// A loop around one step is edited as that step: "Move each of your pieces on Board forward by 2". The step's one mention of the loop's item
// reads "each of" and the list, which is a chip of the sentence.
import { ReactNode, createContext } from 'react'

export const FoldItem = createContext<{ name: string; each: ReactNode } | null>(null)
