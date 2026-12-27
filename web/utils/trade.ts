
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

export const SLAVES_IDX = 3;
export const NARCOTICS_IDX = 6;
export const FIREARMS_IDX = 10;
export const LEGAL_STATUS_FUGITIVE_MIN = 51;

export type LegalStatusLabel = 'Clean' | 'Offender' | 'Fugitive';

export function getLegalStatusLabel(legalStatus: number): LegalStatusLabel {
  if (legalStatus <= 0) return 'Clean';
  if (legalStatus >= LEGAL_STATUS_FUGITIVE_MIN) return 'Fugitive';
  return 'Offender';
}

/**
 * Computes contraband severity from illegal hold cargo (trade.c:carrying_contraband).
 * Formula: (Slaves + Narcotics) * 2 + Firearms.
 */
export function carrying_contraband(commander: Pick<Commander, 'currentCargo'>): number {
  const slaves = commander.currentCargo[SLAVES_IDX] || 0;
  const narcotics = commander.currentCargo[NARCOTICS_IDX] || 0;
  const firearms = commander.currentCargo[FIREARMS_IDX] || 0;
  return (slaves + narcotics) * 2 + firearms;
}

export interface ContrabandLaunchResult {
  contraband: number;
  previousLegalStatus: number;
  nextLegalStatus: number;
  previousLabel: LegalStatusLabel;
  nextLabel: LegalStatusLabel;
  hudWarning: string | null;
}

/**
 * Applies contraband launch penalty using saturated addition (0..255) instead of
 * the 8-bit bitwise OR shortcut in original 6502/C Elite, preventing bit-overlap dead zones.
 */
export function apply_contraband_penalty(
  currentLegalStatus: number,
  commander: Pick<Commander, 'currentCargo'>
): ContrabandLaunchResult {
  const contraband = carrying_contraband(commander);
  const previousLegalStatus = Math.max(0, Math.min(255, currentLegalStatus));
  const previousLabel = getLegalStatusLabel(previousLegalStatus);

  if (contraband <= 0) {
    return {
      contraband: 0,
      previousLegalStatus,
      nextLegalStatus: previousLegalStatus,
      previousLabel,
      nextLabel: previousLabel,
      hudWarning: null,
    };
  }

  const nextLegalStatus = Math.min(255, previousLegalStatus + contraband);
  const nextLabel = getLegalStatusLabel(nextLegalStatus);
  const hudWarning =
    nextLabel !== previousLabel
      ? `LEGAL STATUS:\n${nextLabel.toUpperCase()}`
      : 'CONTRABAND DETECTED';

  return {
    contraband,
    previousLegalStatus,
    nextLegalStatus,
    previousLabel,
    nextLabel,
    hudWarning,
  };
}

