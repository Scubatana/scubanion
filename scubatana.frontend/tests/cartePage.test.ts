import { mockNuxtImport, mountSuspended } from "@nuxt/test-utils/runtime";
import { enableAutoUnmount, flushPromises } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import CartePage from "~/pages/carte.vue";
import { fakePanelLayout } from "./panelLayout";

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
		fakePanelLayout({ screen: 800, above: 90, below: 700, header: 60, content: 140 });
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

	afterEach(() => vi.restoreAllMocks());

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

	const snap = (page: Page) => page.get(".panel").classes().find((name) => ["collapsed", "middle", "open"].includes(name));
	const names = (page: Page) => page.findAll(".nearby-copy b").map((name) => name.text());
	const button = (page: Page, text: string) => page.findAll("button").find((candidate) => candidate.text() === text)!;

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
		await flushPromises();

		expect(double.map.flyTo.mock.calls[0][0]).toEqual([expect.closeTo(43.5669, 1), expect.closeTo(7.2153)]);
		expect(page.get(".panel-title").text()).toBe("Parc Phoenix");
		expect(snap(page)).toBe("middle");

		await page.get("button[aria-label=Fermer]").trigger("click");
		expect(page.find(".map-selected").exists()).toBe(false);
		expect(snap(page)).toBe("collapsed");
	});

	it("shows the card of the marker touched on the map", async () => {
		const page = await mountPage();
		double.shownMarkers()[0].click();
		await flushPromises();

		expect(page.get(".map-selected").text()).toContain("Borne en ligne");
		expect(snap(page)).toBe("middle");
		expect(double.map.panInside).toHaveBeenCalledOnce();
		expect(double.map.flyTo).not.toHaveBeenCalled();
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
		expect(double.map.flyTo.mock.calls.at(-1)?.[0]).toEqual([expect.closeTo(43.7, 0), expect.closeTo(7.26)]);
	});

	it("shows the map at once, with a loader until its first tile and a hint while the places arrive", async () => {
		const answering = httpRequest.getMockImplementation()!;
		let release!: () => void;
		const held = new Promise<void>((resolve) => {
			release = resolve;
		});
		httpRequest.mockImplementation(async (...request: [string, string]) => {
			await held;

			return answering(...request);
		});
		const page = await mountSuspended(CartePage, { attachTo: document.body, global: { stubs: { BottomNav: true } } });
		await vi.waitFor(() => expect(double.leaflet.map).toHaveBeenCalled());
		await settle();
		expect(page.get(".map-loader [role=status]").text()).toBe("La carte arrive…");
		expect(page.text()).toContain("Les lieux arrivent…");
		expect(page.find(".map-progress").exists()).toBe(false);

		double.tile("tileload");
		double.tile("tileload");
		await flushPromises();
		expect(page.find(".map-loader").exists()).toBe(false);
		expect(page.get(".map-progress").text()).toBe("Chargement des lieux…");

		release();
		await vi.waitFor(() => expect(names(page)).toHaveLength(2));
		expect(page.find(".map-progress").exists()).toBe(false);
	});

	it("tells that the position is being looked for, without hiding the map", async () => {
		currentPosition.mockReturnValue(new Promise(() => undefined));
		const page = await mountPage();
		double.tile("tileload");
		await flushPromises();

		expect(page.get(".map-progress").text()).toBe("Recherche de ta position…");
	});

	it("offers to try again when the background never comes", async () => {
		vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
		const page = await mountSuspended(CartePage, { attachTo: document.body, global: { stubs: { BottomNav: true } } });
		await vi.advanceTimersByTimeAsync(12000);
		vi.useRealTimers();
		await settle();
		expect(page.get(".map-late").text()).toContain("trop de temps");
		const before = double.leaflet.map.mock.calls.length;

		await button(page, "Réessayer").trigger("click");
		await settle();
		expect(page.find(".map-late").exists()).toBe(false);
		expect(page.find(".map-loader").exists()).toBe(true);
		expect(double.leaflet.map).toHaveBeenCalledTimes(before + 1);
	});

	it("shows the map before the GPS answers, then flies to the player", async () => {
		let answer!: (fix: unknown) => void;
		currentPosition.mockReturnValue(new Promise((resolve) => {
			answer = resolve;
		}));
		await mountPage();
		expect(double.map.flyTo).not.toHaveBeenCalled();

		answer({ latitude: 43.7, longitude: 7.26 });
		await settle();
		expect(double.map.flyTo.mock.calls.at(-1)?.[0]).toEqual([expect.closeTo(43.7, 0), expect.closeTo(7.26)]);
	});

	it.each(["touch", "card"])("does not take the map back from a player who already used it (%s)", async (gesture) => {
		let answer!: (fix: unknown) => void;
		currentPosition.mockReturnValue(new Promise((resolve) => {
			answer = resolve;
		}));
		const page = await mountPage();

		if (gesture === "touch") {
			await page.get(".map-view").trigger("pointerdown");
		} else {
			await page.findAll(".nearby-row")[1].trigger("click");
			await flushPromises();
		}

		double.map.flyTo.mockClear();
		answer({ latitude: 43.7, longitude: 7.26 });
		await settle();
		expect(double.map.flyTo).not.toHaveBeenCalled();
	});

	it("says when the player is out of the region instead of showing an empty area", async () => {
		const page = await mountPage();
		currentPosition.mockResolvedValue({ latitude: 48.8566, longitude: 2.3522 });
		await page.get(".locate").trigger("click");
		await settle();

		expect(page.get(".map-notice").text()).toContain("PACA");
		expect(double.map.flyTo).not.toHaveBeenCalled();

		await page.get(".map-view").trigger("pointerdown");
		expect(page.find(".map-notice").exists()).toBe(false);
	});

	it("shows the same distance in the list and on the card", async () => {
		currentPosition.mockResolvedValue({ latitude: 43.6669, longitude: 7.2253 });
		const page = await mountPage();
		await settle();
		const row = page.findAll(".nearby-row").find((candidate) => candidate.text().includes("Parc Phoenix"))!;
		const distance = row.get(".nearby-distance").text();
		await row.trigger("click");
		await flushPromises();

		expect(page.get(".panel-subtitle").text()).toBe(`Parc · à ${distance} de toi`);
	});

	it("shows no distance at all while the position of the player is unknown", async () => {
		const page = await mountPage();

		expect(names(page)).toHaveLength(2);
		expect(page.find(".nearby-distance").exists()).toBe(false);
	});

	it("opens the panel while searching, then shows the chosen place at the middle stop", async () => {
		const page = await mountPage();
		expect(snap(page)).toBe("collapsed");

		await page.get("input[type=search]").trigger("focus");
		expect(snap(page)).toBe("open");

		await page.get("input[type=search]").setValue("borely");
		await page.get(".nearby-row").trigger("click");
		await flushPromises();
		expect(snap(page)).toBe("middle");
		expect((page.get("input[type=search]").element as HTMLInputElement).value).toBe("");
		expect(page.get(".panel-title").text()).toBe("Parc Borély");
	});

	it("keeps the panel up when another marker, or the same one, is touched", async () => {
		const page = await mountPage();

		for (const [index, title] of [[0, "Borne du Château"], [1, "Parc Phoenix"], [1, "Parc Phoenix"]] as const) {
			double.shownMarkers()[index].click();
			await flushPromises();
			expect(snap(page)).toBe("middle");
			expect(page.get(".panel-title").text()).toBe(title);
		}
	});

	it("brings the open panel down to the middle when a marker is touched during a search", async () => {
		const page = await mountPage();
		await page.get("input[type=search]").setValue("phoenix");
		double.shownMarkers()[0].click();
		await flushPromises();

		expect(snap(page)).toBe("middle");
		expect(page.get(".map-selected").text()).toContain("Borne en ligne");
	});

	it("tells how far the place is from the player, only when the position is known", async () => {
		const page = await mountPage();
		double.shownMarkers()[1].click();
		await flushPromises();
		expect(page.get(".panel-subtitle").text()).toBe("Parc");

		currentPosition.mockResolvedValue({ latitude: 43.6669, longitude: 7.2253, accuracy_m: 5, mocked: false, recorded_at: "" });
		await page.get(".locate").trigger("click");
		await settle();
		expect(page.get(".panel-subtitle").text()).toMatch(/^Parc · à 80\d m de toi$/);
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

		await button(page, "Réessayer").trigger("click");
		await settle();
		expect(page.text()).not.toContain("Pas de réseau");
		expect(double.shownMarkers().length).toBeGreaterThan(0);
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
