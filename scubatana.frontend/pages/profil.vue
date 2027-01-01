<script setup lang="ts">
import { ApiError, readableMessage } from "~/utils/apiError";
import { birthDateError, birthDateReady, datePartsOf, emptyDate, isoBirthDate, PROFILE_STEPS, PSEUDO_MAX, PSEUDO_MIN, pseudoReady, stepOfField, type DateParts } from "~/utils/onboarding";
import type { Ambition, Gender } from "~/utils/types";

const session = useSession();
const { player, load, saveProfile } = usePlayer();
const isEditing = computed(() => session.profileCompleted.value);
const pseudo = ref("");
const birth = ref<DateParts>(emptyDate());
const gender = ref<Gender | "" | null>(null);
const ambition = ref<Ambition | null>(null);
const step = ref(0);
const direction = ref<"slide-next" | "slide-back">("slide-next");
const stepArea = ref<HTMLElement | null>(null);
const loading = ref(false);
const fieldErrors = ref<Record<string, string>>({});
const formError = ref("");
const today = new Date();

const dateError = computed(() => birthDateError(birth.value, today));
const pseudoHint = computed(() => {
	const length = pseudo.value.trim().length;

	return length > 0 && length < PSEUDO_MIN ? `${PSEUDO_MIN} caractères minimum` : "";
});
const firstName = computed(() => pseudo.value.trim());
const bubble = computed(() => [
	"Salut, moi c'est Scubanion ! Et toi, comment on t'appelle ?",
	`Enchanté, ${firstName.value} ! C'est quand ton anniversaire ?`,
	"Et tu es plutôt… ?",
	"Dernière question : qu'est-ce qui te donne envie de sortir ?"
][step.value]);
const stepReady = computed(() => [
	pseudoReady(pseudo.value),
	birthDateReady(birth.value, today),
	gender.value !== null,
	ambition.value !== null
][step.value]);
const editReady = computed(() => pseudoReady(pseudo.value) && birthDateReady(birth.value, today) && ambition.value !== null);

function hydrateFromPlayer(): void {
	if (!player.value) {
		return;
	}

	pseudo.value = player.value.pseudo ?? "";
	birth.value = datePartsOf(player.value.birth_date);
	gender.value = player.value.gender ?? "";
	ambition.value = player.value.ambition ?? null;
}

function focusStep(): void {
	stepArea.value?.querySelector<HTMLInputElement>("input")?.focus();
}

function goTo(next: number): void {
	direction.value = next > step.value ? "slide-next" : "slide-back";
	step.value = next;
}

function advance(): void {
	if (!stepReady.value || loading.value) {
		return;
	}

	if (step.value < PROFILE_STEPS.length - 1) {
		goTo(step.value + 1);
	} else {
		void submit();
	}
}

function chooseGender(value: Gender | ""): void {
	gender.value = value;
	setTimeout(advance, 180);
}

async function submit(): Promise<void> {
	if (loading.value) {
		return;
	}

	loading.value = true;
	fieldErrors.value = {};
	formError.value = "";
	const destination = isEditing.value ? "/compte" : "/";

	try {
		await saveProfile({
			pseudo: pseudo.value.trim(),
			birth_date: isoBirthDate(birth.value) ?? "",
			gender: gender.value === "" || gender.value === null ? null : gender.value,
			ambition: ambition.value ?? "fitness"
		});
		await navigateTo(destination, { replace: true });
	} catch (error) {
		fieldErrors.value = error instanceof ApiError ? error.fields : {};
		formError.value = Object.keys(fieldErrors.value).length > 0 ? "" : readableMessage(error);
		const firstStep = Math.min(...Object.keys(fieldErrors.value).map((field) => stepOfField(field)).filter((index) => index >= 0));

		if (!isEditing.value && Number.isFinite(firstStep) && firstStep !== step.value) {
			goTo(firstStep);
		}
	} finally {
		loading.value = false;
	}
}

watch(pseudo, () => delete fieldErrors.value.pseudo);
watch(birth, () => delete fieldErrors.value.birth_date);

onMounted(async () => {
	if (!isEditing.value) {
		focusStep();
		return;
	}

	if (!player.value) {
		await load().catch(() => undefined);
	}

	hydrateFromPlayer();
});
</script>

<template>
	<OnboardingShell v-if="!isEditing" :bubble="bubble" :progress="(step + 1) / PROFILE_STEPS.length" :can-go-back="step > 0" @back="goTo(step - 1)">
		<form novalidate @submit.prevent="advance">
			<Transition :name="direction" mode="out-in" @after-enter="focusStep">
				<div :key="step" ref="stepArea" class="onboarding-step">
					<template v-if="step === 0">
						<input v-model="pseudo" class="big-input" :class="{ invalid: fieldErrors.pseudo }" type="text" autocomplete="nickname" :maxlength="PSEUDO_MAX" placeholder="Ton pseudo" aria-label="Pseudo" enterkeyhint="next">
						<span class="field-hint" :class="{ 'field-error': fieldErrors.pseudo }">{{ fieldErrors.pseudo || pseudoHint }}</span>
					</template>
					<template v-else-if="step === 1">
						<BirthDateInput v-model="birth" :invalid="Boolean(dateError || fieldErrors.birth_date)" @enter="advance" />
						<span class="field-hint field-error">{{ dateError || fieldErrors.birth_date }}</span>
					</template>
					<GenderPicker v-else-if="step === 2" :model-value="gender" @update:model-value="chooseGender" />
					<template v-else>
						<AmbitionPicker v-model="ambition" />
						<span v-if="fieldErrors.ambition" class="field-error">{{ fieldErrors.ambition }}</span>
					</template>
				</div>
			</Transition>
			<p v-if="formError" class="form-error">{{ formError }}</p>
			<button v-if="step !== 2" class="btn btn-primary onboarding-next" type="submit" :disabled="!stepReady || loading">
				{{ loading ? "Un instant…" : step === PROFILE_STEPS.length - 1 ? "C'est parti !" : "Continuer" }}
			</button>
		</form>
	</OnboardingShell>

	<div v-else class="page">
		<div class="topbar">
			<NuxtLink class="avatar-btn" to="/compte" aria-label="Retour">
				<svg viewBox="0 0 24 24" fill="none" stroke-width="1.8"><path d="M15 5l-7 7 7 7"/></svg>
			</NuxtLink>
			<span class="topbar-title">Modifier mon profil</span>
			<span class="topbar-spacer"></span>
		</div>
		<form class="content" novalidate @submit.prevent="submit">
			<div class="card stack">
				<span class="section-title">Pseudo</span>
				<input v-model="pseudo" class="big-input" :class="{ invalid: fieldErrors.pseudo }" type="text" autocomplete="nickname" :maxlength="PSEUDO_MAX" aria-label="Pseudo">
				<span v-if="fieldErrors.pseudo || pseudoHint" class="field-hint" :class="{ 'field-error': fieldErrors.pseudo }">{{ fieldErrors.pseudo || pseudoHint }}</span>
				<span class="section-title">Date de naissance</span>
				<BirthDateInput v-model="birth" :invalid="Boolean(dateError || fieldErrors.birth_date)" />
				<span v-if="dateError || fieldErrors.birth_date" class="field-error">{{ dateError || fieldErrors.birth_date }}</span>
				<span class="section-title">Sexe</span>
				<GenderPicker v-model="gender" />
				<span class="section-title">Ambition</span>
				<AmbitionPicker v-model="ambition" />
			</div>
			<p v-if="formError" class="form-error">{{ formError }}</p>
			<button class="btn btn-primary" type="submit" :disabled="!editReady || loading">{{ loading ? "Enregistrement…" : "Enregistrer" }}</button>
		</form>
	</div>
</template>

<style scoped>
.onboarding-step {
	display: flex;
	flex-direction: column;
	gap: 8px;
}

.onboarding-next {
	margin-top: 14px;
}
</style>
