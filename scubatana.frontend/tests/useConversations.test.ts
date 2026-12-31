import { mockNuxtImport } from "@nuxt/test-utils/runtime";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { THREAD_REFRESH_MS } from "~/composables/useConversations";
import { conversationPreview, formatConversationTime, formatThreadDay, itemKey, lastReceivedId, mergeItems, messageLength, type CheerItem, type ConversationsView, type MessageItem } from "~/utils/conversations";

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

function message(id: number, mine = false, minute = id): MessageItem {
	return { type: "message", id, mine, body: `n° ${id}`, sent_at: `2026-12-31T18:${String(minute).padStart(2, "0")}:00+01:00` };
}

function cheer(id: number, minute: number, mine = false): CheerItem {
	return { type: "cheer", id, mine, sent_at: `2026-12-31T18:${String(minute).padStart(2, "0")}:00+01:00` };
}

function ok(data: unknown) {
	return { status: 200, data };
}

const list: ConversationsView = {
	unread: 3,
	conversations: [
		{ id: 12, unread: 2, player: { id: 3, pseudo: "Yanis", companion: null }, last: message(2) },
		{ id: 15, unread: 1, player: { id: 5, pseudo: "Tom", companion: null }, last: null }
	]
};

describe("conversations utils", () => {
	it("merges pages in order, without duplicates, even when two ids are equal", () => {
		const merged = mergeItems([message(1), message(4)], [message(4), cheer(4, 4), message(5, false, 4), message(2)]);

		expect(merged.map(itemKey)).toEqual(["message-1", "message-2", "cheer-4", "message-4", "message-5"]);
	});

	it("finds the last received message, ignoring mine and cheers", () => {
		expect(lastReceivedId([message(1), message(2), message(3, true), cheer(9, 4)])).toBe(2);
		expect(lastReceivedId([message(3, true)])).toBe(0);
	});

	it("counts characters like the server", () => {
		expect(messageLength("  Bravo 🎉 ")).toBe(7);
		expect(messageLength("   ")).toBe(0);
	});

	it("sums up the last exchange", () => {
		expect(conversationPreview(null)).toBe("Dis-lui bonjour !");
		expect(conversationPreview(message(1))).toBe("n° 1");
		expect(conversationPreview(message(1, true))).toBe("Toi : n° 1");
		expect(conversationPreview(cheer(1, 1))).toBe("T'a envoyé un coup de patte");
		expect(conversationPreview(cheer(1, 1, true))).toBe("Tu as envoyé un coup de patte");
	});

	it("shows the hour, then yesterday, the weekday, and the date", () => {
		const now = new Date(2026, 11, 31, 9, 0);

		expect(formatConversationTime(new Date(2026, 11, 31, 8, 5).toISOString(), now)).toBe("08:05");
		expect(formatConversationTime(new Date(2026, 11, 30, 23, 59).toISOString(), now)).toBe("Hier");
		expect(formatConversationTime(new Date(2026, 11, 28, 12, 0).toISOString(), now)).toBe("lun.");
		expect(formatConversationTime(new Date(2026, 11, 24, 12, 0).toISOString(), now)).toBe("24/12/26");
		expect(formatConversationTime("pas une date", now)).toBe("");
	});
});

describe("formatThreadDay", () => {
	it("names today and yesterday, then the full day, with the year when it changes", () => {
		const now = new Date(2027, 0, 5, 9, 0);

		expect(formatThreadDay(new Date(2027, 0, 5, 0, 1).toISOString(), now)).toBe("Aujourd'hui");
		expect(formatThreadDay(new Date(2027, 0, 4, 23, 59).toISOString(), now)).toBe("Hier");
		expect(formatThreadDay(new Date(2027, 0, 2, 12, 0).toISOString(), now)).toBe("samedi 2 janvier");
		expect(formatThreadDay(new Date(2026, 11, 31, 12, 0).toISOString(), now)).toBe("jeudi 31 décembre 2026");
	});
});

describe("useConversations", () => {
	// Réponses du faux serveur, à changer dans chaque test.
	let page: () => unknown;
	let hidden = false;

	const calls = (method: string, path: RegExp) => httpRequest.mock.calls.filter((call) => call[0] === method && path.test(String(call[1])));
	const threadCalls = () => calls("GET", /\/conversations\/12$/).length;

	beforeEach(async () => {
		httpRequest.mockReset();
		navigateTo.mockReset();
		storage.clear();
		clearNuxtState();
		await useSession().open("jeton-1", true);
		usePlayer().player.value = {
			id: 1,
			email: "lea@example.com",
			pseudo: "Lea",
			birth_date: "2004-05-12",
			gender: null,
			ambition: "fitness",
			profile_completed: true,
			stats: { total_steps: 1200, quests_done: 1, friends_count: 2 }
		};

		hidden = false;
		vi.spyOn(document, "hidden", "get").mockImplementation(() => hidden);
		page = () => ok({ items: [message(1), message(2)], before: null });
		httpRequest.mockImplementation(async (method: string, url: string) => {
			if (url.endsWith("/read")) {
				return ok({ unread: 0 });
			}

			return method === "GET" && url.endsWith("/me/conversations") ? ok(list) : page();
		});
		vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
	});

	afterEach(() => {
		useConversations().close();
		vi.useRealTimers();
		vi.restoreAllMocks();
	});

	it("loads the conversations and adds up the unread messages", async () => {
		const chat = useConversations();

		await chat.load();

		expect(chat.conversations.value).toHaveLength(2);
		expect(chat.unread.value).toBe(3);
		expect(chat.loaded.value).toBe(true);
	});

	it("opens a thread and marks it as read", async () => {
		const chat = useConversations();
		await chat.load();

		await chat.open(12);

		expect(chat.items.value.map(itemKey)).toEqual(["message-1", "message-2"]);
		expect(calls("POST", /\/conversations\/12\/read$/).map((call) => call[3])).toEqual([{ up_to: 2 }]);
		expect(chat.unread.value).toBe(1);
	});

	it("refreshes the open thread, marks only new messages as read, and stops when it closes", async () => {
		const chat = useConversations();
		await chat.open(12);

		await vi.advanceTimersByTimeAsync(THREAD_REFRESH_MS);
		expect(threadCalls()).toBe(2);
		expect(calls("POST", /\/read$/)).toHaveLength(1);

		page = () => ok({ items: [message(1), message(2), message(3)], before: null });
		await vi.advanceTimersByTimeAsync(THREAD_REFRESH_MS);
		expect(chat.items.value).toHaveLength(3);
		expect(calls("POST", /\/read$/).at(-1)?.[3]).toEqual({ up_to: 3 });

		chat.close();
		await vi.advanceTimersByTimeAsync(THREAD_REFRESH_MS * 5);
		expect(threadCalls()).toBe(3);
		expect(chat.items.value).toEqual([]);
	});

	it("does not ask for anything while the app is in the background", async () => {
		const chat = useConversations();
		await chat.open(12);

		hidden = true;
		await vi.advanceTimersByTimeAsync(THREAD_REFRESH_MS * 3);
		expect(threadCalls()).toBe(1);

		hidden = false;
		await vi.advanceTimersByTimeAsync(THREAD_REFRESH_MS);
		expect(threadCalls()).toBe(2);
	});

	it("does not pile up refreshes on a slow network", async () => {
		const chat = useConversations();
		await chat.open(12);
		page = () => new Promise(() => undefined);

		await vi.advanceTimersByTimeAsync(THREAD_REFRESH_MS * 5);

		expect(threadCalls()).toBe(2);
	});

	it("recovers by itself after a network error", async () => {
		const chat = useConversations();
		page = () => ({ status: 503, data: {} });
		await expect(chat.open(12)).rejects.toThrow();
		expect(chat.threadLoaded.value).toBe(false);

		page = () => ok({ items: [message(1)], before: null });
		await vi.advanceTimersByTimeAsync(THREAD_REFRESH_MS);

		expect(chat.threadLoaded.value).toBe(true);
		expect(chat.gone.value).toBe(false);
	});

	it("stops refreshing when the friendship is gone", async () => {
		const chat = useConversations();
		await chat.open(12);
		page = () => ({ status: 404, data: {} });

		await vi.advanceTimersByTimeAsync(THREAD_REFRESH_MS * 4);

		expect(chat.gone.value).toBe(true);
		expect(threadCalls()).toBe(2);
	});

	it("does not show a late answer in another thread", async () => {
		const chat = useConversations();
		let answer: (value: unknown) => void = () => undefined;
		page = () => new Promise((resolve) => { answer = resolve; });
		const first = chat.open(12);
		await vi.waitFor(() => expect(threadCalls()).toBe(1));

		page = () => ok({ items: [message(9)], before: null });
		await chat.open(15);
		answer(ok({ items: [message(1)], before: null }));
		await first;

		expect(chat.openId.value).toBe(15);
		expect(chat.items.value.map(itemKey)).toEqual(["message-9"]);
	});

	it("loads older messages and keeps the way back after a refresh", async () => {
		const chat = useConversations();
		page = () => ok({ items: [message(5), message(6)], before: "curseur-1" });
		await chat.open(12);

		page = () => ok({ items: [message(3), message(4)], before: "curseur-2" });
		await chat.loadOlder();
		expect(calls("GET", /before=curseur-1$/)).toHaveLength(1);

		page = () => ok({ items: [message(6), message(7)], before: "curseur-3" });
		await chat.refresh();

		expect(chat.items.value.map((item) => item.id)).toEqual([3, 4, 5, 6, 7]);
		expect(chat.before.value).toBe("curseur-2");
	});

	it("starts again from the last page when more than a page arrived meanwhile", async () => {
		const chat = useConversations();
		await chat.open(12);
		page = () => ok({ items: [message(40), message(41)], before: "curseur-40" });

		await chat.refresh();

		expect(chat.items.value.map((item) => item.id)).toEqual([40, 41]);
		expect(chat.before.value).toBe("curseur-40");
	});

	it("sends a trimmed message, shows it once and updates the list", async () => {
		const chat = useConversations();
		await chat.load();
		await chat.open(12);
		page = () => ({ status: 201, data: message(3, true) });

		await chat.send("  On y va ?  ");
		expect(calls("POST", /\/conversations\/12\/messages$/)[0][3]).toEqual({ body: "On y va ?" });

		page = () => ok({ items: [message(1), message(2), message(3, true)], before: null });
		await chat.refresh();

		expect(chat.items.value.map((item) => item.id)).toEqual([1, 2, 3]);
		expect(chat.conversations.value[0].last?.id).toBe(3);
	});

	it("keeps the way to older messages when a message is sent before the first page", async () => {
		const chat = useConversations();
		page = () => ({ status: 503, data: {} });
		await expect(chat.open(12)).rejects.toThrow();
		page = () => ({ status: 201, data: message(3, true) });
		await chat.send("Coucou");

		page = () => ok({ items: [message(2), message(3, true)], before: "curseur-2" });
		await chat.refresh();

		expect(chat.before.value).toBe("curseur-2");
	});

	it("asks for the list again when a message was read meanwhile", async () => {
		const chat = useConversations();
		let answer: (value: unknown) => void = () => undefined;
		await chat.open(12);
		httpRequest.mockImplementationOnce(() => new Promise((resolve) => { answer = resolve; }));
		const loading = chat.load();
		await vi.waitFor(() => expect(calls("GET", /\/me\/conversations$/)).toHaveLength(1));

		page = () => ({ status: 201, data: message(3, true) });
		await chat.send("Coucou");
		answer(ok({ unread: 0, conversations: [] }));
		await loading;

		expect(calls("GET", /\/me\/conversations$/)).toHaveLength(2);
		expect(chat.loaded.value).toBe(true);
		expect(chat.conversations.value).toHaveLength(2);
	});

	it("forgets everything and stops refreshing on logout", async () => {
		const chat = useConversations();
		await chat.load();
		await chat.open(12);

		await useAuth().logout();
		const before = threadCalls();
		await vi.advanceTimersByTimeAsync(THREAD_REFRESH_MS * 3);

		expect(chat.conversations.value).toEqual([]);
		expect(chat.items.value).toEqual([]);
		expect(threadCalls()).toBe(before);
	});
});
