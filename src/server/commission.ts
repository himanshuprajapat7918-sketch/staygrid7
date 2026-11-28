export const PLATFORM_COMMISSION_RATE = 0.02; // 2% platform commission on confirmed bookings

export interface BookingPricingInput {
  monthlyRent: number;
  stayMonths: number;
  securityDeposit?: number;
}

export interface BookingPricingBreakdown {
  monthlyRent: number;
  stayMonths: number;
  rentSubtotal: number;
  securityDeposit: number;
  baseTotal: number;
  commissionRate: number;
  commissionPercent: number;
  commissionAmount: number;
  totalPayable: number;
  landlordPayout: number;
}

export function roundINR(amount: number): number {
  return Math.round((amount + Number.EPSILON) * 100) / 100;
}

/**
 * Computes the server-authoritative booking pricing breakdown including the
 * mandatory 2% platform commission charge applied whenever a student books
 * and confirms a room.
 */
export function calculateBookingCommission(input: BookingPricingInput): BookingPricingBreakdown {
  const monthlyRent = Number(input.monthlyRent);
  const stayMonths = Math.floor(Number(input.stayMonths));
  const securityDeposit = input.securityDeposit === undefined ? 0 : Number(input.securityDeposit);

  if (!Number.isFinite(monthlyRent) || monthlyRent <= 0) {
    throw new Error('Monthly rent must be a positive amount.');
  }
  if (!Number.isInteger(stayMonths) || stayMonths < 1 || stayMonths > 24) {
    throw new Error('Stay duration must be between 1 and 24 months.');
  }
  if (!Number.isFinite(securityDeposit) || securityDeposit < 0) {
    throw new Error('Security deposit must be a non-negative amount.');
  }

  const rentSubtotal = roundINR(monthlyRent * stayMonths);
  const cleanDeposit = roundINR(securityDeposit);
  const baseTotal = roundINR(rentSubtotal + cleanDeposit);
  const commissionAmount = roundINR(baseTotal * PLATFORM_COMMISSION_RATE);
  const totalPayable = roundINR(baseTotal + commissionAmount);

  return {
    monthlyRent: roundINR(monthlyRent),
    stayMonths,
    rentSubtotal,
    securityDeposit: cleanDeposit,
    baseTotal,
    commissionRate: PLATFORM_COMMISSION_RATE,
    commissionPercent: 2,
    commissionAmount,
    totalPayable,
    landlordPayout: baseTotal,
  };
}

export interface CommissionLedgerSummary {
  totalBookings: number;
  confirmedBookings: number;
  totalBaseVolume: number;
  totalCommissionCollected: number;
  totalStudentPaid: number;
}

export function summarizeCommissionLedger(
  bookings: Array<{
    status: string;
    baseTotal: number;
    commissionAmount: number;
    totalPayable: number;
  }>
): CommissionLedgerSummary {
  let confirmedBookings = 0;
  let totalBaseVolume = 0;
  let totalCommissionCollected = 0;
  let totalStudentPaid = 0;

  for (const b of bookings) {
    if (b.status !== 'confirmed') continue;
    confirmedBookings += 1;
    totalBaseVolume += Number(b.baseTotal) || 0;
    totalCommissionCollected += Number(b.commissionAmount) || 0;
    totalStudentPaid += Number(b.totalPayable) || 0;
  }

  return {
    totalBookings: bookings.length,
    confirmedBookings,
    totalBaseVolume: roundINR(totalBaseVolume),
    totalCommissionCollected: roundINR(totalCommissionCollected),
    totalStudentPaid: roundINR(totalStudentPaid),
  };
}
