import { describe, it, expect } from 'vitest';
import {
  generateJobNumber,
  calculateLaborCost,
  calculatePtoCost,
  calculateBenefitAmount,
  roundCurrency,
} from './utils.js';

describe('generateJobNumber', () => {
  it('generates correct format with padding', () => {
    expect(generateJobNumber(113, 2026, 1)).toBe('113-26001');
  });

  it('handles multi-digit sequential numbers', () => {
    expect(generateJobNumber(5, 2026, 42)).toBe('5-26042');
  });

  it('handles three-digit sequential numbers without extra padding', () => {
    expect(generateJobNumber(200, 2025, 100)).toBe('200-25100');
  });
});

describe('calculateLaborCost', () => {
  it('calculates straight time only', () => {
    expect(calculateLaborCost(40, 0, 0, 50)).toBe(2000);
  });

  it('calculates with overtime', () => {
    // 40 × 50 + 8 × 50 × 1.5 = 2000 + 600 = 2600
    expect(calculateLaborCost(40, 8, 0, 50)).toBe(2600);
  });

  it('calculates with double time', () => {
    // 40 × 50 + 0 + 8 × 50 × 2 = 2000 + 800 = 2800
    expect(calculateLaborCost(40, 0, 8, 50)).toBe(2800);
  });

  it('calculates with all hour types', () => {
    // 40 × 52.50 + 8 × 52.50 × 1.5 + 4 × 52.50 × 2
    // = 2100 + 630 + 420 = 3150
    expect(calculateLaborCost(40, 8, 4, 52.5)).toBe(3150);
  });

  it('returns 0 for no hours', () => {
    expect(calculateLaborCost(0, 0, 0, 50)).toBe(0);
  });
});

describe('calculatePtoCost', () => {
  it('calculates PTO at straight time rate', () => {
    expect(calculatePtoCost(8, 0, 0, 0, 50)).toBe(400);
  });

  it('sums all PTO categories', () => {
    // (8 + 8 + 4 + 2) × 50 = 22 × 50 = 1100
    expect(calculatePtoCost(8, 8, 4, 2, 50)).toBe(1100);
  });

  it('returns 0 for no PTO', () => {
    expect(calculatePtoCost(0, 0, 0, 0, 50)).toBe(0);
  });
});

describe('calculateBenefitAmount', () => {
  it('calculates hourly benefit', () => {
    // $14.85/hr × 40 hours = $594
    expect(calculateBenefitAmount(true, 14.85, 40, 52.5)).toBe(594);
  });

  it('calculates percentage benefit', () => {
    // 3% × $52.50/hr × 40 hours = $63
    expect(calculateBenefitAmount(false, 3, 40, 52.5)).toBe(63);
  });

  it('returns 0 for zero hours', () => {
    expect(calculateBenefitAmount(true, 14.85, 0, 52.5)).toBe(0);
  });
});

describe('roundCurrency', () => {
  it('rounds to 2 decimal places', () => {
    expect(roundCurrency(10.456)).toBe(10.46);
  });

  it('leaves exact values unchanged', () => {
    expect(roundCurrency(10.5)).toBe(10.5);
  });

  it('handles zero', () => {
    expect(roundCurrency(0)).toBe(0);
  });

  it('rounds down correctly', () => {
    expect(roundCurrency(10.454)).toBe(10.45);
  });
});
