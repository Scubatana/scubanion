import { mockNuxtImport, mountSuspended } from "@nuxt/test-utils/runtime";
import { enableAutoUnmount, flushPromises } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import VerificationPage from "~/pages/verification.vue";

const { httpRequest, navigateTo, storage } = vi.hoisted(() => ({ httpRequest: vi.fn(), navigateTo: vi.fn(), storage: new Map<string, string>() }));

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

mockNuxtImport("navigateTo", () => navigateTo);

enableAutoUnmount(afterEach);

const player = { id: 7, email: "lea@example.com", pseudo: "Lea", birth_date: "2004-05-12", gender: null, ambition: "go_out", profile_completed: true, stats: { total_steps: 0, quests_done: 0, friends_count: 0 } };

function refusal(field: string): { status: number; data: unknown } {
	return { status: 422, data: { message: "Refusé", errors: { [field]: ["Refusé"] } } };
}

describe("page verification", () => {
	beforeEach(() => {
		clearNuxtState();
		httpRequest.mockReset();
		navigateTo.mockReset();
		storage.clear();
		useAuth().pendingEmail.value = "lea@example.com";
	});

	const mountPage = () => mountSuspended(VerificationPage, { attachTo: document.body });

	const typeCode = async (page: Awaited<ReturnType<typeof mountPage>>, code: string) => {
		await page.get("input[aria-label='Code reçu par email']").setValue(code);
		await flushPromises();
	};

	it("goes back to the login when no email is waiting for a code", async () => {
		useAuth().pendingEmail.value = null;

		await mountPage();

		expect(navigateTo).toHaveBeenCalledWith("/login", { replace: true });
	});

	it("says where the code was sent and waits for the six digits", async () => {
		const page = await mountPage();

		expect(page.text()).toContain("Je t'ai envoyé un code à lea@example.com");

		await typeCode(page, "12345");

		expect(httpRequest).not.toHaveBeenCalled();
	});

	it("opens the session as soon as the last digit is typed", async () => {
		httpRequest.mockResolvedValue({ status: 200, data: { token: "jeton-1", player } });
		const page = await mountPage();

		await typeCode(page, "084673");

		expect(httpRequest).toHaveBeenCalledOnce();
		expect(httpRequest.mock.calls[0][3]).toEqual({ email: "lea@example.com", code: "084673", terms_accepted: false });
		expect(navigateTo).toHaveBeenCalledWith("/", { replace: true });
		expect(useSession().token.value).toBe("jeton-1");
	});

	it("empties a wrong code and puts the cursor back in the field", async () => {
		httpRequest.mockResolvedValue(refusal("code"));
		const page = await mountPage();

		await typeCode(page, "111111");

		const field = page.get("input[aria-label='Code reçu par email']").element as HTMLInputElement;
		expect(page.get(".field-error").text()).toBe("Ce code est incorrect ou expiré.");
		expect(field.value).toBe("");
		expect(document.activeElement).toBe(field);
	});

	it("creates a new account only once the terms are accepted", async () => {
		httpRequest.mockResolvedValue(refusal("terms_accepted"));
		const page = await mountPage();
		await typeCode(page, "084673");

		expect(page.text()).toContain("Il ne reste qu'à accepter les conditions");
		expect(page.get("button[type='submit']").attributes("disabled")).toBeDefined();

		httpRequest.mockResolvedValue({ status: 200, data: { token: "jeton-1", player } });
		await page.get("input[type='checkbox']").setValue(true);
		await page.get("form").trigger("submit");
		await flushPromises();

		expect(httpRequest.mock.calls[1][3]).toEqual({ email: "lea@example.com", code: "084673", terms_accepted: true });
		expect(navigateTo).toHaveBeenCalledWith("/", { replace: true });
	});

	it("keeps the code when the server fails", async () => {
		httpRequest.mockResolvedValue({ status: 503, data: {} });
		const page = await mountPage();

		await typeCode(page, "084673");

		expect(page.get(".form-error").text()).not.toBe("");
		expect((page.get("input[aria-label='Code reçu par email']").element as HTMLInputElement).value).toBe("084673");
	});

	it("hides the notice of a new code after a moment, counted from the last one sent", async () => {
		httpRequest.mockResolvedValue({ status: 204, data: null });
		const page = await mountPage();
		const resend = async () => {
			await page.findAll("button").find((button) => button.text() === "Renvoyer le code")?.trigger("click");
			await flushPromises();
		};
		vi.useFakeTimers();

		try {
			await resend();
			vi.advanceTimersByTime(2000);
			await resend();
			vi.advanceTimersByTime(2000);
			await flushPromises();
			expect(page.find(".resend-notice").exists()).toBe(true);

			vi.advanceTimersByTime(600);
			await flushPromises();
			expect(page.find(".resend-notice").exists()).toBe(false);
		} finally {
			vi.useRealTimers();
		}
	});

	it("sends a new code and empties the old one", async () => {
		httpRequest.mockResolvedValue({ status: 204, data: null });
		const page = await mountPage();
		await typeCode(page, "123");

		await page.get("button.link-under").trigger("click");
		await flushPromises();

		expect(httpRequest.mock.calls[0][1]).toMatch(/\/api\/auth\/code$/);
		expect(page.get(".resend-notice").text()).toBe("Nouveau code envoyé.");
		expect((page.get("input[aria-label='Code reçu par email']").element as HTMLInputElement).value).toBe("");
	});

	it("explains why a new code could not be sent", async () => {
		httpRequest.mockResolvedValue({ status: 503, data: {} });
		const page = await mountPage();

		await page.get("button.link-under").trigger("click");
		await flushPromises();

		expect(page.get(".form-error").text()).not.toBe("");
		expect(page.find(".resend-notice").exists()).toBe(false);
	});
});
