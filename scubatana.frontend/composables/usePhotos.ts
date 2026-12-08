import { Directory, Filesystem } from "@capacitor/filesystem";
import { Preferences } from "@capacitor/preferences";
import { addToAlbum, parseAlbum, toBase64, toDataUrl, type AlbumEntry, type AlbumPhoto } from "~/utils/photos";

const ALBUM_KEY_PREFIX = "quests.album.";
const ALBUM_FOLDER = "souvenirs";

export function usePhotos() {
	const album = useState<AlbumPhoto[]>("photos-album", () => []);
	const albumOwner = useState<number | null>("photos-album-owner", () => null);

	function currentPlayer(): number | null {
		return usePlayer().player.value?.id ?? null;
	}

	function folderOf(playerId: number): string {
		return `${ALBUM_FOLDER}/${playerId}`;
	}

	function fileOf(playerId: number, id: string): { path: string; directory: Directory } {
		return { path: `${folderOf(playerId)}/${id}.jpg`, directory: Directory.Data };
	}

	function entryOf(photo: AlbumPhoto): AlbumEntry {
		return { id: photo.id, quest: photo.quest, task: photo.task, place: photo.place, taken_at: photo.taken_at };
	}

	async function readPhoto(playerId: number, entry: AlbumEntry): Promise<AlbumPhoto | null> {
		try {
			const { data } = await Filesystem.readFile(fileOf(playerId, entry.id));

			return typeof data === "string" ? { ...entry, src: toDataUrl(data) } : null;
		} catch {
			return null;
		}
	}

	async function load(): Promise<void> {
		const playerId = currentPlayer();

		if (playerId === null || albumOwner.value === playerId) {
			return;
		}

		const entries = parseAlbum((await Preferences.get({ key: `${ALBUM_KEY_PREFIX}${playerId}` })).value);
		const photos = await Promise.all(entries.map((entry) => readPhoto(playerId, entry)));
		album.value = photos.filter((photo): photo is AlbumPhoto => photo !== null);
		albumOwner.value = playerId;
	}

	async function keep(photo: AlbumPhoto): Promise<void> {
		const playerId = currentPlayer();

		if (playerId === null) {
			return;
		}

		await load();
		await Filesystem.writeFile({ ...fileOf(playerId, photo.id), data: toBase64(photo.src), recursive: true });
		const { album: next, removed } = addToAlbum(album.value, photo);
		album.value = next;
		await Preferences.set({ key: `${ALBUM_KEY_PREFIX}${playerId}`, value: JSON.stringify(next.map(entryOf)) });
		await Promise.all(removed.map((old) => Filesystem.deleteFile(fileOf(playerId, old.id)).catch(() => undefined)));
	}

	async function locate(id: string, place: string): Promise<void> {
		const playerId = currentPlayer();

		if (playerId === null || !album.value.some((photo) => photo.id === id)) {
			return;
		}

		album.value = album.value.map((photo) => (photo.id === id ? { ...photo, place } : photo));
		await Preferences.set({ key: `${ALBUM_KEY_PREFIX}${playerId}`, value: JSON.stringify(album.value.map(entryOf)) });
	}

	function reset(): void {
		album.value = [];
		albumOwner.value = null;
	}

	async function discard(): Promise<void> {
		const playerId = currentPlayer();
		reset();

		if (playerId === null) {
			return;
		}

		await Preferences.remove({ key: `${ALBUM_KEY_PREFIX}${playerId}` });
		await Filesystem.rmdir({ path: folderOf(playerId), directory: Directory.Data, recursive: true }).catch(() => undefined);
	}

	return { album, load, keep, locate, reset, discard };
}
