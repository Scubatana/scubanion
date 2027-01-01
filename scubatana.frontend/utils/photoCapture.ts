import { Capacitor, registerPlugin } from "@capacitor/core";

interface PhotoCapturePlugin {
	isAvailable(): Promise<{ available: boolean }>;
}

const PhotoCapture = registerPlugin<PhotoCapturePlugin>("PhotoCapture");

export const NO_CAMERA = "Aucun appareil photo trouvé sur ce téléphone : cette étape demande une photo prise sur place.";

export async function photoCaptureAvailable(): Promise<boolean> {
	return !Capacitor.isNativePlatform() || (await PhotoCapture.isAvailable()).available;
}
