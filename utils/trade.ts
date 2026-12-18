
import { Commander, StockItem, PlanetData } from '../types';
import { BASE_STOCK_MARKET, NO_OF_STOCK_ITEMS, ALIEN_ITEMS_IDX } from '../constants';

export function generate_stock_market(commander: Commander, planet: PlanetData): StockItem[] {
  const market: StockItem[] = [];

  for (let i = 0; i < NO_OF_STOCK_ITEMS; i++) {
    const base = BASE_STOCK_MARKET[i];
    
    // Price calculation
    let price = base.basePrice;
    price += commander.marketRnd & base.mask;
    price += planet.economy * base.ecoAdjust;
    price &= 255;

    // Quantity calculation
    let quant = base.baseQuantity;
    quant += commander.marketRnd & base.mask;
    quant -= planet.economy * base.ecoAdjust;
    quant &= 255;

    if (quant > 127) quant = 0; // In 8-bit, >127 is negative
    quant &= 63;

    market.push({
      ...base,
      currentPrice: price * 4,
      currentQuantity: quant
    });
  }

  // Alien Items are never available for purchase
  market[ALIEN_ITEMS_IDX].currentQuantity = 0;

  return market;
}
