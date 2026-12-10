import { currentPosition } from "~/utils/geolocation";
import { Directory, Filesystem, type Encoding } from "@capacitor/filesystem";
import { clampToRegion, DEFAULT_MAP_CENTER, filterMapEntries, type Coordinates, type MapFilter, type MapPlace, type MapTerminal, type NearbyMapEntry, type PlaceTypeEntry } from "~/utils/map";

interface MapResponse {
	places: MapPlace[];
}

interface CachedMap {
	places: MapPlace[];
	placeTypes: PlaceTypeEntry[];
	terminals: MapTerminal[];
}

const CACHE_FILE = { path: "carte/lieux.json", directory: Directory.Data, encoding: "utf8" as Encoding };

interface CatalogTypesResponse {
	place_types: PlaceTypeEntry[];
}

interface TerminalsResponse {
	terminals: MapTerminal[];
}

async function isLocationConsentGranted(): Promise<boolean> {
	if (usePlayer().player.value === null) {
		return false;
	}

	try {
		return (await useConsents().ensureLoaded()).location;
	} catch {
		return false;
	}
}

export function useMap() {
	const center = useState<Coordinates>("map-center", () => ({ ...DEFAULT_MAP_CENTER }));
	const playerLocation = useState<Coordinates | null>("map-player-location", () => null);
	const placeTypes = useState<PlaceTypeEntry[]>("map-place-types", () => []);
	const places = useState<MapPlace[]>("map-places", () => []);
	const terminals = useState<MapTerminal[]>("map-terminals", () => []);
	const loaded = useState<boolean>("map-loaded", () => false);
	const fromCache = useState<boolean>("map-from-cache", () => false);

	const session = useSession();
	const player = usePlayer();

	watch([session.token, player.player], ([token, currentPlayer]) => {
		if (token === null || currentPlayer === null) {
			reset();
		}
	}, { immediate: true });

	const referencePoint = computed<Coordinates>(() => playerLocation.value ?? center.value);

	function entriesFor(filter: MapFilter): NearbyMapEntry[] {
		return filterMapEntries(places.value, terminals.value, placeTypes.value, center.value, "", filter);
	}

	async function readCache(): Promise<CachedMap | null> {
		try {
			const { data } = await Filesystem.readFile(CACHE_FILE);

			return typeof data === "string" ? JSON.parse(data) as CachedMap : null;
		} catch {
			return null;
		}
	}

	async function writeCache(): Promise<void> {
		const data = JSON.stringify({ places: places.value, placeTypes: placeTypes.value, terminals: terminals.value });

		await Filesystem.writeFile({ ...CACHE_FILE, data, recursive: true }).catch(() => undefined);
	}

	async function locatePlayer(askPermission: boolean): Promise<boolean> {
		if (!(await isLocationConsentGranted())) {
			playerLocation.value = null;

			return false;
		}

		try {
			const fix = await currentPosition(askPermission);
			const coords = { latitude: fix.latitude, longitude: fix.longitude };

			playerLocation.value = coords;
			center.value = clampToRegion(coords);

			return true;
		} catch {
			return false;
		}
	}

	async function load(): Promise<void> {
		const api = useApi();

		const locating = locatePlayer(false);

		try {
			const [typesResponse, terminalsResponse, mapResponse] = await Promise.all([
				api.get<CatalogTypesResponse>("/catalog/types"),
				api.get<TerminalsResponse>("/bornes"),
				api.get<MapResponse>("/map")
			]);

			placeTypes.value = typesResponse.place_types.filter((entry) => entry.on_map);
			terminals.value = terminalsResponse.terminals;
			places.value = mapResponse.places;
			fromCache.value = false;
			void writeCache();
		} catch (error) {
			const cached = await readCache();

			if (cached === null) {
				throw error;
			}

			places.value = cached.places;
			placeTypes.value = cached.placeTypes;
			terminals.value = cached.terminals;
			fromCache.value = true;
		} finally {
			await locating;
		}

		loaded.value = true;
	}

	async function recenterOnPlayer(): Promise<boolean> {
		return locatePlayer(true);
	}

	function moveTo(coords: Coordinates): void {
		center.value = clampToRegion(coords);
	}

	function reset(): void {
		center.value = { ...DEFAULT_MAP_CENTER };
		playerLocation.value = null;
		placeTypes.value = [];
		places.value = [];
		terminals.value = [];
		loaded.value = false;
		fromCache.value = false;
	}

	return {
		center,
		playerLocation,
		referencePoint,
		placeTypes,
		places,
		terminals,
		loaded,
		fromCache,
		entriesFor,
		load,
		recenterOnPlayer,
		moveTo,
		reset
	};
}
