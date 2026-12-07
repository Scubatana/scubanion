import { Directory, Filesystem } from "@capacitor/filesystem";
import { Preferences } from "@capacitor/preferences";
import { parseAlbum, storedPhoto, thumbnailData, thumbnailFromData, withPhoto, type QuestPhoto, type StoredPhoto } from "~/utils/photos";

const KEY_PREFIX = "quests.photos.";
const FOLDER = "souvenirs";

// Album local des photos de sortie, un par joueur sur ce téléphone : un autre compte connecté
// sur le même téléphone ne le voit pas, et il est effacé avec le compte.
// Preferences ne garde que la liste des photos. Chaque miniature est un fichier JPEG du dossier privé
// de l'app (souvenirs/<joueur>/<photo>.jpg) : sur Android, Preferences repose sur un seul fichier
// SharedPreferences, chargé en entier en mémoire et réécrit à chaque réglage enregistré.
export function usePhotos() {
	const album = useState<QuestPhoto[]>("quest-photos", () => []);
	const owner = useState<number | null>("quest-photos-owner", () => null);

	function playerId(): number | null {
		return usePlayer().player.value?.id ?? null;
	}

	function folder(player: number): string {
		return `${FOLDER}/${player}`;
	}

	function file(player: number, photoId: string): { path: string; directory: Directory } {
		return { path: `${folder(player)}/${photoId}.jpg`, directory: Directory.Data };
	}

	// Une photo dont le fichier manque ou ne se lit pas est laissée de côté.
	async function withThumbnail(player: number, entry: StoredPhoto): Promise<QuestPhoto | null> {
		try {
			const { data } = await Filesystem.readFile(file(player, entry.id));

			return typeof data === "string" ? { ...entry, thumbnail: thumbnailFromData(data) } : null;
		} catch {
			return null;
		}
	}

	async function load(): Promise<void> {
		const player = playerId();

		if (player === null || owner.value === player) {
			return;
		}

		const stored = parseAlbum((await Preferences.get({ key: `${KEY_PREFIX}${player}` })).value);
		const photos = await Promise.all(stored.map((entry) => withThumbnail(player, entry)));
		album.value = photos.filter((photo): photo is QuestPhoto => photo !== null);
		owner.value = player;
	}

	// La miniature est écrite avant la liste : une liste ne nomme jamais un fichier absent. Les photos
	// poussées hors de l'album (au-delà de MAX_PHOTOS) sont effacées du téléphone.
	async function add(photo: QuestPhoto): Promise<void> {
		const player = playerId();

		if (player === null) {
			return;
		}

		await load();
		await Filesystem.writeFile({ ...file(player, photo.id), data: thumbnailData(photo.thumbnail), recursive: true });
		const kept = withPhoto(album.value, photo);
		const dropped = album.value.filter((entry) => !kept.some((keptPhoto) => keptPhoto.id === entry.id));
		album.value = kept;
		await Preferences.set({ key: `${KEY_PREFIX}${player}`, value: JSON.stringify(kept.map(storedPhoto)) });
		await Promise.all(dropped.map((entry) => Filesystem.deleteFile(file(player, entry.id)).catch(() => undefined)));
	}

	function reset(): void {
		album.value = [];
		owner.value = null;
	}

	async function discard(): Promise<void> {
		const player = playerId();
		reset();

		if (player === null) {
			return;
		}

		await Preferences.remove({ key: `${KEY_PREFIX}${player}` });
		await Filesystem.rmdir({ path: folder(player), directory: Directory.Data, recursive: true }).catch(() => undefined);
	}

	return { album, load, add, reset, discard };
}
