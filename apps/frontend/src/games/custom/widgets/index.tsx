import type { ComponentType } from 'react'
import { ActionsWidget } from './Actions'
import { ButtonWidget, LogWidget, PictureWidget, TextWidget } from './Content'
import { ClockWidget, TitleWidget, TurnWidget, ValueWidget, ValuesWidget } from './Header'
import { BoardWidget, TabsWidget, ZoneWidget } from './Places'
import { MeWidget, PlayersWidget } from './Players'
import type { WidgetProps } from './context'

/** Every widget type the table can draw. A type not listed here (a newer client's) draws nothing. */
export const WIDGET_COMPONENTS: Readonly<Record<string, ComponentType<WidgetProps>>> = {
  board: BoardWidget, zone: ZoneWidget, tabs: TabsWidget, me: MeWidget, players: PlayersWidget,
  value: ValueWidget, values: ValuesWidget, turn: TurnWidget, title: TitleWidget, clock: ClockWidget,
  log: LogWidget, actions: ActionsWidget, button: ButtonWidget, text: TextWidget, picture: PictureWidget,
}
