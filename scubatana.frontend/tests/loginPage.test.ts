import { mockNuxtImport, mountSuspended } from "@nuxt/test-utils/runtime";
import { enableAutoUnmount, flushPromises } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import LoginPage from "~/pages/login.vue";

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

describe("page login", () => {
	beforeEach(() => {
		clearNuxtState();
		httpRequest.mockReset().mockResolvedValue({ status: 204, data: null });
		navigateTo.mockReset();
		storage.clear();
	});

	const typeEmail = async (email: string) => {
		const page = await mountSuspended(LoginPage);
		await page.get("input[aria-label='Email']").setValue(email);

		return page;
	};

	it("sends nothing while the email is not valid", async () => {
		const page = await typeEmail("lea@scubanion");

		expect(page.get("button[type='submit']").attributes("disabled")).toBeDefined();

		await page.get("form").trigger("submit");
		await flushPromises();

		expect(httpRequest).not.toHaveBeenCalled();
	});

	it("asks for a code and moves on to the verification", async () => {
		const page = await typeEmail(" Lea@Example.com ");

		await page.get("form").trigger("submit");
		await flushPromises();

		expect(httpRequest.mock.calls[0][1]).toMatch(/\/api\/auth\/code$/);
		expect(httpRequest.mock.calls[0][3]).toEqual({ email: "lea@example.com" });
		expect(navigateTo).toHaveBeenCalledWith("/verification");
	});

	it("marks the field when the server refuses the address", async () => {
		httpRequest.mockResolvedValue({ status: 422, data: { message: "Invalide", errors: { email: ["Invalide"] } } });
		const page = await typeEmail("lea@example.com");

		await page.get("form").trigger("submit");
		await flushPromises();

		expect(page.get(".field-error").text()).toBe("Cette adresse email est invalide.");
		expect(page.find(".form-error").exists()).toBe(false);
		expect(navigateTo).not.toHaveBeenCalled();
	});

	it("lets the player try again after a server failure", async () => {
		httpRequest.mockResolvedValue({ status: 503, data: {} });
		const page = await typeEmail("lea@example.com");

		await page.get("form").trigger("submit");
		await flushPromises();

		expect(page.get(".form-error").text()).not.toBe("");
		expect(page.find(".field-error").exists()).toBe(false);
		expect(page.get("button[type='submit']").attributes("disabled")).toBeUndefined();
	});
});
