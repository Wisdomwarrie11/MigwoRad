import type {
  InstructionItem,
  LanguagePack,
  MigwoRadCatalog,
  VoiceGender,
} from '../types/migworad';
import { formatShortCode } from '../utils/examCode';

const DB_NAME = 'migworad_private_vault_v3';
const DB_VERSION = 1;
const STORE_KEYS = 'vault_keys';
const STORE_MEDIA = 'vault_media';
const STORE_PACKS = 'vault_packs';
const STORE_VOICES = 'vault_voice_items';
const CATALOG_CACHE_KEY = 'migworad_catalog_cache_v3';

export interface DownloadedPackMeta {
  languageId: string;
  name: string;
  downloadedAt: string;
  audioCount: number;
  bytesTotal: number;
  pack: LanguagePack;
}

export interface DownloadedVoiceRecord {
  key: string; // `${languageId}:${examId}:${instructionId}:${voice}`
  code: string;
  languageId: string;
  languageName: string;
  examId: string;
  examName: string;
  instructionId: string;
  title: string;
  spokenText: string;
  voice: VoiceGender;
  mediaId: string | null;
  downloadedAt: string;
  bytesSize: number;
}

interface StoredMediaEntry {
  mediaId: string;
  languageId: string;
  payload: ArrayBuffer;
  updatedAt: string;
}

export function buildVoiceKey(
  languageId: string,
  examId: string,
  instructionId: string,
  voice: VoiceGender
): string {
  return `${languageId}:${examId}:${instructionId}:${voice}`;
}

function openVaultDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('Storage unavailable.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_KEYS)) {
        db.createObjectStore(STORE_KEYS);
      }
      if (!db.objectStoreNames.contains(STORE_MEDIA)) {
        db.createObjectStore(STORE_MEDIA, { keyPath: 'mediaId' });
      }
      if (!db.objectStoreNames.contains(STORE_PACKS)) {
        db.createObjectStore(STORE_PACKS, { keyPath: 'languageId' });
      }
      if (!db.objectStoreNames.contains(STORE_VOICES)) {
        db.createObjectStore(STORE_VOICES, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Storage open failed.'));
  });
}

async function getOrCreateAppKey(db: IDBDatabase): Promise<Uint8Array> {
  const existing = await new Promise<Uint8Array | null>((resolve) => {
    const tx = db.transaction(STORE_KEYS, 'readonly');
    const req = tx.objectStore(STORE_KEYS).get('device_key');
    req.onsuccess = () => resolve((req.result as Uint8Array) ?? null);
    req.onerror = () => resolve(null);
  });
  if (existing && existing.length === 32) return existing;

  const key = new Uint8Array(32);
  crypto.getRandomValues(key);
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_KEYS, 'readwrite');
    tx.objectStore(STORE_KEYS).put(key, 'device_key');
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  return key;
}

function xorScramble(input: ArrayBuffer, key: Uint8Array): ArrayBuffer {
  const src = new Uint8Array(input);
  const out = new Uint8Array(src.length);
  const kLen = key.length;
  for (let i = 0; i < src.length; i += 1) {
    out[i] = src[i] ^ key[i % kLen] ^ (i & 0xff);
  }
  return out.buffer;
}

export function saveCachedCatalog(catalog: MigwoRadCatalog): void {
  try {
    window.localStorage.setItem(CATALOG_CACHE_KEY, JSON.stringify(catalog));
  } catch {
    // Ignore storage quota
  }
}

export function loadCachedCatalog(): MigwoRadCatalog | null {
  try {
    const raw = window.localStorage.getItem(CATALOG_CACHE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as MigwoRadCatalog;
  } catch {
    return null;
  }
}

export async function listDownloadedPacks(): Promise<Record<string, DownloadedPackMeta>> {
  try {
    const db = await openVaultDB();
    const list = await new Promise<DownloadedPackMeta[]>((resolve) => {
      const tx = db.transaction(STORE_PACKS, 'readonly');
      const req = tx.objectStore(STORE_PACKS).getAll();
      req.onsuccess = () => resolve((req.result as DownloadedPackMeta[]) ?? []);
      req.onerror = () => resolve([]);
    });
    const map: Record<string, DownloadedPackMeta> = {};
    list.forEach((p) => {
      map[p.languageId] = p;
    });
    return map;
  } catch {
    return {};
  }
}

export async function listDownloadedVoices(): Promise<Record<string, DownloadedVoiceRecord>> {
  try {
    const db = await openVaultDB();
    const list = await new Promise<DownloadedVoiceRecord[]>((resolve) => {
      const tx = db.transaction(STORE_VOICES, 'readonly');
      const req = tx.objectStore(STORE_VOICES).getAll();
      req.onsuccess = () => resolve((req.result as DownloadedVoiceRecord[]) ?? []);
      req.onerror = () => resolve([]);
    });
    const map: Record<string, DownloadedVoiceRecord> = {};
    list.forEach((v) => {
      map[v.key] = v;
    });
    return map;
  } catch {
    return {};
  }
}

export async function downloadSingleVoice(params: {
  languageId: string;
  languageName: string;
  examId: string;
  examName: string;
  code: string;
  instruction: InstructionItem;
  voice: VoiceGender;
}): Promise<DownloadedVoiceRecord> {
  const db = await openVaultDB();
  const key = await getOrCreateAppKey(db);

  const mediaId =
    params.voice === 'male'
      ? params.instruction.maleMediaId ?? params.instruction.femaleMediaId
      : params.instruction.femaleMediaId ?? params.instruction.maleMediaId;

  let bytesSize = 0;

  if (mediaId) {
    try {
      const resp = await fetch(`/api/media/${encodeURIComponent(mediaId)}`);
      if (resp.ok) {
        const raw = await resp.arrayBuffer();
        bytesSize = raw.byteLength;
        const scrambled = xorScramble(raw, key);
        const mediaEntry: StoredMediaEntry = {
          mediaId,
          languageId: params.languageId,
          payload: scrambled,
          updatedAt: new Date().toISOString(),
        };
        await new Promise<void>((resolve, reject) => {
          const tx = db.transaction(STORE_MEDIA, 'readwrite');
          tx.objectStore(STORE_MEDIA).put(mediaEntry);
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        });
      }
    } catch {
      // Keep offline script record even if remote media unavailable
    }
  } else {
    // Brief visual settle so loader is visible and reassuring
    await new Promise<void>((r) => window.setTimeout(r, 420));
  }

  const record: DownloadedVoiceRecord = {
    key: buildVoiceKey(
      params.languageId,
      params.examId,
      params.instruction.id,
      params.voice
    ),
    code: params.code,
    languageId: params.languageId,
    languageName: params.languageName,
    examId: params.examId,
    examName: params.examName,
    instructionId: params.instruction.id,
    title: params.instruction.title,
    spokenText: params.instruction.spokenText,
    voice: params.voice,
    mediaId,
    downloadedAt: new Date().toISOString(),
    bytesSize,
  };

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_VOICES, 'readwrite');
    tx.objectStore(STORE_VOICES).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });

  return record;
}

export async function removeDownloadedVoice(voiceKey: string): Promise<void> {
  const db = await openVaultDB();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_VOICES, 'readwrite');
    tx.objectStore(STORE_VOICES).delete(voiceKey);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function downloadLanguagePack(
  lang: LanguagePack,
  onProgress?: (percent: number) => void
): Promise<{ pack: DownloadedPackMeta; voices: DownloadedVoiceRecord[] }> {
  const db = await openVaultDB();
  const key = await getOrCreateAppKey(db);

  const mediaIds = Array.from(
    new Set(
      lang.exams.flatMap((e) =>
        e.instructions.flatMap((i) =>
          [i.maleMediaId, i.femaleMediaId].filter((x): x is string => Boolean(x))
        )
      )
    )
  );

  let bytesTotal = 0;
  let storedCount = 0;
  const mediaSizes = new Map<string, number>();

  for (let i = 0; i < mediaIds.length; i += 1) {
    const mediaId = mediaIds[i];
    try {
      const resp = await fetch(`/api/media/${encodeURIComponent(mediaId)}`);
      if (resp.ok) {
        const raw = await resp.arrayBuffer();
        bytesTotal += raw.byteLength;
        mediaSizes.set(mediaId, raw.byteLength);
        const scrambled = xorScramble(raw, key);
        const entry: StoredMediaEntry = {
          mediaId,
          languageId: lang.id,
          payload: scrambled,
          updatedAt: new Date().toISOString(),
        };
        await new Promise<void>((resolve, reject) => {
          const tx = db.transaction(STORE_MEDIA, 'readwrite');
          tx.objectStore(STORE_MEDIA).put(entry);
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        });
        storedCount += 1;
      }
    } catch {
      // Continue saving remaining items
    }
    onProgress?.(Math.round(((i + 1) / Math.max(mediaIds.length, 1)) * 85));
  }

  // Record every individual instruction voice (both female & male) inside STORE_VOICES
  const voices: DownloadedVoiceRecord[] = [];
  const now = new Date().toISOString();

  lang.exams.forEach((exam) => {
    exam.instructions.forEach((inst, idx) => {
      const code = formatShortCode(exam.id, exam.name, idx);
      (['female', 'male'] as const).forEach((gender) => {
        const mId =
          gender === 'male'
            ? inst.maleMediaId ?? inst.femaleMediaId
            : inst.femaleMediaId ?? inst.maleMediaId;
        voices.push({
          key: buildVoiceKey(lang.id, exam.id, inst.id, gender),
          code,
          languageId: lang.id,
          languageName: lang.name,
          examId: exam.id,
          examName: exam.name,
          instructionId: inst.id,
          title: inst.title,
          spokenText: inst.spokenText,
          voice: gender,
          mediaId: mId,
          downloadedAt: now,
          bytesSize: mId ? mediaSizes.get(mId) ?? 0 : 0,
        });
      });
    });
  });

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_VOICES, 'readwrite');
    const store = tx.objectStore(STORE_VOICES);
    voices.forEach((v) => store.put(v));
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });

  const meta: DownloadedPackMeta = {
    languageId: lang.id,
    name: lang.name,
    downloadedAt: now,
    audioCount: storedCount || voices.length,
    bytesTotal,
    pack: lang,
  };

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_PACKS, 'readwrite');
    tx.objectStore(STORE_PACKS).put(meta);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });

  onProgress?.(100);
  return { pack: meta, voices };
}

export async function removeDownloadedPack(languageId: string): Promise<void> {
  const db = await openVaultDB();

  const mediaKeys = await new Promise<string[]>((resolve) => {
    const tx = db.transaction(STORE_MEDIA, 'readonly');
    const req = tx.objectStore(STORE_MEDIA).getAll();
    req.onsuccess = () => {
      const all = (req.result as StoredMediaEntry[]) ?? [];
      resolve(all.filter((e) => e.languageId === languageId).map((e) => e.mediaId));
    };
    req.onerror = () => resolve([]);
  });

  const voiceKeys = await new Promise<string[]>((resolve) => {
    const tx = db.transaction(STORE_VOICES, 'readonly');
    const req = tx.objectStore(STORE_VOICES).getAll();
    req.onsuccess = () => {
      const all = (req.result as DownloadedVoiceRecord[]) ?? [];
      resolve(all.filter((e) => e.languageId === languageId).map((e) => e.key));
    };
    req.onerror = () => resolve([]);
  });

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([STORE_MEDIA, STORE_PACKS, STORE_VOICES], 'readwrite');
    const mediaStore = tx.objectStore(STORE_MEDIA);
    mediaKeys.forEach((id) => mediaStore.delete(id));
    const voiceStore = tx.objectStore(STORE_VOICES);
    voiceKeys.forEach((id) => voiceStore.delete(id));
    tx.objectStore(STORE_PACKS).delete(languageId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getPrivateAudioBuffer(
  mediaId: string
): Promise<ArrayBuffer | null> {
  try {
    const db = await openVaultDB();
    const key = await getOrCreateAppKey(db);
    const entry = await new Promise<StoredMediaEntry | null>((resolve) => {
      const tx = db.transaction(STORE_MEDIA, 'readonly');
      const req = tx.objectStore(STORE_MEDIA).get(mediaId);
      req.onsuccess = () => resolve((req.result as StoredMediaEntry) ?? null);
      req.onerror = () => resolve(null);
    });
    if (!entry) return null;
    return xorScramble(entry.payload, key);
  } catch {
    return null;
  }
}
