<script setup lang="ts">
defineProps<{
	bubble: string;
	progress?: number | null;
	canGoBack?: boolean;
}>();

const emit = defineEmits<{ back: [] }>();
</script>

<template>
	<div class="page onboarding">
		<div class="onboarding-top">
			<button v-if="canGoBack" class="avatar-btn" type="button" aria-label="Étape précédente" @click="emit('back')">
				<svg viewBox="0 0 24 24" fill="none" stroke-width="1.8"><path d="M15 5l-7 7 7 7"/></svg>
			</button>
			<div v-if="progress !== undefined && progress !== null" class="onboarding-progress" role="progressbar" :aria-valuenow="Math.round(progress * 100)" aria-valuemin="0" aria-valuemax="100">
				<span :style="{ width: `${Math.max(6, progress * 100)}%` }"></span>
			</div>
		</div>
		<div class="onboarding-pet">
			<Transition name="bubble" mode="out-in">
				<p :key="bubble" class="bubble onboarding-bubble">{{ bubble }}</p>
			</Transition>
			<img class="onboarding-mascot" src="/img/logo.png" alt="Scubanion">
		</div>
		<div class="onboarding-body">
			<slot />
		</div>
	</div>
</template>

<style scoped>
.onboarding {
	min-height: 100vh;
	min-height: 100dvh;
}

.onboarding-top {
	display: flex;
	align-items: center;
	gap: 14px;
	min-height: 44px;
	padding: calc(max(env(safe-area-inset-top, 0px), 12px) + 8px) 22px 0;
}

.onboarding-progress {
	flex: 1;
	height: 8px;
	border-radius: 999px;
	background: var(--mist);
	overflow: hidden;
}

.onboarding-progress span {
	display: block;
	height: 100%;
	border-radius: inherit;
	background: var(--ocean);
	transition: width 0.45s cubic-bezier(0.22, 1, 0.36, 1);
}

.onboarding-pet {
	display: flex;
	flex-direction: column;
	align-items: center;
	gap: 10px;
	padding: 18px 22px 8px;
}

.onboarding-bubble {
	margin: 0;
	max-width: 300px;
	font-size: 16px;
	line-height: 1.4;
	text-align: center;
}

.onboarding-mascot {
	width: 118px;
	filter: drop-shadow(0 16px 18px rgba(30, 58, 66, 0.25));
	animation: float 3.2s ease-in-out infinite;
}

.onboarding-body {
	display: flex;
	flex-direction: column;
	gap: 14px;
	padding: 10px 22px 32px;
}

.bubble-enter-active,
.bubble-leave-active {
	transition: opacity 0.2s ease, transform 0.2s ease;
}

.bubble-enter-from {
	opacity: 0;
	transform: translateY(6px) scale(0.96);
}

.bubble-leave-to {
	opacity: 0;
	transform: translateY(-4px);
}

@keyframes float {
	0%, 100% {
		transform: translateY(0);
	}

	50% {
		transform: translateY(-8px);
	}
}

@media (prefers-reduced-motion: reduce) {
	.onboarding-mascot {
		animation: none;
	}

	.bubble-enter-active,
	.bubble-leave-active,
	.onboarding-progress span {
		transition: none;
	}
}
</style>
