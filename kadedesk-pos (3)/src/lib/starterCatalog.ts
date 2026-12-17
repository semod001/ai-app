import type { ProductCategory } from '../types/pos';

export interface StarterProductInput {
  id: string;
  name: string;
  sku: string;
  category: ProductCategory;
  price: number;
  cost: number;
  stock: number;
  imageUrl: string;
  active: boolean;
}

export const GENERATED_PRODUCT_PRESETS = [
  {
    label: 'Specialty Latte',
    url: '/src/assets/images/product_espresso_latte_1797475045036.jpg',
  },
  {
    label: 'Butter Croissant',
    url: '/src/assets/images/product_butter_croissant_1797475043529.jpg',
  },
  {
    label: 'Ceylon Tea Tin',
    url: '/src/assets/images/product_ceylon_tea_tin_1797475042478.jpg',
  },
  {
    label: 'Ceramic Dripper',
    url: '/src/assets/images/product_ceramic_dripper_1797475045346.jpg',
  },
  {
    label: 'Wildflower Honey',
    url: '/src/assets/images/product_raw_honey_jar_1797475046110.jpg',
  },
] as const;

export const STARTER_PRODUCTS: StarterProductInput[] = [
  {
    id: 'starter_latte',
    name: 'Specialty Flat White',
    sku: 'BEV-101',
    category: 'Beverages',
    price: 850,
    cost: 320,
    stock: 48,
    imageUrl: '/src/assets/images/product_espresso_latte_1797475045036.jpg',
    active: true,
  },
  {
    id: 'starter_croissant',
    name: 'French Butter Croissant',
    sku: 'BAK-201',
    category: 'Bakery',
    price: 680,
    cost: 290,
    stock: 24,
    imageUrl: '/src/assets/images/product_butter_croissant_1797475043529.jpg',
    active: true,
  },
  {
    id: 'starter_ceylon_tea',
    name: 'Ceylon Single-Origin Tea Tin (120g)',
    sku: 'PAN-301',
    category: 'Pantry',
    price: 2450,
    cost: 1450,
    stock: 18,
    imageUrl: '/src/assets/images/product_ceylon_tea_tin_1797475042478.jpg',
    active: true,
  },
  {
    id: 'starter_dripper',
    name: 'Ceramic Pour-Over Dripper Set',
    sku: 'MCH-401',
    category: 'Merch',
    price: 5900,
    cost: 3600,
    stock: 9,
    imageUrl: '/src/assets/images/product_ceramic_dripper_1797475045346.jpg',
    active: true,
  },
  {
    id: 'starter_honey',
    name: 'Wildflower Raw Honey (450g)',
    sku: 'PAN-302',
    category: 'Pantry',
    price: 1950,
    cost: 1150,
    stock: 15,
    imageUrl: '/src/assets/images/product_raw_honey_jar_1797475046110.jpg',
    active: true,
  },
  {
    id: 'starter_iced_americano',
    name: 'Iced Single-Origin Americano',
    sku: 'BEV-102',
    category: 'Beverages',
    price: 720,
    cost: 220,
    stock: 60,
    imageUrl: '',
    active: true,
  },
  {
    id: 'starter_cardamom_bun',
    name: 'Cardamom Brioche Bun',
    sku: 'BAK-202',
    category: 'Bakery',
    price: 590,
    cost: 240,
    stock: 4,
    imageUrl: '',
    active: true,
  },
  {
    id: 'starter_canvas_tote',
    name: 'Heavyweight Canvas Shopper Tote',
    sku: 'MCH-402',
    category: 'Merch',
    price: 1650,
    cost: 780,
    stock: 22,
    imageUrl: '',
    active: true,
  },
];
