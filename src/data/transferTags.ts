export type UnitKey = "pcs" | "l" | "kg" | "sleeve";

export type TagCategory = "milk" | "bar" | "flavor" | "cups";

export interface QuickTag {
  id: string;
  cat: TagCategory;
  ru: string;
  ro: string;
  defaultUnit: UnitKey;
  packMl?: number; // e.g. 950 ml for lactose-free milk
}

export const QUICK_TAGS: QuickTag[] = [
  // Milk & Dairy
  { id: "milk", cat: "milk", ru: "Молоко", ro: "Lapte", defaultUnit: "l" },
  {
    id: "lactose-free",
    cat: "milk",
    ru: "Безлактозное молоко",
    ro: "Lapte fără lactoză",
    defaultUnit: "pcs",
    packMl: 950,
  },
  { id: "coconut", cat: "milk", ru: "Кокосовое", ro: "Lapte de cocos", defaultUnit: "l" },
  { id: "banana", cat: "milk", ru: "Банан", ro: "Lapte de banană", defaultUnit: "l" },
  { id: "oat", cat: "milk", ru: "Овёс", ro: "Lapte de ovăz", defaultUnit: "l" },
  { id: "almond", cat: "milk", ru: "Миндаль", ro: "Lapte de migdale", defaultUnit: "l" },
  { id: "ice-cream", cat: "milk", ru: "Мороженое", ro: "Înghețată", defaultUnit: "kg" },

  // Coffee & Bar
  { id: "coffee", cat: "bar", ru: "Кофе", ro: "Cafea", defaultUnit: "kg" },
  { id: "coffee-decaf", cat: "bar", ru: "Кофе декаф", ro: "Cafea decaf", defaultUnit: "kg" },
  { id: "tea-jam", cat: "bar", ru: "Чай джем", ro: "Ceai gem", defaultUnit: "pcs" },
  { id: "tea-leaf", cat: "bar", ru: "Чай заварной", ro: "Ceai infuzie", defaultUnit: "pcs" },
  { id: "tea-bag", cat: "bar", ru: "Чай пакетированный", ro: "Ceai pliculețe", defaultUnit: "pcs" },
  { id: "wine", cat: "bar", ru: "Вино", ro: "Vin", defaultUnit: "l" },
  { id: "tonic-schweppes", cat: "bar", ru: "Тоник Швепс", ro: "Tonic Schweppes", defaultUnit: "pcs" },
  { id: "donuts-forward", cat: "bar", ru: "Пончики FORWARD", ro: "Gogoși FORWARD", defaultUnit: "pcs" },
  { id: "donuts-oreo", cat: "bar", ru: "Пончики Oreo", ro: "Gogoși Oreo", defaultUnit: "pcs" },

  // Syrups, Purees & Juices
  { id: "syrup", cat: "flavor", ru: "Сироп", ro: "Sirop", defaultUnit: "pcs" },
  { id: "puree-dreamy", cat: "flavor", ru: "Пюре Dreamy", ro: "Piure Dreamy", defaultUnit: "pcs" },
  { id: "puree-aloe", cat: "flavor", ru: "Пюре алоэ", ro: "Piure aloe", defaultUnit: "pcs" },
  { id: "puree-duchesse", cat: "flavor", ru: "Пюре дюшес", ro: "Piure duchesse", defaultUnit: "pcs" },
  { id: "juice-orange", cat: "flavor", ru: "Сок апельсин 0.2", ro: "Suc portocală 0.2", defaultUnit: "pcs" },
  { id: "juice-pineapple", cat: "flavor", ru: "Сок ананас 1 л", ro: "Suc ananas 1 l", defaultUnit: "l" },
  { id: "juice-pomegranate", cat: "flavor", ru: "Сок гранат 1 л", ro: "Suc rodie 1 l", defaultUnit: "l" },
  { id: "juice-1l", cat: "flavor", ru: "Сок 1 л", ro: "Suc 1 l", defaultUnit: "l" },

  // Cups
  { id: "cup-100", cat: "cups", ru: "Стаканы 100", ro: "Pahare 100", defaultUnit: "sleeve" },
  { id: "cup-170", cat: "cups", ru: "Стаканы 170", ro: "Pahare 170", defaultUnit: "sleeve" },
  { id: "cup-250", cat: "cups", ru: "Стаканы 250", ro: "Pahare 250", defaultUnit: "sleeve" },
  { id: "cup-400", cat: "cups", ru: "Стаканы 400", ro: "Pahare 400", defaultUnit: "sleeve" },
  { id: "cup-500", cat: "cups", ru: "Стаканы 500", ro: "Pahare 500", defaultUnit: "sleeve" },
  { id: "cup-ice-400", cat: "cups", ru: "Стаканы Ice 400", ro: "Pahare Ice 400", defaultUnit: "sleeve" },
];
