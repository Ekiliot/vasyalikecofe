export interface Ingredient {
  name: string;
  amount: string;
}

export type RecipeCategory = "coffee" | "tea" | "special";

export interface Recipe {
  id: string;
  name: string;
  category: RecipeCategory;
  volume: string;
  ingredients: Ingredient[];
  how: string;
}

const TEA_HOW = "Все ингредиенты в стакан, залить кипяток, перемешать.";

export const RECIPES: Recipe[] = [
  {
    id: "raf-halva",
    name: "Раф халва",
    category: "coffee",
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
  {
    id: "latte-halva",
    name: "Латте халва",
    category: "coffee",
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
  {
    id: "strawberry-drink",
    name: "Strawberry drink",
    category: "special",
    volume: "250 мл",
    ingredients: [
      { name: "Молоко", amount: "200 мл" },
      { name: "Пудра клубника", amount: "20 г" },
      { name: "Стакан", amount: "250 мл" },
    ],
    how: "В питчер молоко и пудру. Всё взбить, перелить в стакан.",
  },
  {
    id: "mulled-wine",
    name: "Глинтвейн",
    category: "special",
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
  {
    id: "irish-coffee",
    name: "Irish Coffee Creamy",
    category: "coffee",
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
  {
    id: "butterbeer",
    name: "Butterbeer",
    category: "special",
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
  {
    id: "latte-apple-caramel",
    name: "Latte Apple Caramel",
    category: "coffee",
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
  {
    id: "hot-chocolate-bounty",
    name: "Hot Chocolate Bounty",
    category: "special",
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
  {
    id: "berry-tea-aloe",
    name: "Berry Tea Mix Like Aloe",
    category: "tea",
    volume: "400 мл",
    ingredients: [
      { name: "Фруктовое пюре алоэ", amount: "30 г" },
      { name: "Чай Like лимон-имбирь", amount: "20 г" },
      { name: "Веточка мяты", amount: "7 г" },
      { name: "Слайс лимона", amount: "10 г" },
      { name: "Слайс лайма", amount: "10 г" },
      { name: "Стакан Like", amount: "400 мл + крышка + мешалка" },
    ],
    how: TEA_HOW,
  },
  {
    id: "berry-tea-cranberry",
    name: "Berry Tea Mix Like (Клюква)",
    category: "tea",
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
    how: TEA_HOW,
  },
  {
    id: "berry-tea-seabuckthorn",
    name: "Berry Tea Mix Like (Облепиха)",
    category: "tea",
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
    how: TEA_HOW,
  },
];
