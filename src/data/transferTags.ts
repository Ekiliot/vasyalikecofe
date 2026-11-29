export type UnitKey = "pcs" | "l" | "kg" | "sleeve";

export type TagCategory = "milk" | "cups" | "flavor";

export interface QuickTag {
  id: string;
  cat: TagCategory;
  ru: string;
  ro: string;
  defaultUnit: UnitKey;
  packMl?: number; // e.g. 950 ml for lactose-free milk
}

export const QUICK_TAGS: QuickTag[] = [
  // Milk & Alt Milk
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

  // Cups
  { id: "cup-100", cat: "cups", ru: "Стаканы 100", ro: "Pahare 100", defaultUnit: "sleeve" },
  { id: "cup-170", cat: "cups", ru: "Стаканы 170", ro: "Pahare 170", defaultUnit: "sleeve" },
  { id: "cup-250", cat: "cups", ru: "Стаканы 250", ro: "Pahare 250", defaultUnit: "sleeve" },
  { id: "cup-400", cat: "cups", ru: "Стаканы 400", ro: "Pahare 400", defaultUnit: "sleeve" },
  { id: "cup-500", cat: "cups", ru: "Стаканы 500", ro: "Pahare 500", defaultUnit: "sleeve" },
  { id: "cup-ice-400", cat: "cups", ru: "Стаканы Ice 400", ro: "Pahare Ice 400", defaultUnit: "sleeve" },

  // Syrups, Purees & Juices
  { id: "syrup", cat: "flavor", ru: "Сироп", ro: "Sirop", defaultUnit: "pcs" },
  { id: "puree", cat: "flavor", ru: "Пюре", ro: "Piure", defaultUnit: "kg" },
  { id: "juice-pineapple", cat: "flavor", ru: "Сок ананас 0.2", ro: "Suc ananas 0.2", defaultUnit: "pcs" },
  { id: "juice-pomegranate", cat: "flavor", ru: "Сок гранат 0.2", ro: "Suc rodie 0.2", defaultUnit: "pcs" },
  { id: "juice-orange", cat: "flavor", ru: "Сок апельсин 0.2", ro: "Suc portocală 0.2", defaultUnit: "pcs" },
  { id: "juice-1l", cat: "flavor", ru: "Сок 1 л", ro: "Suc 1 l", defaultUnit: "l" },
];
