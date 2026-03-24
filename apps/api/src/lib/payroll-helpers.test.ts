import { describe, expect, it } from 'vitest';
import { calculateBenefitLineItemAmount } from './payroll-helpers.js';

describe('calculateBenefitLineItemAmount', () => {
  it('calculates hourly benefit correctly', () => {
    const result = calculateBenefitLineItemAmount({
      isHourly: true,
      rate: 5, // $5/hr benefit
      hourlyRate: 50,
      stHours: 40,
      otHours: 5,
      dtHours: 0,
      ptoHours: 0,
      benefitsAppliedToPto: false,
    });

    expect(result.calculatedAmount).toBe(225); // 5 * 45
    expect(result.totalHoursApplied).toBe(45);
  });

  it('calculates percentage benefit without OT/DT (matches old behavior for ST-only)', () => {
    const result = calculateBenefitLineItemAmount({
      isHourly: false,
      rate: 10, // 10%
      hourlyRate: 50,
      stHours: 40,
      otHours: 0,
      dtHours: 0,
      ptoHours: 0,
      benefitsAppliedToPto: false,
    });

    // grossEarnings = 40 * 50 = 2000
    // 10% of 2000 = 200
    expect(result.calculatedAmount).toBe(200);
    expect(result.totalHoursApplied).toBe(40);
  });

  it('calculates percentage benefit with OT/DT using gross earnings (bug fix case)', () => {
    const result = calculateBenefitLineItemAmount({
      isHourly: false,
      rate: 10, // 10%
      hourlyRate: 50,
      stHours: 40,
      otHours: 5,
      dtHours: 0,
      ptoHours: 0,
      benefitsAppliedToPto: false,
    });

    // grossEarnings = (40 * 50) + (5 * 50 * 1.5) = 2000 + 375 = 2375
    // 10% of 2375 = 237.50
    expect(result.calculatedAmount).toBe(237.5);
    expect(result.totalHoursApplied).toBe(45);
  });

  it('calculates percentage benefit with DT using gross earnings', () => {
    const result = calculateBenefitLineItemAmount({
      isHourly: false,
      rate: 10, // 10%
      hourlyRate: 50,
      stHours: 40,
      otHours: 5,
      dtHours: 3,
      ptoHours: 0,
      benefitsAppliedToPto: false,
    });

    // grossEarnings = (40 * 50) + (5 * 50 * 1.5) + (3 * 50 * 2) = 2000 + 375 + 300 = 2675
    // 10% of 2675 = 267.50
    expect(result.calculatedAmount).toBe(267.5);
    expect(result.totalHoursApplied).toBe(48);
  });

  it('includes PTO hours when benefitsAppliedToPto is true', () => {
    const result = calculateBenefitLineItemAmount({
      isHourly: false,
      rate: 10,
      hourlyRate: 50,
      stHours: 40,
      otHours: 0,
      dtHours: 0,
      ptoHours: 8,
      benefitsAppliedToPto: true,
    });

    // grossEarnings = (40 * 50) + (8 * 50) = 2000 + 400 = 2400
    // 10% of 2400 = 240
    expect(result.calculatedAmount).toBe(240);
    expect(result.totalHoursApplied).toBe(48);
  });

  it('excludes PTO hours when benefitsAppliedToPto is false', () => {
    const result = calculateBenefitLineItemAmount({
      isHourly: false,
      rate: 10,
      hourlyRate: 50,
      stHours: 40,
      otHours: 0,
      dtHours: 0,
      ptoHours: 8,
      benefitsAppliedToPto: false,
    });

    // grossEarnings = 40 * 50 = 2000 (PTO excluded)
    // 10% of 2000 = 200
    expect(result.calculatedAmount).toBe(200);
    expect(result.totalHoursApplied).toBe(40);
  });

  it('includes PTO in hourly benefit when benefitsAppliedToPto is true', () => {
    const result = calculateBenefitLineItemAmount({
      isHourly: true,
      rate: 5,
      hourlyRate: 50,
      stHours: 40,
      otHours: 0,
      dtHours: 0,
      ptoHours: 8,
      benefitsAppliedToPto: true,
    });

    // totalHours = 40 + 8 = 48
    // 5 * 48 = 240
    expect(result.calculatedAmount).toBe(240);
    expect(result.totalHoursApplied).toBe(48);
  });

  it('returns zero for zero hours', () => {
    const result = calculateBenefitLineItemAmount({
      isHourly: false,
      rate: 10,
      hourlyRate: 50,
      stHours: 0,
      otHours: 0,
      dtHours: 0,
      ptoHours: 0,
      benefitsAppliedToPto: false,
    });

    expect(result.calculatedAmount).toBe(0);
    expect(result.totalHoursApplied).toBe(0);
  });

  it('returns zero for hourly benefit with zero hours', () => {
    const result = calculateBenefitLineItemAmount({
      isHourly: true,
      rate: 5,
      hourlyRate: 50,
      stHours: 0,
      otHours: 0,
      dtHours: 0,
      ptoHours: 0,
      benefitsAppliedToPto: false,
    });

    expect(result.calculatedAmount).toBe(0);
    expect(result.totalHoursApplied).toBe(0);
  });
});
