import type {
  DialogueFollowUpOption,
  DialogueVoiceId,
  NpcDialogueEnhancement,
} from "../domain/model";

function byCharacter(
  johan: string,
  jennie: string,
  henny: string,
  hamna = jennie,
): Record<DialogueVoiceId, string> {
  return {
    johan,
    jennie,
    hamna,
    henny,
  };
}

function followUp(
  id: string,
  label: string,
  characterQuestions: Record<DialogueVoiceId, string>,
  npcLines: string[],
): DialogueFollowUpOption {
  return {
    id,
    label,
    characterQuestions,
    npcLines,
  };
}

export const npcDialogueEnhancements: Record<string, NpcDialogueEnhancement> = {
  marta: {
    portraitImage: "/portraits/marta-mjolk.png",
    followUpTopics: [
      followUp(
        "marta-noffet",
        "Fråga om nöffet",
        byCharacter(
          "Hur säker är du på att nöffet kom från källaren?",
          "Om vi ska vara precisa: vad i ljudet fick dig att peka ut källaren?",
          "Kluck. Vad i ekot sa källare och inte lada?",
        ),
        [
          "Sten tar ljud rakare än folk tror. Det studsade från källaren, inte från ladan.",
          "När ljudet kommer från ladan blir det mjukare och bredare. Det här slog tillbaka kort och hårt.",
        ],
      ),
      followUp(
        "marta-bag",
        "Fråga om påsen",
        byCharacter(
          "Den blågula påsen, satt den som om någon tappat den eller dragit den dit?",
          "Hur såg påsens läge ut när du först fick syn på den?",
          "Kluck. Hade vinden satt påsen där, eller en stressad hand?",
        ),
        [
          "Den satt högt och snett, som om något fastnat i farten. Jag tror inte någon hängde upp den med flit.",
          "Vinden låg på upp från slänten. Det får mig att tro att påsen kom underifrån, inte från gårdsplanen.",
        ],
      ),
      followUp(
        "marta-timing",
        "Fråga om tiden",
        byCharacter(
          "Hur såg det ut på gården precis efter fikat?",
          "Jag vill ha tidslinjen stram. Vad hände direkt efter kaffet?",
          "Kluck. Vem hann röra sig innan folk reste på sig från fikat?",
        ),
        [
          "Det var lugnt i några minuter. Folk stod kvar med kopparna och ingen sprang mellan byggnaderna då.",
          "Det betyder att den som rörde sig mot källaren gjorde det precis innan gården vaknade till igen.",
        ],
      ),
    ],
  },
  rune: {
    portraitImage: "/portraits/rune-rafsa.png",
    followUpTopics: [
      followUp(
        "rune-straw",
        "Fråga om halmen",
        byCharacter(
          "Du verkar kunna läsa halm. Vad är det du inte ser i ladan?",
          "Vad i ordningen gör att du avskriver ladan så snabbt?",
          "Kluck. Hur ser halm ut när en gris faktiskt varit där inne?",
        ),
        [
          "När Önki har varit framme får man skjutna kanter, nedtrampade gångar och en tydlig mittpunkt där hon stått still.",
          "Här ligger allt kvar i svep och lager. Det är efter arbetet, inte efter en gris.",
        ],
      ),
      followUp(
        "rune-footfalls",
        "Fråga om vilka som gick förbi",
        byCharacter(
          "Såg du någon ta vägen förbi ladan mot slänten?",
          "Vilka rörelser på gården stack ut för dig under eftermiddagen?",
          "Kluck. Vem var närmast ladan utan att gå in i den?",
        ),
        [
          "Jag såg folk korsa gårdsplanen, men ingen gick in i ladan efter att jag räfsat klart.",
          "Det mesta av stegen drog snarare nedåt gården än upp mot mitt håll.",
        ],
      ),
      followUp(
        "rune-barn",
        "Fråga om ladan",
        byCharacter(
          "Hörde du något från röda ladan efter att du gjort klart där inne?",
          "Var ladan öppen, stängd eller orörd under kvällen?",
          "Kluck. Gav ladan ifrån sig ett enda tecken på liv efteråt?",
        ),
        [
          "Dörren stod som jag lämnade den och inget skiftade där inne efteråt.",
          "Hade någon gått in där med en gris hade jag sett det på golvet direkt.",
        ],
      ),
    ],
  },
  kim: {
    portraitImage: "/portraits/kim-kiosk.png",
    followUpTopics: [
      followUp(
        "kim-apples",
        "Fråga om äppelköpet",
        byCharacter(
          "Minns du vem som köpte äpplena?",
          "Hur säker är du på köpet, och vad var det som fastnade?",
          "Kluck. Var det människan eller aptiten du lade märke till?",
        ),
        [
          "Jag fick aldrig ett ansikte, men tempot var tydligt. Det var någon som ville därifrån snabbt men inte tänkte efter.",
          "Två äpplen och något varmt brukar betyda att någon planerar att stanna undan ett tag.",
        ],
      ),
      followUp(
        "kim-smell",
        "Fråga om doften",
        byCharacter(
          "Var ligger äppeldoften starkast om man går efter näsan?",
          "Om vi skulle följa doft i stället för fotsteg, vart leder den?",
          "Kluck. Vilken plats luktar mest som ett grisval?",
        ),
        [
          "Ned mot källardörren. Luften blir sval där, och doften ligger kvar längre än ute på gården.",
          "Vid grillhörnan blandas allt ihop, men nere vid sten och jord blir äpplet tydligt igen.",
        ],
      ),
      followUp(
        "kim-route",
        "Fråga om vägen",
        byCharacter(
          "Vilken väg tog personen bort från grillhörnan?",
          "Jag vill ha rörelsen tydlig. Vilken riktning försvann den i?",
          "Kluck. Rak väg, slingrig väg eller väg vald av någon som inte vill bli sedd?",
        ),
        [
          "Inte över mitten av gården. Mer längs kanten, som om man ville undvika folk och blickar.",
          "Det stämmer med någon som siktade mot den svalare delen av gården och inte ville fastna i prat.",
        ],
      ),
    ],
  },
  berta: {
    portraitImage: "/portraits/berta-brygga.png",
    followUpTopics: [
      followUp(
        "berta-boots",
        "Fråga om stövelspåren",
        byCharacter(
          "Vad såg du i stövelspåren som gjorde att du reagerade?",
          "Var det riktningen, djupet eller tempot i spåren som stack ut?",
          "Kluck. Vad gör de där stövlarna mer skyldiga än vanliga stövelspår?",
        ),
        [
          "De gick med tyngd mot båthallen och stannade upp när underlaget blev torrare.",
          "Det fanns ingen tydlig retur. Antingen stannade någon där eller så tog de sig ut på ett helt annat sätt.",
        ],
      ),
      followUp(
        "berta-sill",
        "Fråga om silldoften",
        byCharacter(
          "Varifrån kom silldoften starkast?",
          "Om vi separerar röklukt från sill, vad blir kvar?",
          "Kluck. Vilken lukt var faktiskt ny och inte bara gammal brygga?",
        ),
        [
          "Från insidan av båthallen, inte från rökplatsen. Den doften var nyöppnad och klar.",
          "Det är skillnad på gammal kustlukt och någon som just ställt fram något åt en hungrig gris.",
        ],
      ),
      followUp(
        "berta-water",
        "Fråga om vattnet",
        byCharacter(
          "Hur påverkade vinden och vattnet spåren den kvällen?",
          "Kan bryggan ha tvättat bort något viktigt, eller är hallen fortfarande det starkaste spåret?",
          "Kluck. Hjälpte havet någon att dölja sig, eller pekade det bara ut hallen tydligare?",
        ),
        [
          "Vattnet tog det yttersta på plankorna, men inte det som gick in mot dörren.",
          "Just därför litar jag mer på spåren in mot hallen än på det som låg närmast kanten.",
        ],
      ),
    ],
  },
  stig: {
    portraitImage: "/portraits/stig-staket.png",
    followUpTopics: [
      followUp(
        "stig-floor",
        "Fråga om dansgolvet",
        byCharacter(
          "Vad är det med dansgolvet som gör dig så säker på att Önki inte var där?",
          "Vilka märken hade du förväntat dig om en gris tagit sig in på golvet?",
          "Kluck. Vad saknas på golvet som borde ha funnits efter en gris?",
        ),
        [
          "Fukt, strimmor, någon liten halkning i hörnet. Ett dansgolv sparar allt när folk springer på det.",
          "Här är ytan jämn. För jämn. Det betyder att inget oväntat drog igenom ladan under kvällen.",
        ],
      ),
      followUp(
        "stig-crowd",
        "Fråga om folkrörelsen",
        byCharacter(
          "Såg du om någon lämnade dansen för att gå mot bryggorna?",
          "Vem bröt mönstret i ladan och gick iväg ensam?",
          "Kluck. När vek folk bort från musiken och mot mörkret?",
        ),
        [
          "Det var mest par och små grupper. Den tydliga ensamrörelsen gick snarare mot vattnet än mot parkeringen.",
          "Det gjorde att jag började hålla ett öga på bryggsidan, inte på ladan.",
        ],
      ),
      followUp(
        "stig-timing",
        "Fråga om slutet på kvällen",
        byCharacter(
          "När blev ladan tillräckligt tom för att någon skulle kunna smita obemärkt?",
          "Jag behöver en tidpunkt. När lättade trycket inne i ladan?",
          "Kluck. Vid vilken minut slutade alla se allt samtidigt?",
        ),
        [
          "Först sent. Under den tidigare delen av kvällen hade ingen kunnat leda in en gris utan att det blivit ett litet spektakel.",
          "Det gör ladan svår att tro på som första gömställe, även om folk gärna gillar att skylla på den.",
        ],
      ),
    ],
  },
  lollo: {
    portraitImage: "/portraits/lollo-lanterna.png",
    followUpTopics: [
      followUp(
        "lollo-pink",
        "Fråga om den rosa skuggan",
        byCharacter(
          "Vad fick dig att tänka att det faktiskt var Önki du såg?",
          "Var det storlek, rörelse eller silhuett som gjorde dig säker?",
          "Kluck. Var det en grisform eller bara en önskan i skymningen?",
        ),
        [
          "Det var läget på kroppen. Lågt, snabbt och med den där korta tvekan innan man tar skydd.",
          "Jag ser folk på bryggan hela tiden. Det där rörde sig som ett djur som visste exakt vart det ville.",
        ],
      ),
      followUp(
        "lollo-sound",
        "Fråga om nöffet",
        byCharacter(
          "Hur lät nöffet du hörde från hallen?",
          "Om du skulle beskriva ljudet tekniskt, vad sa det dig?",
          "Kluck. Var det ett stressat ljud eller ett nöjt ljud?",
        ),
        [
          "Nöjt, kort och utan panik. Mer som någon som hittat ro och mat på samma plats.",
          "Det var därför jag inte trodde på bryggan eller dansen efter det. Ljudet kom från ett skyddat rum.",
        ],
      ),
      followUp(
        "lollo-wind",
        "Fråga om vinden",
        byCharacter(
          "Påverkade vinden vad du kunde se och höra?",
          "Hur mycket kan vinden ha stört eller förstärkt det du uppfattade?",
          "Kluck. Hjälpte vinden sanningen fram eller gömde den sig i bruset?",
        ),
        [
          "Vinden tog bort det svaga, men inte det tydliga. Det som blev kvar var riktningen mot hallen.",
          "När ett ljud och en rörelse överlever den vinden brukar jag lita på dem.",
        ],
      ),
    ],
  },
  ulla: {
    portraitImage: "/portraits/ulla-ugn.png",
    followUpTopics: [
      followUp(
        "ulla-steam",
        "Fråga om ångspåren",
        byCharacter(
          "Hur läste du de fuktiga spåren mot bastulagården?",
          "Vad i avtrycken gjorde att du ansåg dem nya?",
          "Kluck. Vad sa fukten dig som torr mark inte kunde säga?",
        ),
        [
          "Kanten på spåren var fortfarande blank. Det betyder att de lagts sent och att värmen fortfarande jobbade i marken.",
          "De tog inte omvägar heller. Det var en rak, medveten rörelse mot bastun.",
        ],
      ),
      followUp(
        "ulla-birch",
        "Fråga om björkriset",
        byCharacter(
          "Vad såg du på björkriset som kändes viktigt?",
          "Varför tycker du att det tuggade riset betyder mer än ett vanligt misstag?",
          "Kluck. Är det där slarv, hunger eller ren njutning?",
        ),
        [
          "Det var inte sönderrivet. Det var bearbetat i samma höjd, som av någon som stod kvar och tog sig tid.",
          "Det är precis det som gör bastulagården sannolik. Där finns värme nog för att dröja kvar.",
        ],
      ),
      followUp(
        "ulla-bastu",
        "Fråga om bastulagården",
        byCharacter(
          "Varför passar bastulagården så bra som gömställe just i kväll?",
          "Vad med platsen gör att du tror att Önki stannade just där?",
          "Kluck. Om du var en bekväm gris, varför hade du valt bastun?",
        ),
        [
          "Den är varm, skymd och luktar välbekant. Ett djur som vill komma undan väljer ofta trygghet över avstånd.",
          "Och eftersom lyktan var tänd utanför fick platsen dessutom en tydlig ingång att sikta på.",
        ],
      ),
    ],
  },
  per: {
    portraitImage: "/portraits/per-pall.png",
    followUpTopics: [
      followUp(
        "per-feed",
        "Fråga om foderboden",
        byCharacter(
          "Vad är det som gör dig så säker på att Önki inte varit i foderboden?",
          "Vilka tecken hade du letat efter i fodret om platsen varit aktuell?",
          "Kluck. Hur ser en foderbod ut efter ett hembesök av en gris?",
        ),
        [
          "Säckarna hade varit rubbade, dammet brutet och luckorna snett lagda. Inget av det syns här.",
          "Det är en ren miljö, och Önki är inte djuret som lämnar en ren miljö efter sig när det finns mat i närheten.",
        ],
      ),
      followUp(
        "per-routine",
        "Fråga om vanorna",
        byCharacter(
          "När Önki får välja fritt, drar hon mot foder eller värme?",
          "Jag behöver vanebilden. Vad brukar hon prioritera när hon smiter undan?",
          "Kluck. Är hon en matgris eller en mysgris när ingen ser?",
        ),
        [
          "När det är kallare eller fuktigt väljer hon hellre en lugn varm plats än mer foder.",
          "Det är därför jag inte tycker att foderboden passar i kväll, trots att det är den enklaste gissningen.",
        ],
      ),
      followUp(
        "per-passage",
        "Fråga om vilka som gick förbi",
        byCharacter(
          "Såg du någon passera mellan foderboden och bastun?",
          "Vilka rörelser runt magasinen la du märke till?",
          "Kluck. Vem tog vägen förbi dina säckar och vidare mot värmen?",
        ),
        [
          "Jag såg mer aktivitet mot nedre gården än runt fodret. Det var som att folk höll sig borta från den torra sidan.",
          "Det stärker bilden av att kvällens rörelse gick mot bastun och lyktan, inte mot magasinen.",
        ],
      ),
    ],
  },
  signe: {
    portraitImage: "/portraits/signe-signal.png",
    followUpTopics: [
      followUp(
        "signe-lantern",
        "Fråga om lyktan",
        byCharacter(
          "Varför tändes lyktan just utanför bastulagården?",
          "Jag vill förstå syftet. Vad behövde lyktan göra där just då?",
          "Kluck. Tändes den för folk, för vana eller för någon där inne?",
        ),
        [
          "Jag tände den för att någon som redan sökt sig dit skulle kunna hitta lugnet helt fram.",
          "Det var inte ett allmänt ljus för gården. Det var ett riktat ljus mot en plats som redan kändes upptagen.",
        ],
      ),
      followUp(
        "signe-sound",
        "Fråga om nöffet",
        byCharacter(
          "Vad var det i nöffet som gjorde dig så säker på att platsen var upptagen?",
          "Om du delar upp ljudet: vad sa ton och längd dig?",
          "Kluck. Var det ett lyckligt nöff eller ett varningsnöff?",
        ),
        [
          "Det var varmt i tonen, nästan avrundat. Inte ett ljud av stress utan av någon som redan landat.",
          "Det är den sortens ljud man hör när någon hittat sin egen lilla vrå och inte vill flytta på sig.",
        ],
      ),
      followUp(
        "signe-company",
        "Fråga om andra personer",
        byCharacter(
          "Var det någon annan i närheten av bastulagården när du tände lyktan?",
          "Såg du någon annan röra sig i riktning mot bastun under kvällen?",
          "Kluck. Delade någon den platsen, eller var nöffet ensamt?",
        ),
        [
          "Inte efter att jag tänt. Jag såg rörelse tidigare på gården, men själva platsen blev stilla efter det.",
          "Just den stillheten gjorde mig säker. När allt annat rör sig och ett hus blir tyst, då finns någon där inne.",
        ],
      ),
    ],
  },
};
