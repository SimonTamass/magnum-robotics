/** Editorial copy for the Romanian pages. Keys have no effect without a public catalogue entry. */
type Steps = [string, string, string];
type Guide = { task: string; trial: string; check: string; measure: string; keywords: string };
export const guides: Record<string, Guide> = {
  'luckibot': {
    task: 'Servirea comenzilor pe tăvi',
    trial: 'Alege două mese din zone diferite ale restaurantului. Încarcă o comandă obișnuită și urmărește drumul de la bucătărie până la ultima masă și înapoi.',
    check: 'Măsoară farfuriile, cântărește fiecare tavă și stabilește cine preia comanda la destinație.',
    measure: 'Cronometrează un tur complet, inclusiv încărcarea și așteptarea la mese. Notează câte comenzi ajung într-un singur tur.',
    keywords: 'restaurant ospătar catering servire mâncare farfurii veselă horeca tăvi masă'
  },
  'carrybot-ad150': {
    task: 'Transportul pieselor și al materialelor',
    trial: 'Alege un circuit între recepția mărfii și ambalare. Testează întâi traseul liber, apoi cu un lot reprezentativ, în condițiile agreate pentru demonstrație.',
    check: 'Măsoară fiecare recipient și notează greutatea pe fiecare tavă. Notează lățimea la viraje, pragurile și punctele în care se intersectează fluxurile de marfă.',
    measure: 'Compară numărul de loturi mutate într-o oră. Separă minutele de deplasare de cele de încărcare și descărcare.',
    keywords: 'robot depozit marfă materiale stoc magazie fabrică industrial producție cărucior loturi'
  },
  'cleanibot-m1': {
    task: 'Curățarea pardoselilor',
    trial: 'Delimitează o zonă cu acces liber și una cu mobilier. Programează o trecere completă în intervalul în care echipa face de obicei curățenie.',
    check: 'Notează suprafața efectiv accesibilă, materialul pardoselii și locul în care se pot goli și umple rezervoarele.',
    measure: 'Împarte suprafața curățată la durata totală, cu tot cu opriri. Marchează separat zonele unde echipa a revenit manual.',
    keywords: 'mop spălat spălare podele pardoseală măturat praf curățare spălător perii'
  },
  'greetingbot-ad': {
    task: 'Orientarea vizitatorilor',
    trial: 'Pornește de la recepție și alege trei destinații frecvente. Invită o persoană care nu cunoaște clădirea să găsească fiecare destinație folosind ecranul.',
    check: 'Pregătește denumirile afișate pe indicatoare, limbile dorite și un punct de contact pentru întrebările care cer ajutor uman.',
    measure: 'Numără traseele încheiate fără ajutor. Notează întrebările la care vizitatorii au apelat în continuare la recepție.',
    keywords: 'recepționer recepție ghid vizitatori orientare întâmpinare informare clienți ghidaj publicitate promovare magazin reclamă ecran'
  }
};

export const planning: Record<string, { heading: string; items: Steps }> = {
  livrare: {
    heading: 'Ce vei transporta pe tăvi?',
    items: ['Pentru comenzi separate, măsoară tava cea mai mare și greutatea fiecărei porții cu tot cu veselă.', 'Pentru piese, măsoară recipientele și verifică sarcina permisă pe fiecare nivel.', 'Parcurge drumul dus-întors. Măsoară pasajul cel mai îngust și spațiul disponibil pentru întoarcere.']
  },
  curatenie: {
    heading: 'Cât din spațiu se poate curăța într-o tură?',
    items: ['Scade din suprafața totală zonele inaccesibile de sub mobilier și echipamente.', 'Delimitează zonele cu pardoseală dură și alege o suprafață de probă pentru fiecare finisaj.', 'Include în timpul de lucru deplasarea până la stație, schimbarea apei și pauzele din orele aglomerate.']
  },
  asistenta: {
    heading: 'Unde au nevoie vizitatorii de ajutor?',
    items: ['Adună de la recepție cele mai frecvente întrebări despre orientare.', 'Alege destinațiile pentru care o indicație pe ecran este suficientă și pe cele unde vizitatorul are nevoie de însoțire.', 'Verifică limbile necesare, zgomotul din hol și cine actualizează denumirile când se schimbă o sală.']
  }
};

export const scenarios: Record<string, { heading: string; steps: Steps; metric: string; example: [number, number, number] }> = {
  hoteluri: {
    heading: 'Un tur de servire la micul dejun',
    steps: ['La bucătărie, grupează comenzile după destinație. Stabilește cine le încarcă și cum le recunoaște colegul din sală.', 'Alege două opriri, una lângă bufet și una în capătul sălii. Urmărește ce se întâmplă când trec și oaspeții pe culoar.', 'La întoarcere, separă timpul petrecut în mișcare de timpul de așteptare la mese. Repetă proba în intervalul de vârf.'],
    metric: 'Urmărește numărul de comenzi pe tur și câte drumuri mai face personalul până la bucătărie.',
    example: [24, 4, 30]
  },
  clinici: {
    heading: 'De la recepție la sala de așteptare',
    steps: ['Selectează o destinație publică pentru care recepția oferă des indicații. Folosește doar numele sălii în exemplu.', 'Încearcă traseul cu un coleg care nu cunoaște clădirea. Verifică vizibilitatea ecranului și oprirea la intersecții.', 'La destinație, verifică dacă persoana recunoaște sala. Notează întrebările care trebuie redirecționate către personal.'],
    metric: 'Compară numărul de însoțiri solicitate recepției în două intervale cu un flux similar de vizitatori.',
    example: [18, 3, 22]
  },
  logistica: {
    heading: 'Un lot de la recepție la ambalare',
    steps: ['Alege un lot obișnuit. Notează dimensiunile, masa totală și timpul de pregătire la recepția mărfii.', 'Marchează destinația, virajele și punctele în care robotul așteaptă eliberarea culoarului. Testează turul împreună cu responsabilul de flux.', 'La ambalare, cronometrează descărcarea și revenirea la punctul de plecare. Repetă cu același tip de lot.'],
    metric: 'Compară loturile livrate pe tură și timpul de așteptare la fiecare capăt al traseului.',
    example: [40, 6, 22]
  }
};

export const serviceDetails: Record<string, { heading: string; body: string; output: string; example: string; next: string }> = {
  consultanta: {
    heading: 'Alege primul proces de testat',
    body: 'Începe cu o activitate pe care echipa o repetă în fiecare tură. Urmărește un ciclu complet și separă deplasarea de perioadele în care un coleg pregătește sau preia materialele.',
    output: 'La finalul discuției, urmărește să ai un traseu de probă, o sarcină clară și un criteriu după care poți evalua rezultatul.',
    example: 'Echipa face 20 de drumuri pe tură între magazie și recepție. Vrem să vedem care dintre ele pot fi grupate.',
    next: 'demonstratii'
  },
  demonstratii: {
    heading: 'Testează o tură obișnuită',
    body: 'Alege o sarcină pe care o poți repeta în aceleași condiții. Include o oprire aglomerată sau o porțiune îngustă, dacă acestea apar frecvent în activitatea ta.',
    output: 'Compară durata, opririle și intervențiile personalului cu situația actuală. Notează ce trebuie verificat la locație înainte de alegerea configurației.',
    example: 'Vrem să încercăm o livrare cu două opriri și să comparăm durata cu cea a traseului parcurs acum de personal.',
    next: 'instalare'
  },
  instalare: {
    heading: 'Pregătește spațiul și traseele',
    body: 'Pe o schiță simplă, marchează zona de încărcare, punctele de lucru și căile de acces. Menționează ușile automate, lifturile și schimbările de nivel pentru o evaluare separată.',
    output: 'Stabilește ce trasee trebuie verificate la predare, cine poate modifica harta și cum anunță echipa o schimbare în spațiu.',
    example: 'Avem două culoare și trei puncte de predare. Vrem să stabilim locul stației și ordinea probelor pentru fiecare traseu.',
    next: 'instruire'
  },
  instruire: {
    heading: 'Exersează operațiunile fiecărei ture',
    body: 'Separă sarcinile operatorilor de cele ale coordonatorului. Folosește o comandă tipică, o destinație schimbată și un exemplu de notificare pe care echipa trebuie să o raporteze.',
    output: 'Verifică dacă fiecare participant poate porni o sarcină, identifica starea robotului și explica cui îi semnalează o problemă.',
    example: 'Avem două echipe în ture diferite. Operatorii trebuie să aleagă destinațiile, iar coordonatorii să verifice rapoartele.',
    next: 'service'
  },
  service: {
    heading: 'Descrie când apare problema',
    body: 'Notează modelul, ora aproximativă și ultima sarcină încheiată. Transcrie mesajul de pe ecran și precizează dacă problema apare la aceeași oprire sau pe mai multe trasee.',
    output: 'Include ce s-a schimbat recent în spațiu și cum afectează problema activitatea. Tipul intervenției, termenul și eventualele piese se confirmă după evaluare.',
    example: 'De ieri, robotul se oprește înainte de a doua destinație. Pe celelalte trasee termină cursa. Am schimbat poziția unui raft în zonă.',
    next: 'instruire'
  },
  inchiriere: {
    heading: 'Planifică perioada de utilizare',
    body: 'Include în calendar accesul pentru pregătire, timpul de probă și intervalul efectiv de lucru. Pentru evenimente, indică separat orele de acces public și momentele cu trafic intens.',
    output: 'Cere confirmarea modelului și a perioadei. Clarifică separat transportul, configurarea, asistența la locație și preluarea la final.',
    example: 'Organizăm un eveniment de trei zile. Căutăm un robot pentru orientarea participanților și avem acces în sală cu o zi înainte.',
    next: 'demonstratii'
  }
};
