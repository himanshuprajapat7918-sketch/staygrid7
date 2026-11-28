import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { DatabaseSync } from 'node:sqlite';
import {
  calculateBookingCommission,
  summarizeCommissionLedger,
  type CommissionLedgerSummary,
} from './commission.ts';
import {
  DEFAULT_SEED_COMPLAINTS,
  DEFAULT_SEED_NOTICES,
  DEFAULT_SEED_NOTIFICATIONS,
  DEFAULT_SEED_PROPERTIES,
  DEFAULT_SEED_REVIEWS,
  type SeedProperty,
} from './seedCatalog.ts';

export type StoredUserRole = 'student' | 'landlord';

export interface StoredUserRecord {
  id: string;
  role: StoredUserRole;
  email: string;
  passwordSalt: string;
  passwordHash: string;
  profile: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface BookingRecord {
  id: string;
  propertyId: string;
  propertyName: string;
  propertyLocation: string;
  propertyType: 'hostel' | 'flat';
  floorId: string;
  floorName: string;
  roomId: string;
  roomLabel: string;
  studentUserId: string;
  studentName: string;
  studentPhone: string;
  studentEmail: string;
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
  moveInDate: string;
  status: 'confirmed';
  createdAt: string;
  confirmedAt: string;
}

export interface CreateBookingParams {
  propertyId: string;
  floorId: string;
  roomId: string;
  stayMonths: number;
  securityDeposit?: number;
  moveInDate: string;
  student: {
    userId: string;
    fullName: string;
    phone: string;
    email: string;
  };
}

export interface CreateBookingResult {
  booking: BookingRecord;
  property: SeedProperty;
  notification: Record<string, unknown>;
  ledger: CommissionLedgerSummary;
}

function resolveWritableDataDir(preferredDir: string): string {
  const fallbackDir = path.resolve(os.tmpdir(), 'staygrid-data');
  for (const dir of [preferredDir, fallbackDir]) {
    try {
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true, mode: 0o755 });
      }
      fs.accessSync(dir, fs.constants.W_OK | fs.constants.R_OK);
      return dir;
    } catch {
      // Try next directory
    }
  }
  return fallbackDir;
}

function safeResolveInDir(baseDir: string, filename: string): string {
  const resolvedBase = path.resolve(baseDir);
  const target = path.resolve(resolvedBase, filename);
  if (!target.startsWith(resolvedBase + path.sep)) {
    throw new Error('Invalid localhost database file path.');
  }
  return target;
}

export class LocalHostDatabase {
  private readonly db: DatabaseSync;
  public readonly dbFilePath: string;
  public readonly dataDir: string;

  constructor(options?: { dataDir?: string; dbFileName?: string }) {
    const requestedDir = options?.dataDir || path.resolve(process.cwd(), '.staygrid-data');
    this.dataDir = resolveWritableDataDir(requestedDir);
    const fileName = options?.dbFileName || 'staygrid.db';
    this.dbFilePath = safeResolveInDir(this.dataDir, fileName);

    this.db = new DatabaseSync(this.dbFilePath);
    this.db.exec('PRAGMA journal_mode = WAL;');
    this.db.exec('PRAGMA foreign_keys = ON;');
    this.initSchema();
    this.migrateLegacyUsersJsonIfNeeded();
    this.seedDefaultsIfEmpty();
  }

  public close(): void {
    this.db.close();
  }

  private initSchema(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        role TEXT NOT NULL CHECK(role IN ('student', 'landlord')),
        email TEXT NOT NULL UNIQUE,
        password_salt TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        profile_json TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS properties (
        id TEXT PRIMARY KEY,
        property_type TEXT NOT NULL DEFAULT 'hostel',
        name TEXT NOT NULL,
        location TEXT NOT NULL,
        payload_json TEXT NOT NULL,
        sort_order INTEGER NOT NULL DEFAULT 0,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS bookings (
        id TEXT PRIMARY KEY,
        property_id TEXT NOT NULL,
        property_name TEXT NOT NULL,
        property_location TEXT NOT NULL,
        property_type TEXT NOT NULL,
        floor_id TEXT NOT NULL,
        floor_name TEXT NOT NULL,
        room_id TEXT NOT NULL,
        room_label TEXT NOT NULL,
        student_user_id TEXT NOT NULL,
        student_name TEXT NOT NULL,
        student_phone TEXT NOT NULL,
        student_email TEXT NOT NULL,
        monthly_rent REAL NOT NULL,
        stay_months INTEGER NOT NULL,
        rent_subtotal REAL NOT NULL,
        security_deposit REAL NOT NULL,
        base_total REAL NOT NULL,
        commission_rate REAL NOT NULL,
        commission_percent REAL NOT NULL,
        commission_amount REAL NOT NULL,
        total_payable REAL NOT NULL,
        landlord_payout REAL NOT NULL,
        move_in_date TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'confirmed',
        created_at TEXT NOT NULL,
        confirmed_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_bookings_student ON bookings(student_user_id, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_bookings_property ON bookings(property_id, room_id);

      CREATE TABLE IF NOT EXISTS visit_requests (
        id TEXT PRIMARY KEY,
        payload_json TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS complaints (
        id TEXT PRIMARY KEY,
        payload_json TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS notifications (
        id TEXT PRIMARY KEY,
        payload_json TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS reviews (
        id TEXT PRIMARY KEY,
        payload_json TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS notices (
        id TEXT PRIMARY KEY,
        payload_json TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
    `);
  }

  private migrateLegacyUsersJsonIfNeeded(): void {
    try {
      const legacyPath = safeResolveInDir(this.dataDir, 'users.json');
      if (!fs.existsSync(legacyPath)) return;
      const raw = fs.readFileSync(legacyPath, 'utf8');
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return;

      const insertStmt = this.db.prepare(`
        INSERT OR IGNORE INTO users (
          id, role, email, password_salt, password_hash, profile_json, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `);

      for (const u of parsed) {
        if (!u || typeof u !== 'object') continue;
        if (!u.id || !u.email || !u.passwordSalt || !u.passwordHash) continue;
        const role = u.role === 'landlord' ? 'landlord' : 'student';
        insertStmt.run(
          String(u.id),
          role,
          String(u.email).toLowerCase(),
          String(u.passwordSalt),
          String(u.passwordHash),
          JSON.stringify(u.profile || {}),
          String(u.createdAt || new Date().toISOString()),
          String(u.updatedAt || new Date().toISOString())
        );
      }
    } catch {
      // Ignore malformed legacy users file
    }
  }

  private seedDefaultsIfEmpty(): void {
    const propCount = Number(
      (this.db.prepare('SELECT COUNT(*) AS cnt FROM properties').get() as { cnt?: number })?.cnt || 0
    );
    if (propCount === 0) {
      const insertProp = this.db.prepare(`
        INSERT INTO properties (id, property_type, name, location, payload_json, sort_order, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `);
      DEFAULT_SEED_PROPERTIES.forEach((prop, idx) => {
        insertProp.run(
          prop.id,
          prop.propertyType,
          prop.name,
          prop.location,
          JSON.stringify(prop),
          idx,
          prop.updatedAt
        );
      });
    }

    const complaintCount = Number(
      (this.db.prepare('SELECT COUNT(*) AS cnt FROM complaints').get() as { cnt?: number })?.cnt || 0
    );
    if (complaintCount === 0) {
      const stmt = this.db.prepare(
        'INSERT OR IGNORE INTO complaints (id, payload_json, created_at) VALUES (?, ?, ?)'
      );
      for (const c of DEFAULT_SEED_COMPLAINTS) {
        stmt.run(c.id, JSON.stringify(c), c.createdAt);
      }
    }

    const notifCount = Number(
      (this.db.prepare('SELECT COUNT(*) AS cnt FROM notifications').get() as { cnt?: number })?.cnt || 0
    );
    if (notifCount === 0) {
      const stmt = this.db.prepare(
        'INSERT OR IGNORE INTO notifications (id, payload_json, created_at) VALUES (?, ?, ?)'
      );
      for (const n of DEFAULT_SEED_NOTIFICATIONS) {
        stmt.run(n.id, JSON.stringify(n), n.createdAt);
      }
    }

    const reviewCount = Number(
      (this.db.prepare('SELECT COUNT(*) AS cnt FROM reviews').get() as { cnt?: number })?.cnt || 0
    );
    if (reviewCount === 0) {
      const stmt = this.db.prepare(
        'INSERT OR IGNORE INTO reviews (id, payload_json, created_at) VALUES (?, ?, ?)'
      );
      for (const r of DEFAULT_SEED_REVIEWS) {
        stmt.run(r.id, JSON.stringify(r), r.createdAt);
      }
    }

    const noticeCount = Number(
      (this.db.prepare('SELECT COUNT(*) AS cnt FROM notices').get() as { cnt?: number })?.cnt || 0
    );
    if (noticeCount === 0) {
      const stmt = this.db.prepare(
        'INSERT OR IGNORE INTO notices (id, payload_json, created_at) VALUES (?, ?, ?)'
      );
      for (const n of DEFAULT_SEED_NOTICES) {
        stmt.run(n.id, JSON.stringify(n), n.createdAt);
      }
    }
  }

  // ---------------- USERS ----------------

  public findUserByEmail(email: string): StoredUserRecord | null {
    const row = this.db
      .prepare('SELECT * FROM users WHERE email = ? LIMIT 1')
      .get(email.toLowerCase()) as Record<string, unknown> | undefined;
    return row ? this.mapUserRow(row) : null;
  }

  public findUserById(id: string): StoredUserRecord | null {
    const row = this.db
      .prepare('SELECT * FROM users WHERE id = ? LIMIT 1')
      .get(id) as Record<string, unknown> | undefined;
    return row ? this.mapUserRow(row) : null;
  }

  public insertUser(user: StoredUserRecord): StoredUserRecord {
    this.db
      .prepare(
        `INSERT INTO users (id, role, email, password_salt, password_hash, profile_json, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        user.id,
        user.role,
        user.email.toLowerCase(),
        user.passwordSalt,
        user.passwordHash,
        JSON.stringify(user.profile),
        user.createdAt,
        user.updatedAt
      );
    return user;
  }

  public updateUserProfile(
    userId: string,
    profile: Record<string, unknown>,
    updatedAt: string
  ): StoredUserRecord | null {
    this.db
      .prepare('UPDATE users SET profile_json = ?, updated_at = ? WHERE id = ?')
      .run(JSON.stringify(profile), updatedAt, userId);
    return this.findUserById(userId);
  }

  private mapUserRow(row: Record<string, unknown>): StoredUserRecord {
    return {
      id: String(row.id),
      role: row.role === 'landlord' ? 'landlord' : 'student',
      email: String(row.email),
      passwordSalt: String(row.password_salt),
      passwordHash: String(row.password_hash),
      profile: JSON.parse(String(row.profile_json || '{}')) as Record<string, unknown>,
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
    };
  }

  // ---------------- PROPERTIES ----------------

  public listProperties(): SeedProperty[] {
    const rows = this.db
      .prepare('SELECT payload_json FROM properties ORDER BY sort_order ASC, updated_at DESC')
      .all() as Array<{ payload_json: string }>;
    return rows.map((r) => JSON.parse(r.payload_json) as SeedProperty);
  }

  public getPropertyById(id: string): SeedProperty | null {
    const row = this.db
      .prepare('SELECT payload_json FROM properties WHERE id = ? LIMIT 1')
      .get(id) as { payload_json?: string } | undefined;
    return row?.payload_json ? (JSON.parse(row.payload_json) as SeedProperty) : null;
  }

  public upsertProperty(property: SeedProperty): SeedProperty {
    const existing = this.db
      .prepare('SELECT sort_order FROM properties WHERE id = ? LIMIT 1')
      .get(property.id) as { sort_order?: number } | undefined;
    const sortOrder =
      existing && typeof existing.sort_order === 'number'
        ? existing.sort_order
        : -Date.now();
    const updatedAt = property.updatedAt || new Date().toISOString();
    const cleanProp: SeedProperty = {
      ...property,
      propertyType: property.propertyType === 'flat' ? 'flat' : 'hostel',
      updatedAt,
    };

    this.db
      .prepare(
        `INSERT INTO properties (id, property_type, name, location, payload_json, sort_order, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           property_type = excluded.property_type,
           name = excluded.name,
           location = excluded.location,
           payload_json = excluded.payload_json,
           updated_at = excluded.updated_at`
      )
      .run(
        cleanProp.id,
        cleanProp.propertyType,
        cleanProp.name,
        cleanProp.location,
        JSON.stringify(cleanProp),
        sortOrder,
        updatedAt
      );
    return cleanProp;
  }

  // ---------------- BOOKINGS & 2% COMMISSION ----------------

  public listBookings(filter?: { studentUserId?: string }): BookingRecord[] {
    const rows = filter?.studentUserId
      ? (this.db
          .prepare('SELECT * FROM bookings WHERE student_user_id = ? ORDER BY created_at DESC')
          .all(filter.studentUserId) as Array<Record<string, unknown>>)
      : (this.db
          .prepare('SELECT * FROM bookings ORDER BY created_at DESC')
          .all() as Array<Record<string, unknown>>);
    return rows.map((r) => this.mapBookingRow(r));
  }

  public getCommissionLedger(filter?: { studentUserId?: string }): CommissionLedgerSummary {
    return summarizeCommissionLedger(this.listBookings(filter));
  }

  /**
   * Atomically books & confirms a room in localhost SQLite, computes the 2% platform
   * commission charge server-side, marks the room as occupied, adds the student to
   * room.tenants, and inserts a landlord notification.
   */
  public createConfirmedBooking(params: CreateBookingParams): CreateBookingResult {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const property = this.getPropertyById(params.propertyId);
      if (!property) {
        throw Object.assign(new Error('Selected property was not found.'), { status: 404 });
      }

      const floor = (property.floors || []).find((f) => f.id === params.floorId);
      if (!floor) {
        throw Object.assign(new Error('Selected floor was not found.'), { status: 404 });
      }

      const room = (floor.rooms || []).find((r) => r.id === params.roomId);
      if (!room) {
        throw Object.assign(new Error('Selected room was not found.'), { status: 404 });
      }

      if (room.status !== 'available') {
        throw Object.assign(
          new Error(`Room ${room.label} is already occupied or booked. Please choose another available room.`),
          { status: 409 }
        );
      }

      const pricing = calculateBookingCommission({
        monthlyRent: room.rent,
        stayMonths: params.stayMonths,
        securityDeposit: params.securityDeposit ?? 0,
      });

      const nowIso = new Date().toISOString();
      const bookingId = `bkg_${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
      const moveInDate = (params.moveInDate || nowIso.slice(0, 10)).slice(0, 20);

      const booking: BookingRecord = {
        id: bookingId,
        propertyId: property.id,
        propertyName: property.name,
        propertyLocation: property.location,
        propertyType: property.propertyType === 'flat' ? 'flat' : 'hostel',
        floorId: floor.id,
        floorName: floor.name,
        roomId: room.id,
        roomLabel: room.label,
        studentUserId: params.student.userId,
        studentName: params.student.fullName,
        studentPhone: params.student.phone,
        studentEmail: params.student.email,
        monthlyRent: pricing.monthlyRent,
        stayMonths: pricing.stayMonths,
        rentSubtotal: pricing.rentSubtotal,
        securityDeposit: pricing.securityDeposit,
        baseTotal: pricing.baseTotal,
        commissionRate: pricing.commissionRate,
        commissionPercent: pricing.commissionPercent,
        commissionAmount: pricing.commissionAmount,
        totalPayable: pricing.totalPayable,
        landlordPayout: pricing.landlordPayout,
        moveInDate,
        status: 'confirmed',
        createdAt: nowIso,
        confirmedAt: nowIso,
      };

      this.db
        .prepare(
          `INSERT INTO bookings (
            id, property_id, property_name, property_location, property_type,
            floor_id, floor_name, room_id, room_label,
            student_user_id, student_name, student_phone, student_email,
            monthly_rent, stay_months, rent_subtotal, security_deposit,
            base_total, commission_rate, commission_percent, commission_amount,
            total_payable, landlord_payout, move_in_date, status, created_at, confirmed_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          booking.id,
          booking.propertyId,
          booking.propertyName,
          booking.propertyLocation,
          booking.propertyType,
          booking.floorId,
          booking.floorName,
          booking.roomId,
          booking.roomLabel,
          booking.studentUserId,
          booking.studentName,
          booking.studentPhone,
          booking.studentEmail,
          booking.monthlyRent,
          booking.stayMonths,
          booking.rentSubtotal,
          booking.securityDeposit,
          booking.baseTotal,
          booking.commissionRate,
          booking.commissionPercent,
          booking.commissionAmount,
          booking.totalPayable,
          booking.landlordPayout,
          booking.moveInDate,
          booking.status,
          booking.createdAt,
          booking.confirmedAt
        );

      // Update room to occupied and record the confirmed student tenant
      room.status = 'occupied';
      if (!Array.isArray(room.tenants)) {
        room.tenants = [];
      }
      room.tenants.unshift({
        id: `t-${bookingId}`,
        name: params.student.fullName,
        phone: params.student.phone,
        email: params.student.email,
        rentStatus: 'paid',
        moveInDate,
        bookingId,
      });
      property.updatedAt = nowIso;
      this.upsertProperty(property);

      const unitWord = property.propertyType === 'flat' ? 'Flat' : 'Room';
      const notification = {
        id: `notif-bkg-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        type: 'booking',
        bookingId: booking.id,
        propertyId: property.id,
        propertyName: property.name,
        roomLabel: room.label,
        title: `Confirmed Booking — ${unitWord} ${room.label} (${property.name})`,
        message: `${params.student.fullName} confirmed ${unitWord} ${room.label} for ${booking.stayMonths} month${booking.stayMonths > 1 ? 's' : ''}. Base: ₹${booking.baseTotal.toLocaleString('en-IN')} · 2% Commission: ₹${booking.commissionAmount.toLocaleString('en-IN')} · Total Paid: ₹${booking.totalPayable.toLocaleString('en-IN')}.`,
        aiHeadline: `Booking ${booking.id} confirmed · ₹${booking.commissionAmount.toLocaleString('en-IN')} (2%) commission applied.`,
        aiAction: `Prepare ${unitWord} ${room.label} for move-in on ${moveInDate}.`,
        read: false,
        createdAt: nowIso,
      };
      this.insertNotification(notification);

      this.db.exec('COMMIT');

      return {
        booking,
        property,
        notification,
        ledger: this.getCommissionLedger(),
      };
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  private mapBookingRow(row: Record<string, unknown>): BookingRecord {
    return {
      id: String(row.id),
      propertyId: String(row.property_id),
      propertyName: String(row.property_name),
      propertyLocation: String(row.property_location),
      propertyType: row.property_type === 'flat' ? 'flat' : 'hostel',
      floorId: String(row.floor_id),
      floorName: String(row.floor_name),
      roomId: String(row.room_id),
      roomLabel: String(row.room_label),
      studentUserId: String(row.student_user_id),
      studentName: String(row.student_name),
      studentPhone: String(row.student_phone),
      studentEmail: String(row.student_email),
      monthlyRent: Number(row.monthly_rent),
      stayMonths: Number(row.stay_months),
      rentSubtotal: Number(row.rent_subtotal),
      securityDeposit: Number(row.security_deposit),
      baseTotal: Number(row.base_total),
      commissionRate: Number(row.commission_rate),
      commissionPercent: Number(row.commission_percent),
      commissionAmount: Number(row.commission_amount),
      totalPayable: Number(row.total_payable),
      landlordPayout: Number(row.landlord_payout),
      moveInDate: String(row.move_in_date),
      status: 'confirmed',
      createdAt: String(row.created_at),
      confirmedAt: String(row.confirmed_at),
    };
  }

  // ---------------- VISIT REQUESTS ----------------

  public listVisitRequests(): Array<Record<string, unknown>> {
    const rows = this.db
      .prepare('SELECT payload_json FROM visit_requests ORDER BY created_at DESC')
      .all() as Array<{ payload_json: string }>;
    return rows.map((r) => JSON.parse(r.payload_json) as Record<string, unknown>);
  }

  public insertVisitRequest(reqRecord: Record<string, unknown>): Record<string, unknown> {
    const id = String(reqRecord.id || `vr-${Date.now()}`);
    const createdAt = String(reqRecord.createdAt || new Date().toISOString());
    const clean = { ...reqRecord, id, createdAt };
    this.db
      .prepare('INSERT OR REPLACE INTO visit_requests (id, payload_json, created_at) VALUES (?, ?, ?)')
      .run(id, JSON.stringify(clean), createdAt);
    return clean;
  }

  // ---------------- COMPLAINTS ----------------

  public listComplaints(): Array<Record<string, unknown>> {
    const rows = this.db
      .prepare('SELECT payload_json FROM complaints ORDER BY created_at DESC')
      .all() as Array<{ payload_json: string }>;
    return rows.map((r) => JSON.parse(r.payload_json) as Record<string, unknown>);
  }

  public insertComplaint(complaint: Record<string, unknown>): Record<string, unknown> {
    const id = String(complaint.id || `cmp-${Date.now()}`);
    const createdAt = String(complaint.createdAt || new Date().toISOString());
    const clean = { ...complaint, id, createdAt };
    this.db
      .prepare('INSERT OR REPLACE INTO complaints (id, payload_json, created_at) VALUES (?, ?, ?)')
      .run(id, JSON.stringify(clean), createdAt);
    return clean;
  }

  public updateComplaint(
    id: string,
    patch: { status?: string; landlordReply?: string }
  ): Record<string, unknown> | null {
    const row = this.db
      .prepare('SELECT payload_json, created_at FROM complaints WHERE id = ? LIMIT 1')
      .get(id) as { payload_json?: string; created_at?: string } | undefined;
    if (!row?.payload_json) return null;
    const current = JSON.parse(row.payload_json) as Record<string, unknown>;
    const updated: Record<string, unknown> = {
      ...current,
      ...(patch.status ? { status: patch.status } : {}),
      ...(patch.landlordReply !== undefined ? { landlordReply: patch.landlordReply } : {}),
    };
    this.db
      .prepare('UPDATE complaints SET payload_json = ? WHERE id = ?')
      .run(JSON.stringify(updated), id);
    return updated;
  }

  // ---------------- NOTIFICATIONS ----------------

  public listNotifications(): Array<Record<string, unknown>> {
    const rows = this.db
      .prepare('SELECT payload_json FROM notifications ORDER BY created_at DESC')
      .all() as Array<{ payload_json: string }>;
    return rows.map((r) => JSON.parse(r.payload_json) as Record<string, unknown>);
  }

  public insertNotification(notification: Record<string, unknown>): Record<string, unknown> {
    const id = String(notification.id || `notif-${Date.now()}`);
    const createdAt = String(notification.createdAt || new Date().toISOString());
    const clean = { ...notification, id, createdAt };
    this.db
      .prepare('INSERT OR REPLACE INTO notifications (id, payload_json, created_at) VALUES (?, ?, ?)')
      .run(id, JSON.stringify(clean), createdAt);
    return clean;
  }

  public markNotificationRead(id: string): void {
    const row = this.db
      .prepare('SELECT payload_json FROM notifications WHERE id = ? LIMIT 1')
      .get(id) as { payload_json?: string } | undefined;
    if (!row?.payload_json) return;
    const parsed = JSON.parse(row.payload_json) as Record<string, unknown>;
    parsed.read = true;
    this.db
      .prepare('UPDATE notifications SET payload_json = ? WHERE id = ?')
      .run(JSON.stringify(parsed), id);
  }

  public markAllNotificationsRead(): void {
    const all = this.listNotifications();
    const stmt = this.db.prepare('UPDATE notifications SET payload_json = ? WHERE id = ?');
    for (const n of all) {
      if (!n.read && n.id) {
        stmt.run(JSON.stringify({ ...n, read: true }), String(n.id));
      }
    }
  }

  public markNotificationsReadForComplaint(complaintId: string): void {
    const all = this.listNotifications();
    const stmt = this.db.prepare('UPDATE notifications SET payload_json = ? WHERE id = ?');
    for (const n of all) {
      if (n.complaintId === complaintId && n.id && !n.read) {
        stmt.run(JSON.stringify({ ...n, read: true }), String(n.id));
      }
    }
  }

  // ---------------- REVIEWS ----------------

  public listReviews(): Array<Record<string, unknown>> {
    const rows = this.db
      .prepare('SELECT payload_json FROM reviews ORDER BY created_at DESC')
      .all() as Array<{ payload_json: string }>;
    return rows.map((r) => JSON.parse(r.payload_json) as Record<string, unknown>);
  }

  public insertReview(review: Record<string, unknown>): Record<string, unknown> {
    const id = String(review.id || `rev-${Date.now()}`);
    const createdAt = String(review.createdAt || new Date().toISOString());
    const clean = { ...review, id, createdAt };
    this.db
      .prepare('INSERT OR REPLACE INTO reviews (id, payload_json, created_at) VALUES (?, ?, ?)')
      .run(id, JSON.stringify(clean), createdAt);
    return clean;
  }

  // ---------------- NOTICES ----------------

  public listNotices(): Array<Record<string, unknown>> {
    const rows = this.db
      .prepare('SELECT payload_json FROM notices ORDER BY created_at DESC')
      .all() as Array<{ payload_json: string }>;
    return rows.map((r) => JSON.parse(r.payload_json) as Record<string, unknown>);
  }

  public insertNotice(notice: Record<string, unknown>): Record<string, unknown> {
    const id = String(notice.id || `not-${Date.now()}`);
    const createdAt = String(notice.createdAt || new Date().toISOString());
    const clean = { ...notice, id, createdAt };
    this.db
      .prepare('INSERT OR REPLACE INTO notices (id, payload_json, created_at) VALUES (?, ?, ?)')
      .run(id, JSON.stringify(clean), createdAt);
    return clean;
  }

  public deleteNotice(id: string): boolean {
    const info = this.db.prepare('DELETE FROM notices WHERE id = ?').run(id);
    return Number(info.changes || 0) > 0;
  }
}
