import { mountSuspended } from "@nuxt/test-utils/runtime";
import { flushPromises } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import SouvenirsPage from "~/pages/souvenirs.vue";
import { toDataUrl, type AlbumPhoto } from "~/utils/photos";

vi.mock("@capacitor/preferences", () => ({
	Preferences: {
		get: async () => ({ value: null }),
		set: async () => undefined,
		remove: async () => undefined
	}
}));

vi.mock("@capacitor/filesystem", () => ({
	Directory: { Data: "DATA" },
	Filesystem: { readFile: async () => ({ data: "" }), writeFile: async () => ({ uri: "" }), deleteFile: async () => undefined, rmdir: async () => undefined }
}));

vi.mock("@capacitor/app", () => ({
	App: { addListener: async () => ({ remove: async () => undefined }) }
}));

function photo(id: string, place: string | null, takenAt: string): AlbumPhoto {
	return { id, quest: "Souvenirs de balade", task: `Photo ${id}`, place, taken_at: takenAt, src: toDataUrl(`IMG${id}`) };
}

let mounted: Awaited<ReturnType<typeof mountSuspended>> | null = null;

async function open(photos: AlbumPhoto[]): Promise<Awaited<ReturnType<typeof mountSuspended>>> {
	usePhotos().album.value = photos;
	useState("photos-album-owner").value = 7;
	mounted = await mountSuspended(SouvenirsPage, { global: { stubs: { BottomNav: true } } });
	await flushPromises();

	return mounted;
}

function galleryText(): string {
	return document.body.querySelector(".viewer")?.textContent ?? "";
}

describe("page Mes souvenirs", () => {
	beforeEach(() => {
		clearNuxtState();
		usePlayer().player.value = {
			id: 7,
			email: "lea@example.com",
			pseudo: "Lea",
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

	it("shows every photo as a small thumbnail", async () => {
		const page = await open([photo("a", "Parc Phoenix", "2026-12-08T10:12:00.000Z"), photo("b", null, "2026-12-07T16:00:00.000Z")]);

		expect(page.findAll(".album-thumb img").map((image) => image.attributes("src"))).toEqual([toDataUrl("IMGa"), toDataUrl("IMGb")]);
	});

	it("says when there is no photo yet", async () => {
		const page = await open([]);

		expect(page.text()).toContain("Aucune photo pour le moment");
	});

	it("opens a photo full screen with its place, date and time in a small band", async () => {
		const page = await open([photo("a", "Parc Phoenix", "2026-12-08T10:12:00.000Z"), photo("b", null, "2026-12-07T16:00:00.000Z")]);

		await page.findAll(".album-thumb")[1].trigger("click");
		await flushPromises();
		await new Promise((resolve) => setTimeout(resolve, 50));

		expect(document.body.querySelectorAll(".viewer-slide img")).toHaveLength(2);
		expect(galleryText()).toContain("2 / 2");
		expect(document.body.querySelector(".viewer-place")).toBeNull();
		expect(galleryText()).toContain("Lundi 7 décembre à 17:00");
	});

	it("closes the gallery with the small cross", async () => {
		const page = await open([photo("a", "Parc Phoenix", "2026-12-08T10:12:00.000Z")]);

		await page.findAll(".album-thumb")[0].trigger("click");
		await flushPromises();
		await new Promise((resolve) => setTimeout(resolve, 50));

		expect(galleryText()).toContain("Parc Phoenix");
		expect(galleryText()).toContain("Mardi 8 décembre à 11:12");

		(document.body.querySelector("[aria-label='Fermer']") as HTMLButtonElement).click();
		await flushPromises();

		expect(document.body.querySelector(".viewer")).toBeNull();
	});
});
