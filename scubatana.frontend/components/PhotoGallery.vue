<script setup lang="ts">
import { containedBox, DISMISS_DISTANCE_PX, dismissProgress, photoMoment, slideAt, zoomBetween, type AlbumPhoto, type Box, type Zoom } from "~/utils/photos";

const props = defineProps<{
	photos: AlbumPhoto[];
	start: number;
}>();

const emit = defineEmits<{
	close: [];
}>();

const ZOOM_MS = 260;
const TAP_PX = 8;
const DRAG_START_PX = 10;

const track = ref<HTMLElement | null>(null);
const index = ref(props.start);
const chrome = ref(true);
const opened = ref(false);
const closing = ref(false);
const animating = ref(false);
const zoom = ref<Zoom | null>(null);
const dragY = ref(0);
let pointer: { x: number; y: number } | null = null;
let pullingDown = false;

const photo = computed(() => props.photos[index.value] ?? null);
const progress = computed(() => dismissProgress(dragY.value));
const showChrome = computed(() => chrome.value && opened.value && !closing.value && zoom.value === null && dragY.value === 0);
const backdropStyle = computed(() => ({
	opacity: !opened.value || closing.value ? 0 : progress.value.fade,
	transition: dragY.value > 0 ? "none" : `opacity ${ZOOM_MS}ms ease`
}));

function imageAt(position: number): HTMLImageElement | null {
	return track.value?.querySelectorAll<HTMLImageElement>(".viewer-slide img")[position] ?? null;
}

function boxOf(element: Element): Box {
	const rect = element.getBoundingClientRect();

	return { x: rect.left, y: rect.top, width: rect.width, height: rect.height };
}

function zoomToThumbnail(position: number): Zoom | null {
	const image = imageAt(position);
	const thumbnail = document.querySelector(`[data-photo-id="${props.photos[position]?.id}"]`);
	const frame = track.value === null ? null : boxOf(track.value);

	if (image === null || thumbnail === null || frame === null) {
		return null;
	}

	const shown = containedBox(image.naturalWidth, image.naturalHeight, frame);
	const target = boxOf(thumbnail);

	return shown === null || target.width <= 0 ? null : zoomBetween(shown, target);
}

function slideStyle(position: number): Record<string, string> | undefined {
	if (position !== index.value) {
		return undefined;
	}

	if (zoom.value !== null) {
		return {
			transform: `translate(${zoom.value.x}px, ${zoom.value.y}px) scale(${zoom.value.scale})`,
			transition: animating.value ? `transform ${ZOOM_MS}ms ease` : "none"
		};
	}

	if (dragY.value > 0) {
		return { transform: `translateY(${dragY.value}px) scale(${progress.value.scale})`, transition: "none" };
	}

	return { transition: `transform ${ZOOM_MS}ms ease` };
}

function onScroll(): void {
	if (track.value !== null) {
		index.value = slideAt(track.value.scrollLeft, track.value.clientWidth, props.photos.length);
	}
}

function onPointerDown(event: PointerEvent): void {
	pointer = { x: event.clientX, y: event.clientY };
	pullingDown = false;
}

function onPointerMove(event: PointerEvent): void {
	if (pointer === null || closing.value) {
		return;
	}

	const dx = event.clientX - pointer.x;
	const dy = event.clientY - pointer.y;

	if (!pullingDown && dy > DRAG_START_PX && dy > Math.abs(dx)) {
		pullingDown = true;
	}

	if (pullingDown) {
		dragY.value = Math.max(0, dy);
	}
}

function onPointerUp(event: PointerEvent): void {
	if (pointer === null) {
		return;
	}

	const moved = Math.hypot(event.clientX - pointer.x, event.clientY - pointer.y);

	if (pullingDown && dragY.value > DISMISS_DISTANCE_PX) {
		close();
	} else if (!pullingDown && moved < TAP_PX) {
		chrome.value = !chrome.value;
	}

	if (!closing.value) {
		dragY.value = 0;
	}

	pointer = null;
	pullingDown = false;
}

function onPointerCancel(): void {
	pointer = null;
	pullingDown = false;
	dragY.value = 0;
}

function nextFrame(): Promise<void> {
	return new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
}

function close(): void {
	if (closing.value) {
		return;
	}

	closing.value = true;
	const target = zoomToThumbnail(index.value);

	if (target === null) {
		emit("close");
		return;
	}

	animating.value = true;
	zoom.value = target;
	setTimeout(() => emit("close"), ZOOM_MS);
}

useSheet(close);

onMounted(async () => {
	if (track.value !== null) {
		track.value.scrollLeft = props.start * track.value.clientWidth;
	}

	const first = imageAt(props.start);

	if (typeof first?.decode === "function") {
		await first.decode().catch(() => undefined);
	}

	zoom.value = zoomToThumbnail(props.start);
	animating.value = false;
	await nextFrame();
	animating.value = true;
	opened.value = true;
	zoom.value = null;
});
</script>

<template>
	<Teleport to="body">
		<div class="viewer" role="dialog" aria-modal="true" aria-label="Mes souvenirs">
			<div class="viewer-backdrop" :style="backdropStyle"></div>
			<div
				ref="track"
				class="viewer-track"
				@scroll.passive="onScroll"
				@pointerdown="onPointerDown"
				@pointermove="onPointerMove"
				@pointerup="onPointerUp"
				@pointercancel="onPointerCancel"
			>
				<div v-for="(item, position) in photos" :key="item.id" class="viewer-slide">
					<img :src="item.src" :alt="item.task" draggable="false" :style="slideStyle(position)">
				</div>
			</div>
			<Transition name="chrome">
				<div v-if="showChrome" class="viewer-top">
					<button class="viewer-icon" type="button" aria-label="Fermer" @click.stop="close">
						<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>
					</button>
					<span class="viewer-count">{{ index + 1 }} / {{ photos.length }}</span>
				</div>
			</Transition>
			<Transition name="chrome">
				<div v-if="showChrome && photo" class="viewer-band">
					<span v-if="photo.place" class="viewer-place">{{ photo.place }}</span>
					<span class="viewer-moment">{{ photoMoment(photo.taken_at) }}</span>
					<span class="viewer-quest">{{ photo.quest }} · {{ photo.task }}</span>
				</div>
			</Transition>
		</div>
	</Teleport>
</template>

<style scoped>
.viewer {
	position: fixed;
	inset: 0;
	z-index: 100;
	color: #fff;
}

.viewer-backdrop {
	position: absolute;
	inset: 0;
	background: #000;
}

.viewer-track {
	position: absolute;
	inset: 0;
	display: flex;
	overflow-x: auto;
	overflow-y: hidden;
	scroll-snap-type: x mandatory;
	scrollbar-width: none;
	touch-action: pan-x;
	overscroll-behavior: contain;
}

.viewer-track::-webkit-scrollbar {
	display: none;
}

.viewer-slide {
	flex: 0 0 100%;
	height: 100%;
	display: flex;
	align-items: center;
	justify-content: center;
	scroll-snap-align: center;
	scroll-snap-stop: always;
}

.viewer-slide img {
	width: 100%;
	height: 100%;
	object-fit: contain;
	user-select: none;
	-webkit-user-drag: none;
	will-change: transform;
}

.viewer-top {
	position: absolute;
	top: 0;
	left: 0;
	right: 0;
	display: flex;
	align-items: center;
	justify-content: space-between;
	padding: calc(max(env(safe-area-inset-top, 0px), 28px) + 8px) 12px 24px;
	background: linear-gradient(rgba(0, 0, 0, 0.45), transparent);
	pointer-events: none;
}

.viewer-icon {
	pointer-events: auto;
	width: 34px;
	height: 34px;
	display: flex;
	align-items: center;
	justify-content: center;
	padding: 0;
	border: none;
	border-radius: 50%;
	background: rgba(0, 0, 0, 0.35);
	color: #fff;
}

.viewer-icon svg {
	width: 18px;
	height: 18px;
}

.viewer-count {
	padding: 4px 10px;
	border-radius: 999px;
	background: rgba(0, 0, 0, 0.35);
	font-size: 12px;
	font-weight: 600;
	white-space: nowrap;
}

.viewer-band {
	position: absolute;
	left: 0;
	right: 0;
	bottom: 0;
	display: flex;
	flex-direction: column;
	gap: 2px;
	padding: 28px 16px calc(14px + env(safe-area-inset-bottom, 0px));
	background: linear-gradient(transparent, rgba(0, 0, 0, 0.6));
	pointer-events: none;
}

.viewer-place {
	font-size: 15px;
	font-weight: 700;
}

.viewer-moment {
	font-size: 13px;
	opacity: 0.9;
}

.viewer-quest {
	font-size: 12px;
	opacity: 0.7;
}

.chrome-enter-active,
.chrome-leave-active {
	transition: opacity 0.18s ease;
}

.chrome-enter-from,
.chrome-leave-to {
	opacity: 0;
}
</style>
