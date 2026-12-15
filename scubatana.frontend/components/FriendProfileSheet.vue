<script setup lang="ts">
import { CHEER_MOOD_BOOST, cheerFlame, formatDays, formatFriendSince, friendGoalFill, friendSpeciesLabel, type Friendship } from "~/utils/friends";
import { formatCount } from "~/utils/labels";

const props = defineProps<{
	friendship: Friendship;
	cheering: boolean;
	cheerError: string;
	unlocked?: string[];
}>();

const emit = defineEmits<{
	close: [];
	actions: [];
	cheer: [];
}>();

const { catalog } = useCatalog();
const closeButton = ref<HTMLButtonElement | null>(null);

const player = computed(() => props.friendship.player);
const species = computed(() => (player.value.companion ? friendSpeciesLabel(catalog.value, player.value.companion.species) : null));
const since = computed(() => formatFriendSince(props.friendship.since));
const unlockedAccessories = computed(() => (catalog.value?.accessories ?? []).filter((accessory) => props.unlocked?.includes(accessory.id)));
const cheerStreak = computed(() => props.friendship.cheer.streak);
// Une tuile masquée n'apporte rien : on n'affiche que ce que l'ami partage.
const tileCount = computed(() => 1 + (player.value.today ? 1 : 0) + (player.value.streak ? 1 : 0));

const cheerLabel = computed(() => {
	if (props.cheering) {
		return "Envoi…";
	}

	if (props.friendship.cheer.sent) {
		return "Envoyé, à demain !";
	}

	return props.friendship.cheer.received ? "Répondre d'un coup de patte" : "Coup de patte";
});

useSheet(() => emit("close"));

onMounted(() => closeButton.value?.focus());
</script>

<template>
	<Teleport to="body">
		<div class="sheet-backdrop" @click.self="emit('close')">
			<div class="card sheet" role="dialog" aria-modal="true" aria-labelledby="friend-profile-title">
				<span class="sheet-handle" aria-hidden="true"></span>
				<button ref="closeButton" class="avatar-btn sheet-close" type="button" aria-label="Fermer la fiche" @click="emit('close')">
					<svg viewBox="0 0 24 24" fill="none" stroke-width="2" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>
				</button>

				<div class="profile-stage">
					<CompanionAvatar
						v-if="player.companion"
						:species="player.companion.species"
						:color="player.companion.color"
						:accessories="player.companion.accessories"
						:name="player.companion.name"
					/>
					<img v-else class="profile-fallback" src="/img/logo.png" alt="">
				</div>

				<div class="profile-identity">
					<h2 id="friend-profile-title" class="profile-pseudo">{{ player.pseudo }}</h2>
					<span v-if="player.companion" class="profile-companion">
						{{ player.companion.name }}<template v-if="species"> · {{ species }}</template>
					</span>
					<span v-else class="profile-companion">N'a pas encore choisi son compagnon</span>
					<span v-if="since" class="eyebrow">Amis depuis le {{ since }}</span>
				</div>

				<div class="stat-grid" :style="{ gridTemplateColumns: `repeat(${tileCount}, 1fr)` }">
					<div class="stat-tile">
						<span class="stat-value">{{ player.companion ? player.companion.level : "–" }}</span>
						<span class="eyebrow">Niveau</span>
					</div>
					<div v-if="player.today" class="stat-tile">
						<span class="stat-value">{{ formatCount(player.today.steps) }}</span>
						<span class="eyebrow">pas sur {{ formatCount(player.today.goal) }}</span>
						<div
							class="wave-bar thin"
							:style="{ '--fill': friendGoalFill(player.today) }"
							role="img"
							:aria-label="`${formatCount(player.today.steps)} pas sur ${formatCount(player.today.goal)}`"
						><span></span></div>
					</div>
					<div v-if="player.streak" class="stat-tile">
						<span class="stat-value">{{ player.streak.days }}</span>
						<span class="eyebrow">{{ player.streak.days <= 1 ? "jour d'objectif" : "jours d'objectif" }}</span>
					</div>
				</div>

				<p v-if="friendship.cheer.received" class="cheer-received" role="status">
					<PawIcon />
					{{ player.pseudo }} t'a envoyé un coup de patte
				</p>
				<div v-if="unlockedAccessories.length > 0" class="milestone" role="status">
					<span class="milestone-title">Palier de série atteint !</span>
					<span>{{ player.pseudo }} et toi gagnez :</span>
					<ul class="showcase-list">
						<li v-for="accessory in unlockedAccessories" :key="accessory.id" class="showcase-item">
							<span class="showcase-thumb"><img :src="accessory.image" alt=""></span>
							<span class="showcase-label">{{ accessory.label }}</span>
						</li>
					</ul>
					<NuxtLink class="btn btn-ghost milestone-link" to="/compagnon">{{ unlockedAccessories.length > 1 ? "Les porter" : "Le porter" }} sur mon compagnon</NuxtLink>
				</div>
				<p v-if="cheerStreak.days > 0" class="cheer-streak-info">
					<StreakFlame :streak="cheerFlame(friendship.cheer)" :label="`Série de coups de patte de ${formatDays(cheerStreak.days)}`" />
					<span>Série : <b>{{ formatDays(cheerStreak.days) }}</b></span>
					<span v-if="cheerStreak.record > cheerStreak.days" class="cheer-record">Record : {{ formatDays(cheerStreak.record) }}</span>
				</p>
				<p v-if="cheerError" class="form-error">{{ cheerError }}</p>
				<button
					class="btn btn-primary cheer-btn"
					type="button"
					:disabled="cheering || friendship.cheer.sent"
					@click="emit('cheer')"
				>
					<PawIcon />
					<span class="cheer-label">{{ cheerLabel }}</span>
					<span v-if="!friendship.cheer.sent" class="boost-badge">+{{ CHEER_MOOD_BOOST }} humeur</span>
				</button>
				<button class="btn btn-ghost" type="button" @click="emit('actions')">Plus d'actions</button>
			</div>
		</div>
	</Teleport>
</template>

<style scoped>
.sheet {
	position: relative;
	display: flex;
	flex-direction: column;
	gap: 14px;
	padding-top: 10px;
	animation: sheet-up 0.22s ease-out;
}

@keyframes sheet-up {
	from {
		transform: translateY(24px);
		opacity: 0;
	}
}

@media (prefers-reduced-motion: reduce) {
	.sheet {
		animation: none;
	}
}

.sheet-handle {
	align-self: center;
	width: 36px;
	height: 4px;
	border-radius: 2px;
	background: var(--mist);
}

.sheet-close {
	position: absolute;
	top: 12px;
	right: 12px;
	z-index: 1;
}

.profile-stage {
	display: flex;
	justify-content: center;
	padding-bottom: 8px;
	border-radius: var(--radius-sm);
	background: var(--paper);
}

/* Même proportion que l'avatar de l'accueil (170 px, 44 px de marge pour les chapeaux). */
.profile-stage :deep(.companion-avatar) {
	width: 130px;
	margin-top: 34px;
}

.profile-fallback {
	width: 80px;
	height: 80px;
	margin: 24px 0 16px;
	object-fit: contain;
}

.profile-identity {
	display: flex;
	flex-direction: column;
	align-items: center;
	gap: 2px;
	text-align: center;
}

.profile-pseudo {
	margin: 0;
	font-family: 'Baloo 2', sans-serif;
	font-size: 24px;
	line-height: 1.2;
	color: var(--ink);
	overflow-wrap: anywhere;
}

.profile-companion {
	font-size: 14px;
	color: var(--ink-soft);
}

.stat-grid {
	display: grid;
	grid-template-columns: repeat(3, 1fr);
	gap: 8px;
}

.stat-tile {
	display: flex;
	flex-direction: column;
	align-items: center;
	justify-content: center;
	gap: 4px;
	min-width: 0;
	padding: 12px 8px;
	border: 1.5px solid var(--mist);
	border-radius: var(--radius-sm);
	text-align: center;
}

.stat-tile .wave-bar {
	width: 100%;
	margin-top: 2px;
}

.stat-value {
	font-family: 'Baloo 2', sans-serif;
	font-size: 22px;
	font-weight: 700;
	line-height: 1;
	color: var(--ocean-dark);
}

.cheer-received {
	display: flex;
	align-items: center;
	justify-content: center;
	gap: 8px;
	margin: 0;
	padding: 10px 12px;
	border-radius: var(--radius-sm);
	background: var(--mist);
	font-size: 14px;
	font-weight: 600;
	color: var(--ocean-dark);
	text-align: center;
}

.milestone {
	display: flex;
	flex-direction: column;
	align-items: center;
	gap: 8px;
	padding: 14px 12px;
	border: 2px solid var(--coral);
	border-radius: var(--radius-sm);
	background: var(--mist);
	font-size: 14px;
	color: var(--ocean-dark);
	text-align: center;
}

.milestone-title {
	font-family: 'Baloo 2', sans-serif;
	font-size: 18px;
	font-weight: 700;
	color: var(--coral);
}

.milestone .showcase-list {
	justify-content: center;
}

.milestone-link {
	width: auto;
}

.cheer-streak-info {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	justify-content: center;
	gap: 4px 8px;
	margin: 0;
	font-size: 13px;
	color: var(--ink-soft);
	text-align: center;
}

.cheer-streak-info b {
	color: var(--ocean-dark);
}

.cheer-record {
	color: var(--ocean-light);
}

.cheer-btn {
	gap: 8px;
}

/* Le boost que reçoit le compagnon de l'ami, affiché sur le bouton même. */
.boost-badge {
	padding: 2px 8px;
	border-radius: 999px;
	background: rgba(255, 255, 255, 0.25);
	font-size: 12px;
	font-weight: 700;
	white-space: nowrap;
}

.showcase-list {
	display: flex;
	gap: 8px;
	margin: 0;
	padding: 0;
	overflow-x: auto;
	list-style: none;
}

.showcase-item {
	flex: 0 0 72px;
	display: flex;
	flex-direction: column;
	align-items: center;
	gap: 4px;
}

.showcase-thumb {
	width: 56px;
	height: 56px;
	display: flex;
	align-items: center;
	justify-content: center;
	border-radius: var(--radius-sm);
	background: var(--mist);
}

.showcase-thumb img {
	max-width: 40px;
	max-height: 40px;
	object-fit: contain;
}

.showcase-label {
	width: 100%;
	font-size: 11px;
	text-align: center;
	color: var(--ink-soft);
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}
</style>
