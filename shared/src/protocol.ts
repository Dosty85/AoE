import { MatchSettings } from './match'
import { SnapMsg } from './snapshot'
import { Command } from './sim/step'

export type ServerMsg =
  | { t: 'init'; settings: MatchSettings; you: number; depleted: number[] }
  | SnapMsg // jen změny od minula, skládá a čte se v snapshot.ts
  | { t: 'full' } // hra už má oba hráče, server spojení zavře

export type ClientMsg = { t: 'cmd'; cmd: Command }
