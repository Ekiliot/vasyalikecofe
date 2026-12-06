import type { Lang } from "./i18n";

// Popular names & diminutives used in Moldova (RU <-> RO natural equivalents)
const NAME_PAIRS: [string, string][] = [
  ["вася", "Vasia"],
  ["василий", "Vasile"],
  ["саша", "Sașa"],
  ["александр", "Alexandru"],
  ["александра", "Alexandra"],
  ["даша", "Dașa"],
  ["дарья", "Daria"],
  ["маша", "Mașa"],
  ["мария", "Maria"],
  ["катя", "Catia"],
  ["екатерина", "Ecaterina"],
  ["настя", "Nastia"],
  ["анастасия", "Anastasia"],
  ["аня", "Ania"],
  ["анна", "Ana"],
  ["таня", "Tania"],
  ["татьяна", "Tatiana"],
  ["света", "Sveta"],
  ["светлана", "Svetlana"],
  ["лена", "Lena"],
  ["елена", "Elena"],
  ["оля", "Olia"],
  ["ольга", "Olga"],
  ["юля", "Iulia"],
  ["юлия", "Iulia"],
  ["наташа", "Natașa"],
  ["наталья", "Natalia"],
  ["наталия", "Natalia"],
  ["ира", "Ira"],
  ["ирина", "Irina"],
  ["вика", "Vica"],
  ["виктория", "Victoria"],
  ["лера", "Lera"],
  ["валерия", "Valeria"],
  ["алина", "Alina"],
  ["кристина", "Cristina"],
  ["лиза", "Liza"],
  ["елизавета", "Elisaveta"],
  ["полина", "Polina"],
  ["софия", "Sofia"],
  ["соня", "Sonia"],
  ["диана", "Diana"],
  ["карина", "Carina"],
  ["марина", "Marina"],
  ["вера", "Vera"],
  ["надя", "Nadia"],
  ["надежда", "Nadejda"],
  ["люба", "Liuba"],
  ["любовь", "Liubovi"],
  ["люда", "Liuda"],
  ["людмила", "Ludmila"],
  ["галя", "Galia"],
  ["галина", "Galina"],
  ["оксана", "Oxana"],
  ["ксения", "Xenia"],
  ["ксюша", "Xiușa"],
  ["алиса", "Alisa"],
  ["ева", "Eva"],
  ["милана", "Milana"],
  ["кира", "Chira"],
  ["яна", "Iana"],
  ["инна", "Inna"],
  ["ина", "Ina"],
  ["вероника", "Veronica"],
  ["виорика", "Viorica"],
  ["лилия", "Lilia"],
  ["лиля", "Lilia"],
  ["доина", "Doina"],
  ["дойна", "Doina"],
  ["михаела", "Mihaela"],
  ["габриела", "Gabriela"],
  ["николета", "Nicoleta"],
  ["андрея", "Andreea"],
  ["даниела", "Daniela"],
  ["кэтэлина", "Cătălina"],
  ["корина", "Corina"],
  ["мариана", "Mariana"],
  ["валентина", "Valentina"],
  ["лариса", "Larisa"],
  ["тамара", "Tamara"],
  ["анжела", "Angela"],
  ["родица", "Rodica"],
  ["родика", "Rodica"],
  ["стела", "Stela"],
  ["дима", "Dima"],
  ["дмитрий", "Dumitru"],
  ["думитру", "Dumitru"],
  ["миша", "Mișa"],
  ["михаил", "Mihai"],
  ["михай", "Mihai"],
  ["женя", "Jenia"],
  ["евгений", "Eugeniu"],
  ["евгения", "Eugenia"],
  ["лёша", "Lioșa"],
  ["леша", "Lioșa"],
  ["алексей", "Alexei"],
  ["серёжа", "Serioja"],
  ["сережа", "Serioja"],
  ["сергей", "Sergiu"],
  ["андрей", "Andrei"],
  ["артём", "Artiom"],
  ["артем", "Artiom"],
  ["макс", "Max"],
  ["максим", "Maxim"],
  ["никита", "Nichita"],
  ["кирилл", "Chiril"],
  ["влад", "Vlad"],
  ["владислав", "Vladislav"],
  ["владимир", "Vladimir"],
  ["вова", "Vova"],
  ["денис", "Denis"],
  ["даня", "Dania"],
  ["даниил", "Daniel"],
  ["данил", "Danil"],
  ["даниел", "Daniel"],
  ["илья", "Ilie"],
  ["ион", "Ion"],
  ["ваня", "Vania"],
  ["иван", "Ivan"],
  ["коля", "Colia"],
  ["николай", "Nicolae"],
  ["костя", "Costea"],
  ["константин", "Constantin"],
  ["паша", "Pașa"],
  ["павел", "Pavel"],
  ["петя", "Petea"],
  ["пётр", "Petru"],
  ["петр", "Petru"],
  ["петру", "Petru"],
  ["юра", "Iura"],
  ["юрий", "Iurie"],
  ["витя", "Vitea"],
  ["виктор", "Victor"],
  ["рома", "Roma"],
  ["роман", "Roman"],
  ["егор", "Egor"],
  ["игорь", "Igor"],
  ["олег", "Oleg"],
  ["руслан", "Ruslan"],
  ["вадим", "Vadim"],
  ["артур", "Artur"],
  ["давид", "David"],
  ["марк", "Marc"],
  ["глеб", "Gleb"],
  ["тимур", "Timur"],
  ["богдан", "Bogdan"],
  ["стас", "Stas"],
  ["станислав", "Stanislav"],
  ["слава", "Slava"],
  ["вячеслав", "Veaceslav"],
  ["гена", "Ghena"],
  ["геннадий", "Ghenadie"],
  ["толя", "Tolea"],
  ["анатолий", "Anatolie"],
  ["виталий", "Vitalie"],
  ["виталик", "Vitalic"],
  ["валера", "Valera"],
  ["валерий", "Valeriu"],
  ["антон", "Anton"],
  ["валентин", "Valentin"],
  ["гриша", "Grișa"],
  ["григорий", "Grigore"],
  ["георгий", "Gheorghe"],
  ["георге", "Gheorghe"],
  ["степан", "Ștefan"],
  ["штефан", "Ștefan"],
  ["фёдор", "Fiodor"],
  ["федор", "Fiodor"],
  ["ярослав", "Iaroslav"],
  ["кэтэлин", "Cătălin"],
  ["кристи", "Cristi"],
  ["кристиан", "Cristian"],
  ["сорин", "Sorin"],
  ["тудор", "Tudor"],
  ["раду", "Radu"],
  ["драгош", "Dragoș"],
  ["рэзван", "Răzvan"],
  ["октавиан", "Octavian"],
  ["марин", "Marin"],
  ["санду", "Sandu"],
  ["нику", "Nicu"],
  ["дину", "Dinu"],
  ["габи", "Gabi"],
  ["марчел", "Marcel"],
  ["вику", "Vicu"],
];

const RU_TO_RO_MAP = new Map<string, string>();
const RO_TO_RU_MAP = new Map<string, string>();

for (const [ru, ro] of NAME_PAIRS) {
  RU_TO_RO_MAP.set(ru.toLowerCase(), ro);
  const roKey = ro.toLowerCase();
  if (!RO_TO_RU_MAP.has(roKey)) {
    RO_TO_RU_MAP.set(roKey, ru.charAt(0).toUpperCase() + ru.slice(1));
  }
  const roPlain = stripRoDiacritics(roKey);
  if (!RO_TO_RU_MAP.has(roPlain)) {
    RO_TO_RU_MAP.set(roPlain, ru.charAt(0).toUpperCase() + ru.slice(1));
  }
}

function stripRoDiacritics(s: string): string {
  return s
    .replace(/[șş]/g, "s")
    .replace(/[țţ]/g, "t")
    .replace(/[ăâ]/g, "a")
    .replace(/î/g, "i");
}

function hasCyrillic(s: string): boolean {
  return /[а-яёА-ЯЁ]/.test(s);
}

function hasLatin(s: string): boolean {
  return /[a-zA-ZăâîșțĂÂÎȘȚşţŞŢ]/.test(s);
}

function matchCase(source: string, target: string): string {
  if (!target) return target;
  if (source === source.toUpperCase() && source !== source.toLowerCase()) {
    return target.toUpperCase();
  }
  if (source[0] && source[0] === source[0].toUpperCase()) {
    return target.charAt(0).toUpperCase() + target.slice(1);
  }
  return target.toLowerCase();
}

const RU_VOWELS = new Set(["а", "е", "ё", "и", "о", "у", "ы", "э", "ю", "я"]);

function translitRuWordToRo(word: string): string {
  const lower = word.toLowerCase();
  const dict = RU_TO_RO_MAP.get(lower);
  if (dict) return matchCase(word, dict);

  let out = "";
  for (let i = 0; i < lower.length; i++) {
    const ch = lower[i];
    const next = lower[i + 1] || "";
    const prev = lower[i - 1] || "";

    switch (ch) {
      case "а":
        out += "a";
        break;
      case "б":
        out += "b";
        break;
      case "в":
        out += "v";
        break;
      case "г":
        out += next === "е" || next === "и" ? "gh" : "g";
        break;
      case "д":
        out += "d";
        break;
      case "е":
        out += "e";
        break;
      case "ё":
        out += "io";
        break;
      case "ж":
        out += "j";
        break;
      case "з":
        out += "z";
        break;
      case "и":
        out += "i";
        break;
      case "й":
        out += "i";
        break;
      case "к":
        out += next === "е" || next === "и" ? "ch" : "c";
        break;
      case "л":
        out += "l";
        break;
      case "м":
        out += "m";
        break;
      case "н":
        out += "n";
        break;
      case "о":
        out += "o";
        break;
      case "п":
        out += "p";
        break;
      case "р":
        out += "r";
        break;
      case "с":
        out += "s";
        break;
      case "т":
        out += "t";
        break;
      case "у":
        out += "u";
        break;
      case "ф":
        out += "f";
        break;
      case "х":
        out += "h";
        break;
      case "ц":
        out += "ț";
        break;
      case "ч":
        out += next === "е" || next === "и" ? "c" : "ci";
        break;
      case "ш":
        out += "ș";
        break;
      case "щ":
        out += "șc";
        break;
      case "ъ":
      case "ь":
        break;
      case "ы":
        out += "î";
        break;
      case "э":
        out += "e";
        break;
      case "ю":
        out += "iu";
        break;
      case "я":
        out +=
          i === 0 || RU_VOWELS.has(prev) || prev === "ь" || prev === "ъ"
            ? "ia"
            : "ia";
        break;
      default:
        out += ch;
    }
  }
  return matchCase(word, out);
}

function translitRoWordToRu(word: string): string {
  const lower = word.toLowerCase();
  const dict = RO_TO_RU_MAP.get(lower) || RO_TO_RU_MAP.get(stripRoDiacritics(lower));
  if (dict) return matchCase(word, dict);

  let out = "";
  let i = 0;
  while (i < lower.length) {
    const tri = lower.slice(i, i + 3);
    const di = lower.slice(i, i + 2);
    const ch = lower[i];

    if (tri === "che") {
      out += "ке";
      i += 3;
      continue;
    }
    if (tri === "chi") {
      out += "ки";
      i += 3;
      continue;
    }
    if (tri === "ghe") {
      out += "ге";
      i += 3;
      continue;
    }
    if (tri === "ghi") {
      out += "ги";
      i += 3;
      continue;
    }
    if (tri === "cea") {
      out += "ча";
      i += 3;
      continue;
    }
    if (tri === "cio") {
      out += "чо";
      i += 3;
      continue;
    }
    if (tri === "ciu") {
      out += "чу";
      i += 3;
      continue;
    }
    if (tri === "gea") {
      out += "джа";
      i += 3;
      continue;
    }
    if (tri === "gio") {
      out += "джо";
      i += 3;
      continue;
    }
    if (tri === "giu") {
      out += "джу";
      i += 3;
      continue;
    }

    if (di === "ce") {
      out += "че";
      i += 2;
      continue;
    }
    if (di === "ci") {
      out += "чи";
      i += 2;
      continue;
    }
    if (di === "ge") {
      out += "дже";
      i += 2;
      continue;
    }
    if (di === "gi") {
      out += "джи";
      i += 2;
      continue;
    }
    if (di === "sh") {
      out += "ш";
      i += 2;
      continue;
    }
    if (di === "zh") {
      out += "ж";
      i += 2;
      continue;
    }
    if (di === "ts") {
      out += "ц";
      i += 2;
      continue;
    }
    if (di === "ia") {
      out += "я";
      i += 2;
      continue;
    }
    if (di === "iu") {
      out += "ю";
      i += 2;
      continue;
    }
    if (di === "ea") {
      out += "я";
      i += 2;
      continue;
    }

    switch (ch) {
      case "a":
        out += "а";
        break;
      case "ă":
        out += "э";
        break;
      case "â":
      case "î":
        out += "ы";
        break;
      case "b":
        out += "б";
        break;
      case "c":
      case "k":
      case "q":
        out += "к";
        break;
      case "d":
        out += "д";
        break;
      case "e":
        out += "е";
        break;
      case "f":
        out += "ф";
        break;
      case "g":
        out += "г";
        break;
      case "h":
        out += "х";
        break;
      case "i":
        out += i === lower.length - 1 && i > 0 && /[аеоуыэяю]/i.test(out[out.length - 1] || "")
          ? "й"
          : "и";
        break;
      case "j":
        out += "ж";
        break;
      case "l":
        out += "л";
        break;
      case "m":
        out += "м";
        break;
      case "n":
        out += "н";
        break;
      case "o":
        out += "о";
        break;
      case "p":
        out += "п";
        break;
      case "r":
        out += "р";
        break;
      case "s":
        out += "с";
        break;
      case "ș":
      case "ş":
        out += "ш";
        break;
      case "t":
        out += "т";
        break;
      case "ț":
      case "ţ":
        out += "ц";
        break;
      case "u":
        out += "у";
        break;
      case "v":
      case "w":
        out += "в";
        break;
      case "x":
        out += "кс";
        break;
      case "y":
        out += "и";
        break;
      case "z":
        out += "з";
        break;
      default:
        out += ch;
    }
    i += 1;
  }

  return matchCase(word, out);
}

/**
 * Automatically localizes a barista name into the active UI language (RU <-> RO).
 */
export function localizeName(name: string, lang: Lang): string {
  if (!name || name === "—") return name;
  return name.replace(/[а-яёА-ЯЁa-zA-ZăâîșțĂÂÎȘȚşţŞŢ]+/g, (word) => {
    if (lang === "ro") {
      return hasCyrillic(word) ? translitRuWordToRo(word) : word;
    }
    return hasLatin(word) ? translitRoWordToRu(word) : word;
  });
}
