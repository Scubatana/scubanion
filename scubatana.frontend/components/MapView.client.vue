<script setup lang="ts">
import "leaflet/dist/leaflet.css";
import type { CircleMarker, LatLngBoundsExpression, LeafletMouseEvent, Map as LeafletMap } from "leaflet";
import type { PanelInsets } from "~/composables/useSnapPanel";
import { REGION_BOUNDS, type BoundingBox, type Coordinates, type NearbyMapEntry } from "~/utils/map";

const props = defineProps<{
	entries: NearbyMapEntry[];
	center: Coordinates;
	player: Coordinates | null;
	selectedKey: string | null;
}>();

const emit = defineEmits<{
	moved: [center: Coordinates, visible: BoundingBox];
	select: [key: string];
	offline: [];
	ready: [];
}>();

const MIN_ZOOM = 8;
const START_ZOOM = 14;
const FOCUS_ZOOM = 16;
const TILE_ERRORS_BEFORE_OFFLINE = 6;
const SELECTED_RADIUS = 10;
const TERMINAL_RADIUS = 8;
const PLACE_RADIUS = 6;
const TOUCH_TOLERANCE = 14;
const REVEAL_MARGIN = 24;
const NO_INSETS: PanelInsets = { top: 0, bottom: 0 };

const element = ref<HTMLElement | null>(null);
const tilesUrl = useRuntimeConfig().public.mapTilesUrl as string;
let map: LeafletMap | null = null;
let leaflet: typeof import("leaflet") | null = null;
let drawn = new Map<string, { entry: NearbyMapEntry; marker: CircleMarker }>();
let playerMarker: CircleMarker | null = null;
let tileErrors = 0;
let tilesLoaded = 0;

const regionBounds: LatLngBoundsExpression = [[REGION_BOUNDS.south, REGION_BOUNDS.west], [REGION_BOUNDS.north, REGION_BOUNDS.east]];

function visibleBox(): BoundingBox | null {
	if (map === null) {
		return null;
	}

	const bounds = map.getBounds();

	return { west: bounds.getWest(), south: bounds.getSouth(), east: bounds.getEast(), north: bounds.getNorth() };
}

function reportMove(): void {
	const box = visibleBox();

	if (map !== null && box !== null) {
		const middle = map.getCenter();
		emit("moved", { latitude: middle.lat, longitude: middle.lng }, box);
	}
}

function markerRadius(entry: NearbyMapEntry): number {
	if (entry.key === props.selectedKey) {
		return SELECTED_RADIUS;
	}

	return entry.kind === "terminal" ? TERMINAL_RADIUS : PLACE_RADIUS;
}

function markerStyle(entry: NearbyMapEntry) {
	const selected = entry.key === props.selectedKey;

	return { radius: markerRadius(entry), color: selected ? "#1E3A42" : "#FFFFFF", weight: selected ? 3 : 2, fillColor: entry.color, fillOpacity: 1 };
}

function selectNearest(event: LeafletMouseEvent): void {
	let nearest: string | null = null;
	let shortest = Infinity;

	for (const { entry } of drawn.values()) {
		const distance = map?.latLngToContainerPoint([entry.coordinates.latitude, entry.coordinates.longitude]).distanceTo(event.containerPoint) ?? Infinity;

		if (distance < shortest) {
			nearest = entry.key;
			shortest = distance;
		}
	}

	if (nearest !== null) {
		emit("select", nearest);
	}
}

function sameMarker(first: NearbyMapEntry, second: NearbyMapEntry): boolean {
	return first.color === second.color && first.coordinates.latitude === second.coordinates.latitude && first.coordinates.longitude === second.coordinates.longitude;
}

function drawMarkers(): void {
	if (map === null || leaflet === null) {
		return;
	}

	const kept: typeof drawn = new Map();

	for (const entry of props.entries) {
		const known = drawn.get(entry.key);

		if (known !== undefined && sameMarker(known.entry, entry)) {
			kept.set(entry.key, { entry, marker: known.marker });
			continue;
		}

		const marker = leaflet.circleMarker([entry.coordinates.latitude, entry.coordinates.longitude], markerStyle(entry));
		marker.on("click", selectNearest);
		kept.set(entry.key, { entry, marker: marker.addTo(map) });
	}

	for (const [key, { marker }] of drawn) {
		if (kept.get(key)?.marker !== marker) {
			marker.remove();
		}
	}

	drawn = kept;
}

function restyle(key: string | null): void {
	const found = key === null ? undefined : drawn.get(key);

	if (found !== undefined) {
		found.marker.setStyle(markerStyle(found.entry));

		if (key === props.selectedKey) {
			found.marker.bringToFront();
		}
	}
}

function drawPlayer(): void {
	if (map === null || leaflet === null) {
		return;
	}

	playerMarker?.remove();
	playerMarker = props.player === null
		? null
		: leaflet.circleMarker([props.player.latitude, props.player.longitude], { radius: 8, color: "#FFFFFF", weight: 3, fillColor: "#F0855A", fillOpacity: 1 }).addTo(map);
}

function flyTo(point: Coordinates, insets = NO_INSETS, zoom = FOCUS_ZOOM): void {
	if (map === null) {
		return;
	}

	const finalZoom = Math.max(map.getZoom(), zoom);
	const middle = map.project([point.latitude, point.longitude], finalZoom).add([0, (insets.bottom - insets.top) / 2]);

	map.flyTo(map.unproject(middle, finalZoom), finalZoom, { duration: 0.6 });
}

function reveal(point: Coordinates, insets: PanelInsets): void {
	map?.panInside([point.latitude, point.longitude], {
		paddingTopLeft: [REVEAL_MARGIN, insets.top + REVEAL_MARGIN],
		paddingBottomRight: [REVEAL_MARGIN, insets.bottom + REVEAL_MARGIN]
	});
}

function zoomBy(step: number): void {
	if (step > 0) {
		map?.zoomIn();
	} else {
		map?.zoomOut();
	}
}

defineExpose({ flyTo, reveal, zoomBy });

onMounted(async () => {
	leaflet = await import("leaflet");

	if (element.value === null) {
		return;
	}

	map = leaflet.map(element.value, {
		center: [props.center.latitude, props.center.longitude],
		zoom: START_ZOOM,
		minZoom: MIN_ZOOM,
		maxZoom: 19,
		maxBounds: regionBounds,
		maxBoundsViscosity: 1,
		zoomControl: false,
		attributionControl: false,
		renderer: leaflet.canvas({ tolerance: TOUCH_TOLERANCE })
	});

	leaflet.control.attribution({ position: "topright", prefix: false }).addTo(map);
	leaflet.tileLayer(tilesUrl, { maxZoom: 19, attribution: "© OpenStreetMap" })
		.on("tileload", () => {
			tilesLoaded += 1;

			if (tilesLoaded === 1) {
				emit("ready");
			}
		})
		.on("tileerror", () => {
			tileErrors += 1;

			if (tilesLoaded === 0 && tileErrors >= TILE_ERRORS_BEFORE_OFFLINE) {
				emit("offline");
			}
		})
		.addTo(map);

	map.on("moveend", reportMove);
	drawMarkers();
	drawPlayer();
	reportMove();
});

onBeforeUnmount(() => {
	map?.remove();
	map = null;
});

watch(() => props.entries, drawMarkers);
watch(() => props.selectedKey, (selected, previous) => {
	restyle(previous);
	restyle(selected);
});
watch(() => props.player, drawPlayer);
</script>

<template>
	<div ref="element" class="map-view" role="application" aria-label="Carte des lieux"></div>
</template>

<style scoped>
.map-view {
	position: absolute;
	inset: 0;
	isolation: isolate;
	background: #E8F1F2;
}

.map-view :deep(img.leaflet-tile) {
	width: 257px !important;
	height: 257px !important;
	mix-blend-mode: normal;
}

.map-view :deep(.leaflet-control-attribution) {
	margin: 0 14px 0 0;
	padding: 1px 6px;
	border-radius: 6px;
	background: rgba(255, 255, 255, 0.8);
	font-size: 10px;
	color: var(--ink-soft);
}
</style>
