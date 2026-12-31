import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { DEFAULT_CATALOG } from './src/data/defaultCatalog.ts';
import type {
  AdminManagedSettings,
  ExamItem,
  InstructionItem,
  LanguagePack,
  MigwoRadCatalog,
  NSLItem,
} from './src/types/migworad.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.resolve(__dirname, 'server-data');
const MEDIA_DIR = path.resolve(DATA_DIR, 'media');
const CATALOG_FILE = path.resolve(DATA_DIR, 'catalog.json');
const ADMIN_AUTH_FILE = path.resolve(DATA_DIR, 'admin-auth.json');

fs.mkdirSync(MEDIA_DIR, { recursive: true });

interface AdminAuthRecord {
  salt: string;
  hash: string;
  createdAt: string;
}

interface MediaIndexEntry {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  kind: 'audio' | 'video' | 'image';
}

const MEDIA_INDEX_FILE = path.resolve(DATA_DIR, 'media-index.json');

const SESSION_SECRET =
  process.env.SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');
const SESSION_TTL_MS = 8 * 60 * 60 * 1000;
const revokedTokens = new Set<string>();
const loginAttempts = new Map<string, { count: number; resetAt: number }>();

function safeJsonRead<T>(filePath: string, fallback: T): T {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    return JSON.parse(fs.readFileSync(filePath, 'utf8')) as T;
  } catch {
    return fallback;
  }
}

function safeJsonWrite<T>(filePath: string, data: T): void {
  const tmpPath = `${filePath}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmpPath, filePath);
}

function getCatalog(): MigwoRadCatalog {
  if (!fs.existsSync(CATALOG_FILE)) {
    safeJsonWrite(CATALOG_FILE, DEFAULT_CATALOG);
    return structuredClone(DEFAULT_CATALOG);
  }
  return safeJsonRead<MigwoRadCatalog>(CATALOG_FILE, structuredClone(DEFAULT_CATALOG));
}

function saveCatalog(catalog: MigwoRadCatalog): MigwoRadCatalog {
  catalog.updatedAt = new Date().toISOString();
  safeJsonWrite(CATALOG_FILE, catalog);
  return catalog;
}

function getMediaIndex(): Record<string, MediaIndexEntry> {
  return safeJsonRead<Record<string, MediaIndexEntry>>(MEDIA_INDEX_FILE, {});
}

function saveMediaIndex(index: Record<string, MediaIndexEntry>): void {
  safeJsonWrite(MEDIA_INDEX_FILE, index);
}

function resolveMediaPath(fileName: string): string | null {
  const safeBase = path.basename(fileName);
  const resolved = path.resolve(MEDIA_DIR, safeBase);
  if (!resolved.startsWith(MEDIA_DIR + path.sep)) return null;
  return resolved;
}

function getEnvPasscode(): string {
  return (process.env.ADMIN_PASSCODE ?? '').trim();
}

function getStoredAdminAuth(): AdminAuthRecord | null {
  if (!fs.existsSync(ADMIN_AUTH_FILE)) return null;
  return safeJsonRead<AdminAuthRecord | null>(ADMIN_AUTH_FILE, null);
}

function hashPassword(password: string, saltHex?: string): { salt: string; hash: string } {
  const salt = saltHex ? Buffer.from(saltHex, 'hex') : crypto.randomBytes(16);
  const derived = crypto.scryptSync(password, salt, 64);
  return { salt: salt.toString('hex'), hash: derived.toString('hex') };
}

function verifyPasswordTimingSafe(plain: string, expected: string): boolean {
  const a = Buffer.from(plain, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function verifyStoredHash(password: string, record: AdminAuthRecord): boolean {
  const candidate = hashPassword(password, record.salt).hash;
  return verifyPasswordTimingSafe(candidate, record.hash);
}

function signToken(): string {
  const payload = Buffer.from(
    JSON.stringify({
      role: 'admin',
      exp: Date.now() + SESSION_TTL_MS,
      jti: crypto.randomUUID(),
    })
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

function verifyToken(token: string | null): boolean {
  if (!token || revokedTokens.has(token)) return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  if (!verifyPasswordTimingSafe(sig, expectedSig)) return false;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      role?: string;
      exp?: number;
    };
    return parsed.role === 'admin' && typeof parsed.exp === 'number' && parsed.exp > Date.now();
  } catch {
    return false;
  }
}

function extractBearer(req: Request): string | null {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith('Bearer ')) return null;
  return auth.slice(7).trim();
}

function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const token = extractBearer(req);
  if (!verifyToken(token)) {
    res.status(401).json({ error: 'Admin sign-in required.' });
    return;
  }
  next();
}

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = loginAttempts.get(ip);
  if (!entry || now > entry.resetAt) {
    loginAttempts.set(ip, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (entry.count >= 12) return false;
  entry.count += 1;
  return true;
}

function cleanText(val: unknown, maxLen = 180): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function slugId(raw: string): string {
  const base = raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return base || `item-${crypto.randomUUID().slice(0, 6)}`;
}

function safeImageUrl(val: unknown): string {
  if (typeof val !== 'string') return '';
  const trimmed = val.trim();
  if (
    trimmed.startsWith('/src/assets/') ||
    trimmed.startsWith('/assets/') ||
    trimmed.startsWith('/api/media/')
  ) {
    return trimmed;
  }
  return '';
}

function extForMime(mime: string): string {
  const map: Record<string, string> = {
    'audio/mpeg': '.mp3',
    'audio/mp3': '.mp3',
    'audio/wav': '.wav',
    'audio/x-wav': '.wav',
    'audio/mp4': '.m4a',
    'audio/x-m4a': '.m4a',
    'audio/ogg': '.ogg',
    'audio/webm': '.webm',
    'video/mp4': '.mp4',
    'video/webm': '.webm',
    'video/quicktime': '.mov',
    'image/jpeg': '.jpg',
    'image/png': '.png',
    'image/webp': '.webp',
  };
  return map[mime.toLowerCase()] ?? '.bin';
}

function removeMediaFileIfUnused(mediaId: string | null, catalog: MigwoRadCatalog): void {
  if (!mediaId) return;
  const stillUsed =
    catalog.languages.some((l) =>
      l.exams.some((e) =>
        e.instructions.some(
          (i) => i.maleMediaId === mediaId || i.femaleMediaId === mediaId
        )
      )
    ) || catalog.nslItems.some((n) => n.videoMediaId === mediaId || n.imageUrl === `/api/media/${mediaId}`);
  if (stillUsed) return;

  const index = getMediaIndex();
  const entry = index[mediaId];
  if (!entry) return;
  const filePath = resolveMediaPath(entry.fileName);
  if (filePath && fs.existsSync(filePath)) {
    try {
      fs.unlinkSync(filePath);
    } catch {
      // Ignore cleanup error
    }
  }
  delete index[mediaId];
  saveMediaIndex(index);
}

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

app.use(express.json({ limit: '2mb' }));

// =========================================================================
// Public Catalog & In-App Media Streaming
// =========================================================================
app.get('/api/catalog', (_req, res) => {
  const catalog = getCatalog();
  const enabledLanguages = catalog.languages.filter((l) => l.enabled);
  res.json({
    ...catalog,
    languages: enabledLanguages,
  });
});

app.get('/api/media/:mediaId', (req, res) => {
  const mediaId = cleanText(req.params.mediaId, 80);
  if (!/^[a-zA-Z0-9_-]+$/.test(mediaId)) {
    res.status(400).json({ error: 'Invalid media identifier.' });
    return;
  }
  const index = getMediaIndex();
  const entry = index[mediaId];
  if (!entry) {
    res.status(404).json({ error: 'Media not found.' });
    return;
  }
  const filePath = resolveMediaPath(entry.fileName);
  if (!filePath || !fs.existsSync(filePath)) {
    res.status(404).json({ error: 'Media file missing.' });
    return;
  }
  res.setHeader('Content-Type', entry.mimeType);
  res.setHeader('Content-Disposition', 'inline');
  res.setHeader('Cache-Control', 'private, max-age=86400');
  res.sendFile(filePath);
});

// =========================================================================
// Admin Auth (Login Only — One-time Setup Only When Unconfigured)
// =========================================================================
app.get('/api/admin/status', (req, res) => {
  const envPass = getEnvPasscode();
  const stored = getStoredAdminAuth();
  const configured = envPass.length > 0 || stored !== null;
  res.json({
    configured,
    needsSetup: !configured,
    authenticated: verifyToken(extractBearer(req)),
  });
});

app.post('/api/admin/setup', (req, res) => {
  const ip = req.ip || 'unknown';
  if (!checkRateLimit(ip)) {
    res.status(429).json({ error: 'Too many attempts. Wait a minute.' });
    return;
  }
  if (getEnvPasscode().length > 0 || getStoredAdminAuth() !== null) {
    res.status(409).json({ error: 'Admin password is already set.' });
    return;
  }
  const password = cleanText(req.body?.password, 128);
  if (password.length < 6) {
    res.status(400).json({ error: 'Use at least 6 characters.' });
    return;
  }
  const { salt, hash } = hashPassword(password);
  safeJsonWrite<AdminAuthRecord>(ADMIN_AUTH_FILE, {
    salt,
    hash,
    createdAt: new Date().toISOString(),
  });
  const token = signToken();
  res.status(201).json({ token });
});

app.post('/api/admin/login', (req, res) => {
  const ip = req.ip || 'unknown';
  if (!checkRateLimit(ip)) {
    res.status(429).json({ error: 'Too many attempts. Wait a minute.' });
    return;
  }
  const password = cleanText(req.body?.password, 128);
  if (!password) {
    res.status(400).json({ error: 'Enter admin password.' });
    return;
  }
  const envPass = getEnvPasscode();
  const stored = getStoredAdminAuth();

  let ok = false;
  if (envPass.length > 0) {
    ok = verifyPasswordTimingSafe(password, envPass);
  } else if (stored) {
    ok = verifyStoredHash(password, stored);
  } else {
    res.status(409).json({ error: 'Admin password not configured yet.' });
    return;
  }

  if (!ok) {
    res.status(401).json({ error: 'Incorrect password.' });
    return;
  }
  res.json({ token: signToken() });
});

app.post('/api/admin/logout', requireAdmin, (req, res) => {
  const token = extractBearer(req);
  if (token) revokedTokens.add(token);
  res.json({ ok: true });
});

// =========================================================================
// Protected Admin Catalog Management Routes
// =========================================================================
app.get('/api/admin/catalog', requireAdmin, (_req, res) => {
  res.json(getCatalog());
});

// Languages CRUD
app.post('/api/admin/languages', requireAdmin, (req, res) => {
  const name = cleanText(req.body?.name, 80);
  if (!name) {
    res.status(400).json({ error: 'Language name is required.' });
    return;
  }
  const catalog = getCatalog();
  let id = slugId(name);
  if (catalog.languages.some((l) => l.id === id)) {
    id = `${id}-${crypto.randomUUID().slice(0, 4)}`;
  }
  const copyDefaultExams = req.body?.copyDefaultExams === true;
  const baseExams: ExamItem[] = copyDefaultExams
    ? [
        { id: 'uni', name: 'Universal', instructions: [] },
        { id: 'cxr', name: 'Chest', instructions: [] },
        { id: 'abd', name: 'Abdomen', instructions: [] },
      ]
    : [{ id: 'uni', name: 'Universal', instructions: [] }];

  const newLang: LanguagePack = {
    id,
    name,
    enabled: req.body?.enabled !== false,
    updatedAt: new Date().toISOString(),
    exams: baseExams,
  };
  catalog.languages.push(newLang);
  res.status(201).json(saveCatalog(catalog));
});

app.put('/api/admin/languages/:langId', requireAdmin, (req, res) => {
  const catalog = getCatalog();
  const lang = catalog.languages.find((l) => l.id === req.params.langId);
  if (!lang) {
    res.status(404).json({ error: 'Language not found.' });
    return;
  }
  if (typeof req.body?.name === 'string') {
    const cleaned = cleanText(req.body.name, 80);
    if (cleaned) lang.name = cleaned;
  }
  if (typeof req.body?.enabled === 'boolean') {
    lang.enabled = req.body.enabled;
  }
  lang.updatedAt = new Date().toISOString();
  res.json(saveCatalog(catalog));
});

app.delete('/api/admin/languages/:langId', requireAdmin, (req, res) => {
  const catalog = getCatalog();
  const target = catalog.languages.find((l) => l.id === req.params.langId);
  if (!target) {
    res.status(404).json({ error: 'Language not found.' });
    return;
  }
  const removedMedia: string[] = [];
  target.exams.forEach((e) =>
    e.instructions.forEach((i) => {
      if (i.maleMediaId) removedMedia.push(i.maleMediaId);
      if (i.femaleMediaId) removedMedia.push(i.femaleMediaId);
    })
  );
  catalog.languages = catalog.languages.filter((l) => l.id !== req.params.langId);
  saveCatalog(catalog);
  removedMedia.forEach((id) => removeMediaFileIfUnused(id, catalog));
  res.json(catalog);
});

// Exams CRUD (unique per language)
app.post('/api/admin/languages/:langId/exams', requireAdmin, (req, res) => {
  const name = cleanText(req.body?.name, 80);
  if (!name) {
    res.status(400).json({ error: 'Examination name is required.' });
    return;
  }
  const catalog = getCatalog();
  const lang = catalog.languages.find((l) => l.id === req.params.langId);
  if (!lang) {
    res.status(404).json({ error: 'Language not found.' });
    return;
  }
  let id = slugId(name);
  if (lang.exams.some((e) => e.id === id)) {
    id = `${id}-${crypto.randomUUID().slice(0, 4)}`;
  }
  lang.exams.push({ id, name, instructions: [] });
  lang.updatedAt = new Date().toISOString();
  res.status(201).json(saveCatalog(catalog));
});

app.put('/api/admin/languages/:langId/exams/:examId', requireAdmin, (req, res) => {
  const catalog = getCatalog();
  const lang = catalog.languages.find((l) => l.id === req.params.langId);
  const exam = lang?.exams.find((e) => e.id === req.params.examId);
  if (!lang || !exam) {
    res.status(404).json({ error: 'Examination not found.' });
    return;
  }
  const name = cleanText(req.body?.name, 80);
  if (name) exam.name = name;
  lang.updatedAt = new Date().toISOString();
  res.json(saveCatalog(catalog));
});

app.delete('/api/admin/languages/:langId/exams/:examId', requireAdmin, (req, res) => {
  const catalog = getCatalog();
  const lang = catalog.languages.find((l) => l.id === req.params.langId);
  const exam = lang?.exams.find((e) => e.id === req.params.examId);
  if (!lang || !exam) {
    res.status(404).json({ error: 'Examination not found.' });
    return;
  }
  const mediaIds: string[] = [];
  exam.instructions.forEach((i) => {
    if (i.maleMediaId) mediaIds.push(i.maleMediaId);
    if (i.femaleMediaId) mediaIds.push(i.femaleMediaId);
  });
  lang.exams = lang.exams.filter((e) => e.id !== req.params.examId);
  lang.updatedAt = new Date().toISOString();
  saveCatalog(catalog);
  mediaIds.forEach((id) => removeMediaFileIfUnused(id, catalog));
  res.json(catalog);
});

// Instructions CRUD
app.post(
  '/api/admin/languages/:langId/exams/:examId/instructions',
  requireAdmin,
  (req, res) => {
    const title = cleanText(req.body?.title, 100);
    if (!title) {
      res.status(400).json({ error: 'Instruction title is required.' });
      return;
    }
    const catalog = getCatalog();
    const lang = catalog.languages.find((l) => l.id === req.params.langId);
    const exam = lang?.exams.find((e) => e.id === req.params.examId);
    if (!lang || !exam) {
      res.status(404).json({ error: 'Examination not found.' });
      return;
    }
    const allowedCues = ['in', 'out_wait', 'hold', 'relax'];
    const visualCue = allowedCues.includes(req.body?.visualCue)
      ? req.body.visualCue
      : undefined;

    const item: InstructionItem = {
      id: `${slugId(title)}-${crypto.randomUUID().slice(0, 4)}`,
      title,
      spokenText: cleanText(req.body?.spokenText, 240) || title,
      visualCue,
      maleMediaId: null,
      femaleMediaId: null,
    };
    exam.instructions.push(item);
    lang.updatedAt = new Date().toISOString();
    res.status(201).json(saveCatalog(catalog));
  }
);

app.put(
  '/api/admin/languages/:langId/exams/:examId/instructions/:instructionId',
  requireAdmin,
  (req, res) => {
    const catalog = getCatalog();
    const lang = catalog.languages.find((l) => l.id === req.params.langId);
    const exam = lang?.exams.find((e) => e.id === req.params.examId);
    const item = exam?.instructions.find((i) => i.id === req.params.instructionId);
    if (!lang || !exam || !item) {
      res.status(404).json({ error: 'Instruction not found.' });
      return;
    }
    if (typeof req.body?.title === 'string') {
      const cleaned = cleanText(req.body.title, 100);
      if (cleaned) item.title = cleaned;
    }
    if (typeof req.body?.spokenText === 'string') {
      item.spokenText = cleanText(req.body.spokenText, 240) || item.title;
    }
    if (req.body?.visualCue === null || req.body?.visualCue === '') {
      item.visualCue = undefined;
    } else if (['in', 'out_wait', 'hold', 'relax'].includes(req.body?.visualCue)) {
      item.visualCue = req.body.visualCue;
    }
    lang.updatedAt = new Date().toISOString();
    res.json(saveCatalog(catalog));
  }
);

app.delete(
  '/api/admin/languages/:langId/exams/:examId/instructions/:instructionId',
  requireAdmin,
  (req, res) => {
    const catalog = getCatalog();
    const lang = catalog.languages.find((l) => l.id === req.params.langId);
    const exam = lang?.exams.find((e) => e.id === req.params.examId);
    const item = exam?.instructions.find((i) => i.id === req.params.instructionId);
    if (!lang || !exam || !item) {
      res.status(404).json({ error: 'Instruction not found.' });
      return;
    }
    const oldMale = item.maleMediaId;
    const oldFemale = item.femaleMediaId;
    exam.instructions = exam.instructions.filter(
      (i) => i.id !== req.params.instructionId
    );
    lang.updatedAt = new Date().toISOString();
    saveCatalog(catalog);
    removeMediaFileIfUnused(oldMale, catalog);
    removeMediaFileIfUnused(oldFemale, catalog);
    res.json(catalog);
  }
);

// Upload Male / Female Audio for an Instruction
app.post(
  '/api/admin/languages/:langId/exams/:examId/instructions/:instructionId/audio/:voice',
  requireAdmin,
  express.raw({ type: ['audio/*', 'application/octet-stream'], limit: '20mb' }),
  (req, res) => {
    const voice = req.params.voice;
    if (voice !== 'male' && voice !== 'female') {
      res.status(400).json({ error: 'Voice must be male or female.' });
      return;
    }
    const body = req.body as Buffer;
    if (!Buffer.isBuffer(body) || body.length === 0) {
      res.status(400).json({ error: 'Audio file is empty.' });
      return;
    }
    const mime = (req.headers['content-type'] || 'audio/mpeg').split(';')[0].trim().toLowerCase();
    if (!mime.startsWith('audio/')) {
      res.status(400).json({ error: 'Only audio files are allowed.' });
      return;
    }
    const catalog = getCatalog();
    const lang = catalog.languages.find((l) => l.id === req.params.langId);
    const exam = lang?.exams.find((e) => e.id === req.params.examId);
    const item = exam?.instructions.find((i) => i.id === req.params.instructionId);
    if (!lang || !exam || !item) {
      res.status(404).json({ error: 'Instruction not found.' });
      return;
    }

    const mediaId = `aud_${crypto.randomUUID().replace(/-/g, '')}`;
    const fileName = `${mediaId}${extForMime(mime)}`;
    const destPath = resolveMediaPath(fileName);
    if (!destPath) {
      res.status(500).json({ error: 'Storage path error.' });
      return;
    }
    fs.writeFileSync(destPath, body);

    const index = getMediaIndex();
    index[mediaId] = {
      id: mediaId,
      fileName,
      mimeType: mime,
      sizeBytes: body.length,
      kind: 'audio',
    };
    saveMediaIndex(index);

    const oldMediaId = voice === 'male' ? item.maleMediaId : item.femaleMediaId;
    if (voice === 'male') {
      item.maleMediaId = mediaId;
    } else {
      item.femaleMediaId = mediaId;
    }
    lang.updatedAt = new Date().toISOString();
    saveCatalog(catalog);
    removeMediaFileIfUnused(oldMediaId, catalog);
    res.status(201).json(catalog);
  }
);

// NSL Items CRUD
app.post('/api/admin/nsl', requireAdmin, (req, res) => {
  const title = cleanText(req.body?.title, 80);
  if (!title) {
    res.status(400).json({ error: 'NSL title is required.' });
    return;
  }
  const catalog = getCatalog();
  const imageUrl =
    safeImageUrl(req.body?.imageUrl) ||
    '/src/assets/images/nsl_universal_prep_1798730079128.jpg';
  const item: NSLItem = {
    id: `nsl-${slugId(title)}-${crypto.randomUUID().slice(0, 4)}`,
    title,
    examKey: slugId(cleanText(req.body?.examKey, 40) || title),
    imageUrl,
    videoMediaId: null,
    updatedAt: new Date().toISOString(),
  };
  catalog.nslItems.push(item);
  res.status(201).json(saveCatalog(catalog));
});

app.put('/api/admin/nsl/:nslId', requireAdmin, (req, res) => {
  const catalog = getCatalog();
  const item = catalog.nslItems.find((n) => n.id === req.params.nslId);
  if (!item) {
    res.status(404).json({ error: 'NSL item not found.' });
    return;
  }
  if (typeof req.body?.title === 'string') {
    const cleaned = cleanText(req.body.title, 80);
    if (cleaned) item.title = cleaned;
  }
  if (typeof req.body?.imageUrl === 'string') {
    const safeUrl = safeImageUrl(req.body.imageUrl);
    if (safeUrl) item.imageUrl = safeUrl;
  }
  item.updatedAt = new Date().toISOString();
  res.json(saveCatalog(catalog));
});

app.delete('/api/admin/nsl/:nslId', requireAdmin, (req, res) => {
  const catalog = getCatalog();
  const item = catalog.nslItems.find((n) => n.id === req.params.nslId);
  if (!item) {
    res.status(404).json({ error: 'NSL item not found.' });
    return;
  }
  const oldVideo = item.videoMediaId;
  catalog.nslItems = catalog.nslItems.filter((n) => n.id !== req.params.nslId);
  saveCatalog(catalog);
  removeMediaFileIfUnused(oldVideo, catalog);
  res.json(catalog);
});

app.post(
  '/api/admin/nsl/:nslId/video',
  requireAdmin,
  express.raw({ type: ['video/*', 'application/octet-stream'], limit: '25mb' }),
  (req, res) => {
    const body = req.body as Buffer;
    if (!Buffer.isBuffer(body) || body.length === 0) {
      res.status(400).json({ error: 'Video file is empty.' });
      return;
    }
    const mime = (req.headers['content-type'] || 'video/mp4').split(';')[0].trim().toLowerCase();
    if (!mime.startsWith('video/')) {
      res.status(400).json({ error: 'Only video files are allowed.' });
      return;
    }
    const catalog = getCatalog();
    const item = catalog.nslItems.find((n) => n.id === req.params.nslId);
    if (!item) {
      res.status(404).json({ error: 'NSL item not found.' });
      return;
    }

    const mediaId = `vid_${crypto.randomUUID().replace(/-/g, '')}`;
    const fileName = `${mediaId}${extForMime(mime)}`;
    const destPath = resolveMediaPath(fileName);
    if (!destPath) {
      res.status(500).json({ error: 'Storage path error.' });
      return;
    }
    fs.writeFileSync(destPath, body);

    const index = getMediaIndex();
    index[mediaId] = {
      id: mediaId,
      fileName,
      mimeType: mime,
      sizeBytes: body.length,
      kind: 'video',
    };
    saveMediaIndex(index);

    const oldVideo = item.videoMediaId;
    item.videoMediaId = mediaId;
    item.updatedAt = new Date().toISOString();
    saveCatalog(catalog);
    removeMediaFileIfUnused(oldVideo, catalog);
    res.status(201).json(catalog);
  }
);

app.post(
  '/api/admin/nsl/:nslId/image',
  requireAdmin,
  express.raw({ type: ['image/*', 'application/octet-stream'], limit: '8mb' }),
  (req, res) => {
    const body = req.body as Buffer;
    if (!Buffer.isBuffer(body) || body.length === 0) {
      res.status(400).json({ error: 'Image file is empty.' });
      return;
    }
    const mime = (req.headers['content-type'] || 'image/jpeg').split(';')[0].trim().toLowerCase();
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(mime)) {
      res.status(400).json({ error: 'Use JPG, PNG, or WebP images.' });
      return;
    }
    const catalog = getCatalog();
    const item = catalog.nslItems.find((n) => n.id === req.params.nslId);
    if (!item) {
      res.status(404).json({ error: 'NSL item not found.' });
      return;
    }

    const mediaId = `img_${crypto.randomUUID().replace(/-/g, '')}`;
    const fileName = `${mediaId}${extForMime(mime)}`;
    const destPath = resolveMediaPath(fileName);
    if (!destPath) {
      res.status(500).json({ error: 'Storage path error.' });
      return;
    }
    fs.writeFileSync(destPath, body);

    const index = getMediaIndex();
    index[mediaId] = {
      id: mediaId,
      fileName,
      mimeType: mime,
      sizeBytes: body.length,
      kind: 'image',
    };
    saveMediaIndex(index);

    const prevId = item.imageUrl.startsWith('/api/media/')
      ? item.imageUrl.replace('/api/media/', '')
      : null;
    item.imageUrl = `/api/media/${mediaId}`;
    item.updatedAt = new Date().toISOString();
    saveCatalog(catalog);
    removeMediaFileIfUnused(prevId, catalog);
    res.status(201).json(catalog);
  }
);

// App Settings (Admin Only)
app.put('/api/admin/settings', requireAdmin, (req, res) => {
  const catalog = getCatalog();
  const s: AdminManagedSettings = { ...catalog.settings };
  if (typeof req.body?.attentionChime === 'boolean') s.attentionChime = req.body.attentionChime;
  if (typeof req.body?.keepScreenAwake === 'boolean') s.keepScreenAwake = req.body.keepScreenAwake;
  if (typeof req.body?.allowVoiceFallback === 'boolean') s.allowVoiceFallback = req.body.allowVoiceFallback;
  if (typeof req.body?.highContrastVisuals === 'boolean') s.highContrastVisuals = req.body.highContrastVisuals;
  catalog.settings = s;
  res.json(saveCatalog(catalog));
});

// =========================================================================
// Vite Dev Middleware / Production Static Hosting
// =========================================================================
const PORT = Number(process.env.PORT || 3000);
const isProd = process.env.NODE_ENV === 'production';

async function start() {
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`MigwoRad server running on http://localhost:${PORT}`);
  });
}

void start();
