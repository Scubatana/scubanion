import { currentPosition } from "~/utils/geolocation";
import { Directory, Filesystem, type Encoding } from "@capacitor/filesystem";
import { clampToRegion, DEFAULT_MAP_CENTER, filterMapEntries, insideBounds, REGION_BOUNDS, type Coordinates, type MapFilter, type MapPlace, type MapTerminal, type NearbyMapEntry, type PlaceTypeEntry } from "~/utils/map";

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

	const locating = useState<boolean>("map-locating", () => false);
	const steered = useState<boolean>("map-steered", () => false);

	const session = useSession();
	const player = usePlayer();

	watch([session.token, player.player], ([token, currentPlayer]) => {
		if (token === null || currentPlayer === null) {
			reset();
		}
	}, { immediate: true });

	const referencePoint = computed<Coordinates>(() => playerLocation.value ?? center.value);

	function entriesFor(filter: MapFilter): NearbyMapEntry[] {
		return filterMapEntries(places.value, terminals.value, placeTypes.value, referencePoint.value, "", filter);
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

	async function locatePlayer(askPermission: boolean): Promise<Coordinates | null> {
		const token = session.token.value;
		locating.value = true;

		try {
			return await readPosition(askPermission, token);
		} finally {
			locating.value = false;
		}
	}

	async function readPosition(askPermission: boolean, token: string | null): Promise<Coordinates | null> {
		if (!(await isLocationConsentGranted())) {
			playerLocation.value = null;

			return null;
		}

		try {
			const fix = await currentPosition(askPermission);

			if (session.token.value !== token) {
				return null;
			}

			playerLocation.value = { latitude: fix.latitude, longitude: fix.longitude };

			return playerLocation.value;
		} catch {
			return null;
		}
	}

	async function followPlayer(): Promise<void> {
		const coords = await locatePlayer(false);

		if (coords !== null && !steered.value) {
			center.value = clampToRegion(coords);
		}
	}

	async function load(): Promise<void> {
		const api = useApi();
		const fromDisk = loaded.value ? null : readCache();
		let settled = false;

		void followPlayer();

		void fromDisk?.then((cached) => {
			if (!settled && cached !== null) {
				show(cached);
			}
		});

		try {
			const [typesResponse, terminalsResponse, mapResponse] = await Promise.all([
				api.get<CatalogTypesResponse>("/catalog/types"),
				api.get<TerminalsResponse>("/bornes"),
				api.get<MapResponse>("/map")
			]);

			settled = true;
			show({ placeTypes: typesResponse.place_types.filter((entry) => entry.on_map), terminals: terminalsResponse.terminals, places: mapResponse.places });
			fromCache.value = false;
			void writeCache();
		} catch (error) {
			await fromDisk;

			if (!loaded.value) {
				throw error;
			}

			fromCache.value = true;
		}
	}

	function show(content: CachedMap): void {
		placeTypes.value = content.placeTypes;
		terminals.value = content.terminals;
		places.value = content.places;
		loaded.value = true;
	}

	async function recenterOnPlayer(): Promise<boolean> {
		const coords = await locatePlayer(true);

		if (coords !== null && insideBounds(coords, REGION_BOUNDS)) {
			center.value = coords;
		}

		return coords !== null;
	}

	function takeOver(): void {
		steered.value = true;
	}

	function moveTo(coords: Coordinates): void {
		center.value = clampToRegion(coords);
	}

	function reset(): void {
		center.value = { ...DEFAULT_MAP_CENTER };
		playerLocation.value = null;
		steered.value = false;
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
		locating,
		fromCache,
		entriesFor,
		load,
		recenterOnPlayer,
		steered,
		takeOver,
		moveTo,
		reset
	};
}
