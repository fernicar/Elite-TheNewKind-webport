
import { getAssetFromDB, storeAssetInDB } from './assetDB';

export const AssetKeys = {
  LOGO: 'LOGO',
  BLAKE: 'BLAKE',
  ECM: 'ECM',
  SAFE: 'SAFE',
  GREEN_DOT: 'GREEN_DOT',
  RED_DOT: 'RED_DOT',
  MISSILE_GREEN: 'MISSILE_GREEN',
  MISSILE_RED: 'MISSILE_RED',
  MISSILE_YELLOW: 'MISSILE_YELLOW',
  SCANNER: 'SCANNER',
  THEME: 'THEME',
  DANUBE: 'DANUBE'
};

const FILENAMES: Record<string, string> = {
  [AssetKeys.LOGO]: 'elitetx3.png',
  [AssetKeys.BLAKE]: 'blake.png',
  [AssetKeys.ECM]: 'ecm.png',
  [AssetKeys.SAFE]: 'safe.png',
  [AssetKeys.GREEN_DOT]: 'greendot.png',
  [AssetKeys.RED_DOT]: 'reddot.png',
  [AssetKeys.MISSILE_GREEN]: 'missgrn.png',
  [AssetKeys.MISSILE_RED]: 'missred.png',
  [AssetKeys.MISSILE_YELLOW]: 'missyell.png',
  [AssetKeys.SCANNER]: 'scanner.png',
  [AssetKeys.THEME]: 'theme.mid',
  [AssetKeys.DANUBE]: 'danube.mid'
};

const FONT_FILES: { path: string; family: string }[] = [
  { path: 'fonts/VT323-Regular.ttf', family: 'VT323' },
  { path: 'fonts/ShareTechMono-Regular.ttf', family: 'Share Tech Mono' },
];

const ZIP_ASSET_KEY = 'assets.zip';
const ZIP_URL = './assets/assets.zip';

/**
 * Minimal zero-dependency reader for uncompressed (Stored, method=0) ZIP archives.
 * Reads via the Central Directory so entry sizes and offsets are always exact.
 */
function parseStoredZip(buffer: ArrayBuffer): Map<string, ArrayBuffer> {
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);
  const decoder = new TextDecoder('utf-8');
  const entries = new Map<string, ArrayBuffer>();

  // Locate End of Central Directory (signature 0x06054b50)
  const minEocd = Math.max(0, bytes.length - 65557);
  let eocd = -1;
  for (let i = bytes.length - 22; i >= minEocd; i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd === -1) {
    throw new Error('Invalid ZIP: End of Central Directory not found');
  }

  const entryCount = view.getUint16(eocd + 10, true);
  let cdPos = view.getUint32(eocd + 16, true);

  for (let i = 0; i < entryCount; i++) {
    if (cdPos + 46 > bytes.length || view.getUint32(cdPos, true) !== 0x02014b50) {
      break;
    }
    const method = view.getUint16(cdPos + 10, true);
    const compSize = view.getUint32(cdPos + 20, true);
    const uncompSize = view.getUint32(cdPos + 24, true);
    const nameLen = view.getUint16(cdPos + 28, true);
    const extraLen = view.getUint16(cdPos + 30, true);
    const commentLen = view.getUint16(cdPos + 32, true);
    const localOffset = view.getUint32(cdPos + 42, true);

    const name = decoder.decode(bytes.subarray(cdPos + 46, cdPos + 46 + nameLen));
    cdPos += 46 + nameLen + extraLen + commentLen;

    // Skip directories or unsupported compressed entries
    if (name.endsWith('/') || method !== 0 || uncompSize !== compSize) {
      continue;
    }
    if (localOffset + 30 > bytes.length || view.getUint32(localOffset, true) !== 0x04034b50) {
      continue;
    }
    const lhNameLen = view.getUint16(localOffset + 26, true);
    const lhExtraLen = view.getUint16(localOffset + 28, true);
    const dataStart = localOffset + 30 + lhNameLen + lhExtraLen;
    if (dataStart + uncompSize > bytes.length) {
      continue;
    }

    // Copy into an independent ArrayBuffer so FontFace/Blob/audio decoders can own/transfer it safely
    entries.set(name, buffer.slice(dataStart, dataStart + uncompSize));
  }

  return entries;
}

class AssetManager {
  images: Record<string, HTMLImageElement> = {};
  urls: Record<string, string> = {};
  buffers: Record<string, ArrayBuffer> = {};
  loaded = false;

  private async fetchZipBuffer(): Promise<ArrayBuffer | null> {
    try {
      const response = await fetch(ZIP_URL);
      if (response.ok) {
        const blob = await response.blob();
        void storeAssetInDB(ZIP_ASSET_KEY, blob);
        return await blob.arrayBuffer();
      }
      console.warn(`Asset bundle not found: ${ZIP_URL} (${response.status})`);
    } catch (e) {
      console.warn('Error fetching asset bundle, checking offline cache:', e);
    }

    // Fallback to cached bundle in IndexedDB (e.g. offline or transient 429)
    const cached = await getAssetFromDB(ZIP_ASSET_KEY);
    if (cached) {
      return await cached.arrayBuffer();
    }
    return null;
  }

  private async loadBundledFonts(entries: Map<string, ArrayBuffer>): Promise<void> {
    if (typeof FontFace === 'undefined' || typeof document === 'undefined' || !document.fonts) {
      return;
    }
    await Promise.all(
      FONT_FILES.map(async ({ path, family }) => {
        const fontData = entries.get(path);
        if (!fontData) return;
        try {
          const face = new FontFace(family, fontData, { weight: '400', style: 'normal' });
          const loadedFace = await face.load();
          document.fonts.add(loadedFace);
        } catch (e) {
          console.warn(`Failed to load bundled font ${family}:`, e);
        }
      })
    );
  }

  async loadAll(): Promise<void> {
    let entries = new Map<string, ArrayBuffer>();
    try {
      const zipBuffer = await this.fetchZipBuffer();
      if (zipBuffer) {
        entries = parseStoredZip(zipBuffer);
      }
    } catch (e) {
      console.error('Failed to unpack assets.zip:', e);
    }

    // Register fonts and decode images/MIDI in parallel without extra HTTP requests
    const fontPromise = this.loadBundledFonts(entries);

    const assetPromises = Object.entries(FILENAMES).map(async ([key, filename]) => {
      const data = entries.get(filename);
      if (data) {
        if (filename.endsWith('.png')) {
          const blob = new Blob([data], { type: 'image/png' });
          const url = URL.createObjectURL(blob);
          this.urls[key] = url;
          await this.loadImage(key, url);
        } else if (filename.endsWith('.mid')) {
          this.buffers[key] = data;
        }
      } else {
        if (filename.endsWith('.png')) {
          this.createPlaceholder(key, filename);
        } else if (filename.endsWith('.mid')) {
          console.log(`Skipping missing MIDI ${filename}`);
        }
      }
    });

    await Promise.all([fontPromise, ...assetPromises]);
    this.loaded = true;
    console.log(`Assets loaded from ${ZIP_ASSET_KEY} (${entries.size} entries)`);
  }

  private loadImage(key: string, url: string): Promise<void> {
    return new Promise((resolve) => {
      const img = new Image();
      img.src = url;
      img.onload = () => {
        this.images[key] = img;
        resolve();
      };
      img.onerror = () => {
        console.warn(`Failed to decode image ${key}`);
        this.createPlaceholder(key, 'Error');
        resolve();
      };
    });
  }

  private createPlaceholder(key: string, text: string) {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#220000';
      ctx.fillRect(0, 0, 64, 64);
      ctx.strokeStyle = '#ff0000';
      ctx.strokeRect(0, 0, 64, 64);
      ctx.fillStyle = '#ff0000';
      ctx.font = '10px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(text.substring(0, 8), 32, 32);
    }
    const url = canvas.toDataURL();
    this.urls[key] = url;

    const img = new Image();
    img.src = url;
    this.images[key] = img;
  }

  getImage(key: string): HTMLImageElement | undefined {
    return this.images[key];
  }

  getSrc(key: string): string {
    return this.urls[key] || '';
  }

  getBuffer(key: string): ArrayBuffer | undefined {
    return this.buffers[key];
  }
}

export const assetManager = new AssetManager();
