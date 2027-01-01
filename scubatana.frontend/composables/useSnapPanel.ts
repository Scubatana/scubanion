import type { Ref } from "vue";
import { SNAPS, floatingOpacity, neighborSnap, panelStops, resistedHeight, settleDuration, settleSnap, tappedSnap, upwardSpeed, type DragSample, type PanelSnap, type PanelStops } from "~/utils/snapPanel";

export interface SnapPanelElements {
	layer: Ref<HTMLElement | null>;
	panel: Ref<HTMLElement | null>;
	header: Ref<HTMLElement | null>;
	body: Ref<HTMLElement | null>;
	content: Ref<HTMLElement | null>;
	floating: Ref<HTMLElement | null>;
	above: Ref<HTMLElement | null>;
	below: Ref<HTMLElement | null>;
}

export interface PanelInsets {
	top: number;
	bottom: number;
}

const DRAG_SLOP = 6;
const TOP_GAP = 10;
const EASING = "cubic-bezier(0.22, 1, 0.36, 1)";

export function useSnapPanel(elements: SnapPanelElements, snap: Ref<PanelSnap>, fit: Ref<boolean>, subject: Ref<string>) {
	const stops = ref<PanelStops>({ collapsed: 0, middle: 0, open: 0 });
	const bottom = ref(0);
	const scrolled = ref(false);
	let topInset = 0;
	let pointer: number | null = null;
	let dragging = false;
	let caught = false;
	let ignoreClick = false;
	let startX = 0;
	let startY = 0;
	let startHeight = 0;
	let height = 0;
	let samples: DragSample[] = [];
	let frame: number | null = null;
	let observer: ResizeObserver | null = null;

	function paint(duration = 0): void {
		const panel = elements.panel.value;
		const floating = elements.floating.value;

		if (panel === null) {
			return;
		}

		panel.style.transition = duration > 0 ? `transform ${duration}ms ${EASING}` : "none";
		panel.style.transform = `translate3d(0, ${stops.value.open - height}px, 0)`;

		if (floating !== null) {
			const opacity = floatingOpacity(stops.value.open - height, floating.offsetHeight);
			floating.style.transition = duration > 0 ? `opacity ${duration}ms linear` : "none";
			floating.style.opacity = String(opacity);
			floating.style.pointerEvents = opacity < 0.5 ? "none" : "";
		}
	}

	function cancelFrame(): void {
		if (frame !== null) {
			cancelAnimationFrame(frame);
			frame = null;
		}
	}

	function settle(animated = true): void {
		cancelFrame();
		const target = stops.value[snap.value];
		const still = !animated || target === height || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
		const duration = still ? 0 : settleDuration(target - height);
		height = target;
		paint(duration);
	}

	function snapTo(next: PanelSnap): void {
		snap.value = next;

		if (!dragging) {
			settle();
		}
	}

	function measure(): void {
		const frameBox = elements.layer.value?.offsetParent?.getBoundingClientRect() ?? elements.layer.value?.parentElement?.getBoundingClientRect();

		if (frameBox === undefined) {
			return;
		}

		const viewport = window.visualViewport;
		const keyboardTop = viewport ? viewport.offsetTop + viewport.height : frameBox.bottom;
		const floor = Math.min(frameBox.bottom, keyboardTop, elements.below.value?.getBoundingClientRect().top ?? frameBox.bottom);
		const ceiling = (elements.above.value?.getBoundingClientRect().bottom ?? frameBox.top) + TOP_GAP;
		const previous = stops.value;
		const previousBottom = bottom.value;
		const next = panelStops({
			available: floor - ceiling,
			header: elements.header.value?.offsetHeight ?? 0,
			content: fit.value ? elements.content.value?.offsetHeight ?? 0 : null,
			reserved: elements.floating.value?.offsetHeight ?? 0
		});
		topInset = ceiling - frameBox.top;
		bottom.value = frameBox.bottom - floor;

		if (previousBottom === bottom.value && SNAPS.every((name) => previous[name] === next[name])) {
			return;
		}

		stops.value = next;

		if (previous.open !== next.open || previousBottom !== bottom.value) {
			settle(false);
		} else if (!dragging && height !== next[snap.value]) {
			settle();
		}
	}

	function visibleHeight(): number {
		const panel = elements.panel.value;
		const layer = elements.layer.value;

		return panel === null || layer === null ? height : layer.getBoundingClientRect().bottom - panel.getBoundingClientRect().top;
	}

	function ownsGesture(target: Element): boolean {
		if (elements.floating.value?.contains(target) || target.closest("input, textarea, select") !== null) {
			return false;
		}

		return elements.header.value?.contains(target) === true || snap.value !== "open" || (elements.body.value?.scrollTop ?? 0) <= 0;
	}

	function onPointerDown(event: PointerEvent): void {
		if (dragging || !event.isPrimary) {
			return;
		}

		ignoreClick = false;
		pointer = null;

		if (event.button !== 0 || !ownsGesture(event.target as Element)) {
			return;
		}

		const current = visibleHeight();
		caught = Math.abs(current - height) > 1;
		ignoreClick = caught;
		pointer = event.pointerId;
		startX = event.clientX;
		startY = event.clientY;
		startHeight = current;
		samples = [{ y: event.clientY, time: event.timeStamp }];

		if (caught) {
			height = current;
			paint();
		}
	}

	function begin(event: PointerEvent): void {
		const climb = startY - event.clientY;
		const sideways = Math.abs(event.clientX - startX) > Math.abs(climb);
		const scrolls = snap.value === "open" && climb > 0 && elements.body.value?.contains(event.target as Element) === true;

		if (sideways || scrolls) {
			release();
			return;
		}

		dragging = true;
		ignoreClick = true;
		startY -= Math.sign(climb) * DRAG_SLOP;
		elements.panel.value?.setPointerCapture(event.pointerId);
	}

	function onPointerMove(event: PointerEvent): void {
		if (event.pointerId !== pointer) {
			return;
		}

		samples.push({ y: event.clientY, time: event.timeStamp });

		if (samples.length > 20) {
			samples.shift();
		}

		if (!dragging) {
			if (Math.hypot(event.clientX - startX, event.clientY - startY) < DRAG_SLOP) {
				return;
			}

			begin(event);
		}

		if (!dragging) {
			return;
		}

		height = resistedHeight(startHeight + startY - event.clientY, stops.value);
		frame ??= requestAnimationFrame(() => {
			frame = null;
			paint();
		});
	}

	function release(): void {
		pointer = null;
		dragging = false;

		if (caught) {
			caught = false;
			snap.value = settleSnap(height, 0, stops.value);
			settle();
		}
	}

	function onPointerEnd(event: PointerEvent): void {
		if (event.pointerId !== pointer) {
			return;
		}

		if (!dragging) {
			release();
			return;
		}

		const y = event.type === "pointerup" ? event.clientY : samples.at(-1)?.y ?? startY;
		samples.push({ y, time: event.timeStamp });
		height = resistedHeight(startHeight + startY - y, stops.value);
		pointer = null;
		dragging = false;
		caught = false;
		snap.value = settleSnap(height, upwardSpeed(samples), stops.value);
		settle();
	}

	function onClickCapture(event: MouseEvent): void {
		if (ignoreClick && event.detail !== 0) {
			event.preventDefault();
			event.stopPropagation();
		}

		ignoreClick = false;
	}

	function onScroll(): void {
		scrolled.value = (elements.body.value?.scrollTop ?? 0) > 0;
	}

	function insets(): PanelInsets {
		measure();

		return { top: topInset, bottom: bottom.value + stops.value[snap.value] };
	}

	watch(snap, () => {
		if (!dragging && height !== stops.value[snap.value]) {
			settle();
		}
	}, { flush: "post" });
	watch([fit, subject], () => {
		elements.body.value?.scrollTo({ top: 0 });
		measure();
	}, { flush: "post" });
	watch([elements.above, elements.below], (current, previous) => {
		previous.forEach((element) => element && observer?.unobserve(element));
		current.forEach((element) => element && observer?.observe(element));
		measure();
	}, { flush: "post" });

	onMounted(() => {
		observer = new ResizeObserver(measure);
		[elements.layer, elements.header, elements.content, elements.floating, elements.above, elements.below].forEach(({ value }) => value && observer?.observe(value));
		elements.body.value?.addEventListener("scroll", onScroll, { passive: true });
		const panel = elements.panel.value;
		panel?.addEventListener("pointerdown", onPointerDown);
		panel?.addEventListener("pointermove", onPointerMove);
		panel?.addEventListener("pointerup", onPointerEnd);
		panel?.addEventListener("pointercancel", onPointerEnd);
		panel?.addEventListener("click", onClickCapture, { capture: true });
		window.addEventListener("resize", measure);
		window.visualViewport?.addEventListener("resize", measure);
		measure();
	});

	onBeforeUnmount(() => {
		cancelFrame();
		observer?.disconnect();
		window.removeEventListener("resize", measure);
		window.visualViewport?.removeEventListener("resize", measure);
	});

	return {
		stops,
		bottom,
		scrolled,
		insets,
		snapTo,
		tap: () => snapTo(tappedSnap(snap.value)),
		step: (direction: 1 | -1) => snapTo(neighborSnap(snap.value, direction))
	};
}
