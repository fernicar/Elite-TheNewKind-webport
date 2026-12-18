
import { Commander, GalaxySeed } from '../types';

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

// Returns the text if a mission event is triggered, otherwise null.
export function checkMissionBrief(commander: Commander, dockedPlanet: GalaxySeed): { text: string, type: 'BRIEF' | 'DEBRIEF', missionId: number } | null {
    // Mission 1: Constrictor
    if (commander.mission === 0 && commander.score >= 256 && commander.galaxyNumber < 2) {
        const text = MISSION1_BRIEF_A + "\n\n" + (commander.galaxyNumber === 0 ? MISSION1_BRIEF_B : MISSION1_BRIEF_C);
        return { text, type: 'BRIEF', missionId: 1 };
    }

    if (commander.mission === 2) {
        return { text: MISSION1_DEBRIEF, type: 'DEBRIEF', missionId: 3 };
    }

    // Mission 2: Thargoids
    if (commander.mission === 3 && commander.score >= 1280 && commander.galaxyNumber === 2) {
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
