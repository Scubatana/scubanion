import { mockNuxtImport, mountSuspended } from "@nuxt/test-utils/runtime";
import { flushPromises } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import MeetSheet from "~/components/MeetSheet.vue";
import { LOCATION_CONSENT_REQUIRED } from "~/utils/encounters";

const { httpRequest, storage, startPosition, sendPosition, scanQrCode } = vi.hoisted(() => ({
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

vi.mock("~/utils/qrScanner", async (importOriginal) => ({
	...(await importOriginal<typeof import("~/utils/qrScanner")>()),
	scanQrCode
}));

mockNuxtImport("usePosition", () => () => ({
	status: ref("idle"),
	showPrompt: computed(() => false),
	start: startPosition,
	send: sendPosition,
	dismissPrompt: vi.fn(),
	openSettings: vi.fn()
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

	it("sends my position as soon as it opens and shows my encounter QR", async () => {
		storage.set("consents.7", JSON.stringify({ steps: false, location: true }));

		await open();

		expect(startPosition).toHaveBeenCalledWith(true);
		expect(httpRequest.mock.calls[0][1]).toMatch(/\/api\/me\/encounters\/qr$/);
		expect(document.body.querySelector(".qr-image svg")).not.toBeNull();
		expect(sheetText()).toContain("Scanner le QR de l'autre");
	});
});
