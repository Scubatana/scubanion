<script setup lang="ts">
import { ApiError, readableMessage } from "~/utils/apiError";
import { CODE_LENGTH } from "~/utils/onboarding";

const auth = useAuth();
const code = ref("");
const termsAccepted = ref(false);
const needsTerms = ref(false);
const loading = ref(false);
const resending = ref(false);
const codeError = ref("");
const formError = ref("");
const notice = ref("");
const codeInput = ref<{ focus: () => void } | null>(null);

if (auth.pendingEmail.value === null) {
	await navigateTo("/login", { replace: true });
}

const bubble = computed(() => (needsTerms.value
	? "Bienvenue ! Il ne reste qu'à accepter les conditions."
	: `Je t'ai envoyé un code à ${auth.pendingEmail.value ?? ""}`));
const ready = computed(() => code.value.length === CODE_LENGTH && (!needsTerms.value || termsAccepted.value));

function resetMessages(): void {
	codeError.value = "";
	formError.value = "";
	notice.value = "";
}

async function submit(): Promise<void> {
	if (loading.value || !ready.value) {
		return;
	}

	loading.value = true;
	resetMessages();

	try {
		await auth.verifyCode(code.value, termsAccepted.value);
		await navigateTo("/", { replace: true });
	} catch (error) {
		const fields = error instanceof ApiError ? error.fields : {};

		if (fields.terms_accepted) {
			needsTerms.value = true;
		} else if (fields.code) {
			codeError.value = "Ce code est incorrect ou expiré.";
			code.value = "";
		} else {
			formError.value = readableMessage(error);
		}
	} finally {
		loading.value = false;
	}

	if (codeError.value) {
		await nextTick();
		codeInput.value?.focus();
	}
}

async function resend(): Promise<void> {
	if (resending.value || auth.pendingEmail.value === null) {
		return;
	}

	resending.value = true;
	resetMessages();

	try {
		await auth.requestCode(auth.pendingEmail.value);
		code.value = "";
		showNotice("Nouveau code envoyé.");
		codeInput.value?.focus();
	} catch (error) {
		formError.value = readableMessage(error);
	} finally {
		resending.value = false;
	}
}

let noticeTimeout: ReturnType<typeof setTimeout> | null = null;

function showNotice(message: string): void {
	notice.value = message;

	if (noticeTimeout !== null) {
		clearTimeout(noticeTimeout);
	}

	noticeTimeout = setTimeout(() => {
		notice.value = "";
		noticeTimeout = null;
	}, 2600);
}

onMounted(() => codeInput.value?.focus());
</script>

<template>
	<OnboardingShell :bubble="bubble" :progress="needsTerms ? 0.2 : null">
		<form class="stack" novalidate @submit.prevent="submit">
			<CodeInput ref="codeInput" v-model="code" :invalid="Boolean(codeError)" :disabled="loading" @complete="submit" />
			<span v-if="codeError" class="field-error">{{ codeError }}</span>
			<Transition name="slide-next">
				<div v-if="needsTerms" class="stack">
					<label class="checkbox-row">
						<input v-model="termsAccepted" type="checkbox">
						J'accepte les conditions d'utilisation
					</label>
					<button class="btn btn-primary" type="submit" :disabled="!ready || loading">{{ loading ? "Création…" : "Créer mon compte" }}</button>
				</div>
			</Transition>
			<p v-if="loading && !needsTerms" class="gallery-note note-centered note-self-centered">Vérification…</p>
			<p v-if="formError" class="form-error">{{ formError }}</p>
		</form>
		<div class="code-links">
			<button class="link-under" type="button" :disabled="resending" @click="resend">Renvoyer le code</button>
			<NuxtLink class="link-under" to="/login">Changer d'email</NuxtLink>
		</div>
		<Transition name="fade-notice">
			<p v-if="notice" class="resend-notice">{{ notice }}</p>
		</Transition>
	</OnboardingShell>
</template>

<style scoped>
.code-links {
	display: flex;
	justify-content: space-between;
	align-items: center;
	gap: 22px;
	white-space: nowrap;
}

.code-links .link-under {
	width: auto;
	padding: 0;
	border: none;
	background: none;
	font-family: inherit;
}

.resend-notice {
	margin: 10px 0 0;
	font-size: 12px;
	font-weight: 500;
	color: #2f8f5b;
	text-align: center;
}

.fade-notice-enter-active,
.fade-notice-leave-active {
	transition: opacity 0.4s ease;
}

.fade-notice-enter-from,
.fade-notice-leave-to {
	opacity: 0;
}
</style>
