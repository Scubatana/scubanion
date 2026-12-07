import { mountSuspended } from "@nuxt/test-utils/runtime";
import { flushPromises } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import QuetesPage from "~/pages/quetes.vue";
import type { PlayerQuest } from "~/utils/types";

const { httpRequest, storage, files } = vi.hoisted(() => ({
	httpRequest: vi.fn(),
	storage: new Map<string, string>(),
	files: new Map<string, string>()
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

// Ni GPS ni canvas dans les tests : la position et la miniature sont simulées.
vi.mock("~/utils/geolocation", async (importOriginal) => ({
	...(await importOriginal<typeof import("~/utils/geolocation")>()),
	currentPosition: async () => ({ latitude: 43.7, longitude: 7.26, accuracy_m: 12, mocked: false })
}));

vi.mock("~/utils/photos", async (importOriginal) => ({
	...(await importOriginal<typeof import("~/utils/photos")>()),
	thumbnailOf: async () => "data:image/jpeg;base64,QUJD"
}));

const quest: PlayerQuest = {
	id: 5,
	quest_id: 2,
	name: "Souvenirs de balade",
	description: null,
	icon: null,
	period: "weekly",
	expires_at: null,
	status: "active",
	step: 1,
	steps: 1,
	tasks: [{
		id: 9,
		type: "photo_place",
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

async function mountPage() {
	// La barre du bas charge les amis : hors sujet ici.
	mounted = await mountSuspended(QuetesPage, { global: { stubs: { BottomNav: true } } });
	await flushPromises();

	return mounted;
}

async function takePhoto(wrapper: Awaited<ReturnType<typeof mountSuspended>>): Promise<void> {
	const button = wrapper.findAll("button").find((candidate) => candidate.text() === "Prendre la photo");
	await button?.trigger("click");
	const input = wrapper.get("input[type=\"file\"]");
	Object.defineProperty(input.element, "files", { value: [new File(["photo"], "photo.jpg", { type: "image/jpeg" })], configurable: true });
	await input.trigger("change");
	await flushPromises();
}

describe("page Quêtes, photo de sortie", () => {
	beforeEach(async () => {
		httpRequest.mockReset();
		storage.clear();
		files.clear();
		clearNuxtState();
		await useSession().open("jeton-1", true, 7);
		usePlayer().player.value = {
			id: 1,
			email: "joueur1@example.com",
			pseudo: "Joueur 1",
			birth_date: "2004-05-12",
			gender: null,
			ambition: "go_out",
			profile_completed: true,
			stats: { total_steps: 0, quests_done: 0, friends_count: 0 }
		};
	});

	// Démonter avant que le test suivant vide l'état partagé, sinon la page restée montée lit un état effacé.
	afterEach(() => {
		mounted?.unmount();
		mounted = null;
	});

	it("keeps the photo in the album when the server refuses the visit, and says so", async () => {
		httpRequest.mockImplementation(async (method: string, url: string) => {
			if (url.endsWith("/companion/catalog")) {
				return { status: 200, data: { categories: [], species: [], colors: [], accessories: [] } };
			}

			if (method === "POST" && url.endsWith("/me/quests/5/tasks/9")) {
				return { status: 422, data: { message: "Certaines informations sont incorrectes.", errors: { position: ["Tu n'es pas encore sur place."] } } };
			}

			if (method === "GET" && url.endsWith("/me/quests")) {
				return { status: 200, data: { quests: [quest] } };
			}

			return { status: 200, data: {} };
		});
		const wrapper = await mountPage();

		await takePhoto(wrapper);

		expect(wrapper.text()).toContain("Tu n'es pas encore sur place. Ta photo est quand même gardée dans tes souvenirs.");
		expect(wrapper.text()).toContain("Mes souvenirs");
		expect(usePhotos().album.value).toHaveLength(1);
		expect(files.size).toBe(1);
	});
});
