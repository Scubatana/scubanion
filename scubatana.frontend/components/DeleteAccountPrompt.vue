<script setup lang="ts">
const props = defineProps<{ deleting: boolean; error: string }>();

const emit = defineEmits<{ confirm: []; cancel: [] }>();

const WAIT_MS = 5000;

const armed = ref(false);
let timer: ReturnType<typeof setTimeout> | null = null;

function cancel(): void {
	if (!props.deleting) {
		emit("cancel");
	}
}

useSheet(cancel);

onMounted(() => {
	timer = setTimeout(() => {
		armed.value = true;
	}, WAIT_MS);
});

onBeforeUnmount(() => {
	if (timer !== null) {
		clearTimeout(timer);
	}
});
</script>

<template>
	<Teleport to="body">
		<div class="sheet-backdrop" @click.self="cancel">
			<div class="card sheet delete-sheet" role="alertdialog" aria-modal="true" aria-labelledby="delete-account-title" aria-describedby="delete-account-text">
				<span class="delete-icon" aria-hidden="true">
					<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/></svg>
				</span>
				<h2 id="delete-account-title" class="delete-title">Supprimer ton compte ?</h2>
				<p id="delete-account-text" class="delete-text">Ton compagnon, tes pas, tes amis et tes souvenirs seront effacés pour de bon.</p>
				<p v-if="error" class="form-error">{{ error }}</p>
				<button class="btn delete-confirm" :class="{ armed }" type="button" :disabled="!armed || deleting" @click="emit('confirm')">
					<span class="delete-fill" aria-hidden="true"></span>
					<span class="delete-label">{{ deleting ? "Suppression…" : "Supprimer définitivement" }}</span>
				</button>
				<button class="delete-cancel" type="button" :disabled="deleting" @click="cancel">Annuler</button>
			</div>
		</div>
	</Teleport>
</template>

<style scoped>
.delete-sheet {
	display: flex;
	flex-direction: column;
	align-items: center;
	gap: 12px;
	padding: 28px 22px 18px;
	text-align: center;
	animation: rise 0.28s cubic-bezier(0.22, 1, 0.36, 1);
}

.delete-icon {
	display: flex;
	align-items: center;
	justify-content: center;
	width: 60px;
	height: 60px;
	border-radius: 50%;
	background: #FCE8DF;
	color: var(--coral-dark);
}

.delete-icon svg {
	width: 28px;
	height: 28px;
}

.delete-title {
	margin: 4px 0 0;
	font-size: 24px;
	line-height: 1.2;
	color: var(--ink);
}

.delete-text {
	margin: 0 0 8px;
	font-size: 15px;
	line-height: 1.5;
	color: var(--ink-soft);
}

.delete-confirm {
	position: relative;
	overflow: hidden;
	background: #F3C9B8;
	color: var(--white);
}

.delete-confirm.armed {
	background: var(--coral-dark);
}

.delete-fill {
	position: absolute;
	inset: 0;
	background: var(--coral-dark);
	transform-origin: left;
	animation: fill 5s linear forwards;
}

.delete-label {
	position: relative;
}

.delete-cancel {
	padding: 12px;
	border: none;
	background: none;
	font-family: inherit;
	font-size: 15px;
	font-weight: 600;
	color: var(--ink-soft);
}

@keyframes fill {
	from {
		transform: scaleX(0);
	}

	to {
		transform: scaleX(1);
	}
}

@keyframes rise {
	from {
		transform: translateY(40px);
		opacity: 0;
	}
}

@media (prefers-reduced-motion: reduce) {
	.delete-sheet {
		animation: none;
	}
}
</style>
