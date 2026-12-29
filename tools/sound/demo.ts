// Ukázka zvuků na jeden poslech: tsx tools/sound/demo.ts ukazka.mp3. Vypíše, co v kterém čase zní.
import { writeFileSync } from 'node:fs'
import type { SoundName } from '../../client/src/audio/bank'
import type { Mood } from '../../client/src/audio/compose'
import { MIX } from '../../client/src/audio/mix'
import { ceiling } from '../../client/src/audio/mixer'
import { renderClips } from './bank'
import { RAW, bytes, ffmpeg } from './ffmpeg'
import { lay, score } from './score'
import { between, rng, silence } from './synth'

type Cue = [at: number, name: SoundName]
/** Kapitola: nadpis a zvuky s časem od jejího začátku. */
const CHAPTERS: { title: string; sec: number; cues: Cue[] }[] = [
  { title: 'práce: sekera, zlato, pole, stavba, oprava, odevzdání', sec: 6, cues: [[0, 'chop'], [0.6, 'chop'], [1.3, 'mine_gold'], [1.9, 'mine_gold'], [2.6, 'farm'], [3.4, 'hammer'], [3.8, 'hammer'], [4.3, 'repair'], [5, 'deliver']] },
  { title: 'výběr: vesničan, voják, lučištník, kůň, velbloud, stroj, mnich', sec: 7, cues: [[0, 'select_villager'], [0.8, 'select_soldier'], [1.6, 'select_archer'], [2.4, 'select_horse'], [3.4, 'select_camel'], [4.4, 'select_siege'], [5.3, 'select_monk']] },
  { title: 'budovy: radnice, kovárna, trh, stáj, kostel, brána', sec: 7.3, cues: [[0, 'select_hall'], [1.4, 'select_smith'], [2.5, 'select_market'], [3.4, 'select_stable'], [4.4, 'select_church'], [6.4, 'gate_open']] },
  { title: 'zblízka: meč do zbroje, na štít, do těla, kopí, do dřeva, do kamene', sec: 4, cues: [[0, 'sword'], [0.8, 'sword_shield'], [1.5, 'sword_flesh'], [2.2, 'spear'], [2.9, 'hit_wood'], [3.6, 'hit_stone']] },
  { title: 'střelba: luk, kuše, oštěp, sekera, ručnice, dělo', sec: 6, cues: [[0, 'arrow_shot'], [0.4, 'arrow_hit'], [1, 'crossbow'], [1.4, 'arrow_flesh'], [2, 'javelin'], [2.8, 'axe_throw'], [3.6, 'gun'], [4.8, 'cannon']] },
  { title: 'obléhání: beran do brány, mangonel, trebuchet, pád budovy a hradu', sec: 12, cues: [[0, 'ram_gate'], [1.6, 'mangonel'], [2.5, 'stone_hit'], [3.7, 'trebuchet'], [5.2, 'boulder_hit'], [6.6, 'collapse_small'], [7.8, 'collapse_big']] },
  { title: 'mnich: léčení, přetahování, přetaženo', sec: 7, cues: [[0, 'chant_heal'], [2.4, 'chant_convert'], [5, 'converted']] },
  { title: 'žerty: šalina, drak, golem', sec: 8, cues: [[0, 'tram_bell'], [1, 'tram_roll'], [2, 'tram_hit'], [3, 'dragon_growl'], [4, 'dragon_roar'], [6.2, 'golem_step'], [6.9, 'golem_step'], [7.2, 'golem_hit']] },
  { title: 'orloj', sec: 8, cues: [[0, 'orloj']] },
  { title: 'trdelník', sec: 5.4, cues: [[0, 'trdelnik']] },
  { title: 'diplomacie: nabídka, spojenectví, válka', sec: 9, cues: [[0, 'ally_offer'], [2, 'ally'], [5, 'war']] },
  { title: 'nový věk', sec: 5, cues: [[0, 'age_castle']] },
  { title: 'rybolov: síť do vody a nahoru, dvakrát', sec: 4, cues: [[0, 'fish_cast'], [0.8, 'fish_haul'], [2, 'fish_cast'], [2.8, 'fish_haul']] },
  { title: 'zvířata v klidu: ovce, krocan, srna, kanec, vlk', sec: 7.5, cues: [[0, 'sheep'], [1.2, 'turkey'], [2.6, 'deer'], [3.6, 'boar'], [4.8, 'wolf']] },
  { title: 'výběr ovce a krocana', sec: 1.6, cues: [[0, 'select_sheep'], [0.8, 'select_turkey']] },
  { title: 'varování před útokem: kanec, vlk', sec: 3, cues: [[0, 'boar_attack'], [1.5, 'wolf_attack']] },
  { title: 'rána a smrt: ovce, krocan, srna, kanec, vlk', sec: 10, cues: [[0, 'sheep_hurt'], [0.6, 'sheep_die'], [2, 'turkey_hurt'], [2.6, 'turkey_die'], [4, 'deer_hurt'], [4.6, 'deer_die'], [6, 'boar_hurt'], [6.6, 'boar_die'], [8.3, 'wolf_hurt'], [8.9, 'wolf_die']] },
  { title: 'zvon na poplach a odvolání', sec: 7, cues: [[0, 'town_bell'], [3.8, 'town_bell_clear']] },
  { title: 'relikvie: zvednutá, uložená v klášteře', sec: 4, cues: [[0, 'relic_pickup'], [1.6, 'relic_placed']] },
  { title: 'postoj vojáků, dvakrát', sec: 1.4, cues: [[0, 'order_stance'], [0.7, 'order_stance']] },
  { title: 'vítězství', sec: 5, cues: [[0, 'victory']] },
  { title: 'porážka', sec: 6.2, cues: [[0, 'defeat']] },
]
const MOODS: Mood[] = [...Array<Mood>(3).fill('calm'), ...Array<Mood>(2).fill('tension'), ...Array<Mood>(3).fill('battle')]
const GAP = 0.3
const LEVEL = 2.5

const clips = renderClips()
const music = score(clips, 'centralEuropean', MOODS, rng(3))
const total = CHAPTERS.reduce((s, c) => s + c.sec + GAP, 0)
const out = silence(total + music.length / 44100)
const random = rng(1)
const clock = (s: number): string => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

let at = 0.2
for (const { title, sec, cues } of CHAPTERS) {
  console.log(clock(at), title)
  for (const [t, name] of cues) {
    const takes = clips.filter((c) => c.name === name)
    lay(out, takes[Math.floor(random() * takes.length)].wave, at + t, MIX[name].vol * LEVEL * 0.41 * between(random, 0.9, 1.1))
  }
  at += sec + GAP
}
console.log(clock(at), 'hudba: klid, napětí, bitva')
lay(out, music, at, LEVEL / 2)

const curve = ceiling()
const loud = out.map((v) => curve[Math.round(((Math.max(-2, Math.min(2, v)) + 2) / 4) * (curve.length - 1))])
writeFileSync(process.argv[2], ffmpeg([...RAW, '-i', '-', '-map_metadata', '-1', '-b:a', '128k', '-f', 'mp3', '-'], bytes(loud)))
