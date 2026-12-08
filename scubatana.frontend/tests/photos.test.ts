import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ALBUM_MAX, addToAlbum, containedBox, dismissProgress, jpegThumbnail, parseAlbum, photoMoment, scaledSize, slideAt, taskPlace, toBase64, toDataUrl, UNREADABLE_PHOTO, zoomBetween, type AlbumPhoto } from "~/utils/photos";
import type { QuestTask } from "~/utils/types";

const { storage, files } = vi.hoisted(() => ({
	storage: new Map<string, string>(),
	files: new Map<string, string>()
}));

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
		rmdir: async ({ path }: { path: string }) => {
			[...files.keys()].filter((file) => file.startsWith(`${path}/`)).forEach((file) => files.delete(file));
		}
	}
}));

function photo(id: string): AlbumPhoto {
	return { id, quest: "Souvenirs de balade", task: "Prends une photo dans un parc", place: "Parc", taken_at: "2026-12-08T14:00:00.000Z", src: toDataUrl(`IMG${id}`) };
}

function signIn(id: number): void {
	usePlayer().player.value = {
		id,
		email: `joueur${id}@example.com`,
		pseudo: `Joueur ${id}`,
		birth_date: "2004-05-12",
		gender: null,
		ambition: "go_out",
		profile_completed: true,
		stats: { total_steps: 0, quests_done: 0, friends_count: 0 }
	};
}

describe("photos utils", () => {
	afterEach(() => {
		vi.unstubAllGlobals();
		vi.restoreAllMocks();
	});

	it("puts the newest photo first and pushes the oldest out of a full album", () => {
		const full = Array.from({ length: ALBUM_MAX }, (_, index) => photo(`p${index}`));

		const { album, removed } = addToAlbum(full, photo("new"));

		expect(album).toHaveLength(ALBUM_MAX);
		expect(album[0].id).toBe("new");
		expect(removed.map((entry) => entry.id)).toEqual([`p${ALBUM_MAX - 1}`]);
	});

	it("replaces a photo with the same id instead of keeping it twice", () => {
		const { album, removed } = addToAlbum([photo("a"), photo("b")], { ...photo("b"), task: "Autre" });

		expect(album.map((entry) => entry.id)).toEqual(["b", "a"]);
		expect(album[0].task).toBe("Autre");
		expect(removed).toEqual([]);
	});

	it("reads a damaged album list without failing", () => {
		expect(parseAlbum(null)).toEqual([]);
		expect(parseAlbum("{oops")).toEqual([]);
		expect(parseAlbum("{\"id\":\"a\"}")).toEqual([]);
		expect(parseAlbum(JSON.stringify([{ id: "../evil", quest: "q", task: "t", taken_at: "d" }, { id: "ok", quest: "q", task: "t", place: "Parc Phoenix", taken_at: "d", src: "huge" }, { id: "bad-place", quest: "q", task: "t", place: 3, taken_at: "d" }, { id: "nope" }])))
			.toEqual([{ id: "ok", quest: "q", task: "t", place: "Parc Phoenix", taken_at: "d" }]);
	});

	it("reads a photo kept before places were stored, with no place", () => {
		expect(parseAlbum(JSON.stringify([{ id: "old", quest: "q", task: "t", taken_at: "d" }]))).toEqual([{ id: "old", quest: "q", task: "t", place: null, taken_at: "d" }]);
	});

	it("shrinks a picture to fit a square without ever enlarging it", () => {
		expect(scaledSize(4000, 3000, 480)).toEqual({ width: 480, height: 360 });
		expect(scaledSize(3000, 4000, 480)).toEqual({ width: 360, height: 480 });
		expect(scaledSize(200, 100, 480)).toEqual({ width: 200, height: 100 });
	});

	it("draws the thumbnail at the reduced size as a JPEG", async () => {
		const close = vi.fn();
		const drawImage = vi.fn();
		vi.stubGlobal("createImageBitmap", vi.fn(async () => ({ width: 4000, height: 3000, close })));
		vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ drawImage } as unknown as CanvasRenderingContext2D);
		const toDataURL = vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockReturnValue("data:image/jpeg;base64,QUJD");

		const thumbnail = await jpegThumbnail(new Blob(["x"], { type: "image/jpeg" }));

		expect(thumbnail).toBe("data:image/jpeg;base64,QUJD");
		expect(drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, 1080, 810);
		expect(toDataURL.mock.calls[0][0]).toBe("image/jpeg");
		expect(close).toHaveBeenCalled();
	});

	it("explains that a picture cannot be read", async () => {
		vi.stubGlobal("createImageBitmap", vi.fn(async () => {
			throw new Error("bad image");
		}));

		await expect(jpegThumbnail(new Blob(["x"]))).rejects.toThrow(UNREADABLE_PHOTO);
	});

	it("stores a thumbnail as plain base64 and shows it back as a JPEG", () => {
		expect(toBase64("data:image/jpeg;base64,QUJD")).toBe("QUJD");
		expect(toDataUrl("QUJD")).toBe("data:image/jpeg;base64,QUJD");
	});

	it("dates a photo in French with its time, at the time of Paris", () => {
		expect(photoMoment("2026-12-31T23:30:00.000Z")).toBe("Vendredi 1 janvier à 00:30");
	});

	it("names the place of a task, or its type of place", () => {
		const task = { place: null, place_type: null } as unknown as QuestTask;

		expect(taskPlace({ ...task, place: { name: "Colline du Château" } } as unknown as QuestTask)).toBe("Colline du Château");
		expect(taskPlace({ ...task, place_type: { code: "park", label: "Parc" } } as unknown as QuestTask)).toBe("Parc");
		expect(taskPlace(task)).toBeNull();
	});

	it("finds where a photo is really shown inside a full screen frame", () => {
		const box = containedBox(1080, 1440, { x: 0, y: 0, width: 400, height: 800 });

		expect(box?.x).toBe(0);
		expect(box?.y).toBeCloseTo(133.33);
		expect(box?.width).toBe(400);
		expect(box?.height).toBeCloseTo(533.33);
		expect(containedBox(0, 0, { x: 0, y: 0, width: 400, height: 800 })).toBeNull();
	});

	it("moves and shrinks a shown photo onto its thumbnail", () => {
		expect(zoomBetween({ x: 0, y: 200, width: 400, height: 400 }, { x: 20, y: 100, width: 100, height: 100 })).toEqual({ x: -130, y: -250, scale: 0.25 });
	});

	it("knows which photo the gallery has scrolled to", () => {
		expect(slideAt(0, 400, 3)).toBe(0);
		expect(slideAt(410, 400, 3)).toBe(1);
		expect(slideAt(5000, 400, 3)).toBe(2);
		expect(slideAt(300, 0, 3)).toBe(0);
	});

	it("shrinks the photo and fades the background while it is pulled down", () => {
		expect(dismissProgress(0)).toEqual({ scale: 1, fade: 1 });
		expect(dismissProgress(200)).toEqual({ scale: 0.825, fade: 0.6 });
		expect(dismissProgress(2000).scale).toBeCloseTo(0.65);
		expect(dismissProgress(2000).fade).toBeCloseTo(0.2);
	});
});

describe("usePhotos", () => {
	beforeEach(() => {
		storage.clear();
		files.clear();
		clearNuxtState();
		signIn(1);
	});

	it("writes each thumbnail to its own file and keeps only the list in Preferences", async () => {
		await usePhotos().keep(photo("a"));

		expect(files.get("souvenirs/1/a.jpg")).toBe("IMGa");
		expect(JSON.parse(storage.get("quests.album.1") ?? "[]")).toEqual([{ id: "a", quest: "Souvenirs de balade", task: "Prends une photo dans un parc", place: "Parc", taken_at: "2026-12-08T14:00:00.000Z" }]);
		expect(storage.get("quests.album.1")).not.toContain("IMGa");
	});

	it("keeps one album per player on the phone", async () => {
		await usePhotos().keep(photo("a"));
		usePhotos().reset();
		signIn(2);

		await usePhotos().load();

		expect(usePhotos().album.value).toEqual([]);

		usePhotos().reset();
		signIn(1);
		await usePhotos().load();

		expect(usePhotos().album.value.map((entry) => entry.src)).toEqual([toDataUrl("IMGa")]);
	});

	it("deletes the file of a photo pushed out of a full album", async () => {
		for (let index = 0; index < ALBUM_MAX; index++) {
			await usePhotos().keep(photo(`p${index}`));
		}

		await usePhotos().keep(photo("last"));

		expect(files.has("souvenirs/1/p0.jpg")).toBe(false);
		expect(files.size).toBe(ALBUM_MAX);
		expect(usePhotos().album.value).toHaveLength(ALBUM_MAX);
	});

	it("leaves out a photo whose file has gone", async () => {
		await usePhotos().keep(photo("a"));
		await usePhotos().keep(photo("b"));
		files.delete("souvenirs/1/a.jpg");
		usePhotos().reset();

		await usePhotos().load();

		expect(usePhotos().album.value.map((entry) => entry.id)).toEqual(["b"]);
	});

	it("names the exact place once the server has validated the photo", async () => {
		await usePhotos().keep(photo("a"));

		await usePhotos().locate("a", "Jardin Albert Ier");
		usePhotos().reset();
		await usePhotos().load();

		expect(usePhotos().album.value[0].place).toBe("Jardin Albert Ier");
	});

	it("only forgets the album in memory on logout", async () => {
		await usePhotos().keep(photo("a"));

		usePhotos().reset();

		expect(usePhotos().album.value).toEqual([]);
		expect(files.has("souvenirs/1/a.jpg")).toBe(true);
	});

	it("erases the album of a deleted account from the phone", async () => {
		await usePhotos().keep(photo("a"));
		signIn(2);
		await usePhotos().keep(photo("b"));
		signIn(1);

		await usePhotos().discard();

		expect(storage.has("quests.album.1")).toBe(false);
		expect([...files.keys()]).toEqual(["souvenirs/2/b.jpg"]);
		expect(usePhotos().album.value).toEqual([]);
	});

	it("stores nothing without a signed-in player", async () => {
		usePlayer().player.value = null;

		await usePhotos().keep(photo("a"));

		expect(files.size).toBe(0);
		expect(storage.size).toBe(0);
	});
});
