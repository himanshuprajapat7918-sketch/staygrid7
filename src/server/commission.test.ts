import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateBookingCommission,
  PLATFORM_COMMISSION_RATE,
  summarizeCommissionLedger,
} from './commission.ts';

test('calculates exact 2% commission for a single-month room booking', () => {
  const result = calculateBookingCommission({
    monthlyRent: 11500,
    stayMonths: 1,
    securityDeposit: 0,
  });

  assert.equal(result.commissionRate, 0.02);
  assert.equal(result.commissionPercent, 2);
  assert.equal(result.rentSubtotal, 11500);
  assert.equal(result.baseTotal, 11500);
  assert.equal(result.commissionAmount, 230);
  assert.equal(result.totalPayable, 11730);
  assert.equal(result.landlordPayout, 11500);
});

test('calculates exact 2% commission for multi-month stay with security deposit', () => {
  const result = calculateBookingCommission({
    monthlyRent: 9500,
    stayMonths: 3,
    securityDeposit: 9500,
  });

  // Base total = 9500 * 3 + 9500 = 38000; 2% commission = 760; Total = 38760
  assert.equal(result.rentSubtotal, 28500);
  assert.equal(result.securityDeposit, 9500);
  assert.equal(result.baseTotal, 38000);
  assert.equal(result.commissionAmount, 760);
  assert.equal(result.totalPayable, 38760);
  assert.equal(result.landlordPayout, 38000);
});

test('handles non-round rent amounts with exact 2-decimal paise precision', () => {
  const result = calculateBookingCommission({
    monthlyRent: 8775,
    stayMonths: 1,
  });

  assert.equal(PLATFORM_COMMISSION_RATE, 0.02);
  assert.equal(result.commissionAmount, 175.5);
  assert.equal(result.totalPayable, 8950.5);
});

test('rejects invalid rent, months, or negative deposit', () => {
  assert.throws(() => calculateBookingCommission({ monthlyRent: 0, stayMonths: 1 }));
  assert.throws(() => calculateBookingCommission({ monthlyRent: 10000, stayMonths: 0 }));
  assert.throws(() => calculateBookingCommission({ monthlyRent: 10000, stayMonths: 25 }));
  assert.throws(() =>
    calculateBookingCommission({ monthlyRent: 10000, stayMonths: 1, securityDeposit: -500 })
  );
});

test('summarizes commission ledger across confirmed bookings', () => {
  const summary = summarizeCommissionLedger([
    { status: 'confirmed', baseTotal: 11500, commissionAmount: 230, totalPayable: 11730 },
    { status: 'confirmed', baseTotal: 22000, commissionAmount: 440, totalPayable: 22440 },
    { status: 'cancelled', baseTotal: 9000, commissionAmount: 180, totalPayable: 9180 },
  ]);

  assert.equal(summary.totalBookings, 3);
  assert.equal(summary.confirmedBookings, 2);
  assert.equal(summary.totalBaseVolume, 33500);
  assert.equal(summary.totalCommissionCollected, 670);
  assert.equal(summary.totalStudentPaid, 34170);
});
