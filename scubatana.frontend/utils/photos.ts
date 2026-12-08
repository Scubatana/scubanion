export interface AlbumEntry {
	id: string;
	quest: string;
	task: string;
	taken_at: string;
}

export interface AlbumPhoto extends AlbumEntry {
	src: string;
}

export const ALBUM_MAX = 24;

export const THUMBNAIL_MAX_PX = 480;

export const UNREADABLE_PHOTO = "Impossible de lire cette photo. Réessaie avec l'appareil photo.";

const DATA_URL_PREFIX = "data:image/jpeg;base64,";

const SAFE_ID = /^[A-Za-z0-9_-]+$/;

export function scaledSize(width: number, height: number, max: number): { width: number; height: number } {
	const ratio = Math.min(1, max / Math.max(width, height, 1));

	return { width: Math.max(1, Math.round(width * ratio)), height: Math.max(1, Math.round(height * ratio)) };
}

export async function jpegThumbnail(image: Blob, max = THUMBNAIL_MAX_PX): Promise<string> {
	let bitmap: ImageBitmap;

	try {
		bitmap = await createImageBitmap(image);
	} catch {
		throw new Error(UNREADABLE_PHOTO);
	}

	const size = scaledSize(bitmap.width, bitmap.height, max);
	const canvas = document.createElement("canvas");
	canvas.width = size.width;
	canvas.height = size.height;
	canvas.getContext("2d")?.drawImage(bitmap, 0, 0, size.width, size.height);
	bitmap.close();

	return canvas.toDataURL("image/jpeg", 0.8);
}

export function toBase64(dataUrl: string): string {
	return dataUrl.slice(dataUrl.indexOf(",") + 1);
}

export function toDataUrl(base64: string): string {
	return `${DATA_URL_PREFIX}${base64}`;
}

export function addToAlbum<T extends AlbumEntry>(album: T[], photo: T): { album: T[]; removed: T[] } {
	const next = [photo, ...album.filter((entry) => entry.id !== photo.id)];

	return { album: next.slice(0, ALBUM_MAX), removed: next.slice(ALBUM_MAX) };
}

function isAlbumEntry(value: unknown): value is AlbumEntry {
	if (typeof value !== "object" || value === null) {
		return false;
	}

	const entry = value as Record<string, unknown>;

	return typeof entry.id === "string" && SAFE_ID.test(entry.id)
		&& typeof entry.quest === "string" && typeof entry.task === "string" && typeof entry.taken_at === "string";
}

export function parseAlbum(raw: string | null): AlbumEntry[] {
	if (raw === null) {
		return [];
	}

	try {
		const parsed = JSON.parse(raw) as unknown;

		return Array.isArray(parsed)
			? parsed.filter(isAlbumEntry).slice(0, ALBUM_MAX).map(({ id, quest, task, taken_at }) => ({ id, quest, task, taken_at }))
			: [];
	} catch {
		return [];
	}
}

export function photoId(questId: number, taskId: number, takenAt: Date): string {
	return `${questId}-${taskId}-${takenAt.getTime()}`;
}

export function photoDay(isoDate: string): string {
	return new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", timeZone: "Europe/Paris" }).format(new Date(isoDate));
}
