import { describe, expect, it } from "vitest";
import {
	clampToRegion,
	DEFAULT_MAP_CENTER,
	distanceMeters,
	filterMapEntries,
	formatDistance,
	insideBounds,
	nearbyEntries,
	REGION_BOUNDS,
	searchEntries,
	type MapPlace,
	type MapTerminal,
	type PlaceTypeEntry
} from "~/utils/map";

const placeTypes: PlaceTypeEntry[] = [
	{ code: "park", label: "Parc", icon: "tree", color: "#4FA871", on_map: true },
	{ code: "point_of_interest", label: "Point d'intérêt", icon: "pin", color: "#2D8FA5", on_map: true }
];

const places: MapPlace[] = [
	{ id: 1, name: "Colline du Château", type: "point_of_interest", latitude: 43.6953, longitude: 7.2806, radius_m: 150, outline: null },
	{ id: 2, name: "Jardin Albert Ier", type: "park", latitude: 43.6956, longitude: 7.2686, radius_m: 120, outline: null }
];

const terminals: MapTerminal[] = [
	{
		code: "chateau-01",
		name: "Borne du Château",
		online: true,
		last_seen_at: "2026-10-13T14:59:30+02:00",
		place: { id: 1, name: "Colline du Château", latitude: 43.6953, longitude: 7.2817 }
	},
	{
		code: "atelier-01",
		name: "Borne sans lieu",
		online: false,
		last_seen_at: null,
		place: null
	}
];

describe("map utils", () => {
	it("computes Haversine distances and formats meters and kilometers in French", () => {
		const distance = distanceMeters({ latitude: 43.6956, longitude: 7.2686 }, { latitude: 43.6953, longitude: 7.2806 });

		expect(distance).toBeGreaterThan(900);
		expect(distance).toBeLessThan(1050);
		expect(formatDistance(85)).toBe("85 m");
		expect(formatDistance(1420)).toBe("1,4 km");
	});

	it("keeps the map inside Provence-Alpes-Côte d'Azur", () => {
		expect(insideBounds({ latitude: 43.2965, longitude: 5.3698 }, REGION_BOUNDS)).toBe(true);
		expect(insideBounds({ latitude: 48.8566, longitude: 2.3522 }, REGION_BOUNDS)).toBe(false);
		expect(clampToRegion({ latitude: 48.8566, longitude: 2.3522 })).toEqual(DEFAULT_MAP_CENTER);
		expect(clampToRegion({ latitude: 43.2965, longitude: 5.3698 })).toEqual({ latitude: 43.2965, longitude: 5.3698 });
	});

	it("lists only the places shown on the map, nearest to its centre first", () => {
		const entries = filterMapEntries(places, terminals, placeTypes, { latitude: 43.6956, longitude: 7.2687 }, "", "all");
		const aroundAlbert = { west: 7.265, south: 43.69, east: 7.275, north: 43.70 };

		expect(nearbyEntries(entries, aroundAlbert).map((entry) => entry.name)).toEqual(["Jardin Albert Ier"]);
		expect(nearbyEntries(entries, REGION_BOUNDS, 2)).toHaveLength(2);
	});

	it("searches the whole region by name, names starting with the words first", () => {
		const far = { id: 3, name: "Musée du Château d'If", type: "point_of_interest", latitude: 43.28, longitude: 5.325, radius_m: 40, outline: null };
		const entries = filterMapEntries([...places, far], [], placeTypes, { latitude: 43.6956, longitude: 7.2687 }, "", "all");

		expect(searchEntries(entries, "  ")).toEqual([]);
		expect(searchEntries(entries, "chateau").map((entry) => entry.name)).toEqual(["Colline du Château", "Musée du Château d'If"]);
		expect(searchEntries(entries, "musee").map((entry) => entry.name)).toEqual(["Musée du Château d'If"]);
		expect(searchEntries(entries, "parc").map((entry) => entry.name)).toEqual(["Jardin Albert Ier"]);
	});

	it("filters places and terminals by category and accent-insensitive query, sorted by proximity", () => {
		const nearAlbert = { latitude: 43.6956, longitude: 7.2687 };

		const all = filterMapEntries(places, terminals, placeTypes, nearAlbert, "", "all");
		expect(all.map((entry) => entry.name)).toEqual(["Jardin Albert Ier", "Colline du Château", "Borne du Château"]);

		const onlyTerminals = filterMapEntries(places, terminals, placeTypes, nearAlbert, "", "terminals");
		expect(onlyTerminals).toHaveLength(1);
		expect(onlyTerminals[0].key).toBe("terminal-chateau-01");

		const accentQuery = filterMapEntries(places, terminals, placeTypes, nearAlbert, "chateau", "all");
		expect(accentQuery.map((entry) => entry.key)).toEqual(["place-1", "terminal-chateau-01"]);

		const onlyParks = filterMapEntries(places, terminals, placeTypes, nearAlbert, "", "park");
		expect(onlyParks.map((entry) => entry.name)).toEqual(["Jardin Albert Ier"]);
	});
});
