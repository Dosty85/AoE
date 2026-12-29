import './settings.css'
import { settings } from '../settings'
import { controlsHelp } from './controlsText'
import { button, h, openDialog } from './elements'

/** Seznam kláves a myši po oddílech. */
export function controlsPanel(): HTMLElement {
  const groups = controlsHelp(settings.get().wasd).map(({ title, rows }) => {
    const items = rows.flatMap(([keys, what]) => [h('dt', '', ...keys.map((k) => h('kbd', '', k))), h('dd', '', what)])
    return h('section', '', h('h4', '', title), h('dl', 'keys', ...items))
  })
  return h('div', 'opt', ...groups)
}

/** Okno s ovládáním mimo hru. */
export function openControls(parent: HTMLElement): void {
  const close = button('Hotovo', 'btn primary plain', () => dialog.close())
  const dialog = openDialog(parent, 'opt-dialog', 'Ovládání', h('div', 'panel', h('h2', '', 'Ovládání'), controlsPanel(), close))
}
