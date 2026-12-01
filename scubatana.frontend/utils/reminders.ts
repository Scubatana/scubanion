import { localDay } from "~/utils/stepLedger";
import type { Streak, Today } from "~/utils/types";

export const REMINDER_ID = 1;

// Identifiant distinct : la notification de test ne remplace pas le rappel programmé.
export const REMINDER_TEST_ID = 2;

export const REMINDER_TEST_DELAY_MS = 5000;

export const REMINDER_HOUR = 19;

export const DEFAULT_GOAL = 5000;

// En dessous, on ne parle pas de série : « ta série de 1 jour » n'a pas grand sens.
export const STREAK_MIN_DAYS = 2;

export interface Reminder {
	at: Date;
	title: string;
	body: string;
}

function atHour(day: Date, hour: number): Date {
	return new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour, 0, 0, 0);
}

function reachedToday(today: Today | null, steps: number, now: Date): boolean {
	return today !== null && today.date === localDay(now) && steps >= today.goal;
}

// Série qui s'arrêtera le jour du rappel si l'objectif n'est pas atteint (0 si on ne sait pas).
function streakAtStake(ringsTonight: boolean, reached: boolean, streak: Streak | null): number {
	if (streak === null) {
		return 0;
	}

	if (ringsTonight) {
		return streak.active ? 0 : streak.days;
	}

	if (!reached) {
		return 0;
	}

	return streak.active ? streak.days : streak.days + 1;
}

export function nextReminder(now: Date, today: Today | null, steps: number, streak: Streak | null = null, hour = REMINDER_HOUR): Reminder {
	const tonight = atHour(now, hour);
	const tomorrow = atHour(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1), hour);
	const reached = reachedToday(today, steps, now);
	const ringsTonight = now < tonight && !reached;
	const goal = (today?.goal ?? DEFAULT_GOAL).toLocaleString("fr-FR");
	const stake = streakAtStake(ringsTonight, reached, streak);

	if (stake >= STREAK_MIN_DAYS) {
		return {
			at: ringsTonight ? tonight : tomorrow,
			title: "Ta série est en jeu",
			body: `Ta série de ${stake} jours s'arrête ce soir si tu ne fais pas tes ${goal} pas. Ton compagnon compte sur toi !`
		};
	}

	return {
		at: ringsTonight ? tonight : tomorrow,
		title: "Ton compagnon t'attend",
		body: `As-tu fait tes ${goal} pas aujourd'hui ? Une petite marche avant ce soir lui ferait plaisir.`
	};
}

export function parseRemindersEnabled(raw: string | null): boolean {
	return raw === "true";
}
