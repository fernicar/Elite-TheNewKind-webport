
import { Commander, GalaxySeed } from '../types';
import { ControlsConfig } from './controls';

const DB_NAME = 'EliteNewKindDB';
const DB_VERSION = 1;
const STORE_NAME = 'commanders';

export interface SaveData {
  commander: Commander;
  dockedPlanet: GalaxySeed;
  hyperspacePlanet: GalaxySeed;
  timestamp: number;
}

export interface SaveBundle {
  format: 'elite-tnk-save';
  version: 1;
  exportedAt: string;
  save: SaveData;
  settings?: GameSettings;
  controls?: ControlsConfig;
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

export const MAX_COMMANDER_NAME_LENGTH = 31;

/**
 * Ported from alg_main.c:set_commander_name(char *path).
 * Strips any directory prefix, takes up to 31 leading alphanumeric characters,
 * and converts them to uppercase.
 */
export function set_commander_name(rawInput: string): string {
  const trimmed = rawInput.trim();
  const baseName = trimmed.split(/[/\\]/).pop() ?? '';
  let result = '';
  for (let i = 0; i < baseName.length && result.length < MAX_COMMANDER_NAME_LENGTH; i++) {
    const ch = baseName[i];
    if (!/[a-zA-Z0-9]/.test(ch)) break;
    result += ch.toUpperCase();
  }
  return result;
}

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

export const loadLatestCommanderFromDB = async (): Promise<SaveData | null> => {
  try {
      const db = await initDB();
      return new Promise((resolve, reject) => {
        const transaction = db.transaction([STORE_NAME], 'readonly');
        const store = transaction.objectStore(STORE_NAME);
        const request = store.getAll();

        request.onsuccess = () => {
          const all = (request.result || []) as SaveData[];
          if (all.length === 0) {
            resolve(null);
            return;
          }
          all.sort((a, b) => (b.timestamp ?? 0) - (a.timestamp ?? 0));
          resolve(all[0]);
        };
        request.onerror = () => reject(request.error);
      });
  } catch (e) {
      console.warn("Load latest failed (DB not available)", e);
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
  sfxVolume: number;
  touchControls: boolean;
  fontStyle: number;
  scanlines: number;
  hideWitchspaceWarning: boolean;
  combatKillScore: number;
  debrisKillScore: number;
  showKillScorePopups: boolean;
  hyperCountdown: number; // 0 = Instant, 1 = 15 Sec (1s/tick), 2 = Classic (4 game ticks/tick)
  classicHitbox: boolean; // false = Generous (1.4x), true = Classic (1.0x exact swat.c:in_target)
  fpsLimit: number; // Index into FPS_LIMIT_VALUES: 0=60, 1=45, 2=30, 3=20, 4=15
}

export const HITBOX_MODE_LABELS = ['Generous', 'Classic'] as const;
export const FPS_LIMIT_VALUES = [60, 45, 30, 20, 15] as const;
export const FPS_LIMIT_LABELS = ['60 FPS', '45 FPS', '30 FPS', '20 FPS', '15 FPS'] as const;

export const FONT_STYLE_LABELS = ['Tech Mono', 'System'] as const;
export const FONT_STYLE_STACKS = [
  "'Share Tech Mono', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
  "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
] as const;
export const SCANLINE_LABELS = ['Off', 'Soft', 'CRT', 'CRT 2x'] as const;
export const HYPER_COUNTDOWN_LABELS = ['Instant', '15 Sec', 'Classic'] as const;

export const detectTouchDevice = (): boolean => {
  try {
    if (typeof window === 'undefined') return false;
    return (
      (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0) ||
      (typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches)
    );
  } catch {
    return false;
  }
};

export const DEFAULT_GAME_SETTINGS: GameSettings = {
  graphics: 0,
  antiAlias: 1,
  planetStyle: 2,
  planetDesc: 0,
  instantDock: 0,
  galacticHeatMap: true,
  heatMapInfo: 0,
  showJumpHistory: true,
  svgDashboard: true,
  bgmVolume: 50,
  sfxVolume: 70,
  touchControls: false,
  fontStyle: 0,
  scanlines: 3,
  hideWitchspaceWarning: false,
  combatKillScore: 1,
  debrisKillScore: 0,
  showKillScorePopups: false,
  hyperCountdown: 1,
  classicHitbox: false,
  fpsLimit: 0,
};

const getDefaultSettings = (): GameSettings => ({
  ...DEFAULT_GAME_SETTINGS,
  touchControls: detectTouchDevice(),
});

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

export const sanitizeSettings = (parsed: unknown, fallback: GameSettings = getDefaultSettings()): GameSettings => {
  if (!parsed || typeof parsed !== 'object') return fallback;
  const p = parsed as Record<string, unknown>;
  return {
    graphics: clampInt(p.graphics, 0, 1, fallback.graphics),
    antiAlias: clampInt(p.antiAlias, 0, 1, fallback.antiAlias),
    planetStyle: clampInt(p.planetStyle, 0, 3, fallback.planetStyle),
    planetDesc: clampInt(p.planetDesc, 0, 1, fallback.planetDesc),
    instantDock: clampInt(p.instantDock, 0, 1, fallback.instantDock),
    galacticHeatMap: typeof p.galacticHeatMap === 'boolean' ? p.galacticHeatMap : fallback.galacticHeatMap,
    heatMapInfo: clampInt(p.heatMapInfo, 0, 2, fallback.heatMapInfo),
    showJumpHistory: typeof p.showJumpHistory === 'boolean' ? p.showJumpHistory : fallback.showJumpHistory,
    svgDashboard: typeof p.svgDashboard === 'boolean' ? p.svgDashboard : fallback.svgDashboard,
    bgmVolume: clampStepInt(p.bgmVolume, 0, 100, 10, fallback.bgmVolume),
    sfxVolume: clampStepInt(p.sfxVolume, 0, 100, 10, fallback.sfxVolume),
    touchControls: typeof p.touchControls === 'boolean' ? p.touchControls : fallback.touchControls,
    fontStyle: clampInt(p.fontStyle, 0, FONT_STYLE_STACKS.length - 1, fallback.fontStyle),
    scanlines: clampInt(p.scanlines, 0, SCANLINE_LABELS.length - 1, fallback.scanlines),
    hideWitchspaceWarning: typeof p.hideWitchspaceWarning === 'boolean' ? p.hideWitchspaceWarning : fallback.hideWitchspaceWarning,
    combatKillScore: clampStepInt(p.combatKillScore, 0, 10, 1, fallback.combatKillScore),
    debrisKillScore: clampStepInt(p.debrisKillScore, 0, 10, 1, fallback.debrisKillScore),
    showKillScorePopups: typeof p.showKillScorePopups === 'boolean' ? p.showKillScorePopups : fallback.showKillScorePopups,
    hyperCountdown: clampInt(p.hyperCountdown, 0, HYPER_COUNTDOWN_LABELS.length - 1, fallback.hyperCountdown),
    classicHitbox: typeof p.classicHitbox === 'boolean' ? p.classicHitbox : fallback.classicHitbox,
    fpsLimit: clampInt(p.fpsLimit, 0, FPS_LIMIT_VALUES.length - 1, fallback.fpsLimit),
  };
};

export const loadSettingsFromStorage = (): GameSettings => {
  const defaults = getDefaultSettings();
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return defaults;
    }
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return defaults;
    return sanitizeSettings(JSON.parse(raw), defaults);
  } catch (e) {
    console.warn("Failed to load settings from localStorage", e);
    return defaults;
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

const isGalaxySeed = (v: unknown): v is GalaxySeed => {
  if (!v || typeof v !== 'object') return false;
  const s = v as Record<string, unknown>;
  return (
    typeof s.a === 'number' &&
    typeof s.b === 'number' &&
    typeof s.c === 'number' &&
    typeof s.d === 'number' &&
    typeof s.e === 'number' &&
    typeof s.f === 'number'
  );
};

const isValidCommander = (v: unknown): v is Commander => {
  if (!v || typeof v !== 'object') return false;
  const c = v as Record<string, unknown>;
  return (
    typeof c.name === 'string' &&
    typeof c.credits === 'number' &&
    typeof c.fuel === 'number' &&
    typeof c.galaxyNumber === 'number' &&
    isGalaxySeed(c.galaxy) &&
    Array.isArray(c.currentCargo) &&
    Array.isArray(c.equipment)
  );
};

export const serializeSaveBundle = (
  save: Omit<SaveData, 'timestamp'>,
  settings?: GameSettings,
  controls?: ControlsConfig
): string => {
  const bundle: SaveBundle = {
    format: 'elite-tnk-save',
    version: 1,
    exportedAt: new Date().toISOString(),
    save: {
      ...save,
      timestamp: Date.now(),
    },
    ...(settings ? { settings } : {}),
    ...(controls ? { controls } : {}),
  };
  return JSON.stringify(bundle, null, 2);
};

export const parseSaveBundle = (rawJson: string): SaveBundle | null => {
  try {
    const parsed = JSON.parse(rawJson);
    if (!parsed || typeof parsed !== 'object') return null;

    // Support both versioned SaveBundle and plain SaveData objects
    const candidate = parsed.format === 'elite-tnk-save' && parsed.save ? parsed.save : parsed;
    if (!candidate || typeof candidate !== 'object') return null;
    if (
      !isValidCommander(candidate.commander) ||
      !isGalaxySeed(candidate.dockedPlanet) ||
      !isGalaxySeed(candidate.hyperspacePlanet)
    ) {
      return null;
    }

    const normalizedCargo = new Array(17).fill(0);
    for (let i = 0; i < Math.min(17, candidate.commander.currentCargo.length); i++) {
      const n = candidate.commander.currentCargo[i];
      normalizedCargo[i] = typeof n === 'number' && Number.isFinite(n) ? Math.max(0, Math.trunc(n)) : 0;
    }

    const normalizedCommander: Commander = {
      ...candidate.commander,
      currentCargo: normalizedCargo,
      equipment: candidate.commander.equipment.filter((x: unknown): x is number => typeof x === 'number'),
      jumpHistory: Array.isArray(candidate.commander.jumpHistory) ? candidate.commander.jumpHistory : [],
      unlockedIntel: Array.isArray(candidate.commander.unlockedIntel) ? candidate.commander.unlockedIntel : [],
    };

    const result: SaveBundle = {
      format: 'elite-tnk-save',
      version: 1,
      exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : new Date().toISOString(),
      save: {
        commander: normalizedCommander,
        dockedPlanet: candidate.dockedPlanet,
        hyperspacePlanet: candidate.hyperspacePlanet,
        timestamp: typeof candidate.timestamp === 'number' ? candidate.timestamp : Date.now(),
      },
    };

    if (parsed.settings && typeof parsed.settings === 'object') {
      result.settings = sanitizeSettings(parsed.settings);
    }
    if (parsed.controls && typeof parsed.controls === 'object' && parsed.controls.profiles) {
      result.controls = parsed.controls as ControlsConfig;
    }

    return result;
  } catch {
    return null;
  }
};

export type ShareJsonResult = 'shared' | 'downloaded' | 'cancelled' | 'failed';

export const shareOrDownloadJson = async (filename: string, jsonContent: string, title: string): Promise<ShareJsonResult> => {
  try {
    const file = new File([jsonContent], filename, { type: 'application/json' });
    const nav = typeof navigator !== 'undefined' ? navigator : undefined;

    if (nav && typeof nav.share === 'function') {
      const canShareFiles = typeof nav.canShare === 'function' ? nav.canShare({ files: [file] }) : false;
      if (canShareFiles) {
        try {
          await nav.share({ files: [file], title });
          return 'shared';
        } catch (err) {
          if (err && typeof err === 'object' && (err as { name?: string }).name === 'AbortError') {
            return 'cancelled';
          }
          // Fall through to download fallback if share sheet fails
        }
      }
    }

    const blob = new Blob([jsonContent], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.rel = 'noopener';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    return 'downloaded';
  } catch {
    return 'failed';
  }
};
