import type { QuestTask } from "~/utils/types";

export interface AlbumEntry {
	id: string;
	quest: string;
	task: string;
	place: string | null;
	taken_at: string;
}

export interface AlbumPhoto extends AlbumEntry {
	src: string;
}

export const ALBUM_MAX = 24;

export const THUMBNAIL_MAX_PX = 1080;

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
		&& typeof entry.quest === "string" && typeof entry.task === "string" && typeof entry.taken_at === "string"
		&& (entry.place === undefined || entry.place === null || typeof entry.place === "string");
}

export function parseAlbum(raw: string | null): AlbumEntry[] {
	if (raw === null) {
		return [];
	}

	try {
		const parsed = JSON.parse(raw) as unknown;

		return Array.isArray(parsed)
			? parsed.filter(isAlbumEntry).slice(0, ALBUM_MAX).map(({ id, quest, task, place, taken_at }) => ({ id, quest, task, place: place ?? null, taken_at }))
			: [];
	} catch {
		return [];
	}
}

export function photoId(questId: number, taskId: number, takenAt: Date): string {
	return `${questId}-${taskId}-${takenAt.getTime()}`;
}

export function photoMoment(isoDate: string): string {
	const date = new Date(isoDate);
	const day = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Paris" }).format(date);
	const time = new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" }).format(date);

	return `${day.charAt(0).toUpperCase()}${day.slice(1)} à ${time}`;
}

export function taskPlace(task: QuestTask): string | null {
	return task.place?.name ?? task.place_type?.label ?? null;
}

export interface Box {
	x: number;
	y: number;
	width: number;
	height: number;
}

export interface Zoom {
	x: number;
	y: number;
	scale: number;
}

export const DISMISS_DISTANCE_PX = 120;

export function containedBox(naturalWidth: number, naturalHeight: number, frame: Box): Box | null {
	if (naturalWidth <= 0 || naturalHeight <= 0 || frame.width <= 0 || frame.height <= 0) {
		return null;
	}

	const scale = Math.min(frame.width / naturalWidth, frame.height / naturalHeight);
	const width = naturalWidth * scale;
	const height = naturalHeight * scale;

	return { x: frame.x + (frame.width - width) / 2, y: frame.y + (frame.height - height) / 2, width, height };
}

export function zoomBetween(shown: Box, target: Box): Zoom {
	return {
		x: target.x + target.width / 2 - (shown.x + shown.width / 2),
		y: target.y + target.height / 2 - (shown.y + shown.height / 2),
		scale: Math.min(target.width / shown.width, target.height / shown.height)
	};
}

export function slideAt(scrollLeft: number, width: number, count: number): number {
	if (width <= 0 || count === 0) {
		return 0;
	}

	return Math.min(count - 1, Math.max(0, Math.round(scrollLeft / width)));
}

export function dismissProgress(dragY: number): { scale: number; fade: number } {
	const ratio = Math.min(1, Math.max(0, dragY) / 400);

	return { scale: 1 - ratio * 0.35, fade: 1 - ratio * 0.8 };
}
