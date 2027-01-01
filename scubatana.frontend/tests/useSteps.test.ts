import { mockNuxtImport } from "@nuxt/test-utils/runtime";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { localDay } from "~/utils/stepLedger";

const { navigateTo } = vi.hoisted(() => ({ navigateTo: vi.fn() }));

const mocks = vi.hoisted(() => ({
	httpRequest: vi.fn(),
	storage: new Map<string, string>(),
	available: true,
	granted: true,
	recorded: [] as { start: number; steps: number }[],
	recordedReady: Promise.resolve() as Promise<void>,
	emit: null as ((count: number) => void) | null,
	appListeners: {} as Record<string, () => void>
}));

vi.mock("~/utils/http", () => ({ httpRequest: mocks.httpRequest }));

vi.mock("@capacitor/preferences", () => ({
	Preferences: {
		get: async ({ key }: { key: string }) => ({ value: mocks.storage.get(key) ?? null }),
		set: async ({ key, value }: { key: string; value: string }) => {
			mocks.storage.set(key, value);
		},
		remove: async ({ key }: { key: string }) => {
			mocks.storage.delete(key);
		}
	}
}));

vi.mock("@capacitor/app", () => ({
	App: {
		addListener: async (event: string, listener: () => void) => {
			mocks.appListeners[event] = listener;

			return { remove: async () => undefined };
		}
	}
}));

vi.mock("~/utils/stepCounter", () => ({
	stepSensorAvailable: async () => mocks.available,
	stepPermissionGranted: async () => mocks.granted,
	watchSteps: async (onCount: (count: number) => void) => {
		mocks.emit = onCount;

		return async () => {
			mocks.emit = null;
		};
	},
	readRecordedSteps: async () => {
		await mocks.recordedReady;

		return mocks.recorded;
	}
}));

mockNuxtImport("navigateTo", () => navigateTo);

const lea = { id: 7, email: "lea@example.com", pseudo: "Lea", birth_date: "2004-05-12", gender: null, ambition: "fitness" as const, profile_completed: true, stats: { total_steps: 0, quests_done: 0, friends_count: 0 } };

function answerSyncWith(steps: number): void {
	mocks.httpRequest.mockResolvedValue({ status: 200, data: { today: { date: "2026-10-13", steps, goal: 5000 }, streak: { days: 0, active: false }, total_steps: steps } });
}

async function settle(): Promise<void> {
	await new Promise((resolve) => setTimeout(resolve, 0));
}

describe("useSteps", () => {
	beforeEach(async () => {
		await useSteps().reset();
		mocks.httpRequest.mockReset();
		navigateTo.mockReset();
		mocks.storage.clear();
		mocks.available = true;
		mocks.granted = true;
		mocks.recorded = [];
		mocks.recordedReady = Promise.resolve();
		clearNuxtState();
		usePlayer().player.value = { ...lea };
		usePlayer().today.value = { date: "2026-10-13", steps: 0, goal: 5000 };
		mocks.storage.set("consents.7", JSON.stringify({ steps: true, location: true }));
		await useSession().open("jeton-1", true);
	});

	// En premier : les écouteurs de l'app ne sont posés qu'une fois, un test précédent les aurait déjà posés.
	it.each(["without a step sensor", "without the consent"])("moves on to the next day when the player comes back %s", async (reason) => {
		mocks.available = reason !== "without a step sensor";
		mocks.storage.set("consents.7", JSON.stringify({ steps: reason !== "without the consent", location: true }));
		await useSteps().start(true);
		const day = localDay(new Date());
		mocks.httpRequest.mockResolvedValue({ status: 200, data: { player: lea, companion: null, today: { date: day, steps: 0, goal: 5000 }, streak: null } });

		mocks.appListeners.resume?.();
		await vi.waitFor(() => expect(usePlayer().today.value?.date).toBe(day));

		expect(useSteps().status.value).not.toBe("tracking");
	});

	it("says so when the phone has no step sensor or the permission is refused", async () => {
		mocks.available = false;
		await useSteps().start(true);
		expect(useSteps().status.value).toBe("unavailable");

		mocks.available = true;
		mocks.granted = false;
		await useSteps().start(true);
		expect(useSteps().status.value).toBe("denied");
	});

	it("does not start counting when physical activity consent was revoked", async () => {
		mocks.storage.set("consents.7", JSON.stringify({ steps: false, location: true }));

		await useSteps().start(true);

		expect(useSteps().status.value).toBe("idle");
		expect(mocks.emit).toBeNull();
	});

	it("starts again by itself when the player comes back from the settings with the permission granted", async () => {
		mocks.granted = false;
		await useSteps().start(true);

		mocks.granted = true;
		mocks.appListeners.resume();
		await settle();

		expect(useSteps().status.value).toBe("tracking");
	});

	it("drops the steps of the day before when the player comes back the next day without walking", async () => {
		await useSteps().start(true);
		const day = localDay(new Date());
		usePlayer().today.value = { date: "2026-10-13", steps: 9000, goal: 5000 };
		mocks.httpRequest.mockResolvedValue({ status: 200, data: { player: lea, companion: null, today: { date: day, steps: 0, goal: 5000 }, streak: { days: 0, active: false } } });

		mocks.appListeners.resume();
		await vi.waitFor(() => expect(usePlayer().today.value?.date).toBe(day));

		expect(useSteps().displayedSteps.value).toBe(0);

		mocks.httpRequest.mockClear();
		mocks.appListeners.resume();
		await settle();

		expect(mocks.httpRequest).not.toHaveBeenCalled();
	});

	it("shows steps the moment they are walked and sends the total with the identifier of the phone", async () => {
		answerSyncWith(120);
		const steps = useSteps();
		await steps.start(true);

		mocks.emit?.(5000);
		await settle();
		mocks.emit?.(5120);
		await settle();

		const [method, url, , body] = mocks.httpRequest.mock.calls[0];
		expect(method).toBe("POST");
		expect(url).toMatch(/\/api\/me\/steps$/);
		expect(body.device_id).toMatch(/^[A-Za-z0-9-]{8,64}$/);
		expect(body.days).toHaveLength(1);
		expect(body.days[0].steps).toBe(120);
		expect(steps.displayedSteps.value).toBe(120);
	});

	it("shows the companion as the server computed it after the steps were sent", async () => {
		const companion = { name: "Scubanion", species: "scuba", color: "ocean", accessories: [], level: 2, xp: 70, xp_for_next_level: 2000, mood: 80, health: 60 };
		mocks.httpRequest.mockResolvedValue({ status: 200, data: { today: { date: "2026-10-13", steps: 120, goal: 5000 }, streak: { days: 0, active: false }, total_steps: 120, companion } });
		const steps = useSteps();
		await steps.start(true);

		mocks.emit?.(5000);
		await settle();
		mocks.emit?.(5120);
		await settle();

		expect(usePlayer().companion.value).toEqual(companion);
	});

	it("keeps showing the steps while the server is unreachable and sends them when the app is left", async () => {
		mocks.httpRequest.mockRejectedValue(new TypeError("Failed to fetch"));
		const steps = useSteps();
		await steps.start(true);
		mocks.emit?.(100);
		await settle();
		mocks.emit?.(340);
		await settle();

		expect(steps.displayedSteps.value).toBe(240);

		answerSyncWith(240);
		mocks.appListeners.pause();
		await settle();

		expect(mocks.httpRequest.mock.calls.at(-1)?.[3].days[0].steps).toBe(240);
		expect(steps.displayedSteps.value).toBe(240);
	});

	it("catches up with the steps recorded while the app was closed when it opens", async () => {
		answerSyncWith(0);
		const steps = useSteps();
		await steps.start(true);
		await steps.reset();
		usePlayer().player.value = { ...lea };
		mocks.httpRequest.mockClear();
		mocks.recorded = [{ start: Date.now() + 60000, steps: 1800 }];
		answerSyncWith(1800);

		await steps.start(true);

		expect(mocks.httpRequest.mock.calls[0][3].days[0].steps).toBe(1800);
	});

	it("counts the steps walked while the app was closed once, even when the sensor speaks before they are read", async () => {
		answerSyncWith(0);
		const today = localDay(new Date());
		mocks.storage.set("steps.ledger.7", JSON.stringify({ lastSensorCount: 50000, lastReadingDay: today, since: Date.now() - 60000, days: { [today]: 1000 }, synced: {} }));
		mocks.recorded = [{ start: Date.now(), steps: 3000 }];
		let read: () => void = () => undefined;
		mocks.recordedReady = new Promise((resolve) => {
			read = resolve;
		});
		const steps = useSteps();

		const started = steps.start(true);
		await vi.waitFor(() => expect(mocks.emit).not.toBeNull());
		mocks.emit?.(52000);
		await settle();
		read();
		await started;
		mocks.emit?.(52001);
		await settle();

		expect(JSON.parse(mocks.storage.get("steps.ledger.7") ?? "{}").days[today]).toBe(3001);
	});

	it("does not add the steps again when they are read before the first word of the sensor", async () => {
		answerSyncWith(0);
		const today = localDay(new Date());
		mocks.storage.set("steps.ledger.7", JSON.stringify({ lastSensorCount: 50000, lastReadingDay: today, since: Date.now() - 60000, days: { [today]: 1000 }, synced: {} }));
		mocks.recorded = [{ start: Date.now(), steps: 3000 }];
		const steps = useSteps();

		await steps.start(true);
		mocks.emit?.(52000);
		await settle();
		mocks.emit?.(52001);
		await settle();

		expect(JSON.parse(mocks.storage.get("steps.ledger.7") ?? "{}").days[today]).toBe(3001);
	});

	it("does not add the steps again when the sensor first repeats an old count", async () => {
		answerSyncWith(0);
		const today = localDay(new Date());
		mocks.storage.set("steps.ledger.7", JSON.stringify({ lastSensorCount: 50000, lastReadingDay: today, since: Date.now() - 60000, days: { [today]: 1000 }, synced: {} }));
		mocks.recorded = [{ start: Date.now(), steps: 3000 }];
		const steps = useSteps();

		await steps.start(true);

		for (const count of [50200, 52000, 52001]) {
			mocks.emit?.(count);
			await settle();
		}

		expect(JSON.parse(mocks.storage.get("steps.ledger.7") ?? "{}").days[today]).toBe(3001);
	});

	it("keeps the steps of the morning when the phone only recorded those walked after a new login", async () => {
		answerSyncWith(0);
		const today = localDay(new Date());
		mocks.storage.set("steps.ledger.7", JSON.stringify({ lastSensorCount: 50000, lastReadingDay: today, since: Date.now() - 60000, days: { [today]: 5000 }, synced: {} }));
		mocks.recorded = [{ start: Date.now(), steps: 6000 }];
		const steps = useSteps();

		await steps.start(true);
		mocks.emit?.(56000);
		await settle();

		expect(JSON.parse(mocks.storage.get("steps.ledger.7") ?? "{}").days[today]).toBe(11000);
	});

	it("lets the quests wait until the steps walked while the app was closed are sent", async () => {
		answerSyncWith(0);
		const steps = useSteps();
		await steps.start(true);
		await steps.reset();
		usePlayer().player.value = { ...lea };
		mocks.recorded = [{ start: Date.now() + 60000, steps: 1800 }];
		let answer: (value: unknown) => void = () => undefined;
		mocks.httpRequest.mockReturnValueOnce(new Promise((resolve) => {
			answer = resolve;
		}));
		let settled = false;

		void steps.start(true);
		await settle();
		void steps.settled().then(() => {
			settled = true;
		});
		await settle();

		expect(settled).toBe(false);

		answer({ status: 200, data: { today: { date: "2026-10-13", steps: 1800, goal: 5000 }, streak: { days: 0, active: false }, total_steps: 1800 } });
		await settle();

		expect(settled).toBe(true);
	});

	it("sends the steps counted during a sync right after it instead of dropping them", async () => {
		const steps = useSteps();
		await steps.start(true);
		let answer: (value: unknown) => void = () => undefined;
		mocks.httpRequest.mockReturnValueOnce(new Promise((resolve) => {
			answer = resolve;
		}));
		answerSyncWith(250);

		mocks.emit?.(5000);
		await settle();
		mocks.emit?.(5100);
		await settle();
		mocks.emit?.(5250);
		await settle();
		const waiting = steps.sync();
		answer({ status: 200, data: { today: { date: "2026-10-13", steps: 100, goal: 5000 }, streak: { days: 0, active: false }, total_steps: 100 } });
		await waiting;

		expect(mocks.httpRequest).toHaveBeenCalledTimes(2);
		expect(mocks.httpRequest.mock.calls[1][3].days[0].steps).toBe(250);
	});

	it("keeps one counter per player on a shared phone", async () => {
		answerSyncWith(0);
		const steps = useSteps();
		await steps.start(true);
		mocks.emit?.(100);
		await settle();
		await steps.reset();

		expect([...mocks.storage.keys()]).toContain("steps.ledger.7");

		usePlayer().player.value = { ...lea, id: 8 };
		mocks.storage.set("consents.8", JSON.stringify({ steps: true, location: true }));
		await steps.start(true);
		mocks.emit?.(900);
		await settle();

		expect(steps.displayedSteps.value).toBe(0);
		expect([...mocks.storage.keys()]).toContain("steps.ledger.8");
	});

	it("stops counting on a phone whose session was closed by a login elsewhere, and keeps its unsent steps", async () => {
		mocks.httpRequest.mockResolvedValue({ status: 401, data: { message: "Unauthenticated." } });
		const steps = useSteps();
		await steps.start(true);
		mocks.emit?.(100);
		await settle();
		mocks.emit?.(260);
		await settle();

		expect(steps.status.value).toBe("idle");
		expect(mocks.emit).toBeNull();
		expect(useSession().token.value).toBeNull();
		expect(navigateTo).toHaveBeenCalledWith("/login");
		expect(JSON.parse(mocks.storage.get("steps.ledger.7") ?? "{}").days).toEqual({ [Object.keys(JSON.parse(mocks.storage.get("steps.ledger.7") ?? "{}").days)[0]]: 160 });
	});

	it("keeps capped steps pending when the server applies the hourly limit", async () => {
		const todayDate = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, "0")}-${String(new Date().getDate()).padStart(2, "0")}`;
		mocks.httpRequest.mockResolvedValueOnce({
			status: 200,
			data: { today: { date: todayDate, steps: 12000, goal: 5000 }, streak: { days: 1, active: true }, accepted: [{ day: todayDate, steps: 12000 }], total_steps: 12000 }
		});
		const steps = useSteps();
		await steps.start(true);

		mocks.emit?.(1000);
		await settle();
		mocks.emit?.(16000);
		await settle();

		expect(steps.displayedSteps.value).toBe(15000);

		mocks.httpRequest.mockResolvedValueOnce({
			status: 200,
			data: { today: { date: todayDate, steps: 15000, goal: 5000 }, streak: { days: 1, active: true }, accepted: [{ day: todayDate, steps: 15000 }], total_steps: 15000 }
		});
		await steps.sync();

		expect(mocks.httpRequest).toHaveBeenCalledTimes(2);
		expect(mocks.httpRequest.mock.calls[1][3].days).toEqual([{ day: todayDate, steps: 15000 }]);
		expect(steps.displayedSteps.value).toBe(15000);
	});

	it("keeps capped steps pending even when another phone already fills the day", async () => {
		const todayDate = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, "0")}-${String(new Date().getDate()).padStart(2, "0")}`;
		mocks.httpRequest.mockResolvedValueOnce({
			status: 200,
			data: { today: { date: todayDate, steps: 20000, goal: 5000 }, streak: { days: 1, active: true }, accepted: [{ day: todayDate, steps: 12000 }], total_steps: 20000 }
		});
		const steps = useSteps();
		await steps.start(true);

		mocks.emit?.(1000);
		await settle();
		mocks.emit?.(16000);
		await settle();

		mocks.httpRequest.mockResolvedValueOnce({
			status: 200,
			data: { today: { date: todayDate, steps: 23000, goal: 5000 }, streak: { days: 1, active: true }, accepted: [{ day: todayDate, steps: 15000 }], total_steps: 23000 }
		});
		await steps.sync();

		expect(mocks.httpRequest).toHaveBeenCalledTimes(2);
		expect(mocks.httpRequest.mock.calls[1][3].days).toEqual([{ day: todayDate, steps: 15000 }]);
	});
});
