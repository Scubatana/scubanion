<script setup lang="ts">
import { ApiError, readableMessage } from "~/utils/apiError";
import { REPORT_COMMENT_MAX, REPORT_REASONS, type ReportReason } from "~/utils/safety";

const props = defineProps<{
	playerId: number;
	pseudo: string;
	message?: { id: number; body: string };
}>();

const emit = defineEmits<{
	close: [];
	done: [result: { message: string; blocked: boolean }];
}>();

const { report, block } = useSafety();
const reason = ref<ReportReason | null>(null);
const comment = ref("");
const alsoBlock = ref(true);
const sending = ref(false);
const error = ref("");
const sentMessage = ref<string | null>(null);

const submitLabel = computed(() => {
	if (sending.value) {
		return "Envoi…";
	}

	return sentMessage.value === null ? "Envoyer le signalement" : "Réessayer le blocage";
});

function refusal(caught: unknown): string {
	return caught instanceof ApiError ? (Object.values(caught.fields)[0] ?? readableMessage(caught)) : readableMessage(caught);
}

async function submit(): Promise<void> {
	if (sending.value || reason.value === null) {
		return;
	}

	sending.value = true;
	error.value = "";

	try {
		// Déjà envoyé si seul le blocage a échoué : on ne signale pas deux fois.
		const message = sentMessage.value ?? await report(props.playerId, reason.value, comment.value, props.message?.id ?? null);
		sentMessage.value = message;

		if (alsoBlock.value) {
			await block(props.playerId);
		}

		emit("done", { message, blocked: alsoBlock.value });
	} catch (caught) {
		error.value = sentMessage.value === null ? refusal(caught) : "Ton signalement est envoyé, mais le blocage a échoué. Réessaie.";
	} finally {
		sending.value = false;
	}
}

function close(): void {
	if (!sending.value) {
		emit("close");
	}
}

useSheet(close);
</script>

<template>
	<Teleport to="body">
		<div class="sheet-backdrop" @click.self="close">
			<form class="card stack-tight sheet" role="dialog" aria-modal="true" aria-labelledby="report-title" novalidate @submit.prevent="submit">
				<span id="report-title" class="section-title">Signaler {{ pseudo }}</span>
				<p class="gallery-note">L'équipe examinera ton signalement. {{ pseudo }} ne saura pas que tu l'as signalé.</p>
				<blockquote v-if="message" class="reported-message">{{ message.body }}</blockquote>

				<div class="field">
					<span id="report-reason" class="reason-title">Motif</span>
					<div class="chip-tabs reason-list" role="radiogroup" aria-labelledby="report-reason">
						<button
							v-for="option in REPORT_REASONS"
							:key="option.value"
							class="chip"
							:class="{ active: reason === option.value }"
							type="button"
							role="radio"
							:aria-checked="reason === option.value"
							:disabled="sentMessage !== null"
							@click="reason = option.value"
						>
							{{ option.label }}
						</button>
					</div>
				</div>

				<div class="field">
					<label for="report-comment">Commentaire (facultatif)</label>
					<textarea
						id="report-comment"
						v-model="comment"
						rows="3"
						:maxlength="REPORT_COMMENT_MAX"
						:disabled="sentMessage !== null"
						placeholder="Ce qui s'est passé, en quelques mots"
					></textarea>
				</div>

				<label class="block-option">
					<input v-model="alsoBlock" type="checkbox" :disabled="sentMessage !== null">
					<span>Bloquer aussi {{ pseudo }}</span>
				</label>

				<p v-if="error" class="form-error">{{ error }}</p>

				<button class="btn btn-danger" type="submit" :disabled="sending || reason === null">
					{{ submitLabel }}
				</button>
				<button class="btn btn-ghost" type="button" :disabled="sending" @click="close">Annuler</button>
			</form>
		</div>
	</Teleport>
</template>

<style scoped>
.reported-message {
	max-height: 96px;
	margin: 0;
	padding: 10px 12px;
	overflow-y: auto;
	border-left: 3px solid var(--ocean-light);
	border-radius: var(--radius-sm);
	background: var(--paper);
	font-size: 14px;
	white-space: pre-wrap;
	overflow-wrap: anywhere;
}

.reason-title {
	font-size: 13px;
	font-weight: 600;
	color: var(--ink-soft);
}

.reason-list {
	flex-wrap: wrap;
}

.reason-list .chip {
	border: none;
	font-family: inherit;
	cursor: pointer;
}

textarea {
	width: 100%;
	box-sizing: border-box;
	resize: vertical;
	padding: 10px 12px;
	border: 1px solid var(--mist);
	border-radius: var(--radius-sm);
	font-family: 'Inter', sans-serif;
	font-size: 14px;
	color: var(--ink);
}

.block-option {
	display: flex;
	align-items: center;
	gap: 10px;
	font-size: 14px;
	color: var(--ink);
}

.block-option input {
	width: 18px;
	height: 18px;
	accent-color: var(--ocean);
}
</style>
