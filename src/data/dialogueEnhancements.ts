import type {
  DialogueFollowUpOption,
  DialogueVoiceId,
} from "../game/types";

interface NpcDialogueEnhancement {
  portraitImage: string;
  followUpTopics: DialogueFollowUpOption[];
}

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
        "Fraga om noffet",
        byCharacter(
          "Hur saker ar du pa att noffet kom fran kallaren?",
          "Om vi ska vara precisa: vad i ljudet fick dig att peka ut kallaren?",
          "Kluck. Vad i ekot sa kallare och inte lada?",
        ),
        [
          "Sten tar ljud rakare an folk tror. Det studsade fran kallaren, inte fran ladan.",
          "Nar ljudet kommer fran ladan blir det mjukare och bredare. Det har slog tillbaka kort och hart.",
        ],
      ),
      followUp(
        "marta-bag",
        "Fraga om pasen",
        byCharacter(
          "Den blagula pasen, satt den som om nagon tappat den eller dragit den dit?",
          "Hur sag pasens lage ut nar du forst fick syn pa den?",
          "Kluck. Hade vinden satt pasen dar, eller en stressad hand?",
        ),
        [
          "Den satt hogt och snett, som om nagot fastnat i farten. Jag tror inte nagon hangde upp den med flit.",
          "Vinden lag pa upp fran slanten. Det far mig att tro att pasen kom underifran, inte fran gardsplanen.",
        ],
      ),
      followUp(
        "marta-timing",
        "Fraga om tiden",
        byCharacter(
          "Hur sag det ut pa garden precis efter fikat?",
          "Jag vill ha tidslinjen stram. Vad hande direkt efter kaffet?",
          "Kluck. Vem hann rora sig innan folk reste pa sig fran fikat?",
        ),
        [
          "Det var lugnt i nagra minuter. Folk stod kvar med kopparna och ingen sprang mellan byggnaderna da.",
          "Det betyder att den som rorde sig mot kallaren gjorde det precis innan garden vaknade till igen.",
        ],
      ),
    ],
  },
  rune: {
    portraitImage: "/portraits/rune-rafsa.png",
    followUpTopics: [
      followUp(
        "rune-straw",
        "Fraga om halmen",
        byCharacter(
          "Du verkar kunna lasa halm. Vad ar det du inte ser i ladan?",
          "Vad i ordningen gor att du avskriver ladan sa snabbt?",
          "Kluck. Hur ser halm ut nar en gris faktiskt varit dar inne?",
        ),
        [
          "Nar Onki har varit framme far man skjutna kanter, nedtrampade gangar och en tydlig mittpunkt dar hon statt still.",
          "Har ligger allt kvar i svep och lager. Det ar efter arbetet, inte efter en gris.",
        ],
      ),
      followUp(
        "rune-footfalls",
        "Fraga om vilka som gick forbi",
        byCharacter(
          "Sag du nagon ta vagen forbi ladan mot slanten?",
          "Vilka rorelser pa garden stack ut for dig i eftermiddag?",
          "Kluck. Vem var narmast ladan utan att ga in i den?",
        ),
        [
          "Jag sag folk korsa gardsplanen, men ingen gick in i ladan efter att jag rakat klart.",
          "Det mesta av stegen drog snarare nedat garden an upp mot mitt hall.",
        ],
      ),
      followUp(
        "rune-barn",
        "Fraga om ladan",
        byCharacter(
          "Horde du nagot fran roda ladan efter att du gjort klart dar inne?",
          "Var ladan oppen, stangd eller orord under kvallen?",
          "Kluck. Gav ladan ifran sig ett enda tecken pa liv efterat?",
        ),
        [
          "Dorren stod som jag lamnade den och inget skiftade dar inne efterat.",
          "Hade nagon gatt in dar med en gris hade jag sett det pa golvet direkt.",
        ],
      ),
    ],
  },
  kim: {
    portraitImage: "/portraits/kim-kiosk.png",
    followUpTopics: [
      followUp(
        "kim-apples",
        "Fraga om applekopet",
        byCharacter(
          "Minns du vem som kopte applena?",
          "Hur saker ar du pa kopet, och vad var det som fastnade?",
          "Kluck. Var det manniskan eller aptiten du la marke till?",
        ),
        [
          "Jag fick aldrig ett ansikte, men tempot var tydligt. Det var nagon som ville darifran snabbt men inte tankte efter.",
          "Tva applen och nagot varmt brukar betyda att nagon planerar att stanna undan ett tag.",
        ],
      ),
      followUp(
        "kim-smell",
        "Fraga om doften",
        byCharacter(
          "Var ligger appledoften som starkast om man gar efter nasan?",
          "Om vi skulle folja doft i stallet for fotsteg, vart leder den?",
          "Kluck. Vilken plats luktar mest som ett grisval?",
        ),
        [
          "Ned mot kallardorren. Luften blir sval dar, och doften ligger kvar langre an pa oppen gard.",
          "Vid grillhornan blandas allt ihop, men nere vid sten och jord blir applet tydligt igen.",
        ],
      ),
      followUp(
        "kim-route",
        "Fraga om vagen",
        byCharacter(
          "Vilken vag tog personen bort fran grillhornan?",
          "Jag vill ha rorelsen tydlig. Vilken riktning forsvann den i?",
          "Kluck. Rak vag, slingrig vag eller vag vald av nagon som inte vill bli sedd?",
        ),
        [
          "Inte over mitten av garden. Mer langs kanten, som om man ville undvika folk och blickar.",
          "Det stammer med nagon som siktade mot den svalare delen av garden och inte ville fastna i prat.",
        ],
      ),
    ],
  },
  berta: {
    portraitImage: "/portraits/berta-brygga.png",
    followUpTopics: [
      followUp(
        "berta-boots",
        "Fraga om stovelsparen",
        byCharacter(
          "Vad sag du i stovelsparen som gjorde att du reagerade?",
          "Var det riktning, djup eller tempo i sparen som stack ut?",
          "Kluck. Vad gor de dar stovlarna mer skyldiga an vanliga stovelspar?",
        ),
        [
          "De gick med tyngd mot bathallen och stannade upp nar underlaget blev torrare.",
          "Det fanns ingen tydlig retur. Antingen stannade nagon dar eller sa tog de sig ut pa ett helt annat satt.",
        ],
      ),
      followUp(
        "berta-sill",
        "Fraga om silldoften",
        byCharacter(
          "Varifran kom silldoften starkast?",
          "Om vi separerar roklukt fran sill, vad blir kvar?",
          "Kluck. Vilken lukt var faktiskt ny och inte bara gammal brygga?",
        ),
        [
          "Fran insidan av bathallen, inte fran rokplatsen. Den doften var nyoppnad och klar.",
          "Det ar skillnad pa gammal kustlukt och nagon som just stallt fram nagot at en hungrig gris.",
        ],
      ),
      followUp(
        "berta-water",
        "Fraga om vattnet",
        byCharacter(
          "Hur pamverkade vinden och vattnet sparen den kvallen?",
          "Kan bryggan ha tvattat bort nagot viktigt, eller ar hallen fortfarande det starkaste sparet?",
          "Kluck. Hjalpte havet nagon att dolja sig, eller bara pekade det ut hallen tydligare?",
        ),
        [
          "Vattnet tog det yttersta pa plankorna, men inte det som gick in mot dorren.",
          "Just darfor litar jag mer pa sparen in mot hallen an pa det som lag narmast kanten.",
        ],
      ),
    ],
  },
  stig: {
    portraitImage: "/portraits/stig-staket.png",
    followUpTopics: [
      followUp(
        "stig-floor",
        "Fraga om dansgolvet",
        byCharacter(
          "Vad ar det med dansgolvet som gor dig sa saker pa att Onki inte var dar?",
          "Vilka marken hade du forvantat dig om en gris tagit sig in pa golvet?",
          "Kluck. Vad saknas pa golvet som borde ha funnits efter en gris?",
        ),
        [
          "Fukt, strimmor, nagon liten halkning i hornet. Ett dansgolv sparar allt nar folk springer pa det.",
          "Har ar ytan jamn. For jamn. Det betyder att inget ovantat drog igenom ladan under kvallen.",
        ],
      ),
      followUp(
        "stig-crowd",
        "Fraga om folkrorelsen",
        byCharacter(
          "Sag du om nagon lamnade dansen for att ga mot bryggorna?",
          "Vem brot monsteret i ladan och gick ivag ensam?",
          "Kluck. Nar vek folk bort fran musiken och mot morkret?",
        ),
        [
          "Det var mest par och sma grupper. Den tydliga ensamrorelsen gick snarare mot vattnet an mot parkeringen.",
          "Det gjorde att jag borjade halla ett oga pa bryggsidan, inte pa ladan.",
        ],
      ),
      followUp(
        "stig-timing",
        "Fraga om slutet pa kvallen",
        byCharacter(
          "Nar blev ladan tillrackligt tom for att nagon skulle kunna smita obemarkt?",
          "Jag behover en tidpunkt. Nar lattade trycket inne i ladan?",
          "Kluck. Vid vilken minut slutade alla se allt samtidigt?",
        ),
        [
          "Forst sent. Under den tidigare delen av kvallen hade ingen kunnat leda in en gris utan att det blivit ett litet spektakel.",
          "Det gor ladan svar att tro pa som forsta gomstalle, aven om folk garna gillar att skylla pa den.",
        ],
      ),
    ],
  },
  lollo: {
    portraitImage: "/portraits/lollo-lanterna.png",
    followUpTopics: [
      followUp(
        "lollo-pink",
        "Fraga om den rosa skuggan",
        byCharacter(
          "Vad fick dig att tanka att det faktiskt var Onki du sag?",
          "Var det storlek, rorelse eller silhuett som gjorde dig saker?",
          "Kluck. Var det en grisform eller bara en onskan i skymningen?",
        ),
        [
          "Det var laget pa kroppen. Lagt, snabbt och med den dar korta tvekan innan man tar skydd.",
          "Jag ser folk pa bryggan hela tiden. Det dar rorde sig som ett djur som visste exakt vart det ville.",
        ],
      ),
      followUp(
        "lollo-sound",
        "Fraga om noffet",
        byCharacter(
          "Hur lat noffet du horde fran hallen?",
          "Om du skulle beskriva ljudet tekniskt, vad sa det dig?",
          "Kluck. Var det ett stressat ljud eller ett nojt ljud?",
        ),
        [
          "Nojt, kort och utan panik. Mer som nagon som hittat ro och mat pa samma plats.",
          "Det var darfor jag inte trodde pa bryggan eller dansen efter det. Ljudet kom fran ett skyddat rum.",
        ],
      ),
      followUp(
        "lollo-wind",
        "Fraga om vinden",
        byCharacter(
          "Pamverkade vinden vad du kunde se och hora?",
          "Hur mycket kan vinden ha stort eller forstarkt det du uppfattade?",
          "Kluck. Hjalpte vinden sanningen fram eller gomde den sig i bruset?",
        ),
        [
          "Vinden tog bort det svaga, men inte det tydliga. Det som blev kvar var riktningen mot hallen.",
          "Nar ett ljud och en rorelse overlever den vinden brukar jag lita pa dem.",
        ],
      ),
    ],
  },
  ulla: {
    portraitImage: "/portraits/ulla-ugn.png",
    followUpTopics: [
      followUp(
        "ulla-steam",
        "Fraga om angsparen",
        byCharacter(
          "Hur laste du de fuktiga sparen mot bastulagarden?",
          "Vad i avtrycken gjorde att du ansag dem nya?",
          "Kluck. Vad sa fukten dig som torr mark inte kunde saga?",
        ),
        [
          "Kanten pa sparen var fortfarande blank. Det betyder att de lagts sent och att varmen fortfarande jobbade i marken.",
          "De tog inte omvagar heller. Det var en rak, medveten rorelse mot bastun.",
        ],
      ),
      followUp(
        "ulla-birch",
        "Fraga om bjorkriset",
        byCharacter(
          "Vad sag du pa bjorkriset som kandes viktigt?",
          "Varfor tycker du att det tuggade riset betyder mer an ett vanligt misstag?",
          "Kluck. Ar det dar slarv, hunger eller ren njutning?",
        ),
        [
          "Det var inte sonderrivet. Det var bearbetat i samma hojd, som av nagon som stod kvar och tog sig tid.",
          "Det ar precis det som gor bastulagarden sannolik. Dar finns varme nog for att droja kvar.",
        ],
      ),
      followUp(
        "ulla-bastu",
        "Fraga om bastulagarden",
        byCharacter(
          "Varfor passar bastulagarden sa bra som gomstalle just ikvall?",
          "Vad med platsen gor att du tror att Onki stannade just dar?",
          "Kluck. Om du var en bekvam gris, varfor hade du valt bastun?",
        ),
        [
          "Den ar varm, skymd och luktar vant. Ett djur som vill komma undan valjer ofta trygghet over avstand.",
          "Och eftersom lyktan var tand utanfor fick platsen dessutom en tydlig ingang att sikta pa.",
        ],
      ),
    ],
  },
  per: {
    portraitImage: "/portraits/per-pall.png",
    followUpTopics: [
      followUp(
        "per-feed",
        "Fraga om foderboden",
        byCharacter(
          "Vad ar det som gor dig sa saker pa att Onki inte varit i foderboden?",
          "Vilka tecken hade du letat efter i fodret om platsen varit aktuell?",
          "Kluck. Hur ser en foderbod ut efter ett hembesok av en gris?",
        ),
        [
          "Sackarna hade varit rubbade, dammet brutet och luckorna snett lagda. Inget av det syns har.",
          "Det ar en ren miljo, och Onki ar inte djuret som lamnar en ren miljo efter sig nar det finns mat i narheten.",
        ],
      ),
      followUp(
        "per-routine",
        "Fraga om vanorna",
        byCharacter(
          "Nar Onki far valja fritt, drar hon mot foder eller varme?",
          "Jag behover vanebilden. Vad brukar hon prioritera nar hon smiter undan?",
          "Kluck. Ar hon en matgris eller en mysgris nar ingen ser?",
        ),
        [
          "Nar det ar kallare eller fuktigt valjer hon hellre en lugn varm plats an mer foder.",
          "Det ar darfor jag inte tycker att foderboden passar ikvall, trots att det ar den enklaste gissningen.",
        ],
      ),
      followUp(
        "per-passage",
        "Fraga om vilka som gick forbi",
        byCharacter(
          "Sag du nagon passera mellan foderboden och bastun?",
          "Vilka rorelser runt magasinen la du marke till?",
          "Kluck. Vem tog vagen forbi dina sackar och vidare mot varmen?",
        ),
        [
          "Jag sag mer aktivitet mot nedre garden an runt fodret. Det var som att folk holl sig borta fran den torra sidan.",
          "Det starker bilden av att kvallens rorelse gick mot bastun och lyktan, inte mot magasinen.",
        ],
      ),
    ],
  },
  signe: {
    portraitImage: "/portraits/signe-signal.png",
    followUpTopics: [
      followUp(
        "signe-lantern",
        "Fraga om lyktan",
        byCharacter(
          "Varfor tandes lyktan just utanfor bastulagarden?",
          "Jag vill forsta syftet. Vad behovde lyktan gora dar just da?",
          "Kluck. Tandes den for folk, for vana eller for nagon dar inne?",
        ),
        [
          "Jag tandde den for att nagon som redan sokt sig dit skulle kunna hitta lugnet helt fram.",
          "Det var inte ett allmant ljus for garden. Det var ett riktat ljus mot en plats som redan kandes upptagen.",
        ],
      ),
      followUp(
        "signe-sound",
        "Fraga om noffet",
        byCharacter(
          "Vad var det i noffet som gjorde dig sa saker pa att platsen var upptagen?",
          "Om du delar upp ljudet: vad sa ton och langd dig?",
          "Kluck. Var det ett lyckligt noff eller ett varningsnoff?",
        ),
        [
          "Det var varmt i tonen, nastan avrundat. Inte ett ljud av stress utan av nagon som redan landat.",
          "Det ar den sortens ljud man hor nar nagon hittat sin egen lilla vra och inte vill flytta pa sig.",
        ],
      ),
      followUp(
        "signe-company",
        "Fraga om andra personer",
        byCharacter(
          "Var det nagon annan i narheten av bastulagarden nar du tandde lyktan?",
          "Sag du fler an Onki-riktningen kring bastun under kvallen?",
          "Kluck. Delade nagon den platsen, eller var noffet ensamt?",
        ),
        [
          "Inte efter att jag tandt. Jag sag rorelse tidigare pa garden, men sjalva platsen blev stilla efter det.",
          "Just den stillheten gjorde mig saker. Nar allt annat ror sig och ett hus blir tyst, da finns nagon dar inne.",
        ],
      ),
    ],
  },
};
