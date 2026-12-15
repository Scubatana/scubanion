import { beforeEach, describe, expect, it, vi } from "vitest";
import { accessOf } from "~/utils/permissions";

const mocks = vi.hoisted(() => ({
	storage: new Map<string, string>(),
	access: { steps: "granted", location: "granted" } as Record<string, string>,
	asked: [] as string[],
	opened: [] as string[],
	resume: null as (() => void) | null
}));

vi.mock("~/utils/permissions", async (original) => ({
	...(await original<typeof import("~/utils/permissions")>()),
	sensorAccess: async (kind: string, ask: boolean) => {
		if (ask) {
			mocks.asked.push(kind);
		}

		return mocks.access[kind];
	},
	openSensorSettings: async (kind: string) => {
		mocks.opened.push(kind);
	}
}));

vi.mock("@capacitor/app", () => ({
	App: {
		addListener: async (event: string, listener: () => void) => {
			if (event === "resume") {
				mocks.resume = listener;
			}

			return { remove: async () => undefined };
		}
	}
}));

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

function stored(): unknown {
	return JSON.parse(mocks.storage.get("consents.7") ?? "null");
}

describe("useConsentSwitches", () => {
	beforeEach(() => {
		mocks.storage.clear();
		mocks.access = { steps: "granted", location: "granted" };
		mocks.asked = [];
		mocks.opened = [];
		clearNuxtState();
		usePlayer().player.value = {
			id: 7,
			email: "lea@example.com",
			pseudo: "Lea",
			birth_date: "2004-05-12",
			gender: null,
			ambition: "fitness",
			profile_completed: true,
			stats: { total_steps: 0, quests_done: 0, friends_count: 0 }
		};
	});

	it("keeps both switches on when the phone allows them", async () => {
		const switches = useConsentSwitches();

		await switches.sync();

		expect(switches.consents.value).toEqual({ steps: true, location: true });
	});

	it("turns a switch back off when the phone refuses its permission", async () => {
		mocks.access.location = "denied";
		const switches = useConsentSwitches();

		await switches.sync();

		expect(switches.consents.value).toEqual({ steps: true, location: false });
		expect(stored()).toEqual({ steps: true, location: false });
	});

	it("leaves a switch on while the phone has never asked for its permission", async () => {
		mocks.access.steps = "prompt";
		const switches = useConsentSwitches();

		await switches.sync();

		expect(switches.consents.value.steps).toBe(true);
	});

	it("leaves a switch alone on a phone without the sensor", async () => {
		mocks.access.steps = "unsupported";
		const switches = useConsentSwitches();

		await switches.sync();

		expect(switches.consents.value.steps).toBe(true);
	});

	it("turns a switch off when the player chooses it", async () => {
		const switches = useConsentSwitches();
		await switches.sync();

		await switches.toggle("steps");

		expect(stored()).toEqual({ steps: false, location: true });
	});

	it("asks the phone again and turns the switch on once allowed", async () => {
		mocks.storage.set("consents.7", JSON.stringify({ steps: false, location: true }));
		const switches = useConsentSwitches();
		await switches.sync();

		await switches.toggle("steps");

		expect(mocks.asked).toEqual(["steps"]);
		expect(switches.consents.value.steps).toBe(true);
		expect(switches.blocked.value).toBeNull();
	});

	it("explains the refusal, opens the phone settings, and turns the switch on when the player comes back allowed", async () => {
		mocks.access.location = "denied";
		const switches = useConsentSwitches();
		await switches.listen();
		await switches.sync();

		await switches.toggle("location");

		expect(switches.blocked.value).toBe("location");
		expect(switches.consents.value.location).toBe(false);

		await switches.openSettings();

		expect(mocks.opened).toEqual(["location"]);
		expect(switches.blocked.value).toBeNull();

		mocks.access.location = "granted";
		mocks.resume?.();
		await vi.waitFor(() => expect(switches.consents.value.location).toBe(true));
	});

	it("does not turn a switch on by itself when the player did not ask for it", async () => {
		mocks.storage.set("consents.7", JSON.stringify({ steps: true, location: false }));
		const switches = useConsentSwitches();

		await switches.sync();

		expect(switches.consents.value.location).toBe(false);
	});

	it("keeps the switch off when the player cancels the explanation", async () => {
		mocks.access.steps = "denied";
		const switches = useConsentSwitches();
		await switches.sync();

		await switches.toggle("steps");
		switches.dismiss();

		expect(switches.blocked.value).toBeNull();
		expect(mocks.opened).toEqual([]);
		expect(switches.consents.value.steps).toBe(false);
	});

	it("tells a refusal from a permission never asked", () => {
		expect(accessOf("granted")).toBe("granted");
		expect(accessOf("prompt")).toBe("prompt");
		expect(accessOf("prompt-with-rationale")).toBe("denied");
		expect(accessOf("denied")).toBe("denied");
		expect(accessOf("unsupported")).toBe("unsupported");
	});
});
