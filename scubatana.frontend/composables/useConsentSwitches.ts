import { App } from "@capacitor/app";
import { openSensorSettings, sensorAccess, type ConsentKind } from "~/utils/permissions";

const KINDS: ConsentKind[] = ["steps", "location"];

let listening = false;

export function useConsentSwitches() {
	const { consents, ensureLoaded, setStepsConsent, setLocationConsent } = useConsents();
	const blocked = useState<ConsentKind | null>("consent-switches.blocked", () => null);
	const awaitingSettings = useState<ConsentKind | null>("consent-switches.awaiting", () => null);
	const busy = useState("consent-switches.busy", () => false);

	function setConsent(kind: ConsentKind, enabled: boolean): Promise<void> {
		return kind === "steps" ? setStepsConsent(enabled) : setLocationConsent(enabled);
	}

	async function sync(): Promise<void> {
		const current = await ensureLoaded();

		for (const kind of KINDS) {
			const access = await sensorAccess(kind, false);

			if (current[kind] && access === "denied") {
				await setConsent(kind, false);
			} else if (!current[kind] && awaitingSettings.value === kind && access === "granted") {
				await setConsent(kind, true);
			}
		}

		awaitingSettings.value = null;
	}

	async function toggle(kind: ConsentKind): Promise<void> {
		if (busy.value) {
			return;
		}

		busy.value = true;

		try {
			if (consents.value[kind]) {
				await setConsent(kind, false);
			} else if (["granted", "unsupported"].includes(await sensorAccess(kind, true))) {
				await setConsent(kind, true);
			} else {
				blocked.value = kind;
			}
		} finally {
			busy.value = false;
		}
	}

	async function openSettings(): Promise<void> {
		const kind = blocked.value;
		awaitingSettings.value = kind;
		blocked.value = null;

		if (kind !== null) {
			await openSensorSettings(kind);
		}
	}

	function dismiss(): void {
		blocked.value = null;
	}

	async function listen(): Promise<void> {
		if (listening) {
			return;
		}

		listening = true;
		await App.addListener("resume", () => void useConsentSwitches().sync().catch(() => undefined));
	}

	return { consents, blocked, busy, sync, toggle, openSettings, dismiss, listen };
}
