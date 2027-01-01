import { vi } from "vitest";

type Handler = (...values: unknown[]) => void;

export interface FakeMarker {
	position: [number, number];
	options: { radius: number; fillColor: string };
	click: Handler;
	removed: boolean;
}

export function leafletDouble() {
	const markers: FakeMarker[] = [];
	const tileHandlers = new Map<string, Handler>();
	const mapHandlers = new Map<string, Handler>();
	const map = {
		getBounds: () => ({ getWest: () => 7.1, getSouth: () => 43.6, getEast: () => 7.4, getNorth: () => 43.8 }),
		getCenter: () => ({ lat: 43.7, lng: 7.25 }),
		getZoom: () => 14,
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
		control: { attribution: () => ({ addTo: vi.fn() }) },
		tileLayer: vi.fn(() => tiles),
		circleMarker: (position: [number, number], options: FakeMarker["options"]) => {
			const state: FakeMarker = { position, options, click: () => undefined, removed: false };
			const marker = {
				on: (_name: string, handler: Handler) => {
					state.click = handler;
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
