# Testy: jak nic nerozbít

## Výchozí stav

Jednotkové testy žádné, E2E skripty nehlásí chybu návratovým kódem a push do `main` rovnou nasazuje
(A35–A39). Než se začne měnit hra, musí vzniknout pojistka.

## Úkoly

| ID | Úkol | Vel. |
|---|---|---|
| T-01 | `vitest.config.ts` v kořeni s `root: '.'` a aliasem `@shared`. Bez toho se testy mimo `client/` nenajdou. | S |
| T-02 | Testy současného chování simulace: pohyb, těžba, výcvik, stavba, boj, vítězství, stejný seed = stejná mapa | M |
| T-03 | Reprodukce známých chyb jako `it.fails`. Oprava pak test přepne na běžný. | S |
| T-04 | CI na pull requestech: `check`, `test`, `build:all` | S |
| T-05 | `deploy.yml` nasadí jen po zeleném CI | S |
| T-06 | E2E přes `@playwright/test` jako vývojová závislost. Přepsat `test_*.mjs`, opravit počítání v `econ`. | M |
| T-07 | Porovnání snímků galerie na pevném seedu | M |
| T-08 | Test serveru: vadné příkazy, sloty, opětovné připojení | M |
| T-09 | Nasazení bez výpadku: nahrát vedle, přepnout, ověřit odpověď, při chybě vrátit | M |

T-05 a T-09 mění nasazování na živý server, takže po dohodě s majitelem repa.

## Vrstvy

| Vrstva | Co hlídá | Kdy běží |
|---|---|---|
| Simulace (Vitest) | pravidla, ekonomika, boj, cesty | při každém uložení |
| Vstup (Vitest, bez Pixi) | klik → dlaždice → příkaz, výběr, zkratky, kamera | při každém uložení |
| Server (Vitest) | validace, sloty, snapshoty | každé PR |
| E2E (Playwright) | pár hlavních cest v prohlížeči | každé PR |
| Snímky | měřítka, barvy, vrstvy | PR s grafikou |
| Výkon | čas kroku s 200 jednotkami | ručně, před a po fázi |

Většina testů patří do prvních dvou vrstev. Jsou rychlé a nezávisí na grafické kartě.

## Ukázka: O-01

Nejdřív test, který dnes padá:

```ts
import { describe, expect, it } from 'vitest'
import { tileToWorld, worldToTile } from '../client/src/render/iso'

describe('klik do dlaždice', () => {
  it.each([[0, 0], [0.45, 0], [-0.45, 0], [0, 0.45], [0, -0.45], [-0.3, -0.3]])(
    'posun %f, %f od středu zůstává v dlaždici 10,10',
    (dx, dy) => {
      const w = tileToWorld(10 + dx, 10 + dy)
      expect(worldToTile(w.x, w.y)).toEqual({ gx: 10, gy: 10 })
    },
  )
})
```

Pak oprava v `iso.ts` (`Math.floor` → `Math.round`) a kontrola ve hře. Funkci používá i střed kamery na
minimapě, ten se posune o půl dlaždice správným směrem.

## Pravidla

- Čas v testech krokovat přes `step`, nečekat reálné sekundy.
- E2E klikat myší. Dnešní skripty volají `__aoe.cmd` přímo, proto chybu A1 nikdy nezachytily.
- Počítat jen vlastní entity (`owner === me`).
- `test_remote.mjs` nikdy nepouštět v CI, hýbe jednotkami na živém serveru.
- Změna balancu nemá rozbít desítky testů. Testy čtou hodnoty z `constants.ts`.

## Kontrola před sloučením

- [ ] nový test bez změny padal a s ní prochází
- [ ] `npm run check`, `npm test`, `npm run build:all`
- [ ] vyzkoušeno v lokální hře i v multiplayeru se dvěma okny
- [ ] u grafiky snímek před a po
- [ ] upravená dokumentace

Na tomhle Macu je v cestě jako první Node 12, projekt potřebuje 18+. Doplnit do `package.json` pole
`engines` (nebo `volta`), ať se to pozná hned.
