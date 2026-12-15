import { CapacitorBarcodeScanner, CapacitorBarcodeScannerCameraDirection, CapacitorBarcodeScannerTypeHint } from "@capacitor/barcode-scanner";
import { Capacitor } from "@capacitor/core";

export class QrScanError extends Error {}

export interface QrScanTexts {
	instructions: string;
	cameraError: string;
	noCameraError: string;
}

export const FRIEND_QR_TEXTS: QrScanTexts = {
	instructions: "Vise le QR code de ton ami",
	cameraError: "Impossible d'utiliser la caméra. Vérifie que Scubanion a le droit d'y accéder, ou saisis le code de ton ami.",
	noCameraError: "Aucune caméra trouvée sur cet appareil. Saisis plutôt le code de ton ami."
};

export const ENCOUNTER_QR_TEXTS: QrScanTexts = {
	instructions: "Vise le QR de rencontre de l'autre joueur",
	cameraError: "Impossible d'utiliser la caméra. Vérifie que Scubanion a le droit d'y accéder.",
	noCameraError: "Aucune caméra trouvée sur cet appareil : demande à l'autre joueur de scanner ton QR."
};

export async function scanQrCode(texts: QrScanTexts = FRIEND_QR_TEXTS): Promise<string | null> {
	if (!Capacitor.isNativePlatform()) {
		await ensureWebCamera(texts);
	}

	try {
		const result = await CapacitorBarcodeScanner.scanBarcode({
			hint: CapacitorBarcodeScannerTypeHint.QR_CODE,
			scanInstructions: texts.instructions,
			cameraDirection: CapacitorBarcodeScannerCameraDirection.BACK
		});
		const text = result.ScanResult?.trim() ?? "";

		return text === "" ? null : text;
	} catch (error) {
		if (isCancellation(error)) {
			return null;
		}

		throw new QrScanError(texts.cameraError);
	}
}

async function ensureWebCamera(texts: QrScanTexts): Promise<void> {
	if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
		throw new QrScanError(texts.noCameraError);
	}

	try {
		const stream = await navigator.mediaDevices.getUserMedia({ video: true });
		stream.getTracks().forEach((track) => track.stop());
	} catch (error) {
		const name = error instanceof Error ? error.name : "";
		throw new QrScanError(name === "NotFoundError" || name === "OverconstrainedError" ? texts.noCameraError : texts.cameraError);
	}
}

export function isCancellation(error: unknown): boolean {
	const message = error instanceof Error ? error.message : String(error ?? "");

	return /cancel/i.test(message);
}
