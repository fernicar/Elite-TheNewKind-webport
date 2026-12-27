export type ControlProfileId = 'CLASSIC' | 'NO_STRAFE' | 'STRAFE';

export type ControlAction =
  | 'throttleUp'
  | 'throttleDown'
  | 'pitchUp'
  | 'pitchDown'
  | 'rollLeft'
  | 'rollRight'
  | 'strafeLeft'
  | 'strafeRight'
  | 'strafeUp'
  | 'strafeDown'
  | 'toggleFlightMode'
  | 'fireLaser'
  | 'missileLock'
  | 'missileLaunch'
  | 'missileUnarm'
  | 'ecm'
  | 'fuelScoop'
  | 'trackTarget'
  | 'energyBomb'
  | 'escapePod'
  | 'dockingComputer'
  | 'jumpWarp'
  | 'hyperspace'
  | 'cloak';

export type ControlBindings = Record<ControlAction, string>;

export interface ControlsConfig {
  activeProfile: ControlProfileId;
  profiles: Record<ControlProfileId, ControlBindings>;
}

export const PROFILE_ORDER: ControlProfileId[] = ['CLASSIC', 'NO_STRAFE', 'STRAFE'];

export const PROFILE_LABELS: Record<ControlProfileId, string> = {
  CLASSIC: 'CLASSIC',
  NO_STRAFE: 'NO STRAFE',
  STRAFE: 'STRAFE',
};

export const CONTROL_ACTION_LIST: { action: ControlAction; label: string }[] = [
  { action: 'throttleUp', label: 'THROTTLE +' },
  { action: 'throttleDown', label: 'THROTTLE -' },
  { action: 'pitchUp', label: 'PITCH UP' },
  { action: 'pitchDown', label: 'PITCH DOWN' },
  { action: 'rollLeft', label: 'ROLL LEFT' },
  { action: 'rollRight', label: 'ROLL RIGHT' },
  { action: 'strafeLeft', label: 'STRAFE LEFT' },
  { action: 'strafeRight', label: 'STRAFE RIGHT' },
  { action: 'strafeUp', label: 'STRAFE UP' },
  { action: 'strafeDown', label: 'STRAFE DOWN' },
  { action: 'toggleFlightMode', label: 'BATTLE/LAND' },
  { action: 'fireLaser', label: 'FIRE LASER' },
  { action: 'missileLock', label: 'MISSILE LOCK' },
  { action: 'missileLaunch', label: 'FIRE MISSILE' },
  { action: 'missileUnarm', label: 'DISARM MISL' },
  { action: 'ecm', label: 'E.C.M.' },
  { action: 'fuelScoop', label: 'FUEL SCOOP' },
  { action: 'trackTarget', label: 'TRACK OBJECT' },
  { action: 'energyBomb', label: 'ENERGY BOMB' },
  { action: 'escapePod', label: 'ESCAPE POD' },
  { action: 'dockingComputer', label: 'AUTO DOCK' },
  { action: 'jumpWarp', label: 'DRIVE JUMP' },
  { action: 'hyperspace', label: 'HYPERSPACE' },
  { action: 'cloak', label: 'CLOAK TOGGLE' },
];

export const DEFAULT_PROFILES: Record<ControlProfileId, ControlBindings> = {
  CLASSIC: {
    throttleUp: 'Space',
    throttleDown: '/',
    pitchUp: 'x',
    pitchDown: 's',
    rollLeft: ',',
    rollRight: '.',
    strafeLeft: '',
    strafeRight: '',
    strafeUp: '',
    strafeDown: '',
    toggleFlightMode: '',
    fireLaser: 'a',
    missileLock: 't',
    missileLaunch: 'm',
    missileUnarm: 'u',
    ecm: 'e',
    fuelScoop: 'f',
    trackTarget: 'v',
    energyBomb: 'Tab',
    escapePod: 'Escape',
    dockingComputer: 'c',
    jumpWarp: 'j',
    hyperspace: 'h',
    cloak: 'k',
  },
  NO_STRAFE: {
    throttleUp: 'w',
    throttleDown: 's',
    pitchUp: 'ArrowUp',
    pitchDown: 'ArrowDown',
    rollLeft: 'a',
    rollRight: 'd',
    strafeLeft: '',
    strafeRight: '',
    strafeUp: '',
    strafeDown: '',
    toggleFlightMode: 'Tab',
    fireLaser: 'Mouse0',
    missileLock: 'Mouse2',
    missileLaunch: 'Mouse2',
    missileUnarm: 'u',
    ecm: 'Shift',
    fuelScoop: 'f',
    trackTarget: 'v',
    energyBomb: 'b',
    escapePod: 'Backquote',
    dockingComputer: 'c',
    jumpWarp: 'j',
    hyperspace: 'h',
    cloak: 'k',
  },
  STRAFE: {
    throttleUp: 'WheelUp',
    throttleDown: 'WheelDown',
    pitchUp: 'ArrowUp',
    pitchDown: 'ArrowDown',
    rollLeft: 'q',
    rollRight: 'e',
    strafeLeft: 'a',
    strafeRight: 'd',
    strafeUp: 'w',
    strafeDown: 's',
    toggleFlightMode: 'Tab',
    fireLaser: 'Mouse0',
    missileLock: 'Mouse2',
    missileLaunch: 'Mouse2',
    missileUnarm: 'u',
    ecm: 'Shift',
    fuelScoop: 'f',
    trackTarget: 'v',
    energyBomb: 'b',
    escapePod: 'Backquote',
    dockingComputer: 'c',
    jumpWarp: 'j',
    hyperspace: 'h',
    cloak: 'k',
  },
};

export const DEFAULT_CONTROLS_CONFIG: ControlsConfig = {
  activeProfile: 'STRAFE',
  profiles: {
    CLASSIC: { ...DEFAULT_PROFILES.CLASSIC },
    NO_STRAFE: { ...DEFAULT_PROFILES.NO_STRAFE },
    STRAFE: { ...DEFAULT_PROFILES.STRAFE },
  },
};

const CONTROLS_STORAGE_KEY = 'elite_tnk_controls';

export const normalizeKeyEvent = (e: KeyboardEvent): string => {
  if (e.key === ' ') return 'Space';
  if (e.code === 'Backquote') return 'Backquote';
  if (e.key.length === 1) return e.key.toLowerCase();
  return e.key;
};

export const matchesBinding = (e: KeyboardEvent, binding: string): boolean => {
  if (!binding) return false;
  return normalizeKeyEvent(e) === binding;
};

export const formatBinding = (binding: string): string => {
  if (!binding) return '---';
  switch (binding) {
    case 'Space': return 'SPACE';
    case 'Mouse0': return 'LMB';
    case 'Mouse1': return 'MMB';
    case 'Mouse2': return 'RMB';
    case 'WheelUp': return 'WHL+';
    case 'WheelDown': return 'WHL-';
    case 'ArrowUp': return 'UP';
    case 'ArrowDown': return 'DOWN';
    case 'ArrowLeft': return 'LEFT';
    case 'ArrowRight': return 'RIGHT';
    case 'Escape': return 'ESC';
    case 'Backquote': return '`';
    case 'Control': return 'CTRL';
    case 'Shift': return 'SHIFT';
    case 'Tab': return 'TAB';
    case 'Enter': return 'ENT';
    default: return binding.toUpperCase();
  }
};

export const loadControlsFromStorage = (): ControlsConfig => {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return {
        activeProfile: DEFAULT_CONTROLS_CONFIG.activeProfile,
        profiles: {
          CLASSIC: { ...DEFAULT_PROFILES.CLASSIC },
          NO_STRAFE: { ...DEFAULT_PROFILES.NO_STRAFE },
          STRAFE: { ...DEFAULT_PROFILES.STRAFE },
        },
      };
    }
    const raw = window.localStorage.getItem(CONTROLS_STORAGE_KEY);
    if (!raw) {
      return {
        activeProfile: DEFAULT_CONTROLS_CONFIG.activeProfile,
        profiles: {
          CLASSIC: { ...DEFAULT_PROFILES.CLASSIC },
          NO_STRAFE: { ...DEFAULT_PROFILES.NO_STRAFE },
          STRAFE: { ...DEFAULT_PROFILES.STRAFE },
        },
      };
    }

    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') {
      return {
        activeProfile: DEFAULT_CONTROLS_CONFIG.activeProfile,
        profiles: {
          CLASSIC: { ...DEFAULT_PROFILES.CLASSIC },
          NO_STRAFE: { ...DEFAULT_PROFILES.NO_STRAFE },
          STRAFE: { ...DEFAULT_PROFILES.STRAFE },
        },
      };
    }

    const activeProfile: ControlProfileId = PROFILE_ORDER.includes(parsed.activeProfile)
      ? parsed.activeProfile
      : DEFAULT_CONTROLS_CONFIG.activeProfile;

    const mergedProfiles = {} as Record<ControlProfileId, ControlBindings>;
    for (const pid of PROFILE_ORDER) {
      const defaults = DEFAULT_PROFILES[pid];
      const saved = parsed.profiles?.[pid];
      const next = { ...defaults };
      if (saved && typeof saved === 'object') {
        for (const { action } of CONTROL_ACTION_LIST) {
          if (typeof saved[action] === 'string') {
            next[action] = saved[action];
          }
        }
      }
      mergedProfiles[pid] = next;
    }

    return {
      activeProfile,
      profiles: mergedProfiles,
    };
  } catch (e) {
    console.warn('Failed to load controls from localStorage', e);
    return {
      activeProfile: DEFAULT_CONTROLS_CONFIG.activeProfile,
      profiles: {
        CLASSIC: { ...DEFAULT_PROFILES.CLASSIC },
        NO_STRAFE: { ...DEFAULT_PROFILES.NO_STRAFE },
        STRAFE: { ...DEFAULT_PROFILES.STRAFE },
      },
    };
  }
};

export const saveControlsToStorage = (config: ControlsConfig): void => {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(CONTROLS_STORAGE_KEY, JSON.stringify(config));
    }
  } catch (e) {
    console.warn('Failed to save controls to localStorage', e);
  }
};
