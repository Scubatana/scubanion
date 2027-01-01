import { vi } from "vitest";

type Handler = (...values: unknown[]) => void;

export interface FakeMarker {
	position: [number, number];
	options: { radius: number; fillColor: string; color?: string };
	click: Handler;
	front: boolean;
	removed: boolean;
}

function point(x: number, y: number) {
	return { x, y, add: ([dx, dy]: [number, number]) => point(x + dx, y + dy), distanceTo: (other: { x: number; y: number }) => Math.hypot(x - other.x, y - other.y) };
}

export function leafletDouble() {
	const markers: FakeMarker[] = [];
	const tileHandlers = new Map<string, Handler>();
	const mapHandlers = new Map<string, Handler>();
	const map = {
		getBounds: () => ({ getWest: () => 7.1, getSouth: () => 43.6, getEast: () => 7.4, getNorth: () => 43.8 }),
		getCenter: () => ({ lat: 43.7, lng: 7.25 }),
		getZoom: () => 14,
		project: ([latitude, longitude]: [number, number]) => point(longitude * 1000, -latitude * 1000),
		unproject: ({ x, y }: { x: number; y: number }) => [-y / 1000, x / 1000],
		latLngToContainerPoint: ([latitude, longitude]: [number, number]) => point(longitude * 1000, -latitude * 1000),
		panInside: vi.fn(),
		flyTo: vi.fn(),
		zoomIn: vi.fn(),
		zoomOut: vi.fn(),
		remove: vi.fn(),
		on: (name: string, handler: Handler) => mapHandlers.set(name, handler)
	};
	const tiles = {
		on: (name: string, handler: Handler) => {
			tileHandlers.set(name, handler);

			return tiles;
		},
		addTo: () => tiles
	};
	const leaflet = {
		map: vi.fn(() => map),
		canvas: vi.fn((options: { tolerance: number }) => options),
		control: { attribution: () => ({ addTo: vi.fn() }) },
		tileLayer: vi.fn(() => tiles),
		circleMarker: (position: [number, number], options: FakeMarker["options"]) => {
			const state: FakeMarker = { position, options, click: () => undefined, front: false, removed: false };
			const marker = {
				on: (_name: string, handler: Handler) => {
					state.click = (containerPoint = point(position[1] * 1000, -position[0] * 1000)) => handler({ containerPoint });
				},
				setStyle: (next: FakeMarker["options"]) => {
					state.options = { ...state.options, ...next };
				},
				bringToFront: () => {
					state.front = true;
				},
				addTo: () => marker,
				remove: () => {
					state.removed = true;
				}
			};
			markers.push(state);

			return marker;
		}
	};

	return {
		leaflet,
		map,
		shownMarkers: () => markers.filter((marker) => !marker.removed),
		tile: (name: "tileload" | "tileerror") => tileHandlers.get(name)?.(),
		moveMap: () => mapHandlers.get("moveend")?.(),
		reset: () => {
			markers.length = 0;
			vi.clearAllMocks();
		}
	};
}
