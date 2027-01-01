import { mockNuxtImport, mountSuspended } from "@nuxt/test-utils/runtime";
import { enableAutoUnmount, flushPromises } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import CartePage from "~/pages/carte.vue";

const { httpRequest, currentPosition, scan, submitting, pending, storage } = vi.hoisted(() => ({
	httpRequest: vi.fn(),
	currentPosition: vi.fn(),
	scan: vi.fn(),
	submitting: { value: false },
	pending: { value: [] as unknown[] },
	storage: new Map<string, string>()
}));
const double = await vi.hoisted(async () => (await import("./leafletDouble")).leafletDouble());

vi.mock("leaflet", () => double.leaflet);
vi.mock("~/utils/http", () => ({ httpRequest }));
vi.mock("~/utils/geolocation", async (importOriginal) => ({ ...(await importOriginal<typeof import("~/utils/geolocation")>()), currentPosition }));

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

vi.mock("@capacitor/filesystem", () => ({
	Directory: { Data: "DATA" },
	Filesystem: {
		readFile: async () => {
			throw new Error("absent");
		},
		writeFile: async () => ({ uri: "" })
	}
}));

mockNuxtImport("usePassages", () => () => ({ pending: ref(pending.value), submitting: ref(submitting.value), scan }));

enableAutoUnmount(afterEach);

const answers: Record<string, unknown> = {
	"/catalog/types": { place_types: [{ code: "park", label: "Parc", icon: "tree", color: "#4FA871", on_map: true }] },
	"/bornes": { terminals: [{ code: "chateau-01", name: "Borne du Château", online: true, last_seen_at: null, place: { id: 1, name: "Château", latitude: 43.6953, longitude: 7.2817 } }] },
	"/map": {
		places: [
			{ id: 1, name: "Parc Phoenix", type: "park", latitude: 43.6669, longitude: 7.2153, radius_m: 200, outline: null },
			{ id: 2, name: "Parc Borély", type: "park", latitude: 43.2603, longitude: 5.3826, radius_m: 200, outline: null }
		]
	}
};

describe("page carte", () => {
	beforeEach(async () => {
		clearNuxtState();
		double.reset();
		storage.clear();
		pending.value = [];
		submitting.value = false;
		scan.mockReset().mockResolvedValue("submitted");
		currentPosition.mockReset().mockRejectedValue(new Error("Position indisponible"));
		httpRequest.mockReset().mockImplementation(async (_method: string, url: string) => ({ status: 200, data: answers[url.slice(url.indexOf("/api") + 4)] }));
		storage.set("consents.7", JSON.stringify({ steps: true, location: true }));
		await useSession().open("jeton-1", true, 7);
		usePlayer().player.value = { id: 7 } as never;
	});

	const settle = async () => {
		await flushPromises();
		await new Promise((resolve) => setTimeout(resolve, 0));
		await flushPromises();
	};

	const mountPage = async () => {
		const page = await mountSuspended(CartePage, { attachTo: document.body, global: { stubs: { BottomNav: true } } });
		await vi.waitFor(() => expect(double.shownMarkers().length).toBeGreaterThan(0));
		await settle();

		return page;
	};

	type Page = Awaited<ReturnType<typeof mountPage>>;

	const sheetHeight = (page: Page) => (page.get(".map-sheet").element as HTMLElement).style.height;
	const names = (page: Page) => page.findAll(".nearby-copy b").map((name) => name.text());
	const button = (page: Page, text: string) => page.findAll("button").find((candidate) => candidate.text() === text)!;

	const drag = async (page: Page, from: number, to: number) => {
		const handle = page.get(".map-sheet-handle");
		await handle.trigger("touchstart", { touches: [{ clientY: from }] });
		await handle.trigger("touchmove", { touches: [{ clientY: to }] });
		await handle.trigger("touchend");
	};

	it("lists only what is visible on the map", async () => {
		const page = await mountPage();

		expect(names(page)).toEqual(["Borne du Château", "Parc Phoenix"]);
	});

	it("searches the whole region by name", async () => {
		const page = await mountPage();
		await page.get("input[type=search]").setValue("borely");

		expect(names(page)).toEqual(["Parc Borély"]);
		expect(page.text()).toContain("Résultats en PACA");

		await page.get("input[type=search]").setValue("zzz");
		expect(page.text()).toContain("Aucun lieu ne porte ce nom.");
	});

	it("gives the search field an accessible name", async () => {
		const page = await mountPage();

		expect((page.get("input[type=search]").element as HTMLInputElement).labels?.[0].textContent).toContain("Rechercher un lieu");
	});

	it("keeps only terminals, then only one type of place", async () => {
		const page = await mountPage();

		await button(page, "Bornes").trigger("click");
		expect(names(page)).toEqual(["Borne du Château"]);

		await button(page, "Parc").trigger("click");
		expect(names(page)).toEqual(["Parc Phoenix"]);

		await button(page, "Tout").trigger("click");
		expect(names(page)).toHaveLength(2);
	});

	it("flies to the chosen place, shows its card, then closes it", async () => {
		const page = await mountPage();
		await page.findAll(".nearby-row")[1].trigger("click");

		expect(double.map.flyTo.mock.calls[0][0]).toEqual([43.6669, 7.2153]);
		expect(page.get(".map-selected").text()).toContain("Parc Phoenix");

		await page.get("button[aria-label=Fermer]").trigger("click");
		expect(page.find(".map-selected").exists()).toBe(false);
	});

	it("shows the card of the marker touched on the map", async () => {
		const page = await mountPage();
		double.shownMarkers()[0].click();
		await flushPromises();

		expect(page.get(".map-selected").text()).toContain("Borne en ligne");
	});

	it("zooms with the buttons", async () => {
		const page = await mountPage();
		await page.get("button[aria-label=Zoomer]").trigger("click");
		await page.get("button[aria-label=Dézoomer]").trigger("click");

		expect(double.map.zoomIn).toHaveBeenCalledOnce();
		expect(double.map.zoomOut).toHaveBeenCalledOnce();
	});

	it("centers on the player, or says the position is unknown", async () => {
		const page = await mountPage();
		await page.get(".locate").trigger("click");
		await settle();
		expect(page.text()).toContain("Position indisponible.");

		currentPosition.mockResolvedValue({ latitude: 43.7, longitude: 7.26, accuracy_m: 5, mocked: false, recorded_at: "" });
		await page.get(".locate").trigger("click");
		await settle();

		expect(page.text()).not.toContain("Position indisponible.");
		expect(double.map.flyTo.mock.calls.at(-1)?.[0]).toEqual([43.7, 7.26]);
	});

	it("opens the sheet when it is dragged up and closes it when it is dragged down", async () => {
		const page = await mountPage();
		expect(sheetHeight(page)).toBe("44px");

		await drag(page, 700, 600);
		const opened = sheetHeight(page);
		expect(Number.parseInt(opened)).toBeGreaterThan(300);

		await drag(page, 300, 290);
		expect(sheetHeight(page)).toBe(opened);

		await drag(page, 300, 400);
		expect(sheetHeight(page)).toBe("44px");

		await drag(page, 700, 690);
		expect(sheetHeight(page)).toBe("44px");
	});

	it("toggles the sheet with a click of the mouse", async () => {
		const page = await mountPage();
		const click = async () => {
			await page.get(".map-sheet-handle").trigger("mousedown", { clientY: 700 });
			window.dispatchEvent(new MouseEvent("mousemove", { clientY: 700 }));
			window.dispatchEvent(new MouseEvent("mouseup"));
			await flushPromises();
		};

		await click();
		expect(sheetHeight(page)).not.toBe("44px");

		await click();
		expect(sheetHeight(page)).toBe("44px");
	});

	it("shrinks the open sheet when the screen gets smaller", async () => {
		const page = await mountPage();
		await drag(page, 700, 600);
		const before = Number.parseInt(sheetHeight(page));
		const height = window.innerHeight;
		window.innerHeight = height - 200;

		try {
			window.dispatchEvent(new Event("resize"));
			await flushPromises();
			expect(Number.parseInt(sheetHeight(page))).toBeLessThan(before);
		} finally {
			window.innerHeight = height;
		}
	});

	it("replaces the map with a message while there is no network", async () => {
		const page = await mountPage();
		const network = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);

		window.dispatchEvent(new Event("offline"));
		await flushPromises();
		expect(page.text()).toContain("Pas de réseau");

		network.mockReturnValue(true);
		window.dispatchEvent(new Event("online"));
		await flushPromises();
		expect(page.text()).not.toContain("Pas de réseau");
		network.mockRestore();
	});

	it("shows the message too when no tile can be loaded", async () => {
		const page = await mountPage();
		Array.from({ length: 6 }).forEach(() => double.tile("tileerror"));
		await flushPromises();

		expect(page.text()).toContain("Pas de réseau");
	});

	it("offers to try again when the places cannot be loaded", async () => {
		const working = httpRequest.getMockImplementation()!;
		httpRequest.mockResolvedValue({ status: 503, data: {} });
		const page = await mountSuspended(CartePage, { global: { stubs: { BottomNav: true } } });
		await settle();
		expect(page.get(".map-error .form-error").text()).not.toBe("");

		httpRequest.mockImplementation(working);
		await button(page, "Réessayer").trigger("click");
		await settle();

		expect(page.find(".map-error").exists()).toBe(false);
	});

	it("sends a terminal token typed by hand, and keeps it when it is refused", async () => {
		pending.value = [{}, {}];
		useRuntimeConfig().public.manualBorneToken = true;
		const page = await mountPage();
		await page.findAll(".nearby-row")[0].trigger("click");
		expect(page.text()).toContain("2 passages en attente de réseau");

		await button(page, "Saisir un jeton de borne").trigger("click");
		await page.get(".map-selected form").trigger("submit");
		expect(scan).not.toHaveBeenCalled();

		scan.mockResolvedValueOnce(null);
		await page.get(".map-selected input").setValue("jeton-borne");
		await page.get(".map-selected form").trigger("submit");
		await flushPromises();
		expect((page.get(".map-selected input").element as HTMLInputElement).value).toBe("jeton-borne");

		await page.get(".map-selected form").trigger("submit");
		await flushPromises();
		expect(scan).toHaveBeenCalledWith("jeton-borne");
		expect(page.find(".map-selected form").exists()).toBe(false);
	});
});
