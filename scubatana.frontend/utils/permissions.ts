import { openLocationSettings, positionAccess, positionPermission } from "~/utils/geolocation";
import { openStepSettings, stepPermission, stepPermissionGranted, stepSensorAvailable } from "~/utils/stepCounter";

export type ConsentKind = "steps" | "location";

export type SensorAccess = "granted" | "prompt" | "denied" | "unsupported";

export const SETTINGS_PROMPTS: Record<ConsentKind, { title: string; text: string }> = {
	steps: {
		title: "Activité physique refusée",
		text: "Autorise « Activité physique » dans les réglages de l'app."
	},
	location: {
		title: "Localisation refusée",
		text: "Autorise la « Position exacte » dans les réglages de l'app."
	}
};

export function accessOf(state: string): SensorAccess {
	if (state === "granted" || state === "unsupported") {
		return state;
	}

	return state === "prompt" ? "prompt" : "denied";
}

async function currentState(kind: ConsentKind): Promise<string> {
	if (kind === "location") {
		return positionPermission();
	}

	return (await stepSensorAvailable()) ? stepPermission() : "unsupported";
}

export async function sensorAccess(kind: ConsentKind, askIfNeeded: boolean): Promise<SensorAccess> {
	const current = accessOf(await currentState(kind));

	if (!askIfNeeded || current === "granted" || current === "unsupported") {
		return current;
	}

	const granted = kind === "location" ? (await positionAccess(true)) === "granted" : await stepPermissionGranted(true);

	return granted ? "granted" : "denied";
}

export async function openSensorSettings(kind: ConsentKind): Promise<void> {
	await (kind === "location" ? openLocationSettings() : openStepSettings());
}
