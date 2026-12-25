import type {
  ConstructionSite,
  DocumentApprovalWorkflow,
  IncomingDocumentLineRow,
  ItemKind,
  LineItemCategoryAssignment,
  OperatorProfile,
  ProductCategoryMemoryEntry,
  SiteRuleAuditSummary,
  SiteRuleViolation,
  TemplateSignaturePolicy,
} from './types';

export interface ConstructionDepartmentDef {
  id: string;
  name: string;
  shortName: string;
  isTechnical?: boolean;
}

export interface ConstructionSubcategoryDef {
  id: string;
  departmentId: string;
  name: string;
  keywordsHint: string;
}

/**
 * Rigid Level 1 construction tree: 16 core departments + 2 technical departments (90, 99).
 * IDs are stored in DB/JSON; UI displays names clearly alongside compact code when helpful.
 */
export const CONSTRUCTION_DEPARTMENTS: readonly ConstructionDepartmentDef[] = [
  { id: '01', name: 'Roboty przygotowawcze i ziemne', shortName: 'Roboty ziemne' },
  { id: '02', name: 'Fundamenty, beton i zbrojenie', shortName: 'Fundamenty i beton' },
  { id: '03', name: 'Ściany i murowanie', shortName: 'Ściany i murowanie' },
  { id: '04', name: 'Stropy i konstrukcje', shortName: 'Stropy i konstrukcje' },
  { id: '05', name: 'Dach', shortName: 'Dach' },
  { id: '06', name: 'Izolacje i uszczelnienia', shortName: 'Izolacje' },
  { id: '07', name: 'Stolarka otworowa', shortName: 'Stolarka otworowa' },
  { id: '08', name: 'Instalacje wodno-kanalizacyjne', shortName: 'Wod-Kan' },
  { id: '09', name: 'Instalacje elektryczne i teletechnika', shortName: 'Elektryka' },
  { id: '10', name: 'Ogrzewanie, wentylacja i klimatyzacja (HVAC)', shortName: 'HVAC' },
  { id: '11', name: 'Tynki, wylewki i elewacja', shortName: 'Tynki i elewacja' },
  { id: '12', name: 'Sucha zabudowa', shortName: 'Sucha zabudowa' },
  { id: '13', name: 'Podłogi i okładziny', shortName: 'Podłogi i okładziny' },
  { id: '14', name: 'Malowanie i wykończenie ścian', shortName: 'Malowanie' },
  { id: '15', name: 'Biały montaż i wyposażenie', shortName: 'Biały montaż' },
  { id: '16', name: 'Zagospodarowanie terenu', shortName: 'Teren zewnętrzny' },
  { id: '90', name: 'Narzędzia, sprzęt, łączniki i BHP', shortName: 'Narzędzia i BHP', isTechnical: true },
  { id: '99', name: 'Usługi, transport i nieprzypisane', shortName: 'Inne / usługi', isTechnical: true },
] as const;

export const STARTER_SUBCATEGORIES: readonly ConstructionSubcategoryDef[] = [
  // 01
  { id: '01.01', departmentId: '01', name: 'Wykopy i niwelacja', keywordsHint: 'wykop, koparka, niwelacja, paliki, sznurek murarski' },
  { id: '01.02', departmentId: '01', name: 'Kruszywa i piasek', keywordsHint: 'piasek, żwir, tłuczeń, kliniec, pospółka, kruszywo, podsypka' },
  { id: '01.03', departmentId: '01', name: 'Geowłókniny i geosyntetyki', keywordsHint: 'geowłóknina, geosiatka, geokrata, agrowłóknina drogowa' },
  { id: '01.04', departmentId: '01', name: 'Odwodnienie i drenaż', keywordsHint: 'rura drenarska, drenaż, studzienka chłonna, odwodnienie liniowe, korytko' },
  { id: '01.05', departmentId: '01', name: 'Wywóz gruntu i odpadów', keywordsHint: 'wywóz gruzu, kontener na gruz, utylizacja odpadów, wywóz ziemi' },
  // 02
  { id: '02.01', departmentId: '02', name: 'Cement, wapno, spoiwa', keywordsHint: 'cement, wapno, cem, spoiwo hydrauliczne, gips budowlany' },
  { id: '02.02', departmentId: '02', name: 'Beton towarowy', keywordsHint: 'beton towarowy, b20, b25, c20/25, c25/30, gruszka, pompa do betonu' },
  { id: '02.03', departmentId: '02', name: 'Stal zbrojeniowa i dystanse', keywordsHint: 'pręt żebrowany, stal zbrojeniowa, strzemiona, drut wiązałkowy, dystanse zbrojeniowe, siatka zgrzewana' },
  { id: '02.04', departmentId: '02', name: 'Szalunki', keywordsHint: 'szalunek, sklejka szalunkowa, stemple, podpory stropowe, dźwigar h20, olej antyadhezyjny' },
  { id: '02.05', departmentId: '02', name: 'Dodatki i domieszki do betonu', keywordsHint: 'chlorek magnezu, plastyfikator, domieszka przeciwmrozowa, przyspieszacz wiązania, włókna polipropylenowe' },
  { id: '02.06', departmentId: '02', name: 'Chudziak i podkłady', keywordsHint: 'chudy beton, chudziak, podkład betonowy, suchy beton' },
  // 03
  { id: '03.01', departmentId: '03', name: 'Pustaki, cegły, bloczki', keywordsHint: 'pustak, porotherm, ytong, silka, bloczek betonowy, gazobeton, cegła pełna' },
  { id: '03.02', departmentId: '03', name: 'Zaprawy i kleje murarskie', keywordsHint: 'zaprawa murarska, klej do gazobetonu, pianoklej murarski, zaprawa cienkowarstwowa' },
  { id: '03.03', departmentId: '03', name: 'Nadproża i wieńce', keywordsHint: 'nadproże, belka nadprożowa, kształtka wieńcowa, l19' },
  { id: '03.04', departmentId: '03', name: 'Ściany działowe i płyty', keywordsHint: 'bloczek działowy, ściana działowa, płyta pro-monta' },
  { id: '03.05', departmentId: '03', name: 'Kominy i systemy kominowe', keywordsHint: 'komin systemowy, pustak kominowy, wkład ceramiczny, schiedel, wentylacyjny' },
  // 04
  { id: '04.01', departmentId: '04', name: 'Stropy gotowe i prefabrykaty', keywordsHint: 'strop teriva, filigran, płyta kanałowa, pustak stropowy, belka stropowa' },
  { id: '04.02', departmentId: '04', name: 'Belki, podciągi, słupy', keywordsHint: 'podciąg, belka żelbetowa, słup konstrukcyjny, dwuteownik, heb, ipe' },
  { id: '04.03', departmentId: '04', name: 'Schody (konstrukcja)', keywordsHint: 'schody żelbetowe, biegi schodowe, prefabrykat schodowy' },
  { id: '04.04', departmentId: '04', name: 'Konstrukcje stalowe', keywordsHint: 'profil stalowy, kątownik, ceownik, płaskownik, blacha konstrukcyjna, kształtownik' },
  // 05
  { id: '05.01', departmentId: '05', name: 'Więźba i drewno konstrukcyjne', keywordsHint: 'krokiew, murłata, płatew, drewno c24, krawędziak, tarcica, więźba dachowa' },
  { id: '05.02', departmentId: '05', name: 'Pokrycia (dachówka, blacha, gont)', keywordsHint: 'dachówka, blachodachówka, blacha na rąbek, gont, papa wierzchniego krycia' },
  { id: '05.03', departmentId: '05', name: 'Membrany i folie dachowe', keywordsHint: 'membrana dachowa, folia wstępnego krycia, taśma kalenicowa, grzebień okapu' },
  { id: '05.04', departmentId: '05', name: 'Rynny i obróbki blacharskie', keywordsHint: 'rynna, rura spustowa, hak rynnowy, pas nadrynnowy, wiatrownica, obróbka blacharska' },
  { id: '05.05', departmentId: '05', name: 'Okna dachowe i wyłazy', keywordsHint: 'okno dachowe, fakro, velux, kołnierz uszczelniający, wyłaz dachowy' },
  { id: '05.06', departmentId: '05', name: 'Łaty, kontrłaty, mocowania', keywordsHint: 'łata dachowa, kontrłata, klamra do dachówki, wkręt ciesielski, złącze ciesielskie' },
  // 06
  { id: '06.01', departmentId: '06', name: 'Termoizolacja (styropian, wełna, PIR)', keywordsHint: 'styropian, eps, xps, styrodur, wełna mineralna, wełna skalna, płyta pir' },
  { id: '06.02', departmentId: '06', name: 'Hydroizolacje i folie fundamentowe', keywordsHint: 'dysperbit, masa bitumiczna, papa termozgrzewalna, folia kubełkowa, folia fundamentowa, hydroizolacja' },
  { id: '06.03', departmentId: '06', name: 'Izolacje akustyczne', keywordsHint: 'mata akustyczna, taśma akustyczna, wełna akustyczna, pianka wygłuszająca' },
  { id: '06.04', departmentId: '06', name: 'Paroizolacje i folie', keywordsHint: 'folia paroizolacyjna, paroizolacja, folia budowlana izolacyjna' },
  { id: '06.05', departmentId: '06', name: 'Taśmy, masy uszczelniające, pianki', keywordsHint: 'pianka montażowa, piana pur, silikon, akryl, uszczelniacz, taśma butylowa, taśma uszczelniająca' },
  // 07
  { id: '07.01', departmentId: '07', name: 'Okna', keywordsHint: 'okno pcv, okno aluminiowe, pakiet szybowy, ciepły montaż, hs' },
  { id: '07.02', departmentId: '07', name: 'Drzwi zewnętrzne', keywordsHint: 'drzwi wejściowe, drzwi zewnętrzne, próg termiczny, ościeżnica zewnętrzna' },
  { id: '07.03', departmentId: '07', name: 'Drzwi wewnętrzne', keywordsHint: 'skrzydło drzwiowe, ościeżnica regulowana, klamka drzwiowa, drzwi pokojowe' },
  { id: '07.04', departmentId: '07', name: 'Bramy garażowe', keywordsHint: 'brama garażowa, brama segmentowa, napęd bramy garażowej' },
  { id: '07.05', departmentId: '07', name: 'Parapety', keywordsHint: 'parapet zewnętrzny, parapet wewnętrzny, konglomerat, zaślepka parapetu' },
  { id: '07.06', departmentId: '07', name: 'Rolety i osłony', keywordsHint: 'roleta zewnętrzna, żaluzja fasadowa, moskitiera, skrzynka roletowa' },
  // 08
  { id: '08.01', departmentId: '08', name: 'Rury i kształtki (PEX, PP, PVC)', keywordsHint: 'rura pex, rura pp, rura pvc, kolanko, trójnik, mufa, złączka zaprasowywana' },
  { id: '08.02', departmentId: '08', name: 'Armatura i zawory', keywordsHint: 'zawór kulowy, zawór zwrotny, reduktor ciśnienia, filtr wody, śrubunek, wodomierz' },
  { id: '08.03', departmentId: '08', name: 'Kanalizacja i separatory', keywordsHint: 'rura kanalizacyjna, studzienka rewizyjna, syfon, odpływ liniowy, separator' },
  { id: '08.04', departmentId: '08', name: 'Zbiorniki i szamba', keywordsHint: 'szambo, oczyszczalnia ścieków, zbiornik na deszczówkę, zbiornik bezodpływowy' },
  { id: '08.05', departmentId: '08', name: 'Pompy i hydrofory', keywordsHint: 'pompa głębinowa, hydrofor, pompa zatapialna, pompa obiegowa' },
  { id: '08.06', departmentId: '08', name: 'Przyłącza', keywordsHint: 'przyłącze wodociągowe, rura pe niebieska, zasuwa, opaska do nawiercania' },
  // 09
  { id: '09.01', departmentId: '09', name: 'Kable i przewody', keywordsHint: 'przewód ydy, yky, kabel ziemny, peszel, rura arot, linka lgy' },
  { id: '09.02', departmentId: '09', name: 'Rozdzielnie i bezpieczniki', keywordsHint: 'rozdzielnica, wyłącznik nadprądowy, różnicówka, rcd, ogranicznik przepięć, szyna th' },
  { id: '09.03', departmentId: '09', name: 'Osprzęt (gniazda, włączniki)', keywordsHint: 'gniazdo elektryczne, łącznik, puszka podtynkowa, ramka, złączka wago' },
  { id: '09.04', departmentId: '09', name: 'Oświetlenie', keywordsHint: 'oprawa led, żarówka, plafon, taśma led, zasilacz led, halogen' },
  { id: '09.05', departmentId: '09', name: 'Instalacje odgromowe i uziemienia', keywordsHint: 'bednarka, drut odgromowy, uziom, złącze krzyżowe, zwód pionowy' },
  { id: '09.06', departmentId: '09', name: 'Internet, alarm, monitoring', keywordsHint: 'skrętka utp, ftp, kamera, alarm, wideodomofon, szafa rack, światłowód' },
  { id: '09.07', departmentId: '09', name: 'Fotowoltaika', keywordsHint: 'panel fotowoltaiczny, falownik, inwerter, magazyn energii, kabel solarny' },
  // 10
  { id: '10.01', departmentId: '10', name: 'Kotły i piece', keywordsHint: 'kocioł gazowy, kocioł na pellet, zasobnik cwu, bufor ciepła' },
  { id: '10.02', departmentId: '10', name: 'Pompy ciepła', keywordsHint: 'pompa ciepła, jednostka zewnętrzna, glikol, wymiennik gruntowy' },
  { id: '10.03', departmentId: '10', name: 'Ogrzewanie podłogowe', keywordsHint: 'rozdzielacz podłogówki, rura pex podłogowa, spinki takera, folia z rastrem, taśma brzegowa' },
  { id: '10.04', departmentId: '10', name: 'Grzejniki', keywordsHint: 'grzejnik płytowy, grzejnik łazienkowy, drabinka, głowica termostatyczna' },
  { id: '10.05', departmentId: '10', name: 'Wentylacja i rekuperacja', keywordsHint: 'rekuperator, kanał wentylacyjny, skrzynka rozprężna, anemostat, kratka wentylacyjna' },
  { id: '10.06', departmentId: '10', name: 'Klimatyzacja', keywordsHint: 'klimatyzator, split, rura miedziana chłodnicza, skropliny' },
  { id: '10.07', departmentId: '10', name: 'Kominki i wkłady', keywordsHint: 'wkład kominkowy, rura spalinowa, płyta krzemianowo-wapniowa, kratka kominkowa' },
  // 11
  { id: '11.01', departmentId: '11', name: 'Tynki i gipsy', keywordsHint: 'tynk gipsowy, tynk cementowo-wapienny, gładź szpachlowa, mp75, gips szpachlowy' },
  { id: '11.02', departmentId: '11', name: 'Wylewki i posadzki cementowe', keywordsHint: 'wylewka samopoziomująca, jastrych, posadzka cementowa, anhydryt, mixokret' },
  { id: '11.03', departmentId: '11', name: 'Systemy ociepleń (ETICS)', keywordsHint: 'klej do styropianu, klej do siatki, tynk silikonowy, tynk elewacyjny, bonia, kołek do styropianu' },
  { id: '11.04', departmentId: '11', name: 'Siatki, narożniki, profile', keywordsHint: 'siatka z włókna szklanego, narożnik aluminiowy, listwa startowa, listwa przyokienna, apu' },
  { id: '11.05', departmentId: '11', name: 'Gruntowanie i preparaty', keywordsHint: 'grunt uniwersalny, grunt głęboko penetrujący, betokontakt, podkład tynkarski, unigrunt' },
  // 12
  { id: '12.01', departmentId: '12', name: 'Płyty gipsowo-kartonowe', keywordsHint: 'płyta g-k, płyta gk, płyta karton-gips, rigips, knauf, płyta zielona, płyta ogniochronna' },
  { id: '12.02', departmentId: '12', name: 'Profile i wieszaki', keywordsHint: 'profil cd, profil ud, profil cw, profil uw, wieszak es, łącznik krzyżowy' },
  { id: '12.03', departmentId: '12', name: 'Sufity podwieszane', keywordsHint: 'sufit podwieszany, kaseton sufitowy, pręt mocujący, noniusz' },
  { id: '12.04', departmentId: '12', name: 'Wkręty i akcesoria G-K', keywordsHint: 'wkręt do gk, taśma flizelinowa, taśma tuff-tape, masa spoinowa, uniflott' },
  // 13
  { id: '13.01', departmentId: '13', name: 'Płytki i gres', keywordsHint: 'gres, płytka ceramiczna, glazura, terakota, mozaika, cokół ceramiczny' },
  { id: '13.02', departmentId: '13', name: 'Panele i parkiet', keywordsHint: 'panele podłogowe, panele winylowe, spc, deska barlinecka, parkiet, podkład pod panele' },
  { id: '13.03', departmentId: '13', name: 'Wykładziny', keywordsHint: 'wykładzina dywanowa, wykładzina pcv, linoleum' },
  { id: '13.04', departmentId: '13', name: 'Kleje i fugi', keywordsHint: 'klej do płytek, c2te, c2tes1, fuga, zaprawa spoinowa, silikon sanitarny, krzyżyki, system poziomowania' },
  { id: '13.05', departmentId: '13', name: 'Listwy i profile wykończeniowe', keywordsHint: 'listwa przypodłogowa, listwa dylatacyjna, profil progowy, listwa narożna do płytek' },
  { id: '13.06', departmentId: '13', name: 'Chemia do podłóg', keywordsHint: 'klej do parkietu, olej do drewna, lakier do parkietu, grunt epoksydowy' },
  // 14
  { id: '14.01', departmentId: '14', name: 'Farby i emulsje', keywordsHint: 'farba lateksowa, farba ceramiczna, farba akrylowa, farba fasadowa, emulsja, śnieżka, beckers, tikkurila' },
  { id: '14.02', departmentId: '14', name: 'Lakiery i bejce', keywordsHint: 'lakier, lakierobejca, bejca, emalia do metalu, farba podkładowa do stali' },
  { id: '14.03', departmentId: '14', name: 'Impregnaty i środki ochrony drewna', keywordsHint: 'impregnat do drewna, impregnat przeciwgrzybiczy, fobos, sadolin, olej tarasowy' },
  { id: '14.04', departmentId: '14', name: 'Tapety i okleiny', keywordsHint: 'tapeta, fototapeta, klej do tapet, okleina, sztukateria ścienna' },
  { id: '14.05', departmentId: '14', name: 'Akcesoria malarskie (pędzle, wałki, taśmy)', keywordsHint: 'wałek malarski, pędzel, taśma malarska, kuweta, folia malarska ochronna, tektura malarska' },
  // 15
  { id: '15.01', departmentId: '15', name: 'Ceramika sanitarna', keywordsHint: 'miska wc, stelaż podtynkowy, umywalka, wanna, brodzik, kabina prysznicowa, bidet' },
  { id: '15.02', departmentId: '15', name: 'Baterie i prysznice', keywordsHint: 'bateria umywalkowa, bateria prysznicowa, deszczownica, zestaw podtynkowy, bateria kuchenna' },
  { id: '15.03', departmentId: '15', name: 'Meble łazienkowe i kuchenne', keywordsHint: 'szafka pod umywalkę, lustro łazienkowe, blat kuchenny, zabudowa meblowa' },
  { id: '15.04', departmentId: '15', name: 'AGD wbudowane', keywordsHint: 'piekarnik, płyta indukcyjna, okap, zmywarka, zlewozmywak' },
  { id: '15.05', departmentId: '15', name: 'Balustrady i schody (wykończenie)', keywordsHint: 'balustrada, poręcz, stopień drewniany, tralka' },
  // 16
  { id: '16.01', departmentId: '16', name: 'Kostka, płyty, obrzeża', keywordsHint: 'kostka brukowa, obrzeże trawnikowe, krawężnik, płyta tarasowa, palisada, ażur' },
  { id: '16.02', departmentId: '16', name: 'Ogrodzenia i bramy', keywordsHint: 'panel ogrodzeniowy, słupek ogrodzeniowy, podmurówka, brama wjazdowa, furtka, siatka ogrodzeniowa' },
  { id: '16.03', departmentId: '16', name: 'Rośliny, ziemia, trawa', keywordsHint: 'ziemia ogrodowa, humus, trawa z rolki, nasiona trawy, kora, krzewy' },
  { id: '16.04', departmentId: '16', name: 'Nawadnianie', keywordsHint: 'zraszacz, linia kroplująca, elektrozawór, sterownik nawadniania' },
  { id: '16.05', departmentId: '16', name: 'Altany, tarasy, drewno ogrodowe', keywordsHint: 'deska tarasowa, kompozyt, legar tarasowy, pergola, altana' },
  // 90 Technical
  { id: '90.01', departmentId: '90', name: 'Elektronarzędzia', keywordsHint: 'wiertarka, wkrętarka, młotowiertarka, szlifierka kątowa, pilarka, laser krzyżowy, akumulator' },
  { id: '90.02', departmentId: '90', name: 'Narzędzia ręczne', keywordsHint: 'kielnia, paca, poziomica, młotek, miara, łopata, wiadro budowlane, taczka, drabina, nóż, tarcza diamentowa, wiertło' },
  { id: '90.03', departmentId: '90', name: 'Wynajem sprzętu i rusztowań', keywordsHint: 'wynajem rusztowania, wynajem zagęszczarki, podnośnik, agregat, kaucja za sprzęt' },
  { id: '90.04', departmentId: '90', name: 'Odzież robocza i BHP', keywordsHint: 'rękawice robocze, kask, okulary ochronne, buty robocze, kamizelka, maska przeciwpyłowa, apteczka' },
  { id: '90.05', departmentId: '90', name: 'Worki, folie, materiały pomocnicze i porządkowe', keywordsHint: 'worki na śmieci, worki na gruz, worki na styropian, folia stretch, szmaty, miotła, sól drogowa, chlorek do posypywania' },
  { id: '90.06', departmentId: '90', name: 'Łączniki, wkręty, kołki, chemia montażowa', keywordsHint: 'wkręt, śruba, kołek rozporowy, kotwa chemiczna, kotwa stalowa, gwóźdź, nakrętka, podkładka, nit, opaska zaciskowa, trytytka' },
  { id: '90.07', departmentId: '90', name: 'Paliwo i materiały eksploatacyjne', keywordsHint: 'paliwo, olej napędowy, benzyna, gaz propan, smar, wd-40, rozpuszczalnik, zmywacz' },
  // 99 Technical
  { id: '99.01', departmentId: '99', name: 'Usługi, transport i robocizna', keywordsHint: 'transport, dostawa, rozładunek hds, paleta kaucja, robocizna, usługa montażu, usługa budowlana' },
  { id: '99.02', departmentId: '99', name: 'Nieprzypisane (kolejka do przeglądu)', keywordsHint: 'nieznana pozycja wymagająca ręcznego przypisania' },
] as const;

const DEPT_MAP = new Map(CONSTRUCTION_DEPARTMENTS.map((d) => [d.id, d]));
const SUB_MAP = new Map(STARTER_SUBCATEGORIES.map((s) => [s.id, s]));

export function getDepartmentById(id: string | undefined | null): ConstructionDepartmentDef {
  if (id && DEPT_MAP.has(id)) return DEPT_MAP.get(id)!;
  return DEPT_MAP.get('99')!;
}

export function getSubcategoryById(id: string | undefined | null): ConstructionSubcategoryDef {
  if (id && SUB_MAP.has(id)) return SUB_MAP.get(id)!;
  return SUB_MAP.get('99.02')!;
}

export function isValidSubcategoryId(id: string | undefined | null): boolean {
  return Boolean(id && SUB_MAP.has(id));
}

export function getDepartmentIdFromCategory(categoryId: string | undefined | null): string {
  if (!categoryId) return '99';
  const sub = SUB_MAP.get(categoryId);
  if (sub) return sub.departmentId;
  const prefix = categoryId.split('.')[0];
  if (DEPT_MAP.has(prefix)) return prefix;
  return '99';
}

export function getSubcategoriesForDepartment(departmentId: string): ConstructionSubcategoryDef[] {
  return STARTER_SUBCATEGORIES.filter((s) => s.departmentId === departmentId);
}

export function formatCategoryName(categoryId: string | undefined | null): string {
  const sub = getSubcategoryById(categoryId);
  return sub.name;
}

export function formatCategoryFullLabel(categoryId: string | undefined | null): string {
  const trimmed = String(categoryId ?? '').trim();
  if (trimmed) {
    const wholeDept = CONSTRUCTION_DEPARTMENTS.find((d) => d.id === trimmed);
    if (wholeDept) {
      return `Cały dział: ${wholeDept.id} ${wholeDept.name}`;
    }
  }
  const sub = getSubcategoryById(trimmed);
  const dept = getDepartmentById(sub.departmentId);
  return `${dept.shortName} › ${sub.name}`;
}

export function formatCategoryLabelsDeduplicated(ids: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const id of ids) {
    const label = formatCategoryFullLabel(id);
    if (!seen.has(label)) {
      seen.add(label);
      out.push(label);
    }
  }
  return out;
}

export function buildCategoryCatalogPrompt(): string {
  return CONSTRUCTION_DEPARTMENTS.map((dept) => {
    const subs = getSubcategoriesForDepartment(dept.id)
      .map((s) => `  - ${s.id} ${s.name}`)
      .join('\n');
    return `${dept.id} ${dept.name}:\n${subs}`;
  }).join('\n');
}

export function normalizePolishText(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ł/g, 'l')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function normalizeProductKey(productName: string): string {
  return normalizePolishText(productName);
}

export function buildProductMemoryKeys(input: {
  supplierNip?: string;
  code?: string;
  productName: string;
}): string[] {
  const keys: string[] = [];
  const nip = (input.supplierNip || '').replace(/\D/g, '');
  const code = (input.code || '').trim().toLowerCase();
  const normName = normalizeProductKey(input.productName || '');

  if (nip && code) keys.push(`nip_code::${nip}::${code}`);
  if (nip && normName) keys.push(`nip_name::${nip}::${normName}`);
  if (normName) keys.push(`name::${normName}`);
  return keys;
}

/**
 * Layer 1 (0 PLN AI): O(1) dictionary lookup against previously classified/confirmed items.
 */
export function findInProductCategoryMemory(
  input: { supplierNip?: string; code?: string; productName: string },
  memory: ProductCategoryMemoryEntry[]
): LineItemCategoryAssignment | null {
  if (!memory || memory.length === 0) return null;
  const candidateKeys = buildProductMemoryKeys(input);
  if (candidateKeys.length === 0) return null;

  const byKey = new Map<string, ProductCategoryMemoryEntry>();
  const byNormName = new Map<string, ProductCategoryMemoryEntry>();
  for (const entry of memory) {
    byKey.set(entry.key, entry);
    if (entry.normalizedName) {
      byNormName.set(entry.normalizedName, entry);
    }
  }

  for (const k of candidateKeys) {
    const hit = byKey.get(k);
    if (hit && isValidSubcategoryId(hit.categoryId)) {
      return {
        categoryId: hit.categoryId,
        departmentId: getDepartmentIdFromCategory(hit.categoryId),
        itemType: hit.itemType,
        usageTag: hit.usageTag,
        confidence: 1.0,
        source: 'CATALOG_EXACT',
      };
    }
  }

  const normName = normalizeProductKey(input.productName);
  const nameHit = normName ? byNormName.get(normName) : undefined;
  if (nameHit && isValidSubcategoryId(nameHit.categoryId)) {
    return {
      categoryId: nameHit.categoryId,
      departmentId: getDepartmentIdFromCategory(nameHit.categoryId),
      itemType: nameHit.itemType,
      usageTag: nameHit.usageTag,
      confidence: 0.96,
      source: 'CATALOG_EXACT',
    };
  }

  return null;
}

/**
 * Fast, high-precision deterministic fallback rules for crystal-clear construction items
 * (runs with 0 PLN AI before embeddings / Flash-Lite and ensures offline tests stay deterministic).
 */
export function tryDeterministicConstructionCategory(
  productName: string
): LineItemCategoryAssignment | null {
  const norm = normalizePolishText(productName);
  if (!norm) return null;

  // Dual-use classic: Chlorek magnezu (concrete winter additive vs de-icing)
  if (norm.includes('chlorek magnezu') || norm.includes('chlorku magnezu')) {
    return {
      categoryId: '02.05',
      departmentId: '02',
      itemType: 'TOWAR',
      usageTag: 'domieszka do betonu / zimowe',
      alternativeCategoryId: '90.05',
      confidence: 0.92,
      source: 'DETERMINISTIC_RULE',
    };
  }

  // Trash / rubble / styrofoam bags
  if (
    /\b(worek|worki|workow)\b/.test(norm) &&
    /(smiec|gruz|styropian|odpad|ldpe|foliow|czarn|mocn)/.test(norm)
  ) {
    return {
      categoryId: '90.05',
      departmentId: '90',
      itemType: 'TOWAR',
      usageTag: 'porządkowe / pakowanie',
      confidence: 0.96,
      source: 'DETERMINISTIC_RULE',
    };
  }

  // Transport & delivery services
  if (/\b(transport|dostawa|rozladunek|hds|kurier|przesylka|usluga transport)\b/.test(norm)) {
    return {
      categoryId: '99.01',
      departmentId: '99',
      itemType: 'TRANSPORT',
      confidence: 0.95,
      source: 'DETERMINISTIC_RULE',
    };
  }

  // Generic labor / services
  if (/\b(usluga|robocizna|montaz|wykonanie|serwis|przeglad)\b/.test(norm)) {
    return {
      categoryId: '99.01',
      departmentId: '99',
      itemType: 'USLUGA',
      confidence: 0.9,
      source: 'DETERMINISTIC_RULE',
    };
  }

  // Fasteners, screws, dowels, anchors -> 90.06
  if (
    /\b(wkret|wkrety|kolek|kolki|kotwa|kotwy|sruba|sruby|gwozdz|gwozdzie|nakretka|podkladka|trytytka)\b/.test(
      norm
    ) &&
    !norm.includes('do styropianu') &&
    !norm.includes('do gk')
  ) {
    return {
      categoryId: '90.06',
      departmentId: '90',
      itemType: 'TOWAR',
      confidence: 0.91,
      source: 'DETERMINISTIC_RULE',
    };
  }

  // Cement & lime -> 02.01
  if (/\b(cement|wapno|cem i|cem ii)\b/.test(norm)) {
    return {
      categoryId: '02.01',
      departmentId: '02',
      itemType: 'TOWAR',
      confidence: 0.95,
      source: 'DETERMINISTIC_RULE',
    };
  }

  // Styrofoam / XPS / wool -> 06.01
  if (/\b(styropian|styrodur|xps|eps 70|eps 80|eps 100|welna mineralna|welna skalna)\b/.test(norm)) {
    return {
      categoryId: '06.01',
      departmentId: '06',
      itemType: 'TOWAR',
      confidence: 0.94,
      source: 'DETERMINISTIC_RULE',
    };
  }

  // Silicone / PU foam -> 06.05
  if (/\b(piana montazowa|pianka montazowa|piana pur|silikon|akryl|uszczelniacz)\b/.test(norm)) {
    return {
      categoryId: '06.05',
      departmentId: '06',
      itemType: 'TOWAR',
      confidence: 0.92,
      source: 'DETERMINISTIC_RULE',
    };
  }

  return null;
}

export function createFallbackReviewAssignment(itemType: ItemKind = 'TOWAR'): LineItemCategoryAssignment {
  return {
    categoryId: '99.02',
    departmentId: '99',
    itemType,
    confidence: 0,
    source: 'FALLBACK_REVIEW',
  };
}

/**
 * Deterministic person identity comparison for multi-user approval workflow.
 */
function normalizePersonIdentity(value: string | undefined | null): string {
  if (!value) return '';
  return normalizePolishText(value);
}

export function isOperatorSiteManager(
  operator: OperatorProfile | undefined | null,
  site: ConstructionSite | undefined | null
): boolean {
  if (!operator || !site) return false;
  if (operator.email && site.managerEmail) {
    if (operator.email.trim().toLowerCase() === site.managerEmail.trim().toLowerCase()) {
      return true;
    }
  }
  const opName = normalizePersonIdentity(operator.name);
  const mgrName = normalizePersonIdentity(site.managerName);
  if (!opName || !mgrName) return false;
  return opName === mgrName;
}

/**
 * Pure deterministic document approval workflow engine (0 PLN AI).
 * Rule:
 *  - If the person uploading the document IS the assigned manager of that construction site
 *    -> status = PODPISANY_AUTOMATYCZNIE (signed immediately by that manager).
 *  - Otherwise (another manager, office, procurement, boss, or no manager assigned yet)
 *    -> status = OCZEKUJE_NA_PODPIS.
 */
export interface ExplicitSignatureDecisionInput {
  mode: 'SEND_TO_MANAGER' | 'NOT_REQUIRED' | 'PAPER_SIGNED';
  reason?: string;
  actorUid?: string;
  actorName: string;
  actorRole?: string;
  paperSignerName?: string;
}

export function evaluateApprovalWorkflow(input: {
  operator?: OperatorProfile | null;
  assignedSite?: ConstructionSite | null;
  timestampIso?: string;
  templateSignaturePolicy?: TemplateSignaturePolicy | null;
  canDecideManagerSignature?: boolean;
  explicitDecision?: ExplicitSignatureDecisionInput | null;
  isDriverUpload?: boolean;
}): DocumentApprovalWorkflow {
  const czasIso = input.timestampIso ?? new Date().toISOString();
  const operator: OperatorProfile = input.operator ?? {
    id: 'op_default',
    name: 'Biuro / Operator',
    role: 'BIURO',
  };
  const site = input.assignedSite ?? null;

  const wprowadzil = {
    osoba: operator.name,
    rola: operator.role,
    ...(operator.email ? { email: operator.email } : {}),
    czasIso,
  };

  // 1. Site manager uploading for their own site -> auto-signed (unchanged)
  if (site && (site.managerName || site.managerEmail) && isOperatorSiteManager(operator, site)) {
    return {
      status: 'PODPISANY_AUTOMATYCZNIE',
      wprowadzil,
      przypisanyKierownikBudowy: site.managerName || site.managerEmail,
      podpisal: operator.name,
      podpisanoIso: czasIso,
      powodStatusu: `Wprowadzone bezpośrednio przez kierownika budowy (${site.managerName || operator.name}) — podpisano automatycznie.`,
    };
  }

  const assignedManagerLabel = site?.managerName || site?.managerEmail || undefined;

  // 2. Driver / non-manager field upload ALWAYS requires manager signature (template policy never bypasses)
  if (input.isDriverUpload || operator.role === 'PRACOWNIK' || operator.role === 'KIEROWNIK') {
    return {
      status: 'OCZEKUJE_NA_PODPIS',
      wprowadzil,
      ...(assignedManagerLabel ? { przypisanyKierownikBudowy: assignedManagerLabel } : {}),
      powodStatusu: !site
        ? 'Dokument nie jest jeszcze przypisany do budowy — wymaga podpisu kierownika.'
        : !assignedManagerLabel
          ? `Budowa „${site.name}” nie ma przypisanego kierownika — dokument oczekuje na podpis.`
          : `Wprowadził(a) ${operator.name} (${operator.role}) — oczekuje na podpis kierownika budowy: ${assignedManagerLabel}.`,
    };
  }

  // 3. Explicit manual decision by authorized Biuro / Zaopatrzenie operator
  if (input.explicitDecision) {
    const dec = input.explicitDecision;
    const decyzjaPrzez = {
      ...(dec.actorUid ? { uid: dec.actorUid } : {}),
      osoba: dec.actorName,
      ...(dec.actorRole ? { rola: dec.actorRole } : {}),
      czasIso,
    };
    if (dec.mode === 'NOT_REQUIRED') {
      const reason = dec.reason?.trim() || 'Decyzja Biura — nie wymaga podpisu kierownika';
      return {
        status: 'NIE_WYMAGA_PODPISU',
        wprowadzil,
        ...(assignedManagerLabel ? { przypisanyKierownikBudowy: assignedManagerLabel } : {}),
        zrodloDecyzji: 'BIURO_MANUAL',
        powodBrakuWymogu: reason,
        decyzjaPrzez,
        powodStatusu: `Nie wymaga podpisu kierownika — ${reason} (${dec.actorName}).`,
      };
    }
    if (dec.mode === 'PAPER_SIGNED') {
      const signer = dec.paperSignerName?.trim() || assignedManagerLabel || dec.actorName;
      return {
        status: 'PODPISANY_RECZNIE',
        wprowadzil,
        ...(assignedManagerLabel ? { przypisanyKierownikBudowy: assignedManagerLabel } : {}),
        podpisal: signer,
        podpisanoIso: czasIso,
        podpisNaPapierzePotwierdzony: true,
        zrodloDecyzji: 'PAPER_CONFIRMED',
        decyzjaPrzez,
        powodStatusu: `Podpis kierownika na papierze potwierdzony przez ${dec.actorName}.`,
      };
    }
    return {
      status: 'OCZEKUJE_NA_PODPIS',
      wprowadzil,
      ...(assignedManagerLabel ? { przypisanyKierownikBudowy: assignedManagerLabel } : {}),
      zrodloDecyzji: 'BIURO_MANUAL',
      decyzjaPrzez,
      powodStatusu: assignedManagerLabel
        ? `Wysłano do podpisu kierownika budowy (${assignedManagerLabel}) przez ${dec.actorName}.`
        : `Wysłano do podpisu kierownika przez ${dec.actorName}.`,
    };
  }

  // 4. Template policy (applies to non-driver uploads)
  const tplPolicy = input.templateSignaturePolicy;
  if (tplPolicy) {
    const decyzjaPrzez = {
      uid: tplPolicy.decidedByUid,
      osoba: tplPolicy.decidedByName,
      czasIso: tplPolicy.decidedAtIso,
    };
    if (tplPolicy.managerSignature === 'NOT_REQUIRED') {
      const reason = tplPolicy.reason?.trim() || 'Reguła z szablonu dostawcy';
      return {
        status: 'NIE_WYMAGA_PODPISU',
        wprowadzil,
        ...(assignedManagerLabel ? { przypisanyKierownikBudowy: assignedManagerLabel } : {}),
        zrodloDecyzji: 'TEMPLATE_POLICY',
        powodBrakuWymogu: reason,
        decyzjaPrzez,
        powodStatusu: `Nie wymaga podpisu kierownika (z szablonu: ${tplPolicy.decidedByName}) — ${reason}.`,
      };
    }
    return {
      status: 'OCZEKUJE_NA_PODPIS',
      wprowadzil,
      ...(assignedManagerLabel ? { przypisanyKierownikBudowy: assignedManagerLabel } : {}),
      zrodloDecyzji: 'TEMPLATE_POLICY',
      decyzjaPrzez,
      powodStatusu: assignedManagerLabel
        ? `Wymaga podpisu kierownika (z szablonu: ${tplPolicy.decidedByName}) — oczekuje na: ${assignedManagerLabel}.`
        : `Wymaga podpisu kierownika (z szablonu: ${tplPolicy.decidedByName}).`,
    };
  }

  // 5. Authorized Biuro/Zaopatrzenie uploading a document whose template has no policy yet
  if (input.canDecideManagerSignature === true) {
    return {
      status: 'DO_DECYZJI_BIURA',
      wprowadzil,
      ...(assignedManagerLabel ? { przypisanyKierownikBudowy: assignedManagerLabel } : {}),
      powodStatusu:
        'Oczekuje na decyzję Biura: wyślij do podpisu kierownika, podpis na papierze lub nie wymaga podpisu.',
    };
  }

  // 6. Default backward-compatible fallback
  if (!site) {
    return {
      status: 'OCZEKUJE_NA_PODPIS',
      wprowadzil,
      powodStatusu: 'Dokument nie jest jeszcze przypisany do budowy — wymaga podpisu kierownika.',
    };
  }

  if (!site.managerName && !site.managerEmail) {
    return {
      status: 'OCZEKUJE_NA_PODPIS',
      wprowadzil,
      powodStatusu: `Budowa „${site.name}” nie ma przypisanego kierownika — dokument oczekuje na podpis.`,
    };
  }

  return {
    status: 'OCZEKUJE_NA_PODPIS',
    wprowadzil,
    przypisanyKierownikBudowy: site.managerName || site.managerEmail,
    powodStatusu: `Wprowadził(a) ${operator.name} (${operator.role}) — oczekuje na podpis kierownika budowy: ${site.managerName || site.managerEmail}.`,
  };
}

function extractProductNameFromRow(row: IncomingDocumentLineRow): string {
  const dict = { ...(row.zWydruku ?? {}), ...(row.wirtualneWyliczone ?? {}) };
  for (const [k, v] of Object.entries(dict)) {
    if (typeof v !== 'string' || !v.trim()) continue;
    const low = normalizePolishText(k);
    if (
      low === 'productname' ||
      low.includes('nazwa') ||
      low.includes('towar') ||
      low.includes('uslug') ||
      low.includes('asortyment') ||
      low === 'opis'
    ) {
      return v.trim();
    }
  }
  return `Pozycja #${row.lp}`;
}

/**
 * 0-PLN deterministic enforcement of Boss's natural-language purchase rules for a site.
 * Smart narrowing:
 *  - If a rule defines BOTH `targetCategoryIds` AND `keywords`, a line item must match the
 *    category (or parent department) AND contain at least one keyword — OR match a very specific
 *    keyword even if the item landed in `99.02` review queue. That prevents banning "worki"
 *    in 90.05 from falsely alerting on "folia" in 90.05!
 *  - If a rule defines ONLY `targetCategoryIds`, any item in those categories triggers it.
 *  - If a rule defines ONLY `keywords`, any matching product name triggers it.
 */
export function evaluateSitePurchaseRules(
  rows: IncomingDocumentLineRow[],
  assignedSite?: ConstructionSite | null
): {
  rowsWithAlerts: IncomingDocumentLineRow[];
  auditSummary: SiteRuleAuditSummary;
} {
  const activeRules = (assignedSite?.purchaseRules ?? []).filter((r) => r.active);
  if (activeRules.length === 0) {
    const cleanRows = rows.map((r) => {
      if (!r.alertyZasad || r.alertyZasad.length === 0) return r;
      const { alertyZasad: _omit, ...rest } = r;
      return rest;
    });
    return {
      rowsWithAlerts: cleanRows,
      auditSummary: {
        maNaruszenia: false,
        liczbaOstrzezen: 0,
        liczbaBlokad: 0,
        naruszenia: [],
      },
    };
  }

  const allViolations: SiteRuleViolation[] = [];

  const rowsWithAlerts = rows.map((row) => {
    const productName = extractProductNameFromRow(row);
    const normProduct = normalizePolishText(productName);
    const catId = row.klasyfikacja?.categoryId ?? '99.02';
    const deptId = row.klasyfikacja?.departmentId ?? getDepartmentIdFromCategory(catId);
    const rowViolations: SiteRuleViolation[] = [];

    for (const rule of activeRules) {
      const targetCats = (rule.targetCategoryIds ?? []).map((c) => c.trim()).filter(Boolean);
      const normKeywords = (rule.keywords ?? [])
        .map((kw) => normalizePolishText(kw))
        .filter((kw) => kw.length >= 2);

      const categoryMatches =
        targetCats.length > 0 &&
        targetCats.some((tc) => tc === catId || tc === deptId);
      const keywordMatches =
        normKeywords.length > 0 &&
        normKeywords.some((kw) => normProduct.includes(kw));

      let matchedBy: SiteRuleViolation['matchedBy'] | null = null;
      if (targetCats.length > 0 && normKeywords.length > 0) {
        if (categoryMatches && keywordMatches) {
          matchedBy = 'CATEGORY_AND_KEYWORD';
        } else if (keywordMatches && (catId === '99.02' || !row.klasyfikacja)) {
          // Catch forbidden items even before full classification
          matchedBy = 'KEYWORD';
        }
      } else if (targetCats.length > 0) {
        if (categoryMatches) matchedBy = 'CATEGORY';
      } else if (normKeywords.length > 0) {
        if (keywordMatches) matchedBy = 'KEYWORD';
      }

      if (matchedBy) {
        const violation: SiteRuleViolation = {
          ruleId: rule.id,
          lineLp: row.lp,
          productName,
          categoryId: catId,
          severity: rule.severity,
          reason: rule.reason || rule.naturalText,
          naturalRuleText: rule.naturalText,
          matchedBy,
        };
        rowViolations.push(violation);
        allViolations.push(violation);
      }
    }

    if (rowViolations.length > 0) {
      return { ...row, alertyZasad: rowViolations };
    }
    const { alertyZasad: _omit, ...rest } = row;
    return rest;
  });

  const liczbaBlokad = allViolations.filter((v) => v.severity === 'BLOCK').length;
  const liczbaOstrzezen = allViolations.filter((v) => v.severity === 'WARNING').length;

  return {
    rowsWithAlerts,
    auditSummary: {
      maNaruszenia: allViolations.length > 0,
      liczbaOstrzezen,
      liczbaBlokad,
      naruszenia: allViolations,
    },
  };
}
