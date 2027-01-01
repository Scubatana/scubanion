import { mockNuxtImport } from "@nuxt/test-utils/runtime";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_MAP_CENTER } from "~/utils/map";

const mocks = vi.hoisted(() => ({
	httpRequest: vi.fn(),
	navigateTo: vi.fn(),
	currentPosition: vi.fn(),
	storage: new Map<string, string>(),
	files: new Map<string, string>()
}));

vi.mock("~/utils/http", () => ({ httpRequest: mocks.httpRequest }));

vi.mock("~/utils/geolocation", () => ({ currentPosition: mocks.currentPosition }));

vi.mock("@capacitor/preferences", () => ({
	Preferences: {
		get: async ({ key }: { key: string }) => ({ value: mocks.storage.get(key) ?? null }),
		set: async ({ key, value }: { key: string; value: string }) => {
			mocks.storage.set(key, value);
		},
		remove: async ({ key }: { key: string }) => {
			mocks.storage.delete(key);
		}
	}
}));

vi.mock("@capacitor/filesystem", () => ({
	Directory: { Data: "DATA" },
	Filesystem: {
		readFile: async ({ path }: { path: string }) => {
			if (!mocks.files.has(path)) {
				throw new Error("absent");
			}

			return { data: mocks.files.get(path) };
		},
		writeFile: async ({ path, data }: { path: string; data: string }) => {
			mocks.files.set(path, data);
			return { uri: path };
		}
	}
}));

mockNuxtImport("navigateTo", () => mocks.navigateTo);

describe("useMap", () => {
	beforeEach(async () => {
		mocks.httpRequest.mockReset();
		mocks.navigateTo.mockReset();
		mocks.currentPosition.mockReset();
		mocks.storage.clear();
		mocks.files.clear();
		clearNuxtState();
		await useSession().open("jeton-1", true);
		usePlayer().player.value = {
			id: 7,
			email: "lea@example.com",
			pseudo: "Lea",
			birth_date: "2004-05-12",
			gender: null,
			ambition: "fitness",
			profile_completed: true,
			stats: { total_steps: 0, quests_done: 0, friends_count: 0 }
		};
	});

	it("loads visible place types, terminals and map places around the default center when GPS is unavailable", async () => {
		mocks.storage.set("consents.7", JSON.stringify({ steps: true, location: true }));
		mocks.currentPosition.mockRejectedValue(new Error("Position indisponible"));
		mocks.httpRequest
			.mockResolvedValueOnce({
				status: 200,
				data: {
					place_types: [
						{ code: "park", label: "Parc", icon: "tree", color: "#4FA871", on_map: true },
						{ code: "hidden", label: "Caché", icon: "eye", color: "#000000", on_map: false }
					]
				}
			})
			.mockResolvedValueOnce({
				status: 200,
				data: {
					terminals: [{ code: "chateau-01", name: "Borne du Château", online: true, last_seen_at: null, place: { id: 1, name: "Château", latitude: 43.6953, longitude: 7.2817 } }]
				}
			})
			.mockResolvedValueOnce({
				status: 200,
				data: {
					places: [{ id: 1, name: "Colline du Château", type: "park", latitude: 43.6953, longitude: 7.2806, radius_m: 150, outline: null }]
				}
			});

		const map = useMap();
		await map.load();

		expect(map.center.value).toEqual(DEFAULT_MAP_CENTER);
		expect(map.playerLocation.value).toBeNull();
		expect(map.placeTypes.value.map((entry) => entry.code)).toEqual(["park"]);
		expect(map.terminals.value).toHaveLength(1);
		expect(map.places.value).toHaveLength(1);
		expect(mocks.httpRequest.mock.calls[2][1]).toMatch(/\/api\/map$/);
	});

	it("centers on the player when GPS is granted", async () => {
		mocks.storage.set("consents.7", JSON.stringify({ steps: true, location: true }));
		mocks.currentPosition.mockResolvedValue({
			latitude: 43.7001,
			longitude: 7.2654,
			accuracy_m: 10,
			mocked: false,
			recorded_at: "2026-10-13T15:00:00.000Z"
		});
		mocks.httpRequest
			.mockResolvedValueOnce({ status: 200, data: { place_types: [] } })
			.mockResolvedValueOnce({ status: 200, data: { terminals: [] } })
			.mockResolvedValueOnce({ status: 200, data: { places: [] } });

		const map = useMap();
		await map.load();

		expect(map.playerLocation.value).toEqual({ latitude: 43.7001, longitude: 7.2654 });
		expect(map.center.value).toEqual({ latitude: 43.7001, longitude: 7.2654 });
		expect(mocks.httpRequest).toHaveBeenCalledTimes(3);
	});

	it("keeps the map on the region when the player is far away", async () => {
		mocks.storage.set("consents.7", JSON.stringify({ steps: true, location: true }));
		mocks.currentPosition.mockResolvedValue({ latitude: 48.8566, longitude: 2.3522, accuracy_m: 10, mocked: false, recorded_at: "2026-10-13T15:00:00.000Z" });
		mocks.httpRequest
			.mockResolvedValueOnce({ status: 200, data: { place_types: [] } })
			.mockResolvedValueOnce({ status: 200, data: { terminals: [] } })
			.mockResolvedValueOnce({ status: 200, data: { places: [] } });

		const map = useMap();
		await map.load();

		expect(map.playerLocation.value).toEqual({ latitude: 48.8566, longitude: 2.3522 });
		expect(map.center.value).toEqual(DEFAULT_MAP_CENTER);
	});

	it("shows the places of the last connection when the server cannot be reached", async () => {
		mocks.storage.set("consents.7", JSON.stringify({ steps: true, location: false }));
		const place = { id: 1, name: "Parc Phoenix", type: "park", latitude: 43.6669, longitude: 7.2153, radius_m: 200, outline: null };
		mocks.httpRequest
			.mockResolvedValueOnce({ status: 200, data: { place_types: [{ code: "park", label: "Parc", icon: "tree", color: "#4FA871", on_map: true }] } })
			.mockResolvedValueOnce({ status: 200, data: { terminals: [] } })
			.mockResolvedValueOnce({ status: 200, data: { places: [place] } });

		const map = useMap();
		await map.load();
		await vi.waitFor(() => expect(mocks.files.size).toBe(1));
		map.reset();

		mocks.httpRequest.mockRejectedValue(new Error("Hors ligne"));
		await map.load();

		expect(map.places.value).toEqual([place]);
		expect(map.placeTypes.value.map((entry) => entry.code)).toEqual(["park"]);
		expect(map.fromCache.value).toBe(true);
		expect(map.loaded.value).toBe(true);
	});

	it("reports the error when the server cannot be reached and nothing was kept", async () => {
		mocks.httpRequest.mockRejectedValue(new Error("Hors ligne"));

		await expect(useMap().load()).rejects.toThrow("Impossible de joindre le serveur");
		expect(useMap().loaded.value).toBe(false);
	});

	it("asks for the position again when the player wants to be centered", async () => {
		mocks.storage.set("consents.7", JSON.stringify({ steps: true, location: true }));
		mocks.currentPosition.mockResolvedValue({ latitude: 43.7001, longitude: 7.2654, accuracy_m: 10, mocked: false, recorded_at: "2026-10-13T15:00:00.000Z" });
		const map = useMap();

		expect(await map.recenterOnPlayer()).toBe(true);
		expect(mocks.currentPosition).toHaveBeenCalledWith(true);
		expect(map.referencePoint.value).toEqual({ latitude: 43.7001, longitude: 7.2654 });
	});

	it("brings the center back to the region when the map is moved out of it", () => {
		const map = useMap();

		map.moveTo({ latitude: 43.3, longitude: 5.4 });
		expect(map.center.value).toEqual({ latitude: 43.3, longitude: 5.4 });

		map.moveTo({ latitude: 48.8, longitude: 2.3 });
		expect(map.center.value).toEqual(DEFAULT_MAP_CENTER);
	});

	it("does not locate the player or send GPS coordinates when location consent is revoked", async () => {
		mocks.storage.set("consents.7", JSON.stringify({ steps: true, location: false }));
		mocks.httpRequest
			.mockResolvedValueOnce({ status: 200, data: { place_types: [] } })
			.mockResolvedValueOnce({ status: 200, data: { terminals: [] } })
			.mockResolvedValueOnce({ status: 200, data: { places: [] } });

		const map = useMap();
		await map.load();

		expect(mocks.currentPosition).not.toHaveBeenCalled();
		expect(map.playerLocation.value).toBeNull();
		expect(map.center.value).toEqual(DEFAULT_MAP_CENTER);
	});

	it("resets map state on logout and on 401 unauthenticated response", async () => {
		mocks.storage.set("consents.7", JSON.stringify({ steps: true, location: true }));
		mocks.currentPosition.mockResolvedValue({
			latitude: 43.7001,
			longitude: 7.2654,
			accuracy_m: 10,
			mocked: false,
			recorded_at: "2026-10-13T15:00:00.000Z"
		});
		mocks.httpRequest
			.mockResolvedValueOnce({ status: 200, data: { place_types: [] } })
			.mockResolvedValueOnce({ status: 200, data: { terminals: [] } })
			.mockResolvedValueOnce({ status: 200, data: { places: [] } });

		const map = useMap();
		await map.load();
		expect(map.playerLocation.value).not.toBeNull();
		expect(map.loaded.value).toBe(true);

		await useAuth().logout();
		expect(map.playerLocation.value).toBeNull();
		expect(map.center.value).toEqual(DEFAULT_MAP_CENTER);
		expect(map.loaded.value).toBe(false);

		await useSession().open("jeton-2", true);
		usePlayer().player.value = {
			id: 2,
			email: "autre@example.com",
			pseudo: "Autre",
			birth_date: "2000-01-01",
			gender: null,
			ambition: "explore",
			profile_completed: true,
			stats: { total_steps: 0, quests_done: 0, friends_count: 0 }
		};
		mocks.storage.set("consents.2", JSON.stringify({ steps: true, location: true }));
		mocks.httpRequest
			.mockResolvedValueOnce({ status: 200, data: { place_types: [] } })
			.mockResolvedValueOnce({ status: 200, data: { terminals: [] } })
			.mockResolvedValueOnce({ status: 200, data: { places: [] } });
		await map.load();
		expect(map.playerLocation.value).not.toBeNull();

		mocks.httpRequest.mockResolvedValueOnce({ status: 401, data: { message: "Unauthenticated." } });
		await expect(useApi().get("/map")).rejects.toThrow();
		expect(map.playerLocation.value).toBeNull();
		expect(map.center.value).toEqual(DEFAULT_MAP_CENTER);
		expect(map.loaded.value).toBe(false);
	});
});
