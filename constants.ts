
import { GalaxySeed, LaserType, StockItem, Unit, Commander, Equipment } from './types';

export const NO_OF_STOCK_ITEMS = 17;
export const ALIEN_ITEMS_IDX = 16;

export const INITIAL_SEED: GalaxySeed = { a: 0x4a, b: 0x5a, c: 0x48, d: 0x02, e: 0x53, f: 0xb7 };

export const BASE_STOCK_MARKET: Omit<StockItem, 'currentQuantity' | 'currentPrice'>[] = [
  { name: "Food",         basePrice: 19,  ecoAdjust: -2, baseQuantity: 6,   mask: 0x01, units: Unit.TONNES },
  { name: "Textiles",     basePrice: 20,  ecoAdjust: -1, baseQuantity: 10,  mask: 0x03, units: Unit.TONNES },
  { name: "Radioactives", basePrice: 65,  ecoAdjust: -3, baseQuantity: 2,   mask: 0x07, units: Unit.TONNES },
  { name: "Slaves",       basePrice: 40,  ecoAdjust: -5, baseQuantity: 226, mask: 0x1F, units: Unit.TONNES },
  { name: "Liquor/Wines", basePrice: 83,  ecoAdjust: -5, baseQuantity: 251, mask: 0x0F, units: Unit.TONNES },
  { name: "Luxuries",     basePrice: 196, ecoAdjust: 8,  baseQuantity: 54,  mask: 0x03, units: Unit.TONNES },
  { name: "Narcotics",    basePrice: 235, ecoAdjust: 29, baseQuantity: 8,   mask: 0x78, units: Unit.TONNES },
  { name: "Computers",    basePrice: 154, ecoAdjust: 14, baseQuantity: 56,  mask: 0x03, units: Unit.TONNES },
  { name: "Machinery",    basePrice: 117, ecoAdjust: 6,  baseQuantity: 40,  mask: 0x07, units: Unit.TONNES },
  { name: "Alloys",       basePrice: 78,  ecoAdjust: 1,  baseQuantity: 17,  mask: 0x1F, units: Unit.TONNES },
  { name: "Firearms",     basePrice: 124, ecoAdjust: 13, baseQuantity: 29,  mask: 0x07, units: Unit.TONNES },
  { name: "Furs",         basePrice: 176, ecoAdjust: -9, baseQuantity: 220, mask: 0x3F, units: Unit.TONNES },
  { name: "Minerals",     basePrice: 32,  ecoAdjust: -1, baseQuantity: 53,  mask: 0x03, units: Unit.TONNES },
  { name: "Gold",         basePrice: 97,  ecoAdjust: -1, baseQuantity: 66,  mask: 0x07, units: Unit.KILOGRAMS },
  { name: "Platinum",     basePrice: 171, ecoAdjust: -2, baseQuantity: 55,  mask: 0x1F, units: Unit.KILOGRAMS },
  { name: "Gem-Stones",   basePrice: 45,  ecoAdjust: -1, baseQuantity: 250, mask: 0x0F, units: Unit.GRAMS },
  { name: "Alien Items",  basePrice: 53,  ecoAdjust: 15, baseQuantity: 192, mask: 0x07, units: Unit.TONNES },
];

export const INITIAL_COMMANDER: Commander = {
  name: "JAMESON",
  mission: 0,
  shipX: 20, // 0x14
  shipY: 173, // 0xAD
  galaxy: INITIAL_SEED,
  credits: 1000, // 100.0 CR
  fuel: 70, // 7.0 LY
  galaxyNumber: 0,
  frontLaser: LaserType.PULSE,
  rearLaser: LaserType.NONE,
  leftLaser: LaserType.NONE,
  rightLaser: LaserType.NONE,
  cargoCapacity: 20,
  currentCargo: new Array(NO_OF_STOCK_ITEMS).fill(0),
  equipment: [],
  missiles: 3,
  legalStatus: 0,
  marketRnd: 0,
  score: 0,
  jumpHistory: []
};

export const DIGRAMS = "ABOUSEITILETSTONLONUTHNOALLEXEGEZACEBISOUSESARMAINDIREA?ERATENBERALAVETIEDORQUANTEISRION";

export const INHABITANT_DESC1 = ["Large ", "Fierce ", "Small "];
export const INHABITANT_DESC2 = ["Green ", "Red ", "Yellow ", "Blue ", "Black ", "Harmless "];
export const INHABITANT_DESC3 = ["Slimy ", "Bug-Eyed ", "Horned ", "Bony ", "Fat ", "Furry "];
export const INHABITANT_DESC4 = ["Rodent", "Frog", "Lizard", "Lobster", "Bird", "Humanoid", "Feline", "Insect"];

export const DESC_LIST = [
  /*  0	*/	["fabled", "notable", "well known", "famous", "noted"],
  /*  1	*/	["very", "mildly", "most", "reasonably", ""],
  /*  2	*/	["ancient", "<20>", "great", "vast", "pink"],
  /*  3	*/	["<29> <28> plantations", "mountains", "<27>", "<19> forests", "oceans"],
  /*  4	*/	["shyness", "silliness", "mating traditions", "loathing of <5>", "love for <5>"],
  /*  5	*/	["food blenders", "tourists", "poetry", "discos", "<13>"],
  /*  6	*/	["talking tree", "crab", "bat", "lobst", "%R"],
  /*  7	*/	["beset", "plagued", "ravaged", "cursed", "scourged"],
  /*  8	*/	["<21> civil war", "<26> <23> <24>s", "a <26> disease", "<21> earthquakes", "<21> solar activity"],
  /*  9	*/	["its <2> <3>", "the %I <23> <24>","its inhabitants' <25> <4>", "<32>", "its <12> <13>"],
  /* 10	*/	["juice", "brandy", "water", "brew", "gargle blasters"],
  /* 11	*/	["%R", "%I <24>", "%I %R", "%I <26>", "<26> %R"],
  /* 12	*/	["fabulous", "exotic", "hoopy", "unusual", "exciting"],
  /* 13	*/	["cuisine", "night life", "casinos", "sit coms", " <32> "],
  /* 14	*/	["%H", "The planet %H", "The world %H", "This planet", "This world"],
  /* 15	*/	["n unremarkable", " boring", " dull", " tedious", " revolting"],
  /* 16	*/	["planet", "world", "place", "little planet", "dump"],
  /* 17	*/	["wasp", "moth", "grub", "ant", "%R"],
  /* 18	*/	["poet", "arts graduate", "yak", "snail", "slug"],
  /* 19	*/	["tropical", "dense", "rain", "impenetrable", "exuberant"],
  /* 20	*/	["funny", "wierd", "unusual", "strange", "peculiar"],
  /* 21	*/	["frequent", "occasional", "unpredictable", "dreadful", "deadly"],
  /* 22	*/	["<1> <0> for <9>", "<1> <0> for <9> and <9>", "<7> by <8>", "<1> <0> for <9> but <7> by <8>"," a<15> <16>"],
  /* 23	*/	["<26>", "mountain", "edible", "tree", "spotted"],
  /* 24	*/	["<30>", "<31>", "<6>oid", "<18>", "<17>"],
  /* 25	*/	["ancient", "exceptional", "eccentric", "ingrained", "<20>"],
  /* 26	*/	["killer", "deadly", "evil", "lethal", "vicious"],
  /* 27	*/	["parking meters", "dust clouds", "ice bergs", "rock formations", "volcanoes"],
  /* 28	*/	["plant", "tulip", "banana", "corn", "%Rweed"],
  /* 29	*/	["%R", "%I %R", "%I <26>", "inhabitant", "%I %R"],
  /* 30	*/	["shrew", "beast", "bison", "snake", "wolf"],
  /* 31	*/	["leopard", "cat", "monkey", "goat", "fish"],
  /* 32	*/	["<11> <10>", "%I <30> <33>","its <12> <31> <33>", "<34> <35>", "<11> <10>"],
  /* 33	*/	["meat", "cutlet", "steak", "burgers", "soup"],
  /* 34	*/	["ice", "mud", "Zero-G", "vacuum", "%I ultra"],
  /* 35	*/	["hockey", "cricket", "karate", "polo", "tennis"]
];

export interface EquipDef {
  name: string;
  price: number; // 1/10 Cr
  techLevel: number;
  id: Equipment | string; // Special strings for lasers
  laserType?: LaserType;
}

export const EQUIPMENT_LIST: EquipDef[] = [
  { name: "Fuel",              price: 0,     techLevel: 1, id: Equipment.FUEL },
  { name: "Missile",           price: 300,   techLevel: 1, id: Equipment.MISSILE },
  { name: "Large Cargo Bay",   price: 4000,  techLevel: 1, id: Equipment.CARGO_BAY },
  { name: "E.C.M. System",     price: 6000,  techLevel: 2, id: Equipment.ECM },
  { name: "Pulse Laser",       price: 4000,  techLevel: 3, id: "PULSE_LASER", laserType: LaserType.PULSE },
  { name: "Beam Laser",        price: 10000, techLevel: 4, id: "BEAM_LASER", laserType: LaserType.BEAM },
  { name: "Fuel Scoops",       price: 5250,  techLevel: 5, id: Equipment.FUEL_SCOOPS },
  { name: "Escape Pod",        price: 10000, techLevel: 6, id: Equipment.ESCAPE_POD },
  { name: "Energy Bomb",       price: 9000,  techLevel: 7, id: Equipment.ENERGY_BOMB },
  { name: "Extra Energy Unit", price: 15000, techLevel: 8, id: Equipment.ENERGY_UNIT },
  { name: "Docking Computers", price: 15000, techLevel: 9, id: Equipment.DOCK_COMP },
  { name: "Galactic Hyperdrive", price: 50000, techLevel: 10, id: Equipment.GAL_DRIVE },
  { name: "Mining Laser",      price: 8000,  techLevel: 10, id: "MINING_LASER", laserType: LaserType.MINING },
  { name: "Military Laser",    price: 60000, techLevel: 10, id: "MILITARY_LASER", laserType: LaserType.MILITARY },
];
