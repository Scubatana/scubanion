<script setup lang="ts">
import { readableMessage } from "~/utils/apiError";
import { formatCount } from "~/utils/labels";
import { GOAL_MAX, GOAL_MIN, GOAL_STEP, shiftedGoal } from "~/utils/stepGoal";

const { today, load, saveGoal } = usePlayer();
const auth = useAuth();
const { consents, ensureLoaded: ensureConsentsLoaded, setStepsConsent, setLocationConsent } = useConsents();
const loading = ref(false);
const saving = ref(false);
const updatingConsent = ref(false);
const reminders = useReminders();
const updatingReminder = ref(false);
const reminderError = ref("");
const sendingTest = ref(false);
const testSent = ref(false);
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
		await ensureConsentsLoaded();
		await reminders.ensureLoaded();
	} catch (error) {
		loadError.value = readableMessage(error);
	} finally {
		loading.value = false;
	}
}

async function toggleStepsConsent(): Promise<void> {
	if (updatingConsent.value) {
		return;
	}

	updatingConsent.value = true;

	try {
		await setStepsConsent(!consents.value.steps);
	} finally {
		updatingConsent.value = false;
	}
}

async function toggleLocationConsent(): Promise<void> {
	if (updatingConsent.value) {
		return;
	}

	updatingConsent.value = true;

	try {
		await setLocationConsent(!consents.value.location);
	} finally {
		updatingConsent.value = false;
	}
}

async function toggleReminder(): Promise<void> {
	if (updatingReminder.value) {
		return;
	}

	updatingReminder.value = true;
	reminderError.value = "";

	try {
		if (!(await reminders.setEnabled(!reminders.enabled.value))) {
			reminderError.value = "Autorise les notifications de Scubanion dans les réglages du téléphone pour recevoir le rappel.";
		}
	} finally {
		updatingReminder.value = false;
	}
}

async function sendTestReminder(): Promise<void> {
	if (sendingTest.value) {
		return;
	}

	sendingTest.value = true;
	testSent.value = false;
	reminderError.value = "";

	try {
		if (await reminders.sendTest()) {
			testSent.value = true;
		} else {
			reminderError.value = "Autorise les notifications de Scubanion dans les réglages du téléphone pour recevoir le rappel.";
		}
	} catch {
		reminderError.value = "La notification de test n'a pas pu être programmée.";
	} finally {
		sendingTest.value = false;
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

onMounted(refresh);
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
				<p class="gallery-note">Tu peux activer ou suspendre à tout moment la collecte de chaque donnée utilisée par Scubanion.</p>
				<div class="consent-row">
					<div class="consent-copy">
						<b>Activité physique</b>
						<span class="gallery-note">Comptage et synchronisation quotidienne de tes pas pour faire progresser ton compagnon.</span>
					</div>
					<button
						class="consent-switch"
						:class="{ active: consents.steps }"
						type="button"
						role="switch"
						:aria-checked="consents.steps"
						aria-label="Autoriser le suivi de l'activité physique"
						:disabled="updatingConsent"
						@click="toggleStepsConsent"
					>
						<span></span>
					</button>
				</div>
				<div class="consent-row">
					<div class="consent-copy">
						<b>Position géographique</b>
						<span class="gallery-note">Vérification ponctuelle de ta présence sur les lieux de quête et devant les bornes.</span>
					</div>
					<button
						class="consent-switch"
						:class="{ active: consents.location }"
						type="button"
						role="switch"
						:aria-checked="consents.location"
						aria-label="Autoriser l'utilisation de la position géographique"
						:disabled="updatingConsent"
						@click="toggleLocationConsent"
					>
						<span></span>
					</button>
				</div>
			</div>
			<div v-if="reminders.supported" class="card stack-tight">
				<span class="section-title">Rappel du soir</span>
				<div class="consent-row">
					<div class="consent-copy">
						<b>Notification à 19 h</b>
						<span class="gallery-note">Une seule par jour, et seulement si ton objectif de pas n'est pas encore atteint.</span>
					</div>
					<button
						class="consent-switch"
						:class="{ active: reminders.enabled.value }"
						type="button"
						role="switch"
						:aria-checked="reminders.enabled.value"
						aria-label="Recevoir le rappel du soir"
						:disabled="updatingReminder"
						@click="toggleReminder"
					>
						<span></span>
					</button>
				</div>
				<button class="btn btn-ghost" type="button" :disabled="sendingTest" @click="sendTestReminder">{{ sendingTest ? "Envoi…" : "Envoyer une notification de test" }}</button>
				<p v-if="testSent" class="gallery-note">Notification envoyée : elle arrive dans 5 secondes.</p>
				<p v-if="reminderError" class="form-error">{{ reminderError }}</p>
			</div>
			<PrivacySharingCard />
			<div class="card stack-tight">
				<span class="section-title">Joueurs bloqués</span>
				<p class="gallery-note">Les joueurs que tu as bloqués ne peuvent plus t'ajouter en ami.</p>
				<NuxtLink class="btn btn-ghost" to="/bloques">Voir les joueurs bloqués</NuxtLink>
			</div>
			<p v-if="loading && !today" class="gallery-note note-self-centered">Chargement…</p>
			<div v-if="loadError" class="card stack-tight">
				<p class="form-error">{{ loadError }}</p>
				<button class="btn btn-ghost" type="button" :disabled="loading" @click="refresh">Réessayer</button>
			</div>
			<div class="card stack-tight">
				<span class="section-title">Supprimer mon compte</span>
				<p class="gallery-note">Ton compagnon, tes pas et toutes tes données sont effacés du serveur et de ce téléphone. C'est définitif.</p>
				<template v-if="confirmingDeletion">
					<button class="btn btn-danger" type="button" :disabled="deleting" @click="deleteAccount">{{ deleting ? "Suppression…" : "Supprimer définitivement" }}</button>
					<button class="btn btn-ghost" type="button" :disabled="deleting" @click="confirmingDeletion = false">Annuler</button>
				</template>
				<button v-else class="btn btn-ghost" type="button" @click="confirmingDeletion = true">Supprimer mon compte</button>
				<p v-if="deleteError" class="form-error">{{ deleteError }}</p>
			</div>
		</div>
		<BottomNav />
	</div>
</template>
