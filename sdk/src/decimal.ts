import Decimal from 'decimal.js';

export const DECIMAL_PRECISION = 38;

Decimal.set({ precision: DECIMAL_PRECISION, rounding: Decimal.ROUND_DOWN });

export function toDecimalString(value: Decimal.Value, places = 18): string {
  return new Decimal(value).toFixed(places);
}

export function addDecimalStrings(a: string, b: string, places = 18): string {
  return new Decimal(a).plus(new Decimal(b)).toFixed(places);
}

export function multiplyDecimalStrings(a: string, b: string, places = 18): string {
  return new Decimal(a).times(new Decimal(b)).toFixed(places);
}

export function minutesToSecondsString(minutes: number): string {
  return new Decimal(minutes).times(60).toFixed(0);
}

export function defaultDepositForRate(flowRatePerSecond: string): string {
  return new Decimal(flowRatePerSecond).times(14_400).toFixed(18);
}

export function isDecimalString(value: string): boolean {
  return /^-?\d+(\.\d+)?$/.test(value);
}
