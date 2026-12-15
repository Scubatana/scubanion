<script setup lang="ts">
import { readableMessage } from "~/utils/apiError";
import { formatCount } from "~/utils/labels";
import { SETTINGS_PROMPTS } from "~/utils/permissions";
import { GOAL_MAX, GOAL_MIN, GOAL_STEP, shiftedGoal } from "~/utils/stepGoal";

const { today, load, saveGoal } = usePlayer();
const auth = useAuth();
const switches = useConsentSwitches();
const { consents, blocked } = switches;
const loading = ref(false);
const saving = ref(false);
const loadError = ref("");
const saveError = ref("");
const confirmingDeletion = ref(false);
const deleting = ref(false);
const deleteError = ref("");

async function refresh(): Promise<void> {
	if (loading.value) {
		return;
	}

	loading.value = true;
	loadError.value = "";

	try {
		await load();
		await switches.sync();
	} catch (error) {
		loadError.value = readableMessage(error);
	} finally {
		loading.value = false;
	}
}

async function changeGoal(offset: number): Promise<void> {
	const goal = today.value ? shiftedGoal(today.value.goal, offset) : null;

	if (saving.value || goal === null) {
		return;
	}

	saving.value = true;
	saveError.value = "";

	try {
		await saveGoal(goal);
	} catch (error) {
		saveError.value = readableMessage(error);
	} finally {
		saving.value = false;
	}
}

function openDeletion(): void {
	deleteError.value = "";
	confirmingDeletion.value = true;
}

async function deleteAccount(): Promise<void> {
	if (deleting.value) {
		return;
	}

	deleting.value = true;
	deleteError.value = "";

	try {
		await auth.deleteAccount();
		await navigateTo("/login", { replace: true });
	} catch (error) {
		deleteError.value = readableMessage(error);
	} finally {
		deleting.value = false;
	}
}

onMounted(() => {
	void switches.listen();
	void refresh();
});
</script>

<template>
	<div class="page">
		<div class="topbar">
			<NuxtLink class="avatar-btn" to="/compte" aria-label="Retour">
				<svg viewBox="0 0 24 24" fill="none" stroke-width="1.8"><path d="M15 5l-7 7 7 7"/></svg>
			</NuxtLink>
			<span class="topbar-title">Paramètres</span>
			<span class="topbar-spacer"></span>
		</div>
		<div class="content">
			<div v-if="today" class="card stack-tight">
				<span class="section-title">Objectif de pas par jour</span>
				<div class="row-center">
					<button class="avatar-btn goal-btn" type="button" aria-label="Baisser l'objectif" :disabled="saving || today.goal <= GOAL_MIN" @click="changeGoal(-GOAL_STEP)">
						<svg viewBox="0 0 24 24" fill="none" stroke-width="2"><path d="M6 12h12"/></svg>
					</button>
					<div class="hero-steps">
						<svg class="goal-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle class="solid" cx="12" cy="12" r="1.6"/></svg>
						<span class="goal-value">{{ formatCount(today.goal) }}</span>
					</div>
					<button class="avatar-btn goal-btn" type="button" aria-label="Augmenter l'objectif" :disabled="saving || today.goal >= GOAL_MAX" @click="changeGoal(GOAL_STEP)">
						<svg viewBox="0 0 24 24" fill="none" stroke-width="2"><path d="M6 12h12M12 6v12"/></svg>
					</button>
				</div>
				<p v-if="saveError" class="form-error">{{ saveError }}</p>
			</div>
			<div class="card stack-tight">
				<span class="section-title">Confidentialité et données (RGPD)</span>
				<div class="consent-row">
					<div class="consent-copy">
						<b>Activité physique</b>
						<span class="gallery-note">Compte tes pas pour faire grandir ton compagnon.</span>
					</div>
					<button
						class="consent-switch"
						:class="{ active: consents.steps }"
						type="button"
						role="switch"
						:aria-checked="consents.steps"
						aria-label="Autoriser le suivi de l'activité physique"
						:disabled="switches.busy.value"
						@click="switches.toggle('steps')"
					>
						<span></span>
					</button>
				</div>
				<div class="consent-row">
					<div class="consent-copy">
						<b>Position géographique</b>
						<span class="gallery-note">Valide ta présence sur les lieux de quête et aux bornes.</span>
					</div>
					<button
						class="consent-switch"
						:class="{ active: consents.location }"
						type="button"
						role="switch"
						:aria-checked="consents.location"
						aria-label="Autoriser l'utilisation de la position géographique"
						:disabled="switches.busy.value"
						@click="switches.toggle('location')"
					>
						<span></span>
					</button>
				</div>
			</div>
			<PrivacySharingCard />
			<NuxtLink class="card settings-link" to="/bloques">
				<span class="section-title">Joueurs bloqués</span>
				<span class="settings-link-arrow" aria-hidden="true">›</span>
			</NuxtLink>
			<p v-if="loading && !today" class="gallery-note note-self-centered">Chargement…</p>
			<div v-if="loadError" class="card stack-tight">
				<p class="form-error">{{ loadError }}</p>
				<button class="btn btn-ghost" type="button" :disabled="loading" @click="refresh">Réessayer</button>
			</div>
			<button class="delete-link" type="button" @click="openDeletion">Supprimer mon compte</button>
		</div>
		<DeleteAccountPrompt v-if="confirmingDeletion" :deleting="deleting" :error="deleteError" @confirm="deleteAccount" @cancel="confirmingDeletion = false" />
		<SettingsPrompt v-if="blocked" :title="SETTINGS_PROMPTS[blocked].title" :text="SETTINGS_PROMPTS[blocked].text" @settings="switches.openSettings()" @later="switches.dismiss()" />
		<BottomNav />
	</div>
</template>

<style scoped>
.settings-link {
	display: flex;
	align-items: center;
	justify-content: space-between;
	text-decoration: none;
	color: inherit;
}

.settings-link-arrow {
	font-size: 26px;
	line-height: 1;
	color: var(--ink-soft);
}

.delete-link {
	align-self: center;
	padding: 8px 12px;
	border: none;
	background: none;
	color: var(--coral-dark);
	font: inherit;
	font-size: 13px;
	font-weight: 600;
}
</style>
