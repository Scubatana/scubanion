import { localDay } from "~/utils/stepLedger";
import type { Today } from "~/utils/types";

export const REMINDER_ID = 1;

export const REMINDER_HOUR = 19;

export const DEFAULT_GOAL = 5000;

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

export function nextReminder(now: Date, today: Today | null, steps: number, hour = REMINDER_HOUR): Reminder {
	const tonight = atHour(now, hour);
	const tomorrow = atHour(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1), hour);
	const at = now < tonight && !reachedToday(today, steps, now) ? tonight : tomorrow;
	const goal = today?.goal ?? DEFAULT_GOAL;

	return {
		at,
		title: "Ton compagnon t'attend",
		body: `As-tu fait tes ${goal.toLocaleString("fr-FR")} pas aujourd'hui ? Une petite marche avant ce soir lui ferait plaisir.`
	};
}

export function parseRemindersEnabled(raw: string | null): boolean {
	return raw === "true";
}
