import React, { createContext, useContext, useState, useEffect, useCallback, ReactNode, useRef } from 'react';
import {
  Commander, GalaxySeed, Screen, View, PlanetData, StockItem, Unit, Equipment, LaserType,
  FlightState, FlightMode, UniverseObject, Matrix3, ShipType, Star, FLG_DEAD, FLG_REMOVE,
  FLG_EXPLOSION, FLG_FIRING, FLG_ANGRY, FLG_HAS_ECM, FLG_CLOAKED, Condition, FLG_HOSTILE, Vector3
} from '../types';
import { INITIAL_COMMANDER, INITIAL_SEED } from '../constants';
import { generate_planet_data, find_planet, name_planet, calc_distance, waggle_galaxy, next_galaxy } from '../utils/planet';
import { generate_stock_market, apply_contraband_penalty } from '../utils/trade';
import { rand255, randint } from '../utils/random';
import {
  checkMissionBrief,
  mission_planet_desc,
  getActiveUnlockedNavalIntel,
  getCommanderRating,
  MISSION1_REWARD_CREDITS,
  MISSION_DEBRIEF_SCORE_BONUS,
  RANK_MILESTONE_STEP,
} from '../utils/missions';
import {
  update_universe, spawn_initial_universe, spawn_hyperspace_universe,
  create_universe_object, is_docking_aligned, STATION_MATCH_ROLL, rotate_vec_3d,
  evaluate_jump_warp, jump_warp, LOCAL_BUBBLE_RADIUS,
  FORGIVING_LANDING_MAX_SPEED, FORGIVING_LANDING_SLOT_DOT_MAX,
  DOCKING_PERMISSION_RANGE, STATION_PROXIMITY_RANGE,
  corrupt_witchspace_planet, should_trigger_witchspace, compute_witchspace_safe_fuel,
  step_hyperspace_countdown, should_tick_hyperspace_countdown, get_hyperspace_start_countdown,
  formatHudMessage
} from '../utils/space';
import {
  tactics, random_encounter, check_target, missile_tactics, scoop_item, explode_object,
  check_missiles, make_angry, evaluate_fuel_scoop, LASER_OVERHEAT_TEMP, PASSIVE_SUN_SCOOP_MIN_TEMP, MAX_FUEL_LEVEL,
  LEGAL_FUGITIVE_VIPER_PENALTY, create_thargoid, create_cougar, INITIAL_FLAGS, WITCHSPACE_MAX_SWARM,
  CLOAK_ENERGY_DRAIN_PER_TICK, CLOAK_MIN_ENERGY,
  HITBOX_SCALE_CLASSIC, HITBOX_SCALE_GENEROUS,
  calculateKillScoreAward, didCrossRankMilestone, evaluateLaserDamage, has_active_hostiles
} from '../utils/swat';
import { auto_pilot_ship } from '../utils/pilot';
import { soundManager, Snd } from '../utils/sound';
import { SHIP_DATA } from '../data/shipData';
import { create_init_matrix, set_init_matrix, unit_vector, tidy_matrix } from '../utils/vector';
import {
  saveCommanderToDB,
  loadCommanderFromDB,
  loadLatestCommanderFromDB,
  set_commander_name,
  GameSettings,
  loadSettingsFromStorage,
  saveSettingsToStorage,
  serializeSaveBundle,
  parseSaveBundle,
  shareOrDownloadJson,
} from '../utils/storage';
import { ControlsConfig, ControlProfileId, ControlAction, ControlBindings, DEFAULT_PROFILES, loadControlsFromStorage, saveControlsToStorage } from '../utils/controls';
import { create_new_stars, update_starfield, flip_stars, set_warp_stars } from '../utils/stars';

export interface HeadAimState {
  yaw: number;   // Radians (+ right, - left)
  pitch: number; // Radians (+ up, - down)
  locked: boolean;
}

export interface LaserFlashState {
  activeUntil: number;
  color: string;
  screen: Screen;
  jitterX: number;
  jitterY: number;
}

export interface PlanetPreview {
  planet: GalaxySeed;
  galaxyNumber: number;
  galaxySeed: GalaxySeed;
}

export interface KillPopup {
  id: number;
  text: string;
  location: Vector3;
  createdAtMs: number;
}

interface GameState {
  commander: Commander;
  currentScreen: Screen;
  previousScreen: Screen;
  view: View;
  dockedPlanet: GalaxySeed;
  hyperspacePlanet: GalaxySeed;
  previewPlanet: PlanetPreview | null;
  currentPlanetData: PlanetData;
  market: StockItem[];
  message: string;
  missionText: string;
  pendingMissionId: number;
  flightState: FlightState;
  flightStateRef: React.MutableRefObject<FlightState>;
  flightMode: FlightMode;
  universe: React.MutableRefObject<UniverseObject[]>;
  stars: React.MutableRefObject<Star[]>;
  skyRotMat: React.MutableRefObject<Matrix3>;
  warpPulse: React.MutableRefObject<boolean>;
  headAim: React.MutableRefObject<HeadAimState>;
  laserFlash: React.MutableRefObject<LaserFlashState>;
  killPopups: React.MutableRefObject<KillPopup[]>;
  heldControls: React.MutableRefObject<Set<ControlAction>>;
  pointerLocked: boolean;
  autoPilot: boolean;
  introShipId: number;
  targetIndex: number | null;
  missileArmed: boolean;
  dockingPermission: boolean;
  breakPatternKind: 'LAUNCH' | 'DOCK' | 'HYPERSPACE' | 'GALACTIC';
  invincible: boolean;
  ecmActive: number;
  condition: Condition;
  canDriveJump: boolean;
  stationNearby: boolean;
  witchspace: boolean;
  witchspaceWarningOpen: boolean;
  cloaked: boolean;
  hyperReady: boolean;
  hyperCountdown: number;
  hyperGalactic: boolean;
  hyperTargetName: string;
  chartResetCounter: number;
  settings: GameSettings;
  controls: ControlsConfig;
  activeBindings: ControlBindings;
  galacticHeatMap: boolean;
  heatMapInfo: number;
  showJumpHistory: boolean;
}

interface GameContextType extends GameState {
  setScreen: (screen: Screen) => void;
  setHyperspacePlanet: (planet: GalaxySeed) => void;
  setPreviewPlanet: (preview: PlanetPreview | null) => void;
  clearPreviewPlanet: () => void;
  findPlanetByName: (name: string, options?: { navigateToShortRange?: boolean }) => GalaxySeed | null;
  updateSettings: (partial: Partial<GameSettings>) => void;
  setControlProfile: (profile: ControlProfileId) => void;
  setControlBinding: (action: ControlAction, binding: string) => void;
  resetControlProfile: (profile?: ControlProfileId) => void;
  setGalacticHeatMap: (value: boolean) => void;
  setHeatMapInfo: (value: number) => void;
  setShowJumpHistory: (value: boolean) => void;
  buyGood: (itemIndex: number) => void;
  sellGood: (itemIndex: number) => void;

  buyFuel: (cost: number) => void;
  buyMissile: () => void;
  buyEquipmentItem: (id: Equipment, price: number) => void;
  buyLaser: (laserType: LaserType, mount: 'FRONT' | 'REAR' | 'LEFT' | 'RIGHT', price: number) => void;

  saveGame: () => void;
  loadGame: () => void;
  renameCommander: (rawName: string) => boolean;
  exportSaveJson: () => Promise<void>;
  importSaveJson: (rawJson: string) => Promise<boolean>;
  resetGame: () => void;

  // Debug / Cheat Actions
  cheatAddCredits: () => void;
  cheatMaxFuel: () => void;
  cheatSpawnThargoid: () => void;
  cheatSpawnCougar: () => void;
  cheatToggleInvincible: () => void;
  cheatRefillShields: () => void;
  cheatMaxMissiles: () => void;
  cheatAllEquipment: () => void;
  cheatCleanRecord: () => void;
  cheatInstantDock: () => void;
  cheatClearHostiles: () => void;
  cheatGalacticJump: () => void;
  cheatSetEliteRank: () => void;
  showTimedMessage: (msg: string, durationMs?: number) => void;

  launch: () => void;
  hyperspace: () => void;
  galacticHyperspace: () => void;
  jumpWarp: (options?: { silentIfLocked?: boolean }) => boolean;
  dismissWitchspaceWarning: (dontShowAgain?: boolean) => void;
  acceptMission: () => void;
  openNavalIntel: () => boolean;
  toggleAutoPilot: () => void;
  requestDockingPermission: () => void;
  toggleFlightMode: () => void;
  stepIntroShip: (delta: 1 | -1) => void;
  addHeadLook: (dx: number, dy: number) => void;
  setPointerLocked: (locked: boolean) => void;

  activateEnergyBomb: () => void;
  launchEscapePod: () => void;

  // Combat & Utility
  fireMissile: () => void;
  targetMissile: () => void;
  lockHostileTarget: () => void;
  cycleNonHostileTarget: () => void;
  unarmMissile: () => void;
  activateECM: () => void;
  activateFuelScoop: () => void;
  toggleCloak: () => void;

  // Flight Controls
  setSpeed: (speed: number) => void;
  increaseSpeed: () => void;
  decreaseSpeed: () => void;
  increaseRoll: () => void;
  decreaseRoll: () => void;
  increaseClimb: () => void;
  decreaseClimb: () => void;
  centerRoll: () => void;
  centerClimb: () => void;
  fireLaser: () => void;
}

const GameContext = createContext<GameContextType | undefined>(undefined);

const INITIAL_FLIGHT_STATE: FlightState = {
  speed: 0,
  roll: 0,
  climb: 0,
  yaw: 0,
  strafeX: 0,
  strafeY: 0,
  frontShield: 255,
  aftShield: 255,
  energy: 255,
  altitude: 255,
  cabinTemp: 30,
  laserTemp: 0,
};

// Authentic min distances for ship parade from source/intro.c
const MIN_DIST = [
  0, 200, 800, 200, 200, 200, 300, 384, 200,
  200, 200, 420, 900, 500, 800, 384, 384,
  384, 384, 384, 200, 384, 384, 384, 0,
  384, 0, 384, 384, 700, 384, 0, 0,
  900,
];

const GAME_TICK = 50; // 20Hz authentic Elite physics tick
const MAX_SPEED = 40;
const MAX_ROLL = 31;
const MAX_CLIMB = 8;
const MAX_YAW = 7;

const createIdentityMatrix = (): Matrix3 => [
  { x: 1, y: 0, z: 0 },
  { x: 0, y: 1, z: 0 },
  { x: 0, y: 0, z: 1 },
];

const safeExitPointerLock = () => {
  try {
    if (document.pointerLockElement && typeof document.exitPointerLock === 'function') {
      const result = document.exitPointerLock() as unknown as Promise<void> | undefined;
      result?.catch?.(() => {});
    }
  } catch {
    // ignore pointer lock exit errors
  }
};

export const GameProvider = ({ children }: { children: ReactNode }) => {
  const getInitialCommander = () => JSON.parse(JSON.stringify(INITIAL_COMMANDER));

  const initialDockedPlanet = find_planet(INITIAL_COMMANDER.shipX, INITIAL_COMMANDER.shipY, INITIAL_SEED);
  const initialPlanetData = generate_planet_data(initialDockedPlanet);
  const initialMarket = generate_stock_market(INITIAL_COMMANDER, initialPlanetData);

  const [commander, setCommander] = useState<Commander>(getInitialCommander());
  const [currentScreen, setCurrentScreen] = useState<Screen>(Screen.INTRO_ONE);
  const [previousScreen, setPreviousScreen] = useState<Screen>(Screen.INTRO_ONE);
  const [view, setView] = useState<View>(View.DOCKED);
  const [dockedPlanet, setDockedPlanet] = useState<GalaxySeed>(initialDockedPlanet);
  const [hyperspacePlanet, setHyperspacePlanet] = useState<GalaxySeed>(initialDockedPlanet);
  const [previewPlanet, setPreviewPlanet] = useState<PlanetPreview | null>(null);
  const [currentPlanetData, setCurrentPlanetData] = useState<PlanetData>(initialPlanetData);
  const [market, setMarket] = useState<StockItem[]>(initialMarket);
  const [message, setMessage] = useState<string>('');
  const [missionText, setMissionText] = useState<string>('');
  const [pendingMissionId, setPendingMissionId] = useState<number>(0);
  const [autoPilot, setAutoPilot] = useState<boolean>(false);
  const [pointerLocked, setPointerLockedState] = useState<boolean>(false);
  const [flightMode, setFlightMode] = useState<FlightMode>('BATTLE');
  const [targetIndex, setTargetIndex] = useState<number | null>(null);
  const [missileArmed, setMissileArmed] = useState<boolean>(false);
  const [dockingPermission, setDockingPermission] = useState<boolean>(false);
  const [breakPatternKind, setBreakPatternKind] = useState<'LAUNCH' | 'DOCK' | 'HYPERSPACE' | 'GALACTIC'>('LAUNCH');
  const [invincible, setInvincible] = useState<boolean>(false);
  const [ecmActive, setEcmActive] = useState<number>(0);
  const [condition, setCondition] = useState<Condition>(Condition.DOCKED);
  const [canDriveJump, setCanDriveJump] = useState<boolean>(false);
  const canDriveJumpRef = useRef<boolean>(false);
  const [stationNearby, setStationNearby] = useState<boolean>(false);
  const stationNearbyRef = useRef<boolean>(false);
  const [witchspace, setWitchspace] = useState<boolean>(false);
  const witchspaceRef = useRef<boolean>(false);
  const [witchspaceWarningOpen, setWitchspaceWarningOpen] = useState<boolean>(false);
  const witchspaceWarningOpenRef = useRef<boolean>(false);
  const [cloaked, setCloaked] = useState<boolean>(false);
  const cloakedRef = useRef<boolean>(false);
  const [hyperReady, setHyperReady] = useState<boolean>(false);
  const hyperReadyRef = useRef<boolean>(false);
  const [hyperCountdown, setHyperCountdown] = useState<number>(0);
  const hyperCountdownRef = useRef<number>(0);
  const [hyperGalactic, setHyperGalactic] = useState<boolean>(false);
  const hyperGalacticRef = useRef<boolean>(false);
  const [hyperTargetName, setHyperTargetName] = useState<string>('');
  const hyperSubTicksRef = useRef<number>(0);
  const hyperTargetPlanetRef = useRef<GalaxySeed>(initialDockedPlanet);
  const completeHyperspaceRef = useRef<(targetPlanet: GalaxySeed) => void>(() => {});
  const completeGalacticHyperspaceRef = useRef<(ignoreDrive: boolean) => void>(() => {});
  const [chartResetCounter, setChartResetCounter] = useState<number>(0);
  const [settings, setSettings] = useState<GameSettings>(() => loadSettingsFromStorage());
  const [controls, setControls] = useState<ControlsConfig>(() => loadControlsFromStorage());

  const updateSettings = useCallback((partial: Partial<GameSettings>) => {
    setSettings(prev => {
      const next = { ...prev, ...partial };
      saveSettingsToStorage(next);
      return next;
    });
  }, []);

  const setControlProfile = useCallback((profile: ControlProfileId) => {
    setControls(prev => {
      const next: ControlsConfig = { ...prev, activeProfile: profile };
      saveControlsToStorage(next);
      return next;
    });
  }, []);

  const setControlBinding = useCallback((action: ControlAction, binding: string) => {
    setControls(prev => {
      const pid = prev.activeProfile;
      const next: ControlsConfig = {
        ...prev,
        profiles: {
          ...prev.profiles,
          [pid]: {
            ...prev.profiles[pid],
            [action]: binding,
          },
        },
      };
      saveControlsToStorage(next);
      return next;
    });
  }, []);

  const resetControlProfile = useCallback((profile?: ControlProfileId) => {
    setControls(prev => {
      const pid = profile ?? prev.activeProfile;
      const next: ControlsConfig = {
        ...prev,
        profiles: {
          ...prev.profiles,
          [pid]: { ...DEFAULT_PROFILES[pid] },
        },
      };
      saveControlsToStorage(next);
      return next;
    });
  }, []);

  const activeBindings = controls.profiles[controls.activeProfile];

  const setGalacticHeatMap = useCallback((value: boolean) => updateSettings({ galacticHeatMap: value }), [updateSettings]);
  const setHeatMapInfo = useCallback((value: number) => updateSettings({ heatMapInfo: value }), [updateSettings]);
  const setShowJumpHistory = useCallback((value: boolean) => updateSettings({ showJumpHistory: value }), [updateSettings]);
  const { galacticHeatMap, heatMapInfo, showJumpHistory, bgmVolume, sfxVolume } = settings;

  useEffect(() => {
    soundManager.setBgmVolume(bgmVolume);
  }, [bgmVolume]);

  useEffect(() => {
    soundManager.setSfxVolume(sfxVolume);
  }, [sfxVolume]);

  const [flightState, setFlightState] = useState<FlightState>(INITIAL_FLIGHT_STATE);
  const [introShipId, setIntroShipId] = useState<number>(ShipType.COBRA3);

  const introStateRef = useRef({
    shipId: ShipType.MISSILE,
    direction: -100,
    shipBump: 1,
    showTime: 0,
    z: 4500,
  });

  const universeRef = useRef<UniverseObject[]>([]);
  const starsRef = useRef<Star[]>(create_new_stars(false));
  const skyRotMatRef = useRef<Matrix3>(createIdentityMatrix());
  const warpPulseRef = useRef<boolean>(false);
  const headAimRef = useRef<HeadAimState>({ yaw: 0, pitch: 0, locked: false });
  const laserFlashRef = useRef<LaserFlashState>({
    activeUntil: 0,
    color: '#ff3333',
    screen: Screen.FRONT_VIEW,
    jitterX: 0,
    jitterY: 0,
  });
  const heldControlsRef = useRef<Set<ControlAction>>(new Set());

  // Mutable refs for smooth, non-restarting game loop
  const commanderRef = useRef(commander);
  const marketRef = useRef(market);
  const flightStateRef = useRef(flightState);
  const flightModeRef = useRef(flightMode);
  const currentScreenRef = useRef(currentScreen);
  const viewRef = useRef(view);
  const autoPilotRef = useRef(autoPilot);
  const targetIndexRef = useRef(targetIndex);
  const missileArmedRef = useRef(missileArmed);
  const invincibleRef = useRef(invincible);
  const ecmActiveRef = useRef(ecmActive);
  const settingsRef = useRef(settings);
  const controlsRef = useRef(controls);
  const currentPlanetDataRef = useRef(currentPlanetData);
  const dockedPlanetRef = useRef(dockedPlanet);
  const lastLaserFireRef = useRef<number>(0);
  const lastShieldWarnRef = useRef<number>(0);
  const messageTimeoutRef = useRef<number>(0);
  const killPopupsRef = useRef<KillPopup[]>([]);
  const killPopupSeqRef = useRef<number>(1);

  useEffect(() => { commanderRef.current = commander; }, [commander]);
  useEffect(() => { marketRef.current = market; }, [market]);
  useEffect(() => { flightStateRef.current = flightState; }, [flightState]);
  useEffect(() => { flightModeRef.current = flightMode; }, [flightMode]);
  useEffect(() => { currentScreenRef.current = currentScreen; }, [currentScreen]);
  useEffect(() => { viewRef.current = view; }, [view]);
  useEffect(() => { autoPilotRef.current = autoPilot; }, [autoPilot]);
  useEffect(() => { targetIndexRef.current = targetIndex; }, [targetIndex]);
  useEffect(() => { missileArmedRef.current = missileArmed; }, [missileArmed]);
  useEffect(() => { invincibleRef.current = invincible; }, [invincible]);
  useEffect(() => { ecmActiveRef.current = ecmActive; }, [ecmActive]);
  useEffect(() => { settingsRef.current = settings; }, [settings]);
  useEffect(() => { controlsRef.current = controls; }, [controls]);
  useEffect(() => { currentPlanetDataRef.current = currentPlanetData; }, [currentPlanetData]);
  useEffect(() => { dockedPlanetRef.current = dockedPlanet; }, [dockedPlanet]);

  const gameLoopRef = useRef<number>(0);
  const lastTickRef = useRef<number>(0);
  const mcountRef = useRef<number>(0);

  const updateWitchspace = useCallback((active: boolean) => {
    witchspaceRef.current = active;
    setWitchspace(active);
  }, []);

  const clearCloak = useCallback(() => {
    if (cloakedRef.current) {
      cloakedRef.current = false;
      setCloaked(false);
    }
  }, []);

  const clearHyperCountdown = useCallback(() => {
    hyperSubTicksRef.current = 0;
    if (hyperReadyRef.current) {
      hyperReadyRef.current = false;
      setHyperReady(false);
    }
    if (hyperCountdownRef.current !== 0) {
      hyperCountdownRef.current = 0;
      setHyperCountdown(0);
    }
    if (hyperGalacticRef.current) {
      hyperGalacticRef.current = false;
      setHyperGalactic(false);
    }
    setHyperTargetName('');
  }, []);

  const dismissWitchspaceWarning = useCallback((dontShowAgain: boolean = false) => {
    if (dontShowAgain) {
      updateSettings({ hideWitchspaceWarning: true });
    }
    witchspaceWarningOpenRef.current = false;
    setWitchspaceWarningOpen(false);
    lastTickRef.current = 0;
  }, [updateSettings]);

  const syncCanDriveJump = useCallback((nextAutoPilot: boolean = autoPilotRef.current) => {
    const inFlight = viewRef.current === View.FLIGHT;
    const next =
      inFlight &&
      evaluate_jump_warp(universeRef.current, nextAutoPilot, witchspaceRef.current).allowed;
    if (canDriveJumpRef.current !== next) {
      canDriveJumpRef.current = next;
      setCanDriveJump(next);
    }
    const nextStationNearby =
      inFlight &&
      universeRef.current.some(
        u =>
          (u.type === ShipType.CORIOLIS || u.type === ShipType.DODEC) &&
          !(u.flags & FLG_DEAD) &&
          u.distance <= STATION_PROXIMITY_RANGE
      );
    if (stationNearbyRef.current !== nextStationNearby) {
      stationNearbyRef.current = nextStationNearby;
      setStationNearby(nextStationNearby);
    }
    return next;
  }, []);

  const showTimedMessage = useCallback((msg: string, durationMs = 2600) => {
    const formatted = formatHudMessage(msg);
    setMessage(formatted);
    if (messageTimeoutRef.current) window.clearTimeout(messageTimeoutRef.current);
    if (formatted) {
      messageTimeoutRef.current = window.setTimeout(() => {
        setMessage(curr => (curr === formatted ? '' : curr));
      }, durationMs);
    }
  }, []);

  // Sound Init (capture phase so audio unlocks before UI handlers)
  useEffect(() => {
    const enableAudio = () => soundManager.enable();
    window.addEventListener('pointerdown', enableAudio, { capture: true });
    window.addEventListener('keydown', enableAudio, { capture: true });
    window.addEventListener('touchstart', enableAudio, { capture: true });
    window.addEventListener('click', enableAudio, { capture: true });
    return () => {
      window.removeEventListener('pointerdown', enableAudio, { capture: true });
      window.removeEventListener('keydown', enableAudio, { capture: true });
      window.removeEventListener('touchstart', enableAudio, { capture: true });
      window.removeEventListener('click', enableAudio, { capture: true });
    };
  }, []);

  const updatePlanetData = useCallback((planet: GalaxySeed, cmdr: Commander) => {
    const pData = generate_planet_data(planet);
    setCurrentPlanetData(pData);
    currentPlanetDataRef.current = pData;
    setMarket(generate_stock_market(cmdr, pData));
  }, []);

  const checkMissions = useCallback((cmdr: Commander, planet: GalaxySeed) => {
    const mission = checkMissionBrief(cmdr, planet);
    if (mission) {
      setMissionText(mission.text);
      setPendingMissionId(mission.missionId);
      setScreen(Screen.MISSION);
      return true;
    }
    return false;
  }, []);

  const startBreakPattern = useCallback((kind: 'LAUNCH' | 'DOCK' | 'HYPERSPACE' | 'GALACTIC', onComplete: () => void) => {
    setBreakPatternKind(kind);
    setCurrentScreen(Screen.BREAK_PATTERN);
    const durationMs = kind === 'GALACTIC' ? 2400 : 1800;
    setTimeout(onComplete, durationMs);
  }, []);

  const dock = useCallback(() => {
    soundManager.play(Snd.DOCK);
    clearCloak();
    clearHyperCountdown();
    setAutoPilot(false);
    setDockingPermission(false);
    soundManager.stopMusic();
    heldControlsRef.current.clear();
    headAimRef.current = { yaw: 0, pitch: 0, locked: false };
    safeExitPointerLock();

    startBreakPattern('DOCK', () => {
      updateWitchspace(false);
      witchspaceWarningOpenRef.current = false;
      setWitchspaceWarningOpen(false);
      setView(View.DOCKED);
      viewRef.current = View.DOCKED;
      setCurrentScreen(Screen.CMDR_STATUS);
      setFlightState(INITIAL_FLIGHT_STATE);
      flightStateRef.current = INITIAL_FLIGHT_STATE;
      setFlightMode('BATTLE');
      const curCmdr = commanderRef.current;
      let nextCmdr = curCmdr;
      if (curCmdr.mission === 1) {
        const clueHere = mission_planet_desc(
          dockedPlanet,
          curCmdr.galaxy,
          curCmdr.galaxyNumber,
          true,
          dockedPlanet,
          curCmdr.mission,
          curCmdr.unlockedIntel
        );
        if (clueHere) {
          const existing = curCmdr.unlockedIntel ?? [];
          const already = existing.some(
            e => e.galaxy === curCmdr.galaxyNumber && e.d === dockedPlanet.d && e.b === dockedPlanet.b
          );
          if (!already) {
            nextCmdr = {
              ...curCmdr,
              unlockedIntel: [...existing, { galaxy: curCmdr.galaxyNumber, d: dockedPlanet.d, b: dockedPlanet.b }],
            };
            commanderRef.current = nextCmdr;
            setCommander(nextCmdr);
          }
        }
      }

      checkMissions(nextCmdr, dockedPlanet);
      setEcmActive(0);
      setTargetIndex(null);
      targetIndexRef.current = null;
      setMissileArmed(false);
      missileArmedRef.current = false;
      setCondition(Condition.DOCKED);
      syncCanDriveJump(false);
    });
  }, [dockedPlanet, checkMissions, startBreakPattern, syncCanDriveJump, updateWitchspace, clearCloak, clearHyperCountdown]);

  const handleCombatKillCredit = useCallback((_idx: number, obj: UniverseObject) => {
    const curCmdr = commanderRef.current;
    const prevScore = curCmdr.score;
    const deltaScore = calculateKillScoreAward(
      obj.type,
      settingsRef.current.combatKillScore,
      settingsRef.current.debrisKillScore
    );
    const nextScore = prevScore + deltaScore;
    const isConstrictor = obj.type === ShipType.CONSTRICTOR;
    const isCougar = obj.type === ShipType.COUGAR;
    const salvagedCloak = isCougar && !curCmdr.equipment.includes(Equipment.CLOAKING_DEVICE);
    const nextMission = isConstrictor ? 2 : curCmdr.mission;

    if (deltaScore > 0 || isConstrictor || salvagedCloak) {
      const updatedCmdr: Commander = {
        ...curCmdr,
        score: nextScore,
        mission: nextMission,
        equipment: salvagedCloak
          ? [...curCmdr.equipment, Equipment.CLOAKING_DEVICE]
          : curCmdr.equipment,
      };
      commanderRef.current = updatedCmdr;
      setCommander(updatedCmdr);
    }

    if (deltaScore > 0 && settingsRef.current.showKillScorePopups) {
      const now = performance.now();
      killPopupsRef.current = [
        ...killPopupsRef.current.filter(p => now - p.createdAtMs < 900),
        {
          id: killPopupSeqRef.current++,
          text: `+${deltaScore}`,
          location: { ...obj.location },
          createdAtMs: now,
        },
      ];
    }

    const hitMilestone = deltaScore > 0 && didCrossRankMilestone(prevScore, nextScore, RANK_MILESTONE_STEP);
    const prevRank = getCommanderRating(prevScore);
    const nextRank = getCommanderRating(nextScore);
    const rankedUp = deltaScore > 0 && nextRank !== prevRank;

    if (salvagedCloak) {
      soundManager.play(Snd.BEEP);
      showTimedMessage(
        hitMilestone
          ? 'RIGHT ON COMMANDER!\nCLOAKING DEVICE SALVAGED! [K]'
          : 'CLOAKING DEVICE SALVAGED!\nPRESS [K] TO TOGGLE',
        3600
      );
    } else if (isConstrictor && hitMilestone) {
      soundManager.play(Snd.BEEP);
      showTimedMessage('RIGHT ON COMMANDER!\nCONSTRICTOR DESTROYED', 3200);
    } else if (isConstrictor) {
      soundManager.play(Snd.BEEP);
      showTimedMessage('CONSTRICTOR DESTROYED!', 3000);
    } else if (hitMilestone) {
      soundManager.play(Snd.BEEP);
      showTimedMessage(rankedUp ? `RIGHT ON COMMANDER!\nRANK: ${nextRank.toUpperCase()}` : 'RIGHT ON COMMANDER!', 2800);
    } else if (rankedUp) {
      soundManager.play(Snd.BEEP);
      showTimedMessage(`RANK UP: ${nextRank.toUpperCase()}`, 2200);
    }
  }, [showTimedMessage]);

  const triggerGameOver = useCallback(() => {
    clearCloak();
    clearHyperCountdown();
    updateWitchspace(false);
    witchspaceWarningOpenRef.current = false;
    setWitchspaceWarningOpen(false);
    setCurrentScreen(Screen.GAME_OVER);
    setView(View.DOCKED);
    soundManager.play(Snd.GAMEOVER);
    soundManager.stopMusic();
    heldControlsRef.current.clear();
    headAimRef.current = { yaw: 0, pitch: 0, locked: false };
    safeExitPointerLock();

    universeRef.current = [];
    const rotmat = create_init_matrix();

    // Dead Cobra + tumbling cargo debris in +Z forward view
    const deadShip = create_universe_object(ShipType.COBRA3, 0, 0, 420, rotmat);
    deadShip.flags |= FLG_DEAD | FLG_EXPLOSION;
    deadShip.exp_delta = 18;
    deadShip.exp_seed = randint();
    deadShip.rotz = ((rand255() * 2) & 255) - 128;
    deadShip.rotx = ((rand255() * 2) & 255) - 128;
    universeRef.current.push(deadShip);

    for (let i = 0; i < 6; i++) {
      const type = rand255() & 1 ? ShipType.CARGO : ShipType.ALLOY;
      const debris = create_universe_object(
        type,
        (rand255() & 127) - 64,
        (rand255() & 127) - 64,
        360 + (rand255() & 127),
        rotmat
      );
      debris.rotz = ((rand255() * 2) & 255) - 128;
      debris.rotx = ((rand255() * 2) & 255) - 128;
      debris.velocity = (rand255() & 7) + 2;
      universeRef.current.push(debris);
    }
  }, [clearCloak, clearHyperCountdown, updateWitchspace]);

  const getActiveViewLaser = useCallback((screen: Screen, cmdr: Commander): LaserType => {
    switch (screen) {
      case Screen.FRONT_VIEW: return cmdr.frontLaser;
      case Screen.REAR_VIEW: return cmdr.rearLaser;
      case Screen.LEFT_VIEW: return cmdr.leftLaser;
      case Screen.RIGHT_VIEW: return cmdr.rightLaser;
      default: return LaserType.NONE;
    }
  }, []);

  const fireLaser = useCallback(() => {
    if (viewRef.current !== View.FLIGHT || autoPilotRef.current) return;
    const screen = currentScreenRef.current;
    if (
      screen !== Screen.FRONT_VIEW &&
      screen !== Screen.REAR_VIEW &&
      screen !== Screen.LEFT_VIEW &&
      screen !== Screen.RIGHT_VIEW
    ) {
      return;
    }

    const now = performance.now();
    const laserType = getActiveViewLaser(screen, commanderRef.current);
    if (laserType === LaserType.NONE) {
      showTimedMessage('NO LASER FITTED', 1200);
      return;
    }

    const cooldown = laserType === LaserType.BEAM || laserType === LaserType.MILITARY ? 120 : 210;
    if (now - lastLaserFireRef.current < cooldown) return;
    if (flightStateRef.current.laserTemp >= LASER_OVERHEAT_TEMP) {
      showTimedMessage('LASER OVERHEATED', 1000);
      return;
    }

    lastLaserFireRef.current = now;

    const beamColor =
      laserType === LaserType.MILITARY ? '#ff55ff' :
      laserType === LaserType.BEAM ? '#44ffff' :
      laserType === LaserType.MINING ? '#ffaa22' :
      '#ff3333';

    laserFlashRef.current = {
      activeUntil: now + 115,
      color: beamColor,
      screen,
      jitterX: (Math.random() - 0.5) * 4,
      jitterY: (Math.random() - 0.5) * 4,
    };

    const nextTemp = Math.min(flightStateRef.current.laserTemp + 8, 255);
    const nextEnergy = Math.max(flightStateRef.current.energy - 1, 0);
    flightStateRef.current = { ...flightStateRef.current, laserTemp: nextTemp, energy: nextEnergy };
    setFlightState(flightStateRef.current);

    soundManager.play(Snd.PULSE);

    const hitboxScale = settingsRef.current.classicHitbox
      ? HITBOX_SCALE_CLASSIC
      : HITBOX_SCALE_GENEROUS;
    const hitIndex = check_target(universeRef.current, laserType, screen, hitboxScale);
    if (hitIndex !== -1) {
      const target = universeRef.current[hitIndex];
      const baseDamage =
        laserType === LaserType.MILITARY ? 23 :
        laserType === LaserType.BEAM ? 18 :
        laserType === LaserType.MINING ? 28 :
        15;

      const { damage, blockedByConstrictorShield } = evaluateLaserDamage(target.type, laserType, baseDamage);

      soundManager.play(Snd.HIT_ENEMY);

      if (blockedByConstrictorShield) {
        if (now - lastShieldWarnRef.current >= 2500) {
          lastShieldWarnRef.current = now;
          showTimedMessage('SHIELDS IMPERVIOUS\nNEED MILITARY LASER', 2200);
        }
        make_angry(target);
        return;
      }

      if (damage > 0) {
        target.energy -= damage;
      }

      if (target.energy <= 0) {
        explode_object(hitIndex, universeRef.current, handleCombatKillCredit);
      } else {
        make_angry(target);
      }
    }
  }, [getActiveViewLaser, showTimedMessage, handleCombatKillCredit]);

  const unarmMissile = useCallback(() => {
    const wasArmed = missileArmedRef.current;
    const hadTarget = targetIndexRef.current !== null;
    setTargetIndex(null);
    targetIndexRef.current = null;
    setMissileArmed(false);
    missileArmedRef.current = false;
    if (wasArmed) {
      showTimedMessage('MISSILE UNARMED', 1500);
      soundManager.play(Snd.BOOP);
    } else if (hadTarget) {
      showTimedMessage('TARGET CLEARED', 1200);
      soundManager.play(Snd.BOOP);
    }
  }, [showTimedMessage]);

  const toggleFlightMode = useCallback(() => {
    if (viewRef.current !== View.FLIGHT) return;
    setFlightMode(prev => {
      const next: FlightMode = prev === 'BATTLE' ? 'LANDING' : 'BATTLE';
      flightModeRef.current = next;
      headAimRef.current.yaw = 0;
      headAimRef.current.pitch = 0;

      if (next === 'LANDING') {
        if (missileArmedRef.current) {
          setTargetIndex(null);
          targetIndexRef.current = null;
          setMissileArmed(false);
          missileArmedRef.current = false;
          soundManager.play(Snd.BOOP);
          showTimedMessage('LANDING MODE - DISARMED', 1800);
        } else {
          soundManager.play(Snd.BEEP);
          showTimedMessage('LANDING MODE', 1500);
        }
      } else {
        soundManager.play(Snd.BEEP);
        showTimedMessage('BATTLE MODE', 1500);
      }
      return next;
    });
  }, [showTimedMessage]);

  const stepIntroShip = useCallback((delta: 1 | -1) => {
    if (currentScreenRef.current !== Screen.INTRO_TWO) return;
    const istate = introStateRef.current;
    istate.shipBump = delta;
    if (istate.direction < 0) {
      istate.direction = -istate.direction; // Send current ship away quickly
    }
  }, []);

  const addHeadLook = useCallback((dx: number, dy: number) => {
    if (viewRef.current !== View.FLIGHT) return;
    const sensitivity = flightModeRef.current === 'LANDING' ? 0.0032 : 0.0028;
    const maxYaw = flightModeRef.current === 'LANDING' ? 1.05 : 0.62;
    const maxPitch = flightModeRef.current === 'LANDING' ? 0.72 : 0.44;

    headAimRef.current.yaw = Math.max(-maxYaw, Math.min(maxYaw, headAimRef.current.yaw + dx * sensitivity));
    headAimRef.current.pitch = Math.max(-maxPitch, Math.min(maxPitch, headAimRef.current.pitch - dy * sensitivity));
  }, []);

  const setPointerLocked = useCallback((locked: boolean) => {
    headAimRef.current.locked = locked;
    setPointerLockedState(locked);
    if (!locked) {
      headAimRef.current.yaw = 0;
      headAimRef.current.pitch = 0;
    }
  }, []);

  // --- Main Game Loop (20Hz Physics + 3D Intros & Flight) ---
  useEffect(() => {
    let isDisposed = false;

    const updateGame = (time: number) => {
      gameLoopRef.current = 0;
      if (isDisposed || document.hidden) {
        lastTickRef.current = 0;
        return;
      }
      if (!lastTickRef.current) lastTickRef.current = time;
      const delta = time - lastTickRef.current;

      if (delta >= GAME_TICK) {
        lastTickRef.current = time;

        if (witchspaceWarningOpenRef.current) {
          gameLoopRef.current = requestAnimationFrame(updateGame);
          return;
        }

        const screen = currentScreenRef.current;
        const curView = viewRef.current;

        // --- INTRO 1: Authentic rolling Cobra Mk III approaching from z = 4500 -> 384 ---
        if (screen === Screen.INTRO_ONE) {
          if (universeRef.current.length === 0 || universeRef.current[0].type !== ShipType.COBRA3) {
            const rotmat = create_init_matrix();
            const cobra = create_universe_object(ShipType.COBRA3, 0, 0, 4500, rotmat);
            cobra.rotx = -127;
            cobra.rotz = -127;
            universeRef.current = [cobra];
          }

          const cobra = universeRef.current[0];
          cobra.location.z = Math.max(384, cobra.location.z - 100);

          const introFlight: FlightState = { ...INITIAL_FLIGHT_STATE, speed: 0, roll: 1, climb: 0 };
          update_universe(universeRef.current, introFlight);
          update_starfield(starsRef.current, { ...INITIAL_FLIGHT_STATE, speed: 4, roll: 1, climb: 0 }, screen, false);
          rotate_vec_3d(skyRotMatRef.current[0], 1 / 256, 0, 0);
          rotate_vec_3d(skyRotMatRef.current[1], 1 / 256, 0, 0);
          rotate_vec_3d(skyRotMatRef.current[2], 1 / 256, 0, 0);
          tidy_matrix(skyRotMatRef.current);
        }

        // --- INTRO 2: Authentic Ship Parade ("Press Fire or Space, Commander.") ---
        else if (screen === Screen.INTRO_TWO) {
          const istate = introStateRef.current;
          istate.showTime++;

          if (istate.showTime >= 140 && istate.direction < 0) {
            istate.direction = -istate.direction;
          }

          let ship = universeRef.current[0];
          if (!ship || ship.type !== istate.shipId) {
            const rotmat = create_init_matrix();
            ship = create_universe_object(istate.shipId, 0, 0, istate.z, rotmat);
            ship.rotx = -127;
            ship.rotz = -127;
            universeRef.current = [ship];
          }

          ship.location.z += istate.direction;
          const minZ = MIN_DIST[istate.shipId] || 384;
          if (ship.location.z < minZ) ship.location.z = minZ;

          if (ship.location.z > 4500) {
            do {
              istate.shipId += istate.shipBump;
              if (istate.shipId > 33) istate.shipId = 1;
              if (istate.shipId < 1) istate.shipId = 33;
            } while ((MIN_DIST[istate.shipId] || 0) === 0);

            istate.z = 4500;
            istate.direction = -100;
            istate.shipBump = 1;
            istate.showTime = 0;
            setIntroShipId(istate.shipId);

            const rotmat = create_init_matrix();
            const nextShip = create_universe_object(istate.shipId, 0, 0, 4500, rotmat);
            nextShip.rotx = -127;
            nextShip.rotz = -127;
            universeRef.current = [nextShip];
          }

          update_universe(universeRef.current, { ...INITIAL_FLIGHT_STATE, speed: 0, roll: 0, climb: 0 });
          update_starfield(starsRef.current, { ...INITIAL_FLIGHT_STATE, speed: 6, roll: 0, climb: 0 }, screen, false);
        }

        // --- FLIGHT LOOP / GAME OVER ---
        else if (curView === View.FLIGHT || screen === Screen.GAME_OVER) {
          const prevF = flightStateRef.current;
          let { speed, roll, climb, frontShield, aftShield, energy, altitude, cabinTemp, laserTemp } = prevF;
          let yaw = 0;
          let strafeX = 0;
          let strafeY = 0;

          if (screen === Screen.GAME_OVER) {
            const goFlight: FlightState = { ...INITIAL_FLIGHT_STATE, speed: 4, roll: 2, climb: 0 };
            update_universe(universeRef.current, goFlight);
            update_starfield(starsRef.current, goFlight, screen, false);
            rotate_vec_3d(skyRotMatRef.current[0], 2 / 256, 0, 0);
            rotate_vec_3d(skyRotMatRef.current[1], 2 / 256, 0, 0);
            rotate_vec_3d(skyRotMatRef.current[2], 2 / 256, 0, 0);
            tidy_matrix(skyRotMatRef.current);

            universeRef.current.forEach(obj => {
              if ((obj.flags & FLG_EXPLOSION) && !(obj.flags & FLG_REMOVE)) {
                obj.exp_delta += 4;
                if (obj.exp_delta > 251) obj.flags |= FLG_REMOVE;
              }
            });
            universeRef.current = universeRef.current.filter(o => !(o.flags & FLG_REMOVE));

            gameLoopRef.current = requestAnimationFrame(updateGame);
            return;
          }

          // 0. Auto-Pilot vs Manual Flight Input
          if (autoPilotRef.current) {
            const dummyRot = create_init_matrix();
            dummyRot[0] = { x: 1, y: 0, z: 0 };
            dummyRot[1] = { x: 0, y: 1, z: 0 };
            dummyRot[2] = { x: 0, y: 0, z: 1 };
            const dummyShip = create_universe_object(ShipType.PLAYER, 0, 0, 0, dummyRot);
            dummyShip.velocity = speed;
            auto_pilot_ship(dummyShip, universeRef.current);

            const maxAutoSpeed = 28;
            speed = Math.min(dummyShip.velocity, maxAutoSpeed);
            if (dummyShip.acceleration > 0) speed = Math.min(speed + 1, maxAutoSpeed);
            if (dummyShip.acceleration < 0) speed = Math.max(speed - 1, 1);

            if (dummyShip.rotx === 0) climb = 0;
            else if (dummyShip.rotx < 0) climb = Math.min(climb + 1, MAX_CLIMB);
            else if (dummyShip.rotx > 0) climb = Math.max(climb - 1, -MAX_CLIMB);

            if (dummyShip.rotz === 127) roll = -STATION_MATCH_ROLL;
            else if (dummyShip.rotz === 0) roll = 0;
            else if (dummyShip.rotz > 0) roll = Math.min(roll + 1, MAX_ROLL);
            else if (dummyShip.rotz < 0) roll = Math.max(roll - 1, -MAX_ROLL);

            if (dummyShip.flags & FLG_REMOVE) {
              dock();
              gameLoopRef.current = requestAnimationFrame(updateGame);
              return;
            }
          } else {
            const held = heldControlsRef.current;
            const mode = flightModeRef.current;
            const profile = controlsRef.current.activeProfile;
            const head = headAimRef.current;

            // Continuous Throttle
            if (held.has('throttleUp')) speed = Math.min(MAX_SPEED, speed + 1);
            if (held.has('throttleDown')) speed = Math.max(0, speed - 1);

            // Continuous Roll (Landing mode matches exact Coriolis/Dodec rotation speed!)
            const wantRollLeft = held.has('rollLeft');
            const wantRollRight = held.has('rollRight');
            if (wantRollLeft && !wantRollRight) {
              if (mode === 'LANDING') {
                roll = STATION_MATCH_ROLL;
              } else {
                roll = Math.min(MAX_ROLL, roll + 3);
              }
            } else if (wantRollRight && !wantRollLeft) {
              if (mode === 'LANDING') {
                roll = -STATION_MATCH_ROLL;
              } else {
                roll = Math.max(-MAX_ROLL, roll - 3);
              }
            } else {
              if (mode === 'LANDING' || profile !== 'CLASSIC') {
                // Fast clean roll damping
                if (Math.abs(roll) <= 3.5) roll = 0;
                else roll -= Math.sign(roll) * 3.5;
              } else if (roll !== 0) {
                roll -= Math.sign(roll);
              }
            }

            // Continuous Pitch & Ship Alignment toward Head Reticle
            // (Full speed in BATTLE; gentle/lessened steering in LANDING for fine docking alignment)
            const wantPitchUp = held.has('pitchUp');
            const wantPitchDown = held.has('pitchDown');
            const steerMaxClimb = mode === 'LANDING' ? 2.6 : MAX_CLIMB;
            const steerMaxYaw = mode === 'LANDING' ? 2.2 : MAX_YAW;
            const steerGain = mode === 'LANDING' ? 0.45 : 1.0;

            if (wantPitchUp && !wantPitchDown) {
              climb = Math.min(MAX_CLIMB, climb + 2);
            } else if (wantPitchDown && !wantPitchUp) {
              climb = Math.max(-MAX_CLIMB, climb - 2);
            } else if (Math.abs(head.pitch) > 0.004) {
              // Positive head.pitch = looking UP => ship pitches nose UP => positive climb (universe rotates down)
              const desiredClimb = head.pitch * 256 * steerGain;
              const clampedClimb = Math.max(-steerMaxClimb, Math.min(steerMaxClimb, desiredClimb));
              climb = clampedClimb;
              // Subtract the exact angle the ship rotated from head.pitch so gaze stays on target
              head.pitch -= clampedClimb / 256;
              if (Math.abs(head.pitch) < 0.004) head.pitch = 0;
            } else {
              if (mode === 'LANDING' || profile !== 'CLASSIC') {
                if (Math.abs(climb) <= 2) climb = 0;
                else climb -= Math.sign(climb) * 2;
              } else if (climb !== 0) {
                climb -= Math.sign(climb);
              }
            }

            // Yaw alignment toward Head Reticle (capped by MAX_YAW in BATTLE, gentle cap in LANDING)
            if (Math.abs(head.yaw) > 0.004) {
              const desiredYaw = head.yaw * 256 * steerGain;
              const clampedYaw = Math.max(-steerMaxYaw, Math.min(steerMaxYaw, desiredYaw));
              yaw = clampedYaw;
              head.yaw -= clampedYaw / 256;
              if (Math.abs(head.yaw) < 0.004) head.yaw = 0;
            }

            // Strafe Thrusters (for STRAFE profile or any profile with strafe bindings)
            const strafeMag = mode === 'LANDING' ? 6 : 11;
            if (held.has('strafeLeft')) strafeX -= strafeMag;
            if (held.has('strafeRight')) strafeX += strafeMag;
            if (held.has('strafeUp')) strafeY += strafeMag;
            if (held.has('strafeDown')) strafeY -= strafeMag;

            // Continuous held laser fire
            if (held.has('fireLaser')) {
              fireLaser();
              laserTemp = flightStateRef.current.laserTemp;
              energy = flightStateRef.current.energy;
            }

            // Continuous held Drive Jump (J) while unlocked
            if (held.has('jumpWarp')) {
              const stepStatus = jump_warp(universeRef.current, autoPilotRef.current, witchspaceRef.current);
              if (stepStatus.allowed) {
                mcountRef.current &= 63;
                set_warp_stars(true);
                warpPulseRef.current = true;
                soundManager.play(Snd.BEEP);
              } else {
                if (stepStatus.reason) {
                  showTimedMessage(stepStatus.reason, 1500);
                  soundManager.play(Snd.BOOP);
                }
                held.delete('jumpWarp');
              }
            }
          }

          const stepFlight: FlightState = {
            ...prevF,
            speed,
            roll,
            climb,
            yaw,
            strafeX,
            strafeY,
            frontShield,
            aftShield,
            energy,
            altitude,
            cabinTemp,
            laserTemp,
          };

          // 1. Update 3D Universe, Celestial Sky Orientation & Starfield
          update_universe(universeRef.current, stepFlight);
          update_starfield(starsRef.current, stepFlight, screen, witchspaceRef.current);
          if (roll !== 0 || climb !== 0 || yaw !== 0) {
            const skyAlpha = roll / 256;
            const skyBeta = climb / 256;
            const skyGamma = yaw / 256;
            rotate_vec_3d(skyRotMatRef.current[0], skyAlpha, skyBeta, skyGamma);
            rotate_vec_3d(skyRotMatRef.current[1], skyAlpha, skyBeta, skyGamma);
            rotate_vec_3d(skyRotMatRef.current[2], skyAlpha, skyBeta, skyGamma);
            tidy_matrix(skyRotMatRef.current);
          }

          // Spawn station automatically if approaching planet after hyperspace (never in Witchspace)
          const hasStation = universeRef.current.some(
            u => (u.type === ShipType.CORIOLIS || u.type === ShipType.DODEC) && !(u.flags & FLG_DEAD)
          );
          const planet = witchspaceRef.current
            ? undefined
            : universeRef.current.find(u => u.type === ShipType.PLANET);
          if (planet && !hasStation && planet.distance < 65792) {
            const vec = unit_vector({
              x: (randint() & 32767) - 16384,
              y: (randint() & 32767) - 16384,
              z: (randint() & 32767) + 1000,
            });
            const sx = planet.location.x - vec.x * 63000;
            const sy = planet.location.y - vec.y * 63000;
            const sz = planet.location.z - vec.z * 63000;
            const smat: Matrix3 = [
              { x: 1, y: 0, z: 0 },
              { x: vec.x, y: vec.z, z: -vec.y },
              { x: vec.x, y: vec.y, z: vec.z },
            ];
            tidy_matrix(smat);
            const stType = currentPlanetDataRef.current.techlevel >= 10 ? ShipType.DODEC : ShipType.CORIOLIS;
            const st = create_universe_object(stType, sx, sy, sz, smat);
            st.rotz = -127;
            universeRef.current.push(st);
            const stIdx = universeRef.current.length - 1;
            const canAutoTrack =
              !has_active_hostiles(universeRef.current) && !missileArmedRef.current;
            if (canAutoTrack) {
              setTargetIndex(stIdx);
              targetIndexRef.current = stIdx;
              showTimedMessage('STATION DETECTED\nAUTO-TRACKING', 3200);
            } else {
              showTimedMessage('STATION DETECTED\nCOMPASS LOCKED', 2800);
            }
          }

          // Update Altitude from Planet
          altitude = 255;
          if (planet) {
            const px = Math.abs(planet.location.x);
            const py = Math.abs(planet.location.y);
            const pz = Math.abs(planet.location.z);
            if (px < 65535 && py < 65535 && pz < 65535) {
              const dSq = (px / 256) ** 2 + (py / 256) ** 2 + (pz / 256) ** 2;
              if (dSq < 65535) {
                const altVal = dSq - 9472;
                if (altVal < 1) {
                  if (invincibleRef.current) {
                    altitude = 1;
                  } else {
                    altitude = 0;
                    triggerGameOver();
                    gameLoopRef.current = requestAnimationFrame(updateGame);
                    return;
                  }
                } else {
                  altitude = Math.min(255, Math.floor(Math.sqrt(altVal)));
                }
              }
            }
          }

          // Update Cabin Temp from Sun (active whenever approaching the system's Sun)
          cabinTemp = 30;
          const sun = universeRef.current.find(u => u.type === ShipType.SUN);
          if (sun) {
            const sx = Math.abs(sun.location.x);
            const sy = Math.abs(sun.location.y);
            const sz = Math.abs(sun.location.z);
            if (sx < 65535 && sy < 65535 && sz < 65535) {
              const d = ((sx / 256) ** 2 + (sy / 256) ** 2 + (sz / 256) ** 2) / 256;
              if (d <= 256) {
                // Ramps smoothly from 30 (at dist = 65536) to 255 right at the solar surface (dist <= 24576, d <= 36)
                const heat = Math.round(((256 - d) / (256 - 36)) * (255 - 30));
                cabinTemp = Math.min(255, 30 + Math.max(0, heat));
                if (cabinTemp >= 255) {
                  if (!invincibleRef.current) {
                    triggerGameOver();
                    gameLoopRef.current = requestAnimationFrame(updateGame);
                    return;
                  }
                  cabinTemp = 250;
                }
                // Passive solar fuel skimming when very close to the Sun with Fuel Scoops fitted
                if (
                  cabinTemp >= PASSIVE_SUN_SCOOP_MIN_TEMP &&
                  commanderRef.current.equipment.includes(Equipment.FUEL_SCOOPS) &&
                  commanderRef.current.fuel < MAX_FUEL_LEVEL &&
                  ((mcountRef.current + 1) & 7) === 0
                ) {
                  const nextFuel = Math.min(MAX_FUEL_LEVEL, commanderRef.current.fuel + 1);
                  const updatedCmdr = { ...commanderRef.current, fuel: nextFuel };
                  commanderRef.current = updatedCmdr;
                  setCommander(updatedCmdr);
                  if (nextFuel === MAX_FUEL_LEVEL) {
                    showTimedMessage('FUEL TANK FULL', 1600);
                    soundManager.play(Snd.BEEP);
                  }
                }
              }
            }
          }

          // Update Explosion Expansion
          universeRef.current.forEach(obj => {
            if ((obj.flags & FLG_EXPLOSION) && !(obj.flags & FLG_REMOVE)) {
              obj.exp_delta += 4;
              if (obj.exp_delta > 251) {
                obj.flags |= FLG_REMOVE;
              }
            }
          });

          // 2. AI & Tactics
          mcountRef.current = (mcountRef.current + 1) & 255;
          const mcount = mcountRef.current;

          if (mcount === 0) {
            const planetObj = universeRef.current.find(u => u.type === ShipType.PLANET);
            random_encounter(universeRef.current, false, commanderRef.current, {
              government: currentPlanetDataRef.current.government,
              mission: commanderRef.current.mission,
              galaxyNumber: commanderRef.current.galaxyNumber,
              dockedPlanet: dockedPlanetRef.current,
              witchspace: witchspaceRef.current,
              planetZ: planetObj?.location.z ?? 1,
            });
          }

          // 2.1 Player Cloaking Device energy drain
          if (cloakedRef.current) {
            energy = Math.max(0, energy - CLOAK_ENERGY_DRAIN_PER_TICK);
            if (energy <= CLOAK_MIN_ENERGY) {
              cloakedRef.current = false;
              setCloaked(false);
              showTimedMessage('CLOAK OFFLINE — LOW ENERGY', 1800);
              soundManager.play(Snd.BOOP);
            }
          }

          for (let i = 0; i < universeRef.current.length; i++) {
            if (universeRef.current[i].type === ShipType.MISSILE) {
              missile_tactics(i, universeRef.current, ecmActiveRef.current > 0, {
                onActivateNpcEcm: () => {
                  if (ecmActiveRef.current === 0) {
                    ecmActiveRef.current = 32;
                    setEcmActive(32);
                    showTimedMessage('E.C.M.', 1500);
                    soundManager.play(Snd.ECM);
                  }
                },
                onDestroy: handleCombatKillCredit,
              });
            } else {
              tactics(i, universeRef.current, mcount, commanderRef.current.legalStatus, {
                ecmActive: ecmActiveRef.current > 0,
                playerCloaked: cloakedRef.current,
                onIncomingMissile: () => {
                  showTimedMessage('INCOMING MISSILE', 2000);
                  soundManager.play(Snd.BEEP);
                },
              });
            }
          }

          // 2.2 ECM Timer
          if (ecmActiveRef.current > 0) {
            const nextEcm = ecmActiveRef.current - 1;
            ecmActiveRef.current = nextEcm;
            setEcmActive(nextEcm);
            energy = Math.max(0, energy - 0.5);
          }

          // 2.3 Hyperspace Countdown (space.c:countdown_hyperspace)
          if (hyperReadyRef.current) {
            hyperSubTicksRef.current += 1;
            if (
              should_tick_hyperspace_countdown(
                settingsRef.current.hyperCountdown,
                mcount,
                hyperSubTicksRef.current
              )
            ) {
              hyperSubTicksRef.current = 0;
              const step = step_hyperspace_countdown(hyperCountdownRef.current);
              if (step.complete) {
                const isGal = hyperGalacticRef.current;
                const lockedTarget = hyperTargetPlanetRef.current;
                clearHyperCountdown();
                if (isGal) {
                  completeGalacticHyperspaceRef.current(false);
                } else {
                  completeHyperspaceRef.current(lockedTarget);
                }
                gameLoopRef.current = requestAnimationFrame(updateGame);
                return;
              } else {
                hyperCountdownRef.current = step.nextCountdown;
                setHyperCountdown(step.nextCountdown);
                if (step.nextCountdown <= 3 && step.nextCountdown > 0) {
                  soundManager.play(Snd.BEEP);
                }
              }
            }
          }

          // 3. Cleanup Removed/Far Objects (stations despawn > 57344 per space.c:658)
          const oldUniverse = universeRef.current;
          const oldTargetObj =
            targetIndexRef.current !== null ? oldUniverse[targetIndexRef.current] ?? null : null;
          let targetLost = false;
          const nextUniverse: UniverseObject[] = [];
          const indexMap: number[] = new Array(oldUniverse.length).fill(-1);
          for (let idx = 0; idx < oldUniverse.length; idx++) {
            const obj = oldUniverse[idx];
            if (targetIndexRef.current === idx && (obj.flags & FLG_DEAD)) {
              targetLost = true;
            }

            if (obj.type > 0 && obj.distance > LOCAL_BUBBLE_RADIUS) {
              const res = check_missiles(idx, oldUniverse, targetIndexRef.current);
              if (res.targetLost) targetLost = true;
              continue;
            }

            if (obj.flags & FLG_REMOVE) {
              const res = check_missiles(idx, oldUniverse, targetIndexRef.current);
              if (res.targetLost) targetLost = true;
              // Award bounty only on combat kills (FLG_DEAD), not landed shuttles or scooped cargo
              if (obj.flags & FLG_DEAD) {
                if (obj.type === ShipType.VIPER) {
                  setCommander(prev => {
                    const nextLegal = Math.min(255, prev.legalStatus + LEGAL_FUGITIVE_VIPER_PENALTY);
                    const updated = { ...prev, legalStatus: nextLegal };
                    commanderRef.current = updated;
                    return updated;
                  });
                  showTimedMessage('LEGAL STATUS:\nFUGITIVE', 2600);
                } else {
                  const bounty = SHIP_DATA[obj.type]?.bounty || 0;
                  if (bounty > 0) {
                    setCommander(prev => ({ ...prev, credits: prev.credits + bounty }));
                    showTimedMessage(`BOUNTY: ${(bounty / 10).toFixed(1)} CR`, 2000);
                  }
                }
              }
              continue;
            }
            indexMap[idx] = nextUniverse.length;
            nextUniverse.push(obj);
          }

          // Remap active missile target indices after compaction (prevents target drift)
          for (let i = 0; i < nextUniverse.length; i++) {
            const obj = nextUniverse[i];
            if (obj.type === ShipType.MISSILE && obj.target >= 0 && !(obj.flags & FLG_DEAD)) {
              const mapped = indexMap[obj.target] ?? -1;
              if (mapped === -1) {
                obj.flags |= FLG_DEAD;
              } else {
                obj.target = mapped;
              }
            }
          }
          universeRef.current = nextUniverse;

          if (targetLost) {
            setTargetIndex(null);
            targetIndexRef.current = null;
            setMissileArmed(false);
            missileArmedRef.current = false;
            showTimedMessage('TARGET LOST', 1500);
          } else if (oldTargetObj) {
            const remappedIdx = nextUniverse.indexOf(oldTargetObj);
            if (remappedIdx === -1) {
              setTargetIndex(null);
              targetIndexRef.current = null;
              setMissileArmed(false);
              missileArmedRef.current = false;
            } else if (remappedIdx !== targetIndexRef.current) {
              setTargetIndex(remappedIdx);
              targetIndexRef.current = remappedIdx;
            }
          }

          // 4. Combat, Collisions, Docking & Shield Regeneration
          let damaged = false;
          let newCondition = Condition.GREEN;
          if (energy < 128 || altitude < 64 || cabinTemp > 192) newCondition = Condition.RED;
          else if (altitude < 128 || cabinTemp >= 128) newCondition = Condition.YELLOW;

          for (let i = 0; i < universeRef.current.length; i++) {
            const obj = universeRef.current[i];

            if (obj.flags & (FLG_ANGRY | FLG_HOSTILE)) {
              if (newCondition !== Condition.RED) newCondition = Condition.YELLOW;
              if (obj.flags & FLG_FIRING) newCondition = Condition.RED;
            }

            // Enemy Laser Hits
            if ((obj.flags & FLG_FIRING) && (obj.flags & FLG_DEAD) === 0) {
              const damage = SHIP_DATA[obj.type]?.laserStrength || 0;
              if (damage > 0 && !invincibleRef.current) {
                if (obj.location.z >= 0) {
                  frontShield = Math.max(0, frontShield - damage);
                  if (frontShield === 0) energy = Math.max(0, energy - damage / 2);
                } else {
                  aftShield = Math.max(0, aftShield - damage);
                  if (aftShield === 0) energy = Math.max(0, energy - damage / 2);
                }
                damaged = true;
              }
            }

            // Missile impact on player
            if (obj.type === ShipType.MISSILE && obj.target === -1 && obj.distance < 256 && (obj.flags & FLG_DEAD)) {
              if (!invincibleRef.current) {
                energy -= 100;
                frontShield = 0;
                aftShield = 0;
                damaged = true;
                showTimedMessage('MISSILE HIT', 2000);
              } else {
                showTimedMessage('MISSILE DEFLECTED', 1500);
              }
              soundManager.play(Snd.EXPLODE);
            }

            // Station Docking / Scooping / Ship Collision
            if (
              obj.type > 0 &&
              obj.type !== ShipType.MISSILE &&
              !(obj.flags & FLG_DEAD) &&
              !(obj.flags & FLG_EXPLOSION)
            ) {
              if ((obj.type === ShipType.CORIOLIS || obj.type === ShipType.DODEC) && obj.distance < 200) {
                const forgivingLanding =
                  flightModeRef.current === 'LANDING' &&
                  speed <= FORGIVING_LANDING_MAX_SPEED &&
                  obj.location.z > 0 &&
                  obj.rotmat[2].z < FORGIVING_LANDING_SLOT_DOT_MAX;
                if (is_docking_aligned(obj, autoPilotRef.current) || forgivingLanding) {
                  dock();
                  gameLoopRef.current = requestAnimationFrame(updateGame);
                  return;
                } else {
                  // Bounce gently off station hull & warn
                  speed = Math.max(0, Math.min(speed, 2));
                  obj.location.z += obj.location.z >= 0 ? 120 : -120;
                  if (!invincibleRef.current) {
                    frontShield = Math.max(0, frontShield - 15);
                  }
                  soundManager.play(Snd.CRASH);
                  showTimedMessage('ALIGN WITH DOCKING SLOT', 2000);
                }
              } else if (obj.type !== ShipType.CORIOLIS && obj.type !== ShipType.DODEC && obj.distance < 150) {
                const result = scoop_item(i, universeRef.current, commanderRef.current, marketRef.current, showTimedMessage);
                if (result.captured) {
                  setCommander({ ...commanderRef.current });
                }
                if (result.damage > 0 && !invincibleRef.current) {
                  energy -= result.damage;
                  frontShield = Math.max(0, frontShield - result.damage);
                  damaged = true;
                }
              }
            }
          }

          setCondition(newCondition);
          syncCanDriveJump(autoPilotRef.current);

          if (damaged) {
            soundManager.play(Snd.INCOMING_FIRE_1);
          }

          if (energy <= 0 && !invincibleRef.current) {
            triggerGameOver();
            gameLoopRef.current = requestAnimationFrame(updateGame);
            return;
          }

          if ((mcount & 7) === 0) {
            if (energy > 127) {
              if (frontShield < 255) { frontShield++; energy--; }
              if (aftShield < 255) { aftShield++; energy--; }
            }
            if (energy < 255) {
              const energyUnitBonus = commanderRef.current.equipment.includes(Equipment.NAVAL_ENERGY_UNIT)
                ? 2
                : commanderRef.current.equipment.includes(Equipment.ENERGY_UNIT)
                  ? 1
                  : 0;
              energy = Math.min(255, energy + 1 + energyUnitBonus);
            }
          }

          if (laserTemp > 0) laserTemp = Math.max(0, laserTemp - 1);

          const nextFlight: FlightState = {
            speed,
            roll,
            climb,
            yaw,
            strafeX,
            strafeY,
            frontShield,
            aftShield,
            energy,
            altitude,
            cabinTemp,
            laserTemp,
          };
          flightStateRef.current = nextFlight;
          setFlightState(nextFlight);
        }
      }

      gameLoopRef.current = requestAnimationFrame(updateGame);
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        if (gameLoopRef.current) {
          cancelAnimationFrame(gameLoopRef.current);
          gameLoopRef.current = 0;
        }
        lastTickRef.current = 0;
      } else if (!isDisposed && !gameLoopRef.current) {
        lastTickRef.current = 0;
        gameLoopRef.current = requestAnimationFrame(updateGame);
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    if (!document.hidden) {
      gameLoopRef.current = requestAnimationFrame(updateGame);
    }
    return () => {
      isDisposed = true;
      if (gameLoopRef.current) cancelAnimationFrame(gameLoopRef.current);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [dock, fireLaser, showTimedMessage, syncCanDriveJump, triggerGameOver, clearHyperCountdown]);

  // Actions
  const setScreen = useCallback((screen: Screen) => {
    if (witchspaceRef.current && screen === Screen.MARKET_PRICES) {
      showTimedMessage('NO STATION MARKET\nIN WITCHSPACE', 2000);
      soundManager.play(Snd.BOOP);
      return;
    }
    const prev = currentScreenRef.current;
    if (
      (prev === Screen.FRONT_VIEW && screen === Screen.REAR_VIEW) ||
      (prev === Screen.REAR_VIEW && screen === Screen.FRONT_VIEW) ||
      (prev === Screen.LEFT_VIEW && screen === Screen.RIGHT_VIEW) ||
      (prev === Screen.RIGHT_VIEW && screen === Screen.LEFT_VIEW)
    ) {
      flip_stars(starsRef.current);
    }

    if (
      (screen === Screen.GALACTIC_CHART ||
        screen === Screen.SHORT_RANGE_CHART ||
        screen === Screen.PLANET_DATA) &&
      prev === screen
    ) {
      setPreviewPlanet(null);
    }

    if (screen === Screen.GALACTIC_CHART || screen === Screen.SHORT_RANGE_CHART) {
      setChartResetCounter(c => c + 1);
    }

    if (
      screen !== Screen.FRONT_VIEW &&
      screen !== Screen.REAR_VIEW &&
      screen !== Screen.LEFT_VIEW &&
      screen !== Screen.RIGHT_VIEW
    ) {
      safeExitPointerLock();
    }

    setPreviousScreen(prev);
    setCurrentScreen(screen);
    currentScreenRef.current = screen;
    setMessage('');

    if (screen === Screen.INTRO_ONE) {
      soundManager.playMusic(Snd.ELITE_THEME, true);
      universeRef.current = [];
      starsRef.current = create_new_stars(false);
      skyRotMatRef.current = createIdentityMatrix();
    }

    if (screen === Screen.INTRO_TWO) {
      setIntroShipId(ShipType.MISSILE);
      introStateRef.current = {
        shipId: ShipType.MISSILE,
        direction: -100,
        shipBump: 1,
        showTime: 0,
        z: 4500,
      };
      universeRef.current = [];
      starsRef.current = create_new_stars(false);
      skyRotMatRef.current = createIdentityMatrix();
      soundManager.playMusic(Snd.BLUE_DANUBE, true);
    }
  }, [showTimedMessage]);

  const handleSetHyperspacePlanet = (planet: GalaxySeed) => {
    setHyperspacePlanet(planet);
  };

  const clearPreviewPlanet = useCallback(() => {
    setPreviewPlanet(null);
  }, []);

  const findPlanetByName = (name: string, options?: { navigateToShortRange?: boolean }): GalaxySeed | null => {
    const navigateToShortRange = options?.navigateToShortRange ?? true;
    const targetName = name.trim().toLowerCase();
    if (!targetName) return null;

    let foundPlanet: GalaxySeed | null = null;
    let foundGalaxyNum = -1;
    let foundGalaxySeed: GalaxySeed | null = null;

    let searchGlx = { ...commander.galaxy };
    let searchGlxNum = commander.galaxyNumber;

    for (let g = 0; g < 8; g++) {
      const glx = { ...searchGlx };
      for (let i = 0; i < 256; i++) {
        const pName = name_planet(glx).toLowerCase();
        if (pName === targetName) {
          foundPlanet = { ...glx };
          foundGalaxyNum = searchGlxNum;
          foundGalaxySeed = { ...searchGlx };
          break;
        }
        waggle_galaxy(glx);
        waggle_galaxy(glx);
        waggle_galaxy(glx);
        waggle_galaxy(glx);
      }
      if (foundPlanet) break;

      searchGlx = next_galaxy(searchGlx);
      searchGlxNum = (searchGlxNum + 1) % 8;
    }

    if (foundPlanet && foundGalaxySeed) {
      if (foundGalaxyNum === commander.galaxyNumber) {
        setPreviewPlanet(null);
        setHyperspacePlanet(foundPlanet);
        if (navigateToShortRange) {
          showTimedMessage(`TARGET: ${name.trim().toUpperCase()}`);
          setScreen(Screen.SHORT_RANGE_CHART);
        }
      } else {
        setPreviewPlanet({
          planet: foundPlanet,
          galaxyNumber: foundGalaxyNum,
          galaxySeed: foundGalaxySeed,
        });
        if (navigateToShortRange) {
          showTimedMessage(`PREVIEW: ${name.trim().toUpperCase()} (GALAXY ${foundGalaxyNum + 1})`);
        }
      }
      return foundPlanet;
    } else {
      if (navigateToShortRange) {
        showTimedMessage('UNKNOWN PLANET');
      }
      return null;
    }
  };

  const buyGood = (index: number) => {
    if (view !== View.DOCKED) return;
    const item = market[index];
    if (item.currentQuantity <= 0) return;
    if (commander.credits < item.currentPrice) return;

    let currentTotal = 0;
    commander.currentCargo.forEach((qty, idx) => {
      if (market[idx].units === Unit.TONNES) currentTotal += qty;
    });

    if (item.units === Unit.TONNES && currentTotal >= commander.cargoCapacity) return;

    const newCommander = { ...commander };
    newCommander.credits -= item.currentPrice;
    newCommander.currentCargo = [...commander.currentCargo];
    newCommander.currentCargo[index]++;
    setCommander(newCommander);

    const newMarket = [...market];
    newMarket[index] = { ...newMarket[index], currentQuantity: newMarket[index].currentQuantity - 1 };
    setMarket(newMarket);
  };

  const sellGood = (index: number) => {
    if (view !== View.DOCKED) return;
    if (commander.currentCargo[index] <= 0) return;

    const newCommander = { ...commander };
    newCommander.credits += market[index].currentPrice;
    newCommander.currentCargo = [...commander.currentCargo];
    newCommander.currentCargo[index]--;
    setCommander(newCommander);

    const newMarket = [...market];
    newMarket[index] = { ...newMarket[index], currentQuantity: newMarket[index].currentQuantity + 1 };
    setMarket(newMarket);
  };

  const buyFuel = (cost: number) => {
    if (commander.credits >= cost && commander.fuel < 70) {
      const newCommander = { ...commander, credits: commander.credits - cost, fuel: 70 };
      setCommander(newCommander);
      showTimedMessage('FUEL TANK FILLED');
    }
  };

  const buyMissile = () => {
    if (commander.missiles >= 4) return;
    const price = 300;
    if (commander.credits >= price) {
      const newCommander = { ...commander, credits: commander.credits - price, missiles: commander.missiles + 1 };
      setCommander(newCommander);
      showTimedMessage('MISSILE LOADED');
    }
  };

  const buyEquipmentItem = (id: Equipment, price: number) => {
    if (commander.equipment.includes(id)) return;
    if (id === Equipment.ENERGY_UNIT && commander.equipment.includes(Equipment.NAVAL_ENERGY_UNIT)) return;
    if (commander.credits >= price) {
      const newCommander = { ...commander, credits: commander.credits - price };
      if (id === Equipment.CARGO_BAY) newCommander.cargoCapacity = 35;
      newCommander.equipment = [...commander.equipment, id];
      setCommander(newCommander);
      showTimedMessage('ITEM INSTALLED');
    }
  };

  const getLaserRefund = (type: LaserType) => {
    switch (type) {
      case LaserType.PULSE: return 4000;
      case LaserType.BEAM: return 10000;
      case LaserType.MINING: return 8000;
      case LaserType.MILITARY: return 60000;
      default: return 0;
    }
  };

  const buyLaser = (laserType: LaserType, mount: 'FRONT' | 'REAR' | 'LEFT' | 'RIGHT', price: number) => {
    if (commander.credits < price) return;
    const newCommander = { ...commander };
    let refund = 0;

    if (mount === 'FRONT') { refund = getLaserRefund(commander.frontLaser); newCommander.frontLaser = laserType; }
    if (mount === 'REAR') { refund = getLaserRefund(commander.rearLaser); newCommander.rearLaser = laserType; }
    if (mount === 'LEFT') { refund = getLaserRefund(commander.leftLaser); newCommander.leftLaser = laserType; }
    if (mount === 'RIGHT') { refund = getLaserRefund(commander.rightLaser); newCommander.rightLaser = laserType; }

    newCommander.credits = newCommander.credits - price + refund;
    setCommander(newCommander);
    showTimedMessage(`${mount} LASER INSTALLED`);
  };

  const saveGame = async () => {
    showTimedMessage('SAVING...');
    try {
      await saveCommanderToDB({ commander, dockedPlanet, hyperspacePlanet });
      showTimedMessage('GAME SAVED');
    } catch (e) {
      console.error('Save failed', e);
      showTimedMessage('SAVE FAILED');
    }
  };

  const renameCommander = useCallback((rawName: string): boolean => {
    const nextName = set_commander_name(rawName);
    if (!nextName) {
      soundManager.play(Snd.BOOP);
      showTimedMessage('INVALID NAME (A-Z, 0-9)', 1800);
      return false;
    }
    const updated: Commander = { ...commanderRef.current, name: nextName };
    commanderRef.current = updated;
    setCommander(updated);
    soundManager.play(Snd.BEEP);
    showTimedMessage(`COMMANDER ${nextName}`, 1800);
    return true;
  }, [showTimedMessage]);

  const loadGame = async () => {
    showTimedMessage('LOADING...');
    try {
      const saved = (await loadLatestCommanderFromDB()) ?? (await loadCommanderFromDB('JAMESON'));
      if (saved) {
        clearCloak();
        clearHyperCountdown();
        updateWitchspace(false);
        witchspaceWarningOpenRef.current = false;
        setWitchspaceWarningOpen(false);
        setCommander(saved.commander);
        setDockedPlanet(saved.dockedPlanet);
        setHyperspacePlanet(saved.hyperspacePlanet);
        setPreviewPlanet(null);
        updatePlanetData(saved.dockedPlanet, saved.commander);
        setScreen(Screen.CMDR_STATUS);
        setView(View.DOCKED);
        showTimedMessage(`LOADED: ${saved.commander.name}`, 2000);
      } else {
        showTimedMessage('NO SAVE FOUND');
      }
    } catch (e) {
      console.error('Load failed', e);
      showTimedMessage('LOAD FAILED');
    }
  };

  const exportSaveJson = useCallback(async () => {
    const safeCmdr = commanderRef.current.name.toLowerCase().replace(/[^a-z0-9_-]+/g, '-') || 'commander';
    const safePlanet = name_planet(dockedPlanet).toLowerCase().replace(/[^a-z0-9_-]+/g, '-') || 'system';
    const filename = `elite-${safeCmdr}-g${commanderRef.current.galaxyNumber + 1}-${safePlanet}.json`;
    const json = serializeSaveBundle(
      {
        commander: commanderRef.current,
        dockedPlanet,
        hyperspacePlanet,
      },
      settingsRef.current,
      controlsRef.current
    );

    const result = await shareOrDownloadJson(filename, json, `Elite Save - ${commanderRef.current.name}`);
    if (result === 'shared') {
      showTimedMessage('SAVE SHARED', 1800);
    } else if (result === 'downloaded') {
      showTimedMessage('SAVE EXPORTED (.JSON)', 2000);
    } else if (result === 'failed') {
      showTimedMessage('EXPORT FAILED', 1800);
    }
  }, [dockedPlanet, hyperspacePlanet, showTimedMessage]);

  const importSaveJson = useCallback(async (rawJson: string): Promise<boolean> => {
    const bundle = parseSaveBundle(rawJson);
    if (!bundle) {
      showTimedMessage('INVALID SAVE JSON', 2200);
      soundManager.play(Snd.BOOP);
      return false;
    }

    const { save } = bundle;
    setCommander(save.commander);
    commanderRef.current = save.commander;
    setDockedPlanet(save.dockedPlanet);
    setHyperspacePlanet(save.hyperspacePlanet);
    setPreviewPlanet(null);
    updatePlanetData(save.dockedPlanet, save.commander);

    if (bundle.settings) {
      setSettings(bundle.settings);
      saveSettingsToStorage(bundle.settings);
    }
    if (bundle.controls) {
      setControls(bundle.controls);
      saveControlsToStorage(bundle.controls);
    }

    try {
      await saveCommanderToDB({
        commander: save.commander,
        dockedPlanet: save.dockedPlanet,
        hyperspacePlanet: save.hyperspacePlanet,
      });
    } catch {
      // Ignore IndexedDB failure in restricted WebViews
    }

    clearCloak();
    clearHyperCountdown();
    updateWitchspace(false);
    witchspaceWarningOpenRef.current = false;
    setWitchspaceWarningOpen(false);
    setAutoPilot(false);
    setDockingPermission(false);
    setTargetIndex(null);
    targetIndexRef.current = null;
    setMissileArmed(false);
    missileArmedRef.current = false;
    setView(View.DOCKED);
    viewRef.current = View.DOCKED;
    setCurrentScreen(Screen.CMDR_STATUS);
    currentScreenRef.current = Screen.CMDR_STATUS;
    setCondition(Condition.DOCKED);
    soundManager.play(Snd.BEEP);
    showTimedMessage(`LOADED: ${save.commander.name.toUpperCase()}`, 2200);
    return true;
  }, [updatePlanetData, showTimedMessage, updateWitchspace]);

  // Expose a global hook so an Android wrapper opening a .json intent can import directly
  useEffect(() => {
    const win = window as Window & { eliteImportSaveJson?: (json: string) => Promise<boolean> };
    win.eliteImportSaveJson = importSaveJson;
    return () => {
      delete win.eliteImportSaveJson;
    };
  }, [importSaveJson]);

  const resetGame = () => {
    clearCloak();
    clearHyperCountdown();
    updateWitchspace(false);
    witchspaceWarningOpenRef.current = false;
    setWitchspaceWarningOpen(false);
    const freshCommander = getInitialCommander();
    setCommander(freshCommander);

    const initPlanet = find_planet(freshCommander.shipX, freshCommander.shipY, INITIAL_SEED);
    setDockedPlanet(initPlanet);
    setHyperspacePlanet(initPlanet);
    setPreviewPlanet(null);

    const pData = generate_planet_data(initPlanet);
    setCurrentPlanetData(pData);
    setMarket(generate_stock_market(freshCommander, pData));

    setView(View.DOCKED);
    setMessage('');
    setMissionText('');
    setPendingMissionId(0);
    setAutoPilot(false);
    setFlightMode('BATTLE');
    setFlightState(INITIAL_FLIGHT_STATE);
    flightStateRef.current = INITIAL_FLIGHT_STATE;
    heldControlsRef.current.clear();
    headAimRef.current = { yaw: 0, pitch: 0, locked: false };

    setIntroShipId(ShipType.COBRA3);
    universeRef.current = [];
    skyRotMatRef.current = createIdentityMatrix();
    introStateRef.current = {
      shipId: ShipType.MISSILE,
      direction: -100,
      shipBump: 1,
      showTime: 0,
      z: 4500,
    };

    soundManager.stopMusic();
    setScreen(Screen.INTRO_ONE);
  };

  const launch = () => {
    if (view === View.DOCKED) {
      clearCloak();
      clearHyperCountdown();
      updateWitchspace(false);
      witchspaceWarningOpenRef.current = false;
      setWitchspaceWarningOpen(false);
      soundManager.play(Snd.LAUNCH);
      soundManager.stopMusic();
      startBreakPattern('LAUNCH', () => {
        setView(View.FLIGHT);
        viewRef.current = View.FLIGHT;
        setCurrentScreen(Screen.FRONT_VIEW);
        currentScreenRef.current = Screen.FRONT_VIEW;
        const launchedFlight: FlightState = { ...INITIAL_FLIGHT_STATE, speed: 12, roll: -15, climb: 0 };
        setFlightState(launchedFlight);
        flightStateRef.current = launchedFlight;
        setFlightMode('BATTLE');
        setAutoPilot(false);
        setDockingPermission(false);
        universeRef.current = spawn_initial_universe(dockedPlanet, currentPlanetDataRef.current);
        starsRef.current = create_new_stars(false);
        skyRotMatRef.current = createIdentityMatrix();
        setMessage('');
        setCondition(Condition.GREEN);
        syncCanDriveJump(false);

        const contrabandPenalty = apply_contraband_penalty(
          commanderRef.current.legalStatus,
          commanderRef.current
        );
        if (contrabandPenalty.contraband > 0) {
          const updatedCmdr = {
            ...commanderRef.current,
            legalStatus: contrabandPenalty.nextLegalStatus,
          };
          setCommander(updatedCmdr);
          commanderRef.current = updatedCmdr;
          if (contrabandPenalty.hudWarning) {
            showTimedMessage(contrabandPenalty.hudWarning, 2600);
          }
        }
      });
    }
  };

  const jumpWarp = useCallback((options?: { silentIfLocked?: boolean }): boolean => {
    if (viewRef.current !== View.FLIGHT) return false;

    const status = jump_warp(universeRef.current, autoPilotRef.current, witchspaceRef.current);
    if (!status.allowed) {
      syncCanDriveJump(autoPilotRef.current);
      if (!options?.silentIfLocked && status.reason) {
        showTimedMessage(status.reason, 1500);
        soundManager.play(Snd.BOOP);
      }
      return false;
    }

    mcountRef.current &= 63;
    set_warp_stars(true);
    warpPulseRef.current = true;
    soundManager.play(Snd.BEEP);
    syncCanDriveJump(autoPilotRef.current);
    return true;
  }, [showTimedMessage, syncCanDriveJump]);

  const completeHyperspace = useCallback((targetPlanet: GalaxySeed) => {
    const originPlanet = dockedPlanetRef.current;
    const dist = calc_distance(originPlanet, targetPlanet);
    if (dist === 0 || commanderRef.current.fuel < dist) {
      showTimedMessage(
        dist === 0 ? 'HYPERSPACE ABORTED — NO TARGET' : `INSUFFICIENT FUEL (NEED ${(dist / 10).toFixed(1)} LY)`,
        2200
      );
      soundManager.play(Snd.BOOP);
      return;
    }

    clearCloak();
    clearHyperCountdown();
    safeExitPointerLock();
    const climbAtJump = flightStateRef.current.climb;
    heldControlsRef.current.clear();
    setAutoPilot(false);
    autoPilotRef.current = false;
    soundManager.stopMusic();
    soundManager.play(Snd.HYPERSPACE);

    startBreakPattern('HYPERSPACE', () => {
      setDockingPermission(false);
      setTargetIndex(null);
      targetIndexRef.current = null;
      setMissileArmed(false);
      missileArmedRef.current = false;

      const curCmdr = commanderRef.current;
      const newCommander = { ...curCmdr };
      newCommander.fuel -= dist;
      newCommander.legalStatus = Math.floor(curCmdr.legalStatus / 2);
      newCommander.marketRnd = rand255();

      const misjump = should_trigger_witchspace(climbAtJump, MAX_CLIMB);
      if (misjump.misjumped) {
        const corruptedPlanet = corrupt_witchspace_planet(targetPlanet);
        newCommander.fuel = compute_witchspace_safe_fuel(
          newCommander.fuel,
          corruptedPlanet,
          newCommander.galaxy,
          MAX_FUEL_LEVEL
        );

        setCommander(newCommander);
        commanderRef.current = newCommander;
        setDockedPlanet(corruptedPlanet);
        dockedPlanetRef.current = corruptedPlanet;
        setHyperspacePlanet(corruptedPlanet);
        updatePlanetData(corruptedPlanet, newCommander);
        updateWitchspace(true);

        setView(View.FLIGHT);
        viewRef.current = View.FLIGHT;
        setCurrentScreen(Screen.FRONT_VIEW);
        currentScreenRef.current = Screen.FRONT_VIEW;

        const arrivedFlight: FlightState = {
          ...flightStateRef.current,
          speed: 12,
          roll: 0,
          climb: 0,
          altitude: 255,
          cabinTemp: 30,
        };
        setFlightState(arrivedFlight);
        flightStateRef.current = arrivedFlight;

        universeRef.current = [];
        const swarmCount = (randint() & (WITCHSPACE_MAX_SWARM - 1)) + 1;
        for (let s = 0; s < swarmCount; s++) {
          create_thargoid(universeRef.current);
        }
        starsRef.current = create_new_stars(true);
        skyRotMatRef.current = createIdentityMatrix();

        showTimedMessage('WITCHSPACE!\nTHARGOID AMBUSH', 3200);
        setCondition(Condition.RED);
        syncCanDriveJump(false);

        if (!settingsRef.current.hideWitchspaceWarning) {
          witchspaceWarningOpenRef.current = true;
          setWitchspaceWarningOpen(true);
        }
        return;
      }

      updateWitchspace(false);
      witchspaceWarningOpenRef.current = false;
      setWitchspaceWarningOpen(false);

      const jumpHistory = newCommander.jumpHistory ? [...newCommander.jumpHistory] : [];
      if (jumpHistory.length === 0) {
        jumpHistory.push({ galaxy: curCmdr.galaxyNumber, d: originPlanet.d, b: originPlanet.b });
      }
      jumpHistory.push({ galaxy: newCommander.galaxyNumber, d: targetPlanet.d, b: targetPlanet.b });
      newCommander.jumpHistory = jumpHistory;

      setCommander(newCommander);
      commanderRef.current = newCommander;
      setDockedPlanet(targetPlanet);
      dockedPlanetRef.current = targetPlanet;
      updatePlanetData(targetPlanet, newCommander);

      setView(View.FLIGHT);
      viewRef.current = View.FLIGHT;
      setCurrentScreen(Screen.FRONT_VIEW);
      currentScreenRef.current = Screen.FRONT_VIEW;

      const arrivedFlight: FlightState = { ...flightStateRef.current, speed: 12, roll: 0, climb: 0 };
      setFlightState(arrivedFlight);
      flightStateRef.current = arrivedFlight;

      universeRef.current = spawn_hyperspace_universe(targetPlanet);
      starsRef.current = create_new_stars(false);
      skyRotMatRef.current = createIdentityMatrix();

      showTimedMessage(`HYPERSPACE: ${name_planet(targetPlanet).toUpperCase()}`);
      setCondition(Condition.GREEN);
      syncCanDriveJump(false);
      checkMissions(newCommander, targetPlanet);
    });
  }, [checkMissions, clearCloak, clearHyperCountdown, showTimedMessage, startBreakPattern, syncCanDriveJump, updatePlanetData, updateWitchspace]);

  const hyperspace = () => {
    if (viewRef.current !== View.FLIGHT) return;

    if (hyperReadyRef.current) {
      clearHyperCountdown();
      showTimedMessage('HYPERSPACE ABORTED', 1600);
      soundManager.play(Snd.BOOP);
      return;
    }

    const dist = calc_distance(dockedPlanet, hyperspacePlanet);
    if (dist === 0) {
      showTimedMessage('NO TARGET PLANET — SELECT ON CHART', 2200);
      soundManager.play(Snd.BOOP);
      return;
    }
    if (commanderRef.current.fuel < dist) {
      showTimedMessage(`INSUFFICIENT FUEL (NEED ${(dist / 10).toFixed(1)} LY)`, 2200);
      soundManager.play(Snd.BOOP);
      return;
    }

    const startCountdown = get_hyperspace_start_countdown(false, settingsRef.current.hyperCountdown);
    if (startCountdown <= 0) {
      completeHyperspace(hyperspacePlanet);
      return;
    }

    setAutoPilot(false);
    autoPilotRef.current = false;
    soundManager.stopMusic();
    hyperTargetPlanetRef.current = hyperspacePlanet;
    setHyperTargetName(name_planet(hyperspacePlanet));
    hyperGalacticRef.current = false;
    setHyperGalactic(false);
    hyperCountdownRef.current = startCountdown;
    setHyperCountdown(startCountdown);
    hyperSubTicksRef.current = 0;
    hyperReadyRef.current = true;
    setHyperReady(true);
    soundManager.play(Snd.BEEP);
    showTimedMessage(`HYPERSPACE — ${name_planet(hyperspacePlanet).toUpperCase()}`, 1800);
  };

  const completeGalacticHyperspace = useCallback((ignoreDrive: boolean) => {
    const curCmdr = commanderRef.current;
    if (!ignoreDrive && !curCmdr.equipment.includes(Equipment.GAL_DRIVE)) {
      showTimedMessage('GALACTIC DRIVE NOT FITTED', 2000);
      soundManager.play(Snd.BOOP);
      return;
    }

    clearCloak();
    clearHyperCountdown();
    safeExitPointerLock();
    heldControlsRef.current.clear();
    setAutoPilot(false);
    autoPilotRef.current = false;
    setTargetIndex(null);
    targetIndexRef.current = null;
    setMissileArmed(false);
    missileArmedRef.current = false;

    soundManager.play(Snd.HYPERSPACE);
    startBreakPattern('GALACTIC', () => {
      updateWitchspace(false);
      witchspaceWarningOpenRef.current = false;
      setWitchspaceWarningOpen(false);
      setDockingPermission(false);
      const newCommander = { ...commanderRef.current };
      if (!ignoreDrive) {
        newCommander.equipment = newCommander.equipment.filter(e => e !== Equipment.GAL_DRIVE);
      }
      newCommander.galaxyNumber = (newCommander.galaxyNumber + 1) % 8;
      newCommander.galaxy = next_galaxy(newCommander.galaxy);
      newCommander.legalStatus = 0;

      const startPlanet = find_planet(0x60, 0x60, newCommander.galaxy);
      const jumpHistory = newCommander.jumpHistory ? [...newCommander.jumpHistory] : [];
      if (jumpHistory.length === 0) {
        jumpHistory.push({ galaxy: commanderRef.current.galaxyNumber, d: dockedPlanetRef.current.d, b: dockedPlanetRef.current.b });
      }
      jumpHistory.push({ galaxy: newCommander.galaxyNumber, d: startPlanet.d, b: startPlanet.b });
      newCommander.jumpHistory = jumpHistory;

      setCommander(newCommander);
      commanderRef.current = newCommander;
      setDockedPlanet(startPlanet);
      dockedPlanetRef.current = startPlanet;
      setHyperspacePlanet(startPlanet);
      updatePlanetData(startPlanet, newCommander);

      setView(View.FLIGHT);
      viewRef.current = View.FLIGHT;
      setCurrentScreen(Screen.FRONT_VIEW);
      currentScreenRef.current = Screen.FRONT_VIEW;
      const arrivedFlight: FlightState = { ...flightStateRef.current, speed: 12, roll: 0, climb: 0 };
      setFlightState(arrivedFlight);
      flightStateRef.current = arrivedFlight;

      universeRef.current = spawn_hyperspace_universe(startPlanet);
      starsRef.current = create_new_stars(false);
      skyRotMatRef.current = createIdentityMatrix();

      showTimedMessage(`GALAXY ${newCommander.galaxyNumber + 1}: ${name_planet(startPlanet).toUpperCase()}`, 2600);
      setCondition(Condition.GREEN);
      syncCanDriveJump(false);
    });
  }, [clearCloak, clearHyperCountdown, showTimedMessage, startBreakPattern, syncCanDriveJump, updatePlanetData, updateWitchspace]);

  useEffect(() => {
    completeHyperspaceRef.current = completeHyperspace;
  }, [completeHyperspace]);

  useEffect(() => {
    completeGalacticHyperspaceRef.current = completeGalacticHyperspace;
  }, [completeGalacticHyperspace]);

  const galacticHyperspace = () => {
    if (viewRef.current !== View.FLIGHT) return;

    if (hyperReadyRef.current) {
      clearHyperCountdown();
      showTimedMessage('HYPERSPACE ABORTED', 1600);
      soundManager.play(Snd.BOOP);
      return;
    }

    if (!commanderRef.current.equipment.includes(Equipment.GAL_DRIVE)) {
      showTimedMessage('GALACTIC DRIVE NOT FITTED', 2000);
      soundManager.play(Snd.BOOP);
      return;
    }

    const startCountdown = get_hyperspace_start_countdown(true, settingsRef.current.hyperCountdown);
    if (startCountdown <= 0) {
      completeGalacticHyperspace(false);
      return;
    }

    setAutoPilot(false);
    autoPilotRef.current = false;
    soundManager.stopMusic();
    setHyperTargetName('Galactic Hyperspace');
    hyperGalacticRef.current = true;
    setHyperGalactic(true);
    hyperCountdownRef.current = startCountdown;
    setHyperCountdown(startCountdown);
    hyperSubTicksRef.current = 0;
    hyperReadyRef.current = true;
    setHyperReady(true);
    soundManager.play(Snd.BEEP);
    showTimedMessage('GALACTIC HYPERSPACE', 1800);
  };

  // --- Debug / Cheat Actions ---
  const cheatAddCredits = () => {
    setCommander(prev => ({ ...prev, credits: prev.credits + 10000 }));
    soundManager.play(Snd.BEEP);
    showTimedMessage('+1000.0 CR ADDED', 1600);
  };

  const cheatMaxFuel = () => {
    setCommander(prev => ({ ...prev, fuel: 70 }));
    soundManager.play(Snd.BEEP);
    showTimedMessage('FUEL MAXED (7.0 LY)', 1600);
  };

  const cheatSpawnThargoid = () => {
    if (viewRef.current !== View.FLIGHT) {
      soundManager.play(Snd.BOOP);
      showTimedMessage('LAUNCH FIRST TO SPAWN', 1600);
      return;
    }
    const rotmat = create_init_matrix();
    const thargoid = create_universe_object(
      ShipType.THARGOID,
      (rand255() & 127) - 64,
      (rand255() & 63) - 32,
      920,
      rotmat
    );
    thargoid.flags = (INITIAL_FLAGS[ShipType.THARGOID] ?? 0) | FLG_ANGRY | FLG_HAS_ECM;
    thargoid.bravery = 113;
    thargoid.velocity = 14;
    thargoid.rotz = 64;
    universeRef.current.push(thargoid);
    soundManager.play(Snd.BEEP);
    showTimedMessage('THARGOID INCOMING!', 1800);
  };

  const cheatSpawnCougar = () => {
    if (viewRef.current !== View.FLIGHT) {
      soundManager.play(Snd.BOOP);
      showTimedMessage('LAUNCH FIRST TO SPAWN', 1600);
      return;
    }
    const spawnedIdx = create_cougar(universeRef.current);
    if (spawnedIdx === -1) {
      soundManager.play(Snd.BOOP);
      showTimedMessage('COUGAR ALREADY IN SECTOR', 1600);
      return;
    }
    const cougar = universeRef.current[spawnedIdx];
    cougar.location.x = (rand255() & 127) - 64;
    cougar.location.y = (rand255() & 63) - 32;
    cougar.location.z = 920;
    cougar.distance = Math.sqrt(
      cougar.location.x ** 2 + cougar.location.y ** 2 + cougar.location.z ** 2
    );
    soundManager.play(Snd.BEEP);
    showTimedMessage('CLOAKED COUGAR DETECTED!', 2200);
  };

  const cheatToggleInvincible = () => {
    setInvincible(prev => {
      const next = !prev;
      invincibleRef.current = next;
      soundManager.play(Snd.BEEP);
      showTimedMessage(next ? 'INVINCIBILITY ON' : 'INVINCIBILITY OFF', 1600);
      return next;
    });
  };

  const cheatRefillShields = () => {
    const next: FlightState = {
      ...flightStateRef.current,
      frontShield: 255,
      aftShield: 255,
      energy: 255,
      laserTemp: 0,
      cabinTemp: 30,
    };
    flightStateRef.current = next;
    setFlightState(next);
    soundManager.play(Snd.BEEP);
    showTimedMessage('SHIELDS & ENERGY MAX', 1600);
  };

  const cheatMaxMissiles = () => {
    setCommander(prev => ({ ...prev, missiles: 4 }));
    soundManager.play(Snd.BEEP);
    showTimedMessage('MISSILES MAXED (4)', 1600);
  };

  const cheatAllEquipment = () => {
    const fullEquip: Equipment[] = [
      Equipment.CARGO_BAY,
      Equipment.ECM,
      Equipment.FUEL_SCOOPS,
      Equipment.ESCAPE_POD,
      Equipment.ENERGY_BOMB,
      Equipment.ENERGY_UNIT,
      Equipment.DOCK_COMP,
      Equipment.GAL_DRIVE,
    ];
    setCommander(prev => ({
      ...prev,
      cargoCapacity: 35,
      fuel: 70,
      missiles: 4,
      frontLaser: LaserType.MILITARY,
      rearLaser: LaserType.MILITARY,
      leftLaser: LaserType.MILITARY,
      rightLaser: LaserType.MILITARY,
      equipment: Array.from(new Set([...prev.equipment, ...fullEquip])),
    }));
    soundManager.play(Snd.BEEP);
    showTimedMessage('FULL SHIP LOADOUT FITTED', 2000);
  };

  const cheatCleanRecord = () => {
    setCommander(prev => ({ ...prev, legalStatus: 0 }));
    soundManager.play(Snd.BEEP);
    showTimedMessage('RECORD CLEARED (CLEAN)', 1600);
  };

  const cheatInstantDock = () => {
    if (viewRef.current !== View.FLIGHT) {
      showTimedMessage('ALREADY DOCKED', 1400);
      return;
    }
    dock();
  };

  const cheatClearHostiles = () => {
    if (viewRef.current !== View.FLIGHT) {
      showTimedMessage('LAUNCH FIRST', 1400);
      return;
    }
    let cleared = 0;
    universeRef.current.forEach((obj, idx) => {
      if (
        obj.type > 0 &&
        obj.type !== ShipType.CORIOLIS &&
        obj.type !== ShipType.DODEC &&
        !(obj.flags & FLG_DEAD) &&
        ((obj.flags & (FLG_ANGRY | FLG_HOSTILE)) || obj.type === ShipType.MISSILE)
      ) {
        explode_object(idx, universeRef.current);
        cleared++;
      }
    });
    setTargetIndex(null);
    targetIndexRef.current = null;
    setMissileArmed(false);
    missileArmedRef.current = false;
    soundManager.play(cleared > 0 ? Snd.EXPLODE : Snd.BOOP);
    showTimedMessage(cleared > 0 ? `CLEARED ${cleared} HOSTILES` : 'NO HOSTILES NEARBY', 1600);
  };

  const cheatGalacticJump = () => {
    completeGalacticHyperspace(true);
  };

  const cheatSetEliteRank = () => {
    setCommander(prev => ({ ...prev, score: Math.max(prev.score, 6400) }));
    soundManager.play(Snd.BEEP);
    showTimedMessage('RANK SET: ELITE', 1800);
  };

  const acceptMission = () => {
    if (currentScreen !== Screen.MISSION) return;

    const prevScore = commander.score;
    const newCommander: Commander = { ...commander, mission: pendingMissionId };

    if (pendingMissionId === 1 && viewRef.current === View.DOCKED) {
      const dockedClue = mission_planet_desc(
        dockedPlanet,
        commander.galaxy,
        commander.galaxyNumber,
        true,
        dockedPlanet,
        1,
        commander.unlockedIntel
      );
      if (dockedClue) {
        const existing = newCommander.unlockedIntel ?? [];
        const already = existing.some(
          e => e.galaxy === newCommander.galaxyNumber && e.d === dockedPlanet.d && e.b === dockedPlanet.b
        );
        if (!already) {
          newCommander.unlockedIntel = [
            ...existing,
            { galaxy: newCommander.galaxyNumber, d: dockedPlanet.d, b: dockedPlanet.b },
          ];
        }
      }
    } else if (pendingMissionId === 3) {
      newCommander.score += MISSION_DEBRIEF_SCORE_BONUS;
      newCommander.credits += MISSION1_REWARD_CREDITS;
    } else if (pendingMissionId === 6) {
      newCommander.score += MISSION_DEBRIEF_SCORE_BONUS;
      newCommander.equipment = Array.from(
        new Set([
          ...newCommander.equipment.filter(e => e !== Equipment.ENERGY_UNIT),
          Equipment.NAVAL_ENERGY_UNIT,
        ])
      );
    }

    commanderRef.current = newCommander;
    setCommander(newCommander);
    setScreen(viewRef.current === View.FLIGHT ? Screen.FRONT_VIEW : Screen.CMDR_STATUS);

    if (
      (pendingMissionId === 3 || pendingMissionId === 6) &&
      didCrossRankMilestone(prevScore, newCommander.score, RANK_MILESTONE_STEP)
    ) {
      soundManager.play(Snd.BEEP);
      showTimedMessage('RIGHT ON COMMANDER!', 2800);
    }
  };

  const openNavalIntel = useCallback((): boolean => {
    const intel = getActiveUnlockedNavalIntel(
      commanderRef.current,
      dockedPlanet,
      viewRef.current === View.DOCKED
    );
    if (!intel) return false;

    // Clear any existing [FIND] preview without touching hyperspacePlanet target
    setPreviewPlanet({
      planet: intel.planet,
      galaxyNumber: intel.galaxyNumber,
      galaxySeed: intel.galaxySeed,
    });
    setScreen(Screen.PLANET_DATA);
    showTimedMessage(`NAVAL INTEL: ${intel.name.toUpperCase()}`, 1800);
    return true;
  }, [dockedPlanet, setScreen, showTimedMessage]);

  const requestDockingPermission = useCallback(() => {
    if (viewRef.current !== View.FLIGHT) return;
    const stationIdx = universeRef.current.findIndex(
      u => (u.type === ShipType.CORIOLIS || u.type === ShipType.DODEC) && !(u.flags & FLG_DEAD)
    );
    if (stationIdx === -1) {
      showTimedMessage('NO STATION IN RANGE', 1600);
      soundManager.play(Snd.BOOP);
      return;
    }
    if (universeRef.current[stationIdx].distance > DOCKING_PERMISSION_RANGE) {
      showTimedMessage(`APPROACH STATION (< ${DOCKING_PERMISSION_RANGE})`, 1800);
      soundManager.play(Snd.BOOP);
      return;
    }

    setDockingPermission(true);
    soundManager.play(Snd.BEEP);
    showTimedMessage('DOCKING CLEARED - ALIGN SLOT', 2200);

    // Highlight the station with the passive cyan tracking brackets if no missile is armed
    if (!missileArmedRef.current) {
      setTargetIndex(stationIdx);
      targetIndexRef.current = stationIdx;
    }
  }, [showTimedMessage]);

  const toggleAutoPilot = () => {
    if (view === View.DOCKED) return;
    if (hyperReadyRef.current) {
      showTimedMessage('AUTOPILOT BLOCKED — JUMPING', 1600);
      soundManager.play(Snd.BOOP);
      return;
    }
    if (!commander.equipment.includes(Equipment.DOCK_COMP)) {
      showTimedMessage('NOT FITTED');
      return;
    }

    if (autoPilot) {
      setAutoPilot(false);
      autoPilotRef.current = false;
      soundManager.stopMusic();
      showTimedMessage('AUTOPILOT OFF', 1500);
      syncCanDriveJump(false);
    } else {
      const hasStation = universeRef.current.some(
        u => (u.type === ShipType.CORIOLIS || u.type === ShipType.DODEC) && !(u.flags & FLG_DEAD)
      );
      if (settingsRef.current.instantDock === 1 && hasStation) {
        dock();
        return;
      }
      setAutoPilot(true);
      autoPilotRef.current = true;
      soundManager.playMusic(Snd.BLUE_DANUBE, true);
      showTimedMessage('DOCKING COMPUTER ON', 1800);
      syncCanDriveJump(true);
    }
  };

  const activateEnergyBomb = () => {
    if (view !== View.FLIGHT) return;
    if (autoPilot) {
      showTimedMessage('AUTOPILOT ACTIVE', 1500);
      soundManager.play(Snd.BOOP);
      return;
    }
    if (!commander.equipment.includes(Equipment.ENERGY_BOMB)) {
      showTimedMessage('ENERGY BOMB NOT FITTED — BUY AT STATION', 2200);
      soundManager.play(Snd.BOOP);
      return;
    }

    soundManager.play(Snd.EXPLODE);
    showTimedMessage('ENERGY BOMB DETONATED');

    const newCommander = {
      ...commander,
      equipment: commander.equipment.filter(e => e !== Equipment.ENERGY_BOMB),
    };
    setCommander(newCommander);

    universeRef.current.forEach((obj, idx) => {
      if (
        obj.type > 0 &&
        obj.type !== ShipType.PLANET &&
        obj.type !== ShipType.SUN &&
        obj.type !== ShipType.CORIOLIS &&
        obj.type !== ShipType.DODEC &&
        obj.type !== ShipType.CONSTRICTOR &&
        obj.type !== ShipType.COUGAR
      ) {
        explode_object(idx, universeRef.current, handleCombatKillCredit);
      }
    });
  };

  const launchEscapePod = () => {
    if (view !== View.FLIGHT) return;
    if (witchspaceRef.current) {
      showTimedMessage('ESCAPE POD JAMMED\nIN WITCHSPACE', 2200);
      soundManager.play(Snd.BOOP);
      return;
    }
    if (autoPilot) {
      showTimedMessage('AUTOPILOT ACTIVE', 1500);
      soundManager.play(Snd.BOOP);
      return;
    }
    if (!commander.equipment.includes(Equipment.ESCAPE_POD)) {
      showTimedMessage('ESCAPE POD NOT FITTED — BUY AT STATION', 2200);
      soundManager.play(Snd.BOOP);
      return;
    }

    soundManager.play(Snd.LAUNCH);
    showTimedMessage('ESCAPE POD LAUNCHED');

    const newCommander = {
      ...commander,
      equipment: commander.equipment.filter(e => e !== Equipment.ESCAPE_POD),
      legalStatus: 0,
      fuel: 70,
      currentCargo: new Array(17).fill(0),
    };
    setCommander(newCommander);
    dock();
  };

  // --- Combat & Utility Controls ---
  const activateECM = () => {
    if (view !== View.FLIGHT) return;
    if (autoPilot) {
      showTimedMessage('AUTOPILOT ACTIVE', 1500);
      soundManager.play(Snd.BOOP);
      return;
    }
    if (!commander.equipment.includes(Equipment.ECM)) {
      showTimedMessage('ECM NOT FITTED — BUY AT STATION', 2200);
      soundManager.play(Snd.BOOP);
      return;
    }
    if (ecmActive > 0) {
      showTimedMessage('ECM ALREADY ACTIVE', 1200);
      return;
    }

    showTimedMessage('E.C.M.');
    setEcmActive(32);
    ecmActiveRef.current = 32;
    soundManager.play(Snd.ECM);
  };

  const activateFuelScoop = useCallback(() => {
    if (viewRef.current !== View.FLIGHT) return;
    if (autoPilotRef.current) {
      showTimedMessage('AUTOPILOT ACTIVE', 1500);
      soundManager.play(Snd.BOOP);
      return;
    }

    const res = evaluate_fuel_scoop(
      universeRef.current,
      commanderRef.current,
      marketRef.current,
      targetIndexRef.current,
      flightStateRef.current.cabinTemp
    );

    if (res.action === 'BLOCKED') {
      showTimedMessage(res.message, 2500);
      soundManager.play(Snd.BOOP);
      return;
    }

    if (res.action === 'SCOOP_SUN') {
      const nextFuel = Math.min(70, commanderRef.current.fuel + res.fuelGain);
      const nextCommander = { ...commanderRef.current, fuel: nextFuel };
      commanderRef.current = nextCommander;
      setCommander(nextCommander);
      showTimedMessage(res.message, 2200);
      soundManager.play(Snd.BEEP);
      return;
    }

    if (res.action === 'SCOOP_ITEM') {
      let scoopedLabel = '';
      const result = scoop_item(
        res.targetIdx,
        universeRef.current,
        commanderRef.current,
        marketRef.current,
        (msg) => {
          scoopedLabel = msg;
        },
        { bypassGeometryCheck: true }
      );

      if (result.captured) {
        const nextCommander = { ...commanderRef.current };
        commanderRef.current = nextCommander;
        setCommander(nextCommander);
        setTargetIndex(null);
        targetIndexRef.current = null;
        setMissileArmed(false);
        missileArmedRef.current = false;
        showTimedMessage(`SCOOPED: ${(scoopedLabel || 'CARGO').toUpperCase()}`, 2200);
        soundManager.play(Snd.BEEP);
      } else {
        showTimedMessage('SCOOP FAILED', 1800);
        soundManager.play(Snd.BOOP);
      }
    }
  }, [showTimedMessage]);

  const toggleCloak = useCallback(() => {
    if (viewRef.current !== View.FLIGHT) return;
    if (!commanderRef.current.equipment.includes(Equipment.CLOAKING_DEVICE)) {
      showTimedMessage('CLOAKING DEVICE NOT FITTED', 1800);
      soundManager.play(Snd.BOOP);
      return;
    }
    if (!cloakedRef.current) {
      if (flightStateRef.current.energy <= CLOAK_MIN_ENERGY) {
        showTimedMessage('LOW ENERGY — CLOAK UNAVAILABLE', 1800);
        soundManager.play(Snd.BOOP);
        return;
      }
      cloakedRef.current = true;
      setCloaked(true);
      soundManager.play(Snd.BEEP);
      showTimedMessage('CLOAK ENGAGED', 1500);
    } else {
      cloakedRef.current = false;
      setCloaked(false);
      soundManager.play(Snd.BEEP);
      showTimedMessage('CLOAK DISENGAGED', 1500);
    }
  }, [showTimedMessage]);

  const lockHostileTarget = useCallback(() => {
    if (viewRef.current !== View.FLIGHT || autoPilotRef.current) return;
    const univ = universeRef.current;

    const isLiveObject = (o: UniverseObject) =>
      o.type > 0 &&
      o.type !== ShipType.MISSILE &&
      !(o.flags & FLG_DEAD) &&
      (!(o.flags & FLG_CLOAKED) || Boolean(o.flags & FLG_FIRING));
    const isHostile = (o: UniverseObject) =>
      isLiveObject(o) && Boolean(o.flags & (FLG_ANGRY | FLG_HOSTILE));

    // Prefer a hostile currently in sights, otherwise nearest live hostile
    const hitboxScale = settingsRef.current.classicHitbox
      ? HITBOX_SCALE_CLASSIC
      : HITBOX_SCALE_GENEROUS;
    const inSights = check_target(univ, 0, currentScreenRef.current, hitboxScale);
    let chosen = -1;
    if (inSights !== -1 && univ[inSights] && isHostile(univ[inSights])) {
      chosen = inSights;
    } else {
      let bestDist = Infinity;
      for (let i = 0; i < univ.length; i++) {
        if (isHostile(univ[i]) && univ[i].distance < bestDist) {
          bestDist = univ[i].distance;
          chosen = i;
        }
      }
    }

    // Fallback: anything in sights if no hostile is present
    if (chosen === -1 && inSights !== -1 && univ[inSights] && isLiveObject(univ[inSights])) {
      chosen = inSights;
    }

    if (chosen === -1) {
      showTimedMessage('NO HOSTILE TARGET', 1200);
      soundManager.play(Snd.BOOP);
      return;
    }

    const canArm = commanderRef.current.missiles > 0;
    setTargetIndex(chosen);
    targetIndexRef.current = chosen;
    setMissileArmed(canArm);
    missileArmedRef.current = canArm;

    const name = SHIP_DATA[univ[chosen].type]?.name || 'TARGET';
    if (canArm) {
      showTimedMessage(`ARMED: ${name.toUpperCase()}`, 1800);
      soundManager.play(Snd.BEEP);
    } else {
      showTimedMessage(`LOCKED: ${name.toUpperCase()} (NO MISL)`, 1800);
      soundManager.play(Snd.BOOP);
    }
  }, [showTimedMessage]);

  const cycleNonHostileTarget = useCallback(() => {
    if (viewRef.current !== View.FLIGHT || autoPilotRef.current) return;
    const univ = universeRef.current;

    const candidates: number[] = [];
    for (let i = 0; i < univ.length; i++) {
      const o = univ[i];
      if (
        o.type > 0 &&
        o.type !== ShipType.MISSILE &&
        !(o.flags & FLG_DEAD) &&
        !(o.flags & (FLG_ANGRY | FLG_HOSTILE))
      ) {
        candidates.push(i);
      }
    }

    if (candidates.length === 0) {
      showTimedMessage('NO OBJECT TO TRACK', 1200);
      soundManager.play(Snd.BOOP);
      return;
    }

    candidates.sort((a, b) => univ[a].distance - univ[b].distance);
    const current = targetIndexRef.current;
    const curPos = current !== null && !missileArmedRef.current ? candidates.indexOf(current) : -1;
    const nextIdx = candidates[(curPos + 1) % candidates.length];

    setTargetIndex(nextIdx);
    targetIndexRef.current = nextIdx;
    setMissileArmed(false);
    missileArmedRef.current = false;

    const name = SHIP_DATA[univ[nextIdx].type]?.name || 'OBJECT';
    showTimedMessage(`TRACK: ${name.toUpperCase()}`, 1400);
    soundManager.play(Snd.BEEP);
  }, [showTimedMessage]);

  const targetMissile = () => {
    if (view !== View.FLIGHT || autoPilot) return;
    if (flightModeRef.current === 'LANDING') {
      showTimedMessage('SWITCH TO BATTLE MODE', 1500);
      return;
    }
    if (commander.missiles === 0) {
      showTimedMessage('NO MISSILES');
      return;
    }

    if (targetIndexRef.current === null || !missileArmedRef.current) {
      lockHostileTarget();
    } else {
      unarmMissile();
    }
  };

  const fireMissile = () => {
    if (view !== View.FLIGHT || autoPilot) return;
    if (flightModeRef.current === 'LANDING') {
      showTimedMessage('SWITCH TO BATTLE MODE', 1500);
      return;
    }
    if (commander.missiles === 0) {
      showTimedMessage('NO MISSILES');
      return;
    }
    if (targetIndexRef.current === null || !missileArmedRef.current) {
      lockHostileTarget();
      return;
    }

    const tIdx = targetIndexRef.current;
    const newCommander = { ...commander, missiles: commander.missiles - 1 };
    setCommander(newCommander);

    const rotmat = create_init_matrix();
    set_init_matrix(rotmat);
    rotmat[2].z = 1.0; // Launch forward along +Z
    rotmat[0].x = 1.0;

    const missile = create_universe_object(ShipType.MISSILE, 0, -28, 30, rotmat);
    missile.velocity = Math.max(20, flightStateRef.current.speed * 2);
    missile.flags = FLG_ANGRY;
    missile.target = tIdx;

    universeRef.current.push(missile);

    if (universeRef.current[tIdx]) {
      make_angry(universeRef.current[tIdx]);
    }

    soundManager.play(Snd.MISSILE);
    showTimedMessage('MISSILE LAUNCHED', 1800);
    setTargetIndex(null);
    targetIndexRef.current = null;
    setMissileArmed(false);
    missileArmedRef.current = false;
  };

  // --- Discrete Flight Controls (for UI buttons & wheel) ---
  const setSpeed = useCallback((speedVal: number) => {
    if (autoPilotRef.current) return;
    const clamped = Math.max(0, Math.min(MAX_SPEED, Math.round(speedVal)));
    if (clamped === flightStateRef.current.speed) return;
    const next = { ...flightStateRef.current, speed: clamped };
    flightStateRef.current = next;
    setFlightState(next);
  }, []);

  const increaseSpeed = () => {
    if (autoPilotRef.current) return;
    const next = { ...flightStateRef.current, speed: Math.min(flightStateRef.current.speed + 2, MAX_SPEED) };
    flightStateRef.current = next;
    setFlightState(next);
  };
  const decreaseSpeed = () => {
    if (autoPilotRef.current) return;
    const next = { ...flightStateRef.current, speed: Math.max(flightStateRef.current.speed - 2, 0) };
    flightStateRef.current = next;
    setFlightState(next);
  };
  const increaseRoll = () => {
    if (autoPilotRef.current) return;
    const val = flightModeRef.current === 'LANDING'
      ? STATION_MATCH_ROLL
      : Math.min(flightStateRef.current.roll + 2, MAX_ROLL);
    const next = { ...flightStateRef.current, roll: val };
    flightStateRef.current = next;
    setFlightState(next);
  };
  const decreaseRoll = () => {
    if (autoPilotRef.current) return;
    const val = flightModeRef.current === 'LANDING'
      ? -STATION_MATCH_ROLL
      : Math.max(flightStateRef.current.roll - 2, -MAX_ROLL);
    const next = { ...flightStateRef.current, roll: val };
    flightStateRef.current = next;
    setFlightState(next);
  };
  const increaseClimb = () => {
    if (autoPilotRef.current) return;
    const next = { ...flightStateRef.current, climb: Math.min(flightStateRef.current.climb + 2, MAX_CLIMB) };
    flightStateRef.current = next;
    setFlightState(next);
  };
  const decreaseClimb = () => {
    if (autoPilotRef.current) return;
    const next = { ...flightStateRef.current, climb: Math.max(flightStateRef.current.climb - 2, -MAX_CLIMB) };
    flightStateRef.current = next;
    setFlightState(next);
  };
  const centerRoll = () => {
    if (autoPilotRef.current) return;
    const next = { ...flightStateRef.current, roll: 0 };
    flightStateRef.current = next;
    setFlightState(next);
  };
  const centerClimb = () => {
    if (autoPilotRef.current) return;
    const next = { ...flightStateRef.current, climb: 0 };
    flightStateRef.current = next;
    setFlightState(next);
  };

  // Trigger intro music immediately (queues cleanly if browser awaits first gesture)
  useEffect(() => {
    if (currentScreen === Screen.INTRO_ONE) {
      void soundManager.playMusic(Snd.ELITE_THEME, true);
    }
  }, [currentScreen]);

  return (
    <GameContext.Provider
      value={{
        commander,
        currentScreen,
        previousScreen,
        view,
        dockedPlanet,
        hyperspacePlanet,
        previewPlanet,
        currentPlanetData,
        market,
        message,
        missionText,
        pendingMissionId,
        flightState,
        flightStateRef,
        flightMode,
        universe: universeRef,
        stars: starsRef,
        skyRotMat: skyRotMatRef,
        warpPulse: warpPulseRef,
        headAim: headAimRef,
        laserFlash: laserFlashRef,
        killPopups: killPopupsRef,
        heldControls: heldControlsRef,
        pointerLocked,
        autoPilot,
        introShipId,
        targetIndex,
        missileArmed,
        dockingPermission,
        breakPatternKind,
        invincible,
        ecmActive,
        condition,
        canDriveJump,
        stationNearby,
        witchspace,
        witchspaceWarningOpen,
        cloaked,
        hyperReady,
        hyperCountdown,
        hyperGalactic,
        hyperTargetName,
        chartResetCounter,
        settings,
        controls,
        activeBindings,
        galacticHeatMap,
        heatMapInfo,
        showJumpHistory,
        setScreen,
        setHyperspacePlanet: handleSetHyperspacePlanet,
        setPreviewPlanet,
        clearPreviewPlanet,
        findPlanetByName,
        updateSettings,
        setControlProfile,
        setControlBinding,
        resetControlProfile,
        setGalacticHeatMap,
        setHeatMapInfo,
        setShowJumpHistory,
        buyGood,
        sellGood,
        buyFuel,
        buyMissile,
        buyEquipmentItem,
        buyLaser,
        saveGame,
        loadGame,
        renameCommander,
        exportSaveJson,
        importSaveJson,
        resetGame,
        cheatAddCredits,
        cheatMaxFuel,
        cheatSpawnThargoid,
        cheatSpawnCougar,
        cheatToggleInvincible,
        cheatRefillShields,
        cheatMaxMissiles,
        cheatAllEquipment,
        cheatCleanRecord,
        cheatInstantDock,
        cheatClearHostiles,
        cheatGalacticJump,
        cheatSetEliteRank,
        showTimedMessage,
        launch,
        hyperspace,
        galacticHyperspace,
        jumpWarp,
        dismissWitchspaceWarning,
        acceptMission,
        openNavalIntel,
        toggleAutoPilot,
        requestDockingPermission,
        toggleFlightMode,
        stepIntroShip,
        addHeadLook,
        setPointerLocked,
        activateEnergyBomb,
        launchEscapePod,
        fireMissile,
        targetMissile,
        lockHostileTarget,
        cycleNonHostileTarget,
        unarmMissile,
        activateECM,
        activateFuelScoop,
        toggleCloak,
        setSpeed,
        increaseSpeed,
        decreaseSpeed,
        increaseRoll,
        decreaseRoll,
        increaseClimb,
        decreaseClimb,
        centerRoll,
        centerClimb,
        fireLaser,
      }}
    >
      {children}
    </GameContext.Provider>
  );
};

export const useGame = () => {
  const context = useContext(GameContext);
  if (!context) {
    throw new Error('useGame must be used within a GameProvider');
  }
  return context;
};
