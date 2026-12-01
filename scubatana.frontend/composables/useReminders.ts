import { Capacitor } from "@capacitor/core";
import { LocalNotifications } from "@capacitor/local-notifications";
import { Preferences } from "@capacitor/preferences";
import { nextReminder, parseRemindersEnabled, REMINDER_ID, REMINDER_TEST_DELAY_MS, REMINDER_TEST_ID } from "~/utils/reminders";

const REMINDERS_KEY_PREFIX = "reminders.";

// Rappel du soir (APP-12) : une seule notification locale par jour, programmée sur le téléphone, sans serveur de push.
export function useReminders() {
	const enabled = useState<boolean>("reminders-enabled", () => false);
	const loadedOwner = useState<number | null>("reminders-owner", () => null);
	const supported = Capacitor.isNativePlatform();

	function currentPlayerId(): number | null {
		return usePlayer().player.value?.id ?? useSession().playerId.value;
	}

	function storageKey(): string | null {
		const playerId = currentPlayerId();

		return playerId === null ? null : `${REMINDERS_KEY_PREFIX}${playerId}`;
	}

	async function ensureLoaded(): Promise<boolean> {
		const playerId = currentPlayerId();
		const key = storageKey();

		if (key === null || loadedOwner.value === playerId) {
			return enabled.value;
		}

		enabled.value = parseRemindersEnabled((await Preferences.get({ key })).value);
		loadedOwner.value = playerId;

		return enabled.value;
	}

	async function persist(next: boolean): Promise<void> {
		enabled.value = next;
		const key = storageKey();

		if (key !== null) {
			loadedOwner.value = currentPlayerId();
			await Preferences.set({ key, value: String(next) });
		}
	}

	async function cancel(): Promise<void> {
		if (supported) {
			await LocalNotifications.cancel({ notifications: [{ id: REMINDER_ID }] }).catch(() => undefined);
		}
	}

	async function refresh(now = new Date()): Promise<void> {
		if (!supported || !(await ensureLoaded())) {
			return;
		}

		const { today, streak } = usePlayer();
		const reminder = nextReminder(now, today.value, useSteps().displayedSteps.value, streak.value);

		await cancel();
		await LocalNotifications.schedule({
			notifications: [{ id: REMINDER_ID, title: reminder.title, body: reminder.body, schedule: { at: reminder.at, allowWhileIdle: true } }]
		}).catch(() => undefined);
	}

	async function permissionGranted(): Promise<boolean> {
		const current = await LocalNotifications.checkPermissions();

		if (current.display === "granted") {
			return true;
		}

		return (await LocalNotifications.requestPermissions()).display === "granted";
	}

	// Faux si le téléphone refuse l'autorisation : le rappel reste alors désactivé.
	async function setEnabled(next: boolean): Promise<boolean> {
		if (!supported) {
			return false;
		}

		await ensureLoaded();

		if (next && !(await permissionGranted())) {
			await persist(false);
			return false;
		}

		await persist(next);

		if (next) {
			await refresh();
		} else {
			await cancel();
		}

		return true;
	}

	// Envoie le rappel tel qu'il partirait maintenant, quelques secondes plus tard, pour vérifier les notifications sur le téléphone.
	async function sendTest(now = new Date()): Promise<boolean> {
		if (!supported || !(await permissionGranted())) {
			return false;
		}

		const { today, streak } = usePlayer();
		const reminder = nextReminder(now, today.value, useSteps().displayedSteps.value, streak.value);

		await LocalNotifications.schedule({
			notifications: [{ id: REMINDER_TEST_ID, title: reminder.title, body: reminder.body, schedule: { at: new Date(now.getTime() + REMINDER_TEST_DELAY_MS), allowWhileIdle: true } }]
		});

		return true;
	}

	async function reset(): Promise<void> {
		await cancel();
		enabled.value = false;
		loadedOwner.value = null;
	}

	async function discard(): Promise<void> {
		const key = storageKey();
		await reset();

		if (key !== null) {
			await Preferences.remove({ key });
		}
	}

	return { enabled, supported, ensureLoaded, setEnabled, refresh, sendTest, reset, discard };
}
