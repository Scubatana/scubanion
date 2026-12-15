<script setup lang="ts">
import { readableMessage } from "~/utils/apiError";
import { formatDistance, nearbyEntries, searchEntries, type BoundingBox, type Coordinates, type MapFilter, type NearbyMapEntry } from "~/utils/map";

const { center, playerLocation, placeTypes, loaded, fromCache, entriesFor, load, recenterOnPlayer, moveTo } = useMap();
const { pending: pendingPassages, submitting: submittingPassage, scan: scanPassage } = usePassages();

const mapView = ref<{ flyTo: (point: Coordinates, zoom?: number) => void; zoomBy: (step: number) => void } | null>(null);
const loading = ref(false);
const loadError = ref("");
const locationNotice = ref("");
const searchQuery = ref("");
const activeFilter = ref<MapFilter>("all");
const selectedKey = ref<string | null>(null);
const visible = ref<BoundingBox | null>(null);
const sheetOpen = ref(false);
const online = ref(true);
const tilesFailed = ref(false);
const manualPassageEnabled = import.meta.dev || useRuntimeConfig().public.manualBorneToken === true;
const manualPassageToken = ref("");
const showManualPassage = ref(false);

const allEntries = computed(() => entriesFor(activeFilter.value));
const searching = computed(() => searchQuery.value.trim() !== "");
const listed = computed<NearbyMapEntry[]>(() => {
	if (searching.value) {
		return searchEntries(allEntries.value, searchQuery.value);
	}

	return visible.value === null ? [] : nearbyEntries(allEntries.value, visible.value);
});
const selectedEntry = computed(() => allEntries.value.find((entry) => entry.key === selectedKey.value) ?? null);
const offline = computed(() => !online.value || tilesFailed.value);

function onMoved(middle: Coordinates, box: BoundingBox): void {
	moveTo(middle);
	visible.value = box;
}

function select(entry: NearbyMapEntry): void {
	selectedKey.value = entry.key;
	sheetOpen.value = false;
	searchQuery.value = "";
	mapView.value?.flyTo(entry.coordinates);
}

function selectKey(key: string): void {
	selectedKey.value = key;
}

async function refresh(): Promise<void> {
	if (loading.value) {
		return;
	}

	loading.value = true;
	loadError.value = "";

	try {
		await load();
	} catch (error) {
		loadError.value = readableMessage(error);
	} finally {
		loading.value = false;
	}
}

async function locateMe(): Promise<void> {
	locationNotice.value = "";

	if (await recenterOnPlayer()) {
		mapView.value?.flyTo(playerLocation.value ?? center.value, 15);
	} else {
		locationNotice.value = "Position indisponible.";
	}
}

async function submitManualPassage(): Promise<void> {
	if (submittingPassage.value || manualPassageToken.value.trim() === "") {
		return;
	}

	if ((await scanPassage(manualPassageToken.value)) !== null) {
		manualPassageToken.value = "";
		showManualPassage.value = false;
	}
}

function updateOnline(): void {
	online.value = navigator.onLine;

	if (online.value) {
		tilesFailed.value = false;
	}
}

onMounted(() => {
	updateOnline();
	window.addEventListener("online", updateOnline);
	window.addEventListener("offline", updateOnline);
	void refresh();
});

onBeforeUnmount(() => {
	window.removeEventListener("online", updateOnline);
	window.removeEventListener("offline", updateOnline);
});
</script>

<template>
	<div class="page map-page">
		<div v-if="offline" class="map-offline" role="status">
			<img class="map-offline-pet" src="/img/logo.png" alt="">
			<h2>Pas de réseau</h2>
			<p class="gallery-note note-centered">La carte a besoin d'Internet pour s'afficher. Elle reviendra toute seule dès que ton téléphone sera reconnecté.</p>
		</div>

		<template v-else>
			<MapView
				v-if="loaded"
				ref="mapView"
				:entries="allEntries"
				:center="center"
				:player="playerLocation"
				:selected-key="selectedKey"
				@moved="onMoved"
				@select="selectKey"
				@offline="tilesFailed = true"
			/>

			<div class="map-top">
				<label class="map-search">
					<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>
					<input v-model="searchQuery" type="search" autocomplete="off" placeholder="Rechercher un lieu en PACA" aria-label="Rechercher un lieu" @focus="sheetOpen = true">
				</label>
				<div class="map-chips" role="tablist" aria-label="Filtrer la carte">
					<button class="map-chip" :class="{ active: activeFilter === 'all' }" type="button" @click="activeFilter = 'all'">Tout</button>
					<button class="map-chip" :class="{ active: activeFilter === 'terminals' }" type="button" @click="activeFilter = 'terminals'">
						<span class="chip-dot terminal-dot"></span>Bornes
					</button>
					<button v-for="placeType in placeTypes" :key="placeType.code" class="map-chip" :class="{ active: activeFilter === placeType.code }" type="button" @click="activeFilter = placeType.code">
						<span class="chip-dot" :style="{ backgroundColor: placeType.color }"></span>{{ placeType.label }}
					</button>
				</div>
			</div>

			<div class="map-buttons">
				<button class="map-round" type="button" aria-label="Zoomer" @click="mapView?.zoomBy(1)">+</button>
				<button class="map-round" type="button" aria-label="Dézoomer" @click="mapView?.zoomBy(-1)">−</button>
				<button class="map-round locate" type="button" aria-label="Centrer sur ma position" @click="locateMe">
					<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/></svg>
				</button>
			</div>

			<div class="map-sheet" :class="{ open: sheetOpen || searching }">
				<button class="map-sheet-handle" type="button" :aria-label="sheetOpen ? 'Réduire la liste' : 'Afficher la liste'" @click="sheetOpen = !sheetOpen"><span></span></button>

				<div v-if="selectedEntry && !searching" class="map-selected">
					<div class="row-between">
						<div>
							<b>{{ selectedEntry.name }}</b>
							<span class="eyebrow block-eyebrow">{{ selectedEntry.subtitle }}</span>
						</div>
						<button class="map-close" type="button" aria-label="Fermer" @click="selectedKey = null">✕</button>
					</div>
					<template v-if="selectedEntry.kind === 'terminal'">
						<span class="status-badge" :class="{ online: selectedEntry.online }">{{ selectedEntry.online ? "Borne en ligne" : "Borne hors ligne" }}</span>
						<span v-if="pendingPassages.length > 0" class="eyebrow">{{ pendingPassages.length }} passage{{ pendingPassages.length > 1 ? "s" : "" }} en attente de réseau</span>
						<template v-if="manualPassageEnabled">
							<button v-if="!showManualPassage" class="btn btn-ghost compact-btn" type="button" @click="showManualPassage = true">Saisir un jeton de borne</button>
							<form v-else class="stack-tight" novalidate @submit.prevent="submitManualPassage">
								<input v-model="manualPassageToken" class="big-input" type="text" autocomplete="off" placeholder="Jeton ou URL de la borne" aria-label="Jeton ou URL de la borne">
								<button class="btn btn-primary compact-btn" type="submit" :disabled="submittingPassage">{{ submittingPassage ? "Envoi…" : "Valider le passage" }}</button>
							</form>
						</template>
					</template>
				</div>

				<template v-else>
					<span class="section-title">{{ searching ? "Résultats en PACA" : "Sur la carte" }}</span>
					<p v-if="listed.length === 0" class="gallery-note">{{ searching ? "Aucun lieu ne porte ce nom." : "Aucun lieu ici : déplace la carte." }}</p>
					<div class="map-list">
						<button v-for="entry in listed" :key="entry.key" class="nearby-row" type="button" @click="select(entry)">
							<span class="nearby-badge" :class="{ square: entry.kind === 'terminal' }" :style="{ backgroundColor: entry.color }"></span>
							<span class="nearby-copy">
								<b>{{ entry.name }}</b>
								<span class="eyebrow">{{ entry.subtitle }}</span>
							</span>
							<span class="nearby-distance">{{ formatDistance(entry.distanceMeters) }}</span>
						</button>
					</div>
				</template>

				<p v-if="locationNotice" class="gallery-note">{{ locationNotice }}</p>
				<p v-if="fromCache" class="gallery-note">Lieux de ta dernière connexion.</p>
			</div>

			<p v-if="loading && !loaded" class="gallery-note map-loading">Chargement…</p>
			<div v-if="loadError" class="card stack-tight map-error">
				<p class="form-error">{{ loadError }}</p>
				<button class="btn btn-ghost" type="button" :disabled="loading" @click="refresh">Réessayer</button>
			</div>
		</template>

		<BottomNav />
	</div>
</template>

<style scoped>
.map-page {
	position: relative;
	overflow: hidden;
	height: 100vh;
	height: 100dvh;
}

.map-page :deep(.bottomnav) {
	position: absolute;
	left: 0;
	right: 0;
	bottom: 0;
	z-index: 650;
}

.map-page :deep(.leaflet-top) {
	top: calc(max(env(safe-area-inset-top, 0px), 12px) + 126px);
}

.map-top {
	position: absolute;
	top: 0;
	left: 0;
	right: 0;
	z-index: 500;
	display: flex;
	flex-direction: column;
	gap: 10px;
	padding: calc(max(env(safe-area-inset-top, 0px), 12px) + 8px) 14px 0;
	pointer-events: none;
}

.map-search {
	display: flex;
	align-items: center;
	gap: 10px;
	height: 50px;
	padding: 0 16px;
	border-radius: 999px;
	background: var(--white);
	box-shadow: var(--shadow-float);
	color: var(--ink-soft);
	pointer-events: auto;
}

.map-search svg {
	width: 20px;
	height: 20px;
	flex: none;
}

.map-search input {
	flex: 1;
	min-width: 0;
	border: none;
	outline: none;
	background: none;
	font-family: inherit;
	font-size: 16px;
	color: var(--ink);
}

.map-chips {
	display: flex;
	gap: 8px;
	overflow-x: auto;
	scrollbar-width: none;
	pointer-events: auto;
}

.map-chips::-webkit-scrollbar {
	display: none;
}

.map-chip {
	display: flex;
	align-items: center;
	gap: 6px;
	flex: none;
	height: 34px;
	padding: 0 14px;
	border: none;
	border-radius: 999px;
	background: var(--white);
	box-shadow: var(--shadow-soft);
	font-family: inherit;
	font-size: 13px;
	font-weight: 600;
	color: var(--ink);
}

.map-chip.active {
	background: var(--ocean);
	color: var(--white);
}

.chip-dot {
	width: 9px;
	height: 9px;
	border-radius: 50%;
}

.terminal-dot {
	border-radius: 2px;
	background: #1E8A96;
}

.map-buttons {
	position: absolute;
	right: 14px;
	bottom: calc(220px + env(safe-area-inset-bottom, 0px));
	z-index: 500;
	display: flex;
	flex-direction: column;
	gap: 10px;
}

.map-round {
	width: 46px;
	height: 46px;
	display: flex;
	align-items: center;
	justify-content: center;
	border: none;
	border-radius: 50%;
	background: var(--white);
	box-shadow: var(--shadow-float);
	font-size: 22px;
	font-weight: 600;
	color: var(--ocean-dark);
}

.map-round svg {
	width: 22px;
	height: 22px;
}

.map-round.locate {
	color: var(--coral-dark);
}

.map-sheet {
	position: absolute;
	left: 0;
	right: 0;
	bottom: calc(76px + env(safe-area-inset-bottom, 0px));
	z-index: 600;
	display: flex;
	flex-direction: column;
	gap: 10px;
	max-height: 132px;
	padding: 6px 18px 14px;
	border-radius: var(--radius-lg) var(--radius-lg) 0 0;
	background: var(--white);
	box-shadow: 0 -10px 30px -18px rgba(30, 58, 66, 0.45);
	overflow: hidden;
	transition: max-height 0.3s cubic-bezier(0.22, 1, 0.36, 1);
}

.map-sheet.open {
	max-height: 62vh;
	max-height: 62dvh;
}

.map-sheet-handle {
	align-self: center;
	padding: 6px 30px;
	border: none;
	background: none;
}

.map-sheet-handle span {
	display: block;
	width: 40px;
	height: 5px;
	border-radius: 999px;
	background: var(--mist);
}

.map-list {
	display: flex;
	flex-direction: column;
	overflow-y: auto;
	overscroll-behavior: contain;
}

.map-selected {
	display: flex;
	flex-direction: column;
	gap: 10px;
}

.map-close {
	width: 32px;
	height: 32px;
	border: none;
	border-radius: 50%;
	background: var(--mist);
	color: var(--ink);
}

.block-eyebrow {
	display: block;
}

.status-badge {
	align-self: flex-start;
	padding: 4px 10px;
	border-radius: 999px;
	background: var(--mist);
	font-size: 12px;
	font-weight: 600;
}

.status-badge.online {
	background: #DDF2EF;
	color: #1E6E66;
}

.nearby-row {
	display: flex;
	align-items: center;
	gap: 12px;
	min-height: 56px;
	padding: 8px 0;
	border: none;
	border-bottom: 1px solid var(--mist);
	background: none;
	text-align: left;
	font-family: inherit;
	color: var(--ink);
}

.nearby-badge {
	width: 12px;
	height: 12px;
	flex: none;
	border-radius: 50%;
}

.nearby-badge.square {
	border-radius: 3px;
}

.nearby-copy {
	flex: 1;
	min-width: 0;
	display: flex;
	flex-direction: column;
}

.nearby-copy b {
	overflow: hidden;
	white-space: nowrap;
	text-overflow: ellipsis;
}

.nearby-distance {
	font-size: 13px;
	font-weight: 600;
	color: var(--ink-soft);
}

.map-loading {
	position: absolute;
	top: 45%;
	left: 0;
	right: 0;
	text-align: center;
}

.map-error {
	position: absolute;
	top: 40%;
	left: 20px;
	right: 20px;
	z-index: 700;
}

.map-offline {
	display: flex;
	flex-direction: column;
	align-items: center;
	justify-content: center;
	gap: 10px;
	height: 100%;
	padding: 0 32px 120px;
	text-align: center;
}

.map-offline h2 {
	margin: 0;
}

.map-offline-pet {
	width: 130px;
	opacity: 0.85;
	filter: grayscale(0.4) drop-shadow(0 16px 18px rgba(30, 58, 66, 0.2));
	animation: drift 3.2s ease-in-out infinite;
}

@keyframes drift {
	0%, 100% {
		transform: translateY(0) rotate(-4deg);
	}

	50% {
		transform: translateY(-8px) rotate(4deg);
	}
}
</style>
