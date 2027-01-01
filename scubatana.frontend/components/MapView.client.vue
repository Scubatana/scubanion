<script setup lang="ts">
import "leaflet/dist/leaflet.css";
import type { CircleMarker, LatLngBoundsExpression, Map as LeafletMap } from "leaflet";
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
}>();

const MIN_ZOOM = 8;
const START_ZOOM = 14;
const FOCUS_ZOOM = 16;
const TILE_ERRORS_BEFORE_OFFLINE = 6;
const SELECTED_RADIUS = 10;
const TERMINAL_RADIUS = 8;
const PLACE_RADIUS = 6;

const element = ref<HTMLElement | null>(null);
const tilesUrl = useRuntimeConfig().public.mapTilesUrl as string;
let map: LeafletMap | null = null;
let leaflet: typeof import("leaflet") | null = null;
let markers: CircleMarker[] = [];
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

function drawMarkers(): void {
	if (map === null || leaflet === null) {
		return;
	}

	const { circleMarker } = leaflet;
	const currentMap = map;

	for (const marker of markers) {
		marker.remove();
	}

	markers = props.entries.map((entry) => {
		const marker = circleMarker([entry.coordinates.latitude, entry.coordinates.longitude], {
			radius: markerRadius(entry),
			color: "#FFFFFF",
			weight: 2,
			fillColor: entry.color,
			fillOpacity: 1
		});

		marker.on("click", () => emit("select", entry.key));

		return marker.addTo(currentMap);
	});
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

function flyTo(point: Coordinates, zoom = FOCUS_ZOOM): void {
	map?.flyTo([point.latitude, point.longitude], Math.max(map.getZoom(), zoom), { duration: 0.6 });
}

function zoomBy(step: number): void {
	if (step > 0) {
		map?.zoomIn();
	} else {
		map?.zoomOut();
	}
}

defineExpose({ flyTo, zoomBy });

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
		preferCanvas: true
	});

	leaflet.control.attribution({ position: "topright", prefix: false }).addTo(map);
	leaflet.tileLayer(tilesUrl, { maxZoom: 19, attribution: "© OpenStreetMap" })
		.on("tileload", () => {
			tilesLoaded += 1;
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

watch(() => [props.entries, props.selectedKey], drawMarkers);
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
