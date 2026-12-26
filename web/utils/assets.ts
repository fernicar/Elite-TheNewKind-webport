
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

class AssetManager {
  images: Record<string, HTMLImageElement> = {};
  urls: Record<string, string> = {};
  buffers: Record<string, ArrayBuffer> = {};
  loaded = false;

  async loadAll(): Promise<void> {
    const promises = Object.entries(FILENAMES).map(async ([key, filename]) => {
      let blob: Blob | null = null;

      // 1. Try to load from IndexedDB
      blob = await getAssetFromDB(filename);

      // 2. If not in DB, try to fetch from /assets/
      if (!blob) {
        try {
          const response = await fetch(`./assets/${filename}`);
          if (response.ok) {
            blob = await response.blob();
            await storeAssetInDB(filename, blob);
          } else {
            console.warn(`Asset not found: ${filename}`);
          }
        } catch (e) {
          console.error(`Error fetching asset ${filename}:`, e);
        }
      }

      // 3. Process Blob or fallback
      if (blob) {
        const url = URL.createObjectURL(blob);
        this.urls[key] = url;

        // If it's an image, create HTMLImageElement; if MIDI, cache ArrayBuffer in memory
        if (filename.endsWith('.png')) {
          await this.loadImage(key, url);
        } else if (filename.endsWith('.mid')) {
          this.buffers[key] = await blob.arrayBuffer();
        }
      } else {
        // Fallback for missing assets
        if (filename.endsWith('.png')) {
          this.createPlaceholder(key, filename);
        } else if (filename.endsWith('.mid')) {
            // No-op for MIDI, just don't set the URL
            console.log(`Skipping missing MIDI ${filename}`);
        }
      }
    });

    await Promise.all(promises);
    this.loaded = true;
    console.log("Assets loaded");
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
        this.createPlaceholder(key, "Error");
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
      ctx.strokeRect(0,0,64,64);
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
