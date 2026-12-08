import { mountSuspended } from "@nuxt/test-utils/runtime";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import DeleteAccountPrompt from "~/components/DeleteAccountPrompt.vue";

vi.mock("@capacitor/app", () => ({
	App: { addListener: async () => ({ remove: async () => undefined }) }
}));

function confirmButton(): HTMLButtonElement {
	return document.body.querySelector(".delete-confirm") as HTMLButtonElement;
}

describe("DeleteAccountPrompt", () => {
	let wrapper: Awaited<ReturnType<typeof mountSuspended>> | null = null;

	beforeEach(() => {
		vi.useFakeTimers();
	});

	afterEach(() => {
		wrapper?.unmount();
		wrapper = null;
		vi.useRealTimers();
	});

	it("says what is lost and only lets the player delete after five seconds", async () => {
		wrapper = await mountSuspended(DeleteAccountPrompt, { props: { deleting: false, error: "" } });

		expect(document.body.querySelector(".delete-title")?.textContent).toBe("Supprimer ton compte ?");
		expect(confirmButton().disabled).toBe(true);

		await vi.advanceTimersByTimeAsync(4900);

		expect(confirmButton().disabled).toBe(true);

		await vi.advanceTimersByTimeAsync(100);
		confirmButton().click();

		expect(confirmButton().disabled).toBe(false);
		expect(wrapper.emitted("confirm")).toHaveLength(1);
	});

	it("lets the player cancel at once", async () => {
		wrapper = await mountSuspended(DeleteAccountPrompt, { props: { deleting: false, error: "" } });

		(document.body.querySelector(".delete-cancel") as HTMLButtonElement).click();

		expect(wrapper.emitted("cancel")).toHaveLength(1);
	});
});
