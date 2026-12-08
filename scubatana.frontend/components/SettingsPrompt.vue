<script setup lang="ts">
defineProps<{ title: string; text: string }>();

const emit = defineEmits<{ settings: []; later: [] }>();
</script>

<template>
	<div class="prompt-backdrop" role="alertdialog" aria-modal="true" aria-labelledby="settings-prompt-title">
		<div class="card stack-tight prompt-card">
			<span id="settings-prompt-title" class="section-title">{{ title }}</span>
			<p class="form-error">{{ text }}</p>
			<button class="btn btn-primary" type="button" @click="emit('settings')">Ouvrir les paramètres</button>
			<button class="btn btn-ghost" type="button" @click="emit('later')">Annuler</button>
		</div>
	</div>
</template>
