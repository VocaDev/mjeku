// Demo news for the feed. Not real articles: replaced later by real sources (RSS/API) with links.

export type NewsScope = 'kosove' | 'rajoni' | 'bote';

export type NewsItem = {
  id: string;
  scope: NewsScope;
  category: string;
  title: string;
  summary: string;
  source: string;
  hoursAgo: number;
  likes: number;
};

export const SCOPE_LABEL: Record<NewsScope, string> = {
  kosove: 'Kosovë',
  rajoni: 'Rajoni',
  bote: 'Botë',
};

export const NEWS: NewsItem[] = [
  {
    id: 'n1',
    scope: 'kosove',
    category: 'Mungesa',
    title: 'Euthyrox 50 mcg mungon në disa barnatore',
    summary:
      'Disa barnatore në veri raportojnë se nuk e kanë në stok. Nëse nuk e gjen, përdor "Po kërkoj këtë bar" dhe barnatoret afër të përgjigjen direkt. Mos e ndërprit terapinë pa folur me mjekun.',
    source: 'Redaksia Mjeku',
    hoursAgo: 1,
    likes: 214,
  },
  {
    id: 'n2',
    scope: 'kosove',
    category: 'Vaksina',
    title: 'Nis vaksinimi kundër gripit sezonal',
    summary:
      'Vaksina rekomandohet sidomos për moshat mbi 65 vjeç, gratë shtatzëna dhe të sëmurët kronikë. Pyet në QKMF-në e komunës tënde për orarin dhe nëse duhet termin.',
    source: 'Redaksia Mjeku',
    hoursAgo: 3,
    likes: 532,
  },
  {
    id: 'n3',
    scope: 'bote',
    category: 'Antibiotikët',
    title: 'Rezistenca ndaj antibiotikëve, rrezik global',
    summary:
      'OBSH e radhit rezistencën antimikrobike ndër kërcënimet më të mëdha për shëndetin publik. Antibiotiku nuk shëron gripin as ftohjen, sepse ato shkaktohen nga viruset. Merre vetëm me recetë dhe përfundoje terapinë.',
    source: 'Përmbledhje · OBSH',
    hoursAgo: 5,
    likes: 1290,
  },
  {
    id: 'n4',
    scope: 'rajoni',
    category: 'Receta digjitale',
    title: 'Receta elektronike po bëhet standard në Ballkan',
    summary:
      'Gjithnjë e më shumë vende të rajonit po kalojnë nga receta në letër te receta digjitale. Për pacientin kjo do të thotë më pak humbje letrash dhe barnatore që e shohin recetën menjëherë.',
    source: 'Redaksia Mjeku',
    hoursAgo: 8,
    likes: 187,
  },
  {
    id: 'n5',
    scope: 'kosove',
    category: 'Këshillë',
    title: '5 pyetje për farmacistin para se ta marrësh barin',
    summary:
      'Si dhe kur merret? Para apo pas ngrënies? Çfarë nuk duhet ta përziej me të? Çfarë bëj nëse e harroj një dozë? A ka efekte anësore që duhet t\'i raportoj? Farmacisti është falas: pyete.',
    source: 'Redaksia Mjeku',
    hoursAgo: 12,
    likes: 876,
  },
  {
    id: 'n6',
    scope: 'bote',
    category: 'Teknologji',
    title: 'AI po ndihmon mjekët të lexojnë radiografitë',
    summary:
      'Spitale në Evropë dhe SHBA po testojnë softuer që shënon zonat e dyshimta në radiografi dhe mamografi. Vendimin e merr gjithmonë mjeku; AI shërben si sy i dytë.',
    source: 'Përmbledhje ndërkombëtare',
    hoursAgo: 20,
    likes: 643,
  },
  {
    id: 'n7',
    scope: 'rajoni',
    category: 'Antibiotikët',
    title: 'Ballkani, ndër konsumatorët më të mëdhenj të antibiotikëve',
    summary:
      'Raportet evropiane e vendosin rajonin ndër vendet me përdorimin më të lartë të antibiotikëve. Shumë prej tyre merren pa recetë, për sëmundje virale ku nuk ndihmojnë fare.',
    source: 'Përmbledhje · raporte evropiane',
    hoursAgo: 26,
    likes: 402,
  },
  {
    id: 'n8',
    scope: 'kosove',
    category: 'Barnatore',
    title: 'Si e gjen barnatoren kujdestare natën',
    summary:
      'Te Kreu i aplikacionit shfaqen barnatoret kujdestare afër teje. Telefono para se të nisesh, sidomos për barna me recetë. Për urgjenca thirr 112, për ndihmë mjekësore 194.',
    source: 'Redaksia Mjeku',
    hoursAgo: 30,
    likes: 318,
  },
  {
    id: 'n9',
    scope: 'bote',
    category: 'Shpjegim',
    title: 'Barnat GLP-1: pse flet e gjithë bota për to',
    summary:
      'Fillimisht për diabetin e tipit 2, sot përdoren edhe për trajtimin e obezitetit. Kanë efekte anësore dhe kërkojnë ndjekje nga mjeku; nuk janë bar për dobësim pa recetë.',
    source: 'Përmbledhje ndërkombëtare',
    hoursAgo: 40,
    likes: 2104,
  },
  {
    id: 'n10',
    scope: 'bote',
    category: 'Këshillë',
    title: 'Si ta ruash insulinën kur udhëton',
    summary:
      'Insulina që po përdor rri në temperaturë dhome, larg diellit. Rezervën mbaje në frigorifer, jo në ngrirje. Në aeroplan merre në çantën e dorës, bashkë me recetën.',
    source: 'Redaksia Mjeku',
    hoursAgo: 52,
    likes: 265,
  },
];
