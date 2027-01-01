import { mockNuxtImport, mountSuspended } from "@nuxt/test-utils/runtime";
import { enableAutoUnmount, flushPromises } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ParametresPage from "~/pages/parametres.vue";

const { access, httpRequest, navigateTo, openSensorSettings, storage } = vi.hoisted(() => ({
	access: { value: "granted" },
	httpRequest: vi.fn(),
	navigateTo: vi.fn(),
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

mockNuxtImport("navigateTo", () => navigateTo);

enableAutoUnmount(afterEach);

const player = { id: 7, email: "lea@example.com", pseudo: "Lea", birth_date: "2004-05-12", gender: null, ambition: "go_out", profile_completed: true, stats: { total_steps: 0, quests_done: 0, friends_count: 0 } };

describe("page Paramètres", () => {
	let me: () => { status: number; data: unknown };
	let goal: () => { status: number; data: unknown };
	let deletion: () => { status: number; data: unknown };

	const calls = (method: string, path: RegExp) => httpRequest.mock.calls.filter((call) => call[0] === method && path.test(String(call[1])));

	const mountPage = async () => {
		const page = await mountSuspended(ParametresPage, { global: { stubs: { BottomNav: true, PrivacySharingCard: true, teleport: true } } });
		await flushPromises();

		return page;
	};

	beforeEach(async () => {
		clearNuxtState();
		httpRequest.mockReset();
		navigateTo.mockReset();
		openSensorSettings.mockReset();
		storage.clear();
		storage.set("consents.7", JSON.stringify({ steps: false, location: false }));
		access.value = "granted";
		await useSession().open("jeton-1", true, 7);
		usePlayer().player.value = player as never;
		me = () => ({ status: 200, data: { player, companion: null, today: { date: "2026-12-31", steps: 1200, goal: 8000 }, streak: 0 } });
		goal = () => ({ status: 200, data: { today: { date: "2026-12-31", steps: 1200, goal: 8500 } } });
		deletion = () => ({ status: 204, data: null });
		httpRequest.mockImplementation(async (method: string, url: string) => {
			if (method === "DELETE") {
				return deletion();
			}

			return url.endsWith("/me/goal") ? goal() : me();
		});
	});

	it("raises the daily goal by one step", async () => {
		const page = await mountPage();

		await page.get("[aria-label=\"Augmenter l'objectif\"]").trigger("click");
		await flushPromises();

		expect(calls("PUT", /\/me\/goal$/)).toHaveLength(1);
		expect(calls("PUT", /\/me\/goal$/)[0][3].daily_step_goal).toBeGreaterThan(8000);
	});

	it("says why the goal was not saved", async () => {
		goal = () => ({ status: 503, data: {} });
		const page = await mountPage();

		await page.get("[aria-label=\"Baisser l'objectif\"]").trigger("click");
		await flushPromises();

		expect(page.get(".form-error").text()).not.toBe("");
		expect(page.get(".goal-value").text().replace(/\D/g, "")).toBe("8000");
	});

	it("loads again on demand after a failure", async () => {
		me = () => ({ status: 503, data: {} });
		const page = await mountPage();

		expect(page.find(".goal-value").exists()).toBe(false);

		me = () => ({ status: 200, data: { player, companion: null, today: { date: "2026-12-31", steps: 1200, goal: 8000 }, streak: 0 } });
		await page.findAll("button").find((button) => button.text() === "Réessayer")?.trigger("click");
		await flushPromises();

		expect(page.find(".goal-value").exists()).toBe(true);
		expect(page.find(".form-error").exists()).toBe(false);
	});

	it.each([["steps", "Autoriser le suivi de l'activité physique"], ["location", "Autoriser l'utilisation de la position géographique"]])("remembers the consent given for %s", async (kind, label) => {
		const page = await mountPage();
		const toggle = page.get(`[aria-label="${label}"]`);

		expect(toggle.attributes("aria-checked")).toBe("false");

		await toggle.trigger("click");
		await flushPromises();

		expect(toggle.attributes("aria-checked")).toBe("true");
		expect(JSON.parse(storage.get("consents.7") ?? "{}")[kind]).toBe(true);
	});

	it("sends the player to the phone settings when the phone refuses", async () => {
		access.value = "denied";
		const page = await mountPage();
		const toggle = page.get("[aria-label=\"Autoriser l'utilisation de la position géographique\"]");

		await toggle.trigger("click");
		await flushPromises();

		expect(page.text()).toContain("Localisation refusée");

		await page.findAll(".prompt-card button").find((button) => button.text() === "Annuler")?.trigger("click");

		expect(page.text()).not.toContain("Localisation refusée");
		expect(openSensorSettings).not.toHaveBeenCalled();

		await toggle.trigger("click");
		await flushPromises();
		await page.findAll(".prompt-card button").find((button) => button.text() === "Ouvrir les paramètres")?.trigger("click");

		expect(openSensorSettings).toHaveBeenCalledWith("location");
		expect(toggle.attributes("aria-checked")).toBe("false");
	});

	it("deletes the account only after a confirmation", async () => {
		const page = await mountPage();

		await page.get(".delete-link").trigger("click");

		expect(calls("DELETE", /\/me/)).toHaveLength(0);

		page.getComponent({ name: "DeleteAccountPrompt" }).vm.$emit("confirm");
		await flushPromises();

		expect(calls("DELETE", /\/me\?confirm=1$/)).toHaveLength(1);
		expect(navigateTo).toHaveBeenCalledWith("/login", { replace: true });
		expect(useSession().token.value).toBeNull();
	});

	it("keeps the player signed in when the deletion fails", async () => {
		deletion = () => ({ status: 503, data: {} });
		const page = await mountPage();
		await page.get(".delete-link").trigger("click");
		const prompt = page.getComponent({ name: "DeleteAccountPrompt" });

		prompt.vm.$emit("confirm");
		await flushPromises();

		expect(prompt.props("error")).not.toBe("");
		expect(navigateTo).not.toHaveBeenCalled();
		expect(useSession().token.value).toBe("jeton-1");

		prompt.vm.$emit("cancel");
		await flushPromises();

		expect(page.findComponent({ name: "DeleteAccountPrompt" }).exists()).toBe(false);
	});
});
