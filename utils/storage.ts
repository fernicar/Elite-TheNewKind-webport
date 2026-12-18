
import { Commander, GalaxySeed } from '../types';

const DB_NAME = 'EliteNewKindDB';
const DB_VERSION = 1;
const STORE_NAME = 'commanders';

interface SaveData {
  commander: Commander;
  dockedPlanet: GalaxySeed;
  hyperspacePlanet: GalaxySeed;
  timestamp: number;
}

const getIndexedDB = () => {
  try {
    return typeof window !== 'undefined' ? window.indexedDB : null;
  } catch (e) {
    return null;
  }
};

export const initDB = (): Promise<IDBDatabase> => {
  return new Promise((resolve, reject) => {
    const idb = getIndexedDB();
    if (!idb) {
      reject(new Error("IndexedDB not available"));
      return;
    }

    try {
        const request = idb.open(DB_NAME, DB_VERSION);

        request.onerror = () => reject(request.error);
        request.onsuccess = () => resolve(request.result);

        request.onupgradeneeded = (event) => {
          const db = (event.target as IDBOpenDBRequest).result;
          if (!db.objectStoreNames.contains(STORE_NAME)) {
            db.createObjectStore(STORE_NAME, { keyPath: 'name' });
          }
        };
    } catch(e) {
        reject(e);
    }
  });
};

export const saveCommanderToDB = async (data: Omit<SaveData, 'timestamp'>): Promise<void> => {
  try {
      const db = await initDB();
      return new Promise((resolve, reject) => {
        const transaction = db.transaction([STORE_NAME], 'readwrite');
        const store = transaction.objectStore(STORE_NAME);
        
        const record = { ...data, name: data.commander.name, timestamp: Date.now() };
        
        const request = store.put(record);

        request.onsuccess = () => resolve();
        request.onerror = () => reject(request.error);
      });
  } catch (e) {
      console.warn("Save failed (DB not available)", e);
      throw e;
  }
};

export const loadCommanderFromDB = async (name: string = "JAMESON"): Promise<SaveData | null> => {
  try {
      const db = await initDB();
      return new Promise((resolve, reject) => {
        const transaction = db.transaction([STORE_NAME], 'readonly');
        const store = transaction.objectStore(STORE_NAME);
        const request = store.get(name);

        request.onsuccess = () => resolve(request.result || null);
        request.onerror = () => reject(request.error);
      });
  } catch (e) {
      console.warn("Load failed (DB not available)", e);
      return null;
  }
};

const SETTINGS_STORAGE_KEY = 'elite_tnk_settings';

export interface GameSettings {
  graphics: number;
  antiAlias: number;
  planetStyle: number;
  planetDesc: number;
  instantDock: number;
  galacticHeatMap: boolean;
  heatMapInfo: number;
  showJumpHistory: boolean;
  svgDashboard: boolean;
  bgmVolume: number;
}

export const DEFAULT_GAME_SETTINGS: GameSettings = {
  graphics: 0,
  antiAlias: 1,
  planetStyle: 0,
  planetDesc: 0,
  instantDock: 0,
  galacticHeatMap: false,
  heatMapInfo: 0,
  showJumpHistory: false,
  svgDashboard: false,
  bgmVolume: 50,
};

const clampInt = (val: unknown, min: number, max: number, fallback: number): number => {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  const intVal = Math.trunc(val);
  return intVal >= min && intVal <= max ? intVal : fallback;
};

const clampStepInt = (val: unknown, min: number, max: number, step: number, fallback: number): number => {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  const clamped = Math.max(min, Math.min(max, Math.round(val / step) * step));
  return clamped;
};

export const loadSettingsFromStorage = (): GameSettings => {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return { ...DEFAULT_GAME_SETTINGS };
    }
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_GAME_SETTINGS };
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return { ...DEFAULT_GAME_SETTINGS };

    return {
      graphics: clampInt(parsed.graphics, 0, 1, DEFAULT_GAME_SETTINGS.graphics),
      antiAlias: clampInt(parsed.antiAlias, 0, 1, DEFAULT_GAME_SETTINGS.antiAlias),
      planetStyle: clampInt(parsed.planetStyle, 0, 3, DEFAULT_GAME_SETTINGS.planetStyle),
      planetDesc: clampInt(parsed.planetDesc, 0, 1, DEFAULT_GAME_SETTINGS.planetDesc),
      instantDock: clampInt(parsed.instantDock, 0, 1, DEFAULT_GAME_SETTINGS.instantDock),
      galacticHeatMap: typeof parsed.galacticHeatMap === 'boolean' ? parsed.galacticHeatMap : DEFAULT_GAME_SETTINGS.galacticHeatMap,
      heatMapInfo: clampInt(parsed.heatMapInfo, 0, 2, DEFAULT_GAME_SETTINGS.heatMapInfo),
      showJumpHistory: typeof parsed.showJumpHistory === 'boolean' ? parsed.showJumpHistory : DEFAULT_GAME_SETTINGS.showJumpHistory,
      svgDashboard: typeof parsed.svgDashboard === 'boolean' ? parsed.svgDashboard : DEFAULT_GAME_SETTINGS.svgDashboard,
      bgmVolume: clampStepInt(parsed.bgmVolume, 0, 100, 10, DEFAULT_GAME_SETTINGS.bgmVolume),
    };
  } catch (e) {
    console.warn("Failed to load settings from localStorage", e);
    return { ...DEFAULT_GAME_SETTINGS };
  }
};

export const saveSettingsToStorage = (settings: GameSettings): void => {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    }
  } catch (e) {
    console.warn("Failed to save settings to localStorage", e);
  }
};

