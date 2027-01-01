import { mockNuxtImport, mountSuspended } from "@nuxt/test-utils/runtime";
import { enableAutoUnmount, flushPromises } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import AccueilPage from "~/pages/index.vue";

const { access, httpRequest, startSteps, startPosition, openSensorSettings, storage } = vi.hoisted(() => ({
	access: { value: "granted" },
	httpRequest: vi.fn(),
	startSteps: vi.fn(),
	startPosition: vi.fn(),
	openSensorSettings: vi.fn(),
	storage: new Map<string, string>()
}));

vi.mock("~/utils/http", () => ({ httpRequest }));

vi.mock("@capacitor/preferences", () => ({
	Preferences: {
		get: async ({ key }: { key: string }) => ({ value: storage.get(key) ?? null }),
		set: async ({ key, value }: { key: string; value: string }) => {
			storage.set(key, value);
		},
		remove: async ({ key }: { key: string }) => {
			storage.delete(key);
		}
	}
}));

vi.mock("@capacitor/app", () => ({
	App: { addListener: async () => ({ remove: async () => undefined }) }
}));

vi.mock("~/utils/permissions", async (importOriginal) => ({
	...(await importOriginal<typeof import("~/utils/permissions")>()),
	sensorAccess: async () => access.value,
	openSensorSettings
}));

mockNuxtImport("useSteps", () => () => ({ start: startSteps, displayedSteps: ref(4321), status: ref("unavailable") }));

mockNuxtImport("usePosition", () => () => ({ start: startPosition, stop: vi.fn() }));

enableAutoUnmount(afterEach);

const today = { date: "2026-12-31", steps: 1200, goal: 8000 };

describe("page d'accueil", () => {
	let me: () => { status: number; data: unknown };

	const mountPage = async () => {
		const page = await mountSuspended(AccueilPage, { global: { stubs: { BottomNav: true, CompanionCard: true, StepGoal: true } } });
		await flushPromises();

		return page;
	};

	beforeEach(async () => {
		clearNuxtState();
		storage.clear();
		access.value = "granted";
		openSensorSettings.mockReset();
		startSteps.mockReset().mockResolvedValue(undefined);
		startPosition.mockReset().mockResolvedValue(undefined);
		storage.set("consents.7", JSON.stringify({ steps: true, location: true }));
		await useSession().open("jeton-1", true, 7);
		usePlayer().player.value = { id: 7 } as never;
		me = () => ({ status: 200, data: { player: { id: 7 }, companion: null, today, streak: 0 } });
		httpRequest.mockReset().mockImplementation(async () => me());
	});

	it("shows the steps counted by the phone, ahead of the server", async () => {
		const page = await mountPage();

		expect(page.getComponent({ name: "StepGoal" }).props("today")).toEqual({ ...today, steps: 4321 });
	});

	it("still starts the position when the step counter fails", async () => {
		startSteps.mockRejectedValue(new Error("capteur absent"));

		await mountPage();

		expect(startPosition).toHaveBeenCalledWith(true);
	});

	it("says when the phone has no step counter", async () => {
		const page = await mountPage();

		expect(page.text()).toContain("Le compteur de pas n'est pas disponible sur cet appareil.");
	});

	it("offers the phone settings when the phone refuses the step counter", async () => {
		storage.set("consents.7", JSON.stringify({ steps: false, location: false }));
		access.value = "denied";
		const page = await mountPage();

		await page.findAll("button").find((button) => button.text() === "Activer le suivi des pas")?.trigger("click");
		await flushPromises();

		expect(page.text()).toContain("Activité physique refusée");

		await page.findAll(".prompt-card button").find((button) => button.text() === "Annuler")?.trigger("click");

		expect(page.text()).not.toContain("Activité physique refusée");
	});

	it("loads again on demand after a failure", async () => {
		me = () => ({ status: 503, data: {} });
		const page = await mountPage();

		expect(page.findComponent({ name: "StepGoal" }).exists()).toBe(false);

		me = () => ({ status: 200, data: { player: { id: 7 }, companion: null, today, streak: 0 } });
		await page.findAll("button").find((button) => button.text() === "Réessayer")?.trigger("click");
		await flushPromises();

		expect(page.findComponent({ name: "StepGoal" }).exists()).toBe(true);
		expect(page.find(".form-error").exists()).toBe(false);
	});
});
