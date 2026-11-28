import 'dotenv/config';
import crypto from 'crypto';
import express, { type Request, type Response, type NextFunction } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';
import { LocalHostDatabase, type StoredUserRecord } from './src/server/localDb.ts';
import { PLATFORM_COMMISSION_RATE } from './src/server/commission.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// ============================================================================
// SERVER-SIDE AUTHENTICATION & ACCOUNT STORAGE (scrypt + HMAC-SHA256 Bearer)
// ============================================================================
type UserRole = 'student' | 'landlord';

interface StudentProfileDetails {
  fullName: string;
  phone: string;
  collegeName: string;
  courseYear: string;
  preferredLocation: string;
  preferredCategory: 'hostel' | 'flat';
  genderPreference: 'Boys' | 'Girls' | 'Co-living';
  guardianPhone?: string;
}

interface LandlordProfileDetails {
  fullName: string;
  phone: string;
  businessName: string;
  operatingCity: string;
  propertyFocus: 'hostel' | 'flat' | 'both';
  totalUnits?: number;
  businessRegId?: string;
}

interface StoredUser {
  id: string;
  role: UserRole;
  email: string;
  passwordSalt: string;
  passwordHash: string;
  profile: StudentProfileDetails | LandlordProfileDetails;
  createdAt: string;
  updatedAt: string;
}

interface PublicUser {
  id: string;
  role: UserRole;
  email: string;
  profile: StudentProfileDetails | LandlordProfileDetails;
  createdAt: string;
  updatedAt: string;
}

interface AuthenticatedRequest extends Request {
  authUser?: PublicUser;
  authJti?: string;
}

const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const SESSION_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const PRIMARY_DATA_DIR = path.resolve(__dirname, '.staygrid-data');

// Localhost SQLite database (no Firebase or external cloud DB required)
const localDb = new LocalHostDatabase({ dataDir: PRIMARY_DATA_DIR, dbFileName: 'staygrid.db' });

const revokedJtis = new Set<string>();
const authRateMap = new Map<string, number[]>();

function checkAuthRateLimit(ip: string, limit = 60, windowMs = 10 * 60 * 1000): boolean {
  const now = Date.now();
  const prev = authRateMap.get(ip) || [];
  const recent = prev.filter((ts) => now - ts < windowMs);
  if (recent.length >= limit) {
    authRateMap.set(ip, recent);
    return false;
  }
  recent.push(now);
  authRateMap.set(ip, recent);
  return true;
}

function sanitizeUser(u: StoredUser | StoredUserRecord): PublicUser {
  return {
    id: u.id,
    role: u.role,
    email: u.email,
    profile: u.profile as unknown as StudentProfileDetails | LandlordProfileDetails,
    createdAt: u.createdAt,
    updatedAt: u.updatedAt,
  };
}

function hashPassword(password: string): { salt: string; hash: string } {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 }).toString('hex');
  return { salt, hash };
}

function verifyPassword(password: string, salt: string, expectedHash: string): boolean {
  try {
    const derived = crypto.scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 });
    const expected = Buffer.from(expectedHash, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function signSessionToken(user: StoredUser | StoredUserRecord): string {
  const now = Date.now();
  const payload = {
    jti: crypto.randomBytes(16).toString('hex'),
    sub: user.id,
    role: user.role,
    email: user.email,
    iat: now,
    exp: now + SESSION_TTL_MS,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sigB64 = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payloadB64)
    .digest('base64url');
  return `${payloadB64}.${sigB64}`;
}

function verifySessionToken(token: string): { user: StoredUserRecord; jti: string } | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return null;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payloadB64)
    .digest('base64url');

  const sigBuf = Buffer.from(sigB64, 'utf8');
  const expBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      jti?: string;
      sub?: string;
      exp?: number;
    };
    if (!payload.jti || !payload.sub || typeof payload.exp !== 'number') return null;
    if (Date.now() > payload.exp) return null;
    if (revokedJtis.has(payload.jti)) return null;

    const user = localDb.findUserById(payload.sub);
    if (!user) return null;
    return { user, jti: payload.jti };
  } catch {
    return null;
  }
}

function cleanStr(val: unknown, maxLen: number): string {
  return typeof val === 'string' ? val.trim().slice(0, maxLen) : '';
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) && email.length <= 120;
}

function isValidPhone(phone: string): boolean {
  const digits = phone.replace(/\D/g, '');
  return digits.length >= 10 && digits.length <= 15;
}

function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Please sign in to access this feature.' });
    return;
  }
  const token = header.slice('Bearer '.length).trim();
  const verified = verifySessionToken(token);
  if (!verified) {
    res.status(401).json({ error: 'Your session has expired. Please sign in again.' });
    return;
  }
  req.authUser = sanitizeUser(verified.user);
  req.authJti = verified.jti;
  next();
}

function requireRole(role: UserRole) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.authUser) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (req.authUser.role !== role) {
      res.status(403).json({
        error: `This action requires a ${role === 'landlord' ? 'Landlord' : 'Student'} account.`,
      });
      return;
    }
    next();
  };
}

// Shared server-side Gemini SDK client with required telemetry header
function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please check your API key in the Settings > Secrets panel.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

// Graceful exponential backoff for transient 5xx / rate-limit errors
async function withRetry<T>(fn: () => Promise<T>, maxAttempts = 3): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err: unknown) {
      lastError = err;
      const status =
        typeof err === 'object' && err !== null && 'status' in err
          ? Number((err as { status?: unknown }).status)
          : 0;
      const isRetryable = status === 500 || status === 502 || status === 503 || status === 504;
      if (!isRetryable || attempt === maxAttempts) {
        throw err;
      }
      await new Promise((resolve) => setTimeout(resolve, 400 * Math.pow(2, attempt - 1)));
    }
  }
  throw lastError;
}

interface GroundingLink {
  type: 'web';
  title: string;
  uri: string;
  snippets?: string[];
}

function extractGroundingLinks(response: unknown): GroundingLink[] {
  const links: GroundingLink[] = [];
  const seen = new Set<string>();
  const r = response as {
    candidates?: Array<{
      groundingMetadata?: {
        groundingChunks?: Array<{
          web?: { uri?: string; title?: string };
        }>;
      };
    }>;
  };

  const chunks = r?.candidates?.[0]?.groundingMetadata?.groundingChunks;
  if (!Array.isArray(chunks)) return links;

  for (const chunk of chunks) {
    if (chunk?.web?.uri && !seen.has(chunk.web.uri)) {
      seen.add(chunk.web.uri);
      links.push({
        type: 'web',
        title: chunk.web.title || chunk.web.uri,
        uri: chunk.web.uri,
      });
    }
  }
  return links;
}

function formatApiError(err: unknown): { status: number; message: string } {
  const e = err as { status?: number; message?: string };
  const status = typeof e?.status === 'number' && e.status >= 400 && e.status < 600 ? e.status : 500;
  const rawMessage = e?.message || 'Unexpected error communicating with Gemini API.';

  if (status === 403 || rawMessage.includes('PERMISSION_DENIED') || rawMessage.includes('API_KEY_INVALID')) {
    return {
      status: status === 500 ? 403 : status,
      message: 'Gemini API key error. Please verify your API key in the Settings > Secrets panel.',
    };
  }
  if (status === 429 || rawMessage.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      message:
        'Gemini API quota exceeded. Please try again shortly or select a billing-enabled key in Settings > Secrets.',
    };
  }
  return { status, message: rawMessage };
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '8mb' }));

  // Support X-HTTP-Method-Override so strict proxies that block PATCH/DELETE with 405 can tunnel via POST
  app.use('/api', (req, res, next) => {
    const override = String(req.headers['x-http-method-override'] || '').trim().toUpperCase();
    if (req.method === 'POST' && (override === 'PATCH' || override === 'DELETE' || override === 'PUT')) {
      req.method = override;
    }
    if (req.method === 'OPTIONS') {
      res.setHeader('Allow', 'GET, POST, PATCH, PUT, DELETE, OPTIONS');
      res.status(204).end();
      return;
    }
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      database: {
        engine: 'sqlite-localhost',
        host: 'localhost',
        file: path.basename(localDb.dbFilePath),
      },
      commissionRate: PLATFORM_COMMISSION_RATE,
    });
  });

  // 1. Authentication & Account Routes (Students & Landlords)
  app.post('/api/auth/register', (req, res) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    if (!checkAuthRateLimit(ip)) {
      res.status(429).json({ error: 'Too many attempts. Please wait a few minutes and try again.' });
      return;
    }

    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const role = body.role === 'landlord' ? 'landlord' : body.role === 'student' ? 'student' : null;
    if (!role) {
      res.status(400).json({ error: 'Please select whether you are registering as a Student or Landlord.' });
      return;
    }

    const email = cleanStr(body.email, 120).toLowerCase();
    const password = typeof body.password === 'string' ? body.password : '';
    const fullName = cleanStr(body.fullName, 80);
    const phone = cleanStr(body.phone, 24);

    if (fullName.length < 2) {
      res.status(400).json({ error: 'Please enter your full name (at least 2 characters).' });
      return;
    }
    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (!isValidPhone(phone)) {
      res.status(400).json({ error: 'Please enter a valid phone number (at least 10 digits).' });
      return;
    }
    if (password.length < 8 || password.length > 128) {
      res.status(400).json({ error: 'Password must be between 8 and 128 characters.' });
      return;
    }

    const existing = localDb.findUserByEmail(email);
    if (existing) {
      res.status(409).json({
        error: 'An account with this email already exists. Please sign in instead.',
      });
      return;
    }

    let profile: StudentProfileDetails | LandlordProfileDetails;
    if (role === 'student') {
      const collegeName = cleanStr(body.collegeName, 120);
      const courseYear = cleanStr(body.courseYear, 80);
      const preferredLocation = cleanStr(body.preferredLocation, 120);
      const preferredCategory = body.preferredCategory === 'flat' ? 'flat' : 'hostel';
      const genderRaw = cleanStr(body.genderPreference, 20);
      const genderPreference: 'Boys' | 'Girls' | 'Co-living' =
        genderRaw === 'Boys' || genderRaw === 'Girls' ? genderRaw : 'Co-living';
      const guardianPhone = cleanStr(body.guardianPhone, 24);

      if (collegeName.length < 2) {
        res.status(400).json({ error: 'Please enter your college or university name.' });
        return;
      }
      if (courseYear.length < 2) {
        res.status(400).json({ error: 'Please enter your course and year of study.' });
        return;
      }
      if (preferredLocation.length < 2) {
        res.status(400).json({ error: 'Please enter your preferred city or neighborhood.' });
        return;
      }

      profile = {
        fullName,
        phone,
        collegeName,
        courseYear,
        preferredLocation,
        preferredCategory,
        genderPreference,
        ...(guardianPhone ? { guardianPhone } : {}),
      };
    } else {
      const businessName = cleanStr(body.businessName, 120);
      const operatingCity = cleanStr(body.operatingCity, 120);
      const focusRaw = cleanStr(body.propertyFocus, 20);
      const propertyFocus: 'hostel' | 'flat' | 'both' =
        focusRaw === 'flat' || focusRaw === 'both' ? focusRaw : 'hostel';
      const totalUnitsNum = Number(body.totalUnits);
      const totalUnits =
        Number.isFinite(totalUnitsNum) && totalUnitsNum >= 0 && totalUnitsNum <= 5000
          ? Math.floor(totalUnitsNum)
          : undefined;
      const businessRegId = cleanStr(body.businessRegId, 60);

      if (businessName.length < 2) {
        res.status(400).json({ error: 'Please enter your PG, hostel, or property business name.' });
        return;
      }
      if (operatingCity.length < 2) {
        res.status(400).json({ error: 'Please enter the city or area where your property is located.' });
        return;
      }

      profile = {
        fullName,
        phone,
        businessName,
        operatingCity,
        propertyFocus,
        ...(typeof totalUnits === 'number' ? { totalUnits } : {}),
        ...(businessRegId ? { businessRegId } : {}),
      };
    }

    const { salt, hash } = hashPassword(password);
    const nowIso = new Date().toISOString();
    const newUser: StoredUser = {
      id: `usr_${crypto.randomBytes(10).toString('hex')}`,
      role,
      email,
      passwordSalt: salt,
      passwordHash: hash,
      profile,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    localDb.insertUser({
      id: newUser.id,
      role: newUser.role,
      email: newUser.email,
      passwordSalt: newUser.passwordSalt,
      passwordHash: newUser.passwordHash,
      profile: newUser.profile as unknown as Record<string, unknown>,
      createdAt: newUser.createdAt,
      updatedAt: newUser.updatedAt,
    });

    const token = signSessionToken(newUser);
    res.status(201).json({
      token,
      user: sanitizeUser(newUser),
    });
  });

  app.post('/api/auth/login', (req, res) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    if (!checkAuthRateLimit(ip)) {
      res.status(429).json({ error: 'Too many login attempts. Please wait a few minutes and try again.' });
      return;
    }

    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const email = cleanStr(body.email, 120).toLowerCase();
    const password = typeof body.password === 'string' ? body.password : '';
    const expectedRole =
      body.expectedRole === 'student' || body.expectedRole === 'landlord' ? body.expectedRole : null;

    if (!isValidEmail(email) || !password) {
      res.status(400).json({ error: 'Please enter a valid email address and password.' });
      return;
    }

    const user = localDb.findUserByEmail(email);
    if (!user || !verifyPassword(password, user.passwordSalt, user.passwordHash)) {
      res.status(401).json({ error: 'Invalid email address or password.' });
      return;
    }

    if (expectedRole && user.role !== expectedRole) {
      const actualLabel = user.role === 'landlord' ? 'Landlord / Owner' : 'Student / Tenant';
      res.status(403).json({
        error: `This email is registered as a ${actualLabel} account. Switch to ${actualLabel} to sign in.`,
        actualRole: user.role,
      });
      return;
    }

    const token = signSessionToken(user);
    res.json({
      token,
      user: sanitizeUser(user),
    });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    res.json({ user: req.authUser });
  });

  app.patch('/api/auth/profile', requireAuth, (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser;
    if (!authUser) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    const current = localDb.findUserById(authUser.id);
    if (!current) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }

    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const currentProfile = current.profile as unknown as StudentProfileDetails | LandlordProfileDetails;
    const fullName = cleanStr(body.fullName, 80) || currentProfile.fullName;
    const phone = cleanStr(body.phone, 24) || currentProfile.phone;

    if (fullName.length < 2) {
      res.status(400).json({ error: 'Full name must be at least 2 characters.' });
      return;
    }
    if (!isValidPhone(phone)) {
      res.status(400).json({ error: 'Please enter a valid phone number.' });
      return;
    }

    let nextProfile: StudentProfileDetails | LandlordProfileDetails;
    if (current.role === 'student') {
      const prev = currentProfile as StudentProfileDetails;
      const genderRaw = cleanStr(body.genderPreference, 20);
      nextProfile = {
        fullName,
        phone,
        collegeName: cleanStr(body.collegeName, 120) || prev.collegeName,
        courseYear: cleanStr(body.courseYear, 80) || prev.courseYear,
        preferredLocation: cleanStr(body.preferredLocation, 120) || prev.preferredLocation,
        preferredCategory:
          body.preferredCategory === 'flat'
            ? 'flat'
            : body.preferredCategory === 'hostel'
            ? 'hostel'
            : prev.preferredCategory,
        genderPreference:
          genderRaw === 'Boys' || genderRaw === 'Girls' || genderRaw === 'Co-living'
            ? genderRaw
            : prev.genderPreference,
        ...(cleanStr(body.guardianPhone, 24) ? { guardianPhone: cleanStr(body.guardianPhone, 24) } : {}),
      };
    } else {
      const prev = currentProfile as LandlordProfileDetails;
      const focusRaw = cleanStr(body.propertyFocus, 20);
      const totalUnitsNum = Number(body.totalUnits);
      const totalUnits =
        body.totalUnits !== '' &&
        body.totalUnits !== undefined &&
        Number.isFinite(totalUnitsNum) &&
        totalUnitsNum >= 0 &&
        totalUnitsNum <= 5000
          ? Math.floor(totalUnitsNum)
          : prev.totalUnits;
      const regId = cleanStr(body.businessRegId, 60);
      nextProfile = {
        fullName,
        phone,
        businessName: cleanStr(body.businessName, 120) || prev.businessName,
        operatingCity: cleanStr(body.operatingCity, 120) || prev.operatingCity,
        propertyFocus:
          focusRaw === 'hostel' || focusRaw === 'flat' || focusRaw === 'both'
            ? focusRaw
            : prev.propertyFocus,
        ...(typeof totalUnits === 'number' ? { totalUnits } : {}),
        ...(regId ? { businessRegId: regId } : {}),
      };
    }

    const updated = localDb.updateUserProfile(
      current.id,
      nextProfile as unknown as Record<string, unknown>,
      new Date().toISOString()
    );
    if (!updated) {
      res.status(500).json({ error: 'Could not update profile right now.' });
      return;
    }

    res.json({ user: sanitizeUser(updated) });
  });

  app.post('/api/auth/logout', requireAuth, (req: AuthenticatedRequest, res) => {
    if (req.authJti) {
      revokedJtis.add(req.authJti);
    }
    res.json({ ok: true });
  });

  // ============================================================================
  // 1D. LOCALHOST SQLITE DATABASE ROUTES (/api/db/*) — PROPERTIES, BOOKINGS (2% COMMISSION), ETC.
  // ============================================================================
  app.get('/api/db/properties', (_req, res) => {
    res.json({
      database: { engine: 'sqlite-localhost', host: 'localhost', file: path.basename(localDb.dbFilePath) },
      properties: localDb.listProperties(),
    });
  });

  app.get('/api/db/state', requireAuth, (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser!;
    const bookingFilter = authUser.role === 'student' ? { studentUserId: authUser.id } : undefined;
    const bookings = localDb.listBookings(bookingFilter);
    res.json({
      database: {
        engine: 'sqlite-localhost',
        host: 'localhost',
        file: path.basename(localDb.dbFilePath),
      },
      commissionRate: PLATFORM_COMMISSION_RATE,
      properties: localDb.listProperties(),
      bookings,
      commissionLedger: localDb.getCommissionLedger(bookingFilter),
      visitRequests: localDb.listVisitRequests(),
      complaints: localDb.listComplaints(),
      notifications: authUser.role === 'landlord' ? localDb.listNotifications() : [],
      reviews: localDb.listReviews(),
      notices: localDb.listNotices(),
    });
  });

  app.post('/api/db/properties', requireAuth, requireRole('landlord'), (req: AuthenticatedRequest, res) => {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const prop = body.property as Record<string, unknown> | undefined;
    if (!prop || typeof prop !== 'object') {
      res.status(400).json({ error: 'Property payload is required.' });
      return;
    }
    const id = cleanStr(prop.id, 120) || `prop-${Date.now()}`;
    const name = cleanStr(prop.name, 140);
    const location = cleanStr(prop.location, 160);
    const owner = (prop.owner && typeof prop.owner === 'object' ? prop.owner : {}) as Record<string, unknown>;
    const ownerName = cleanStr(owner.name, 100);
    const ownerPhone = cleanStr(owner.phone, 28);
    const ownerEmail = cleanStr(owner.email, 120);
    const floors = Array.isArray(prop.floors) ? prop.floors : [];

    if (!name || !location || !ownerName || !isValidPhone(ownerPhone) || !isValidEmail(ownerEmail)) {
      res.status(400).json({ error: 'Valid property name, location, and owner contact details are required.' });
      return;
    }
    if (floors.length === 0) {
      res.status(400).json({ error: 'At least one floor with rooms is required.' });
      return;
    }

    const saved = localDb.upsertProperty({
      ...(prop as unknown as Parameters<typeof localDb.upsertProperty>[0]),
      id,
      propertyType: prop.propertyType === 'flat' ? 'flat' : 'hostel',
      name,
      location,
      owner: { name: ownerName, phone: ownerPhone, email: ownerEmail },
      updatedAt: new Date().toISOString(),
    });

    res.json({ property: saved, properties: localDb.listProperties() });
  });

  app.get('/api/db/bookings', requireAuth, (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser!;
    const filter = authUser.role === 'student' ? { studentUserId: authUser.id } : undefined;
    res.json({
      commissionRate: PLATFORM_COMMISSION_RATE,
      bookings: localDb.listBookings(filter),
      commissionLedger: localDb.getCommissionLedger(filter),
    });
  });

  app.post('/api/db/bookings', requireAuth, requireRole('student'), (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser!;
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const propertyId = cleanStr(body.propertyId, 120);
    const floorId = cleanStr(body.floorId, 120);
    const roomId = cleanStr(body.roomId, 120);
    const stayMonths = Math.floor(Number(body.stayMonths ?? 1));
    const securityDeposit = body.securityDeposit === undefined ? 0 : Number(body.securityDeposit);
    const moveInDate = cleanStr(body.moveInDate, 20) || new Date().toISOString().slice(0, 10);
    const confirmAccepted = body.confirmed === true;

    if (!propertyId || !floorId || !roomId) {
      res.status(400).json({ error: 'Property, floor, and room identifiers are required to book.' });
      return;
    }
    if (!confirmAccepted) {
      res.status(400).json({ error: 'Please confirm your room booking and 2% commission charge before submitting.' });
      return;
    }
    if (!Number.isInteger(stayMonths) || stayMonths < 1 || stayMonths > 24) {
      res.status(400).json({ error: 'Stay duration must be between 1 and 24 months.' });
      return;
    }
    if (!Number.isFinite(securityDeposit) || securityDeposit < 0 || securityDeposit > 500000) {
      res.status(400).json({ error: 'Security deposit must be a valid non-negative amount.' });
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(moveInDate)) {
      res.status(400).json({ error: 'Please provide a valid move-in date (YYYY-MM-DD).' });
      return;
    }

    try {
      const studentProfile = authUser.profile as StudentProfileDetails;
      const result = localDb.createConfirmedBooking({
        propertyId,
        floorId,
        roomId,
        stayMonths,
        securityDeposit,
        moveInDate,
        student: {
          userId: authUser.id,
          fullName: cleanStr(body.studentName, 80) || studentProfile.fullName || authUser.email,
          phone: cleanStr(body.studentPhone, 24) || studentProfile.phone || '',
          email: authUser.email,
        },
      });

      res.status(201).json({
        booking: result.booking,
        property: result.property,
        properties: localDb.listProperties(),
        bookings: localDb.listBookings({ studentUserId: authUser.id }),
        commissionLedger: localDb.getCommissionLedger({ studentUserId: authUser.id }),
      });
    } catch (err: unknown) {
      const e = err as { status?: number; message?: string };
      const status = typeof e?.status === 'number' ? e.status : 400;
      res.status(status).json({ error: e?.message || 'Could not confirm booking.' });
    }
  });

  app.post('/api/db/visit-requests', requireAuth, (req: AuthenticatedRequest, res) => {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const propertyId = cleanStr(body.propertyId, 120);
    const roomId = cleanStr(body.roomId, 120);
    if (!propertyId || !roomId) {
      res.status(400).json({ error: 'Property and room IDs are required.' });
      return;
    }
    const authUser = req.authUser!;
    const saved = localDb.insertVisitRequest({
      id: cleanStr(body.id, 80) || `vr-${Date.now()}`,
      propertyId,
      propertyName: cleanStr(body.propertyName, 140),
      roomId,
      roomLabel: cleanStr(body.roomLabel, 40),
      tenantName: cleanStr(body.tenantName, 80) || authUser.profile.fullName || authUser.email,
      tenantPhone: cleanStr(body.tenantPhone, 24) || authUser.profile.phone || '',
      tenantEmail: cleanStr(body.tenantEmail, 120) || authUser.email,
      createdAt: new Date().toISOString(),
    });
    res.status(201).json({ visitRequest: saved, visitRequests: localDb.listVisitRequests() });
  });

  app.post('/api/db/complaints', requireAuth, (req: AuthenticatedRequest, res) => {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const complaint = body.complaint as Record<string, unknown> | undefined;
    const notification = body.notification as Record<string, unknown> | undefined;
    if (!complaint || !cleanStr(complaint.subject, 200) || !cleanStr(complaint.letterBody, 4000)) {
      res.status(400).json({ error: 'Complaint subject and details are required.' });
      return;
    }
    const savedComplaint = localDb.insertComplaint(complaint);
    if (notification && typeof notification === 'object') {
      localDb.insertNotification(notification);
    }
    res.status(201).json({
      complaint: savedComplaint,
      complaints: localDb.listComplaints(),
    });
  });

  app.patch('/api/db/complaints/:id', requireAuth, requireRole('landlord'), (req: AuthenticatedRequest, res) => {
    const id = cleanStr(req.params.id, 100);
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const statusRaw = cleanStr(body.status, 30);
    const allowedStatuses = new Set(['Pending', 'In Progress', 'Resolved']);
    const status = allowedStatuses.has(statusRaw) ? statusRaw : undefined;
    const landlordReply =
      body.landlordReply !== undefined ? cleanStr(body.landlordReply, 1200) : undefined;

    const updated = localDb.updateComplaint(id, { status, landlordReply });
    if (!updated) {
      res.status(404).json({ error: 'Complaint not found.' });
      return;
    }
    localDb.markNotificationsReadForComplaint(id);
    res.json({
      complaint: updated,
      complaints: localDb.listComplaints(),
      notifications: localDb.listNotifications(),
    });
  });

  app.patch('/api/db/notifications/read-all', requireAuth, requireRole('landlord'), (_req, res) => {
    localDb.markAllNotificationsRead();
    res.json({ notifications: localDb.listNotifications() });
  });

  app.patch('/api/db/notifications/:id/read', requireAuth, requireRole('landlord'), (req, res) => {
    const id = cleanStr(req.params.id, 100);
    localDb.markNotificationRead(id);
    res.json({ notifications: localDb.listNotifications() });
  });

  app.post('/api/db/reviews', requireAuth, (req: AuthenticatedRequest, res) => {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const review = body.review as Record<string, unknown> | undefined;
    if (!review || !cleanStr(review.propertyId, 120) || !cleanStr(review.comment, 1200)) {
      res.status(400).json({ error: 'Valid room review details are required.' });
      return;
    }
    const saved = localDb.insertReview(review);
    res.status(201).json({ review: saved, reviews: localDb.listReviews() });
  });

  app.post('/api/db/notices', requireAuth, requireRole('landlord'), (req: AuthenticatedRequest, res) => {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const notice = body.notice as Record<string, unknown> | undefined;
    if (!notice || !cleanStr(notice.title, 200) || !cleanStr(notice.message, 3000)) {
      res.status(400).json({ error: 'Notice title and message are required.' });
      return;
    }
    const saved = localDb.insertNotice(notice);
    res.status(201).json({ notice: saved, notices: localDb.listNotices() });
  });

  app.delete('/api/db/notices/:id', requireAuth, requireRole('landlord'), (req, res) => {
    const id = cleanStr(req.params.id, 100);
    localDb.deleteNotice(id);
    res.json({ ok: true, notices: localDb.listNotices() });
  });

  // 2. Multi-turn Landlord AI Agent (Rent Dues, Complaints, Notices & Search Grounding)
  app.post('/api/ai/landlord-agent', requireAuth, requireRole('landlord'), async (req, res) => {
    try {
      const { messages, mode = 'ops', context = {} } = req.body || {};
      if (!Array.isArray(messages) || messages.length === 0) {
        res.status(400).json({ error: 'Messages array is required.' });
        return;
      }

      const ai = getGeminiClient();
      const safeHistory = messages
        .slice(-14)
        .map((m: { role?: string; text?: string }) => ({
          role: m.role === 'model' ? 'model' : 'user',
          parts: [{ text: String(m.text || '').slice(0, 4000) }],
        }))
        .filter((m: { parts: Array<{ text: string }> }) => m.parts[0].text.trim().length > 0);

      if (safeHistory.length === 0) {
        res.status(400).json({ error: 'At least one non-empty message is required.' });
        return;
      }

      const contextSnapshot = JSON.stringify(context).slice(0, 24000);
      const baseInstruction = [
        'You are the StayGrid Landlord AI Operations Agent for an Indian college hostel, PG, and residential flats management platform.',
        'Always format currency in Indian Rupees (₹) with commas (e.g., ₹9,200).',
        'Be concise, structured, accurate, and directly actionable. Use crisp bullet points or compact tables when summarizing dues, pending rents, or maintenance complaints.',
        'Never invent tenant names, phone numbers, rent amounts, or complaints that are not in the LIVE PORTFOLIO DATA below.',
        'When asked about dues or rents, break down: (1) Total Collected vs Total Pending Dues, (2) exact tenants with pending rent status including property, room/flat number, monthly rent, and contact info, and (3) offer or draft ready-to-send polite rent reminders.',
        'When asked about maintenance complaints, prioritize High/Urgent issues first, cite the exact room/flat and tenant name, and recommend clear next steps.',
        `LIVE PORTFOLIO DATA (JSON): ${contextSnapshot}`,
      ].join('\n');

      let config: Record<string, unknown> = {
        systemInstruction: baseInstruction,
      };

      if (mode === 'search') {
        config = {
          systemInstruction:
            baseInstruction +
            '\nYou are currently in Search Grounding mode. Provide up-to-date real-world rental benchmarks, local utility/electricity tariff norms, hostel/PG regulations, or maintenance cost estimates grounded in current web search results.',
          tools: [{ googleSearch: {} }],
        };
      }

      const response = await withRetry(() =>
        ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: safeHistory,
          config,
        })
      );

      const text = response.text || 'I could not generate a response right now. Please try rephrasing your request.';
      const groundingLinks = extractGroundingLinks(response);

      res.json({
        reply: text,
        mode,
        model: 'gemini-4-hydrogen',
        groundingLinks,
      });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 3. Fast AI Triage when a Tenant files a Maintenance Complaint Letter (gemini-3.1-flash-lite)
  app.post('/api/ai/complaint-alert', requireAuth, async (req, res) => {
    try {
      const { complaint } = req.body || {};
      if (!complaint || !complaint.subject || !complaint.letterBody) {
        res.status(400).json({ error: 'Complaint subject and letter body are required.' });
        return;
      }

      const ai = getGeminiClient();
      const prompt = [
        'Analyze this tenant maintenance complaint letter and produce a concise landlord alert briefing.',
        `Property: ${complaint.propertyName || 'Unknown'}`,
        `Room/Flat: ${complaint.roomLabel || 'General'}`,
        `Tenant: ${complaint.tenantName || 'Tenant'}`,
        `Category: ${complaint.category || 'Maintenance'}`,
        `Tenant-selected urgency: ${complaint.urgency || 'Medium'}`,
        `Subject: ${complaint.subject}`,
        `Letter: ${complaint.letterBody}`,
      ].join('\n');

      const response = await withRetry(() =>
        ai.models.generateContent({
          model: 'gemini-3.1-flash-lite',
          contents: prompt,
          config: {
            systemInstruction:
              'You triage student hostel and residential flat maintenance complaints for landlords. Return strictly valid JSON matching the schema.',
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                priority: {
                  type: Type.STRING,
                  description: 'One of: Urgent, High, Medium, Low',
                },
                alertHeadline: {
                  type: Type.STRING,
                  description: 'One-sentence notification headline for the landlord.',
                },
                recommendedAction: {
                  type: Type.STRING,
                  description: 'Practical next step for the landlord or maintenance staff in 1-2 sentences.',
                },
                suggestedSla: {
                  type: Type.STRING,
                  description: 'Target resolution timeframe, e.g. "Within 4 hours" or "Within 24 hours".',
                },
              },
              required: ['priority', 'alertHeadline', 'recommendedAction', 'suggestedSla'],
            },
          },
        })
      );

      const raw = (response.text || '{}').trim();
      const parsed = JSON.parse(raw);
      res.json({ triage: parsed, model: 'gemini-3.1-flash-lite' });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 4. Tenant Neighborhood Discovery (Search Grounding)
  app.post('/api/ai/neighborhood-guide', requireAuth, async (req, res) => {
    try {
      const { query, locationName } = req.body || {};
      if (!query || typeof query !== 'string') {
        res.status(400).json({ error: 'A neighborhood question or search query is required.' });
        return;
      }

      const ai = getGeminiClient();
      const prompt = `Location context: ${locationName || 'India'}.\nStudent/Tenant question: ${query.slice(0, 1200)}`;

      const config: Record<string, unknown> = {
        systemInstruction:
          'You help college students and tenants evaluate neighborhoods, commute options, safety, living costs, and nearby colleges using live web search data. Be concise and helpful.',
        tools: [{ googleSearch: {} }],
      };

      const response = await withRetry(() =>
        ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: prompt,
          config,
        })
      );

      res.json({
        answer: response.text || 'No neighborhood details were returned. Try another query.',
        mode: 'search',
        model: 'gemini-4-hydrogen',
        groundingLinks: extractGroundingLinks(response),
      });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Ensure /api/* always responds with JSON (never HTML) on unknown routes or malformed bodies
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  app.use('/api', (err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const e = err as { status?: number; type?: string; message?: string };
    if (e?.type === 'entity.parse.failed' || e?.status === 400) {
      res.status(400).json({ error: 'Invalid request payload.' });
      return;
    }
    res.status(500).json({ error: 'StayGrid server error. Please try again.' });
  });

  // Static / Vite middleware
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`StayGrid server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start StayGrid server:', err);
  process.exit(1);
});
