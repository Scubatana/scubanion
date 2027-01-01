import { mockNuxtImport, mountSuspended } from "@nuxt/test-utils/runtime";
import { enableAutoUnmount, flushPromises } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ConversationPage from "~/pages/conversation/[id].vue";
import type { ConversationItem } from "~/utils/conversations";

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

vi.mock("@capacitor/app", () => ({
	App: { addListener: async () => ({ remove: async () => undefined }) }
}));

mockNuxtImport("navigateTo", () => navigateTo);

enableAutoUnmount(afterEach);

const received: ConversationItem = { type: "message", id: 1, mine: false, body: "On va au parc ?", sent_at: "2026-12-30T18:00:00+01:00" };
const cheer: ConversationItem = { type: "cheer", id: 1, mine: false, sent_at: "2026-12-30T18:01:00+01:00" };
const mine: ConversationItem = { type: "message", id: 2, mine: true, body: "Oui !", sent_at: "2026-12-31T09:00:00+01:00" };

describe("page Conversation", () => {
	let thread: () => { status: number; data: unknown };
	let sent: () => { status: number; data: unknown };

	const posts = (path: string) => httpRequest.mock.calls.filter(([method, url]) => method === "POST" && String(url).endsWith(path)).map((call) => call[3]);

	const mountPage = async () => {
		const wrapper = await mountSuspended(ConversationPage, { route: "/conversation/12", global: { stubs: { teleport: true } } });
		await flushPromises();

		return wrapper;
	};

	beforeEach(async () => {
		httpRequest.mockReset();
		navigateTo.mockReset();
		storage.clear();
		clearNuxtState();
		await useSession().open("jeton-1", true, 7);
		usePlayer().player.value = { id: 7, email: "lea@example.com", pseudo: "Lea", birth_date: "2004-05-12", gender: null, ambition: "fitness", profile_completed: true, stats: { total_steps: 0, quests_done: 0, friends_count: 1 } };
		thread = () => ({ status: 200, data: { items: [received, cheer, mine], before: null } });
		sent = () => ({ status: 201, data: { type: "message", id: 3, mine: true, body: "J'arrive", sent_at: "2026-12-31T09:01:00+01:00" } });
		httpRequest.mockImplementation(async (method: string, url: string) => {
			if (url.endsWith("/me/conversations")) {
				return { status: 200, data: { unread: 1, conversations: [{ id: 12, unread: 1, player: { id: 3, pseudo: "Yanis", companion: null }, last: received }] } };
			}

			if (url.endsWith("/read")) {
				return { status: 200, data: { unread: 0 } };
			}

			if (url.endsWith("/messages")) {
				return sent();
			}

			if (url.endsWith("/me/reports")) {
				return { status: 201, data: { message: "Merci, ton signalement a été envoyé." } };
			}

			if (url.endsWith("/me/blocks")) {
				return { status: 200, data: { blocked: [] } };
			}

			if (url.endsWith("/me/friends")) {
				return { status: 200, data: { code: "K7Q2MZ4P", friends: [], received: [], sent: [] } };
			}

			return method === "GET" ? thread() : { status: 500, data: {} };
		});
	});

	it("shows the friend's name, both sides and the cheers, with each day once", async () => {
		const wrapper = await mountPage();

		expect(wrapper.get("h1").text()).toBe("Yanis");
		expect(wrapper.findAll(".body").map((body) => body.text())).toEqual(["On va au parc ?", "Oui !"]);
		expect(wrapper.findAll(".line.mine")).toHaveLength(1);
		expect(wrapper.get(".cheer").text()).toContain("Yanis t'a envoyé un coup de patte");
		expect(wrapper.findAll(".day")).toHaveLength(2);
		expect(posts("/conversations/12/read")).toEqual([{ up_to: 1 }]);
	});

	it("shows links and HTML as plain text", async () => {
		thread = () => ({ status: 200, data: { items: [{ ...received, body: "<b>https://exemple.fr</b>" }], before: null } });
		const wrapper = await mountPage();

		expect(wrapper.get(".body").text()).toBe("<b>https://exemple.fr</b>");
		expect(wrapper.get(".message-bubble").find("a, b").exists()).toBe(false);
	});

	it("sends a message and empties the field", async () => {
		const wrapper = await mountPage();

		expect(wrapper.get(".send-btn").attributes("disabled")).toBeDefined();
		await wrapper.get("textarea").setValue(" J'arrive ");
		await wrapper.get("form").trigger("submit");
		await flushPromises();

		expect(posts("/conversations/12/messages")).toEqual([{ body: "J'arrive" }]);
		expect(wrapper.findAll(".body").at(-1)?.text()).toBe("J'arrive");
		expect((wrapper.get("textarea").element as HTMLTextAreaElement).value).toBe("");
	});

	it("sends only once when tapping twice", async () => {
		const wrapper = await mountPage();
		await wrapper.get("textarea").setValue("J'arrive");

		void wrapper.get("form").trigger("submit");
		void wrapper.get("form").trigger("submit");
		await flushPromises();

		expect(posts("/conversations/12/messages")).toHaveLength(1);
	});

	it("keeps the text when sending fails", async () => {
		sent = () => ({ status: 503, data: {} });
		const wrapper = await mountPage();
		await wrapper.get("textarea").setValue("J'arrive");
		await wrapper.get("form").trigger("submit");
		await flushPromises();

		expect(wrapper.get(".composer .form-error").text()).toBe("Une erreur est survenue. Réessaie.");
		expect((wrapper.get("textarea").element as HTMLTextAreaElement).value).toBe("J'arrive");
	});

	it("warns near the limit and refuses a blank or too long message", async () => {
		const wrapper = await mountPage();
		const field = wrapper.get("textarea");

		await field.setValue("   ");
		expect(wrapper.get(".send-btn").attributes("disabled")).toBeDefined();
		expect(wrapper.find(".counter").exists()).toBe(false);

		await field.setValue("a".repeat(500));
		expect(wrapper.get(".counter").text()).toBe("500 / 500");
		expect(wrapper.get(".send-btn").attributes("disabled")).toBeUndefined();

		await field.setValue("a".repeat(501));
		await wrapper.get("form").trigger("submit");
		expect(posts("/conversations/12/messages")).toHaveLength(0);
	});

	it("loads older messages on demand", async () => {
		thread = () => ({ status: 200, data: { items: [mine], before: "curseur" } });
		const wrapper = await mountPage();
		thread = () => ({ status: 200, data: { items: [received], before: null } });

		await wrapper.get(".older-btn").trigger("click");
		await flushPromises();

		expect(wrapper.findAll(".body").map((body) => body.text())).toEqual(["On va au parc ?", "Oui !"]);
		expect(wrapper.find(".older-btn").exists()).toBe(false);
	});

	it("suggests a first message in an empty conversation", async () => {
		thread = () => ({ status: 200, data: { items: [], before: null } });

		expect((await mountPage()).get(".thread-note").text()).toBe("Pas encore de message. Propose une balade à Yanis !");
	});

	it("explains a failure and lets the player try again", async () => {
		thread = () => ({ status: 503, data: {} });
		const wrapper = await mountPage();
		expect(wrapper.get(".thread .form-error").text()).toBe("Une erreur est survenue. Réessaie.");

		thread = () => ({ status: 200, data: { items: [received], before: null } });
		await wrapper.get(".thread .btn-ghost").trigger("click");
		await flushPromises();

		expect(wrapper.find(".form-error").exists()).toBe(false);
		expect(wrapper.findAll(".body")).toHaveLength(1);
	});

	it("does not say why a conversation is gone", async () => {
		thread = () => ({ status: 404, data: {} });
		const wrapper = await mountPage();

		expect(wrapper.text()).toContain("Cette conversation n'est plus disponible.");
		expect(wrapper.text()).not.toContain("bloqu");
		expect(wrapper.find("textarea").exists()).toBe(false);
	});

	it("reports a received message with its id, then closes the thread when the friend is blocked", async () => {
		const wrapper = await mountPage();
		expect(wrapper.findAll(".report-btn")).toHaveLength(1);

		await wrapper.get(".report-btn").trigger("click");
		expect(wrapper.get(".reported-message").text()).toBe("On va au parc ?");
		await wrapper.findAll("[role=\"radio\"]")[1]!.trigger("click");
		await wrapper.get("form.sheet").trigger("submit");
		await flushPromises();

		expect(posts("/me/reports")).toEqual([{ player_id: 3, reason: "behavior", message_id: 1 }]);
		expect(posts("/me/blocks")).toEqual([{ player_id: 3 }]);
		expect(wrapper.text()).toContain("Merci, ton signalement a été envoyé.");
		expect(wrapper.text()).toContain("Yanis est bloqué, et votre conversation est effacée.");
		expect(wrapper.find("textarea").exists()).toBe(false);
	});

	it("stays in the conversation after a report without a block", async () => {
		const wrapper = await mountPage();
		await wrapper.get(".report-btn").trigger("click");
		await wrapper.findAll("[role=\"radio\"]")[0]!.trigger("click");
		await wrapper.get("input[type=\"checkbox\"]").setValue(false);
		await wrapper.get("form.sheet").trigger("submit");
		await flushPromises();

		expect(posts("/me/blocks")).toHaveLength(0);
		expect(wrapper.get(".composer .form-notice").text()).toBe("Merci, ton signalement a été envoyé.");
		expect(wrapper.find("textarea").exists()).toBe(true);
	});

	it("stops refreshing when leaving the screen", async () => {
		const wrapper = await mountPage();
		expect(useConversations().openId.value).toBe(12);

		wrapper.unmount();

		expect(useConversations().openId.value).toBeNull();
	});

	it("says why older messages could not be loaded and keeps the button", async () => {
		thread = () => ({ status: 200, data: { items: [mine], before: "curseur" } });
		const wrapper = await mountPage();
		thread = () => ({ status: 503, data: {} });

		await wrapper.get(".older-btn").trigger("click");
		await flushPromises();

		expect(wrapper.get(".composer .form-error").text()).toBe("Une erreur est survenue. Réessaie.");
		expect(wrapper.find(".older-btn").exists()).toBe(true);
	});

	it("shows the reason given by the server when it refuses the message", async () => {
		sent = () => ({ status: 422, data: { message: "Refusé", errors: { body: ["Ton message est vide."] } } });
		const wrapper = await mountPage();
		await wrapper.get("textarea").setValue("J'arrive");
		await wrapper.get("form").trigger("submit");
		await flushPromises();

		expect(wrapper.get(".composer .form-error").text()).toBe("Ton message est vide.");
	});

	it("keeps what the player types while the message is being sent", async () => {
		const wrapper = await mountPage();
		await wrapper.get("textarea").setValue("J'arrive");
		void wrapper.get("form").trigger("submit");
		await wrapper.get("textarea").setValue("J'arrive, attends-moi");
		await flushPromises();

		expect((wrapper.get("textarea").element as HTMLTextAreaElement).value).toBe("J'arrive, attends-moi");
	});

	it("does not pull a player reading old messages back to the bottom, except for their own message", async () => {
		const wrapper = await mountPage();
		const element = wrapper.get(".thread").element;
		Object.defineProperty(element, "scrollHeight", { value: 2000, configurable: true });
		Object.defineProperty(element, "clientHeight", { value: 500, configurable: true });
		element.scrollTop = 100;
		await wrapper.get(".thread").trigger("scroll");

		useConversations().items.value = [received, cheer, mine, { ...received, id: 8, body: "Tu es où ?" }];
		await flushPromises();

		expect(element.scrollTop).toBe(100);

		await wrapper.get("textarea").setValue("J'arrive");
		sent = () => ({ status: 201, data: { type: "message", id: 9, mine: true, body: "J'arrive", sent_at: "2026-12-31T09:05:00+01:00" } });
		await wrapper.get("form").trigger("submit");
		await flushPromises();

		expect(element.scrollTop).toBe(2000);
	});

	it("goes back to the list when there is no previous page", async () => {
		const wrapper = await mountPage();
		window.history.replaceState({}, "");

		await wrapper.get("[aria-label='Retour']").trigger("click");

		expect(navigateTo).toHaveBeenCalledWith("/chat", { replace: true });
	});

	it("goes back to the previous page when there is one", async () => {
		const back = vi.spyOn(useRouter(), "back").mockImplementation(() => undefined);
		const wrapper = await mountPage();
		window.history.replaceState({ back: "/amis" }, "");

		await wrapper.get("[aria-label='Retour']").trigger("click");

		expect(back).toHaveBeenCalledOnce();
		expect(navigateTo).not.toHaveBeenCalled();
		back.mockRestore();
	});
});
