"use client";

import { createContext, useContext, useEffect, useState } from "react";

export type Lang = "ru" | "ro";

export interface Dict {
  sub: string;
  likeAria: string;
  tabs: {
    calc: string;
    menu: string;
    shifts: string;
    transfers: string;
  };
  calc: {
    modeWriteOff: string;
    modeMix: string;
    mixByHalva: string;
    mixByTotal: string;
    mixHalvaInputLabel: string;
    mixTotalInputLabel: string;
    mixOutTotal: string;
    mixWithBottle: (w: string) => string;
    mixTakeHalva: string;
    mixPourWater: string;
    mixAddSyrup: string;
    mixCumulTitle: string;
    mixCumulHalva: string;
    mixCumulWater: string;
    mixCumulSyrup: string;
    mixCumulTo: (w: string) => string;
    presetStd: string;
    presetBottle1: string;
    presetBottle2: string;
    grossLabel: string;
    net: string;
    preps: string;
    halvaOut: string;
    syrupOut: string;
    unitG: string;
    writeOff: string;
    writtenOff: string;
    lessThanTare: string;
    notMultiple: (unit: string, whole: number) => string;
    historyTitle: string;
    tabHistory: string;
    tabNorms: string;
    tabWhy: string;
    todayLabel: string;
    partBatchLabel: string;
    partHalva: string;
    partWater: string;
    partSyrup: string;
    noWriteOffNote: string;
    historyToday: (h: string, s: string) => string;
    historyCount: (n: number) => string;
    historyEmptyShort: string;
    historyEmptyHint: string;
    historyClear: string;
    halvaOf: string;
    syrupOf: string;
    prepsShort: string;
    normsTitle: string;
    normsSummary: (tare: string, halva: string, syrup: string) => string;
    tareLabel: string;
    unitLabel: string;
    halvaLabel: string;
    syrupLabel: string;
    resetNorms: string;
    whyTitle: string;
    whySummaryLive: (gross: string, net: string) => string;
    whySummaryExample: string;
    whyBatchTitle: string;
    whyHalvaRow: string;
    whyWaterRow: string;
    whySyrupRow: string;
    whyDividePrefix: string;
    whyDivideHalva: string;
    whyDivideAnd: string;
    whyDivideSyrup: string;
    whyDivideWater: string;
    whyYourCalc: (gross: string) => string;
    whyStepTare: (gross: string, tare: string) => string;
    whyStepNetSuffix: string;
    whyStepPreps: (net: string, unit: string) => string;
    whyStepHalva: (preps: string, h: string) => string;
    whyStepSyrup: (preps: string, s: string) => string;
    whyStepWaterPrefix: string;
    whyStepWaterSuffix: string;
    whyExampleTitle: string;
    whyExample1: string;
    whyExample2: string;
    whyExample3: string;
  };
  menu: {
    title: string;
    searchPlaceholder: string;
    methodLabel: string;
    empty: string;
    emptyFavs: string;
    filterAll: string;
    filterFavs: string;
    filterCoffee: string;
    filterTea: string;
    filterSpecial: string;
    favAria: string;
    ingCount: (n: number) => string;
  };
  shifts: {
    months: string[];
    monthsGen: string[];
    monthsShort: string[];
    wdShort: string[];
    wdMini: string[];
    prevMonth: string;
    nextMonth: string;
    currency: string;
    netIncome: string;
    monthIncome: string;
    pluralShifts: (n: number) => string;
    seniorShort: (n: number) => string;
    cashShort: string;
    detailsTitle: string;
    tabSummary: string;
    tabRates: string;
    detailsSummary: (tr: string, pct: number, tp: string, tax: string | null) => string;
    ratesRow: string;
    pctRow: string;
    tipsRow: string;
    taxRow: string;
    advanceRow: string;
    spotsRow: string;
    deductTax: string;
    regularShift: string;
    seniorShift: string;
    pctLabel: string;
    taxLabel: string;
    advanceLabel: string;
    onShift: string;
    dayOff: string;
    startShift: string;
    roleLabel: string;
    addTipsBtn: string;
    cashPlaceholder: string;
    tipsLabel: string;
    tipsPlaceholder: string;
    addCashAria: string;
    deleteAria: string;
    spotLabel: string;
    regularBtn: string;
    seniorBtn: string;
    peopleLabel: string;
    forShift: string;
    shiftMeta: (rate: string, pct: number, p: number, share: string, tips: string | null) => string;
    clearDay: string;
  };
  picker: {
    choose: string;
    title: string;
    reset: string;
    cancel: string;
    done: string;
    searchPlaceholder: string;
    clearSearch: string;
    none: string;
    empty: string;
  };
  transfers: {
    title: string;
    from: string;
    to: string;
    date: string;
    swapAria: string;
    catMilk: string;
    catBar: string;
    catCups: string;
    catFlavor: string;
    units: {
      pcs: string;
      l: string;
      kg: string;
      sleeve: string;
    };
    packNote950: string;
    itemPlaceholder: string;
    qtyPlaceholder: string;
    addAria: string;
    basketTitle: (n: number) => string;
    clearBasket: string;
    copy: string;
    copied: string;
    save: string;
    saved: string;
    historyTitle: string;
    historyCount: (n: number) => string;
    historyEmptyShort: string;
    historyEmptyHint: string;
    historyClear: string;
    copyPrefix: string;
  };
  footers: {
    calc: string;
    menu: string;
    shifts: string;
    transfers: string;
  };
}

const RU: Dict = {
  sub: "Васины рабочие плюшки",
  likeAria: "Лайк",
  tabs: {
    calc: "Калькулятор",
    menu: "Рецепты",
    shifts: "Смены",
    transfers: "Перемещения",
  },
  calc: {
    modeWriteOff: "Списание",
    modeMix: "Замес",
    mixByHalva: "От веса халвы",
    mixByTotal: "Нужный выход",
    mixHalvaInputLabel: "Сколько есть халвы",
    mixTotalInputLabel: "Сколько заготовки сделать",
    mixOutTotal: "Выход заготовки",
    mixWithBottle: (w) => `${w} г с бут.`,
    mixTakeHalva: "Взять халвы",
    mixPourWater: "Налить воды",
    mixAddSyrup: "Сироп солёная кар.",
    mixCumulTitle: "На весах в одну тару (без сброса):",
    mixCumulHalva: "Халва",
    mixCumulWater: "+ Вода",
    mixCumulSyrup: "+ Сироп",
    mixCumulTo: (w) => `до ${w} г`,
    presetStd: "станд.",
    presetBottle1: "1 бут.",
    presetBottle2: "2 бут.",
    grossLabel: "Вес бутылки с заготовкой",
    net: "Чистый вес",
    preps: "Заготовок",
    halvaOut: "Списать халву",
    syrupOut: "Списать сироп",
    unitG: "г",
    writeOff: "Списано",
    writtenOff: "✓ Списано",
    lessThanTare: "Вес меньше тары — проверьте число.",
    notMultiple: (unit, whole) =>
      `Чистый вес не кратен ${unit} г — расчёт пропорциональный. Целых заготовок: ${whole}.`,
    historyTitle: "История списаний",
    tabHistory: "История",
    tabNorms: "Нормы",
    tabWhy: "Почему так?",
    todayLabel: "За сегодня",
    partBatchLabel: "Партия 400 г (4 заготовки по 100 г)",
    partHalva: "Халва",
    partWater: "Вода",
    partSyrup: "Сироп",
    noWriteOffNote: "Вода не списывается",
    historyToday: (h, s) => `Сегодня: ${h} г халвы · ${s} г сиропа`,
    historyCount: (n) => `Всего записей: ${n}`,
    historyEmptyShort: "Пока нет записей",
    historyEmptyHint:
      "После взвешивания нажми «Списано» — запись сохранится здесь.",
    historyClear: "Очистить историю",
    halvaOf: "халвы",
    syrupOf: "сиропа",
    prepsShort: "заг.",
    normsTitle: "Нормы и тара",
    normsSummary: (tare, halva, syrup) =>
      `Тара ${tare} г. На заготовку: ${halva} г халвы и ${syrup} г сиропа.`,
    tareLabel: "Тара бутылки",
    unitLabel: "Вес одной заготовки",
    halvaLabel: "Халвы на 1 заготовку",
    syrupLabel: "Сиропа на 1 заготовку",
    resetNorms: "Вернуть стандартные нормы",
    whyTitle: "Почему такой вес?",
    whySummaryLive: (gross, net) =>
      `Разбор для ${gross} г (${net} г чистого веса)`,
    whySummaryExample: "Пример на стандартной партии 400 г",
    whyBatchTitle: "Стандартная партия (400 г = 4 заготовки по 100 г):",
    whyHalvaRow: "Халва (45%)",
    whyWaterRow: "Вода (45%, не списывается)",
    whySyrupRow: "Сироп «Солёная карамель» (10%)",
    whyDividePrefix: "Делим 400 г на 4 заготовки по 100 г → в каждой заготовке ",
    whyDivideHalva: "45 г халвы",
    whyDivideAnd: " и ",
    whyDivideSyrup: "10 г сиропа",
    whyDivideWater: " (остальные 45 г — вода).",
    whyYourCalc: (gross) => `Ваш расчёт для ${gross} г:`,
    whyStepTare: (gross, tare) => `Убираем тару бутылки: ${gross} − ${tare} = `,
    whyStepNetSuffix: " чистой заготовки.",
    whyStepPreps: (net, unit) => `Считаем заготовки: ${net} ÷ ${unit} = `,
    whyStepHalva: (preps, h) => `Халва: ${preps} × ${h} г = `,
    whyStepSyrup: (preps, s) => `Сироп: ${preps} × ${s} г = `,
    whyStepWaterPrefix: "Остальные ",
    whyStepWaterSuffix: " — вода, она не списывается.",
    whyExampleTitle: "Например, для полной партии 400 г (450 г с бутылкой):",
    whyExample1: "Убираем тару: 450 − 50 = 400 г чистой заготовки.",
    whyExample2: "Считаем заготовки: 400 ÷ 100 = 4 заготовки.",
    whyExample3:
      "Халва: 4 × 45 г = 180 г, сироп: 4 × 10 г = 40 г, а 180 г воды не списываются.",
  },
  menu: {
    title: "Сезонное меню",
    searchPlaceholder: "Поиск рецепта или ингредиента...",
    methodLabel: "Приготовление",
    empty: "Ничего не найдено",
    emptyFavs: "Пока нет избранных рецептов — нажми ★ на карточке",
    filterAll: "Все",
    filterFavs: "Избранные",
    filterCoffee: "Кофе",
    filterTea: "Чаи",
    filterSpecial: "Особые",
    favAria: "В избранное",
    ingCount: (n) => `${n} ингр.`,
  },
  shifts: {
    months: [
      "Январь",
      "Февраль",
      "Март",
      "Апрель",
      "Май",
      "Июнь",
      "Июль",
      "Август",
      "Сентябрь",
      "Октябрь",
      "Ноябрь",
      "Декабрь",
    ],
    monthsGen: [
      "января",
      "февраля",
      "марта",
      "апреля",
      "мая",
      "июня",
      "июля",
      "августа",
      "сентября",
      "октября",
      "ноября",
      "декабря",
    ],
    monthsShort: [
      "янв",
      "фев",
      "мар",
      "апр",
      "мая",
      "июн",
      "июл",
      "авг",
      "сен",
      "окт",
      "ноя",
      "дек",
    ],
    wdShort: ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"],
    wdMini: ["вс", "пн", "вт", "ср", "чт", "пт", "сб"],
    prevMonth: "Предыдущий месяц",
    nextMonth: "Следующий месяц",
    currency: "лей",
    netIncome: "На руки",
    monthIncome: "Доход за месяц",
    pluralShifts: (n) => {
      const m10 = n % 10;
      const m100 = n % 100;
      if (m10 === 1 && m100 !== 11) return `${n} смена`;
      if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return `${n} смены`;
      return `${n} смен`;
    },
    seniorShort: (n) => `(ст. ${n})`,
    cashShort: "Касса",
    detailsTitle: "Детали и ставки",
    tabSummary: "Расчёт",
    tabRates: "Тарифы",
    detailsSummary: (tr, pct, tp, tax) =>
      `Ставки ${tr} · ${pct}% — ${tp}${tax ? ` · Налог −${tax}` : ""}`,
    ratesRow: "Ставки за смены",
    pctRow: "Процент от кассы",
    tipsRow: "Чаевые",
    taxRow: "Налоги",
    advanceRow: "Аванс",
    spotsRow: "Точки",
    deductTax: "Вычитать налоги",
    regularShift: "Обычная смена",
    seniorShift: "Старший",
    pctLabel: "Процент от кассы",
    taxLabel: "Налоги за месяц",
    advanceLabel: "Аванс за месяц",
    onShift: "На смене",
    dayOff: "Выходной",
    startShift: "+ Открыть смену",
    roleLabel: "Роль",
    addTipsBtn: "+ Чаевые",
    cashPlaceholder: "Касса, лей",
    tipsLabel: "Чаевые",
    tipsPlaceholder: "Чаевые, лей",
    addCashAria: "Добавить кассу",
    deleteAria: "Удалить",
    spotLabel: "Точка",
    regularBtn: "Обычная",
    seniorBtn: "Старший",
    peopleLabel: "Людей",
    forShift: "За смену",
    shiftMeta: (rate, pct, p, share, tips) =>
      `Ставка ${rate} + ${pct}% на ${p} — ${share}${tips ? ` · чаевые ${tips}` : ""}`,
    clearDay: "Очистить день",
  },
  picker: {
    choose: "Выбрать точку",
    title: "Точка",
    reset: "Сбросить",
    cancel: "Отмена",
    done: "Готово",
    searchPlaceholder: "Поиск точки...",
    clearSearch: "Очистить поиск",
    none: "Не выбрана",
    empty: "Ничего не найдено",
  },
  transfers: {
    title: "Перемещение",
    from: "Откуда",
    to: "Куда",
    date: "Дата",
    swapAria: "Поменять местами",
    catMilk: "Молоко",
    catBar: "Кофе",
    catCups: "Стаканы",
    catFlavor: "Сиропы",
    units: {
      pcs: "шт",
      l: "л",
      kg: "кг",
      sleeve: "рукав",
    },
    packNote950: "1 уп. = 950 мл",
    itemPlaceholder: "Позиция (напр. Молоко)",
    qtyPlaceholder: "Кол-во",
    addAria: "Добавить позицию",
    basketTitle: (n) => `К отправке (${n})`,
    clearBasket: "Очистить",
    copy: "Скопировать",
    copied: "✓ Скопировано",
    save: "Сохранить",
    saved: "✓ Сохранено",
    historyTitle: "История перемещений",
    historyCount: (n) => `Записей: ${n}`,
    historyEmptyShort: "Пока нет перемещений",
    historyEmptyHint:
      "Выбери точки, добавь позиции и нажми «Сохранить» или «Скопировать».",
    historyClear: "Очистить историю",
    copyPrefix: "Перемещение",
  },
  footers: {
    calc: "Чтоб минусов не было опять, Васька",
    menu: "Учить надо было раньше",
    shifts: "Считаем свои миллионы",
    transfers: "Чтоб минусов не было опять, Васька",
  },
};

const RO: Dict = {
  sub: "Uneltele de lucru ale lui Vasia",
  likeAria: "Like",
  tabs: {
    calc: "Calculator",
    menu: "Rețete",
    shifts: "Ture",
    transfers: "Transferuri",
  },
  calc: {
    modeWriteOff: "Casare",
    modeMix: "Amestec",
    mixByHalva: "După halva",
    mixByTotal: "Cantitate finală",
    mixHalvaInputLabel: "Câtă halva ai",
    mixTotalInputLabel: "Câtă bază vrei să faci",
    mixOutTotal: "Cantitate bază",
    mixWithBottle: (w) => `${w} g cu sticlă`,
    mixTakeHalva: "Pune halva",
    mixPourWater: "Toarnă apă",
    mixAddSyrup: "Sirop caramel sărat",
    mixCumulTitle: "Pe cântar într-un vas (fără tară):",
    mixCumulHalva: "Halva",
    mixCumulWater: "+ Apă",
    mixCumulSyrup: "+ Sirop",
    mixCumulTo: (w) => `până la ${w} g`,
    presetStd: "stand.",
    presetBottle1: "1 st.",
    presetBottle2: "2 st.",
    grossLabel: "Greutatea sticlei cu bază",
    net: "Greutate netă",
    preps: "Porții bază",
    halvaOut: "De casat halva",
    syrupOut: "De casat sirop",
    unitG: "g",
    writeOff: "Casat",
    writtenOff: "✓ Casat",
    lessThanTare: "Greutatea e mai mică decât tara — verifică cifra.",
    notMultiple: (unit, whole) =>
      `Greutatea netă nu e multiplu de ${unit} g — calcul proporțional. Porții întregi: ${whole}.`,
    historyTitle: "Istoric casări",
    tabHistory: "Istoric",
    tabNorms: "Norme",
    tabWhy: "De ce așa?",
    todayLabel: "Azi casat",
    partBatchLabel: "Lot 400 g (4 porții a câte 100 g)",
    partHalva: "Halva",
    partWater: "Apă",
    partSyrup: "Sirop",
    noWriteOffNote: "Apa nu se casează",
    historyToday: (h, s) => `Azi: ${h} g halva · ${s} g sirop`,
    historyCount: (n) => `Total înregistrări: ${n}`,
    historyEmptyShort: "Încă nu sunt înregistrări",
    historyEmptyHint:
      "După cântărire apasă «Casat» — înregistrarea se salvează aici.",
    historyClear: "Șterge istoricul",
    halvaOf: "halva",
    syrupOf: "sirop",
    prepsShort: "porț.",
    normsTitle: "Norme și tară",
    normsSummary: (tare, halva, syrup) =>
      `Tară ${tare} g. Per porție: ${halva} g halva și ${syrup} g sirop.`,
    tareLabel: "Tara sticlei",
    unitLabel: "Greutatea unei porții",
    halvaLabel: "Halva per 1 porție",
    syrupLabel: "Sirop per 1 porție",
    resetNorms: "Resetează normele standard",
    whyTitle: "De ce această greutate?",
    whySummaryLive: (gross, net) => `Calcul pentru ${gross} g (${net} g net)`,
    whySummaryExample: "Exemplu pe lot standard de 400 g",
    whyBatchTitle: "Lot standard (400 g = 4 porții a câte 100 g):",
    whyHalvaRow: "Halva (45%)",
    whyWaterRow: "Apă (45%, nu se casează)",
    whySyrupRow: "Sirop «Caramel sărat» (10%)",
    whyDividePrefix: "Împărțim 400 g la 4 porții de 100 g → în fiecare porție ",
    whyDivideHalva: "45 g halva",
    whyDivideAnd: " și ",
    whyDivideSyrup: "10 g sirop",
    whyDivideWater: " (restul de 45 g e apă).",
    whyYourCalc: (gross) => `Calculul tău pentru ${gross} g:`,
    whyStepTare: (gross, tare) => `Scădem tara sticlei: ${gross} − ${tare} = `,
    whyStepNetSuffix: " bază netă.",
    whyStepPreps: (net, unit) => `Calculăm porțiile: ${net} ÷ ${unit} = `,
    whyStepHalva: (preps, h) => `Halva: ${preps} × ${h} g = `,
    whyStepSyrup: (preps, s) => `Sirop: ${preps} × ${s} g = `,
    whyStepWaterPrefix: "Restul de ",
    whyStepWaterSuffix: " — apă, nu se casează.",
    whyExampleTitle: "De exemplu, pentru un lot întreg de 400 g (450 g cu sticla):",
    whyExample1: "Scădem tara: 450 − 50 = 400 g bază netă.",
    whyExample2: "Calculăm porțiile: 400 ÷ 100 = 4 porții.",
    whyExample3:
      "Halva: 4 × 45 g = 180 g, sirop: 4 × 10 g = 40 g, iar 180 g apă nu se casează.",
  },
  menu: {
    title: "Meniu de sezon",
    searchPlaceholder: "Caută rețetă sau ingredient...",
    methodLabel: "Mod de preparare",
    empty: "Nimic găsit",
    emptyFavs: "Nu ai rețete favorite încă — apasă ★ pe card",
    filterAll: "Toate",
    filterFavs: "Favorite",
    filterCoffee: "Cafea",
    filterTea: "Ceai",
    filterSpecial: "Speciale",
    favAria: "La favorite",
    ingCount: (n) => `${n} ingr.`,
  },
  shifts: {
    months: [
      "Ianuarie",
      "Februarie",
      "Martie",
      "Aprilie",
      "Mai",
      "Iunie",
      "Iulie",
      "August",
      "Septembrie",
      "Octombrie",
      "Noiembrie",
      "Decembrie",
    ],
    monthsGen: [
      "ianuarie",
      "februarie",
      "martie",
      "aprilie",
      "mai",
      "iunie",
      "iulie",
      "august",
      "septembrie",
      "octombrie",
      "noiembrie",
      "decembrie",
    ],
    monthsShort: [
      "ian",
      "feb",
      "mar",
      "apr",
      "mai",
      "iun",
      "iul",
      "aug",
      "sep",
      "oct",
      "noi",
      "dec",
    ],
    wdShort: ["Lu", "Ma", "Mi", "Jo", "Vi", "Sâ", "Du"],
    wdMini: ["du", "lu", "ma", "mi", "jo", "vi", "sâ"],
    prevMonth: "Luna anterioară",
    nextMonth: "Luna următoare",
    currency: "lei",
    netIncome: "În mână",
    monthIncome: "Venit lunar",
    pluralShifts: (n) => (n === 1 ? "1 tură" : `${n} ture`),
    seniorShort: (n) => `(sen. ${n})`,
    cashShort: "Casă",
    detailsTitle: "Detalii și tarife",
    tabSummary: "Calcul",
    tabRates: "Tarife",
    detailsSummary: (tr, pct, tp, tax) =>
      `Tarife ${tr} · ${pct}% — ${tp}${tax ? ` · Taxe −${tax}` : ""}`,
    ratesRow: "Tarife pe ture",
    pctRow: "Procent din casă",
    tipsRow: "Bacșiș",
    taxRow: "Taxe",
    advanceRow: "Avans",
    spotsRow: "Puncte",
    deductTax: "Scade taxele",
    regularShift: "Tură obișnuită",
    seniorShift: "Senior",
    pctLabel: "Procent din casă",
    taxLabel: "Taxe lunare",
    advanceLabel: "Avans lunar",
    onShift: "În tură",
    dayOff: "Liber",
    startShift: "+ Deschide tura",
    roleLabel: "Rol",
    addTipsBtn: "+ Bacșiș",
    cashPlaceholder: "Casă, lei",
    tipsLabel: "Bacșiș",
    tipsPlaceholder: "Bacșiș, lei",
    addCashAria: "Adaugă casă",
    deleteAria: "Șterge",
    spotLabel: "Punct",
    regularBtn: "Obișnuită",
    seniorBtn: "Senior",
    peopleLabel: "Oameni",
    forShift: "Pe tură",
    shiftMeta: (rate, pct, p, share, tips) =>
      `Tarif ${rate} + ${pct}% la ${p} — ${share}${tips ? ` · bacșiș ${tips}` : ""}`,
    clearDay: "Curăță ziua",
  },
  picker: {
    choose: "Alege punctul",
    title: "Punct",
    reset: "Resetează",
    cancel: "Anulează",
    done: "Gata",
    searchPlaceholder: "Caută punct...",
    clearSearch: "Șterge căutarea",
    none: "Neselectat",
    empty: "Nimic găsit",
  },
  transfers: {
    title: "Transfer",
    from: "De la",
    to: "Către",
    date: "Data",
    swapAria: "Inversează punctele",
    catMilk: "Lapte",
    catBar: "Cafea",
    catCups: "Pahare",
    catFlavor: "Siropuri",
    units: {
      pcs: "buc",
      l: "l",
      kg: "kg",
      sleeve: "tub",
    },
    packNote950: "1 buc. = 950 ml",
    itemPlaceholder: "Poziție (ex. Lapte)",
    qtyPlaceholder: "Cant.",
    addAria: "Adaugă poziție",
    basketTitle: (n) => `De trimis (${n})`,
    clearBasket: "Curăță",
    copy: "Copiază",
    copied: "✓ Copiat",
    save: "Salvează",
    saved: "✓ Salvat",
    historyTitle: "Istoric transferuri",
    historyCount: (n) => `Înregistrări: ${n}`,
    historyEmptyShort: "Încă nu sunt transferuri",
    historyEmptyHint:
      "Alege punctele, adaugă pozițiile și apasă «Salvează» sau «Copiază».",
    historyClear: "Șterge istoricul",
    copyPrefix: "Transfer",
  },
  footers: {
    calc: "Ca să nu fie iar minusuri, Vasia",
    menu: "Trebuia să înveți mai devreme",
    shifts: "Numărăm milioanele noastre",
    transfers: "Ca să nu fie iar minusuri, Vasia",
  },
};

const DICTS: Record<Lang, Dict> = { ru: RU, ro: RO };

interface I18nCtx {
  lang: Lang;
  langTick: number;
  setLang: (lang: Lang) => void;
  t: Dict;
}

const I18nContext = createContext<I18nCtx>({
  lang: "ru",
  langTick: 0,
  setLang: () => {},
  t: RU,
});

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>("ru");
  const [langTick, setLangTick] = useState(0);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("like_lang");
      if (saved === "ru" || saved === "ro") {
        setLangState(saved);
        document.documentElement.lang = saved;
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  const setLang = (next: Lang) => {
    if (next === lang) return;
    setLangState(next);
    setLangTick((n) => n + 1);
    document.documentElement.lang = next;
    try {
      localStorage.setItem("like_lang", next);
    } catch {
      // Ignore storage errors
    }
  };

  return (
    <I18nContext.Provider value={{ lang, langTick, setLang, t: DICTS[lang] }}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n() {
  return useContext(I18nContext);
}
