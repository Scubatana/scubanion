import { ApiError, readableMessage } from "~/utils/apiError";

export interface EncounterQr {
	token: string;
	expires_at: string;
}

export interface MeetResult {
	player: { pseudo: string };
	met_at: string;
	new: boolean;
}

export const LOCATION_CONSENT_REQUIRED = "Pour valider une rencontre, Scubanion compare ta position à celle de l'autre joueur. Active « Position géographique » dans les paramètres, puis reviens scanner.";

export function meetMessage(result: MeetResult): string {
	return result.new
		? `Rencontre avec ${result.player.pseudo} validée !`
		: `Ta rencontre avec ${result.player.pseudo} est déjà comptée pour aujourd'hui.`;
}

export function meetErrorMessage(error: unknown): string {
	if (error instanceof ApiError) {
		return error.fields.token ?? error.fields.position ?? Object.values(error.fields)[0] ?? error.message;
	}

	return error instanceof Error && error.message !== "" ? error.message : readableMessage(error);
}
