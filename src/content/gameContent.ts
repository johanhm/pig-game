import type { DialogueVoiceId, FarmCase, PlayerCharacter } from "../domain/model";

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

export const playerCharacters: PlayerCharacter[] = [
  {
    id: "johan",
    dialogueVoiceId: "johan",
    avatarStyle: "human",
    label: "Bonde",
    name: "Johan",
    title: "Bonde med termos och envishet",
    intro:
      "Johan läser leriga hovspår som andra läser kontaktannonser. Han tycker att en bra plan, varm kaffe och en stadig keps löser det mesta.",
    portrait: [
      "  ______  ",
      " / ____ \\ ",
      "| | [] | |",
      "| |____| |",
      "|  /__\\  |",
      " \\______/ ",
    ],
    sprite: [" /\\ ", "/[]\\", " || "],
    accent: "#b85c38",
    finaleLine:
      "Johan nickar som om han anat allt hela tiden, trots att tre toalettpaniker säger annat.",
  },
  {
    id: "jennie",
    dialogueVoiceId: "jennie",
    avatarStyle: "human",
    label: "Bondkvinna",
    name: "Jennie",
    title: "Bondkvinna med tempo och överblick",
    intro:
      "Jennie driver gården som ett projekt, ett väderkaos och en folkpark samtidigt. Hon litar på struktur, misstänksamhet och rejäla stövlar.",
    portrait: ["  .--.    ", " / __ \\   ", "| |  | |  ", "| |__| |  ", "|  __  |  ", " '--'--'  "],
    sprite: [" /##\\", "|_()|", " /  \\"],
    accent: "#8399b2",
    finaleLine:
      "Jennie skriver mentalt en processförbättring för framtida grisförsvinnanden innan hon ens hunnit borsta av stövlarna.",
  },
  {
    id: "hamna",
    dialogueVoiceId: "hamna",
    avatarStyle: "human",
    label: "Stjärnspanare",
    name: "Hamna",
    title: "Lång hjälte med blont svall och stjärnglans",
    intro:
      "Hamna spanar fram mönster innan spåren ens hunnit torka. Hon rör sig lång och lugn genom gårdarna, med blont hår, regnbågsögon och en stjärna mitt i pannan.",
    portrait: ["   .-*-.  ", "  / o o\\ ", " |   ^  |", " |  '-' |", " | |   | |", "  \\_===_/"],
    sprite: [" [*] ", " /|\\ ", " / \\ "],
    accent: "#5c7dff",
    finaleLine:
      "Hamna rättar till stjärnan i pannan, blinkar med regnbågsögonen och ser ut som om mysteriet mest varit ett snabbt uppvärmningsvarv.",
  },
  {
    id: "henny",
    dialogueVoiceId: "henny",
    avatarStyle: "hen",
    label: "Höna",
    name: "Henny",
    title: "Höna med pondus och lokalsinne",
    intro:
      "Henny känner varje frö, varje stövel och varje dålig ursäkt på tre kilometers håll. Hon kluckar som en gammal deckare och går rakt på sanningen.",
    portrait: [
      "   __     ",
      " _(o )>   ",
      " \\ <_. )  ",
      "  `---'   ",
      "  /   \\   ",
      " /_/ \\_\\  ",
    ],
    sprite: [" _( )>", " \\_/_ ", " / \\  "],
    accent: "#cc8b2f",
    finaleLine:
      "Henny sträcker på halsen som om hela mysteriet bara varit en lång uppvärmning inför kvällens fröbuffé.",
  },
  {
    id: "stella",
    dialogueVoiceId: "hamna",
    avatarStyle: "unicorn",
    label: "Enhorning",
    name: "Stella Stjarnhorn",
    title: "Enhorning med glittergalopp och spaningshorn",
    intro:
      "Stella Stjarnhorn laser glittriga spar med samma sjalvklarhet som andra laser vagskyltar. Hon stormar in med regnbagsman, lugn blick och ett horn som verkar peka ut mysterier av sig sjalvt.",
    portrait: [
      "   /\\_/\\\\ ",
      "  ( o.o )",
      "  /> ^ <\\",
      " /_/   \\_\\",
      "    ||    ",
      "   /__\\   ",
    ],
    sprite: [" /^\\\\ ", "(**)>", " / \\\\ "],
    accent: "#3aaeb5",
    finaleLine:
      "Stella Stjarnhorn skakar manen, later hornet glimma till och ser ut som om hela utredningen mest varit en elegant uppvarmningsgalopp.",
  },
  {
    id: "ture",
    dialogueVoiceId: "johan",
    avatarStyle: "trex",
    label: "T-rex",
    name: "Ture Rex",
    title: "T-rex med korta armar och enorm magkansla",
    intro:
      "Ture Rex tar stora steg, laser marken i ett enda blicksvep och bryr sig inte det minsta om att armarna ar korta nar resten av honom ar ren spansorkestyrka.",
    portrait: ["   __     ", "  / _)_   ", " / / / )  ", "( (_/ /   ", " \\___/    ", "  /_/     "],
    sprite: [" /^^ ", "(oo)", " /_> "],
    accent: "#6f9644",
    finaleLine:
      "Ture Rex stampar till nojt i marken, visar upp sitt tandiga leende och beter sig som om det varit fullkomligt rimligt att losa allt pa ren dinosauriemagkansla.",
  },
];

export const farmCases: FarmCase[] = [
  {
    id: "solglantan",
    name: "Solgläntans gård",
    tagline: "Blågula spår och misstänkt äppeldoft",
    intro:
      "På Solgläntan luktar det regn, kaffe och småskandal. Önki försvann precis efter eftermiddagsfikat, och någon har dragit en prasslig blågul bärkasse mot sluttningen bakom gården.",
    mapPosition: { x: 18, y: 18 },
    gradient: "linear-gradient(135deg, #f6d27d 0%, #f0a868 100%)",
    clues: [
      {
        id: "sol-blue-bag",
        title: "Blågul bärkasse",
        text: "En prasslig blågul kasse sitter fast i en spik nära slänten bakom husen.",
      },
      {
        id: "sol-echo",
        title: "Nöffeko",
        text: "Märta svär på att nöffet studsade från jordkällarens stenvägg, inte från stora lagården.",
      },
      {
        id: "sol-apple",
        title: "Äppelbit",
        text: "Ett halvtuggat äpple ligger i mossan vid en dörr som brukar hållas sval och mörk.",
      },
      {
        id: "sol-straw",
        title: "Ostörd halm",
        text: "All halm i röda lagården ligger prydligt kvar. Ingen gris har vält något där i dag.",
      },
    ],
    npcs: [
      {
        id: "marta",
        name: "Märta Mjölk",
        role: "Mjölkdrottning",
        introLines: [
          "Jag hörde ett bestämt nöff efter fikat.",
          "Ljudet studsade från jordkällaren, och där satt också en blågul kasse fast i vinden som om någon stylat ett brottsplatsfoto.",
        ],
        characterReplies: byCharacter(
          "Om något nöffar mellan kaffe och kvällsmjölk är det personligt.",
          "Bra. Eko är bättre än slarvigt vittnesmål.",
          "Kluck. Stenväggar ljuger mindre än människor i träskor.",
        ),
        repeatLine:
          "Märta pekar mot slänten igen och säger att ljud aldrig tar omvägen via stora lagården.",
        repeatReplies: byCharacter(
          "Jag tar genvägen dit innan kaffet hinner kallna.",
          "Noterat en gång till. Det här går in i protokollet.",
          "Bra. Jag gillar vittnen som håller tonen.",
        ),
        revealClueIds: ["sol-blue-bag", "sol-echo"],
      },
      {
        id: "rune",
        name: "Rune Räfsa",
        role: "Halmkritiker",
        introLines: [
          "Jag har just räfsat röda lagården så fint att man kunde hålla årsmöte i den.",
          "Om Önki varit där inne hade halmen sett ut som ett kommunalt krismöte.",
        ],
        characterReplies: byCharacter(
          "Det där är tyvärr exakt rätt mått på grisnärvaro.",
          "Perfekt. Då kan vi avskriva röra genom ordning.",
          "Kluck. En välkammad halm är starkt alibi.",
        ),
        repeatLine:
          "Rune suckar över att hans halmarbete äntligen uppskattas av någon och bekräftar att röda lagården är för prydlig.",
        repeatReplies: byCharacter(
          "Du får gärna fortsätta vara överdrivet noggrann.",
          "Det är första gången ordning känns dramatisk.",
          "Jag respekterar besatthet när den är användbar.",
        ),
        revealClueIds: ["sol-straw"],
      },
      {
        id: "kim",
        name: "Kim Kiosk",
        role: "Fikaförsäljare",
        introLines: [
          "Någon köpte två äpplen och en vegokorv från byggladans grillhörna och gick mot källaren.",
          "Jag säger inte att det var Önki, men den som gick därifrån hade samma fokus som en gris på semester.",
        ],
        characterReplies: byCharacter(
          "Äpple plus sval jordkällare. Det där börjar likna romantik.",
          "Bra. Matspår är mer pålitliga än magkänsla.",
          "Äpple är motiv. Jordkällare är tillfälle.",
        ),
        repeatLine:
          "Kim viftar med ett kvitto och säger att äppeldoften fortfarande driver ned mot källardörren.",
        repeatReplies: byCharacter(
          "Kvitton, kaffe och kaos. Nu känns det hemma.",
          "Då räcker det som bevis för ett snabbt beslut.",
          "Kvitto luktar nästan rättvisa.",
        ),
        revealClueIds: ["sol-apple"],
      },
    ],
    hideouts: [
      {
        id: "sol-red-barn",
        label: "Röda lagården",
        blurb: "Nymockad, välkammad och nästan provocerande prydlig.",
        successResponse: "",
        errorResponse:
          "Du öppnar dörren till perfekt krattad halm. Ingen gris, bara Runes självförtroende.",
        ascii: [" _____ ", "|_ _| |", "|_|_| |", "|_____|"],
      },
      {
        id: "sol-tool-shed",
        label: "Redskapsboden",
        blurb: "Luktar linolja, två gamla skämt och en skruv som aldrig hittas.",
        successResponse: "",
        errorResponse: "Boden svarar med en lös grep och ett dammigt nej. Önki är inte här.",
        ascii: [" ____ ", "|__ /", " |_ \\", "|___/"],
      },
      {
        id: "sol-cellar",
        label: "Äppelkällaren",
        blurb: "Sval sten, jordig luft och en misstänkt stark doft av äpple.",
        successResponse:
          "Bakom potatlådorna ligger Önki som en nöjd kulturkritiker med ett äppelskrutt i mungipan.",
        errorResponse: "",
        ascii: [" _____ ", "| ___|", "||_|| ", "|____|"],
      },
      {
        id: "sol-rain-shelter",
        label: "Regnskjulet",
        blurb: "Plåttak, gammal presenning och mycket tveksam stämning.",
        successResponse: "",
        errorResponse:
          "Här finns bara ett läckande plåttak och en stol som sett för mycket. Ingen Önki.",
        ascii: [" /\\/\\ ", "|    |", "|_[]_|", "  ||  "],
      },
    ],
    correctHideoutId: "sol-cellar",
    successText:
      "Önki hittas i äppelkällaren, omgiven av sval luft och ett självbelåtet lugn som bara riktigt välgömda grisar har.",
    toiletConfig: {
      title: "Akut bakom redskapsboden",
      intro:
        "Fel lagård. Kroppen svarar med en plötslig toalettpanik. Tryck snabbt på spolfjädern innan värdigheten lämnar Solgläntan.",
      buttonLabel: "Pumpa dasset",
      successText:
        "Du hinner precis rädda situationen och återvänder något lättare till mysteriet.",
      failureText:
        "Det blir en svajig upplevelse, men du stapplar ändå tillbaka till letandet med ny ödmjukhet.",
      targetTaps: 5,
      seconds: 7,
    },
  },
  {
    id: "kvallsviken",
    name: "Kvällsvikens gård",
    tagline: "Bryggprat, sillburkar och en lurig sidovik",
    intro:
      "Kvällsviken ligger där åkern nästan når havet. Önki försvann under en kväll med bryggdans, blåst och någon som lämnat sillspad på helt fel ställe.",
    mapPosition: { x: 46, y: 52 },
    gradient: "linear-gradient(135deg, #8fc9c6 0%, #f0c67d 100%)",
    clues: [
      {
        id: "kva-salt",
        title: "Saltstänk",
        text: "Det finns nytt saltstänk på dörren till den gamla båthallen.",
      },
      {
        id: "kva-sill",
        title: "Sillspår",
        text: "En öppnad sillburk står gömd bakom ett repnystan nära vattnet.",
      },
      {
        id: "kva-dance",
        title: "Dansgolvet tomt",
        text: "Dansladan var full av folk. Ingen såg Önki där, och golvet är för rent.",
      },
      {
        id: "kva-boot",
        title: "Våta stövelspår",
        text: "Stövlar gick mot båthallen men inte tillbaka. Någon stannade kvar där inne.",
      },
    ],
    npcs: [
      {
        id: "berta",
        name: "Berta Brygga",
        role: "Fiskrökare",
        introLines: [
          "Jag skulle precis röka makrill när jag såg våta stövelspår mot båthallen.",
          "Det luktade sillburk därifrån också, och Önki har aldrig sagt nej till gratis dramatik eller gratis sill.",
        ],
        characterReplies: byCharacter(
          "Det där är det mest belastande sillspåret jag hört.",
          "Bra. Våt riktning plus sill är faktiskt nästan excelvänligt.",
          "Kluck. Fisk, fukt och felaktiga beslut. Klassisk grislogik.",
        ),
        repeatLine:
          "Berta säger att stövelspåren fortfarande pekar envist mot båthallen som om de också vill bli lösta.",
        repeatReplies: byCharacter(
          "Då följer vi dem innan havet tar tillbaka bevisen.",
          "Rimligt. Spår med självrespekt ska man lyssna på.",
          "Jag uppskattar riktning med sälta.",
        ),
        revealClueIds: ["kva-salt", "kva-sill", "kva-boot"],
      },
      {
        id: "stig",
        name: "Stig Staket",
        role: "Dansvärd",
        introLines: [
          "Dansladan var så full att ingen gris hade kunnat smita in utan att få tre buggbud och en applåd.",
          "Golvet är dessutom rent. För rent. Önki lämnar alltid ett spår som ser ut som ett argument.",
        ],
        characterReplies: byCharacter(
          "Bra, då avskriver vi dans med gott samvete.",
          "Tack. Ett rent golv är ett rent alibi.",
          "Kluck. För rent är ibland lika misstänkt som för stökigt, men inte i kväll.",
        ),
        repeatLine:
          "Stig visar upp sitt nypolerade dansgolv igen och ser kränkt ut av tanken på grisfotspår.",
        repeatReplies: byCharacter(
          "Ingen fara. Jag skulle aldrig smutskasta buggen.",
          "Perfekt. Då går vi vidare med fötterna torra.",
          "Lugn, jag skyller på havet i stället.",
        ),
        revealClueIds: ["kva-dance"],
      },
      {
        id: "lollo",
        name: "Lollo Lanterna",
        role: "Bryggvakt",
        introLines: [
          "Jag såg något rosa smita in i båthallen precis när vinden vände.",
          "Sedan hördes ett nöjt nöff som om någon hittat privat sillbuffé mellan åror och flytvästar.",
        ],
        characterReplies: byCharacter(
          "Det där nöffet har havsluft på sig. Jag går dit.",
          "Rosa silhuett och matmotiv. Nu börjar det bli pinsamt tydligt.",
          "Åror, sill och ett gömställe med tak. Önki lever drömmen.",
        ),
        repeatLine:
          "Lollo rycker på axlarna och säger att det fortfarande kluckar misstänkt från båthallen.",
        repeatReplies: byCharacter(
          "Då kliver jag dit innan någon startar motorn.",
          "Bra. Ett kluck till och det räknas som erkännande.",
          "Kluck känner kluck.",
        ),
        revealClueIds: [],
      },
    ],
    hideouts: [
      {
        id: "kva-dance-barn",
        label: "Dansladan",
        blurb: "Nybonat golv, varm luft och noll utrymme för grissmyg.",
        successResponse: "",
        errorResponse:
          "Här finns bara doft av logdans och en stol som vickar i baktakt. Ingen Önki.",
        ascii: [" ______ ", "|_  _  |", " _| ||_|", "|______|"],
      },
      {
        id: "kva-boat-hall",
        label: "Båthallen",
        blurb: "Saltstänkta dörrar, rep, åror och tydliga sillvibbar.",
        successResponse:
          "Längst in mellan flytvästarna ligger Önki med sillburken som kvällens kronjuvel.",
        errorResponse: "",
        ascii: ["  /\\   ", " /__\\  ", "| [] | ", "|____| "],
      },
      {
        id: "kva-net-shed",
        label: "Nätskjulet",
        blurb: "Fullt av torra nät och en känsla av att inget kul händer här.",
        successResponse: "",
        errorResponse:
          "Nätskjulet innehåller bara trassel och en ensam stövel. Önki har bättre smak.",
        ascii: [" _____ ", "|  _  |", "| | | |", "|_|_|_|"],
      },
      {
        id: "kva-kelp-cellar",
        label: "Tångkällaren",
        blurb: "Svalt, mörkt och alldeles för mycket tång för att vara festligt.",
        successResponse: "",
        errorResponse: "Du möts av tång och stillhet. Inte ens en dramatisk svans syns till.",
        ascii: [" _____ ", "|_   _|", "  | |  ", "  |_|  "],
      },
    ],
    correctHideoutId: "kva-boat-hall",
    successText:
      "Önki hittas i båthallen, lycklig som en semesterfirare med fri tillgång till sill och vindskydd.",
    toiletConfig: {
      title: "Bryggtoalett i blåst",
      intro:
        "Fel val. Nu blir det akut spring till det lilla bryggdasset. Hamra på handtaget innan dörren blåser igen.",
      buttonLabel: "Håll i handtaget",
      successText: "Du vinner över blåsten, återfår värdigheten och kan fortsätta utredningen.",
      failureText:
        "Blåsten vinner på poäng, men mysteriet måste ändå vidare och du kommer tillbaka något sned i lugnet.",
      targetTaps: 6,
      seconds: 7,
    },
  },
  {
    id: "granbacka",
    name: "Granbacka gård",
    tagline: "Bastuånga, grantoppar och ett oerhört nöjt nöff",
    intro:
      "Granbacka ligger högt, granarna viskar och bastun går varm. Önki försvann precis innan kvällsbadet, och hela gården luktar rök, björkris och något märkligt triumferande.",
    mapPosition: { x: 77, y: 28 },
    gradient: "linear-gradient(135deg, #b8c77f 0%, #d97c5f 100%)",
    clues: [
      {
        id: "gra-steam",
        title: "Ångspår",
        text: "Små fuktiga avtryck leder till bastulagården och stannar där.",
      },
      {
        id: "gra-birch",
        title: "Björkris",
        text: "Ett färskt björkris har tuggats på med nästan filosofiskt lugn.",
      },
      {
        id: "gra-feed",
        title: "Orört foder",
        text: "Foderboden är för orörd. Önki har inte varit där i kväll.",
      },
      {
        id: "gra-lantern",
        title: "Varm lykta",
        text: "En lykta står tänd utanför bastulagården trots att ingen erkänner varför.",
      },
    ],
    npcs: [
      {
        id: "ulla",
        name: "Ulla Ugn",
        role: "Bastumästare",
        introLines: [
          "Jag såg små fuktiga avtryck rakt mot bastulagården.",
          "Någon har dessutom tuggat på mitt björkris med en koncentration som bara grisar och poeter har.",
        ],
        characterReplies: byCharacter(
          "Ånga och björkris. Önki har gått full semesteranläggning.",
          "Bra. Då letar vi där det är varmt och pinsamt tydligt.",
          "Kluck. Björkris är inte diskret som snacks räknat.",
        ),
        repeatLine:
          "Ulla suckar över sitt skadade björkris och säger att avtrycken fortfarande slutar vid bastulagården.",
        repeatReplies: byCharacter(
          "Då går jag raka vägen dit med respekt för hantverket.",
          "Det här är nästan en powerpoint nu.",
          "Björkriset vittnar med hela sin stam.",
        ),
        revealClueIds: ["gra-steam", "gra-birch"],
      },
      {
        id: "per",
        name: "Per Pall",
        role: "Foderförvaltare",
        introLines: [
          "Foderboden är helt orörd. Jag hade märkt minsta småätande, tro mig.",
          "När Önki är där brukar säckarna se ut som om de förlorat ett val.",
        ],
        characterReplies: byCharacter(
          "Skönt. Då slipper vi det mest dammiga alternativet.",
          "Tack. Orört foder är ett starkt nej.",
          "Kluck. Jag litar alltid lite på någon som övervakar säckar passionerat.",
        ),
        repeatLine: "Per klappar säckarna som gamla vänner och försäkrar att ingen gris rört dem.",
        repeatReplies: byCharacter(
          "Då får säckarna fortsätta leva lugnt.",
          "Perfekt. Ett snyggt alibi till.",
          "Bra. Säcksanning känns stabil.",
        ),
        revealClueIds: ["gra-feed"],
      },
      {
        id: "signe",
        name: "Signe Signal",
        role: "Lykttändare",
        introLines: [
          "Jag tände lyktan utanför bastulagården för att någon där inne skulle hitta lugnet.",
          "Sedan hörde jag ett nöff som lät så nöjt att jag nästan blev avundsjuk.",
        ],
        characterReplies: byCharacter(
          "En upplyst gris är fortfarande en eftersökt gris.",
          "Varm lykta, nöjt nöff. Vi är klara här.",
          "Kluck. Ingen tänder lykta åt ett tomt rum.",
        ),
        repeatLine:
          "Signe nickar mot den varma lyktan och säger att bastulagården fortfarande känns upptagen.",
        repeatReplies: byCharacter(
          "Då stör jag försiktigt.",
          "Bra. Då går vi på känsla och fakta samtidigt.",
          "Det här luktar seger och ånga.",
        ),
        revealClueIds: ["gra-lantern"],
      },
    ],
    hideouts: [
      {
        id: "gra-feed-barn",
        label: "Foderboden",
        blurb: "Dammig, stadig och helt utan spår av kvällens festligheter.",
        successResponse: "",
        errorResponse: "Foderboden svarar med säckar i givakt. Ingen gris har varit här.",
        ascii: [" _____ ", "| ___|", "|___ \\", "    |_|"],
      },
      {
        id: "gra-bastu-barn",
        label: "Bastulagården",
        blurb: "Varm ånga, björkdoft och ett väldigt självsäkert lugn.",
        successResponse:
          "Önki ligger i bastulagården som en spa-gäst på all inclusive, omgiven av björkris och total frid.",
        errorResponse: "",
        ascii: [" _____ ", "|_   _|", "  | |  ", " _| |_ "],
      },
      {
        id: "gra-log-stack",
        label: "Vedskjulet",
        blurb: "Staplad ved, kottar och en känsla av kall disciplin.",
        successResponse: "",
        errorResponse:
          "Vedskjulet innehåller bara torrt trä och tyst självrespekt. Inte en gris i sikte.",
        ascii: [" _____ ", "| | | |", "| | | |", "|_|_|_|"],
      },
      {
        id: "gra-hay-loft",
        label: "Höloftet",
        blurb: "Luftigt, dammigt och för högtidligt för Önki i kväll.",
        successResponse: "",
        errorResponse: "Höloftet knarrar tomt tillbaka. Önki har valt en mjukare lyx i kväll.",
        ascii: [" __ __ ", "|  V  |", "| | | |", "|_|_|_|"],
      },
    ],
    correctHideoutId: "gra-bastu-barn",
    successText:
      "Du hittar Önki i bastulagården, glänsande nöjd och helt övertygad om att detta var en rimlig kvällsaktivitet.",
    toiletConfig: {
      title: "Panik vid grantoppen",
      intro:
        "Fel val. Bastukväll plus stress blir en dålig kombination. Tryck snabbt för att hålla ordning på den lilla utedörren innan allt spårar ur.",
      buttonLabel: "Håll emot dörren",
      successText: "Du vinner över både stress och gångjärn och kan återvända som om inget hänt.",
      failureText:
        "Det blir en skakig episod, men du samlar ihop dig och marscherar tillbaka till Granbacka.",
      targetTaps: 7,
      seconds: 8,
    },
  },
];
