export interface Coordinates {
	latitude: number;
	longitude: number;
}

export interface BoundingBox {
	west: number;
	south: number;
	east: number;
	north: number;
}

export interface PlaceTypeEntry {
	code: string;
	label: string;
	icon: string;
	color: string;
	on_map: boolean;
}

export interface MapPlace {
	id: number;
	name: string;
	type: string;
	latitude: number;
	longitude: number;
	radius_m: number | null;
	outline: [number, number][] | null;
}

export interface MapTerminal {
	code: string;
	name: string;
	online: boolean;
	last_seen_at: string | null;
	place: {
		id: number;
		name: string;
		latitude: number;
		longitude: number;
	} | null;
}

export type MapFilter = "all" | "terminals" | string;

export interface NearbyMapEntry {
	key: string;
	kind: "place" | "terminal";
	name: string;
	subtitle: string;
	color: string;
	placeId: number;
	online: boolean | null;
	radiusMeters: number | null;
	coordinates: Coordinates;
	distanceMeters: number;
}

export const REGION_BOUNDS: BoundingBox = {
	west: 4.2301,
	south: 42.982,
	east: 7.719,
	north: 45.1266
};

export const DEFAULT_MAP_CENTER: Coordinates = {
	latitude: 43.697,
	longitude: 7.274
};

export const NEARBY_LIMIT = 30;

export const SEARCH_LIMIT = 30;

const EARTH_RADIUS_METERS = 6371000;

export function distanceMeters(from: Coordinates, to: Coordinates): number {
	const toRad = (deg: number) => (deg * Math.PI) / 180;
	const dLat = toRad(to.latitude - from.latitude);
	const dLng = toRad(to.longitude - from.longitude);
	const lat1 = toRad(from.latitude);
	const lat2 = toRad(to.latitude);
	const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;

	return Math.round(2 * EARTH_RADIUS_METERS * Math.asin(Math.min(1, Math.sqrt(a))));
}

export function formatDistance(meters: number): string {
	if (meters < 1000) {
		return `${Math.max(0, Math.round(meters))} m`;
	}

	const km = (meters / 1000).toFixed(1).replace(".", ",");

	return `${km} km`;
}

export function normalizeSearch(value: string): string {
	return value
		.normalize("NFD")
		.replace(/[\u0300-\u036f]/g, "")
		.toLowerCase()
		.trim();
}

function matchesSearch(text: string, needle: string): boolean {
	return needle === "" || normalizeSearch(text).includes(needle);
}

function terminalEntries(terminals: MapTerminal[], reference: Coordinates, needle: string): NearbyMapEntry[] {
	const results: NearbyMapEntry[] = [];

	for (const terminal of terminals) {
		if (terminal.place === null || !matchesSearch(`${terminal.name} ${terminal.code} ${terminal.place.name} borne`, needle)) {
			continue;
		}

		const coordinates = { latitude: terminal.place.latitude, longitude: terminal.place.longitude };

		results.push({
			key: `terminal-${terminal.code}`,
			kind: "terminal",
			name: terminal.name,
			subtitle: `Borne · ${terminal.place.name}`,
			color: terminal.online ? "#1E8A96" : "#8FA5AC",
			placeId: terminal.place.id,
			online: terminal.online,
			radiusMeters: null,
			coordinates,
			distanceMeters: distanceMeters(reference, coordinates)
		});
	}

	return results;
}

function placeEntries(places: MapPlace[], placeTypes: PlaceTypeEntry[], reference: Coordinates, needle: string): NearbyMapEntry[] {
	const typesByCode = new Map(placeTypes.map((entry) => [entry.code, entry]));
	const results: NearbyMapEntry[] = [];

	for (const place of places) {
		const placeType = typesByCode.get(place.type);
		const typeLabel = placeType?.label ?? place.type;

		if (!matchesSearch(`${place.name} ${typeLabel}`, needle)) {
			continue;
		}

		const coordinates = { latitude: place.latitude, longitude: place.longitude };

		results.push({
			key: `place-${place.id}`,
			kind: "place",
			name: place.name,
			subtitle: typeLabel,
			color: placeType?.color ?? "#2D8FA5",
			placeId: place.id,
			online: null,
			radiusMeters: place.radius_m,
			coordinates,
			distanceMeters: distanceMeters(reference, coordinates)
		});
	}

	return results;
}

export function filterMapEntries(
	places: MapPlace[],
	terminals: MapTerminal[],
	placeTypes: PlaceTypeEntry[],
	reference: Coordinates,
	query: string,
	filter: MapFilter
): NearbyMapEntry[] {
	const needle = normalizeSearch(query);
	const shownTerminals = filter === "all" || filter === "terminals" ? terminals : [];
	const shownPlaces = filter === "all" ? places : places.filter((place) => place.type === filter);
	const results = [...terminalEntries(shownTerminals, reference, needle), ...placeEntries(shownPlaces, placeTypes, reference, needle)];

	return results.sort((first, second) => first.distanceMeters - second.distanceMeters || first.name.localeCompare(second.name, "fr"));
}

export function insideBounds(point: Coordinates, box: BoundingBox): boolean {
	return point.latitude >= box.south && point.latitude <= box.north && point.longitude >= box.west && point.longitude <= box.east;
}

export function clampToRegion(point: Coordinates): Coordinates {
	return insideBounds(point, REGION_BOUNDS) ? point : DEFAULT_MAP_CENTER;
}

export function nearbyEntries(entries: NearbyMapEntry[], visible: BoundingBox, limit = NEARBY_LIMIT): NearbyMapEntry[] {
	return entries.filter((entry) => insideBounds(entry.coordinates, visible)).slice(0, limit);
}

export function searchEntries(entries: NearbyMapEntry[], query: string, limit = SEARCH_LIMIT): NearbyMapEntry[] {
	const needle = normalizeSearch(query);

	if (needle === "") {
		return [];
	}

	return entries
		.map((entry) => ({ entry, index: normalizeSearch(entry.name).indexOf(needle) }))
		.filter(({ entry, index }) => index >= 0 || normalizeSearch(entry.subtitle).includes(needle))
		.sort((first, second) => (first.index === 0 ? 0 : 1) - (second.index === 0 ? 0 : 1) || first.entry.distanceMeters - second.entry.distanceMeters)
		.slice(0, limit)
		.map(({ entry }) => entry);
}
