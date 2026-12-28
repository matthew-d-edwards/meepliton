import type { GameContext } from '@meepliton/contracts'
import type { CustomView } from '../../../engine/types'
import styles from '../styles.module.css'
import '../fonts.css'
import free from './free.module.css'
import { FreeTable } from './FreeTable'
import type { Arrange } from '../widgets/arrange'
import { TableContext } from '../TableContext'
import { StyleContext } from '../StyleContext'
import { GameImage } from './GameImage'
import { AboutProvider, AboutStrip } from './Detail'
import { useTableModel } from '../useTableModel'
import type { Rejection, TableModelInput } from '../useTableModel'
import { useWidgets } from '../widgets/useWidgets'
import { useMotion } from '../motion'
import { useGlimpse } from '../useGlimpse'

export type { Rejection }

/** What the platform hands over, plus the optional rejection feed (the renderer works without it). */
export type CustomGameProps = GameContext<CustomView> & {
  rejection?: Rejection | null
  /** Drawn inside a scaled or scrolling frame (the Workshop): the sticky about bar and the tray flow with the table instead. */
  embedded?: boolean
  /** The frame shows game over itself: see `TableModelInput.bare`. */
  bare?: boolean
  /** Why a space none of these moves can pick was ruled out, where the frame knows the rule. */
  ruledOut?: TableModelInput['ruledOut']
  /** A designer is arranging the table (section 23): see `Arrange`. */
  arrange?: Arrange
}

export default function CustomGame({ state, myPlayerId, dispatch, rejection, embedded, bare, ruledOut, arrange }: CustomGameProps) {
  if (!state) return <p className={styles.notice} role="status">Loading game...</p>
  if (state.engine !== 1) return <p className={styles.notice} role="alert">This game uses a newer engine version.</p>
  return <Board view={state} myPlayerId={myPlayerId} dispatch={dispatch} rejection={rejection ?? null} embedded={embedded === true} bare={bare === true} ruledOut={ruledOut} arrange={arrange} />
}

interface BoardProps {
  view: CustomView
  myPlayerId: string
  dispatch: (action: unknown) => void
  rejection: Rejection | null
  embedded: boolean
  bare: boolean
  ruledOut: CustomGameProps['ruledOut']
  arrange: CustomGameProps['arrange']
}

/** The table: the model every widget reads, the widgets to draw, and the always-present parts (live region, about strip). */
function Board({ view: latest, myPlayerId, dispatch, rejection, embedded, bare, ruledOut, arrange }: BoardProps) {
  const { shown: view, holding, skip } = useGlimpse(latest)
  const m = useTableModel({ view, myPlayerId, dispatch, rejection, bare, ruledOut })
  const widgets = useWidgets(view)
  const { theme, artCtx, table, drag, eventText, clockState, about, aboutAll, setAboutDock, stageRef } = m
  useMotion(stageRef, view)
  const aboutEl = aboutAll.length > 0 ? <AboutStrip shown={about.shown} all={aboutAll} /> : null
  return (
    <StyleContext.Provider value={artCtx}>
      <TableContext.Provider value={table}>
        <AboutProvider value={about.api}>
          <div className={styles.stage} ref={stageRef} tabIndex={-1} onClickCapture={e => {
            if (!holding) return m.notePressed(e)
            e.stopPropagation() // the click only ends the look
            skip()
          }} data-glimpse={holding || undefined} onClick={m.clickPlace} data-has={theme.has || undefined} data-pattern={theme.pattern} data-back={theme.backPattern} data-embedded={embedded ? 'true' : undefined} style={theme.vars}>
            {theme.bgCell && <GameImage className={styles.bgLayer} image={theme.bgCell} alt="" decorative eager />}
            <div className={free.root}>
              {drag.ghost}
              <p className="sr-only" role="status" aria-live="polite">{eventText}</p>
              <p className="sr-only" role="status" aria-live="polite">{clockState.spoken}</p>
              <FreeTable model={m} table={widgets} arrange={arrange} />
              {aboutEl && <div className={styles.aboutDock} data-about="" ref={setAboutDock} data-active={about.shown ? 'true' : undefined}>{aboutEl}</div>}
            </div>
          </div>
        </AboutProvider>
      </TableContext.Provider>
    </StyleContext.Provider>
  )
}
