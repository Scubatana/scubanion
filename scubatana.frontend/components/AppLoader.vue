<script setup lang="ts">
withDefaults(defineProps<{ label?: string }>(), { label: "Chargement…" });
</script>

<template>
	<div class="loader" role="status">
		<span class="loader-pet" aria-hidden="true">
			<img src="/img/logo.png" alt="">
			<span class="loader-shadow"></span>
		</span>
		<span class="loader-label">{{ label }}</span>
	</div>
</template>

<style scoped>
.loader {
	display: flex;
	flex-direction: column;
	align-items: center;
	gap: 12px;
	margin: auto;
	padding: 16px;
	text-align: center;
	animation: loader-appear 0.25s ease-out 0.3s both;
}

.loader-pet {
	display: flex;
	flex-direction: column;
	align-items: center;
}

.loader-pet img {
	width: 88px;
	height: 88px;
	object-fit: contain;
	animation: loader-hop 1.1s ease-in-out infinite;
}

.loader-shadow {
	width: 52px;
	height: 8px;
	margin-top: 6px;
	border-radius: 50%;
	background: rgba(30, 58, 66, 0.18);
	animation: loader-shadow 1.1s ease-in-out infinite;
}

.loader-label {
	font-size: 14px;
	font-weight: 600;
	color: var(--ocean-dark);
}

@keyframes loader-appear {
	from {
		opacity: 0;
	}
}

@keyframes loader-hop {
	0%, 100% {
		transform: translateY(0);
	}

	50% {
		transform: translateY(-12px);
	}
}

@keyframes loader-shadow {
	0%, 100% {
		opacity: 1;
		transform: scaleX(1);
	}

	50% {
		opacity: 0.5;
		transform: scaleX(0.72);
	}
}

@media (prefers-reduced-motion: reduce) {
	.loader-pet img,
	.loader-shadow {
		animation: none;
	}
}
</style>
