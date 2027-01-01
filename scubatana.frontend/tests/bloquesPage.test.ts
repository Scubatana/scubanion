import { mockNuxtImport, mountSuspended } from "@nuxt/test-utils/runtime";
import { enableAutoUnmount, flushPromises } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import BloquesPage from "~/pages/bloques.vue";

const { httpRequest, navigateTo, storage } = vi.hoisted(() => ({ httpRequest: vi.fn(), navigateTo: vi.fn(), storage: new Map<string, string>() }));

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

mockNuxtImport("navigateTo", () => navigateTo);

enableAutoUnmount(afterEach);

const yanis = { id: 4, since: "2026-12-20", player: { id: 3, pseudo: "Yanis", companion: null } };

describe("page Joueurs bloqués", () => {
	let list: () => { status: number; data: unknown };
	let removal: () => { status: number; data: unknown };

	const mountPage = async () => {
		const page = await mountSuspended(BloquesPage, { global: { stubs: { BottomNav: true } } });
		await flushPromises();

		return page;
	};

	beforeEach(async () => {
		clearNuxtState();
		httpRequest.mockReset();
		navigateTo.mockReset();
		storage.clear();
		window.history.replaceState({}, "");
		await useSession().open("jeton-1", true, 7);
		list = () => ({ status: 200, data: { blocked: [yanis] } });
		removal = () => ({ status: 200, data: { blocked: [] } });
		httpRequest.mockImplementation(async (method: string) => (method === "DELETE" ? removal() : list()));
	});

	it("unblocks a player and explains what comes next", async () => {
		const page = await mountPage();

		expect(page.get(".blocked-row").text()).toContain("Yanis");

		await page.get(".blocked-row button").trigger("click");
		await flushPromises();

		expect(page.text()).toContain("Yanis est débloqué. Pour redevenir amis, il faudra une nouvelle invitation.");
		expect(page.find(".blocked-row").exists()).toBe(false);
	});

	it("keeps the player in the list when the server fails", async () => {
		removal = () => ({ status: 503, data: {} });
		const page = await mountPage();

		await page.get(".blocked-row button").trigger("click");
		await flushPromises();

		expect(page.get(".form-error").text()).not.toBe("");
		expect(page.find(".blocked-row").exists()).toBe(true);
	});

	it("loads the list again on demand after a failure", async () => {
		list = () => ({ status: 503, data: {} });
		const page = await mountPage();
		list = () => ({ status: 200, data: { blocked: [] } });

		await page.findAll("button").find((button) => button.text() === "Réessayer")?.trigger("click");
		await flushPromises();

		expect(page.text()).toContain("Tu n'as bloqué personne.");
	});

	it("goes back to the friends when there is no previous page", async () => {
		const page = await mountPage();
		window.history.replaceState({}, "");

		await page.get("[aria-label='Retour']").trigger("click");

		expect(navigateTo).toHaveBeenCalledWith("/amis");
	});

	it("goes back to the previous page when there is one", async () => {
		const back = vi.spyOn(useRouter(), "back").mockImplementation(() => undefined);
		const page = await mountPage();
		window.history.replaceState({ back: "/parametres" }, "");

		await page.get("[aria-label='Retour']").trigger("click");

		expect(back).toHaveBeenCalledOnce();
		expect(navigateTo).not.toHaveBeenCalled();
		back.mockRestore();
	});
});
