<script setup lang="ts">
import { AMBITION_LABELS } from "~/utils/labels";
import type { Ambition } from "~/utils/types";

defineProps<{ modelValue: Ambition | null }>();

const emit = defineEmits<{ "update:modelValue": [value: Ambition] }>();

const ICONS: Record<Ambition, string> = {
	fitness: "💪",
	go_out: "🌳",
	meet_people: "🤝",
	explore: "🧭"
};

const CHOICES = (Object.entries(AMBITION_LABELS) as [Ambition, string][]).map(([value, label]) => ({ value, label, icon: ICONS[value] }));
</script>

<template>
	<div class="choice-list" role="radiogroup" aria-label="Ambition">
		<button
			v-for="choice in CHOICES"
			:key="choice.value"
			class="choice"
			:class="{ selected: modelValue === choice.value }"
			type="button"
			role="radio"
			:aria-checked="modelValue === choice.value"
			@click="emit('update:modelValue', choice.value)"
		>
			<span class="choice-icon" aria-hidden="true">{{ choice.icon }}</span>
			{{ choice.label }}
		</button>
	</div>
</template>
