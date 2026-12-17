// Dev-only page that mounts the custom renderer with a fixture view. Not part of the build (index.html is the only entry).
import React from 'react'
import ReactDOM from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import '@meepliton/ui/styles/tokens.css'
import CustomGame from '../src/games/custom/components/CustomGame'
import * as art from '../src/games/custom/__fixtures__/artViews'
import * as old from '../src/games/custom/__fixtures__/views'
import type { CustomView } from '../src/engine/types'

const all: Record<string, CustomView> = { ...(old as unknown as Record<string, CustomView>), ...(art as unknown as Record<string, CustomView>) }
const name = new URLSearchParams(location.search).get('f') ?? 'artCards'
const state = all[name]
ReactDOM.createRoot(document.getElementById('root')!).render(
  <MemoryRouter><CustomGame state={state} myPlayerId="p1" dispatch={a => console.log('dispatch', JSON.stringify(a))} players={[]} /></MemoryRouter>,
)
