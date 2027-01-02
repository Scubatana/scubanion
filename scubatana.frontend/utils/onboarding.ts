import { latestBirthDate } from "~/utils/labels";

export const MINIMUM_AGE = 15;

export const PSEUDO_MIN = 3;

export const PSEUDO_MAX = 20;

export const CODE_LENGTH = 6;

export const PROFILE_STEPS = ["pseudo", "birth_date", "gender", "ambition"] as const;

export type ProfileStep = (typeof PROFILE_STEPS)[number];

export interface DateParts {
	day: string;
	month: string;
	year: string;
}

export function emptyDate(): DateParts {
	return { day: "", month: "", year: "" };
}

export function datePartsOf(isoDate: string | null): DateParts {
	const [year, month, day] = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate ?? "")?.slice(1) ?? [];

	return year && month && day ? { day, month, year } : emptyDate();
}

export function isEmail(value: string): boolean {
	return /^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/.test(value.trim());
}

export function codeDigits(value: string): string {
	return value.replace(/\D/g, "").slice(0, CODE_LENGTH);
}

export function pseudoReady(pseudo: string): boolean {
	const length = pseudo.trim().length;

	return length >= PSEUDO_MIN && length <= PSEUDO_MAX;
}

export function isoBirthDate(parts: DateParts): string | null {
	if (!/^\d{1,2}$/.test(parts.day) || !/^\d{1,2}$/.test(parts.month) || !/^\d{4}$/.test(parts.year)) {
		return null;
	}

	const day = Number(parts.day);
	const month = Number(parts.month);
	const year = Number(parts.year);
	const date = new Date(Date.UTC(year, month - 1, day));

	if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
		return null;
	}

	return `${parts.year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function birthDateError(parts: DateParts, today: Date): string {
	if (parts.year.length < 4) {
		return "";
	}

	const iso = isoBirthDate(parts);

	if (iso === null) {
		return "Cette date n'existe pas.";
	}

	if (iso <= "1900-01-01") {
		return "Vérifie l'année.";
	}

	return iso > latestBirthDate(today, MINIMUM_AGE) ? `Il faut avoir au moins ${MINIMUM_AGE} ans pour jouer.` : "";
}

export function birthDateReady(parts: DateParts, today: Date): boolean {
	return isoBirthDate(parts) !== null && birthDateError(parts, today) === "";
}

export function stepOfField(field: string): number {
	return PROFILE_STEPS.indexOf(field as ProfileStep);
}
