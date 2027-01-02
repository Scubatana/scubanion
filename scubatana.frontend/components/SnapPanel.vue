<script setup lang="ts">
import type { PanelSnap } from "~/utils/snapPanel";

const props = withDefaults(defineProps<{
	title: string;
	subtitle?: string;
	fit?: boolean;
	above?: HTMLElement | null;
	below?: HTMLElement | null;
}>(), { subtitle: "", fit: false, above: null, below: null });
const model = defineModel<PanelSnap>("snap", { default: "collapsed" });
const snap = ref(model.value);

const bodyId = useId();
const layer = ref<HTMLElement | null>(null);
const panel = ref<HTMLElement | null>(null);
const header = ref<HTMLElement | null>(null);
const body = ref<HTMLElement | null>(null);
const content = ref<HTMLElement | null>(null);
const floating = ref<HTMLElement | null>(null);

const { stops, bottom, scrolled, insets, tap, step } = useSnapPanel(
	{ layer, panel, header, body, content, floating, above: toRef(props, "above"), below: toRef(props, "below") },
	snap,
	toRef(props, "fit"),
	toRef(props, "title")
);

watch(model, (next) => {
	snap.value = next;
});
watch(snap, (next) => {
	model.value = next;
}, { flush: "sync" });

defineExpose({ insets });
</script>

<template>
	<div ref="layer" class="panel-layer" :style="{ bottom: `${bottom}px` }">
		<section ref="panel" class="panel" :class="[snap, { scrolled }]" :aria-label="title" :style="{ height: `${stops.open}px` }">
			<div ref="floating" class="panel-floating"><slot name="floating" /></div>
			<div ref="header" class="panel-header">
				<button
					class="panel-handle"
					type="button"
					:aria-expanded="snap !== 'collapsed'"
					:aria-controls="bodyId"
					@click="tap"
					@keydown.up.prevent="step(1)"
					@keydown.down.prevent="step(-1)"
				>
					<span class="panel-grabber"></span>
					<span class="panel-title">{{ title }}</span>
					<span v-if="subtitle" class="eyebrow panel-subtitle">{{ subtitle }}</span>
				</button>
				<slot name="action" />
			</div>
			<div :id="bodyId" ref="body" class="panel-body" :inert="snap === 'collapsed' || undefined" :style="{ paddingBottom: `${stops.open - stops[snap]}px` }">
				<div ref="content" class="panel-content"><slot /></div>
			</div>
		</section>
	</div>
</template>

<style scoped>
.panel-layer {
	position: absolute;
	top: 0;
	left: 0;
	right: 0;
	z-index: 600;
	overflow: hidden;
	pointer-events: none;
}

.panel {
	position: absolute;
	left: 0;
	right: 0;
	bottom: 0;
	display: flex;
	flex-direction: column;
	border-radius: var(--radius-lg) var(--radius-lg) 0 0;
	background: var(--white);
	box-shadow: 0 -10px 30px -18px rgba(30, 58, 66, 0.45);
	pointer-events: auto;
	will-change: transform;
}

.panel::after {
	content: "";
	position: absolute;
	top: 100%;
	left: 0;
	right: 0;
	height: 200px;
	background: var(--white);
}

.panel-floating {
	position: absolute;
	right: 14px;
	bottom: 100%;
	padding-bottom: 14px;
}

.panel-header {
	position: relative;
	display: flex;
	align-items: center;
	flex: none;
	touch-action: none;
}

.panel-handle {
	display: flex;
	flex: 1;
	flex-direction: column;
	min-width: 0;
	min-height: 60px;
	padding: 24px 18px 12px;
	border: none;
	background: none;
	font-family: inherit;
	text-align: left;
	touch-action: none;
	user-select: none;
}

.panel-grabber {
	position: absolute;
	top: 10px;
	left: 50%;
	width: 40px;
	height: 5px;
	margin-left: -20px;
	border-radius: 999px;
	background: #B9CDD2;
}

.panel-title {
	overflow: hidden;
	max-width: 100%;
	font-family: 'Baloo 2', sans-serif;
	font-size: 16px;
	font-weight: 600;
	line-height: 1.4;
	color: var(--ocean-dark);
	white-space: nowrap;
	text-overflow: ellipsis;
}

.panel-body {
	flex: 1;
	min-height: 0;
	overflow-y: auto;
	overscroll-behavior: contain;
	touch-action: none;
}

.panel.open .panel-body {
	touch-action: pan-down;
}

.panel.open.scrolled .panel-body {
	touch-action: pan-y;
}

.panel-content {
	padding: 2px 18px 16px;
}
</style>
