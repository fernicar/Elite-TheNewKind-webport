import { PARITY_MANIFEST } from '../../scripts/parity-manifest.mjs';
import {
  DOCKING_AHEAD_DOT_MIN,
  DOCKING_PERMISSION_RANGE,
  DOCKING_ROLL_ALIGN_MIN,
  DOCKING_SLOT_DOT_MAX,
  DRIVE_JUMP_MAX_STEP,
  FORGIVING_LANDING_MAX_SPEED,
  FORGIVING_LANDING_SLOT_DOT_MAX,
  GALACTIC_HYPER_COUNTDOWN_TICKS,
  HYPER_COUNTDOWN_CLASSIC_MASK,
  HYPER_COUNTDOWN_SEC_TICKS,
  HYPER_COUNTDOWN_TICKS,
  LOCAL_BUBBLE_RADIUS,
  PLANET_MASS_LOCK_DIST,
  STATION_MATCH_ROLL,
  STATION_PROXIMITY_RANGE,
  WITCHSPACE_MISJUMP_THRESHOLD,
} from './space';
import {
  ASTEROID_MAX_COUNT,
  ASTEROID_SPAWN_CHANCE,
  CLOAK_ENERGY_DRAIN_PER_TICK,
  CLOAK_MIN_ENERGY,
  CONSTRICTOR_DAMAGE_DIVISOR,
  CONSTRICTOR_GALAXY,
  CONSTRICTOR_PLANET_B,
  CONSTRICTOR_PLANET_D,
  COUGAR_BRAVERY,
  COUGAR_VELOCITY,
  ECM_VIPER_THRESHOLD,
  FLG_SLOW_ACTIVE_MAX,
  FUEL_SCOOP_BUTTON_RANGE,
  GOV_ENCOUNTER_MAX_ROLL,
  HERMIT_SPAWN_THRESHOLD,
  HITBOX_SCALE_CLASSIC,
  HITBOX_SCALE_GENEROUS,
  INCOMING_MISSILE_ROLL_MASK,
  LASER_OVERHEAT_TEMP,
  LEGAL_AGGRO_THRESHOLD,
  LEGAL_FUGITIVE_VIPER_PENALTY,
  LONE_HUNTER_THRESHOLD,
  LOOT_DROP_ROLL_LIMIT,
  LOW_ENERGY_ESCAPE_DIVISOR,
  MAX_FUEL_LEVEL,
  NPC_ECM_JAM_THRESHOLD,
  PASSIVE_SUN_SCOOP_MIN_TEMP,
  PIRATE_PACK_SPREAD,
  PLANET_LANDING_RADIUS,
  RANDOM_THARGOID_ROLL,
  SHUTTLE_SPAWN_THRESHOLD,
  STATION_MAX_VIPERS,
  STATION_VIPER_SPAWN_THRESHOLD,
  SUN_SCOOP_MAX_DISTANCE,
  SUN_SCOOP_MIN_CABIN_TEMP,
  THARGOID_ESCORT_THRESHOLD,
  THARGOID_MISSION_SPAWN_THRESHOLD,
  WITCHSPACE_MAX_SWARM,
} from './swat';
import {
  COMBAT_RATINGS,
  MISSION1_REWARD_CREDITS,
  MISSION1_TRIGGER_SCORE,
  MISSION2_TRIGGER_GALAXY,
  MISSION2_TRIGGER_SCORE,
  MISSION_DEBRIEF_SCORE_BONUS,
  RANK_MILESTONE_STEP,
} from './missions';
import { LEGAL_STATUS_FUGITIVE_MIN } from './trade';
import { CONTROL_ACTION_LIST, ControlBindings, formatBinding } from './controls';

export interface ManifestRule {
  title: string;
  summary: string;
  formula?: string;
}

export interface InferredRuleEntry {
  key: string;
  cFile: string;
  cFunction: string;
  status: 'matched' | 'partial' | 'missing';
  area: string;
  title: string;
  summary: string;
  formula?: string;
  divergence?: string;
}

export interface PendingTodoEntry {
  key: string;
  cFile: string;
  cFunction: string;
  status: 'partial' | 'missing';
  area: string;
  notes: string;
  newkindIncomplete?: string;
}

export interface AreaParitySummary {
  area: string;
  matched: number;
  partial: number;
  missing: number;
  total: number;
  rules: InferredRuleEntry[];
  pendingTodo: PendingTodoEntry[];
}

export interface RuleBookReport {
  totalGameplay: number;
  matched: number;
  partial: number;
  missing: number;
  weightedPct: number;
  inferredCount: number;
  uninferredMatchedKeys: string[];
  areas: AreaParitySummary[];
  newkindFindings: { key: string; status: string; area: string; note: string }[];
}

export interface LiveConstantGroup {
  title: string;
  rows: { label: string; value: string }[];
}

export function getLiveConstantsGroups(): LiveConstantGroup[] {
  return [
    {
      title: 'JUMP & NAVIGATION THRESHOLDS',
      rows: [
        { label: 'Planet / Sun Mass Lock', value: `< ${PLANET_MASS_LOCK_DIST}` },
        { label: 'Local Ship/Station Bubble', value: `<= ${LOCAL_BUBBLE_RADIUS}` },
        { label: 'Drive Jump Max Step', value: `${DRIVE_JUMP_MAX_STEP} units` },
        { label: 'Max Fuel Capacity', value: `${(MAX_FUEL_LEVEL / 10).toFixed(1)} LY (${MAX_FUEL_LEVEL})` },
        { label: 'Hyperspace Countdown', value: `${HYPER_COUNTDOWN_TICKS}s Jump / ${GALACTIC_HYPER_COUNTDOWN_TICKS}s Gal (${HYPER_COUNTDOWN_SEC_TICKS}t/s, Classic mask ${HYPER_COUNTDOWN_CLASSIC_MASK})` },
        { label: 'Witchspace Misjump Trigger', value: `climb >= 8 OR roll > ${WITCHSPACE_MISJUMP_THRESHOLD}/255` },
        { label: 'Witchspace Swarm / Fuel', value: `1-${WITCHSPACE_MAX_SWARM} Thargoids | Safe Fuel >= nearest star` },
      ],
    },
    {
      title: 'AI, CRIME & STATION RULES',
      rows: [
        { label: 'Legal Status Tiers', value: `0 Clean | 1..${LEGAL_STATUS_FUGITIVE_MIN - 1} Offender | >= ${LEGAL_STATUS_FUGITIVE_MIN} Fugitive` },
        { label: 'Police Auto-Aggro Legal Status', value: `>= ${LEGAL_AGGRO_THRESHOLD}` },
        { label: 'Viper Destruction Penalty', value: `+${LEGAL_FUGITIVE_VIPER_PENALTY} Legal Status (0 Cr Bounty)` },
        { label: 'Patrol Viper ECM Roll', value: `> ${ECM_VIPER_THRESHOLD}/255` },
        { label: 'Asteroid Field Spawn', value: `< ${ASTEROID_SPAWN_CHANCE}/256 (max ${ASTEROID_MAX_COUNT}, Hermit > ${HERMIT_SPAWN_THRESHOLD})` },
        { label: 'Gov Pirate Gate / Lone Roll', value: `rnd < ${GOV_ENCOUNTER_MAX_ROLL} | Lone < ${LONE_HUNTER_THRESHOLD}/256 (spread ${PIRATE_PACK_SPREAD})` },
        { label: 'Thargoid Escort / Deep Spawn', value: `Escort > ${THARGOID_ESCORT_THRESHOLD}/255 | Deep == ${RANDOM_THARGOID_ROLL} | M5 >= ${THARGOID_MISSION_SPAWN_THRESHOLD}` },
        { label: 'Cloaked Cougar & Cloak [K]', value: `Bravery ${COUGAR_BRAVERY}, Vel ${COUGAR_VELOCITY} | Drain ${CLOAK_ENERGY_DRAIN_PER_TICK}/tick, min E ${CLOAK_MIN_ENERGY}` },
        { label: 'NPC ECM / Drone Launch Gate', value: `ECM < ${NPC_ECM_JAM_THRESHOLD}/256 | Bay < 50% HP (mask ${INCOMING_MISSILE_ROLL_MASK})` },
        { label: 'Max Angry Station Vipers', value: `${STATION_MAX_VIPERS} (roll >= ${STATION_VIPER_SPAWN_THRESHOLD})` },
        { label: 'Friendly Shuttle Roll (8t)', value: `rand >= ${SHUTTLE_SPAWN_THRESHOLD}` },
        { label: 'Planet Shuttle Landing Radius', value: `<= ${PLANET_LANDING_RADIUS}` },
        { label: 'FLG_SLOW Active Turn Chance', value: `<= ${FLG_SLOW_ACTIVE_MAX}/255 (~20%)` },
        { label: 'Low-Energy Escape Pod', value: `< 1/${LOW_ENERGY_ESCAPE_DIVISOR} maxEnergy` },
      ],
    },
    {
      title: 'SCOOPING, DOCKING & WEAPONS',
      rows: [
        { label: 'Fuel Scoop Button Range', value: `<= ${FUEL_SCOOP_BUTTON_RANGE} (y < 20)` },
        { label: 'Sun Scoop Distance / Temp', value: `<= ${SUN_SCOOP_MAX_DISTANCE} | CT >= ${SUN_SCOOP_MIN_CABIN_TEMP}` },
        { label: 'Passive Solar Skim Temp', value: `CT >= ${PASSIVE_SUN_SCOOP_MIN_TEMP} (+0.1 LY/8t)` },
        { label: 'Laser Overheat Lockout', value: `LT >= ${LASER_OVERHEAT_TEMP}` },
        { label: 'Laser Hitbox Mode (F11)', value: `Generous ${HITBOX_SCALE_GENEROUS.toFixed(1)}x | Classic ${HITBOX_SCALE_CLASSIC.toFixed(1)}x` },
        { label: 'Loot Drop Gate / Cap', value: `roll < ${LOOT_DROP_ROLL_LIMIT} & SHIP_DATA.maxLoot (Rock 0-3)` },
        { label: 'Station Match Roll (Landing)', value: `${STATION_MATCH_ROLL.toFixed(2)} (256/19)` },
        { label: 'Station PERM / Proximity Range', value: `PERM<=${DOCKING_PERMISSION_RANGE} | HUD<=${STATION_PROXIMITY_RANGE}` },
        { label: 'Standard Dock Align', value: `slot<=${DOCKING_SLOT_DOT_MAX} z>=${DOCKING_AHEAD_DOT_MIN} |ux|>=${DOCKING_ROLL_ALIGN_MIN}` },
        { label: 'Forgiving Landing Dock', value: `speed<=${FORGIVING_LANDING_MAX_SPEED} slot<${FORGIVING_LANDING_SLOT_DOT_MAX}` },
      ],
    },
    {
      title: 'MISSIONS & COMBAT RANKS',
      rows: [
        { label: 'Mission 1 (Constrictor)', value: `Score >= ${MISSION1_TRIGGER_SCORE} (G1-G2) | +${(MISSION1_REWARD_CREDITS / 10).toFixed(1)} Cr, +${MISSION_DEBRIEF_SCORE_BONUS} pts` },
        { label: 'Constrictor Ambush & Shields', value: `G${CONSTRICTOR_GALAXY + 1} (${CONSTRICTOR_PLANET_D},${CONSTRICTOR_PLANET_B}) | Non-Mil 0 / Mil /${CONSTRICTOR_DAMAGE_DIVISOR}` },
        { label: 'Mission 2 (Thargoid Plans)', value: `Score >= ${MISSION2_TRIGGER_SCORE} (Galaxy ${MISSION2_TRIGGER_GALAXY + 1}) -> Ceerdi -> Birera` },
        { label: 'Naval Energy Unit Regen', value: `+3 energy/8t (supersedes Extra Energy Unit)` },
        { label: 'Right On Commander Step', value: `Every ${RANK_MILESTONE_STEP} kill points` },
        { label: 'Elite Rank Threshold', value: `${COMBAT_RATINGS[COMBAT_RATINGS.length - 1].score} pts (${COMBAT_RATINGS.length} ranks)` },
      ],
    },
  ];
}

export function getInferredRuleBook(): RuleBookReport {
  const areaMap = new Map<string, AreaParitySummary>();
  let matched = 0;
  let partial = 0;
  let missing = 0;
  let inferredCount = 0;
  const uninferredMatchedKeys: string[] = [];
  const newkindFindings: { key: string; status: string; area: string; note: string }[] = [];

  for (const [key, rawEntry] of Object.entries(PARITY_MANIFEST)) {
    const entry = rawEntry as {
      cFile: string;
      name: string;
      category: string;
      status: 'matched' | 'partial' | 'missing' | 'excluded';
      area: string;
      ruleScope?: 'mechanic' | 'helper';
      notes?: string;
      rule?: ManifestRule;
      newkindIncomplete?: string;
    };

    if (entry.category !== 'gameplay' || entry.status === 'excluded') continue;

    if (entry.status === 'matched') matched++;
    else if (entry.status === 'partial') partial++;
    else if (entry.status === 'missing') missing++;

    let bucket = areaMap.get(entry.area);
    if (!bucket) {
      bucket = {
        area: entry.area,
        matched: 0,
        partial: 0,
        missing: 0,
        total: 0,
        rules: [],
        pendingTodo: [],
      };
      areaMap.set(entry.area, bucket);
    }

    if (entry.status === 'matched') bucket.matched++;
    else if (entry.status === 'partial') bucket.partial++;
    else if (entry.status === 'missing') bucket.missing++;
    bucket.total++;

    if (entry.rule) {
      inferredCount++;
      bucket.rules.push({
        key,
        cFile: entry.cFile,
        cFunction: entry.name,
        status: entry.status,
        area: entry.area,
        title: entry.rule.title,
        summary: entry.rule.summary,
        formula: entry.rule.formula,
        divergence: entry.status === 'partial' ? entry.notes : undefined,
      });
    } else if (entry.status === 'matched' && entry.ruleScope !== 'helper') {
      uninferredMatchedKeys.push(key);
    }

    if (entry.status === 'partial' || entry.status === 'missing') {
      bucket.pendingTodo.push({
        key,
        cFile: entry.cFile,
        cFunction: entry.name,
        status: entry.status,
        area: entry.area,
        notes: entry.notes || '',
        newkindIncomplete: entry.newkindIncomplete,
      });
    }

    if (entry.newkindIncomplete) {
      newkindFindings.push({
        key,
        status: entry.status,
        area: entry.area,
        note: entry.newkindIncomplete,
      });
    }
  }

  const totalGameplay = matched + partial + missing;
  const weightedPct =
    totalGameplay > 0 ? Math.round(((matched + partial * 0.5) / totalGameplay) * 1000) / 10 : 0;

  return {
    totalGameplay,
    matched,
    partial,
    missing,
    weightedPct,
    inferredCount,
    uninferredMatchedKeys,
    areas: Array.from(areaMap.values()),
    newkindFindings,
  };
}

export const SYSTEM_FUNCTION_KEYS: { keyLabel: string; docked: string; flight: string }[] = [
  { keyLabel: 'F1', docked: 'Launch Ship', flight: 'Front View' },
  { keyLabel: 'F2', docked: '—', flight: 'Rear View' },
  { keyLabel: 'F3', docked: '—', flight: 'Left View' },
  { keyLabel: 'F4', docked: 'Equip Ship', flight: 'Right View' },
  { keyLabel: 'F5', docked: 'Galactic Chart', flight: 'Galactic Chart' },
  { keyLabel: 'F6', docked: 'Short-Range Chart', flight: 'Short-Range Chart' },
  { keyLabel: 'F7', docked: 'Planet Data', flight: 'Planet Data' },
  { keyLabel: 'F8', docked: 'Market Prices', flight: 'Market Prices' },
  { keyLabel: 'F9', docked: 'Commander Status', flight: 'Commander Status' },
  { keyLabel: 'F10', docked: 'Inventory', flight: 'Inventory' },
  { keyLabel: 'F11', docked: 'Game Settings', flight: 'Game Settings' },
  { keyLabel: 'CTRL+H', docked: '—', flight: 'Galactic Hyperdrive' },
];

export function getLiveKeyBindingDocs(activeBindings: ControlBindings): { action: string; label: string; keyText: string }[] {
  return CONTROL_ACTION_LIST.map(({ action, label }) => ({
    action,
    label,
    keyText: formatBinding(activeBindings[action]),
  }));
}
