<script setup lang="ts">
import QRCode from "qrcode";
import { readableMessage } from "~/utils/apiError";
import { LOCATION_CONSENT_REQUIRED, meetErrorMessage, meetMessage } from "~/utils/encounters";
import { SETTINGS_PROMPTS } from "~/utils/permissions";
import { qrRefreshDelay } from "~/utils/friends";
import { ENCOUNTER_QR_TEXTS, QrScanError, scanQrCode } from "~/utils/qrScanner";

const emit = defineEmits<{
	close: [];
}>();

const { fetchQr, meet } = useEncounters();
const { consents, ensureLoaded } = useConsents();
const switches = useConsentSwitches();
const { blocked } = switches;
const position = usePosition();
const ready = ref(false);
const svg = ref("");
const qrError = ref("");
const loadingQr = ref(false);
const scanning = ref(false);
const result = ref("");
const error = ref("");
let timer: ReturnType<typeof setTimeout> | null = null;
let closed = false;

function clearTimer(): void {
	if (timer !== null) {
		clearTimeout(timer);
		timer = null;
	}
}

async function refreshQr(): Promise<void> {
	clearTimer();
	loadingQr.value = true;
	qrError.value = "";

	try {
		const issued = await fetchQr();
		svg.value = await QRCode.toString(issued.token, {
			type: "svg",
			margin: 1,
			errorCorrectionLevel: "M",
			color: { dark: "#1E3A42", light: "#FFFFFF" }
		});

		if (!closed) {
			timer = setTimeout(refreshQr, qrRefreshDelay(issued.expires_at));
		}
	} catch (caught) {
		svg.value = "";
		qrError.value = readableMessage(caught);
	} finally {
		loadingQr.value = false;
	}
}

async function shareMyPosition(): Promise<void> {
	if (position.status.value === "tracking") {
		await position.send();
	} else {
		await position.start(true);
	}
}

async function scanOther(): Promise<void> {
	if (scanning.value) {
		return;
	}

	scanning.value = true;
	result.value = "";
	error.value = "";

	try {
		const token = await scanQrCode(ENCOUNTER_QR_TEXTS);

		if (token !== null) {
			result.value = meetMessage(await meet(token));
		}
	} catch (caught) {
		error.value = caught instanceof QrScanError ? caught.message : meetErrorMessage(caught);
	} finally {
		scanning.value = false;
	}
}

async function allowLocation(): Promise<void> {
	await switches.toggle("location");

	if (consents.value.location) {
		void shareMyPosition();
		await refreshQr();
	}
}

function close(): void {
	emit("close");
}

useSheet(close);

onMounted(async () => {
	await switches.listen();
	await ensureLoaded();
	ready.value = true;

	if (!consents.value.location) {
		return;
	}

	void shareMyPosition();
	await refreshQr();
});

onBeforeUnmount(() => {
	closed = true;
	clearTimer();
});
</script>

<template>
	<Teleport to="body">
		<div class="sheet-backdrop" @click.self="close">
			<div class="card stack-tight sheet" role="dialog" aria-modal="true" aria-labelledby="meet-title">
				<span id="meet-title" class="section-title">Valider une rencontre</span>

				<template v-if="ready && !consents.location">
					<p class="gallery-note">{{ LOCATION_CONSENT_REQUIRED }}</p>
					<button class="btn btn-primary" type="button" :disabled="switches.busy.value" @click="allowLocation">Activer la position</button>
				</template>

				<template v-else-if="ready">
					<p class="gallery-note">Vous devez être l'un à côté de l'autre : fais scanner ton QR, ou scanne le sien.</p>

					<div class="qr-box" :class="{ faded: loadingQr && svg !== '' }">
						<div v-if="svg" class="qr-image" role="img" aria-label="Mon QR de rencontre, à faire scanner par l'autre joueur" v-html="svg"></div>
						<p v-else-if="loadingQr" class="gallery-note">Chargement…</p>
					</div>

					<template v-if="qrError">
						<p class="form-error">{{ qrError }}</p>
						<button class="btn btn-ghost" type="button" :disabled="loadingQr" @click="refreshQr">Réessayer</button>
					</template>

					<button class="btn btn-primary" type="button" :disabled="scanning" @click="scanOther">{{ scanning ? "Vérification…" : "Scanner le QR de l'autre" }}</button>
					<p v-if="result" class="card quest-notice">{{ result }}</p>
					<p v-if="error" class="form-error">{{ error }}</p>
				</template>

				<button class="btn btn-ghost" type="button" @click="close">Fermer</button>
			</div>
		</div>
		<SettingsPrompt v-if="blocked" :title="SETTINGS_PROMPTS[blocked].title" :text="SETTINGS_PROMPTS[blocked].text" @settings="switches.openSettings()" @later="switches.dismiss()" />
	</Teleport>
</template>

<style scoped>
.qr-box {
	align-self: center;
	width: min(72vw, 260px);
	aspect-ratio: 1;
	display: flex;
	align-items: center;
	justify-content: center;
	padding: 12px;
	border-radius: var(--radius-md);
	background: var(--white);
	box-shadow: 0 0 0 1px var(--mist);
	transition: opacity 0.2s;
}

.qr-box.faded {
	opacity: 0.5;
}

.qr-image {
	width: 100%;
	height: 100%;
}

.qr-image :deep(svg) {
	display: block;
	width: 100%;
	height: 100%;
}
</style>
