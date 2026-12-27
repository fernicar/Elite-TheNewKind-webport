import { Commander, GalaxySeed } from '../types';
import { find_planet_number, getGalaxySeedForNumber, name_planet, waggle_galaxy, capitalise_name } from './planet';

export const MISSION1_TRIGGER_SCORE = 256;
export const MISSION2_TRIGGER_SCORE = 1280;
export const MISSION2_TRIGGER_GALAXY = 2; // 0-indexed Galaxy 3
export const RANK_MILESTONE_STEP = 256;
export const MISSION1_REWARD_CREDITS = 50000; // 5000.0 Cr
export const MISSION_DEBRIEF_SCORE_BONUS = 256;

export const MISSION1_BRIEF_A =
  "Greetings Commander, I am Captain Curruthers of " +
  "Her Majesty's Space Navy and I beg a moment of your " +
  "valuable time.  We would like you to do a little job " +
  "for us.  The ship you see here is a new model, the " +
  "Constrictor, equiped with a top secret new shield " +
  "generator.  Unfortunately it's been stolen.";

export const MISSION1_BRIEF_B =
  "It went missing from our ship yard on Xeer five months ago " +
  "and was last seen at Reesdice. Your mission should you decide " +
  "to accept it, is to seek and destroy this ship. You are " +
  "cautioned that only Military Lasers will get through the new " +
  "shields and that the Constrictor is fitted with an E.C.M. " +
  "System. Good Luck, Commander. ---MESSAGE ENDS.";

export const MISSION1_BRIEF_C =
  "It went missing from our ship yard on Xeer five months ago " +
  "and is believed to have jumped to this galaxy. " +
  "Your mission should you decide to accept it, is to seek and " +
  "destroy this ship. You are cautioned that only Military Lasers " +
  "will get through the new shields and that the Constrictor is " +
  "fitted with an E.C.M. System. Good Luck, Commander. ---MESSAGE ENDS.";

export const MISSION1_DEBRIEF =
  "There will always be a place for you in Her Majesty's Space Navy. " +
  "And maybe sooner than you think... ---MESSAGE ENDS.";

export const MISSION2_BRIEF_A =
  "Attention Commander, I am Captain Fortesque of Her Majesty's Space Navy. " +
  "We have need of your services again. If you would be so good as to go to " +
  "Ceerdi you will be briefed. If succesful, you will be rewarded." +
  "---MESSAGE ENDS.";

export const MISSION2_BRIEF_B =
  "Good Day Commander. I am Agent Blake of Naval Intelligence. As you know, " +
  "the Navy have been keeping the Thargoids off your ass out in deep space " +
  "for many years now. Well the situation has changed. Our boys are ready " +
  "for a push right to the home system of those murderers.";

export const MISSION2_BRIEF_C =
  "I have obtained the defence plans for their Hive Worlds. The beetles " +
  "know we've got something but not what. If I transmit the plans to our " +
  "base on Birera they'll intercept the transmission. I need a ship to " +
  "make the run. You're elected. The plans are unipulse coded within " +
  "this transmission. You will be paid. Good luck Commander. ---MESSAGE ENDS.";

export const MISSION2_DEBRIEF =
  "You have served us well and we shall remember. " +
  "We did not expect the Thargoids to find out about you." +
  "For the moment please accept this Navy Extra Energy Unit as payment. " +
  "---MESSAGE ENDS.";

// Exact mission1_pdesc[] table from missions.c:63-77
export const MISSION1_RUMORS: readonly string[] = [
  "THE CONSTRICTOR WAS LAST SEEN AT REESDICE, COMMANDER.",
  "A STRANGE LOOKING SHIP LEFT HERE A WHILE BACK. LOOKED BOUND FOR AREXE.",
  "YEP, AN UNUSUAL NEW SHIP HAD A GALACTIC HYPERDRIVE FITTED HERE, USED IT TOO.",
  "I HEAR A WEIRD LOOKING SHIP WAS SEEN AT ERRIUS.",
  "THIS STRANGE SHIP DEHYPED HERE FROM NOWHERE, SUN SKIMMED AND JUMPED. I HEAR IT WENT TO INBIBE.",
  "ROGUE SHIP WENT FOR ME AT AUSAR. MY LASERS DIDN'T EVEN SCRATCH ITS HULL.",
  "OH DEAR ME YES. A FRIGHTFUL ROGUE WITH WHAT I BELIEVE YOU PEOPLE CALL A LEAD POSTERIOR SHOT UP LOTS OF THOSE BEASTLY PIRATES AND WENT TO USLERI.",
  "YOU CAN TACKLE THE VICIOUS SCOUNDREL IF YOU LIKE. HE'S AT ORARRA.",
  "THERE'S A REAL DEADLY PIRATE OUT THERE.",
  "BOY ARE YOU IN THE WRONG GALAXY!",
  "COMING SOON: ELITE - DARKNESS FALLS.",
];

const G2_ERRIUS_CLUE_PNUMS = new Set([32, 68, 164, 220, 106, 16, 162, 3, 107, 26, 192, 184, 5]);

// Exact NO_OF_RANKS = 9 rating[] table from docked.c:448-461
export const COMBAT_RATINGS: readonly { score: number; title: string }[] = [
  { score: 0x0000, title: "Harmless" },
  { score: 0x0008, title: "Mostly Harmless" },
  { score: 0x0010, title: "Poor" },
  { score: 0x0020, title: "Average" },
  { score: 0x0040, title: "Above Average" },
  { score: 0x0080, title: "Competent" },
  { score: 0x0200, title: "Dangerous" },
  { score: 0x0A00, title: "Deadly" },
  { score: 0x1900, title: "---- E L I T E ---" },
];

export function getCommanderRating(score: number): string {
  let title = COMBAT_RATINGS[0].title;
  for (const rank of COMBAT_RATINGS) {
    if (score >= rank.score) {
      title = rank.title;
    }
  }
  return title;
}

export function getRumorByGalaxyAndPnum(galaxyNumber: number, pnum: number): string | null {
  if (galaxyNumber === 0) {
    if (pnum === 150) return MISSION1_RUMORS[0];
    if (pnum === 36) return MISSION1_RUMORS[1];
    if (pnum === 28) return MISSION1_RUMORS[2];
    return null;
  }

  if (galaxyNumber === 1) {
    if (G2_ERRIUS_CLUE_PNUMS.has(pnum)) return MISSION1_RUMORS[3];
    if (pnum === 253) return MISSION1_RUMORS[4];
    if (pnum === 79) return MISSION1_RUMORS[5];
    if (pnum === 53) return MISSION1_RUMORS[6];
    if (pnum === 118) return MISSION1_RUMORS[7];
    if (pnum === 193) return MISSION1_RUMORS[8];
    return null;
  }

  if (galaxyNumber === 2 && pnum === 101) {
    return MISSION1_RUMORS[9];
  }

  return null;
}

export function isSamePlanetSeed(a: GalaxySeed, b: GalaxySeed): boolean {
  return (
    a.a === b.a &&
    a.b === b.b &&
    a.c === b.c &&
    a.d === b.d &&
    a.e === b.e &&
    a.f === b.f
  );
}

/**
 * Port of missions.c:mission_planet_desc().
 * Returns Mission 1 Constrictor rumors when docked at a clue planet OR once unlocked by visiting/docking there.
 * Unvisited rumor planets never leak ahead of time.
 */
export function mission_planet_desc(
  planet: GalaxySeed,
  galaxySeed: GalaxySeed,
  galaxyNumber: number,
  docked: boolean,
  dockedPlanet: GalaxySeed,
  mission: number = 1,
  unlockedIntel?: { galaxy: number; d: number; b: number }[]
): string | null {
  if (mission !== 1) return null;

  const isDockedHere = docked && isSamePlanetSeed(planet, dockedPlanet);
  const isUnlockedHere = Boolean(
    unlockedIntel?.some(entry => entry.galaxy === galaxyNumber && entry.d === planet.d && entry.b === planet.b)
  );
  if (!isDockedHere && !isUnlockedHere) return null;

  const pnum = find_planet_number(planet, galaxySeed);
  if (pnum < 0) return null;

  return getRumorByGalaxyAndPnum(galaxyNumber, pnum);
}

export interface UnlockedNavalIntelTarget {
  planet: GalaxySeed;
  galaxyNumber: number;
  galaxySeed: GalaxySeed;
  name: string;
  rumor: string;
}

function findPlanetByCoords(galaxySeed: GalaxySeed, d: number, b: number): GalaxySeed | null {
  const glx = { ...galaxySeed };
  for (let i = 0; i < 256; i++) {
    if (glx.d === d && glx.b === b) {
      return { ...glx };
    }
    waggle_galaxy(glx);
    waggle_galaxy(glx);
    waggle_galaxy(glx);
    waggle_galaxy(glx);
  }
  return null;
}

/**
 * Returns the active unlocked Naval Intel target for the [NAVAL INTEL] chart button.
 * Prefers the current docked planet if it carries a Mission 1 rumor; otherwise returns
 * the most recently unlocked rumor planet so the player can re-read intel anytime without
 * disturbing their selected hyperspacePlanet target.
 */
export function getActiveUnlockedNavalIntel(
  commander: Commander,
  dockedPlanet: GalaxySeed,
  docked: boolean
): UnlockedNavalIntelTarget | null {
  if (commander.mission !== 1) return null;

  if (docked) {
    const dockedRumor = mission_planet_desc(
      dockedPlanet,
      commander.galaxy,
      commander.galaxyNumber,
      true,
      dockedPlanet,
      commander.mission,
      commander.unlockedIntel
    );
    if (dockedRumor) {
      return {
        planet: dockedPlanet,
        galaxyNumber: commander.galaxyNumber,
        galaxySeed: commander.galaxy,
        name: capitalise_name(name_planet(dockedPlanet)),
        rumor: dockedRumor,
      };
    }
  }

  const unlocked = commander.unlockedIntel;
  if (!unlocked || unlocked.length === 0) return null;

  for (let i = unlocked.length - 1; i >= 0; i--) {
    const entry = unlocked[i];
    const targetSeed = getGalaxySeedForNumber(commander.galaxy, commander.galaxyNumber, entry.galaxy);
    const found = findPlanetByCoords(targetSeed, entry.d, entry.b);
    if (!found) continue;
    const pnum = find_planet_number(found, targetSeed);
    const rumor = pnum >= 0 ? getRumorByGalaxyAndPnum(entry.galaxy, pnum) : null;
    if (rumor) {
      return {
        planet: found,
        galaxyNumber: entry.galaxy,
        galaxySeed: targetSeed,
        name: capitalise_name(name_planet(found)),
        rumor,
      };
    }
  }

  return null;
}

// Returns the text if a mission event is triggered, otherwise null.
export function checkMissionBrief(
  commander: Commander,
  dockedPlanet: GalaxySeed
): { text: string; type: 'BRIEF' | 'DEBRIEF'; missionId: number } | null {
  // Mission 1: Constrictor
  if (commander.mission === 0 && commander.score >= MISSION1_TRIGGER_SCORE && commander.galaxyNumber < 2) {
    const text = MISSION1_BRIEF_A + "\n\n" + (commander.galaxyNumber === 0 ? MISSION1_BRIEF_B : MISSION1_BRIEF_C);
    return { text, type: 'BRIEF', missionId: 1 };
  }

  if (commander.mission === 2) {
    return { text: MISSION1_DEBRIEF, type: 'DEBRIEF', missionId: 3 };
  }

  // Mission 2: Thargoids
  if (
    commander.mission === 3 &&
    commander.score >= MISSION2_TRIGGER_SCORE &&
    commander.galaxyNumber === MISSION2_TRIGGER_GALAXY
  ) {
    return { text: MISSION2_BRIEF_A, type: 'BRIEF', missionId: 4 };
  }

  if (commander.mission === 4 && dockedPlanet.d === 215 && dockedPlanet.b === 84) {
    const text = MISSION2_BRIEF_B + "\n\n" + MISSION2_BRIEF_C;
    return { text, type: 'BRIEF', missionId: 5 };
  }

  if (commander.mission === 5 && dockedPlanet.d === 63 && dockedPlanet.b === 72) {
    return { text: MISSION2_DEBRIEF, type: 'DEBRIEF', missionId: 6 };
  }

  return null;
}
