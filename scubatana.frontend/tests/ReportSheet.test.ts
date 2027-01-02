import { mountSuspended } from "@nuxt/test-utils/runtime";
import { flushPromises } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ReportSheet from "~/components/ReportSheet.vue";

const { httpRequest } = vi.hoisted(() => ({ httpRequest: vi.fn() }));

vi.mock("~/utils/http", () => ({ httpRequest }));

vi.mock("@capacitor/preferences", () => ({
	Preferences: { get: async () => ({ value: null }), set: async () => undefined, remove: async () => undefined }
}));

let mounted: Awaited<ReturnType<typeof mountSuspended>> | null = null;

async function open(message?: { id: number; body: string }) {
	mounted = await mountSuspended(ReportSheet, { props: { playerId: 7, pseudo: "Noe", message } });
	await flushPromises();

	return mounted;
}

function choose(label: string): void {
	[...document.querySelectorAll<HTMLButtonElement>("[role=radio]")].find((option) => option.textContent?.trim() === label)?.click();
}

async function send(): Promise<void> {
	document.querySelector("form")?.dispatchEvent(new Event("submit", { cancelable: true }));
	await flushPromises();
}

describe("ReportSheet", () => {
	beforeEach(() => {
		httpRequest.mockReset().mockImplementation(async (_method: string, url: string) => url.endsWith("/me/reports")
			? { status: 201, data: { message: "Signalement envoyé." } }
			: { status: 200, data: { blocked: [] } });
	});

	afterEach(() => {
		mounted?.unmount();
		mounted = null;
	});

	it("names the group of reasons with its visible title", async () => {
		await open();

		const group = document.querySelector("[role=radiogroup]");

		expect(document.getElementById(group?.getAttribute("aria-labelledby") ?? "")?.textContent).toBe("Motif");
	});

	it("links every label to a field", async () => {
		await open();

		for (const label of document.querySelectorAll("label")) {
			expect(label.control).not.toBeNull();
		}
	});

	it("sends nothing until a reason is chosen", async () => {
		await open();
		await send();

		expect(httpRequest).not.toHaveBeenCalled();
	});

	it("reports the quoted message then blocks the player", async () => {
		const sheet = await open({ id: 12, body: "Message déplacé" });
		choose("Comportement gênant");
		await send();

		expect(document.body.textContent).toContain("Message déplacé");
		expect(httpRequest.mock.calls[0][3]).toEqual({ player_id: 7, reason: "behavior", message_id: 12 });
		expect(httpRequest.mock.calls[1][3]).toEqual({ player_id: 7 });
		expect(sheet.emitted("done")).toEqual([[{ message: "Signalement envoyé.", blocked: true }]]);
	});

	it("only reports when blocking is unticked", async () => {
		const sheet = await open();
		document.querySelector<HTMLInputElement>("input[type=checkbox]")?.click();
		choose("Autre");
		await send();

		expect(httpRequest).toHaveBeenCalledTimes(1);
		expect(sheet.emitted("done")).toEqual([[{ message: "Signalement envoyé.", blocked: false }]]);
	});

	it("does not report twice when only the block failed", async () => {
		httpRequest
			.mockResolvedValueOnce({ status: 201, data: { message: "Signalement envoyé." } })
			.mockResolvedValueOnce({ status: 503, data: {} });
		const sheet = await open();
		choose("Autre");
		await send();
		expect(document.querySelector(".form-error")?.textContent).toBe("Ton signalement est envoyé, mais le blocage a échoué. Réessaie.");
		expect(document.querySelector("button[type=submit]")?.textContent?.trim()).toBe("Réessayer le blocage");
		expect(document.querySelector<HTMLTextAreaElement>("textarea")?.disabled).toBe(true);
		expect([...document.querySelectorAll<HTMLButtonElement>("[role=radio]")].every((option) => option.disabled)).toBe(true);

		await send();

		expect(httpRequest.mock.calls.filter(([, url]) => String(url).endsWith("/me/reports"))).toHaveLength(1);
		expect(sheet.emitted("done")).toEqual([[{ message: "Signalement envoyé.", blocked: true }]]);
	});

	it("shows why the report was refused and stays open", async () => {
		httpRequest.mockResolvedValue({ status: 422, data: { errors: { player_id: ["Ce joueur n'existe plus."] } } });
		const sheet = await open();
		choose("Autre");
		await send();

		expect(document.querySelector(".form-error")?.textContent).toBe("Ce joueur n'existe plus.");
		expect(sheet.emitted("done")).toBeUndefined();
	});
});
