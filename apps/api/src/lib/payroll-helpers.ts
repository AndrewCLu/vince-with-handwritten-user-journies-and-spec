/**
 * Calculates the amount for a single benefit line item based on time entry hours.
 *
 * For hourly benefits: rate * totalHours
 * For percentage benefits: (percentage / 100) * grossEarnings
 *   where grossEarnings = (stHours * hourlyRate) + (otHours * hourlyRate * 1.5) + (dtHours * hourlyRate * 2)
 *   plus PTO hours at straight time if benefitsAppliedToPto is true.
 */
export function calculateBenefitLineItemAmount(params: {
  isHourly: boolean;
  rate: number; // hourlyRate for hourly benefits, percentage for percentage benefits
  hourlyRate: number; // employee's pay classification hourly rate
  stHours: number;
  otHours: number;
  dtHours: number;
  ptoHours: number;
  benefitsAppliedToPto: boolean;
}): { calculatedAmount: number; totalHoursApplied: number } {
  const { isHourly, rate, hourlyRate, stHours, otHours, dtHours, ptoHours, benefitsAppliedToPto } =
    params;

  const ptoApplied = benefitsAppliedToPto ? ptoHours : 0;
  const totalHoursApplied = stHours + otHours + dtHours + ptoApplied;

  if (isHourly) {
    return {
      calculatedAmount: rate * totalHoursApplied,
      totalHoursApplied,
    };
  }

  // Percentage-based: apply percentage to actual gross earnings (with OT/DT multipliers)
  let grossEarnings = stHours * hourlyRate + otHours * hourlyRate * 1.5 + dtHours * hourlyRate * 2;

  if (benefitsAppliedToPto) {
    grossEarnings += ptoHours * hourlyRate;
  }

  return {
    calculatedAmount: (rate / 100) * grossEarnings,
    totalHoursApplied,
  };
}
