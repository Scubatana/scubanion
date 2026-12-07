// Photos de sortie (tâches `photo` des quêtes). Elles ne quittent jamais le téléphone : seule une
// miniature est gardée dans l'album local du joueur, et le serveur ne reçoit que la position.

export interface QuestPhoto {
	id: string;
	quest: string;
	label: string;
	taken_at: string;
	// Miniature JPEG en data URL, pour l'affichage. Sur le téléphone, elle est rangée dans son propre fichier.
	thumbnail: string;
}

// Une entrée de la liste gardée dans Preferences : tout sauf la miniature.
export type StoredPhoto = Omit<QuestPhoto, "thumbnail">;

export const MAX_PHOTOS = 24;

export const THUMBNAIL_SIZE = 480;

export const PHOTO_ERROR = "Impossible de lire cette photo. Réessaie avec l'appareil photo.";

export const PHOTO_KEPT = "Ta photo est quand même gardée dans tes souvenirs.";

const JPEG_DATA_URL = "data:image/jpeg;base64,";

export function withPhoto<T extends { id: string }>(album: T[], photo: T): T[] {
	return [photo, ...album.filter((entry) => entry.id !== photo.id)].slice(0, MAX_PHOTOS);
}

export function parseAlbum(raw: string | null): StoredPhoto[] {
	try {
		const parsed: unknown = JSON.parse(raw ?? "[]");

		return Array.isArray(parsed) ? parsed.filter(isStoredPhoto).map(storedPhoto).slice(0, MAX_PHOTOS) : [];
	} catch {
		return [];
	}
}

// L'identifiant sert de nom de fichier : lettres, chiffres, tirets et soulignés seulement.
function isStoredPhoto(value: unknown): value is StoredPhoto {
	if (typeof value !== "object" || value === null) {
		return false;
	}

	const photo = value as Record<string, unknown>;

	return ["id", "quest", "label", "taken_at"].every((field) => typeof photo[field] === "string")
		&& /^[\w-]+$/.test(String(photo.id));
}

export function storedPhoto(photo: StoredPhoto): StoredPhoto {
	return { id: photo.id, quest: photo.quest, label: photo.label, taken_at: photo.taken_at };
}

// Contenu du fichier d'une miniature : le JPEG en base64, sans l'en-tête de la data URL.
export function thumbnailData(thumbnail: string): string {
	return thumbnail.slice(thumbnail.indexOf(",") + 1);
}

export function thumbnailFromData(data: string): string {
	return `${JPEG_DATA_URL}${data}`;
}

export function fitWithin(width: number, height: number, max: number): { width: number; height: number } {
	const scale = Math.min(1, max / Math.max(width, height, 1));

	return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

export function photoDate(isoDate: string): string {
	return new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", timeZone: "Europe/Paris" }).format(new Date(isoDate));
}

export async function thumbnailOf(file: Blob, max = THUMBNAIL_SIZE): Promise<string> {
	try {
		const bitmap = await createImageBitmap(file);
		const { width, height } = fitWithin(bitmap.width, bitmap.height, max);
		const canvas = document.createElement("canvas");
		canvas.width = width;
		canvas.height = height;
		canvas.getContext("2d")?.drawImage(bitmap, 0, 0, width, height);
		bitmap.close();

		return canvas.toDataURL("image/jpeg", 0.75);
	} catch {
		throw new Error(PHOTO_ERROR);
	}
}
