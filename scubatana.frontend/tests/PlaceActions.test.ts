import { mockNuxtImport, mountSuspended } from "@nuxt/test-utils/runtime";
import { enableAutoUnmount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import PlaceActions from "~/components/PlaceActions.vue";
import { walkingDirectionsUrl } from "~/utils/directions";

const { quests, load } = vi.hoisted(() => ({ quests: { value: [] as unknown[] }, load: vi.fn() }));

mockNuxtImport("useQuests", () => () => ({ quests: ref(quests.value), load }));
enableAutoUnmount(afterEach);

const entry = { key: "place-1", kind: "place" as const, name: "Château", subtitle: "Parc", color: "#4FA871", placeId: 1, online: null, radiusMeters: null, coordinates: { latitude: 43.6953, longitude: 7.2806 }, distanceMeters: 0 };
const quest = (id: number, placeId: number | null, status = "active") => ({ id, name: `Quête ${id}`, status, step: 1, steps: 2, tasks: [{ place: placeId === null ? null : { id: placeId, name: "Château" } }] });

describe("PlaceActions", () => {
	beforeEach(() => {
		quests.value = [];
		load.mockReset().mockResolvedValue(undefined);
	});

	afterEach(() => vi.useRealTimers());

	it("asks for a walk to the place, without the position of the player", () => {
		const url = new URL(walkingDirectionsUrl(entry.coordinates));

		expect(Object.fromEntries(url.searchParams)).toEqual({ api: "1", destination: "43.6953,7.2806", travelmode: "walking" });
	});

	it("links only the active quests whose task names this very place", async () => {
		quests.value = [quest(1, 1), quest(2, 9), quest(3, null), quest(4, 1, "completed")];
		const actions = await mountSuspended(PlaceActions, { props: { entry } });

		expect(actions.findAll(".linked-quest").map((link) => link.text())).toEqual(["Quête 1Étape 1 sur 2"]);
		expect(actions.get(".linked-quest").attributes("href")).toBe("/quetes");
		expect(load).not.toHaveBeenCalled();
	});

	it("loads the quests when none is known, and shows nothing when that fails", async () => {
		load.mockRejectedValue(new Error("hors ligne"));
		const actions = await mountSuspended(PlaceActions, { props: { entry } });

		expect(load).toHaveBeenCalledOnce();
		expect(actions.find(".linked-quests").exists()).toBe(false);
	});

	it("says when no application opened the directions", async () => {
		const actions = await mountSuspended(PlaceActions, { props: { entry } });
		vi.useFakeTimers();
		const link = actions.get(".directions");
		link.element.addEventListener("click", (event) => event.preventDefault());

		await link.trigger("click");
		window.dispatchEvent(new Event("blur"));
		await vi.advanceTimersByTimeAsync(5000);
		expect(actions.find(".form-error").exists()).toBe(false);

		await link.trigger("click");
		await vi.advanceTimersByTimeAsync(5000);
		expect(actions.get(".form-error").text()).toContain("Aucune application");

		await actions.setProps({ entry: { ...entry, key: "place-2" } });
		expect(actions.find(".form-error").exists()).toBe(false);
	});
});
