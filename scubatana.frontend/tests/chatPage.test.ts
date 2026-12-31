import { mockNuxtImport, mountSuspended } from "@nuxt/test-utils/runtime";
import { enableAutoUnmount, flushPromises } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ChatPage from "~/pages/chat.vue";
import type { Conversation, ConversationsView } from "~/utils/conversations";

const { httpRequest, navigateTo, storage } = vi.hoisted(() => ({
	httpRequest: vi.fn(),
	navigateTo: vi.fn(),
	storage: new Map<string, string>()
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

mockNuxtImport("navigateTo", () => navigateTo);

// Démonter avant que le test suivant vide l'état partagé.
enableAutoUnmount(afterEach);

const yanis: Conversation = {
	id: 12,
	unread: 2,
	player: { id: 3, pseudo: "Yanis", companion: null },
	last: { type: "message", id: 48, mine: false, body: "On va au parc ?", sent_at: new Date().toISOString() }
};
const tom: Conversation = { id: 15, unread: 0, player: { id: 5, pseudo: "Tom", companion: null }, last: null };

describe("page Chat", () => {
	let answer: () => unknown;

	const show = (...conversations: Conversation[]) => {
		const view: ConversationsView = { unread: 0, conversations };

		answer = () => ({ status: 200, data: view });
	};

	const mountPage = async () => {
		const wrapper = await mountSuspended(ChatPage);
		await flushPromises();

		return wrapper;
	};

	beforeEach(async () => {
		httpRequest.mockReset();
		navigateTo.mockReset();
		storage.clear();
		clearNuxtState();
		await useSession().open("jeton-1", true, 7);
		usePlayer().player.value = { id: 7, email: "lea@example.com", pseudo: "Lea", birth_date: "2004-05-12", gender: null, ambition: "fitness", profile_completed: true, stats: { total_steps: 0, quests_done: 0, friends_count: 2 } };
		httpRequest.mockImplementation(async (_method: string, url: string) => (url.endsWith("/me/conversations")
			? answer()
			: { status: 200, data: { code: "K7Q2MZ4P", friends: [], received: [], sent: [] } }));
	});

	it("lists the conversations with their last exchange and unread count", async () => {
		show(yanis, tom);
		const rows = (await mountPage()).findAll("a.chat-row");

		expect(rows.map((row) => row.get(".name").text())).toEqual(["Yanis", "Tom"]);
		expect(rows[0]!.get(".preview").text()).toBe("On va au parc ?");
		expect(rows[0]!.get(".unread-badge").text()).toBe("2");
		expect(rows[0]!.get(".time").text()).toMatch(/^\d{2}:\d{2}$/);
		expect(rows[0]!.attributes("href")).toBe("/conversation/12");
		expect(rows[0]!.attributes("aria-label")).toBe("Yanis, 2 messages non lus. On va au parc ?");
		expect(rows[1]!.get(".preview").text()).toBe("Dis-lui bonjour !");
		expect(rows[1]!.find(".unread-badge").exists()).toBe(false);
		expect(rows[1]!.find(".time").exists()).toBe(false);
	});

	it("shows a message as plain text, never as HTML", async () => {
		show({ ...yanis, last: { type: "message", id: 48, mine: false, body: "<img src=x onerror=alert(1)>", sent_at: "2026-12-31T18:24:00+01:00" } });
		const preview = (await mountPage()).get(".preview");

		expect(preview.text()).toBe("<img src=x onerror=alert(1)>");
		expect(preview.find("img").exists()).toBe(false);
	});

	it("caps a large unread count", async () => {
		show({ ...yanis, unread: 120 });

		expect((await mountPage()).get(".unread-badge").text()).toBe("99+");
	});

	it("invites to add a friend when there is none", async () => {
		show();
		const wrapper = await mountPage();

		expect(wrapper.get(".empty-state").text()).toContain("Tu n'as pas encore d'ami à qui écrire.");
		expect(wrapper.get(".empty-state a").attributes("href")).toBe("/amis");
	});

	it("shows a placeholder while loading, not the empty state", async () => {
		answer = () => new Promise(() => undefined);
		const wrapper = await mountPage();

		expect(wrapper.find("[aria-busy=\"true\"]").exists()).toBe(true);
		expect(wrapper.find(".empty-state").exists()).toBe(false);
	});

	it("explains a failure and lets the player try again", async () => {
		answer = () => ({ status: 503, data: {} });
		const wrapper = await mountPage();

		expect(wrapper.get(".form-error").text()).toBe("Une erreur est survenue. Réessaie.");
		expect(wrapper.find(".empty-state").exists()).toBe(false);

		show(yanis);
		await wrapper.get("button.btn-ghost").trigger("click");
		await flushPromises();

		expect(wrapper.find(".form-error").exists()).toBe(false);
		expect(wrapper.findAll("a.chat-row")).toHaveLength(1);
	});

	it("keeps the known list on screen when a later refresh fails", async () => {
		show(yanis);
		(await mountPage()).unmount();
		answer = () => ({ status: 503, data: {} });
		const wrapper = await mountPage();

		expect(wrapper.findAll("a.chat-row")).toHaveLength(1);
		expect(wrapper.find(".form-error").exists()).toBe(true);
	});
});
