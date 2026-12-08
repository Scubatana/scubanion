<script setup lang="ts">
import { CODE_LENGTH, codeDigits } from "~/utils/onboarding";

const props = defineProps<{ modelValue: string; invalid?: boolean; disabled?: boolean }>();

const emit = defineEmits<{ "update:modelValue": [value: string]; complete: [value: string] }>();

const input = ref<HTMLInputElement | null>(null);
const focused = ref(false);

function onInput(event: Event): void {
	const value = codeDigits((event.target as HTMLInputElement).value);
	(event.target as HTMLInputElement).value = value;
	emit("update:modelValue", value);

	if (value.length === CODE_LENGTH) {
		emit("complete", value);
	}
}

function focus(): void {
	input.value?.focus();
}

defineExpose({ focus });
</script>

<template>
	<label class="code" :class="{ invalid, disabled }">
		<input
			ref="input"
			class="code-real"
			:value="props.modelValue"
			type="text"
			inputmode="numeric"
			autocomplete="one-time-code"
			:maxlength="CODE_LENGTH"
			aria-label="Code reçu par email"
			:disabled="disabled"
			@input="onInput"
			@focus="focused = true"
			@blur="focused = false"
		>
		<span
			v-for="index in CODE_LENGTH"
			:key="index"
			class="code-box"
			:class="{ filled: index <= modelValue.length, current: focused && index === Math.min(modelValue.length + 1, CODE_LENGTH) }"
			aria-hidden="true"
		>{{ modelValue[index - 1] ?? "" }}</span>
	</label>
</template>

<style scoped>
.code {
	position: relative;
	display: grid;
	grid-template-columns: repeat(6, 1fr);
	gap: 8px;
}

.code-real {
	position: absolute;
	inset: 0;
	width: 100%;
	height: 100%;
	opacity: 0;
	font-size: 16px;
	color: transparent;
	caret-color: transparent;
	border: none;
	background: none;
}

.code-box {
	display: flex;
	align-items: center;
	justify-content: center;
	aspect-ratio: 0.82;
	border: 2px solid var(--mist);
	border-radius: var(--radius-sm);
	background: var(--white);
	font-family: 'Baloo 2', sans-serif;
	font-size: 28px;
	font-weight: 700;
	color: var(--ocean-dark);
	transition: border-color 0.15s ease, transform 0.15s ease;
}

.code-box.filled {
	border-color: var(--ocean-light);
}

.code-box.current {
	border-color: var(--ocean);
	transform: translateY(-2px);
}

.code.invalid .code-box {
	border-color: var(--coral);
}

.code.disabled {
	opacity: 0.6;
}
</style>
