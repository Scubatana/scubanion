import { mockNuxtImport, mountSuspended } from "@nuxt/test-utils/runtime";
import { enableAutoUnmount, flushPromises } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import BottomNav from "~/components/BottomNav.vue";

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

function friendsLink(wrapper: Awaited<ReturnType<typeof mountSuspended>>) {
	return wrapper.get("a[href=\"/amis\"]");
}

const noFriends = { code: "K7Q2MZ4P", friends: [], received: [], sent: [] };

function serve(friends: unknown, unread = 0): void {
	const conversations = [{ id: 12, unread, player: { id: 3, pseudo: "Yanis", companion: null }, last: null }];

	httpRequest.mockImplementation(async (_method: string, url: string) => ({ status: 200, data: url.endsWith("/me/conversations") ? { unread, conversations } : friends }));
}

function loads(path: string): number {
	return httpRequest.mock.calls.filter(([, url]) => String(url).endsWith(path)).length;
}

describe("BottomNav", () => {
	beforeEach(async () => {
		httpRequest.mockReset();
		navigateTo.mockReset();
		storage.clear();
		clearNuxtState();
		await useSession().open("jeton-1", true, 7);
		// Sans joueur connecté, useFriends remet son état à zéro.
		usePlayer().player.value = { id: 7, email: "lea@example.com", pseudo: "Lea", birth_date: "2004-05-12", gender: null, ambition: "fitness", profile_completed: true, stats: { total_steps: 0, quests_done: 0, friends_count: 0 } };
	});

	it("shows a dot on Amis when invitations are waiting, and says how many", async () => {
		serve({ ...noFriends, received: [{ id: 13, sent_at: "2026-11-14T10:00:00+01:00", player: { id: 9, pseudo: "Sofia" } }] });
		const wrapper = await mountSuspended(BottomNav);
		await flushPromises();

		expect(friendsLink(wrapper).find(".dot").exists()).toBe(true);
		expect(friendsLink(wrapper).attributes("aria-label")).toBe("Amis, 1 invitation reçue");
	});

	it("shows no dot without invitations", async () => {
		serve(noFriends);
		const wrapper = await mountSuspended(BottomNav);
		await flushPromises();

		expect(friendsLink(wrapper).find(".dot").exists()).toBe(false);
		expect(friendsLink(wrapper).attributes("aria-label")).toBeUndefined();
	});

	it("shows a dot on Chat when messages are unread, and says how many", async () => {
		serve(noFriends, 2);
		const wrapper = await mountSuspended(BottomNav);
		await flushPromises();
		const chat = wrapper.get("a[href=\"/chat\"]");

		expect(chat.find(".dot").exists()).toBe(true);
		expect(chat.attributes("aria-label")).toBe("Chat, 2 messages non lus");
		expect(friendsLink(wrapper).find(".dot").exists()).toBe(false);
	});

	it("reloads the invitations and unread messages at most once a minute when changing page", async () => {
		const now = vi.spyOn(Date, "now").mockReturnValue(Date.parse("2026-11-14T10:00:00Z"));
		serve(noFriends);

		try {
			await useFriends().load();
			await useConversations().load();
			now.mockReturnValue(Date.parse("2026-11-14T10:00:30Z"));
			(await mountSuspended(BottomNav)).unmount();
			await flushPromises();

			expect(loads("/me/friends")).toBe(1);
			expect(loads("/me/conversations")).toBe(1);

			now.mockReturnValue(Date.parse("2026-11-14T10:01:01Z"));
			await mountSuspended(BottomNav);
			await flushPromises();

			expect(loads("/me/friends")).toBe(2);
			expect(loads("/me/conversations")).toBe(2);
		} finally {
			now.mockRestore();
		}
	});

	it("does not try to load anything while offline", async () => {
		const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);

		try {
			await mountSuspended(BottomNav);
			await flushPromises();

			expect(httpRequest).not.toHaveBeenCalled();
		} finally {
			online.mockRestore();
		}
	});
});
