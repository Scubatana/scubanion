import { ApiError, readableMessage } from "~/utils/apiError";
import type { Companion } from "~/utils/types";

export interface EncounterQr {
	token: string;
	expires_at: string;
}

export interface MeetResult {
	player: { pseudo: string };
	met_at: string;
	new: boolean;
	reward_xp: number;
	companion: Companion | null;
}

export const LOCATION_CONSENT_REQUIRED = "Active ta position pour valider une rencontre.";

export function meetMessage(result: MeetResult): string {
	if (!result.new) {
		return `Ta rencontre avec ${result.player.pseudo} est déjà comptée pour aujourd'hui.`;
	}

	const validated = `Rencontre avec ${result.player.pseudo} validée !`;

	return result.reward_xp > 0 ? `${validated} +${result.reward_xp} XP` : validated;
}

export function meetErrorMessage(error: unknown): string {
	if (error instanceof ApiError) {
		return error.fields.token ?? error.fields.position ?? Object.values(error.fields)[0] ?? error.message;
	}

	return error instanceof Error && error.message !== "" ? error.message : readableMessage(error);
}
