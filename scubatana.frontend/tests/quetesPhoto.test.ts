import { mockNuxtImport, mountSuspended } from "@nuxt/test-utils/runtime";
import { flushPromises } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import QuetesPage from "~/pages/quetes.vue";
import { NO_CAMERA } from "~/utils/photoCapture";
import type { PlayerQuest } from "~/utils/types";

const { httpRequest, storage, files, startPosition, cameraFound } = vi.hoisted(() => ({
	httpRequest: vi.fn(),
	storage: new Map<string, string>(),
	files: new Map<string, string>(),
	startPosition: vi.fn(),
	cameraFound: { value: true }
}));

vi.mock("~/utils/http", () => ({ httpRequest }));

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
		readFile: async ({ path }: { path: string }) => {
			if (!files.has(path)) {
				throw new Error("File does not exist.");
			}

			return { data: files.get(path) };
		},
		writeFile: async ({ path, data }: { path: string; data: string }) => {
			files.set(path, data);

			return { uri: path };
		},
		deleteFile: async ({ path }: { path: string }) => {
			files.delete(path);
		},
		rmdir: async () => undefined
	}
}));

vi.mock("@capacitor/app", () => ({
	App: { addListener: async () => ({ remove: async () => undefined }) }
}));

vi.mock("~/utils/geolocation", async (importOriginal) => ({
	...(await importOriginal<typeof import("~/utils/geolocation")>()),
	currentPosition: async () => ({ latitude: 43.6953, longitude: 7.2806, accuracy_m: 12, mocked: false, recorded_at: "2026-12-08T14:00:00.000Z" })
}));

vi.mock("~/utils/photos", async (importOriginal) => ({
	...(await importOriginal<typeof import("~/utils/photos")>()),
	jpegThumbnail: async () => "data:image/jpeg;base64,QUJD"
}));

vi.mock("~/utils/photoCapture", async (importOriginal) => ({
	...(await importOriginal<typeof import("~/utils/photoCapture")>()),
	photoCaptureAvailable: async () => cameraFound.value
}));

mockNuxtImport("useSteps", () => () => ({ settled: async () => undefined }));

mockNuxtImport("usePosition", () => () => ({ start: startPosition, stop: vi.fn() }));

const quest: PlayerQuest = {
	id: 5,
	quest_id: 2,
	name: "Souvenirs de balade",
	description: null,
	icon: null,
	period: "once",
	expires_at: null,
	status: "active",
	step: 1,
	steps: 1,
	tasks: [{
		id: 9,
		type: "photo_place_type",
		action: "photo",
		description: "Prends une photo dans un parc",
		target: 1,
		value: 0,
		completed: false,
		place: null,
		place_type: { code: "park", label: "Parc" },
		questions: null,
		rewards: []
	}],
	step_rewards: [],
	quest_rewards: [],
	rewards_to_claim: []
};

let mounted: Awaited<ReturnType<typeof mountSuspended>> | null = null;

function serverAnswers(photoAnswer: () => Promise<unknown>): void {
	httpRequest.mockImplementation(async (method: string, url: string) => {
		if (url.endsWith("/companion/catalog")) {
			return { status: 200, data: { categories: [], species: [], colors: [], accessories: [] } };
		}

		if (method === "POST" && url.endsWith("/me/quests/5/tasks/9")) {
			return photoAnswer();
		}

		if (method === "GET" && url.endsWith("/me/quests")) {
			return { status: 200, data: { quests: [quest] } };
		}

		return { status: 200, data: {} };
	});
}

async function takePhoto(): Promise<Awaited<ReturnType<typeof mountSuspended>>> {
	mounted = await mountSuspended(QuetesPage, { global: { stubs: { BottomNav: true } } });
	await flushPromises();
	await mounted.findAll("button").find((button) => button.text() === "Prendre la photo")?.trigger("click");
	await flushPromises();
	const input = mounted.get("input[type=\"file\"]");
	Object.defineProperty(input.element, "files", { value: [new File(["photo"], "photo.jpg", { type: "image/jpeg" })], configurable: true });
	await input.trigger("change");
	await flushPromises();

	return mounted;
}

function sentBody(): Record<string, unknown> {
	const call = httpRequest.mock.calls.find(([method, url]) => method === "POST" && String(url).endsWith("/me/quests/5/tasks/9"));

	return (call?.[3] ?? {}) as Record<string, unknown>;
}

describe("page Quêtes, photo de sortie", () => {
	beforeEach(async () => {
		httpRequest.mockReset();
		startPosition.mockReset();
		cameraFound.value = true;
		storage.clear();
		files.clear();
		clearNuxtState();
		await useSession().open("jeton-1", true, 7);
		usePlayer().player.value = {
			id: 7,
			email: "joueur7@example.com",
			pseudo: "Joueur 7",
			birth_date: "2004-05-12",
			gender: null,
			ambition: "go_out",
			profile_completed: true,
			stats: { total_steps: 0, quests_done: 0, friends_count: 0 }
		};
	});

	afterEach(() => {
		mounted?.unmount();
		mounted = null;
	});

	it("sends only the position, never the picture, and keeps the photo with the place validated by the server", async () => {
		serverAnswers(async () => ({ status: 200, data: { status: "completed", quest: null, place: { name: "Jardin Albert Ier" } } }));

		const page = await takePhoto();

		expect(sentBody()).toMatchObject({ latitude: 43.6953, longitude: 7.2806, accuracy_m: 12, mocked: false });
		expect(JSON.stringify(sentBody())).not.toContain("QUJD");
		expect(page.text()).toContain("Photo gardée dans tes souvenirs.");
		expect(usePhotos().album.value[0].place).toBe("Jardin Albert Ier");
		expect(page.get("a.album-link").attributes("href")).toBe("/souvenirs");
		expect(page.get("a.album-link").text()).toContain("1 photo");
	});

	it("keeps the photo in the album when the server refuses it, and says so", async () => {
		serverAnswers(async () => ({ status: 422, data: { message: "Certaines informations sont incorrectes.", errors: { position: ["Tu n'es pas encore sur place."] } } }));

		const page = await takePhoto();

		expect(page.text()).toContain("Tu n'es pas encore sur place. Ta photo reste dans tes souvenirs.");
		expect(usePhotos().album.value).toHaveLength(1);
		expect(usePhotos().album.value[0].place).toBe("Parc");
		expect(files.size).toBe(1);
	});

	it("sends nothing and says why when the player turned the location off in the app", async () => {
		storage.set("consents.7", JSON.stringify({ steps: true, location: false }));
		serverAnswers(async () => ({ status: 200, data: { status: "completed", quest: null } }));

		const page = await takePhoto();

		expect(sentBody()).toEqual({});
		expect(page.text()).toContain("Active ta position dans les paramètres pour valider ce lieu.");
	});

	it("queues the photo like a check-in when there is no network", async () => {
		serverAnswers(async () => {
			throw new TypeError("Failed to fetch");
		});

		const page = await takePhoto();

		expect(page.text()).toContain("Pas de réseau : ta validation sera envoyée dès son retour.");
		expect(useQuests().waiting(5, 9)).toBe(true);
		expect(JSON.parse(storage.get("quests.pending.7") ?? "[]")[0].body).toMatchObject({ latitude: 43.6953, recorded_at: "2026-12-08T14:00:00.000Z" });
		expect(usePhotos().album.value).toHaveLength(1);
	});

	it("says that the phone has no camera instead of opening the gallery", async () => {
		cameraFound.value = false;
		serverAnswers(async () => ({ status: 200, data: {} }));
		mounted = await mountSuspended(QuetesPage, { global: { stubs: { BottomNav: true } } });
		await flushPromises();
		const opened = vi.spyOn(mounted.get("input[type='file']").element as HTMLInputElement, "click");
		await mounted.findAll("button").find((button) => button.text() === "Prendre la photo")?.trigger("click");
		await flushPromises();

		expect(opened).not.toHaveBeenCalled();
		expect(mounted.get(".quest-task .form-error").text()).toBe(NO_CAMERA);
	});

	it("shows the result over the page, wherever the player has scrolled", async () => {
		serverAnswers(async () => ({ status: 200, data: { status: "completed", quest: null, place: null } }));

		const page = await takePhoto();

		expect(page.get(".toast[role='status']").text()).toBe("Photo gardée dans tes souvenirs.");
	});

	it("gives the camera field a name for screen readers", async () => {
		serverAnswers(async () => ({ status: 200, data: {} }));
		mounted = await mountSuspended(QuetesPage, { global: { stubs: { BottomNav: true } } });

		expect(mounted.get("input[type='file']").attributes("aria-label")).toBe("Photo de la quête");
	});
});
