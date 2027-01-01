import './ui/style.css'
import { App } from './app'

// dev: klient běží na Vite (:5180), server zvlášť na :8080
// prod: klient i WS servíruje jeden Node proces na stejném originu (ws/wss dle protokolu)
const wsUrl = import.meta.env.DEV
  ? `ws://${location.hostname}:${import.meta.env.VITE_WS_PORT || 8080}`
  : `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}`

new App(document.getElementById('app')!, wsUrl)
