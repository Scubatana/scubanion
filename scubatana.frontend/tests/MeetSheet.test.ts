import { mockNuxtImport, mountSuspended } from "@nuxt/test-utils/runtime";
import { flushPromises } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import MeetSheet from "~/components/MeetSheet.vue";
import { LOCATION_CONSENT_REQUIRED } from "~/utils/encounters";

const { httpRequest, storage, startPosition, sendPosition, scanQrCode, access } = vi.hoisted(() => ({
	access: { value: "granted" },
	httpRequest: vi.fn(),
	storage: new Map<string, string>(),
	startPosition: vi.fn(),
	sendPosition: vi.fn(),
	scanQrCode: vi.fn()
}));

vi.mock("~/utils/http", () => ({ httpRequest }));

vi.mock("@capacitor/preferences", () => ({
	Preferences: {
		get: async ({ key }: { key: string }) => ({ value: storage.get(key) ?? null }),
		set: async ({ key, value }: { key: string; value: string }) => {
			storage.set(key, value);
		},
		remove: async ({ key }: { key: string }) => {
			storage.delete(key);
		}
	}
}));

vi.mock("~/utils/permissions", async (importOriginal) => ({
	...(await importOriginal<typeof import("~/utils/permissions")>()),
	sensorAccess: async () => access.value,
	openSensorSettings: async () => undefined
}));

vi.mock("@capacitor/app", () => ({
	App: { addListener: async () => ({ remove: async () => undefined }) }
}));

vi.mock("~/utils/qrScanner", async (importOriginal) => ({
	...(await importOriginal<typeof import("~/utils/qrScanner")>()),
	scanQrCode
}));

mockNuxtImport("usePosition", () => () => ({
	status: ref("idle"),
	start: startPosition,
	send: sendPosition,
	stop: vi.fn()
}));

let mounted: Awaited<ReturnType<typeof mountSuspended>> | null = null;

async function open(): Promise<Awaited<ReturnType<typeof mountSuspended>>> {
	mounted = await mountSuspended(MeetSheet);
	await flushPromises();

	return mounted;
}

function sheetText(): string {
	return document.body.textContent ?? "";
}

describe("MeetSheet", () => {
	beforeEach(async () => {
		httpRequest.mockReset().mockResolvedValue({ status: 200, data: { token: "jeton-qr", expires_at: new Date(Date.now() + 60000).toISOString() } });
		startPosition.mockReset();
		access.value = "granted";
		sendPosition.mockReset();
		scanQrCode.mockReset();
		storage.clear();
		clearNuxtState();
		await useSession().open("jeton-1", true, 7);
		usePlayer().player.value = {
			id: 7,
			email: "lea@example.com",
			pseudo: "Lea",
			birth_date: "2004-05-12",
			gender: null,
			ambition: "meet_people",
			profile_completed: true,
			stats: { total_steps: 0, quests_done: 0, friends_count: 0 }
		};
	});

	afterEach(() => {
		mounted?.unmount();
		mounted = null;
	});

	it("without the location consent, explains why and offers no QR and no scan", async () => {
		storage.set("consents.7", JSON.stringify({ steps: false, location: false }));

		await open();

		expect(sheetText()).toContain(LOCATION_CONSENT_REQUIRED);
		expect(sheetText()).not.toContain("Scanner le QR de l'autre");
		expect(httpRequest).not.toHaveBeenCalled();
		expect(startPosition).not.toHaveBeenCalled();
	});

	it("turns the position on from the sheet and shows the QR right away", async () => {
		storage.set("consents.7", JSON.stringify({ steps: false, location: false }));
		await open();

		(document.body.querySelector(".sheet .btn-primary") as HTMLButtonElement).click();
		await flushPromises();

		expect(JSON.parse(storage.get("consents.7") ?? "{}").location).toBe(true);
		expect(document.body.querySelector(".qr-image svg")).not.toBeNull();
	});

	it("offers the phone settings when the phone refuses the position", async () => {
		storage.set("consents.7", JSON.stringify({ steps: false, location: false }));
		access.value = "denied";
		await open();

		(document.body.querySelector(".sheet .btn-primary") as HTMLButtonElement).click();
		await flushPromises();

		expect(sheetText()).toContain("Localisation refusée");
		expect(sheetText()).toContain("Ouvrir les paramètres");
		expect(JSON.parse(storage.get("consents.7") ?? "{}").location).toBe(false);
	});

	it("sends my position as soon as it opens and shows my encounter QR", async () => {
		storage.set("consents.7", JSON.stringify({ steps: false, location: true }));

		await open();

		expect(startPosition).toHaveBeenCalledWith(true);
		expect(httpRequest.mock.calls[0][1]).toMatch(/\/api\/me\/encounters\/qr$/);
		expect(document.body.querySelector(".qr-image svg")).not.toBeNull();
		expect(sheetText()).toContain("Scanner le QR de l'autre");
	});

	describe("once the position is allowed", () => {
		const meeting = { player: { pseudo: "Yanis" }, met_at: "2026-12-31T10:00:00+01:00", new: true, reward_xp: 50, companion: null };
		const button = (text: string) => [...document.body.querySelectorAll<HTMLButtonElement>(".sheet button")].find((entry) => entry.textContent?.includes(text));

		const scan = async () => {
			button("Scanner le QR de l'autre")?.click();
			await flushPromises();
		};

		const answerMeeting = (status: number, data: unknown) => {
			httpRequest.mockImplementation(async (method: string) => (method === "POST" ? { status, data } : { status: 200, data: { token: "jeton-qr", expires_at: new Date(Date.now() + 60000).toISOString() } }));
		};

		beforeEach(() => {
			storage.set("consents.7", JSON.stringify({ steps: false, location: true }));
		});

		it("validates the meeting with the scanned QR", async () => {
			scanQrCode.mockResolvedValue("jeton-autre");
			answerMeeting(200, meeting);
			await open();

			await scan();

			expect(httpRequest.mock.calls.find(([method]) => method === "POST")?.[3]).toMatchObject({ token: "jeton-autre" });
			expect(sheetText()).toContain("Rencontre avec Yanis validée ! +50 XP");
		});

		it("sends nothing when the player closes the scanner", async () => {
			scanQrCode.mockResolvedValue(null);
			await open();

			await scan();

			expect(httpRequest.mock.calls.some(([method]) => method === "POST")).toBe(false);
			expect(document.body.querySelector(".sheet .form-error")).toBeNull();
		});

		it("explains why the camera could not scan", async () => {
			const { QrScanError } = await import("~/utils/qrScanner");
			scanQrCode.mockRejectedValue(new QrScanError("Autorise la caméra."));
			await open();

			await scan();

			expect(document.body.querySelector(".sheet .form-error")?.textContent).toBe("Autorise la caméra.");
		});

		it("shows the reason when the server refuses the meeting", async () => {
			scanQrCode.mockResolvedValue("jeton-autre");
			answerMeeting(422, { message: "Refusé", errors: { position: ["Vous êtes trop loin."] } });
			await open();

			await scan();

			expect(document.body.querySelector(".sheet .form-error")?.textContent).toBe("Vous êtes trop loin.");
		});

		it("offers to load the QR again after a failure", async () => {
			httpRequest.mockResolvedValue({ status: 503, data: {} });
			await open();

			expect(document.body.querySelector(".qr-image")).toBeNull();

			answerMeeting(200, meeting);
			button("Réessayer")?.click();
			await flushPromises();

			expect(document.body.querySelector(".qr-image svg")).not.toBeNull();
			expect(document.body.querySelector(".sheet .form-error")).toBeNull();
		});

		it("closes with its button and with a tap outside", async () => {
			const sheet = await open();

			button("Fermer")?.click();
			(document.body.querySelector(".sheet-backdrop") as HTMLElement).click();

			expect(sheet.emitted("close")).toHaveLength(2);
		});
	});
});
