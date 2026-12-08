<script setup lang="ts">
import type { DateParts } from "~/utils/onboarding";

const props = defineProps<{ modelValue: DateParts; invalid?: boolean }>();

const emit = defineEmits<{ "update:modelValue": [value: DateParts]; enter: [] }>();

const PARTS: { key: keyof DateParts; label: string; placeholder: string; length: number }[] = [
	{ key: "day", label: "Jour", placeholder: "JJ", length: 2 },
	{ key: "month", label: "Mois", placeholder: "MM", length: 2 },
	{ key: "year", label: "Année", placeholder: "AAAA", length: 4 }
];

const inputs = ref<HTMLInputElement[]>([]);

function onInput(position: number, event: Event): void {
	const part = PARTS[position];
	const value = (event.target as HTMLInputElement).value.replace(/\D/g, "").slice(0, part.length);
	(event.target as HTMLInputElement).value = value;
	emit("update:modelValue", { ...props.modelValue, [part.key]: value });

	if (value.length === part.length) {
		inputs.value[position + 1]?.focus();
	}
}

function onKeydown(position: number, event: KeyboardEvent): void {
	if (event.key === "Backspace" && props.modelValue[PARTS[position].key] === "" && position > 0) {
		inputs.value[position - 1]?.focus();
	}

	if (event.key === "Enter") {
		emit("enter");
	}
}

function focus(): void {
	inputs.value[0]?.focus();
}

defineExpose({ focus });
</script>

<template>
	<div class="date-parts">
		<input
			v-for="(part, position) in PARTS"
			:key="part.key"
			ref="inputs"
			class="big-input date-part"
			:class="{ invalid, year: part.key === 'year' }"
			:value="modelValue[part.key]"
			type="text"
			inputmode="numeric"
			:maxlength="part.length"
			:placeholder="part.placeholder"
			:aria-label="part.label"
			@input="onInput(position, $event)"
			@keydown="onKeydown(position, $event)"
		>
	</div>
</template>

<style scoped>
.date-parts {
	display: grid;
	grid-template-columns: 1fr 1fr 1.6fr;
	gap: 10px;
}

.date-part {
	min-width: 0;
	padding: 0 8px;
	text-align: center;
	font-size: 22px;
	letter-spacing: 1px;
}
</style>
