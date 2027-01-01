import { LOCATION_CONSENT_REQUIRED, type EncounterQr, type MeetResult } from "~/utils/encounters";
import { currentPosition } from "~/utils/geolocation";

export function useEncounters() {
	async function fetchQr(): Promise<EncounterQr> {
		return useApi().get<EncounterQr>("/me/encounters/qr");
	}

	async function meet(token: string): Promise<MeetResult> {
		if (!(await useConsents().ensureLoaded()).location) {
			throw new Error(LOCATION_CONSENT_REQUIRED);
		}

		const position = await currentPosition(true).catch(() => null);
		const result = await useApi().post<MeetResult>("/me/encounters", { token: token.trim(), ...(position ?? {}) });
		const { companion } = usePlayer();
		companion.value = result.companion ?? companion.value;
		void useQuests().load().catch(() => undefined);

		return result;
	}

	return { fetchQr, meet };
}
