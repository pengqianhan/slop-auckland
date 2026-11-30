// tools/fetch-restaurants.mjs — fetches real Auckland restaurants, cafes, fast food, Asian eateries & pubs
// within DETAIL bounds from OpenStreetMap (Overpass API) and generates js/game/restaurants-data.js.
// Usage: node tools/fetch-restaurants.mjs [--fallback]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DETAIL, toWorld } from './akl-frame.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OUT_FILE = path.join(ROOT, 'js', 'game', 'restaurants-data.js');

const ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://lz4.overpass-api.de/api/interpreter',
  'https://z.overpass-api.de/api/interpreter',
];

const HOURS_24H = ['midday', 'golden', 'twilight', 'midnight'];
const HOURS_CAFE = ['midday', 'golden'];
const HOURS_DINING = ['midday', 'golden', 'twilight'];
const HOURS_PUB = ['golden', 'twilight', 'midnight'];

export const TIME_LABELS = {
  midday: 'Midday',
  golden: 'Golden Hour',
  twilight: 'Twilight',
  midnight: 'Midnight',
};

// Famous chains present in Auckland CBD / Ponsonby / Newmarket / Parnell / K-Road / Grafton
const BRAND_DEFS = [
  {
    key: 'mcdonalds',
    brand: "McDonald's",
    match: /mcdonald/i,
    category: 'fastfood',
    interiorStyle: 'fastfood',
    cuisine: 'Burgers & Fast Food',
    hours: HOURS_24H,
    primaryColor: '#da291c',
    accentColor: '#ffc72c',
    menuId: 'mcdonalds',
    tagline: "I'm Lovin' It — Open 24/7",
    maxBranches: 4,
  },
  {
    key: 'kfc',
    brand: 'KFC',
    match: /\bkfc\b|kentucky fried chicken/i,
    category: 'fastfood',
    interiorStyle: 'fastfood',
    cuisine: 'Fried Chicken',
    hours: HOURS_24H,
    primaryColor: '#e4002b',
    accentColor: '#ffffff',
    menuId: 'kfc',
    tagline: "Finger Lickin' Good",
    maxBranches: 2,
  },
  {
    key: 'burgerking',
    brand: 'Burger King',
    match: /burger\s*king/i,
    category: 'fastfood',
    interiorStyle: 'fastfood',
    cuisine: 'Flame-Grilled Burgers',
    hours: HOURS_24H,
    primaryColor: '#d62300',
    accentColor: '#f5ebdc',
    menuId: 'burgerking',
    tagline: 'Have It Your Way',
    maxBranches: 2,
  },
  {
    key: 'subway',
    brand: 'Subway',
    match: /\bsubway\b/i,
    category: 'fastfood',
    interiorStyle: 'fastfood',
    cuisine: 'Fresh Subs & Wraps',
    hours: HOURS_DINING,
    primaryColor: '#008c15',
    accentColor: '#ffc600',
    menuId: 'subway',
    tagline: 'Eat Fresh',
    maxBranches: 3,
  },
  {
    key: 'burgerfuel',
    brand: 'BurgerFuel',
    match: /burger\s*fuel/i,
    category: 'fastfood',
    interiorStyle: 'fastfood',
    cuisine: 'Gourmet NZ Burgers',
    hours: HOURS_24H,
    primaryColor: '#5c2d91',
    accentColor: '#f7941d',
    menuId: 'burgerfuel',
    tagline: 'Fuel for the Human Engine',
    maxBranches: 3,
  },
  {
    key: 'sals',
    brand: "Sal's Authentic New York Pizza",
    match: /sal'?s\b.*pizza|\bsal'?s\b/i,
    category: 'fastfood',
    interiorStyle: 'fastfood',
    cuisine: 'New York Pizza',
    hours: HOURS_24H,
    primaryColor: '#b71c1c',
    accentColor: '#f9a825',
    menuId: 'sals',
    tagline: 'Authentic New York Pizza by the Slice',
    maxBranches: 3,
  },
  {
    key: 'dominos',
    brand: "Domino's Pizza",
    match: /domino'?s/i,
    category: 'fastfood',
    interiorStyle: 'fastfood',
    cuisine: 'Delivery & Takeaway Pizza',
    hours: HOURS_24H,
    primaryColor: '#006491',
    accentColor: '#e31837',
    menuId: 'dominos',
    tagline: 'Hot Fresh Pizza Late Into the Night',
    maxBranches: 2,
  },
  {
    key: 'gongcha',
    brand: 'Gong Cha',
    match: /gong\s*cha/i,
    category: 'cafe',
    interiorStyle: 'asian',
    cuisine: 'Taiwanese Bubble Tea',
    hours: HOURS_DINING,
    primaryColor: '#8e1b22',
    accentColor: '#f3d5a5',
    menuId: 'gongcha',
    tagline: 'Brewing Happiness Since 2006',
    maxBranches: 2,
  },
  {
    key: 'starbucks',
    brand: 'Starbucks',
    match: /starbucks/i,
    category: 'cafe',
    interiorStyle: 'cafe',
    cuisine: 'Coffeehouse & Frappuccinos',
    hours: HOURS_CAFE,
    primaryColor: '#00704a',
    accentColor: '#d4e9e2',
    menuId: 'starbucks',
    tagline: 'Handcrafted Coffee on Queen St',
    maxBranches: 2,
  },
  {
    key: 'nandos',
    brand: "Nando's",
    match: /nando'?s/i,
    category: 'restaurant',
    interiorStyle: 'bistro',
    cuisine: 'PERi-PERi Flame-Grilled Chicken',
    hours: HOURS_DINING,
    primaryColor: '#c8102e',
    accentColor: '#f2a900',
    menuId: 'nandos',
    tagline: 'Afro-Portuguese PERi-PERi Chicken',
    maxBranches: 2,
  },
  {
    key: 'hellpizza',
    brand: 'Hell Pizza',
    match: /hell\s*pizza|\bhell\b/i,
    category: 'fastfood',
    interiorStyle: 'fastfood',
    cuisine: 'Gourmet NZ Pizza',
    hours: HOURS_24H,
    primaryColor: '#1a1a1a',
    accentColor: '#d90429',
    menuId: 'hellpizza',
    tagline: 'Fresh from the Fires of New Zealand',
    maxBranches: 2,
  },
  {
    key: 'tankjuice',
    brand: 'Tank Juice',
    match: /tank\s*juice/i,
    category: 'cafe',
    interiorStyle: 'cafe',
    cuisine: 'Smoothies, Juices & Wraps',
    hours: HOURS_CAFE,
    primaryColor: '#56ab2f',
    accentColor: '#f7d046',
    menuId: 'tankjuice',
    tagline: 'Real Fruit Smoothies & Fresh Wraps',
    maxBranches: 2,
  },
];

// Authentic New Zealand menus with realistic NZD prices and globally unique dish IDs
const MENUS = {
  mcdonalds: {
    title: "McDonald's NZ",
    subtitle: 'Classic Kiwiburger, Big Mac & 24/7 Macca’s favourites',
    items: [
      { id: 'mcd-big-mac', name: 'Big Mac', category: 'mains', price: 9.5, heal: 40, buff: null, dishModel: 'burger', desc: 'Two 100% NZ beef patties, special sauce, lettuce, cheese, pickles & onions.' },
      { id: 'mcd-kiwiburger', name: 'Kiwiburger', category: 'mains', price: 10.9, heal: 48, buff: { type: 'stamina', value: 1.2, duration: 90 }, dishModel: 'burger', desc: 'NZ beef, free-range egg, beetroot, tomato, cheese & mustard on a sesame bun.' },
      { id: 'mcd-quarter-pounder', name: 'Quarter Pounder', category: 'mains', price: 9.8, heal: 42, buff: null, dishModel: 'burger', desc: 'Quarter pound of seared NZ beef with double cheddar, onions & pickles.' },
      { id: 'mcd-mcchicken', name: 'McChicken', category: 'mains', price: 8.9, heal: 34, buff: null, dishModel: 'burger', desc: 'Crispy seasoned chicken patty with shredded lettuce and creamy mayo.' },
      { id: 'mcd-fries', name: 'Large Fries', category: 'sides', price: 4.9, heal: 18, buff: null, dishModel: 'fries', desc: 'Golden shoestring NZ potato fries dusted with sea salt.' },
      { id: 'mcd-mcflurry', name: 'Oreo McFlurry', category: 'desserts', price: 5.5, heal: 16, buff: { type: 'speed', value: 1.08, duration: 45 }, dishModel: 'icecream', desc: 'Creamy NZ dairy soft serve spun with crushed Oreo cookies.' },
      { id: 'mcd-flat-white', name: 'McCafé Flat White', category: 'drinks', price: 5.2, heal: 12, buff: { type: 'stamina', value: 1.25, duration: 75 }, dishModel: 'coffee', desc: 'Velvety espresso and steamed milk brewed Kiwi-style.' },
    ],
  },
  burgerfuel: {
    title: 'BurgerFuel',
    subtitle: '100% pure grass-fed NZ beef, gourmet buns & kumara fries',
    items: [
      { id: 'bf-bastard', name: 'The Bastard', category: 'mains', price: 18.5, heal: 58, buff: { type: 'armor', value: 20, duration: 120 }, dishModel: 'burger', desc: 'Grass-fed NZ beef, bacon, cheddar, mango, avocado, beetroot & BurgerFuel aioli.' },
      { id: 'bf-american-muscle', name: 'American Muscle Double', category: 'mains', price: 19.9, heal: 62, buff: { type: 'armor', value: 25, duration: 120 }, dishModel: 'burger', desc: 'Double NZ beef, melted cheddar, pickles, Dijon mustard & tomato relish.' },
      { id: 'bf-burnout', name: 'Burnout Chicken', category: 'mains', price: 16.9, heal: 46, buff: { type: 'speed', value: 1.08, duration: 60 }, dishModel: 'burger', desc: 'Free-range grilled chicken, smashed avocado, lemon-chilli relish & aioli.' },
      { id: 'bf-kumara-fries', name: 'Kumara Fries & Aioli', category: 'sides', price: 7.9, heal: 22, buff: { type: 'stamina', value: 1.15, duration: 60 }, dishModel: 'fries', desc: 'Thick-cut golden NZ sweet potato fries with signature garlic aioli.' },
      { id: 'bf-spud-fries', name: 'Spud Fries', category: 'sides', price: 6.5, heal: 18, buff: null, dishModel: 'fries', desc: 'Crunchy golden potato fries served piping hot.' },
      { id: 'bf-thickshake', name: 'Salted Caramel Thickshake', category: 'drinks', price: 8.5, heal: 20, buff: { type: 'stamina', value: 1.2, duration: 60 }, dishModel: 'drink', desc: 'Hand-spun natural ice cream shake topped with caramel.' },
    ],
  },
  kfc: {
    title: 'KFC New Zealand',
    subtitle: 'Secret 11 herbs & spices, Zinger crunch & Wicked Wings',
    items: [
      { id: 'kfc-zinger-box', name: 'Zinger Box', category: 'mains', price: 16.5, heal: 55, buff: { type: 'armor', value: 18, duration: 90 }, dishModel: 'burger', desc: 'Spicy Zinger fillet burger, 2 Wicked Wings, regular chips, potato & gravy.' },
      { id: 'kfc-original-2pc', name: 'Original Recipe 2pc Feed', category: 'mains', price: 13.9, heal: 44, buff: null, dishModel: 'plate', desc: 'Two pieces of Colonel Sanders Original Recipe chicken with seasoned chips.' },
      { id: 'kfc-wicked-wings', name: '6pc Wicked Wings', category: 'sides', price: 10.5, heal: 30, buff: { type: 'speed', value: 1.08, duration: 50 }, dishModel: 'fries', desc: 'Crispy golden wings with a fiery pepper kick.' },
      { id: 'kfc-chips', name: 'Large Seasoned Chips', category: 'sides', price: 5.5, heal: 20, buff: null, dishModel: 'fries', desc: 'Chunky KFC chips tossed in signature chicken salt.' },
      { id: 'kfc-potato-gravy', name: 'Regular Potato & Gravy', category: 'sides', price: 4.5, heal: 16, buff: null, dishModel: 'plate', desc: 'Whipped mashed potato drenched in savoury brown gravy.' },
      { id: 'kfc-krusher', name: 'Cookies & Cream Krusher', category: 'drinks', price: 5.9, heal: 14, buff: { type: 'stamina', value: 1.15, duration: 55 }, dishModel: 'drink', desc: 'Icy blended dairy drink packed with chocolate biscuit pieces.' },
    ],
  },
  sals: {
    title: "Sal's Authentic New York Pizza",
    subtitle: 'Huge 18-inch hand-tossed pies & Wisconsin mozzarella',
    items: [
      { id: 'sals-pepperoni-slice', name: 'Pepperoni Slice', category: 'mains', price: 7.5, heal: 34, buff: null, dishModel: 'pizza', desc: 'Giant foldable New York slice loaded with crispy cup-and-char pepperoni.' },
      { id: 'sals-cheese-slice', name: 'Classic Cheese Slice', category: 'mains', price: 6.5, heal: 28, buff: null, dishModel: 'pizza', desc: 'Vine-ripened California tomato sauce and 100% Wisconsin mozzarella.' },
      { id: 'sals-buffalo-slice', name: 'Buffalo Chicken Slice', category: 'mains', price: 8.5, heal: 38, buff: { type: 'speed', value: 1.08, duration: 60 }, dishModel: 'pizza', desc: 'Tangy Buffalo chicken, blue cheese drizzle & mozzarella on crisp crust.' },
      { id: 'sals-garlic-knots', name: 'Garlic Knots (4pc)', category: 'sides', price: 7.0, heal: 22, buff: { type: 'stamina', value: 1.15, duration: 60 }, dishModel: 'pastry', desc: 'Oven-baked pizza dough knots brushed with garlic butter & parmesan.' },
      { id: 'sals-mozz-sticks', name: 'Mozzarella Sticks', category: 'sides', price: 8.9, heal: 24, buff: null, dishModel: 'fries', desc: 'Golden breaded mozzarella sticks with warm marinara dip.' },
      { id: 'sals-soda', name: 'Root Beer Float Soda', category: 'drinks', price: 5.0, heal: 12, buff: { type: 'stamina', value: 1.15, duration: 45 }, dishModel: 'drink', desc: 'Chilled American-style craft root beer over ice.' },
    ],
  },
  burgerking: {
    title: 'Burger King NZ',
    subtitle: 'Flame-grilled Whoppers & crispy onion rings',
    items: [
      { id: 'bk-whopper', name: 'Flame-Grilled Whopper', category: 'mains', price: 10.5, heal: 44, buff: null, dishModel: 'burger', desc: 'Flame-grilled NZ beef patty, ripe tomato, lettuce, mayo, pickles & onions.' },
      { id: 'bk-chicken', name: 'BK Chicken Burger', category: 'mains', price: 9.2, heal: 36, buff: null, dishModel: 'burger', desc: 'Crispy golden chicken fillet with iceberg lettuce and creamy mayo.' },
      { id: 'bk-hawaiian', name: 'Hawaiian BK Chicken', category: 'mains', price: 11.5, heal: 46, buff: { type: 'stamina', value: 1.18, duration: 75 }, dishModel: 'burger', desc: 'Crispy chicken, streaky bacon, grilled pineapple ring & BBQ sauce.' },
      { id: 'bk-onion-rings', name: 'Crispy Onion Rings', category: 'sides', price: 5.2, heal: 18, buff: null, dishModel: 'fries', desc: 'Crunchy golden-battered onion rings served with BBQ dip.' },
      { id: 'bk-sundae-pie', name: "Hershey's Sundae Pie", category: 'desserts', price: 5.5, heal: 18, buff: { type: 'speed', value: 1.07, duration: 45 }, dishModel: 'pastry', desc: 'Chocolate creme filling in a crunchy chocolate cookie crust.' },
      { id: 'bk-shake', name: 'Chocolate Thickshake', category: 'drinks', price: 5.8, heal: 15, buff: null, dishModel: 'drink', desc: 'Thick, frosty chocolate dairy shake.' },
    ],
  },
  subway: {
    title: 'Subway NZ',
    subtitle: 'Fresh-baked bread, crisp salads & toasted footlongs',
    items: [
      { id: 'sub-italian-bmt', name: 'Footlong Italian B.M.T.', category: 'mains', price: 14.5, heal: 48, buff: { type: 'stamina', value: 1.2, duration: 90 }, dishModel: 'burger', desc: 'Genoa salami, spicy pepperoni & ham on toasted Italian Herbs & Cheese.' },
      { id: 'sub-teriyaki', name: 'Chicken Teriyaki Sub', category: 'mains', price: 12.9, heal: 42, buff: { type: 'stamina', value: 1.18, duration: 75 }, dishModel: 'burger', desc: 'Tender teriyaki-glazed chicken strips with sweet onion sauce & fresh salad.' },
      { id: 'sub-steak-cheese', name: 'Steak & Cheese Melt', category: 'mains', price: 14.9, heal: 50, buff: { type: 'armor', value: 15, duration: 90 }, dishModel: 'burger', desc: 'Warm sliced steak melted with Old English cheese and smoky chipotle.' },
      { id: 'sub-cookie', name: 'White Chip Macadamia Cookie', category: 'desserts', price: 2.5, heal: 12, buff: { type: 'speed', value: 1.06, duration: 40 }, dishModel: 'pastry', desc: 'Soft-baked Subway cookie studded with white chocolate & macadamias.' },
      { id: 'sub-drink', name: 'L&P Soft Drink', category: 'drinks', price: 4.5, heal: 10, buff: { type: 'stamina', value: 1.12, duration: 45 }, dishModel: 'drink', desc: 'World famous in New Zealand — crisp lemon & Paeroa refreshment.' },
    ],
  },
  dominos: {
    title: "Domino's Pizza NZ",
    subtitle: 'Hot value pizzas, cheesy garlic scrolls & lava cakes',
    items: [
      { id: 'dom-meatlovers', name: 'BBQ Meatlovers Pizza', category: 'mains', price: 14.0, heal: 50, buff: { type: 'armor', value: 15, duration: 90 }, dishModel: 'pizza', desc: 'Smoky rasher bacon, pepperoni, beef, Italian sausage & tangy BBQ swirl.' },
      { id: 'dom-pepperoni', name: 'Classic Pepperoni Pizza', category: 'mains', price: 8.0, heal: 34, buff: null, dishModel: 'pizza', desc: 'Crispy pepperoni slices over melted mozzarella on classic crust.' },
      { id: 'dom-mr-wedge', name: 'Mr Wedge Pizza', category: 'mains', price: 13.5, heal: 46, buff: { type: 'stamina', value: 1.15, duration: 75 }, dishModel: 'pizza', desc: 'Seasoned potato wedges, ham, red onion, oregano & garlic mayo swirl.' },
      { id: 'dom-garlic-bread', name: 'Cheesy Garlic Bread', category: 'sides', price: 5.5, heal: 20, buff: null, dishModel: 'pastry', desc: 'Warm oven-toasted loaf oozing with garlic herb butter and mozzarella.' },
      { id: 'dom-lava-cake', name: 'Chocolate Lava Cake', category: 'desserts', price: 6.0, heal: 18, buff: { type: 'speed', value: 1.08, duration: 45 }, dishModel: 'pastry', desc: 'Warm dark chocolate cake with a molten fudge centre.' },
    ],
  },
  gongcha: {
    title: 'Gong Cha',
    subtitle: 'Freshly brewed Taiwanese milk teas & chewy brown sugar pearls',
    items: [
      { id: 'gc-brown-sugar', name: 'Brown Sugar Pearl Milk Tea', category: 'drinks', price: 8.5, heal: 22, buff: { type: 'speed', value: 1.12, duration: 75 }, dishModel: 'boba', desc: 'Warm caramelised brown sugar boba swirled with chilled fresh milk.' },
      { id: 'gc-taro', name: 'Taro Milk Tea', category: 'drinks', price: 8.2, heal: 20, buff: { type: 'stamina', value: 1.2, duration: 75 }, dishModel: 'boba', desc: 'Velvety purple taro blended with jasmine green milk tea.' },
      { id: 'gc-earl-grey', name: 'Earl Grey Milk Tea w/ 3J', category: 'drinks', price: 8.9, heal: 24, buff: { type: 'stamina', value: 1.25, duration: 90 }, dishModel: 'boba', desc: 'Fragrant Earl Grey loaded with pearls, pudding & herbal jelly.' },
      { id: 'gc-mango-green', name: 'Mango Green Tea', category: 'drinks', price: 7.8, heal: 16, buff: { type: 'speed', value: 1.1, duration: 60 }, dishModel: 'boba', desc: 'Refreshing jasmine green tea shaken with sweet mango nectar.' },
      { id: 'gc-egg-waffle', name: 'Matcha Egg Waffle', category: 'desserts', price: 7.5, heal: 24, buff: null, dishModel: 'pastry', desc: 'Crisp-edged Hong Kong style bubble waffle with Uji matcha.' },
    ],
  },
  starbucks: {
    title: 'Starbucks NZ',
    subtitle: 'Espresso classics, cold brews & blended Frappuccinos',
    items: [
      { id: 'sb-caramel-macchiato', name: 'Caramel Macchiato', category: 'drinks', price: 7.4, heal: 16, buff: { type: 'speed', value: 1.12, duration: 75 }, dishModel: 'coffee', desc: 'Rich espresso layered with steamed milk, vanilla & caramel drizzle.' },
      { id: 'sb-flat-white', name: 'Flat White', category: 'drinks', price: 6.2, heal: 14, buff: { type: 'stamina', value: 1.25, duration: 80 }, dishModel: 'coffee', desc: 'Ristretto shots topped with silky steamed microfoam.' },
      { id: 'sb-frappuccino', name: 'Java Chip Frappuccino', category: 'drinks', price: 8.2, heal: 20, buff: { type: 'speed', value: 1.1, duration: 65 }, dishModel: 'drink', desc: 'Mocha sauce, coffee & chocolate chips blended with ice & whipped cream.' },
      { id: 'sb-croissant', name: 'Ham & Cheese Croissant', category: 'mains', price: 8.5, heal: 30, buff: null, dishModel: 'pastry', desc: 'Flaky butter croissant warmed with smoked ham and melted Swiss cheese.' },
      { id: 'sb-muffin', name: 'Blueberry Crumble Muffin', category: 'desserts', price: 6.5, heal: 20, buff: null, dishModel: 'pastry', desc: 'Moist café muffin bursting with NZ blueberries and cinnamon streusel.' },
    ],
  },
  nandos: {
    title: "Nando's NZ",
    subtitle: 'Flame-grilled PERi-PERi chicken straight off the grill',
    items: [
      { id: 'nan-quarter-chicken', name: 'Quarter PERi-PERi Chicken', category: 'mains', price: 15.9, heal: 46, buff: { type: 'stamina', value: 1.2, duration: 90 }, dishModel: 'plate', desc: 'Flame-grilled chicken basted in Medium or Hot PERi-PERi with spicy rice.' },
      { id: 'nan-supa-crunch', name: 'Supa Crunch Burger', category: 'mains', price: 17.5, heal: 52, buff: { type: 'armor', value: 18, duration: 90 }, dishModel: 'burger', desc: 'Grilled PERi-PERi chicken breast, coleslaw, cheddar & crispy corn chips.' },
      { id: 'nan-peri-chips', name: 'PERi-PERi Chips', category: 'sides', price: 6.9, heal: 20, buff: { type: 'speed', value: 1.07, duration: 50 }, dishModel: 'fries', desc: 'Golden chips dusted with tangy spiced PERi-PERi salt.' },
      { id: 'nan-pastel', name: 'Pastel de Nata', category: 'desserts', price: 5.5, heal: 16, buff: null, dishModel: 'pastry', desc: 'Warm Portuguese custard tart in crisp flaky pastry.' },
      { id: 'nan-lemonade', name: 'Madeira Red Lemonade', category: 'drinks', price: 5.9, heal: 12, buff: { type: 'stamina', value: 1.15, duration: 50 }, dishModel: 'drink', desc: 'Zesty sparkling lemonade with raspberry and mint.' },
    ],
  },
  hellpizza: {
    title: 'Hell Pizza',
    subtitle: 'Gourmet NZ pizzas with wicked names & bold toppings',
    items: [
      { id: 'hell-lust', name: 'Lust Double Pizza', category: 'mains', price: 22.5, heal: 60, buff: { type: 'armor', value: 22, duration: 120 }, dishModel: 'pizza', desc: 'Pepperoni, salami, cabanossi, ham, bacon & smoky BBQ sauce.' },
      { id: 'hell-greed', name: 'Greed Snack Pizza', category: 'mains', price: 14.5, heal: 42, buff: null, dishModel: 'pizza', desc: 'Streaky bacon, pineapple, camembert & cranberry drizzle.' },
      { id: 'hell-grim', name: 'Grim Chicken Pizza', category: 'mains', price: 18.5, heal: 50, buff: { type: 'stamina', value: 1.2, duration: 90 }, dishModel: 'pizza', desc: 'Smoked chicken, cream cheese, apricot swirl & spring onion.' },
      { id: 'hell-wedges', name: 'Seasoned Wedges', category: 'sides', price: 8.5, heal: 24, buff: null, dishModel: 'fries', desc: 'Crispy potato wedges with sour cream and sweet chilli.' },
      { id: 'hell-ginger-beer', name: 'Bundaberg Ginger Beer', category: 'drinks', price: 5.5, heal: 12, buff: { type: 'speed', value: 1.08, duration: 50 }, dishModel: 'drink', desc: 'Craft-brewed fiery ginger beer served ice cold.' },
    ],
  },
  tankjuice: {
    title: 'Tank Juice Bar',
    subtitle: 'Freshly blended fruit smoothies, raw juices & gourmet wraps',
    items: [
      { id: 'tank-banana-berry', name: 'Banana Berry Smoothie', category: 'drinks', price: 9.5, heal: 28, buff: { type: 'stamina', value: 1.3, duration: 100 }, dishModel: 'drink', desc: 'NZ boysenberries, banana, low-fat yoghurt & apple juice.' },
      { id: 'tank-green-machine', name: 'Green Machine Juice', category: 'drinks', price: 9.9, heal: 26, buff: { type: 'speed', value: 1.12, duration: 90 }, dishModel: 'drink', desc: 'Spinach, kale, kiwifruit, apple, mint & spirulina boost.' },
      { id: 'tank-chicken-wrap', name: 'Chicken Avocado Wrap', category: 'mains', price: 14.5, heal: 44, buff: { type: 'stamina', value: 1.2, duration: 90 }, dishModel: 'plate', desc: 'Free-range chicken, smashed avo, mesclun & aioli in a spinach wrap.' },
      { id: 'tank-protein-ball', name: 'Cacao Peanut Protein Ball', category: 'desserts', price: 4.9, heal: 16, buff: { type: 'armor', value: 10, duration: 60 }, dishModel: 'pastry', desc: 'Raw dates, roasted peanuts, cacao & plant protein.' },
    ],
  },
  chinese: {
    title: 'Auckland Chinese Eatery',
    subtitle: 'Hand-pulled noodles, steamed xiao long bao & Cantonese roast',
    items: [
      { id: 'cn-roast-duck', name: 'Cantonese Roast Duck on Rice', category: 'mains', price: 21.0, heal: 56, buff: { type: 'armor', value: 20, duration: 110 }, dishModel: 'plate', desc: 'Crispy-skinned five-spice roast duck over steamed jasmine rice & bok choy.' },
      { id: 'cn-xlb', name: 'Xiao Long Bao (8pc)', category: 'mains', price: 16.5, heal: 44, buff: { type: 'stamina', value: 1.2, duration: 85 }, dishModel: 'dumplings', desc: 'Delicate Shanghai soup dumplings filled with juicy pork and rich broth.' },
      { id: 'cn-dandan', name: 'Sichuan Dan Dan Noodles', category: 'mains', price: 18.0, heal: 48, buff: { type: 'speed', value: 1.1, duration: 75 }, dishModel: 'ramen', desc: 'Hand-pulled wheat noodles in numbing chilli oil, sesame paste & minced pork.' },
      { id: 'cn-dumplings', name: 'Pan-Fried Pork & Chive Dumplings', category: 'sides', price: 14.0, heal: 34, buff: null, dishModel: 'dumplings', desc: 'Golden crispy-bottomed potstickers served with black vinegar & chilli oil.' },
      { id: 'cn-jasmine-tea', name: 'Pot of Jasmine Tea', category: 'drinks', price: 5.0, heal: 14, buff: { type: 'stamina', value: 1.2, duration: 70 }, dishModel: 'coffee', desc: 'Fragrant loose-leaf jasmine green tea.' },
    ],
  },
  japanese: {
    title: 'Auckland Japanese Kitchen',
    subtitle: 'Slow-simmered tonkotsu ramen, fresh NZ salmon sushi & izakaya bites',
    items: [
      { id: 'jp-tonkotsu', name: 'Tonkotsu Chashu Ramen', category: 'mains', price: 22.0, heal: 58, buff: { type: 'stamina', value: 1.25, duration: 110 }, dishModel: 'ramen', desc: '18-hour pork bone broth, melt-in-mouth chashu, ajitama egg & black garlic oil.' },
      { id: 'jp-salmon-sushi', name: 'NZ King Salmon Sushi Set', category: 'mains', price: 24.0, heal: 52, buff: { type: 'speed', value: 1.12, duration: 95 }, dishModel: 'sushi', desc: 'Marlborough King Salmon nigiri and avocado maki with pickled ginger & wasabi.' },
      { id: 'jp-katsu-don', name: 'Chicken Katsu Don', category: 'mains', price: 19.5, heal: 50, buff: { type: 'armor', value: 18, duration: 95 }, dishModel: 'plate', desc: 'Crisp panko chicken simmered with fluffy egg and sweet dashi over rice.' },
      { id: 'jp-gyoza', name: 'Crispy Pork Gyoza (6pc)', category: 'sides', price: 11.5, heal: 26, buff: null, dishModel: 'dumplings', desc: 'Seared Japanese dumplings with yuzu soy dipping sauce.' },
      { id: 'jp-matcha-ice', name: 'Uji Matcha Soft Serve', category: 'desserts', price: 7.5, heal: 18, buff: { type: 'speed', value: 1.08, duration: 55 }, dishModel: 'icecream', desc: 'Earthy ceremonial-grade Kyoto matcha ice cream.' },
      { id: 'jp-asahi', name: 'Asahi Super Dry', category: 'drinks', price: 10.5, heal: 14, buff: { type: 'armor', value: 12, duration: 70 }, dishModel: 'beer', desc: 'Crisp, clean Japanese lager poured ice cold.' },
    ],
  },
  thai: {
    title: 'Auckland Thai Street Kitchen',
    subtitle: 'Wok-fired Pad Thai, aromatic curries & Bangkok street snacks',
    items: [
      { id: 'th-pad-thai', name: 'Prawn Pad Thai', category: 'mains', price: 22.5, heal: 52, buff: { type: 'stamina', value: 1.22, duration: 95 }, dishModel: 'ramen', desc: 'Tamarind wok-tossed rice noodles with king prawns, crushed peanuts & lime.' },
      { id: 'th-green-curry', name: 'Thai Green Chicken Curry', category: 'mains', price: 23.5, heal: 56, buff: { type: 'speed', value: 1.1, duration: 85 }, dishModel: 'plate', desc: 'Fragrant green chilli & coconut cream curry with Thai basil and jasmine rice.' },
      { id: 'th-massaman', name: 'Slow-Braised Massaman Beef', category: 'mains', price: 25.0, heal: 60, buff: { type: 'armor', value: 22, duration: 110 }, dishModel: 'plate', desc: 'Tender NZ beef cheeks in spiced peanut-tamarind curry with baby potatoes.' },
      { id: 'th-roti', name: 'Flaky Roti & Peanut Sauce', category: 'sides', price: 10.5, heal: 24, buff: null, dishModel: 'pastry', desc: 'Griddled golden roti bread served with warm satay peanut dipping sauce.' },
      { id: 'th-iced-tea', name: 'Thai Iced Milk Tea', category: 'drinks', price: 7.0, heal: 16, buff: { type: 'speed', value: 1.1, duration: 60 }, dishModel: 'boba', desc: 'Spiced Ceylon tea poured over ice and sweetened condensed milk.' },
    ],
  },
  korean: {
    title: 'Auckland Korean Kitchen',
    subtitle: 'Double-fried KFC, sizzling bibimbap & spicy kimchi stews',
    items: [
      { id: 'kr-fried-chicken', name: 'Yangnyeom Korean Fried Chicken', category: 'mains', price: 24.0, heal: 56, buff: { type: 'armor', value: 20, duration: 105 }, dishModel: 'plate', desc: 'Twice-fried crispy chicken glazed in sweet-spicy gochujang & toasted sesame.' },
      { id: 'kr-bibimbap', name: 'Dolsot Beef Bibimbap', category: 'mains', price: 21.5, heal: 54, buff: { type: 'stamina', value: 1.25, duration: 100 }, dishModel: 'plate', desc: 'Sizzling stone-pot rice topped with bulgogi beef, seasonal veg, egg & gochujang.' },
      { id: 'kr-kimchi-jjigae', name: 'Pork Belly Kimchi Jjigae', category: 'mains', price: 20.5, heal: 50, buff: { type: 'speed', value: 1.1, duration: 85 }, dishModel: 'ramen', desc: 'Bubbling aged-kimchi stew with tender pork belly, silken tofu & steamed rice.' },
      { id: 'kr-mandu', name: 'Crispy Kimchi Mandu (6pc)', category: 'sides', price: 13.0, heal: 28, buff: null, dishModel: 'dumplings', desc: 'Golden Korean dumplings stuffed with pork, glass noodles & tangy kimchi.' },
      { id: 'kr-soju-soda', name: 'Yuzu Peach Fizz', category: 'drinks', price: 6.5, heal: 14, buff: { type: 'speed', value: 1.09, duration: 55 }, dishModel: 'drink', desc: 'Sparkling Korean yuzu citrus cooler over crushed ice.' },
    ],
  },
  vietnamese: {
    title: 'Auckland Vietnamese Eatery',
    subtitle: 'Aromatic 12-hour pho, crispy pork banh mi & Hanoi iced coffee',
    items: [
      { id: 'vn-beef-pho', name: 'Rare Beef & Brisket Pho', category: 'mains', price: 20.5, heal: 56, buff: { type: 'stamina', value: 1.28, duration: 110 }, dishModel: 'ramen', desc: 'Star-anise & charred ginger beef broth, flat rice noodles, herbs & lime.' },
      { id: 'vn-banh-mi', name: 'Crispy Roast Pork Banh Mi', category: 'mains', price: 14.5, heal: 44, buff: { type: 'speed', value: 1.09, duration: 75 }, dishModel: 'burger', desc: 'Crackling pork belly, pâté, pickled daikon, coriander & chilli in crusty baguette.' },
      { id: 'vn-summer-rolls', name: 'Prawn & Herb Summer Rolls', category: 'sides', price: 12.0, heal: 26, buff: null, dishModel: 'sushi', desc: 'Fresh rice paper rolls with poached prawns, mint & hoisin-peanut dip.' },
      { id: 'vn-iced-coffee', name: 'Cà Phê Sữa Đá', category: 'drinks', price: 7.5, heal: 16, buff: { type: 'speed', value: 1.15, duration: 90 }, dishModel: 'coffee', desc: 'Strong dark-roast Vietnamese drip coffee over condensed milk & ice.' },
    ],
  },
  indian: {
    title: 'Auckland Indian Kitchen',
    subtitle: 'Tandoor-baked naan, rich North Indian curries & mango lassi',
    items: [
      { id: 'in-butter-chicken', name: 'Kiwi-Style Butter Chicken', category: 'mains', price: 23.0, heal: 58, buff: { type: 'armor', value: 20, duration: 110 }, dishModel: 'plate', desc: 'Charred tandoori chicken simmered in velvety spiced tomato-butter gravy & basmati.' },
      { id: 'in-lamb-rogan', name: 'NZ Lamb Rogan Josh', category: 'mains', price: 25.0, heal: 62, buff: { type: 'armor', value: 24, duration: 120 }, dishModel: 'plate', desc: 'Slow-cooked Canterbury lamb in Kashmiri aromatics, cardamom & ginger.' },
      { id: 'in-garlic-naan', name: 'Tandoori Garlic Naan', category: 'sides', price: 6.5, heal: 20, buff: null, dishModel: 'pastry', desc: 'Blistered clay-oven flatbread brushed with roasted garlic ghee.' },
      { id: 'in-samosa', name: 'Punjabi Vegetable Samosas (2pc)', category: 'sides', price: 10.5, heal: 26, buff: null, dishModel: 'dumplings', desc: 'Flaky spiced potato & pea parcels with tamarind-mint chutney.' },
      { id: 'in-mango-lassi', name: 'Alphonso Mango Lassi', category: 'drinks', price: 7.5, heal: 18, buff: { type: 'stamina', value: 1.2, duration: 75 }, dishModel: 'drink', desc: 'Chilled yoghurt smoothie blended with sweet Alphonso mango & cardamom.' },
    ],
  },
  cafe: {
    title: 'Auckland Specialty Café',
    subtitle: 'Locally roasted flat whites, all-day brunch & cabinet bakes',
    items: [
      { id: 'cf-flat-white', name: 'Auckland Flat White', category: 'drinks', price: 5.8, heal: 15, buff: { type: 'stamina', value: 1.3, duration: 100 }, dishModel: 'coffee', desc: 'Double-shot local single-origin espresso with silky textured milk.' },
      { id: 'cf-long-black', name: 'Double Long Black', category: 'drinks', price: 5.2, heal: 12, buff: { type: 'speed', value: 1.14, duration: 90 }, dishModel: 'coffee', desc: 'Crisp, aromatic black coffee for serious city sprinting.' },
      { id: 'cf-eggs-bene', name: 'Smoked Salmon Eggs Benedict', category: 'mains', price: 24.5, heal: 56, buff: { type: 'stamina', value: 1.25, duration: 110 }, dishModel: 'plate', desc: 'Two poached free-range eggs, Akaroa smoked salmon & hollandaise on brioche.' },
      { id: 'cf-smashed-avo', name: 'Smashed Avo on Sourdough', category: 'mains', price: 21.0, heal: 48, buff: { type: 'speed', value: 1.1, duration: 85 }, dishModel: 'plate', desc: 'Northland avocado, whipped feta, dukkah & poached egg on toasted sourdough.' },
      { id: 'cf-almond-croissant', name: 'Twice-Baked Almond Croissant', category: 'desserts', price: 8.5, heal: 24, buff: null, dishModel: 'pastry', desc: 'Golden laminated pastry filled with frangipane & toasted flaked almonds.' },
      { id: 'cf-cheese-scone', name: 'Warm Cheese Scone', category: 'sides', price: 6.8, heal: 22, buff: null, dishModel: 'pastry', desc: 'Classic Kiwi café cheddar & cayenne scone served with whipped butter.' },
    ],
  },
  bistro: {
    title: 'Auckland Harbourside Bistro',
    subtitle: 'Seasonal Aotearoa dining, prime cuts & Pacific seafood',
    items: [
      { id: 'bs-eye-fillet', name: 'NZ Grass-Fed Eye Fillet', category: 'mains', price: 44.0, heal: 65, buff: { type: 'armor', value: 30, duration: 150 }, dishModel: 'plate', desc: 'Chargrilled Hawke’s Bay beef tenderloin, red wine jus & duck-fat potatoes.' },
      { id: 'bs-market-fish', name: 'Pan-Seared Hauraki Snapper', category: 'mains', price: 38.0, heal: 60, buff: { type: 'stamina', value: 1.3, duration: 130 }, dishModel: 'plate', desc: 'Line-caught local snapper with kumara mash, caper butter & greens.' },
      { id: 'bs-lamb-rack', name: 'High Country Lamb Rack', category: 'mains', price: 42.0, heal: 64, buff: { type: 'armor', value: 28, duration: 140 }, dishModel: 'plate', desc: 'Herb-crusted NZ lamb rack with minted pea purée and roasted shallots.' },
      { id: 'bs-truffle-fries', name: 'Parmesan Truffle Fries', category: 'sides', price: 13.0, heal: 24, buff: null, dishModel: 'fries', desc: 'Hand-cut shoestring fries finished with truffle oil & aged parmesan.' },
      { id: 'bs-pavlova', name: 'Kiwifruit & Passionfruit Pavlova', category: 'desserts', price: 16.0, heal: 26, buff: { type: 'speed', value: 1.12, duration: 80 }, dishModel: 'pastry', desc: 'Crisp meringue, whipped cream & fresh Aotearoa fruit.' },
      { id: 'bs-craft-ipa', name: 'Garage Project Hazy IPA', category: 'drinks', price: 13.5, heal: 16, buff: { type: 'armor', value: 12, duration: 80 }, dishModel: 'beer', desc: 'Juicy Nelson-hopped NZ craft beer poured fresh from the tap.' },
    ],
  },
  pub: {
    title: 'Auckland Local Pub & Tavern',
    subtitle: 'Cold NZ pints, hearty pub pies & late-night grub',
    items: [
      { id: 'pub-steak-pie', name: 'Gourmet Steak & Cheese Pie', category: 'mains', price: 18.5, heal: 50, buff: { type: 'armor', value: 20, duration: 100 }, dishModel: 'pastry', desc: 'Slow-braised stout beef & aged cheddar in flaky golden pastry with mash.' },
      { id: 'pub-fish-chips', name: 'Beer-Battered Fish & Chips', category: 'mains', price: 24.0, heal: 54, buff: { type: 'stamina', value: 1.2, duration: 100 }, dishModel: 'fishchips', desc: 'Crisp Monteith’s-battered snapper, chunky chips, tartare & lemon.' },
      { id: 'pub-wedges', name: 'Loaded Bacon & Cheese Wedges', category: 'sides', price: 15.0, heal: 34, buff: null, dishModel: 'fries', desc: 'Crispy wedges smothered in melted cheddar, streaky bacon & sour cream.' },
      { id: 'pub-burger', name: 'Smokehouse Brisket Burger', category: 'mains', price: 23.5, heal: 56, buff: { type: 'armor', value: 22, duration: 110 }, dishModel: 'burger', desc: '12-hour smoked beef brisket, slaw, pickles & house bourbon glaze.' },
      { id: 'pub-export-gold', name: 'Export Gold Pint', category: 'drinks', price: 11.5, heal: 14, buff: { type: 'armor', value: 14, duration: 85 }, dishModel: 'beer', desc: 'Classic crisp New Zealand lager served ice cold.' },
      { id: 'pub-panhead', name: 'Panhead Supercharger APA', category: 'drinks', price: 13.0, heal: 16, buff: { type: 'speed', value: 1.09, duration: 75 }, dishModel: 'beer', desc: 'Bold hoppy Kiwi pale ale brewed for a late night in town.' },
    ],
  },
  fishandchips: {
    title: 'Auckland Fish & Chips',
    subtitle: 'Fresh Hauraki Gulf snapper, golden scoops & Kiwi takeaways',
    items: [
      { id: 'fc-snapper-chips', name: 'Snapper & Scoop of Chips', category: 'mains', price: 14.5, heal: 52, buff: { type: 'stamina', value: 1.22, duration: 100 }, dishModel: 'fishchips', desc: 'Fresh beer-battered Hauraki snapper wrapped in paper with a generous scoop.' },
      { id: 'fc-blue-cod', name: 'Blue Cod & Chips', category: 'mains', price: 16.5, heal: 56, buff: { type: 'armor', value: 18, duration: 100 }, dishModel: 'fishchips', desc: 'Sweet flaky South Island blue cod with crispy golden chips & lemon.' },
      { id: 'fc-mussel-fritter', name: 'Green-Lipped Mussel Fritter', category: 'sides', price: 5.5, heal: 22, buff: null, dishModel: 'plate', desc: 'Plump NZ green-lipped mussels folded into a savoury herb batter.' },
      { id: 'fc-pineapple-fritter', name: 'Cinnamon Pineapple Fritter', category: 'desserts', price: 4.0, heal: 16, buff: { type: 'speed', value: 1.08, duration: 50 }, dishModel: 'pastry', desc: 'Golden battered pineapple ring dusted in cinnamon sugar.' },
      { id: 'fc-lp-can', name: 'Chilled L&P Can', category: 'drinks', price: 3.5, heal: 10, buff: { type: 'stamina', value: 1.15, duration: 50 }, dishModel: 'drink', desc: 'Iconic Lemon & Paeroa — pairs with fish & chips since 1907.' },
    ],
  },
  gelato: {
    title: 'Auckland Artisan Gelato',
    subtitle: 'Small-batch NZ dairy gelato, Hokey Pokey & handmade waffle cones',
    items: [
      { id: 'gl-hokey-pokey', name: 'Hokey Pokey Double Scoop', category: 'desserts', price: 8.5, heal: 26, buff: { type: 'speed', value: 1.14, duration: 75 }, dishModel: 'icecream', desc: 'Rich NZ vanilla bean gelato packed with crunchy golden honeycomb toffee.' },
      { id: 'gl-whittakers', name: "Whittaker's Dark Chocolate", category: 'desserts', price: 8.5, heal: 26, buff: { type: 'stamina', value: 1.2, duration: 75 }, dishModel: 'icecream', desc: 'Intense velvety dark Ghana chocolate crafted in small batches.' },
      { id: 'gl-boysenberry', name: 'Nelson Boysenberry Swirl', category: 'desserts', price: 8.0, heal: 24, buff: { type: 'speed', value: 1.12, duration: 70 }, dishModel: 'icecream', desc: 'Tangy South Island boysenberry ripple folded through fresh cream.' },
      { id: 'gl-affogato', name: 'Espresso Affogato', category: 'drinks', price: 9.5, heal: 22, buff: { type: 'speed', value: 1.15, duration: 85 }, dishModel: 'coffee', desc: 'Fior di latte gelato drowned in a hot shot of locally roasted espresso.' },
    ],
  },
};

// Suburb inference centers within DETAIL
const SUBURB_CENTERS = [
  { name: 'Wynyard Quarter', lat: -36.8415, lon: 174.7568, r: 0.0045 },
  { name: 'Viaduct Harbour', lat: -36.8432, lon: 174.7622, r: 0.0038 },
  { name: 'Britomart', lat: -36.8445, lon: 174.7688, r: 0.0035 },
  { name: 'Ponsonby', lat: -36.8545, lon: 174.7460, r: 0.0085 },
  { name: 'Herne Bay', lat: -36.8465, lon: 174.7385, r: 0.0060 },
  { name: 'Karangahape Road', lat: -36.8580, lon: 174.7595, r: 0.0042 },
  { name: 'Parnell', lat: -36.8565, lon: 174.7820, r: 0.0075 },
  { name: 'Newmarket', lat: -36.8685, lon: 174.7775, r: 0.0075 },
  { name: 'Grafton', lat: -36.8615, lon: 174.7690, r: 0.0055 },
  { name: 'Mt Eden', lat: -36.8695, lon: 174.7610, r: 0.0065 },
  { name: 'Auckland CBD', lat: -36.8495, lon: 174.7645, r: 0.0120 },
];

function inferSuburb(lat, lon, tags = {}) {
  const raw = tags['addr:suburb'] || tags['addr:neighbourhood'];
  if (raw) return raw;
  let best = 'Auckland CBD';
  let bestD = Infinity;
  for (const s of SUBURB_CENTERS) {
    const d = Math.hypot(lat - s.lat, (lon - s.lon) * 0.8);
    if (d < s.r && d < bestD) {
      bestD = d;
      best = s.name;
    }
  }
  return best;
}

function slugify(str) {
  return String(str)
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 42);
}

function distM(a, b) {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

function inDetail(lat, lon) {
  return lat >= DETAIL.south + 0.0004 && lat <= DETAIL.north - 0.0004 &&
    lon >= DETAIL.west + 0.0004 && lon <= DETAIL.east - 0.0004;
}

// Verified real Auckland venues inside DETAIL (used as fallback if Overpass is unreachable,
// and to fill any missing iconic chains/categories cleanly)
const VERIFIED_AUCKLAND_VENUES = [
  // Famous chains
  { name: "McDonald's Queen St", brand: "McDonald's", category: 'fastfood', interiorStyle: 'fastfood', cuisine: 'Burgers & Fast Food', suburb: 'Auckland CBD', address: '260 Queen Street, Auckland CBD', lat: -36.8504, lon: 174.7644, hours: HOURS_24H, primaryColor: '#da291c', accentColor: '#ffc72c', menuId: 'mcdonalds', tagline: "I'm Lovin' It — Open 24/7" },
  { name: "McDonald's Britomart", brand: "McDonald's", category: 'fastfood', interiorStyle: 'fastfood', cuisine: 'Burgers & Fast Food', suburb: 'Britomart', address: '48 Queen Street, Auckland CBD', lat: -36.8453, lon: 174.7666, hours: HOURS_24H, primaryColor: '#da291c', accentColor: '#ffc72c', menuId: 'mcdonalds', tagline: '24/7 Macca’s by the Ferry Terminal' },
  { name: "McDonald's Newmarket", brand: "McDonald's", category: 'fastfood', interiorStyle: 'fastfood', cuisine: 'Burgers & Fast Food', suburb: 'Newmarket', address: '277 Broadway, Newmarket', lat: -36.8686, lon: 174.7779, hours: HOURS_24H, primaryColor: '#da291c', accentColor: '#ffc72c', menuId: 'mcdonalds', tagline: 'Broadway Late-Night Drive & Dine' },
  { name: 'KFC Quay Street', brand: 'KFC', category: 'fastfood', interiorStyle: 'fastfood', cuisine: 'Fried Chicken', suburb: 'Auckland CBD', address: '122 Quay Street, Auckland CBD', lat: -36.8442, lon: 174.7695, hours: HOURS_24H, primaryColor: '#e4002b', accentColor: '#ffffff', menuId: 'kfc', tagline: "Finger Lickin' Good on the Waterfront" },
  { name: 'KFC Fort Street', brand: 'KFC', category: 'fastfood', interiorStyle: 'fastfood', cuisine: 'Fried Chicken', suburb: 'Auckland CBD', address: '44 Fort Street, Auckland CBD', lat: -36.8465, lon: 174.7681, hours: HOURS_24H, primaryColor: '#e4002b', accentColor: '#ffffff', menuId: 'kfc', tagline: 'Secret 11 Herbs & Spices Late Night' },
  { name: 'Burger King Queen St', brand: 'Burger King', category: 'fastfood', interiorStyle: 'fastfood', cuisine: 'Flame-Grilled Burgers', suburb: 'Auckland CBD', address: '154 Queen Street, Auckland CBD', lat: -36.8482, lon: 174.7654, hours: HOURS_24H, primaryColor: '#d62300', accentColor: '#f5ebdc', menuId: 'burgerking', tagline: 'Flame-Grilled Whoppers on Queen St' },
  { name: 'Burger King Karangahape Rd', brand: 'Burger King', category: 'fastfood', interiorStyle: 'fastfood', cuisine: 'Flame-Grilled Burgers', suburb: 'Karangahape Road', address: '309 Karangahape Road, Auckland', lat: -36.8582, lon: 174.7582, hours: HOURS_24H, primaryColor: '#d62300', accentColor: '#f5ebdc', menuId: 'burgerking', tagline: 'Have It Your Way on K-Road' },
  { name: 'BurgerFuel Ponsonby', brand: 'BurgerFuel', category: 'fastfood', interiorStyle: 'fastfood', cuisine: 'Gourmet NZ Burgers', suburb: 'Ponsonby', address: '78 Ponsonby Road, Ponsonby', lat: -36.8568, lon: 174.7478, hours: HOURS_24H, primaryColor: '#5c2d91', accentColor: '#f7941d', menuId: 'burgerfuel', tagline: 'The Original 1995 Ponsonby Store' },
  { name: 'BurgerFuel Queen St', brand: 'BurgerFuel', category: 'fastfood', interiorStyle: 'fastfood', cuisine: 'Gourmet NZ Burgers', suburb: 'Auckland CBD', address: '291 Queen Street, Auckland CBD', lat: -36.8518, lon: 174.7641, hours: HOURS_24H, primaryColor: '#5c2d91', accentColor: '#f7941d', menuId: 'burgerfuel', tagline: 'Fuel for the Human Engine' },
  { name: "Sal's Authentic New York Pizza Queen St", brand: "Sal's Authentic New York Pizza", category: 'fastfood', interiorStyle: 'fastfood', cuisine: 'New York Pizza', suburb: 'Auckland CBD', address: '246 Queen Street, Auckland CBD', lat: -36.8498, lon: 174.7649, hours: HOURS_24H, primaryColor: '#b71c1c', accentColor: '#f9a825', menuId: 'sals', tagline: 'Giant New York Slices Since 2009' },
  { name: "Sal's Authentic New York Pizza Ponsonby", brand: "Sal's Authentic New York Pizza", category: 'fastfood', interiorStyle: 'fastfood', cuisine: 'New York Pizza', suburb: 'Ponsonby', address: '136 Ponsonby Road, Ponsonby', lat: -36.8549, lon: 174.7466, hours: HOURS_24H, primaryColor: '#b71c1c', accentColor: '#f9a825', menuId: 'sals', tagline: 'Authentic NY Pizza on Ponsonby Rd' },
  { name: 'Subway Victoria St', brand: 'Subway', category: 'fastfood', interiorStyle: 'fastfood', cuisine: 'Fresh Subs & Wraps', suburb: 'Auckland CBD', address: '55 Victoria Street West, Auckland CBD', lat: -36.8489, lon: 174.7634, hours: HOURS_DINING, primaryColor: '#008c15', accentColor: '#ffc600', menuId: 'subway', tagline: 'Eat Fresh by the Sky Tower' },
  { name: 'Subway Symonds St', brand: 'Subway', category: 'fastfood', interiorStyle: 'fastfood', cuisine: 'Fresh Subs & Wraps', suburb: 'Grafton', address: '62 Symonds Street, Grafton', lat: -36.8557, lon: 174.7681, hours: HOURS_DINING, primaryColor: '#008c15', accentColor: '#ffc600', menuId: 'subway', tagline: 'Fresh Toasted Subs for Uni & City' },
  { name: "Domino's Pizza Symonds St", brand: "Domino's Pizza", category: 'fastfood', interiorStyle: 'fastfood', cuisine: 'Delivery & Takeaway Pizza', suburb: 'Grafton', address: '110 Symonds Street, Grafton', lat: -36.8588, lon: 174.7662, hours: HOURS_24H, primaryColor: '#006491', accentColor: '#e31837', menuId: 'dominos', tagline: 'Late-Night Hot Pizza on Symonds St' },
  { name: "Domino's Pizza Ponsonby", brand: "Domino's Pizza", category: 'fastfood', interiorStyle: 'fastfood', cuisine: 'Delivery & Takeaway Pizza', suburb: 'Ponsonby', address: '234 Ponsonby Road, Ponsonby', lat: -36.8511, lon: 174.7448, hours: HOURS_24H, primaryColor: '#006491', accentColor: '#e31837', menuId: 'dominos', tagline: 'Piping Hot Pizzas in Ponsonby' },
  { name: 'Gong Cha Lorne St', brand: 'Gong Cha', category: 'cafe', interiorStyle: 'asian', cuisine: 'Taiwanese Bubble Tea', suburb: 'Auckland CBD', address: '28 Lorne Street, Auckland CBD', lat: -36.8495, lon: 174.7667, hours: HOURS_DINING, primaryColor: '#8e1b22', accentColor: '#f3d5a5', menuId: 'gongcha', tagline: 'Freshly Brewed Taiwanese Bubble Tea' },
  { name: 'Gong Cha Newmarket', brand: 'Gong Cha', category: 'cafe', interiorStyle: 'asian', cuisine: 'Taiwanese Bubble Tea', suburb: 'Newmarket', address: '309 Broadway, Newmarket', lat: -36.8698, lon: 174.7777, hours: HOURS_DINING, primaryColor: '#8e1b22', accentColor: '#f3d5a5', menuId: 'gongcha', tagline: 'Brown Sugar Pearls on Broadway' },
  { name: 'Starbucks Queen St', brand: 'Starbucks', category: 'cafe', interiorStyle: 'cafe', cuisine: 'Coffeehouse & Frappuccinos', suburb: 'Auckland CBD', address: '310 Queen Street, Auckland CBD', lat: -36.8524, lon: 174.7636, hours: HOURS_CAFE, primaryColor: '#00704a', accentColor: '#d4e9e2', menuId: 'starbucks', tagline: 'Handcrafted Coffee Opposite Aotea Square' },
  { name: "Nando's Queen St", brand: "Nando's", category: 'restaurant', interiorStyle: 'bistro', cuisine: 'PERi-PERi Flame-Grilled Chicken', suburb: 'Auckland CBD', address: '350 Queen Street, Auckland CBD', lat: -36.8538, lon: 174.7632, hours: HOURS_DINING, primaryColor: '#c8102e', accentColor: '#f2a900', menuId: 'nandos', tagline: 'Flame-Grilled PERi-PERi Chicken' },
  { name: 'Hell Pizza Victoria St', brand: 'Hell Pizza', category: 'fastfood', interiorStyle: 'fastfood', cuisine: 'Gourmet NZ Pizza', suburb: 'Auckland CBD', address: '115 Victoria Street West, Auckland CBD', lat: -36.8487, lon: 174.7606, hours: HOURS_24H, primaryColor: '#1a1a1a', accentColor: '#d90429', menuId: 'hellpizza', tagline: 'Wicked NZ Pizzas Until Midnight' },
  { name: 'Hell Pizza Ponsonby', brand: 'Hell Pizza', category: 'fastfood', interiorStyle: 'fastfood', cuisine: 'Gourmet NZ Pizza', suburb: 'Ponsonby', address: '175 Ponsonby Road, Ponsonby', lat: -36.8531, lon: 174.7457, hours: HOURS_24H, primaryColor: '#1a1a1a', accentColor: '#d90429', menuId: 'hellpizza', tagline: 'Fresh from the Fires of New Zealand' },
  { name: 'Tank Juice Commercial Bay', brand: 'Tank Juice', category: 'cafe', interiorStyle: 'cafe', cuisine: 'Smoothies, Juices & Wraps', suburb: 'Auckland CBD', address: '7 Queen Street, Commercial Bay', lat: -36.8442, lon: 174.7662, hours: HOURS_CAFE, primaryColor: '#56ab2f', accentColor: '#f7d046', menuId: 'tankjuice', tagline: 'Real Fruit Smoothies & Fresh Wraps' },

  // Iconic local Auckland restaurants & bistros
  { name: 'Depot Eatery & Oyster Bar', brand: 'Depot Eatery', category: 'restaurant', interiorStyle: 'bistro', cuisine: 'Modern NZ Bistro', suburb: 'Auckland CBD', address: '86 Federal Street, Auckland CBD', lat: -36.8489, lon: 174.7628, hours: HOURS_DINING, primaryColor: '#2b2d42', accentColor: '#e09f3e', menuId: 'bistro', tagline: 'Al Brown’s Fast-Paced Kiwi Oyster Bar' },
  { name: 'Amano', brand: 'Amano', category: 'restaurant', interiorStyle: 'bistro', cuisine: 'Artisan Italian & Bakery', suburb: 'Britomart', address: '66-68 Tyler Street, Britomart', lat: -36.8444, lon: 174.7681, hours: HOURS_DINING, primaryColor: '#3a4a3f', accentColor: '#d9b99b', menuId: 'bistro', tagline: 'Seasonal NZ Produce & Handcrafted Pasta' },
  { name: 'Soul Bar & Bistro', brand: 'Soul Bar', category: 'restaurant', interiorStyle: 'bistro', cuisine: 'Harbourside Seafood Bistro', suburb: 'Viaduct Harbour', address: '16-18 Lower Hobson Street, Viaduct Harbour', lat: -36.8431, lon: 174.7624, hours: HOURS_DINING, primaryColor: '#1d3557', accentColor: '#e6b89c', menuId: 'bistro', tagline: 'Iconic Viaduct Harbour Waterfront Dining' },
  { name: 'Baduzzi', brand: 'Baduzzi', category: 'restaurant', interiorStyle: 'bistro', cuisine: 'Italian Meatballs & Seafood', suburb: 'Wynyard Quarter', address: '10-26 Jellicoe Street, Wynyard Quarter', lat: -36.8414, lon: 174.7568, hours: HOURS_DINING, primaryColor: '#4a1c1c', accentColor: '#e8c547', menuId: 'bistro', tagline: 'North Wharf Italian Classics' },
  { name: 'Prego', brand: 'Prego', category: 'restaurant', interiorStyle: 'bistro', cuisine: 'Ponsonby Italian Institution', suburb: 'Ponsonby', address: '226 Ponsonby Road, Ponsonby', lat: -36.8515, lon: 174.7450, hours: HOURS_DINING, primaryColor: '#264653', accentColor: '#e9c46a', menuId: 'bistro', tagline: 'Ponsonby’s Beloved Italian Since 1986' },
  { name: 'Cibo', brand: 'Cibo', category: 'restaurant', interiorStyle: 'bistro', cuisine: 'Contemporary NZ Fine Dining', suburb: 'Parnell', address: '91 St Georges Bay Road, Parnell', lat: -36.8529, lon: 174.7824, hours: HOURS_DINING, primaryColor: '#3d2c2e', accentColor: '#f2cc8f', menuId: 'bistro', tagline: 'Parnell’s Iconic Garden Courtyard Bistro' },

  // Specialty Cafes
  { name: 'Chuffed Coffee', brand: 'Chuffed', category: 'cafe', interiorStyle: 'cafe', cuisine: 'Specialty Coffee & Brunch', suburb: 'Auckland CBD', address: '43 High Street, Auckland CBD', lat: -36.8473, lon: 174.7667, hours: HOURS_CAFE, primaryColor: '#3e2723', accentColor: '#d7a86e', menuId: 'cafe', tagline: 'Hidden Courtyard Espresso off High St' },
  { name: 'Best Ugly Bagels City Works', brand: 'Best Ugly Bagels', category: 'cafe', interiorStyle: 'cafe', cuisine: 'Wood-Fired Montreal Bagels', suburb: 'Auckland CBD', address: '90 Wellesley Street West, Auckland CBD', lat: -36.8498, lon: 174.7582, hours: HOURS_CAFE, primaryColor: '#c0392b', accentColor: '#f5e6cc', menuId: 'cafe', tagline: 'Hand-Rolled Wood-Fired Bagels & Coffee' },
  { name: 'Allpress Espresso Roastery', brand: 'Allpress', category: 'cafe', interiorStyle: 'cafe', cuisine: 'Auckland Coffee Roastery', suburb: 'Auckland CBD', address: '8 Drake Street, Freemans Bay', lat: -36.8492, lon: 174.7549, hours: HOURS_CAFE, primaryColor: '#2c2c2c', accentColor: '#c89b3c', menuId: 'cafe', tagline: 'Hot-Air Roasted Auckland Coffee Pioneers' },
  { name: 'Orphan’s Kitchen', brand: "Orphan's Kitchen", category: 'cafe', interiorStyle: 'cafe', cuisine: 'Artisan Brunch & Crumpets', suburb: 'Ponsonby', address: '118 Ponsonby Road, Ponsonby', lat: -36.8556, lon: 174.7471, hours: HOURS_CAFE, primaryColor: '#4a5759', accentColor: '#edafb8', menuId: 'cafe', tagline: 'Wood-Fired Brunch & Rooftop Honey' },
  { name: 'Winona Forever', brand: 'Winona Forever', category: 'cafe', interiorStyle: 'cafe', cuisine: 'Parnell Brunch & Cabinet Cakes', suburb: 'Parnell', address: '100 Parnell Road, Parnell', lat: -36.8525, lon: 174.7801, hours: HOURS_CAFE, primaryColor: '#6d597a', accentColor: '#f4a261', menuId: 'cafe', tagline: 'Iconic Parnell Brunch & Flat Whites' },
  { name: 'Daily Bread Ponsonby', brand: 'Daily Bread', category: 'cafe', interiorStyle: 'cafe', cuisine: 'Sourdough Bakery & Coffee', suburb: 'Ponsonby', address: '43 Ponsonby Road, Ponsonby', lat: -36.8580, lon: 174.7484, hours: HOURS_CAFE, primaryColor: '#7f4f24', accentColor: '#ede0d4', menuId: 'cafe', tagline: 'Award-Winning Sourdough & Cardamom Buns' },

  // Asian eateries (Chinese, Japanese, Thai, Korean, Vietnamese, Indian)
  { name: 'Eden Noodles CBD', brand: 'Eden Noodles', category: 'asian', interiorStyle: 'asian', cuisine: 'Sichuan Noodles & Dumplings', suburb: 'Auckland CBD', address: '105 Queen Street, Auckland CBD', lat: -36.8470, lon: 174.7658, hours: HOURS_DINING, primaryColor: '#9b2226', accentColor: '#ee9b00', menuId: 'chinese', tagline: 'Auckland’s Famous Dumplings in Spicy Sauce' },
  { name: 'Grand Harbour Chinese', brand: 'Grand Harbour', category: 'asian', interiorStyle: 'asian', cuisine: 'Cantonese Yum Cha & Seafood', suburb: 'Viaduct Harbour', address: '18 Viaduct Harbour Avenue, Auckland CBD', lat: -36.8443, lon: 174.7610, hours: HOURS_DINING, primaryColor: '#8b0000', accentColor: '#f4c430', menuId: 'chinese', tagline: 'Harbourside Yum Cha & Roast Duck' },
  { name: 'Tanpopo Ramen', brand: 'Tanpopo Ramen', category: 'asian', interiorStyle: 'asian', cuisine: 'Japanese Tonkotsu Ramen', suburb: 'Auckland CBD', address: '13 Anzac Avenue, Auckland CBD', lat: -36.8470, lon: 174.7706, hours: HOURS_DINING, primaryColor: '#b22222', accentColor: '#f7d08a', menuId: 'japanese', tagline: 'Authentic Hokkaido Ramen on Anzac Ave' },
  { name: 'Ramen Takara Ponsonby', brand: 'Ramen Takara', category: 'asian', interiorStyle: 'asian', cuisine: 'Japanese Ramen & Izakaya', suburb: 'Ponsonby', address: '4 Brown Street, Ponsonby', lat: -36.8562, lon: 174.7466, hours: HOURS_DINING, primaryColor: '#7b2cbf', accentColor: '#ffbe0b', menuId: 'japanese', tagline: 'Rich Tonkotsu & Crispy Gyoza in Ponsonby' },
  { name: 'Ken Yakitori Bar', brand: 'Ken Yakitori', category: 'asian', interiorStyle: 'asian', cuisine: 'Japanese Izakaya & Sushi', suburb: 'Auckland CBD', address: '89 Anzac Avenue, Auckland CBD', lat: -36.8493, lon: 174.7717, hours: HOURS_DINING, primaryColor: '#3d0814', accentColor: '#f28482', menuId: 'japanese', tagline: 'Charcoal-Grilled Skewers & Cold Asahi' },
  { name: 'Saigon Kingdom', brand: 'Saigon Kingdom', category: 'asian', interiorStyle: 'asian', cuisine: 'Vietnamese Pho & Banh Mi', suburb: 'Newmarket', address: '170 Broadway, Newmarket', lat: -36.8662, lon: 174.7775, hours: HOURS_DINING, primaryColor: '#2b9348', accentColor: '#ffd166', menuId: 'vietnamese', tagline: '12-Hour Beef Pho & Crispy Pork Banh Mi' },
  { name: 'Try It Out K-Road', brand: 'Pho Kitchen', category: 'asian', interiorStyle: 'asian', cuisine: 'Vietnamese Street Food', suburb: 'Karangahape Road', address: '198 Karangahape Road, Auckland', lat: -36.8581, lon: 174.7606, hours: HOURS_DINING, primaryColor: '#1b4332', accentColor: '#f4d35e', menuId: 'vietnamese', tagline: 'Steaming Bowls of Pho on K-Road' },
  { name: 'Zap 2 Thai', brand: 'Zap Thai', category: 'asian', interiorStyle: 'asian', cuisine: 'Thai Street Kitchen', suburb: 'Karangahape Road', address: '427 Karangahape Road, Auckland', lat: -36.8576, lon: 174.7556, hours: HOURS_DINING, primaryColor: '#9d0208', accentColor: '#ffba08', menuId: 'thai', tagline: 'Fiery Pad Thai & Curries on K-Road' },
  { name: 'Blue Elephant Thai', brand: 'Blue Elephant', category: 'asian', interiorStyle: 'asian', cuisine: 'Royal Thai Cuisine', suburb: 'Parnell', address: '237 Parnell Road, Parnell', lat: -36.8554, lon: 174.7812, hours: HOURS_DINING, primaryColor: '#1d3557', accentColor: '#e9c46a', menuId: 'thai', tagline: 'Aromatic Thai Dining in Parnell Village' },
  { name: 'Pocha Korean Bar', brand: 'Pocha', category: 'asian', interiorStyle: 'asian', cuisine: 'Korean Fried Chicken & Stew', suburb: 'Auckland CBD', address: '50 Kitchener Street, Auckland CBD', lat: -36.8490, lon: 174.7676, hours: HOURS_PUB, primaryColor: '#b5179e', accentColor: '#ffbe0b', menuId: 'korean', tagline: 'Late-Night Seoul Street Food & KFC' },
  { name: 'No.1 Chicken Grafton', brand: 'No.1 Chicken', category: 'asian', interiorStyle: 'asian', cuisine: 'Korean Fried Chicken', suburb: 'Grafton', address: '38 Khyber Pass Road, Grafton', lat: -36.8635, lon: 174.7674, hours: HOURS_DINING, primaryColor: '#d90429', accentColor: '#ffd60a', menuId: 'korean', tagline: 'Crispy Double-Fried Korean Chicken' },
  { name: 'Cassia', brand: 'Cassia', category: 'asian', interiorStyle: 'bistro', cuisine: 'Modern Indian Kitchen', suburb: 'Auckland CBD', address: '5 Fort Lane, Auckland CBD', lat: -36.8461, lon: 174.7672, hours: HOURS_DINING, primaryColor: '#7f1d1d', accentColor: '#f59e0b', menuId: 'indian', tagline: 'Award-Winning Modern Indian Dining' },
  { name: 'Oh Calcutta', brand: 'Oh Calcutta', category: 'asian', interiorStyle: 'asian', cuisine: 'North Indian & Tandoor', suburb: 'Parnell', address: '151 Parnell Road, Parnell', lat: -36.8538, lon: 174.7805, hours: HOURS_DINING, primaryColor: '#9a3412', accentColor: '#fbbf24', menuId: 'indian', tagline: 'Parnell’s Beloved Tandoori Kitchen' },

  // Fish & Chips, Gelato, Pubs & Bars
  { name: 'Auckland Fish Market', brand: 'Auckland Fish Market', category: 'restaurant', interiorStyle: 'fastfood', cuisine: 'Fresh Seafood & Fish & Chips', suburb: 'Wynyard Quarter', address: '22 Jellicoe Street, Wynyard Quarter', lat: -36.8424, lon: 174.7564, hours: HOURS_DINING, primaryColor: '#005f73', accentColor: '#94d2bd', menuId: 'fishandchips', tagline: 'Straight off the Hauraki Gulf Trawlers' },
  { name: 'The Fish & Chip Shop Mt Eden', brand: 'Mt Eden Takeaways', category: 'fastfood', interiorStyle: 'fastfood', cuisine: 'Classic Kiwi Fish & Chips', suburb: 'Mt Eden', address: '295 Mt Eden Road, Mt Eden', lat: -36.8692, lon: 174.7615, hours: HOURS_DINING, primaryColor: '#0a9396', accentColor: '#ee9b00', menuId: 'fishandchips', tagline: 'Golden Snapper & Scoops Wrapped in Paper' },
  { name: 'Giapo Ice Cream', brand: 'Giapo', category: 'cafe', interiorStyle: 'cafe', cuisine: 'Artisan NZ Gelato', suburb: 'Auckland CBD', address: '12 Gore Street, Auckland CBD', lat: -36.8458, lon: 174.7689, hours: HOURS_DINING, primaryColor: '#3c096c', accentColor: '#ff9e00', menuId: 'gelato', tagline: 'Haute Ice Cream & Hokey Pokey Creations' },
  { name: 'Duck Island Ice Cream Ponsonby', brand: 'Duck Island', category: 'cafe', interiorStyle: 'cafe', cuisine: 'Small-Batch NZ Ice Cream', suburb: 'Ponsonby', address: '182 Ponsonby Road, Ponsonby', lat: -36.8526, lon: 174.7455, hours: HOURS_DINING, primaryColor: '#e07a5f', accentColor: '#f2cc8f', menuId: 'gelato', tagline: 'Small-Batch Kiwi Ice Cream Parlour' },
  { name: 'The Occidental Belgian Beer Cafe', brand: 'The Occidental', category: 'pub', interiorStyle: 'bistro', cuisine: 'Pub Classics & Craft Beer', suburb: 'Auckland CBD', address: '6-8 Vulcan Lane, Auckland CBD', lat: -36.8473, lon: 174.7660, hours: HOURS_PUB, primaryColor: '#4a2511', accentColor: '#e0a96d', menuId: 'pub', tagline: 'Historic Vulcan Lane Pub & Mussels' },
  { name: 'The Shakespeare Hotel & Brewery', brand: 'The Shakespeare', category: 'pub', interiorStyle: 'bistro', cuisine: 'Microbrewery & Kiwi Pub Grub', suburb: 'Auckland CBD', address: '61 Albert Street, Auckland CBD', lat: -36.8469, lon: 174.7641, hours: HOURS_PUB, primaryColor: '#283618', accentColor: '#dda15e', menuId: 'pub', tagline: 'NZ’s Oldest Brewpub Since 1898' },
  { name: 'The Paddington', brand: 'The Paddington', category: 'pub', interiorStyle: 'bistro', cuisine: 'Sports Bar & Pub Classics', suburb: 'Parnell', address: '117 St Georges Bay Road, Parnell', lat: -36.8535, lon: 174.7834, hours: HOURS_PUB, primaryColor: '#1b263b', accentColor: '#e0e1dd', menuId: 'pub', tagline: 'Parnell’s Local for Cold Pints & Pies' },
  { name: 'Galbraith’s Alehouse', brand: "Galbraith's Alehouse", category: 'pub', interiorStyle: 'bistro', cuisine: 'Real Ales & Gastro Pub', suburb: 'Grafton', address: '2 Mt Eden Road, Grafton', lat: -36.8648, lon: 174.7640, hours: HOURS_PUB, primaryColor: '#3d2614', accentColor: '#c9a227', menuId: 'pub', tagline: 'Hand-Pulled Real Ales in Historic Grafton' },
];

function classifyOsmElement(el) {
  const tags = el.tags || {};
  const name = (tags.name || '').trim();
  if (!name || name.length < 2) return null;
  const lat = el.type === 'node' ? el.lat : el.center?.lat;
  const lon = el.type === 'node' ? el.lon : el.center?.lon;
  if (typeof lat !== 'number' || typeof lon !== 'number' || !inDetail(lat, lon)) return null;

  const amenity = (tags.amenity || '').toLowerCase();
  const cuisineRaw = (tags.cuisine || '').toLowerCase();
  const suburb = inferSuburb(lat, lon, tags);
  const street = tags['addr:street']
    ? `${tags['addr:housenumber'] ? tags['addr:housenumber'] + ' ' : ''}${tags['addr:street']}, ${suburb}`
    : `${suburb}, Auckland`;

  // Check known chains first
  for (const b of BRAND_DEFS) {
    if (b.match.test(name) || (tags.brand && b.match.test(tags.brand))) {
      const displayName = name.toLowerCase() === b.brand.toLowerCase()
        ? `${b.brand} ${suburb === 'Auckland CBD' ? (tags['addr:street'] || 'CBD') : suburb}`
        : name;
      return {
        brandKey: b.key,
        name: displayName,
        brand: b.brand,
        category: b.category,
        interiorStyle: b.interiorStyle,
        cuisine: b.cuisine,
        suburb,
        address: street,
        lat,
        lon,
        hours: b.hours,
        primaryColor: b.primaryColor,
        accentColor: b.accentColor,
        menuId: b.menuId,
        tagline: b.tagline,
        priority: 100,
      };
    }
  }

  // Classify non-chain local venues by amenity + cuisine
  if (amenity === 'pub' || amenity === 'bar') {
    return {
      brandKey: null,
      name,
      brand: name,
      category: 'pub',
      interiorStyle: 'bistro',
      cuisine: 'Kiwi Pub & Craft Beer',
      suburb,
      address: street,
      lat,
      lon,
      hours: HOURS_PUB,
      primaryColor: '#283618',
      accentColor: '#dda15e',
      menuId: 'pub',
      tagline: `Cold Pints & Pub Grub in ${suburb}`,
      priority: 40,
    };
  }

  if (/ice_cream|gelato/i.test(cuisineRaw) || /gelato|ice cream|giapo|duck island/i.test(name)) {
    return {
      brandKey: null,
      name,
      brand: name,
      category: 'cafe',
      interiorStyle: 'cafe',
      cuisine: 'Artisan NZ Gelato',
      suburb,
      address: street,
      lat,
      lon,
      hours: HOURS_DINING,
      primaryColor: '#6d597a',
      accentColor: '#f4a261',
      menuId: 'gelato',
      tagline: `Small-Batch Gelato in ${suburb}`,
      priority: 55,
    };
  }

  if (/fish_and_chips|seafood/i.test(cuisineRaw) || /fish\s*(&|and)\s*chip|takeaway/i.test(name)) {
    return {
      brandKey: null,
      name,
      brand: name,
      category: 'fastfood',
      interiorStyle: 'fastfood',
      cuisine: 'Kiwi Fish & Chips',
      suburb,
      address: street,
      lat,
      lon,
      hours: HOURS_DINING,
      primaryColor: '#005f73',
      accentColor: '#94d2bd',
      menuId: 'fishandchips',
      tagline: `Fresh Snapper & Chips in ${suburb}`,
      priority: 55,
    };
  }

  if (/chinese|cantonese|sichuan|dumpling|dim_sum/i.test(cuisineRaw) || /dumpling|noodle|yum cha|canton/i.test(name)) {
    return {
      brandKey: null,
      name,
      brand: name,
      category: 'asian',
      interiorStyle: 'asian',
      cuisine: 'Chinese Noodles & Dumplings',
      suburb,
      address: street,
      lat,
      lon,
      hours: HOURS_DINING,
      primaryColor: '#9b2226',
      accentColor: '#ee9b00',
      menuId: 'chinese',
      tagline: `Hand-Pulled Noodles & Dumplings in ${suburb}`,
      priority: 50,
    };
  }

  if (/japanese|ramen|sushi|izakaya/i.test(cuisineRaw) || /ramen|sushi|yakitori|izakaya|katsu/i.test(name)) {
    return {
      brandKey: null,
      name,
      brand: name,
      category: 'asian',
      interiorStyle: 'asian',
      cuisine: 'Japanese Ramen & Sushi',
      suburb,
      address: street,
      lat,
      lon,
      hours: HOURS_DINING,
      primaryColor: '#b22222',
      accentColor: '#f7d08a',
      menuId: 'japanese',
      tagline: `Authentic Japanese Kitchen in ${suburb}`,
      priority: 50,
    };
  }

  if (/thai/i.test(cuisineRaw) || /\bthai\b/i.test(name)) {
    return {
      brandKey: null,
      name,
      brand: name,
      category: 'asian',
      interiorStyle: 'asian',
      cuisine: 'Thai Street Kitchen',
      suburb,
      address: street,
      lat,
      lon,
      hours: HOURS_DINING,
      primaryColor: '#9d0208',
      accentColor: '#ffba08',
      menuId: 'thai',
      tagline: `Wok-Fired Thai Classics in ${suburb}`,
      priority: 48,
    };
  }

  if (/korean/i.test(cuisineRaw) || /korean|pocha|bibimbap|kimchi/i.test(name)) {
    return {
      brandKey: null,
      name,
      brand: name,
      category: 'asian',
      interiorStyle: 'asian',
      cuisine: 'Korean Fried Chicken & BBQ',
      suburb,
      address: street,
      lat,
      lon,
      hours: HOURS_DINING,
      primaryColor: '#d90429',
      accentColor: '#ffd60a',
      menuId: 'korean',
      tagline: `Seoul Street Food in ${suburb}`,
      priority: 48,
    };
  }

  if (/vietnamese|pho/i.test(cuisineRaw) || /\bpho\b|saigon|viet|banh mi/i.test(name)) {
    return {
      brandKey: null,
      name,
      brand: name,
      category: 'asian',
      interiorStyle: 'asian',
      cuisine: 'Vietnamese Pho & Banh Mi',
      suburb,
      address: street,
      lat,
      lon,
      hours: HOURS_DINING,
      primaryColor: '#2b9348',
      accentColor: '#ffd166',
      menuId: 'vietnamese',
      tagline: `Aromatic Vietnamese Bowls in ${suburb}`,
      priority: 48,
    };
  }

  if (/indian|curry/i.test(cuisineRaw) || /indian|tandoor|curry|masala|cassia|calcutta/i.test(name)) {
    return {
      brandKey: null,
      name,
      brand: name,
      category: 'asian',
      interiorStyle: 'asian',
      cuisine: 'Indian Tandoor & Curry',
      suburb,
      address: street,
      lat,
      lon,
      hours: HOURS_DINING,
      primaryColor: '#9a3412',
      accentColor: '#fbbf24',
      menuId: 'indian',
      tagline: `Rich Spices & Clay-Oven Naan in ${suburb}`,
      priority: 48,
    };
  }

  if (amenity === 'cafe' || /coffee/i.test(cuisineRaw)) {
    return {
      brandKey: null,
      name,
      brand: name,
      category: 'cafe',
      interiorStyle: 'cafe',
      cuisine: 'Specialty Coffee & Brunch',
      suburb,
      address: street,
      lat,
      lon,
      hours: HOURS_CAFE,
      primaryColor: '#3e2723',
      accentColor: '#d7a86e',
      menuId: 'cafe',
      tagline: `Locally Roasted Coffee in ${suburb}`,
      priority: 35,
    };
  }

  if (amenity === 'restaurant') {
    return {
      brandKey: null,
      name,
      brand: name,
      category: 'restaurant',
      interiorStyle: 'bistro',
      cuisine: 'Contemporary NZ Dining',
      suburb,
      address: street,
      lat,
      lon,
      hours: HOURS_DINING,
      primaryColor: '#264653',
      accentColor: '#e9c46a',
      menuId: 'bistro',
      tagline: `Seasonal Aotearoa Dining in ${suburb}`,
      priority: 35,
    };
  }

  return null;
}

async function fetchFromOverpass() {
  const bb = `${DETAIL.south.toFixed(5)},${DETAIL.west.toFixed(5)},${DETAIL.north.toFixed(5)},${DETAIL.east.toFixed(5)}`;
  const query = `[out:json][timeout:45];(node["amenity"~"^(restaurant|fast_food|cafe|pub|bar)$"]["name"](${bb});way["amenity"~"^(restaurant|fast_food|cafe|pub|bar)$"]["name"](${bb}););out center tags;`;

  for (let attempt = 1; attempt <= 2; attempt++) {
    for (const ep of ENDPOINTS) {
      try {
        console.log(`Querying ${ep} (attempt ${attempt})...`);
        const res = await fetch(ep, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            'User-Agent': 'slop-auckland-build/1.0 (three.js city sim)',
          },
          body: 'data=' + encodeURIComponent(query),
          signal: AbortSignal.timeout(25000),
        });
        if (res.status === 200) {
          const text = await res.text();
          const data = JSON.parse(text);
          if (Array.isArray(data.elements) && data.elements.length > 50) {
            console.log(`Overpass succeeded: ${data.elements.length} raw elements from ${ep}`);
            return data.elements;
          }
          console.log(`  ${ep} returned remark or too few elements`);
        } else {
          console.log(`  ${ep} -> HTTP ${res.status}`);
        }
      } catch (err) {
        console.log(`  ${ep} -> ${err.message}`);
      }
      await new Promise((r) => setTimeout(r, 1500));
    }
  }
  return null;
}

function enrichAndFinalize(list) {
  const usedIds = new Set();
  return list.map((v) => {
    const [wx, wz] = toWorld(v.lon, v.lat);
    let id = slugify(v.name);
    if (usedIds.has(id)) {
      let n = 2;
      while (usedIds.has(`${id}-${n}`)) n++;
      id = `${id}-${n}`;
    }
    usedIds.add(id);
    return {
      id,
      name: v.name,
      brand: v.brand,
      category: v.category,
      interiorStyle: v.interiorStyle,
      cuisine: v.cuisine,
      suburb: v.suburb,
      address: v.address,
      x: Math.round(wx * 10) / 10,
      z: Math.round(wz * 10) / 10,
      lat: Math.round(v.lat * 1e6) / 1e6,
      lon: Math.round(v.lon * 1e6) / 1e6,
      hours: v.hours,
      primaryColor: v.primaryColor,
      accentColor: v.accentColor,
      menuId: v.menuId,
      tagline: v.tagline,
    };
  });
}

function selectCuratedFromOsm(elements) {
  const candidates = [];
  for (const el of elements) {
    const c = classifyOsmElement(el);
    if (!c) continue;
    const [wx, wz] = toWorld(c.lon, c.lat);
    candidates.push({ ...c, x: wx, z: wz });
  }

  const selected = [];
  const brandCounts = new Map();
  const menuCounts = new Map();

  const canPlace = (cand, minAny = 65, minSameBrand = 140) => {
    for (const s of selected) {
      const d = distM(cand, s);
      if (d < minAny) return false;
      if (cand.brand === s.brand && d < minSameBrand) return false;
    }
    return true;
  };

  // 1. Pick famous chains first (up to maxBranches each, >= 140m apart)
  for (const def of BRAND_DEFS) {
    const matches = candidates.filter((c) => c.brandKey === def.key);
    for (const m of matches) {
      const count = brandCounts.get(def.key) || 0;
      if (count >= def.maxBranches) break;
      if (!canPlace(m, 65, 140)) continue;
      selected.push(m);
      brandCounts.set(def.key, count + 1);
      menuCounts.set(m.menuId, (menuCounts.get(m.menuId) || 0) + 1);
    }
  }

  // 2. Ensure category & cuisine diversity from live OSM across suburbs
  const desiredMenus = [
    ['chinese', 2],
    ['japanese', 3],
    ['thai', 2],
    ['korean', 2],
    ['vietnamese', 2],
    ['indian', 2],
    ['fishandchips', 2],
    ['gelato', 2],
    ['pub', 4],
    ['cafe', 6],
    ['bistro', 7],
  ];

  for (const [menuId, target] of desiredMenus) {
    const pool = candidates.filter((c) => !c.brandKey && c.menuId === menuId);
    // Prefer spreading across different suburbs
    const seenSuburbs = new Set(selected.filter((s) => s.menuId === menuId).map((s) => s.suburb));
    pool.sort((a, b) => {
      const aNew = seenSuburbs.has(a.suburb) ? 1 : 0;
      const bNew = seenSuburbs.has(b.suburb) ? 1 : 0;
      if (aNew !== bNew) return aNew - bNew;
      return b.priority - a.priority;
    });
    for (const c of pool) {
      if ((menuCounts.get(menuId) || 0) >= target) break;
      if (selected.length >= 52) break;
      if (!canPlace(c, 75, 150)) continue;
      selected.push(c);
      seenSuburbs.add(c.suburb);
      menuCounts.set(menuId, (menuCounts.get(menuId) || 0) + 1);
    }
  }

  // 3. Top up with verified iconic Auckland venues if any key brand/menu is missing or count < 50
  for (const v of VERIFIED_AUCKLAND_VENUES) {
    if (selected.length >= 52) break;
    const [wx, wz] = toWorld(v.lon, v.lat);
    const cand = { ...v, x: wx, z: wz };
    const needMenu = (menuCounts.get(v.menuId) || 0) === 0;
    if (!needMenu && selected.length >= 50) continue;
    if (!canPlace(cand, 55, 130)) continue;
    selected.push(cand);
    menuCounts.set(v.menuId, (menuCounts.get(v.menuId) || 0) + 1);
  }

  return selected.slice(0, 52);
}

function selectFromFallback() {
  const selected = [];
  for (const v of VERIFIED_AUCKLAND_VENUES) {
    if (!inDetail(v.lat, v.lon)) continue;
    const [wx, wz] = toWorld(v.lon, v.lat);
    const cand = { ...v, x: wx, z: wz };
    let tooClose = false;
    for (const s of selected) {
      const d = distM(cand, s);
      if (d < 40) {
        tooClose = true;
        break;
      }
      if (cand.brand === s.brand && d < 120) {
        tooClose = true;
        break;
      }
    }
    if (!tooClose) selected.push(cand);
    if (selected.length >= 55) break;
  }
  return selected;
}

function generateModuleSource(restaurants, sourceNote) {
  return `// js/game/restaurants-data.js — Real Auckland restaurants, cafes, Asian eateries & pubs inside DETAIL bounds.
// Generated by tools/fetch-restaurants.mjs (${sourceNote}). Do not hand-edit coordinates without re-verifying DETAIL.

export const TIME_LABELS = ${JSON.stringify(TIME_LABELS, null, 2)};

export const MENUS = ${JSON.stringify(MENUS, null, 2)};

export const RESTAURANTS = ${JSON.stringify(restaurants, null, 2)};

export function getRestaurantMenu(restaurant) {
  const id = typeof restaurant === 'string' ? restaurant : restaurant?.menuId;
  return MENUS[id] || MENUS.bistro;
}

export function isRestaurantOpen(restaurant, timeId) {
  if (!restaurant || !Array.isArray(restaurant.hours)) return true;
  if (!timeId) return true;
  return restaurant.hours.includes(timeId);
}
`;
}

async function main() {
  const forceFallback = process.argv.includes('--fallback');
  let raw = null;
  if (!forceFallback) {
    raw = await fetchFromOverpass();
  }

  let curated;
  let sourceNote;
  if (raw && raw.length > 0) {
    curated = selectCuratedFromOsm(raw);
    sourceNote = `live Overpass OSM (${raw.length} raw venues curated to ${curated.length})`;
  } else {
    console.log('Using verified Auckland fallback dataset...');
    curated = selectFromFallback();
    sourceNote = `verified Auckland CBD/Ponsonby/Newmarket/Parnell/K-Road/Grafton dataset (${curated.length} venues)`;
  }

  const restaurants = enrichAndFinalize(curated);
  const src = generateModuleSource(restaurants, sourceNote);
  fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });
  fs.writeFileSync(OUT_FILE, src, 'utf8');
  console.log(`Wrote ${restaurants.length} restaurants and ${Object.keys(MENUS).length} menus to ${path.relative(ROOT, OUT_FILE)}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
