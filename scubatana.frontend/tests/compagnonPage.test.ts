import { mockNuxtImport, mountSuspended } from "@nuxt/test-utils/runtime";
import { flushPromises } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import CompagnonPage from "~/pages/compagnon.vue";

const { httpRequest, navigateTo } = vi.hoisted(() => ({ httpRequest: vi.fn(), navigateTo: vi.fn() }));

vi.mock("~/utils/http", () => ({ httpRequest }));

vi.mock("@capacitor/preferences", () => ({
	Preferences: { get: async () => ({ value: null }), set: async () => undefined, remove: async () => undefined }
}));

mockNuxtImport("navigateTo", () => navigateTo);

const catalog = { categories: [], species: [{ id: "dog", label: "Chien", svg: "" }], colors: [{ id: "brown", label: "Brun", main: "#885533" }], accessories: [] };

describe("page compagnon", () => {
	let page: Awaited<ReturnType<typeof mountSuspended>>;
	let saved: () => { status: number; data: unknown };
	const scrolled = vi.fn();

	beforeEach(async () => {
		clearNuxtState();
		navigateTo.mockReset();
		scrolled.mockReset();
		HTMLElement.prototype.scrollIntoView = scrolled;
		httpRequest.mockReset().mockImplementation(async (method: string) => method === "PUT" ? saved() : { status: 200, data: catalog });
		usePlayer().companion.value = { name: "Rex", species: "dog", color: "brown", accessories: [], unlocked_accessories: [] } as never;
		page = await mountSuspended(CompagnonPage, { attachTo: document.body, global: { stubs: { BottomNav: true, CompanionAvatar: true } } });
		await flushPromises();
	});

	afterEach(() => page.unmount());

	it("brings the refused name back on screen", async () => {
		saved = () => ({ status: 422, data: { errors: { name: ["Le nom doit faire au moins 2 caractères."] } } });
		await page.get("form").trigger("submit");
		await flushPromises();

		expect(page.get(".field-error").text()).toBe("Le nom doit faire au moins 2 caractères.");
		expect(document.activeElement?.id).toBe("nom");
		expect(scrolled).toHaveBeenCalledWith({ block: "center" });
	});

	it("shows any other error next to the button, without moving the page", async () => {
		saved = () => ({ status: 503, data: {} });
		await page.get("form").trigger("submit");
		await flushPromises();

		expect(page.get(".form-error").text()).toBe("Une erreur est survenue. Réessaie.");
		expect(scrolled).not.toHaveBeenCalled();
	});

	it("goes back home once the companion is saved", async () => {
		saved = () => ({ status: 200, data: { companion: usePlayer().companion.value } });
		await page.get("form").trigger("submit");
		await flushPromises();

		expect(navigateTo).toHaveBeenCalledWith("/");
	});
});
