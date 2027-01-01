import { mountSuspended } from "@nuxt/test-utils/runtime";
import { enableAutoUnmount, flushPromises } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import MapView from "~/components/MapView.client.vue";
import type { NearbyMapEntry } from "~/utils/map";

const double = await vi.hoisted(async () => (await import("./leafletDouble")).leafletDouble());

vi.mock("leaflet", () => double.leaflet);

enableAutoUnmount(afterEach);

function entry(key: string, kind: "place" | "terminal", longitude = 7.2): NearbyMapEntry {
	return { key, kind, name: key, subtitle: "", color: "#4FA871", placeId: 1, online: null, radiusMeters: null, coordinates: { latitude: 43.7, longitude }, distanceMeters: 0 };
}

const entries = [entry("place-1", "place", 7.2), entry("terminal-a", "terminal", 7.21), entry("place-2", "place", 7.25)];

describe("MapView", () => {
	beforeEach(() => double.reset());

	const mountMap = async (props = {}) => {
		const view = await mountSuspended(MapView, { props: { entries, center: { latitude: 43.7, longitude: 7.25 }, player: null, selectedKey: null, ...props } });
		await vi.waitFor(() => expect(view.emitted("moved")).toBeTruthy());

		return view;
	};

	it("draws terminals bigger than places, and the selected entry bigger still", async () => {
		await mountMap({ selectedKey: "place-2" });

		expect(double.shownMarkers().map((marker) => marker.options.radius)).toEqual([6, 8, 10]);
	});

	it("tells which part of the region is visible, at first and after each move", async () => {
		const view = await mountMap();
		double.moveMap();

		const visible = [{ latitude: 43.7, longitude: 7.25 }, { west: 7.1, south: 43.6, east: 7.4, north: 43.8 }];
		expect(view.emitted("moved")).toEqual([visible, visible]);
	});

	it("selects the entry of the marker that is touched", async () => {
		const view = await mountMap();
		double.shownMarkers()[1].click();

		expect(view.emitted("select")).toEqual([["terminal-a"]]);
	});

	it("widens the touch area of the markers, and picks the closest one where they overlap", async () => {
		const view = await mountMap();
		expect(double.leaflet.canvas.mock.calls[0][0].tolerance).toBeGreaterThanOrEqual(14);

		double.shownMarkers()[1].click({ x: 7202, y: -43700 });
		expect(view.emitted("select")).toEqual([["place-1"]]);
	});

	it("highlights the selected marker without drawing the others again", async () => {
		const view = await mountMap();
		const before = double.shownMarkers();
		await view.setProps({ selectedKey: "place-1" });
		expect(before.map((marker) => marker.options.radius)).toEqual([10, 8, 6]);
		expect(before[0].front).toBe(true);

		await view.setProps({ selectedKey: "place-2" });
		expect(before.map((marker) => marker.options.radius)).toEqual([6, 8, 10]);
		expect(double.shownMarkers()).toEqual(before);
	});

	it("keeps a chosen point in the free part of the map", async () => {
		const view = await mountMap();
		const controls = view.vm as unknown as { flyTo: (point: object, insets: object) => void; reveal: (point: object, insets: object) => void };
		const insets = { top: 120, bottom: 320 };

		controls.reveal({ latitude: 43.69, longitude: 7.28 }, insets);
		expect(double.map.panInside).toHaveBeenCalledWith([43.69, 7.28], { paddingTopLeft: [24, 144], paddingBottomRight: [24, 344] });

		controls.flyTo({ latitude: 43.69, longitude: 7.28 }, insets);
		expect(double.map.flyTo.mock.calls[0][0][0]).toBeCloseTo(43.59);
	});

	it("replaces the markers when the entries change", async () => {
		const view = await mountMap();
		await view.setProps({ entries: [entry("place-9", "place")] });

		expect(double.shownMarkers()).toHaveLength(1);
	});

	it("follows the player, then removes the marker once the position is unknown", async () => {
		const view = await mountMap({ entries: [], player: { latitude: 43.71, longitude: 7.26 } });
		expect(double.shownMarkers().map((marker) => marker.position)).toEqual([[43.71, 7.26]]);

		await view.setProps({ player: { latitude: 43.72, longitude: 7.27 } });
		expect(double.shownMarkers().map((marker) => marker.position)).toEqual([[43.72, 7.27]]);

		await view.setProps({ player: null });
		expect(double.shownMarkers()).toEqual([]);
	});

	it("flies to a point without zooming out, and zooms both ways", async () => {
		const view = await mountMap();
		const controls = view.vm as unknown as { flyTo: (point: { latitude: number; longitude: number }, insets?: undefined, zoom?: number) => void; zoomBy: (step: number) => void };
		const point = { latitude: 43.69, longitude: 7.28 };

		controls.flyTo(point);
		controls.flyTo(point, undefined, 10);
		controls.zoomBy(1);
		controls.zoomBy(-1);

		expect(double.map.flyTo.mock.calls.map((call) => call[1])).toEqual([16, 14]);
		expect(double.map.zoomIn).toHaveBeenCalledOnce();
		expect(double.map.zoomOut).toHaveBeenCalledOnce();
	});

	it("reports being offline only when no tile ever loaded", async () => {
		const view = await mountMap();
		const fail = (times: number) => Array.from({ length: times }).forEach(() => double.tile("tileerror"));

		fail(5);
		expect(view.emitted("offline")).toBeUndefined();
		fail(1);
		expect(view.emitted("offline")).toHaveLength(1);

		double.tile("tileload");
		fail(6);
		expect(view.emitted("offline")).toHaveLength(1);
	});

	it("frees the map when the page closes", async () => {
		const view = await mountMap();
		view.unmount();
		await flushPromises();

		expect(double.map.remove).toHaveBeenCalledOnce();
	});
});
