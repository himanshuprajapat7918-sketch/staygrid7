import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { LocalHostDatabase } from './localDb.ts';

test('localhost SQLite database seeds properties, confirms room booking with 2% commission, flips occupancy, and persists across reopen', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'staygrid-db-test-'));
  try {
    const db = new LocalHostDatabase({ dataDir: tmpDir, dbFileName: 'test-staygrid.db' });

    const props = db.listProperties();
    assert.ok(props.length >= 6, 'Should seed both college hostels and independent flats');

    const horizon = props.find((p) => p.id === 'prop-horizon-koramangala');
    assert.ok(horizon, 'Horizon Residency PG should exist');

    const bookingResult = db.createConfirmedBooking({
      propertyId: 'prop-horizon-koramangala',
      floorId: 'fl-hor-0',
      roomId: 'rm-hor-g01',
      stayMonths: 2,
      securityDeposit: 5000,
      moveInDate: '2026-12-01',
      student: {
        userId: 'usr_student_1',
        fullName: 'Aarav Kulkarni',
        phone: '+91 98765 43210',
        email: 'aarav@university.edu',
      },
    });

    // Room G-01 rent = 11500. 2 months = 23000 + 5000 deposit = 28000 base.
    // 2% commission = 560. Total payable = 28560.
    assert.equal(bookingResult.booking.status, 'confirmed');
    assert.equal(bookingResult.booking.baseTotal, 28000);
    assert.equal(bookingResult.booking.commissionRate, 0.02);
    assert.equal(bookingResult.booking.commissionAmount, 560);
    assert.equal(bookingResult.booking.totalPayable, 28560);
    assert.equal(bookingResult.ledger.totalCommissionCollected, 560);

    // Prevent double-booking the same occupied room
    assert.throws(
      () =>
        db.createConfirmedBooking({
          propertyId: 'prop-horizon-koramangala',
          floorId: 'fl-hor-0',
          roomId: 'rm-hor-g01',
          stayMonths: 1,
          moveInDate: '2026-12-05',
          student: {
            userId: 'usr_student_2',
            fullName: 'Another Student',
            phone: '+91 99999 88888',
            email: 'other@university.edu',
          },
        }),
      /already occupied/i
    );

    db.close();

    // Reopen fresh instance against the same localhost SQLite file to verify durable persistence
    const reopened = new LocalHostDatabase({ dataDir: tmpDir, dbFileName: 'test-staygrid.db' });
    const persistedBookings = reopened.listBookings();
    assert.equal(persistedBookings.length, 1);
    assert.equal(persistedBookings[0].commissionAmount, 560);

    const updatedHorizon = reopened.getPropertyById('prop-horizon-koramangala');
    const updatedRoom = updatedHorizon?.floors[0].rooms.find((r) => r.id === 'rm-hor-g01');
    assert.equal(updatedRoom?.status, 'occupied');
    assert.equal(updatedRoom?.tenants?.[0]?.name, 'Aarav Kulkarni');

    const notifications = reopened.listNotifications();
    assert.ok(
      notifications.some((n) => n.type === 'booking' && n.bookingId === bookingResult.booking.id),
      'Booking should generate a persisted landlord notification'
    );

    reopened.close();
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
