export type PanelSnap = "collapsed" | "middle" | "open";

export type PanelStops = Record<PanelSnap, number>;

export interface PanelSpace {
	available: number;
	header: number;
	content: number | null;
	reserved: number;
}

export interface DragSample {
	y: number;
	time: number;
}

export const SNAPS: PanelSnap[] = ["collapsed", "middle", "open"];

const MIDDLE_RATIO = 0.45;
const MIN_LIST_HEIGHT = 96;
const FLICK_SPEED = 0.5;
const PROJECTION_MS = 150;
const VELOCITY_WINDOW_MS = 80;
const EDGE_RESISTANCE = 0.2;
const MIN_DURATION_MS = 180;
const MAX_DURATION_MS = 360;

export function panelStops({ available, header, content, reserved }: PanelSpace): PanelStops {
	const open = Math.max(header, available);
	const wanted = content === null
		? Math.max(header + MIN_LIST_HEIGHT, Math.min(open * MIDDLE_RATIO, open - reserved))
		: header + content;

	return { collapsed: header, middle: Math.min(open, wanted), open };
}

export function resistedHeight(height: number, stops: PanelStops): number {
	if (height > stops.open) {
		return stops.open + (height - stops.open) * EDGE_RESISTANCE;
	}

	if (height < stops.collapsed) {
		return stops.collapsed - (stops.collapsed - height) * EDGE_RESISTANCE;
	}

	return height;
}

export function upwardSpeed(samples: DragSample[]): number {
	const last = samples.at(-1);

	if (last === undefined) {
		return 0;
	}

	const first = samples.find((sample) => last.time - sample.time <= VELOCITY_WINDOW_MS) ?? last;
	const elapsed = last.time - first.time;

	return elapsed > 0 ? (first.y - last.y) / elapsed : 0;
}

export function nearestSnap(height: number, stops: PanelStops): PanelSnap {
	return SNAPS.reduce<PanelSnap>((best, snap) => (Math.abs(stops[snap] - height) < Math.abs(stops[best] - height) ? snap : best), "collapsed");
}

export function settleSnap(height: number, speed: number, stops: PanelStops): PanelSnap {
	if (speed >= FLICK_SPEED) {
		return SNAPS.find((snap) => stops[snap] > height) ?? "open";
	}

	if (speed <= -FLICK_SPEED) {
		return [...SNAPS].reverse().find((snap) => stops[snap] < height) ?? "collapsed";
	}

	return nearestSnap(height + speed * PROJECTION_MS, stops);
}

export function neighborSnap(snap: PanelSnap, step: 1 | -1): PanelSnap {
	return SNAPS[Math.min(SNAPS.length - 1, Math.max(0, SNAPS.indexOf(snap) + step))] ?? snap;
}

export function tappedSnap(snap: PanelSnap): PanelSnap {
	return snap === "open" ? "collapsed" : neighborSnap(snap, 1);
}

export function settleDuration(distance: number): number {
	return Math.round(Math.min(MAX_DURATION_MS, MIN_DURATION_MS + Math.abs(distance) * 0.4));
}

export function floatingOpacity(free: number, needed: number): number {
	return needed <= 0 ? 1 : Math.min(1, Math.max(0, (2 * free) / needed - 1));
}
