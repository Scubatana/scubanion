import { mockNuxtImport, mountSuspended } from "@nuxt/test-utils/runtime";
import { flushPromises } from "@vue/test-utils";
import { expect, it, vi } from "vitest";
import QuetesPage from "~/pages/quetes.vue";

const { httpRequest } = vi.hoisted(() => ({ httpRequest: vi.fn() }));

vi.mock("~/utils/http", () => ({ httpRequest }));

vi.mock("@capacitor/preferences", () => ({
	Preferences: { get: async () => ({ value: null }), set: async () => undefined, remove: async () => undefined }
}));

vi.mock("@capacitor/app", () => ({
	App: { addListener: async () => ({ remove: async () => undefined }) }
}));

mockNuxtImport("useSteps", () => () => ({ settled: async () => undefined }));

it("reloads the quests on a new day even without a step, and not when nothing changed", async () => {
	httpRequest.mockImplementation(async (_method: string, url: string) => ({
		status: 200,
		data: url.endsWith("/me/quests") ? { quests: [] } : { categories: [], species: [], colors: [], accessories: [] }
	}));
	usePlayer().today.value = { date: "2026-11-13", steps: 0, goal: 5000 };
	const wrapper = await mountSuspended(QuetesPage, { global: { stubs: { BottomNav: true } } });
	await flushPromises();
	const questLoads = () => httpRequest.mock.calls.filter(([, url]) => String(url).endsWith("/me/quests")).length;
	const before = questLoads();

	usePlayer().today.value = { date: "2026-11-13", steps: 0, goal: 5000 };
	await flushPromises();
	expect(questLoads()).toBe(before);

	usePlayer().today.value = { date: "2026-11-14", steps: 0, goal: 5000 };
	await flushPromises();
	expect(questLoads()).toBe(before + 1);

	wrapper.unmount();
});
