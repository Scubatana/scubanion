<script setup lang="ts">
import type { PodiumEntry, StepsPodium } from "~/utils/friends";
import { formatCount } from "~/utils/labels";

const props = defineProps<{ podium: StepsPodium; busy: boolean }>();
const emit = defineEmits<{ open: [friendshipId: number] }>();

// Le premier au centre, le deuxième à gauche, le troisième à droite, comme sur un vrai podium.
const places = computed(() => props.podium.top.map((entry, index) => ({ entry, rank: index + 1 })));

function label(entry: PodiumEntry, rank: number): string {
	const who = entry.friendshipId === null ? "Toi" : entry.pseudo;
	const action = entry.friendshipId === null ? "" : ". Voir sa fiche";

	return `${rank === 1 ? "1er" : `${rank}e`} : ${who}, ${formatCount(entry.steps)} pas${action}`;
}

function open(entry: PodiumEntry): void {
	if (entry.friendshipId !== null) {
		emit("open", entry.friendshipId);
	}
}
</script>

<template>
	<div class="card podium-card">
		<span class="section-title">Podium du jour</span>
		<ol class="podium">
			<li v-for="place in places" :key="place.entry.friendshipId ?? 'me'" class="place" :class="`rank-${place.rank}`">
				<button
					class="place-btn"
					type="button"
					:aria-label="label(place.entry, place.rank)"
					:disabled="busy || place.entry.friendshipId === null"
					@click="open(place.entry)"
				>
					<span class="place-avatar" :class="{ me: place.entry.friendshipId === null }">
						<CompanionAvatar
							v-if="place.entry.companion"
							:species="place.entry.companion.species"
							:color="place.entry.companion.color"
							:accessories="place.entry.companion.accessories"
							:name="place.entry.companion.name"
							:small="true"
						/>
						<img v-else class="place-fallback" src="/img/logo.png" alt="">
					</span>
					<span class="place-name">{{ place.entry.friendshipId === null ? "Toi" : place.entry.pseudo }}</span>
					<span class="place-steps">{{ formatCount(place.entry.steps) }} pas</span>
					<span class="step" aria-hidden="true">
						<svg class="medal" viewBox="0 0 24 28">
							<path class="ribbon" d="M7 1h4l3 9h-4zM17 1h-4l-3 9h4z"/>
							<circle class="disc" cx="12" cy="18" r="8"/>
							<text x="12" y="21.5" text-anchor="middle">{{ place.rank }}</text>
						</svg>
					</span>
				</button>
			</li>
		</ol>
		<p v-if="podium.myRank !== null" class="my-rank">
			Tu es {{ podium.myRank }}e · encore {{ formatCount(podium.stepsToPodium) }} pas pour le podium
		</p>
	</div>
</template>

<style scoped>
.podium-card {
	display: flex;
	flex-direction: column;
	gap: 10px;
	padding: 14px 20px 16px;
}

.podium {
	display: grid;
	grid-template-columns: repeat(3, 1fr);
	align-items: end;
	gap: 8px;
	margin: 0;
	padding: 0;
	list-style: none;
}

.rank-1 {
	order: 2;
}

.rank-2 {
	order: 1;
}

.rank-3 {
	order: 3;
}

.place-btn {
	width: 100%;
	display: flex;
	flex-direction: column;
	align-items: center;
	gap: 2px;
	padding: 0;
	border: none;
	background: none;
	font-family: inherit;
	color: inherit;
	cursor: pointer;
}

.place-btn:disabled {
	cursor: default;
}

.place-btn:active:not(:disabled) {
	opacity: 0.6;
}

.place-avatar {
	width: 48px;
	height: 48px;
	margin-bottom: 4px;
	border-radius: 50%;
	background: var(--mist);
	display: flex;
	align-items: center;
	justify-content: center;
	overflow: hidden;
}

.place-avatar.me {
	box-shadow: 0 0 0 2px var(--coral);
}

.place-avatar :deep(.companion-avatar.small) {
	width: 44px;
	margin-top: 6px;
}

.place-fallback {
	width: 32px;
	height: 32px;
	object-fit: contain;
}

.place-name {
	max-width: 100%;
	font-size: 13px;
	font-weight: 600;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}

.place-steps {
	font-size: 12px;
	font-weight: 600;
	color: var(--coral-dark);
}

.step {
	width: 100%;
	margin-top: 6px;
	display: flex;
	align-items: flex-start;
	justify-content: center;
	padding-top: 6px;
	border-radius: var(--radius-sm) var(--radius-sm) 0 0;
	background: var(--mist);
}

.medal {
	width: 24px;
	height: 28px;
}

.medal .ribbon {
	fill: var(--ocean);
}

.medal text {
	font-family: inherit;
	font-size: 10px;
	font-weight: 700;
	fill: var(--white);
}

.rank-1 .medal .disc {
	fill: #E0A93B;
}

.rank-2 .medal .disc {
	fill: #9AA9AE;
}

.rank-3 .medal .disc {
	fill: #C07A4E;
}

.rank-1 .step {
	height: 70px;
	background: var(--ocean-light);
}

.rank-2 .step {
	height: 54px;
}

.rank-3 .step {
	height: 42px;
}

.my-rank {
	margin: 0;
	font-size: 13px;
	color: var(--ink-soft);
	text-align: center;
}
</style>
