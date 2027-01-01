<script setup lang="ts">
import { readableMessage } from "~/utils/apiError";
import { currentPosition, LOCATION_CONSENT_OFF, type CurrentPosition } from "~/utils/geolocation";
import { formatCount } from "~/utils/labels";
import { NO_CAMERA, photoCaptureAvailable } from "~/utils/photoCapture";
import { jpegThumbnail, photoId, taskPlace } from "~/utils/photos";
import { actionMessage, currentQuestion, rewardLabel, statusLabel, taskFill } from "~/utils/quests";
import type { PlayerQuest, QuestTask } from "~/utils/types";

const { quests, flushErrors, flushNotice, load, act, claim, waiting, validatedPlace, clearFlushError } = useQuests();
const { catalog, ensureLoaded } = useCatalog();
const { today } = usePlayer();
const { album, load: loadAlbum, keep, locate } = usePhotos();
const loading = ref(false);
const loadError = ref("");
const meeting = ref(false);
const busy = ref<string | null>(null);
const errors = ref<Record<string, string>>({});
const notice = useNotice();
const codes = ref<Record<number, string>>({});
const camera = ref<HTMLInputElement | null>(null);
const photoTarget = ref<{ quest: PlayerQuest; task: QuestTask } | null>(null);

const accessories = computed(() => catalog.value?.accessories ?? []);

async function refresh(): Promise<void> {
	if (loading.value) {
		return;
	}

	loading.value = true;
	loadError.value = "";

	try {
		await Promise.all([ensureLoaded(), load()]);
	} catch (error) {
		loadError.value = readableMessage(error);
	} finally {
		loading.value = false;
	}
}

async function run(key: string, work: () => Promise<string | void>): Promise<void> {
	if (busy.value !== null) {
		return;
	}

	busy.value = key;
	notice.value = "";
	errors.value = { ...errors.value, [key]: "" };
	if (key.startsWith("task-")) {
		clearFlushError(Number(key.slice(5)));
	}

	try {
		notice.value = (await work()) ?? "";
	} catch (error) {
		errors.value = { ...errors.value, [key]: actionMessage(error) };
	} finally {
		busy.value = null;
	}
}

function queuedNotice(outcome: string): string {
	return outcome === "queued" ? "Pas de réseau : ta validation sera envoyée dès son retour." : "";
}

async function consentedPosition(): Promise<CurrentPosition> {
	if (!(await useConsents().ensureLoaded()).location) {
		throw new Error(LOCATION_CONSENT_OFF);
	}

	return currentPosition(true);
}

function checkIn(quest: PlayerQuest, task: QuestTask): void {
	void run(`task-${task.id}`, async () => {
		const outcome = await act(quest.id, task.id, { ...(await consentedPosition()) }, true);
		void usePosition().start(false);

		return queuedNotice(outcome);
	});
}

function openCamera(quest: PlayerQuest, task: QuestTask): void {
	void run(`task-${task.id}`, async () => {
		if (!(await photoCaptureAvailable())) {
			throw new Error(NO_CAMERA);
		}

		photoTarget.value = { quest, task };
		camera.value?.click();
	});
}

function photoTaken(event: Event): void {
	const input = event.target as HTMLInputElement;
	const image = input.files?.[0];
	const target = photoTarget.value;
	input.value = "";
	photoTarget.value = null;

	if (image === undefined || target === null) {
		return;
	}

	void run(`task-${target.task.id}`, async () => {
		const takenAt = new Date();
		const src = await jpegThumbnail(image);
		const id = photoId(target.quest.id, target.task.id, takenAt);
		const kept = await keep({ id, quest: target.quest.name, task: target.task.description, place: taskPlace(target.task), taken_at: takenAt.toISOString(), src })
			.then(() => true, () => false);
		let outcome: string;

		try {
			outcome = await act(target.quest.id, target.task.id, { ...(await consentedPosition()) }, true);
		} catch (error) {
			throw new Error(kept ? `${actionMessage(error)} Ta photo reste dans tes souvenirs.` : actionMessage(error));
		}

		void usePosition().start(false);

		if (outcome === "queued") {
			return queuedNotice(outcome);
		}

		const place = validatedPlace(target.quest.id, target.task.id);

		if (kept && place !== null) {
			await locate(id, place).catch(() => undefined);
		}

		return kept ? "Photo gardée dans tes souvenirs." : "Étape validée, mais la photo n'a pas pu être gardée.";
	});
}

function scan(quest: PlayerQuest, task: QuestTask): void {
	void run(`task-${task.id}`, async () => queuedNotice(await act(quest.id, task.id, { code: codes.value[task.id] ?? "" }, true)));
}

function answer(quest: PlayerQuest, task: QuestTask, choice: number): void {
	void run(`task-${task.id}`, async () => {
		const status = await act(quest.id, task.id, { question: task.value, choice });

		return status === "failed" ? `Mauvaise réponse : la quête « ${quest.name} » est ratée.` : "";
	});
}

function collect(quest: PlayerQuest): void {
	void run(`quest-${quest.id}`, async () => `Tu as gagné ${rewardLabel(await claim(quest.id), accessories.value)} !`);
}

watch([() => today.value?.steps, () => today.value?.date], () => {
	void load().catch(() => undefined);
});

onMounted(() => {
	void refresh();
	void loadAlbum().catch(() => undefined);
});
</script>

<template>
	<div class="page">
		<div class="topbar">
			<span class="topbar-spacer"></span>
			<span class="topbar-title">Quêtes</span>
			<span class="topbar-spacer"></span>
		</div>
		<MeetSheet v-if="meeting" @close="meeting = false" />
		<div class="content">
			<div v-if="flushNotice" class="card stack-tight pinned-alert" role="alert">
				<p class="form-error">{{ flushNotice }}</p>
				<button class="btn btn-ghost compact-btn" type="button" @click="clearFlushError()">Compris</button>
			</div>
			<p v-if="notice" class="toast" role="status">{{ notice }}</p>
			<div v-for="quest in quests" :key="quest.id" class="card stack-tight">
				<div class="row-between">
					<span class="section-title">{{ quest.name }}</span>
					<span class="pill">{{ statusLabel(quest) }}</span>
				</div>
				<p v-if="quest.description" class="gallery-note">{{ quest.description }}</p>
				<div v-for="task in quest.tasks" :key="task.id" class="quest-task stack-tight">
					<div class="row-between">
						<span>{{ task.description }}</span>
						<span class="eyebrow">{{ formatCount(task.value) }} / {{ formatCount(task.target) }}</span>
					</div>
					<div class="wave-bar thin" :style="{ '--fill': taskFill(task) }"><span></span></div>
					<span v-if="task.rewards.length > 0" class="eyebrow">Récompense : {{ rewardLabel(task.rewards, accessories) }}</span>
					<span v-if="waiting(quest.id, task.id)" class="eyebrow">En attente de réseau</span>
					<template v-else-if="!task.completed">
						<button v-if="task.action === 'photo'" class="btn btn-ghost" type="button" :disabled="busy !== null" @click="openCamera(quest, task)">{{ busy === `task-${task.id}` ? "Validation…" : "Prendre la photo" }}</button>
						<button v-if="task.action === 'checkin'" class="btn btn-ghost" type="button" :disabled="busy !== null" @click="checkIn(quest, task)">{{ busy === `task-${task.id}` ? "Localisation…" : "Je suis sur place" }}</button>
						<template v-if="task.action === 'scan'">
							<div class="field">
								<input v-model="codes[task.id]" :aria-label="`Code : ${task.description}`" type="text" autocomplete="off" placeholder="Code">
							</div>
							<button class="btn btn-ghost" type="button" :disabled="busy !== null" @click="scan(quest, task)">Valider le code</button>
						</template>
						<template v-if="task.action === 'answer' && currentQuestion(task)">
							<span class="section-title">{{ currentQuestion(task)?.question }}</span>
							<button v-for="(choice, index) in currentQuestion(task)?.choices" :key="index" class="btn btn-ghost" type="button" :disabled="busy !== null" @click="answer(quest, task, index)">{{ choice }}</button>
						</template>
						<button v-if="task.action === 'meet'" class="btn btn-ghost" type="button" :disabled="busy !== null" @click="meeting = true">Valider une rencontre</button>
					</template>
					<p v-if="errors[`task-${task.id}`] || flushErrors[task.id]" class="form-error">{{ errors[`task-${task.id}`] || flushErrors[task.id] }}</p>
				</div>
				<span v-if="quest.step_rewards.length > 0" class="eyebrow">Fin de l'étape : {{ rewardLabel(quest.step_rewards, accessories) }}</span>
				<span v-if="quest.quest_rewards.length > 0" class="eyebrow">Fin de la quête : {{ rewardLabel(quest.quest_rewards, accessories) }}</span>
				<button v-if="quest.rewards_to_claim.length > 0" class="btn btn-primary" type="button" :disabled="busy !== null" @click="collect(quest)">Récupérer : {{ rewardLabel(quest.rewards_to_claim, accessories) }}</button>
				<p v-if="errors[`quest-${quest.id}`]" class="form-error">{{ errors[`quest-${quest.id}`] }}</p>
			</div>
			<NuxtLink v-if="album.length > 0" to="/souvenirs" class="card album-link">
				<img :src="album[0]?.src" alt="">
				<span class="album-link-text">
					<span class="section-title">Mes souvenirs</span>
					<span class="gallery-note">{{ album.length }} photo{{ album.length > 1 ? "s" : "" }}</span>
				</span>
				<span class="album-link-arrow" aria-hidden="true">›</span>
			</NuxtLink>
			<p v-if="!loading && !loadError && quests.length === 0" class="gallery-note note-self-centered">Aucune quête pour le moment.</p>
			<AppLoader v-if="loading && quests.length === 0" />
			<div v-if="loadError" class="card stack-tight">
				<p class="form-error">{{ loadError }}</p>
				<button class="btn btn-ghost" type="button" :disabled="loading" @click="refresh">Réessayer</button>
			</div>
		</div>
		<input ref="camera" aria-label="Photo de la quête" type="file" accept="image/*" capture="environment" hidden @change="photoTaken">
		<BottomNav />
	</div>
</template>

<style scoped>
.album-link {
	display: flex;
	align-items: center;
	gap: 14px;
	text-decoration: none;
	color: inherit;
}

.album-link img {
	width: 56px;
	height: 56px;
	flex: none;
	object-fit: cover;
	border-radius: var(--radius-sm);
}

.album-link-text {
	flex: 1;
	display: flex;
	flex-direction: column;
	gap: 2px;
}

.album-link-arrow {
	font-size: 26px;
	color: var(--ink-soft);
}
</style>
