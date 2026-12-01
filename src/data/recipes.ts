import type { Lang } from "@/lib/i18n";

export interface Ingredient {
  name: string;
  amount: string;
}

export type RecipeCategory = "coffee" | "tea" | "special";

export interface LocalizedRecipeContent {
  name: string;
  volume: string;
  ingredients: Ingredient[];
  how: string;
}

export interface Recipe {
  id: string;
  category: RecipeCategory;
  ru: LocalizedRecipeContent;
  ro: LocalizedRecipeContent;
}

const TEA_HOW_RU = "Все ингредиенты в стакан, залить кипяток, перемешать.";
const TEA_HOW_RO = "Toate ingredientele în pahar, toarnă apă fierbinte și amestecă.";

export const RECIPES: Recipe[] = [
  {
    id: "raf-halva",
    category: "coffee",
    ru: {
      name: "Раф халва",
      volume: "400 мл",
      ingredients: [
        { name: "Сливки", amount: "200 мл" },
        { name: "Кофе", amount: "1 порция" },
        { name: "Заготовка халвы", amount: "100 мл" },
        { name: "Крошка халвы", amount: "посыпка" },
        { name: "Стакан", amount: "400 мл" },
      ],
      how: "В питчер сливки, кофе и заготовку халвы. Всё взбить, перелить в стакан 400 и сверху украсить крошкой халвы.",
    },
    ro: {
      name: "Raf Halva",
      volume: "400 ml",
      ingredients: [
        { name: "Frișcă", amount: "200 ml" },
        { name: "Cafea", amount: "1 porție" },
        { name: "Bază de halva", amount: "100 ml" },
        { name: "Firimituri de halva", amount: "presărat" },
        { name: "Pahar", amount: "400 ml" },
      ],
      how: "În pitcher: frișca, cafeaua și baza de halva. Spumează totul, toarnă în paharul de 400 și decorează deasupra cu firimituri de halva.",
    },
  },
  {
    id: "latte-halva",
    category: "coffee",
    ru: {
      name: "Латте халва",
      volume: "400 мл",
      ingredients: [
        { name: "Молоко", amount: "250 мл" },
        { name: "Кофе", amount: "1 порция" },
        { name: "Заготовка халвы", amount: "100 мл" },
        { name: "Крошка халвы", amount: "посыпка" },
        { name: "Стакан", amount: "400 мл" },
      ],
      how: "В питчер молоко, кофе и заготовку халвы. Всё взбить, перелить в стакан 400 и сверху украсить крошкой халвы.",
    },
    ro: {
      name: "Latte Halva",
      volume: "400 ml",
      ingredients: [
        { name: "Lapte", amount: "250 ml" },
        { name: "Cafea", amount: "1 porție" },
        { name: "Bază de halva", amount: "100 ml" },
        { name: "Firimituri de halva", amount: "presărat" },
        { name: "Pahar", amount: "400 ml" },
      ],
      how: "În pitcher: laptele, cafeaua și baza de halva. Spumează totul, toarnă în paharul de 400 și decorează deasupra cu firimituri de halva.",
    },
  },
  {
    id: "strawberry-drink",
    category: "special",
    ru: {
      name: "Strawberry drink",
      volume: "250 мл",
      ingredients: [
        { name: "Молоко", amount: "200 мл" },
        { name: "Пудра клубника", amount: "20 г" },
        { name: "Стакан", amount: "250 мл" },
      ],
      how: "В питчер молоко и пудру. Всё взбить, перелить в стакан.",
    },
    ro: {
      name: "Strawberry drink",
      volume: "250 ml",
      ingredients: [
        { name: "Lapte", amount: "200 ml" },
        { name: "Pudră de căpșuni", amount: "20 g" },
        { name: "Pahar", amount: "250 ml" },
      ],
      how: "În pitcher: laptele și pudra. Spumează totul și toarnă în pahar.",
    },
  },
  {
    id: "mulled-wine",
    category: "special",
    ru: {
      name: "Глинтвейн",
      volume: "250 мл",
      ingredients: [
        { name: "Вино каберне", amount: "200 мл" },
        { name: "Сироп черри блоссом", amount: "20 г" },
        { name: "Сироп специи фалернум", amount: "10 г" },
        { name: "Специи", amount: "5 г" },
        { name: "Корица", amount: "2 г" },
        { name: "Гвоздика", amount: "1 г (4–5 гвоздичек)" },
        { name: "Апельсин", amount: "25 г" },
        { name: "Стакан", amount: "250 мл + крышка" },
      ],
      how: "Всё в питчер. Взбиваем, в стакан через сито, украшаем апельсином.",
    },
    ro: {
      name: "Vin fiert",
      volume: "250 ml",
      ingredients: [
        { name: "Vin Cabernet", amount: "200 ml" },
        { name: "Sirop Cherry Blossom", amount: "20 g" },
        { name: "Sirop condimente Falernum", amount: "10 g" },
        { name: "Condimente", amount: "5 g" },
        { name: "Scorțișoară", amount: "2 g" },
        { name: "Cuișoare", amount: "1 g (4–5 cuișoare)" },
        { name: "Portocală", amount: "25 g" },
        { name: "Pahar", amount: "250 ml + capac" },
      ],
      how: "Toate în pitcher. Încălzește, toarnă în pahar prin sită și decorează cu portocală.",
    },
  },
  {
    id: "irish-coffee",
    category: "coffee",
    ru: {
      name: "Irish Coffee Creamy",
      volume: "250 мл",
      ingredients: [
        { name: "Espresso Double", amount: "18 г" },
        { name: "Сироп Irish", amount: "20 г" },
        { name: "Ликер Irish", amount: "10 г" },
        { name: "Молоко", amount: "100 мл" },
        { name: "Стакан", amount: "250 мл + крышка" },
      ],
      how: "В стакан вливаем виски, сироп, кофе. Размешиваем барной ложкой и вливаем взбитое молоко.",
    },
    ro: {
      name: "Irish Coffee Creamy",
      volume: "250 ml",
      ingredients: [
        { name: "Espresso Double", amount: "18 g" },
        { name: "Sirop Irish", amount: "20 g" },
        { name: "Lichior Irish", amount: "10 g" },
        { name: "Lapte", amount: "100 ml" },
        { name: "Pahar", amount: "250 ml + capac" },
      ],
      how: "În pahar turnăm lichiorul, siropul și cafeaua. Amestecăm cu lingurița de bar și turnăm laptele spumat.",
    },
  },
  {
    id: "butterbeer",
    category: "special",
    ru: {
      name: "Butterbeer",
      volume: "400 мл",
      ingredients: [
        { name: "Сок яблоко", amount: "200 мл" },
        { name: "Сливки", amount: "100 мл" },
        { name: "Сироп карамель", amount: "20 г" },
        { name: "Сироп ваниль", amount: "20 г" },
        { name: "Мускатный орех с сахаром", amount: "10 г (2 пакетика)" },
        { name: "Имбирь молотый", amount: "1 г (на кончике ножа)" },
        { name: "Корица", amount: "2 г" },
        { name: "Стакан", amount: "400 мл + крышка" },
      ],
      how: "В питчер сок, сиропы, специи, сахар, в конце сливки. Взбиваем, переливаем в стакан, сверху посыпаем корицей. Сливки обязательно заливать в конце, чтобы они не вступили в реакцию с кислым соком и не свернулись.",
    },
    ro: {
      name: "Butterbeer",
      volume: "400 ml",
      ingredients: [
        { name: "Suc de mere", amount: "200 ml" },
        { name: "Frișcă", amount: "100 ml" },
        { name: "Sirop caramel", amount: "20 g" },
        { name: "Sirop vanilie", amount: "20 g" },
        { name: "Nucșoară cu zahăr", amount: "10 g (2 pliculețe)" },
        { name: "Ghimbir măcinat", amount: "1 g (un vârf de cuțit)" },
        { name: "Scorțișoară", amount: "2 g" },
        { name: "Pahar", amount: "400 ml + capac" },
      ],
      how: "În pitcher: sucul, siropurile, condimentele, zahărul, iar la final frișca. Spumăm, turnăm în pahar și presărăm scorțișoară. Frișca se adaugă obligatoriu la final ca să nu reacționeze cu sucul acid și să nu se brânzească.",
    },
  },
  {
    id: "latte-apple-caramel",
    category: "coffee",
    ru: {
      name: "Latte Apple Caramel",
      volume: "400 мл",
      ingredients: [
        { name: "Кофе Gran Aroma", amount: "9 г (30 мл)" },
        { name: "Молоко", amount: "250 мл" },
        { name: "Чай Like яблоко-корица, клюква", amount: "20 г" },
        { name: "Сироп 1883 карамель", amount: "10 г" },
        { name: "Стакан", amount: "400 мл + крышка + мешалка" },
      ],
      how: "Всё в питчер, взбить, украсить палочкой корицы.",
    },
    ro: {
      name: "Latte Apple Caramel",
      volume: "400 ml",
      ingredients: [
        { name: "Cafea Gran Aroma", amount: "9 g (30 ml)" },
        { name: "Lapte", amount: "250 ml" },
        { name: "Ceai Like măr-scorțișoară, merișor", amount: "20 g" },
        { name: "Sirop 1883 caramel", amount: "10 g" },
        { name: "Pahar", amount: "400 ml + capac + paletă" },
      ],
      how: "Toate în pitcher, spumează și decorează cu un baton de scorțișoară.",
    },
  },
  {
    id: "hot-chocolate-bounty",
    category: "special",
    ru: {
      name: "Hot Chocolate Bounty",
      volume: "250 мл",
      ingredients: [
        { name: "Шоколад Misceladoro", amount: "20 г" },
        { name: "Сироп 1883 кокос", amount: "20 г" },
        { name: "Кокосовая стружка", amount: "5 г" },
        { name: "Молоко", amount: "200 мл" },
        { name: "Стакан", amount: "250 мл + крышка + мешалка" },
      ],
      how: "Все ингредиенты в питчер, взбить без пены, как горячий шоколад. Украсить кокосовой стружкой.",
    },
    ro: {
      name: "Hot Chocolate Bounty",
      volume: "250 ml",
      ingredients: [
        { name: "Ciocolată Misceladoro", amount: "20 g" },
        { name: "Sirop 1883 cocos", amount: "20 g" },
        { name: "Fulgi de cocos", amount: "5 g" },
        { name: "Lapte", amount: "200 ml" },
        { name: "Pahar", amount: "250 ml + capac + paletă" },
      ],
      how: "Toate ingredientele în pitcher, încălzește fără spumă, ca o ciocolată caldă. Decorează cu fulgi de cocos.",
    },
  },
  {
    id: "berry-tea-aloe",
    category: "tea",
    ru: {
      name: "Berry Tea Mix Like Aloe",
      volume: "400 мл",
      ingredients: [
        { name: "Фруктовое пюре алоэ", amount: "30 г" },
        { name: "Чай Like лимон-имбирь", amount: "20 г" },
        { name: "Веточка мяты", amount: "7 г" },
        { name: "Слайс лимона", amount: "10 г" },
        { name: "Слайс лайма", amount: "10 г" },
        { name: "Стакан Like", amount: "400 мл + крышка + мешалка" },
      ],
      how: TEA_HOW_RU,
    },
    ro: {
      name: "Berry Tea Mix Like Aloe",
      volume: "400 ml",
      ingredients: [
        { name: "Piure de fructe aloe", amount: "30 g" },
        { name: "Ceai Like lămâie-ghimbir", amount: "20 g" },
        { name: "Crenguță de mentă", amount: "7 g" },
        { name: "Felie de lămâie", amount: "10 g" },
        { name: "Felie de lime", amount: "10 g" },
        { name: "Pahar Like", amount: "400 ml + capac + paletă" },
      ],
      how: TEA_HOW_RO,
    },
  },
  {
    id: "berry-tea-cranberry",
    category: "tea",
    ru: {
      name: "Berry Tea Mix Like (Клюква)",
      volume: "400 мл",
      ingredients: [
        { name: "Чай Like клюква", amount: "30 г" },
        { name: "Чай Like лимон-имбирь", amount: "20 г" },
        { name: "Сироп апельсин", amount: "20 г" },
        { name: "Веточка мяты", amount: "7 г" },
        { name: "Слайс лимона", amount: "10 г" },
        { name: "Слайс апельсина", amount: "10 г" },
        { name: "Стакан Like", amount: "400 мл + крышка + мешалка" },
      ],
      how: TEA_HOW_RU,
    },
    ro: {
      name: "Berry Tea Mix Like (Merișor)",
      volume: "400 ml",
      ingredients: [
        { name: "Ceai Like merișor", amount: "30 g" },
        { name: "Ceai Like lămâie-ghimbir", amount: "20 g" },
        { name: "Sirop portocală", amount: "20 g" },
        { name: "Crenguță de mentă", amount: "7 g" },
        { name: "Felie de lămâie", amount: "10 g" },
        { name: "Felie de portocală", amount: "10 g" },
        { name: "Pahar Like", amount: "400 ml + capac + paletă" },
      ],
      how: TEA_HOW_RO,
    },
  },
  {
    id: "berry-tea-seabuckthorn",
    category: "tea",
    ru: {
      name: "Berry Tea Mix Like (Облепиха)",
      volume: "400 мл",
      ingredients: [
        { name: "Чай Like облепиха", amount: "40 г" },
        { name: "Чай Like лимон-имбирь", amount: "10 г" },
        { name: "Сироп маракуйя", amount: "20 г" },
        { name: "Веточка мяты", amount: "7 г" },
        { name: "Слайс лимона", amount: "10 г" },
        { name: "Слайс апельсина", amount: "10 г" },
        { name: "Стакан Like", amount: "400 мл + крышка + мешалка" },
      ],
      how: TEA_HOW_RU,
    },
    ro: {
      name: "Berry Tea Mix Like (Cătină)",
      volume: "400 ml",
      ingredients: [
        { name: "Ceai Like cătină", amount: "40 g" },
        { name: "Ceai Like lămâie-ghimbir", amount: "10 g" },
        { name: "Sirop maracuja", amount: "20 g" },
        { name: "Crenguță de mentă", amount: "7 g" },
        { name: "Felie de lămâie", amount: "10 g" },
        { name: "Felie de portocală", amount: "10 g" },
        { name: "Pahar Like", amount: "400 ml + capac + paletă" },
      ],
      how: TEA_HOW_RO,
    },
  },
];

export function getLocalizedRecipe(
  recipe: Recipe,
  lang: Lang
): LocalizedRecipeContent {
  return recipe[lang];
}
