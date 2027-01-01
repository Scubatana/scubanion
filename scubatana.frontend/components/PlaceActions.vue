<script setup lang="ts">
import { walkingDirectionsUrl } from "~/utils/directions";
import type { NearbyMapEntry } from "~/utils/map";
import { questsAtPlace, statusLabel } from "~/utils/quests";

const props = defineProps<{ entry: NearbyMapEntry }>();

const LEAVE_DELAY_MS = 2500;

const { quests, load } = useQuests();
const notOpened = ref(false);
const linkedQuests = computed(() => questsAtPlace(quests.value, props.entry.placeId));
const directionsUrl = computed(() => walkingDirectionsUrl(props.entry.coordinates));
let timer: ReturnType<typeof setTimeout> | undefined;

function stopWaiting(): void {
	clearTimeout(timer);
	document.removeEventListener("visibilitychange", stopWaiting);
	window.removeEventListener("blur", stopWaiting);
}

function waitForMaps(): void {
	stopWaiting();
	notOpened.value = false;
	document.addEventListener("visibilitychange", stopWaiting);
	window.addEventListener("blur", stopWaiting);
	timer = setTimeout(() => {
		stopWaiting();
		notOpened.value = true;
	}, LEAVE_DELAY_MS);
}

watch(() => props.entry.key, () => {
	stopWaiting();
	notOpened.value = false;
});

onMounted(() => {
	if (quests.value.length === 0) {
		load().catch(() => undefined);
	}
});
onBeforeUnmount(stopWaiting);
</script>

<template>
	<a class="btn btn-primary directions" :href="directionsUrl" target="_blank" rel="noopener noreferrer" @click="waitForMaps">Itinéraire</a>
	<p v-if="notOpened" class="form-error" role="status">Aucune application n'a pu ouvrir l'itinéraire.</p>
	<div v-if="linkedQuests.length > 0" class="linked-quests">
		<span class="section-title">{{ linkedQuests.length > 1 ? "Quêtes à faire ici" : "Quête à faire ici" }}</span>
		<NuxtLink v-for="quest in linkedQuests" :key="quest.id" class="linked-quest" to="/quetes">
			<b>{{ quest.name }}</b>
			<span class="eyebrow">{{ statusLabel(quest) }}</span>
		</NuxtLink>
	</div>
</template>

<style scoped>
.directions {
	box-sizing: border-box;
	padding: 12px 16px;
}

.linked-quests {
	display: flex;
	flex-direction: column;
	gap: 4px;
}

.linked-quest {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 12px;
	min-height: 48px;
	border-bottom: 1px solid var(--mist);
}
</style>
