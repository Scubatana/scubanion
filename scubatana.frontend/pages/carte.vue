<script setup lang="ts">
import { readableMessage } from "~/utils/apiError";
import type { PanelInsets } from "~/composables/useSnapPanel";
import { distanceMeters, formatDistance, nearbyEntries, searchEntries, type BoundingBox, type Coordinates, type MapFilter, type NearbyMapEntry } from "~/utils/map";
import type { PanelSnap } from "~/utils/snapPanel";

const { center, playerLocation, placeTypes, loaded, fromCache, entriesFor, load, recenterOnPlayer, moveTo } = useMap();
const { pending: pendingPassages, submitting: submittingPassage, scan: scanPassage } = usePassages();

const mapView = ref<{ flyTo: (point: Coordinates, insets?: PanelInsets, zoom?: number) => void; reveal: (point: Coordinates, insets: PanelInsets) => void; zoomBy: (step: number) => void } | null>(null);
const loading = ref(false);
const loadError = ref("");
const locationNotice = ref("");
const searchQuery = ref("");
const activeFilter = ref<MapFilter>("all");
const selectedKey = ref<string | null>(null);
const visible = ref<BoundingBox | null>(null);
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

const mapTop = ref<HTMLElement | null>(null);
const bottomNav = ref<{ $el: HTMLElement } | null>(null);
const panel = ref<{ insets: () => PanelInsets } | null>(null);
const panelSnap = ref<PanelSnap>("collapsed");
const showCard = computed(() => selectedEntry.value !== null && !searching.value);
const panelTitle = computed(() => {
	if (searching.value) {
		return "Résultats en PACA";
	}

	return selectedEntry.value?.name ?? "Sur la carte";
});
const panelSubtitle = computed(() => {
	if (searching.value || selectedEntry.value === null) {
		return "";
	}

	const distance = playerLocation.value === null ? "" : ` · à ${formatDistance(distanceMeters(playerLocation.value, selectedEntry.value.coordinates))} de toi`;

	return `${selectedEntry.value.subtitle}${distance}`;
});

watch(searchQuery, () => {
	if (searching.value) {
		panelSnap.value = "open";
	}
});

function onMoved(middle: Coordinates, box: BoundingBox): void {
	moveTo(middle);
	visible.value = box;
}

async function showEntry(key: string): Promise<PanelInsets | null> {
	selectedKey.value = key;
	searchQuery.value = "";
	panelSnap.value = "middle";

	if (document.activeElement instanceof HTMLInputElement) {
		document.activeElement.blur();
	}

	await nextTick();

	return panel.value?.insets() ?? null;
}

async function select(entry: NearbyMapEntry): Promise<void> {
	mapView.value?.flyTo(entry.coordinates, await showEntry(entry.key) ?? undefined);
}

async function selectKey(key: string): Promise<void> {
	const insets = await showEntry(key);

	if (insets !== null && selectedEntry.value !== null) {
		mapView.value?.reveal(selectedEntry.value.coordinates, insets);
	}
}

function closeCard(): void {
	selectedKey.value = null;
	panelSnap.value = "collapsed";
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
		mapView.value?.flyTo(playerLocation.value ?? center.value, panel.value?.insets(), 15);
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
			<button class="btn btn-ghost" type="button" @click="updateOnline">Réessayer</button>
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

			<div ref="mapTop" class="map-top">
				<label class="map-search">
					<span class="sr-only">Rechercher un lieu</span>
					<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>
					<input v-model="searchQuery" type="search" autocomplete="off" placeholder="Rechercher un lieu en PACA" @focus="panelSnap = 'open'">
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

			<SnapPanel ref="panel" v-model:snap="panelSnap" :title="panelTitle" :subtitle="panelSubtitle" :fit="showCard" :above="mapTop" :below="bottomNav?.$el ?? null">
				<template #floating>
					<div class="map-buttons">
						<button class="map-round" type="button" aria-label="Zoomer" @click="mapView?.zoomBy(1)">+</button>
						<button class="map-round" type="button" aria-label="Dézoomer" @click="mapView?.zoomBy(-1)">−</button>
						<button class="map-round locate" type="button" aria-label="Centrer sur ma position" @click="locateMe">
							<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/></svg>
						</button>
					</div>
				</template>

				<template v-if="showCard" #action>
					<button class="map-close" type="button" aria-label="Fermer" @click="closeCard">✕</button>
				</template>

				<div v-if="showCard && selectedEntry" class="map-selected">
					<template v-if="selectedEntry.kind === 'terminal'">
						<span class="status-badge" :class="{ online: selectedEntry.online }">{{ selectedEntry.online ? "Borne en ligne" : "Borne hors ligne" }}</span>
						<span v-if="pendingPassages.length > 0" class="eyebrow">{{ pendingPassages.length }} passage{{ pendingPassages.length > 1 ? "s" : "" }} en attente de réseau</span>
					</template>
					<PlaceActions :entry="selectedEntry" />
					<template v-if="selectedEntry.kind === 'terminal' && manualPassageEnabled">
						<button v-if="!showManualPassage" class="btn btn-ghost compact-btn" type="button" @click="showManualPassage = true">Saisir un jeton de borne</button>
						<form v-else class="stack-tight" novalidate @submit.prevent="submitManualPassage">
							<input v-model="manualPassageToken" class="big-input" type="text" autocomplete="off" placeholder="Jeton ou URL de la borne" aria-label="Jeton ou URL de la borne">
							<button class="btn btn-primary compact-btn" type="submit" :disabled="submittingPassage">{{ submittingPassage ? "Envoi…" : "Valider le passage" }}</button>
						</form>
					</template>
				</div>

				<template v-else>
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

				<p v-if="fromCache" class="gallery-note">Lieux de ta dernière connexion.</p>
			</SnapPanel>

			<p v-if="locationNotice" class="map-notice" role="status">{{ locationNotice }}</p>
			<p v-if="loading && !loaded" class="gallery-note map-loading">Chargement…</p>
			<div v-if="loadError" class="card stack-tight map-error">
				<p class="form-error">{{ loadError }}</p>
				<button class="btn btn-ghost" type="button" :disabled="loading" @click="refresh">Réessayer</button>
			</div>
		</template>

		<BottomNav ref="bottomNav" />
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
	top: 116px;
}

.map-top {
	position: absolute;
	top: 0;
	left: 0;
	right: 0;
	z-index: 620;
	display: flex;
	flex-direction: column;
	gap: 10px;
	padding: 14px 14px 0;
	pointer-events: none;
}

.sr-only {
	position: absolute;
	width: 1px;
	height: 1px;
	overflow: hidden;
	clip: rect(0 0 0 0);
	white-space: nowrap;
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

.map-list {
	display: flex;
	flex-direction: column;
}

.map-notice {
	position: absolute;
	top: 130px;
	left: 14px;
	z-index: 500;
	padding: 8px 14px;
	border-radius: 999px;
	background: var(--white);
	box-shadow: var(--shadow-soft);
	font-size: 13px;
	font-weight: 600;
}

.map-selected {
	display: flex;
	flex-direction: column;
	gap: 10px;
}

.map-close {
	flex: none;
	width: 44px;
	height: 44px;
	margin: 14px 14px 0 0;
	border: none;
	border-radius: 50%;
	background: var(--mist);
	color: var(--ink);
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
