import type { Coordinates } from "./map";

export function walkingDirectionsUrl({ latitude, longitude }: Coordinates): string {
	const query = new URLSearchParams({ api: "1", destination: `${latitude},${longitude}`, travelmode: "walking" });

	return `https://www.google.com/maps/dir/?${query}`;
}
