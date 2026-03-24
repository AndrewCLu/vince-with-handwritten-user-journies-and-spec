/**
 * Generates a job number for a new project.
 * Format: {customerId}-{2-digit year}{3-digit sequential number}
 * Example: 113-26001
 */
export function generateJobNumber(
  customerId: number,
  year: number,
  sequentialNumber: number,
): string {
  const yearStr = String(year).slice(-2);
  const seqStr = String(sequentialNumber).padStart(3, '0');
  return `${customerId}-${yearStr}${seqStr}`;
}

/**
 * Calculates labor cost from hours and rate.
 * ST × rate + OT × rate × 1.5 + DT × rate × 2
 */
export function calculateLaborCost(
  stHours: number,
  otHours: number,
  dtHours: number,
  hourlyRate: number,
): number {
  return stHours * hourlyRate + otHours * hourlyRate * 1.5 + dtHours * hourlyRate * 2;
}

/**
 * Calculates PTO cost. PTO is always paid at straight time rate.
 */
export function calculatePtoCost(
  vacationHours: number,
  holidayHours: number,
  sickHours: number,
  personalHours: number,
  hourlyRate: number,
): number {
  const totalPtoHours = vacationHours + holidayHours + sickHours + personalHours;
  return totalPtoHours * hourlyRate;
}

/**
 * Calculates a benefit line item amount.
 * If hourly: dollarRate × totalHours
 * If percentage: percentage × employeeHourlyRate × totalHours
 */
export function calculateBenefitAmount(
  isHourly: boolean,
  rate: number,
  totalHours: number,
  employeeHourlyRate: number,
): number {
  if (isHourly) {
    return rate * totalHours;
  }
  return (rate / 100) * employeeHourlyRate * totalHours;
}

/**
 * Rounds a number to 2 decimal places.
 */
export function roundCurrency(amount: number): number {
  return Math.round(amount * 100) / 100;
}
