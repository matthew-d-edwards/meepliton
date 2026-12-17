import { Fragment } from 'react'
import type { GameContext } from '@meepliton/contracts'
import type { CustomView, PlayerView, ZoneView as ZoneModel } from '../../../engine/types'
import styles from '../styles.module.css'
import { RoundStatus, describeAction } from './RoundStatus'
import { BoardView } from './BoardView'
import { ActionBar } from './ActionBar'
import { GameHeader } from './GameHeader'
import { GameOverPanel } from './GameOverPanel'
import { LogPanel } from './LogPanel'
import { MyArea, OpponentPanel } from './PlayerPanels'
import { ZoneView } from './ZoneView'
import { CountChip } from './CountChip'
import { TableLayout } from './TableLayout'
import type { Block } from './GroupBlock'
import layout from '../layout.module.css'
import { boardActionable, boardCount, effectiveMode, zoneActionable } from '../display'
import { InputForm } from './InputForm'
import { Clocks } from './Clocks'
import { PromptPanel, TableSettings, TurnControls } from './PromptPanel'
import { TableContext } from '../TableContext'
import { KeysPanel } from './KeysPanel'
import { StyleContext } from '../StyleContext'
import { GameImage } from './GameImage'
import { AboutProvider, AboutStrip } from './Detail'
import { useTableModel } from '../useTableModel'
import type { Rejection } from '../useTableModel'

export type { Rejection }

const NO_ZONES: ZoneModel[] = []
const NO_NAMES: ReadonlyMap<string, string[]> = new Map()


/** What the platform hands over, plus the optional rejection feed (the renderer works without it). */
export type CustomGameProps = GameContext<CustomView> & {
  rejection?: Rejection | null
  /** Drawn inside a scaled or scrolling frame (the Workshop): the sticky action and about bars flow with the table instead. */
  embedded?: boolean
}

export default function CustomGame({ state, myPlayerId, dispatch, rejection, embedded }: CustomGameProps) {
  if (!state) return <p className={styles.notice} role="status">Loading game...</p>
  if (state.engine !== 1) return <p className={styles.notice} role="alert">This game uses a newer engine version.</p>
  return <Board view={state} myPlayerId={myPlayerId} dispatch={dispatch} rejection={rejection ?? null} embedded={embedded === true} />
}

interface BoardProps {
  view: CustomView
  myPlayerId: string
  dispatch: (action: unknown) => void
  rejection: Rejection | null
  embedded: boolean
}

function Board({ view, myPlayerId, dispatch, rejection, embedded }: BoardProps) {
  const m = useTableModel({ view, myPlayerId, dispatch, rejection })
  const {
    me, nameOf, gameOver, canAct, simultaneous, nActive, theme, artCtx,
    turnText, waitingLine, waitingIds, waitingFor, hasControls, hasEndTurn,
    ordinary, picker, selectedLabel, targetIx, targetNoun, pickSel,
    prompts, prompt, ask, firstChoice, promptClock, answer, answerAsk, openPromptForm,
    takeBack, takeBackKey, endTurn, tableClocks, clockState,
    notice, setNotice, eventText, askFirst, setAskFirst, shortcutsOn, setShortcutsOn,
    drag, table, zoneProps, myZoneProps,
    shared, zonesOf, actionableZones, withShownVars, headerView, opponents, playerOrder, teamsInPlay, myTeam,
    about, aboutAll, setAboutDock, actionsRef, stageRef, cancelPick,
  } = m

  const panel = (p: PlayerView) => (
    <OpponentPanel
      key={p.id}
      player={p}
      order={playerOrder}
      zones={zonesOf(p.id).length ? zonesOf(p.id) : NO_ZONES}
      isCurrent={!gameOver && (waitingIds.has(p.id) || (view.activePlayerIds.includes(p.id) && !(simultaneous && view.submittedPlayerIds.includes(p.id))))}
      turnTag={waitingIds.has(p.id) ? 'Deciding' : simultaneous ? 'Choosing' : nActive > 1 ? 'Can act' : undefined}
      isTeammate={myTeam !== null && p.team === myTeam}
      {...zoneProps}
    />
  )
  let opponentList: JSX.Element
  if (teamsInPlay && myTeam !== null) {
    const mates = opponents.filter(p => p.team === myTeam)
    const others = opponents.filter(p => p.team !== myTeam)
    opponentList = (
      <>
        {mates.length > 0 && <div className={styles.teamGroup}><h3 className={styles.groupHeading}>Your team</h3>{mates.map(panel)}</div>}
        {others.length > 0 && <div className={styles.teamGroup}><h3 className={styles.groupHeading}>Opposing team</h3>{others.map(panel)}</div>}
      </>
    )
  } else {
    opponentList = <>{opponents.map(panel)}</>
  }

  const turnControls = !gameOver && !ask
    ? <TurnControls undo={view.undo} endTurn={!prompt && hasEndTurn} onUndo={takeBack} onEndTurn={endTurn} />
    : null
  let footer: JSX.Element | null = null
  if (view.result) footer = <GameOverPanel winners={view.result.winners} scores={view.result.scores} nameOf={nameOf} />
  else if (ask) {
    footer = (
      <PromptPanel
        prompt={{ id: 'ask', promptId: '$confirm', text: ask.text, param: 'choice', choices: [{ id: 'yes', label: 'Yes' }, { id: 'no', label: 'No' }] }}
        more={0}
        undo={null}
        clock={null}
        onTable={false}
        firstRef={firstChoice}
        onAnswer={answerAsk}
        onOpenForm={() => undefined}
      />
    )
  } else if (prompt) {
    footer = (
      <>
        {picker.form
          ? <InputForm form={picker.form} ix={targetIx} onChange={picker.setValue} onActive={picker.setActive} onConfirm={picker.confirm} onCancel={cancelPick} title={prompt.text} />
          : (
            <PromptPanel
              prompt={prompt}
              more={prompts.length - 1}
              undo={view.undo}
              clock={promptClock ? { item: promptClock, now: clockState.now } : null}
              onTable={(prompt.choices ?? []).some(c => table.selectable.has(c.id))}
              firstRef={firstChoice}
              onAnswer={answer}
              onOpenForm={openPromptForm}
            />
          )}
        {prompt.promptId !== '$endTurn' && turnControls}
      </>
    )
  } else if (canAct && (ordinary.length > 0 || hasControls)) {
    footer = (
      <>
      {simultaneous && view.mySubmission && (
        <p className={styles.chosen} role="status">
          You chose {describeAction(view.mySubmission)} {'\u2014'} waiting for {waitingFor} {waitingFor === 1 ? 'other' : 'others'}.
          {' '}Pick a different move to replace it.
        </p>
      )}
      {picker.form
        ? <InputForm form={picker.form} ix={targetIx} onChange={picker.setValue} onActive={picker.setActive} onConfirm={picker.confirm} onCancel={cancelPick} />
        : (
          <ActionBar
            bar={picker.bar}
            targetNoun={targetNoun}
            selected={picker.selected}
            selectedLabel={selectedLabel}
            shortcuts={shortcutsOn}
            onSend={picker.send}
            onCancel={cancelPick}
          />
        )}
      {turnControls}
      </>
    )
  } else if (canAct && !simultaneous && nActive === 1) {
    // It is this player's turn alone and nothing can be done: waiting would never end.
    footer = <p className={styles.waiting} role="status">This game looks stuck: nobody can move. Tell whoever made the game so they can fix it.</p>
  } else if (canAct) {
    footer = <p className={styles.waiting}>No moves available. The game will continue when others act.</p>
  } else if (me) {
    const who = simultaneous || nActive > 1 ? 'other players' : view.currentPlayerId ? nameOf(view.currentPlayerId) : 'other players'
    footer = <p className={styles.waiting}>{waitingLine ?? `Waiting for ${who}...`}</p>
  }

  // Boards and shared zones as named blocks, in definition order (boards first, as before).
  const items = new Map<string, Block & { key: string }>()
  const addItem = (id: string, block: Block) => { let name = id; while (items.has(name)) name += '#'; items.set(name, { ...block, key: name }) }
  for (const b of view.boards) {
    const actionable = boardActionable(b, pickSel, picker.selectedIds)
    const mode = effectiveMode(b.display, actionable)
    if (mode === 'none') continue
    addItem(b.id, {
      label: b.label,
      actionable,
      small: mode === 'count',
      promoted: mode !== (b.display ?? 'pieces'),
      node: mode === 'count'
        ? <CountChip label={b.label} count={boardCount(b)} />
        : <BoardView board={b} art={view.style.boards[b.id]} selectable={pickSel} selectedIds={picker.selectedIds} actionNames={canAct && !ask ? picker.actionNames : NO_NAMES} onPick={picker.pick} />,
    })
  }
  for (const z of shared) {
    addItem(z.id, { label: z.label, actionable: zoneActionable(z, pickSel, picker.selectedIds), small: z.display === 'count', promoted: (view.zones.find(o => o.id === z.id && o.owner === null)?.display ?? 'pieces') !== (z.display ?? 'pieces'), node: <ZoneView zone={z} {...zoneProps} /> })
  }
  const aboutEl = aboutAll.length > 0 ? <AboutStrip shown={about.shown} all={aboutAll} /> : null
  const notice$ = notice && (
    <p className={styles.softNotice} role="status">
      <span>{notice.text}</span>
      <button type="button" className={`btn btn-secondary btn-sm ${styles.miniBtn}`} onClick={() => setNotice(null)}>OK</button>
    </p>
  )
  const headerInner = (<><GameHeader view={headerView} isSpectator={!me} isMyTurn={canAct} turnText={turnText} /><Clocks items={tableClocks} now={clockState.now} spoken={clockState.spoken} />{me && !gameOver && <TableSettings askFirst={askFirst} onChange={setAskFirst} shortcuts={shortcutsOn} onShortcuts={setShortcutsOn} />}{me && !gameOver && <KeysPanel legal={ordinary} canTakeBack={takeBackKey !== null} enabled={shortcutsOn} />}</>)
  const roundInner = simultaneous && !gameOver ? <RoundStatus view={view} myPlayerId={myPlayerId} nameOf={nameOf} /> : null

  if (view.table) {
    const actions = footer || notice$ || aboutEl ? <div className={`${styles.footer} ${styles.footerRegion}`} ref={actionsRef} tabIndex={-1} role="group" aria-label="Actions">{aboutEl && <div className={styles.aboutInline}>{aboutEl}</div>}{notice$}{footer}</div> : null
    return (
      <StyleContext.Provider value={artCtx}>
      <TableContext.Provider value={table}>
      <AboutProvider value={about.api}>
      <div className={styles.stage} ref={stageRef} tabIndex={-1} data-has={theme.has || undefined} data-embedded={embedded ? 'true' : undefined} style={theme.vars}>
      {theme.bgCell && <GameImage className={styles.bgLayer} image={theme.bgCell} alt="" decorative eager />}
      <div className={layout.root}>
        {drag.ghost}
      <p className="sr-only" role="status" aria-live="polite">{eventText}</p>
        <TableLayout
          table={view.table}
          items={items}
          status={<div className={layout.stack}>{headerInner}{roundInner}</div>}
          me={me ? { node: <MyArea me={withShownVars(me)} zones={zonesOf(me.id)} order={playerOrder} {...myZoneProps} />, actionable: actionableZones(me.id) } : null}
          players={opponents.length > 0 ? { node: <div className={layout.players}>{opponentList}</div>, actionable: opponents.some(p => actionableZones(p.id)) } : null}
          log={<LogPanel log={view.log} />}
          actions={actions}
          actionsFlow={picker.form !== null || gameOver}
        />
        {aboutEl && <div className={styles.aboutDock} ref={setAboutDock} data-active={about.shown ? 'true' : undefined}>{aboutEl}</div>}
      </div>
      </div>
      </AboutProvider>
      </TableContext.Provider>
      </StyleContext.Provider>
    )
  }

  return (
    <StyleContext.Provider value={artCtx}>
    <TableContext.Provider value={table}>
    <AboutProvider value={about.api}>
    <div className={styles.stage} ref={stageRef} tabIndex={-1} data-has={theme.has || undefined} data-embedded={embedded ? 'true' : undefined} style={theme.vars}>
      {theme.bgCell && <GameImage className={styles.bgLayer} image={theme.bgCell} alt="" decorative eager />}
    <div className={styles.root}>
      {drag.ghost}
      <p className="sr-only" role="status" aria-live="polite">{eventText}</p>
      <div className={styles.main}>
        <div className={styles.headerArea}>
          {headerInner}
        </div>
        {roundInner && <div className={styles.roundArea}>{roundInner}</div>}
        <div className={styles.tableArea}>
          {[...items.values()].map(b => <Fragment key={b.key}>{b.node}</Fragment>)}
        </div>
        <div className={styles.myArea}>
          <MyArea me={me ? withShownVars(me) : me} zones={me ? zonesOf(me.id) : NO_ZONES} order={playerOrder} {...myZoneProps} />
        </div>
        {(footer || notice || aboutEl) && (
          <div className={`${styles.footer} ${styles.footerRegion}`} ref={actionsRef} tabIndex={-1} role="group" aria-label="Actions">
            {aboutEl}
            {notice$}
            {footer}
          </div>
        )}
      </div>
      <div className={styles.side}>
        <div className={styles.opponents}>{opponentList}</div>
        <div className={styles.logArea}><LogPanel log={view.log} /></div>
      </div>
    </div>
    </div>
    </AboutProvider>
    </TableContext.Provider>
    </StyleContext.Provider>
  )
}
