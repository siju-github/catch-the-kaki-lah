/**
 * Singlish & Plain English Banter Dictionary for Catch the Kaki Lah.
 * Includes 3+ variants per game moment with affectionate kopitiam humor only (no ethnic caricature).
 * Core UI rules, buttons, and prompts always stay in plain English.
 */

export type BanterMoment =
  | 'suspect_innocent_plea'
  | 'suspect_nervous_tell'
  | 'suspect_deflection'
  | 'inspector_opening'
  | 'inspector_lock_in'
  | 'resolution_caught'
  | 'resolution_wrong'
  | 'resolution_timeout';

export interface BanterDictionary {
  singlish: Record<BanterMoment, readonly string[]>;
  english: Record<BanterMoment, readonly string[]>;
}

export const BANTER_DICTIONARY: BanterDictionary = {
  singlish: {
    suspect_innocent_plea: [
      "Confirm plus chop it's not me!",
      "Don't anyhow point ah, got evidence or not?",
      "I whole night drinking kopi-o kosong only, steady lah!",
      "Swear on my kaya toast, my chit is pure authority!",
    ],
    suspect_nervous_tell: [
      "Eh why everybody staring at my chit? My hands sweating only lah!",
      "Wait ah... I forgot what chit I drew just now, don't rush me!",
      "Don't look at my pocket lah, that one is tissue paper packet only!",
      "Aiyo, why so hot tonight? Confirm not guilty ah, maybe...",
    ],
    suspect_deflection: [
      "You check the person next to me first lah, acting super blur!",
      "Don't waste your 45 seconds on me, the real Kaki smiling over there!",
      "Steady bom pi pi, I'm VIP tonight—look at Seat next door!",
      "Wah, your radar spoilt is it? Check the quiet one lah!",
    ],
    inspector_opening: [
      "Inspector on duty! Four suspects at the kopitiam table—who is the Kaki?",
      "Alright kakis, show your eyes! One of you hiding the 0-point chit!",
      "Don't act blur ah! Inspector got 45 seconds to catch the conman!",
    ],
    inspector_lock_in: [
      "Catch you red-handed—no need to act blur!",
      "Confirm plus chop, I lock in this suspect right now!",
      "No more talking! Open your chit and let the whole table see!",
    ],
    resolution_caught: [
      "Case closed! Straight to Changi!",
      "Catch you red-handed—no need to act blur!",
      "Solid lah Inspector! Kaki caught on the spot, authorities makan +100 bonus!",
      "Swee lah! 500 points protected and Case Cracked bonus for all VIPs!",
    ],
    resolution_wrong: [
      "Alamak, wrong person! Kaki already cabut with 500 pts!",
      "Aiyo blur sotong! You arrested a VIP while the Kaki ran off with 500 pts!",
      "Jialat lah! Wrong accusation—Kaki steady-steady pocket your 500 points!",
      "Wa lau eh, VIP kena falsely accused! Kaki laughing all the way to the night market!",
    ],
    resolution_timeout: [
      "Time up liao! Inspector take too long—Kaki cabut with 500 pts!",
      "Alamak, 45 seconds gone! Kaki quietly finished his teh tarik and escaped with 500 pts!",
      "Too slow lah Inspector! Clock hit zero and Kaki walked out with your 500 pts!",
    ],
  },
  english: {
    suspect_innocent_plea: [
      "I promise you, I am one of the high-ranking authorities tonight!",
      "Do not point at me without evidence—my chit is completely clean!",
      "I am sitting calmly with nothing to hide. Look elsewhere, Inspector!",
      "You can trust me 100%; I hold an official authority card this round.",
    ],
    suspect_nervous_tell: [
      "Wait a second... why is everyone staring at my hands like that?",
      "Hold on, let me double-check my card... I am definitely innocent, probably!",
      "Do not mind my nervous tapping, the night market is just warm tonight!",
      "Why are you hovering over my seat? I barely touched the points stack!",
    ],
    suspect_deflection: [
      "Look at the player beside me—they have been unusually quiet all round!",
      "Do not waste your timer on me; the real Thief is grinning across the table!",
      "My alibi is solid. Check the suspect who folded their chit too quickly!",
      "Your instincts are off if you pick me—watch the player avoiding eye contact!",
    ],
    inspector_opening: [
      "The Inspector steps forward! Four hidden chits remain—one belongs to the Thief.",
      "Interrogation begins! Watch each suspect's tells before the 45-second clock runs out.",
      "Only one suspect is the Thief. Lock in your accusation before time expires!",
    ],
    inspector_lock_in: [
      "Accusation locked in! Time to reveal every chit at the table!",
      "I have seen enough—revealing the suspect now!",
      "No more bluffs! Let us turn over the chits and settle the score!",
    ],
    resolution_caught: [
      "Case Cracked! The Inspector caught the Thief and protected all 500 points!",
      "Bullseye! The Thief is apprehended, and every Authority earns a +100 Case Cracked bonus!",
      "Sharp deduction! The Inspector keeps 500 points and the Thief scores zero!",
    ],
    resolution_wrong: [
      "False accusation! You accused an Authority while the Thief escaped with 500 points!",
      "Wrong suspect! The Thief slips away into the night market with the Inspector's 500 points!",
      "Mistaken identity! The Inspector drops to 0 points and the Thief steals all 500!",
    ],
    resolution_timeout: [
      "Time expired! The 45-second deadline passed and the Thief escaped with 500 points!",
      "Clock ran out! Without a locked-in accusation, the Thief claims the 500 points!",
      "Too late! The Inspector hesitated and the Thief slipped away with 500 points!",
    ],
  },
};

export function pickBanterLine(
  moment: BanterMoment,
  singlishEnabled: boolean,
  randomFloat: number
): string {
  const pool = singlishEnabled
    ? BANTER_DICTIONARY.singlish[moment]
    : BANTER_DICTIONARY.english[moment];
  const index = Math.min(pool.length - 1, Math.floor(Math.max(0, randomFloat) * pool.length));
  return pool[index];
}
