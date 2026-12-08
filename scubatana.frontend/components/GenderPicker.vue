<script setup lang="ts">
import { GENDER_LABELS } from "~/utils/labels";
import type { Gender } from "~/utils/types";

defineProps<{ modelValue: Gender | "" | null }>();

const emit = defineEmits<{ "update:modelValue": [value: Gender | ""] }>();

const CHOICES: { value: Gender | ""; label: string }[] = [
	...(Object.entries(GENDER_LABELS) as [Gender, string][]).map(([value, label]) => ({ value, label })),
	{ value: "", label: "Je préfère ne pas le dire" }
];
</script>

<template>
	<div class="choice-chips" role="radiogroup" aria-label="Sexe">
		<button
			v-for="choice in CHOICES"
			:key="choice.value"
			class="choice"
			:class="{ selected: modelValue === choice.value }"
			type="button"
			role="radio"
			:aria-checked="modelValue === choice.value"
			@click="emit('update:modelValue', choice.value)"
		>{{ choice.label }}</button>
	</div>
</template>
