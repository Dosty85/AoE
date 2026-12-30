export interface ControlsGroup {
  title: string
  rows: [keys: string[], what: string][]
}

/** Přehled ovládání do okna v nabídce. Klávesy k jednotlivým příkazům ukazuje sám panel příkazů. */
export const controlsHelp = (wasd: boolean): ControlsGroup[] => [
  {
    title: 'Výběr',
    rows: [
      [['klik', 'tažení'], 'vybere jednotku, budovu nebo všechny v rámečku'],
      [['Shift', 'klik'], 'přidá k výběru nebo ubere'],
      [['dvojklik'], 'vybere všechny stejné na obrazovce'],
      [['Ctrl', '1 až 9'], 'uloží skupinu, jde to i s Alt'],
      [['1 až 9'], 'vybere skupinu, dvakrát rychle k ní skočí'],
      [['.'], 'další nečinný vesničan'],
      [[','], 'další nečinný voják'],
      [['H'], 'Town Center'],
    ],
  },
  {
    title: 'Mapa',
    rows: [
      [wasd ? ['šipky', 'W', 'A', 'S', 'D'] : ['šipky'], 'posune mapu, jde to i myší u okraje okna'],
      [['kolečko'], 'přiblíží a oddálí'],
      [['Mezerník'], 'skočí na poslední událost'],
      [['klik do minimapy'], 'přesune kameru, pravý klik pošle vybrané'],
    ],
  },
  {
    title: 'Rozkazy',
    rows: [
      [['pravý klik'], 'jít, těžit, stavět, opravit nebo zaútočit, podle toho, na co klikneš'],
      [['pravý klik'], 's mnichem na relikvii ji zvedne, pak na svůj klášter ji tam odnese'],
      [['pravý klik'], 'u vybrané budovy určí, kam půjdou noví'],
      [['Shift', 'pravý klik'], 'přidá rozkaz za ty předchozí'],
      [['Alt', 'pravý klik'], 'schovat se do budovy'],
      [['klik na schovaného'], 'vypustí ho z budovy ven, se Shiftem všechny stejné'],
      [['Shift', 'klik'], 'staví další kus, u výcviku pět najednou'],
      [['Delete'], 'rozpustí jednotku nebo zboří budovu'],
      [['Esc'], 'zruší, co je rozdělané'],
    ],
  },
  {
    title: 'Hra',
    rows: [
      [['F1'], 'nápověda'],
      [['F2'], 'přehled národů'],
      [['F4'], 'diplomacie a dary'],
      [['F10'], 'nabídka'],
      [['P'], 'pauza, zrušit ji může kdokoli'],
      [['Enter'], 'rozhovor ve hře s ostatními'],
    ],
  },
]
