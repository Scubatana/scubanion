<script setup lang="ts">
import { ApiError, readableMessage } from "~/utils/apiError";
import { isEmail } from "~/utils/onboarding";

const auth = useAuth();
const email = ref(auth.pendingEmail.value ?? "");
const loading = ref(false);
const fieldError = ref("");
const formError = ref("");

const ready = computed(() => isEmail(email.value));

async function submit(): Promise<void> {
	if (loading.value || !ready.value) {
		return;
	}

	loading.value = true;
	fieldError.value = "";
	formError.value = "";

	try {
		await auth.requestCode(email.value);
		await navigateTo("/verification");
	} catch (error) {
		fieldError.value = error instanceof ApiError && error.fields.email ? "Cette adresse email est invalide." : "";
		formError.value = fieldError.value ? "" : readableMessage(error);
	} finally {
		loading.value = false;
	}
}
</script>

<template>
	<OnboardingShell bubble="Salut ! Entre ton email pour commencer l'aventure.">
		<form class="stack" novalidate @submit.prevent="submit">
			<input v-model="email" class="big-input" :class="{ invalid: fieldError }" type="email" inputmode="email" autocomplete="email" autocapitalize="none" placeholder="toi@exemple.fr" aria-label="Email" enterkeyhint="go">
			<span v-if="fieldError" class="field-error">{{ fieldError }}</span>
			<p v-if="formError" class="form-error">{{ formError }}</p>
			<button class="btn btn-primary" type="submit" :disabled="!ready || loading">{{ loading ? "Envoi…" : "Continuer" }}</button>
		</form>
		<p class="gallery-note note-centered note-self-centered">Pas encore de compte ? Il se crée tout seul.</p>
	</OnboardingShell>
</template>
