import { mockNuxtImport, mountSuspended } from "@nuxt/test-utils/runtime";
import { flushPromises } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import AmisPage from "~/pages/amis.vue";
import { FRIEND_SEARCH_FROM, type Friendship, type FriendsView } from "~/utils/friends";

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

const view: FriendsView = {
	code: "K7Q2MZ4P",
	friends: [
		{
			id: 12,
			since: "2026-10-13",
			cheer: { sent: false, received: false, streak: { days: 0, record: 0 } },
			player: {
				id: 3,
				pseudo: "Yanis",
				companion: { name: "Bulle", species: "dog", color: "sand", accessories: [], level: 3 },
				today: { date: "2026-11-14", steps: 4200, goal: 5000 },
				streak: { days: 2, active: false }
			}
		}
	],
	received: [],
	sent: []
};

const scarf = { id: "paw_scarf", label: "Foulard de l'amitié", category: "neck", image: "/paw_scarf.png", earnable: true };

function answer(friends: FriendsView & { unlocked?: string[] }): void {
	httpRequest.mockImplementation(async (_method: string, url: string) => {
		if (url.endsWith("/me/conversations")) {
			return { status: 200, data: { unread: 0, conversations: [] } };
		}

		if (url.endsWith("/companion/catalog")) {
			return { status: 200, data: { categories: [], species: [], colors: [], accessories: [scarf] } };
		}

		return { status: 200, data: friends };
	});
}

let mounted: Awaited<ReturnType<typeof mountSuspended>> | null = null;

async function mountPage() {
	mounted = await mountSuspended(AmisPage, { global: { stubs: { teleport: true } } });
	await flushPromises();

	return mounted;
}

describe("page Amis", () => {
	beforeEach(async () => {
		httpRequest.mockReset();
		navigateTo.mockReset();
		storage.clear();
		clearNuxtState();
		await useSession().open("jeton-1", true, 7);
		answer(view);
	});

	// Démonter avant que le test suivant vide l'état partagé, sinon la page restée montée lit un état effacé.
	afterEach(() => {
		mounted?.unmount();
		mounted = null;
	});

	it("shows the day's podium with the player once at least two people walked", async () => {
		let wrapper = await mountPage();

		expect(wrapper.find(".podium-card").exists()).toBe(false);

		mounted?.unmount();
		usePlayer().player.value = { id: 7, email: "lea@example.com", pseudo: "Lea", birth_date: "2004-05-12", gender: null, ambition: "fitness", profile_completed: true, stats: { total_steps: 0, quests_done: 0, friends_count: 1 } };
		usePlayer().today.value = { date: "2026-11-14", steps: 6000, goal: 5000 };
		wrapper = await mountPage();

		expect(wrapper.findAll(".place-name").map((name) => name.text())).toEqual(["Toi", "Yanis"]);

		await wrapper.get(".rank-2 button.place-btn").trigger("click");
		await flushPromises();

		expect(wrapper.get("#friend-profile-title").text()).toBe("Yanis");
	});

	describe("when the app stayed open overnight", () => {
		const lea = { id: 7, email: "lea@example.com", pseudo: "Lea", birth_date: "2004-05-12", gender: null, ambition: "fitness" as const, profile_completed: true, stats: { total_steps: 0, quests_done: 0, friends_count: 1 } };
		const zoe = { ...view.friends[0]!, id: 13, player: { ...view.friends[0]!.player, id: 4, pseudo: "Zoe", today: { date: "2026-11-14", steps: 3000, goal: 5000 } } };

		beforeEach(() => {
			usePlayer().player.value = lea;
			usePlayer().today.value = { date: "2026-11-13", steps: 9000, goal: 5000 };
		});

		function answerMe(me: { status: number; data: unknown }): void {
			httpRequest.mockImplementation(async (_method: string, url: string) => {
				if (url.endsWith("/me/conversations")) {
					return { status: 200, data: { unread: 0, conversations: [] } };
				}

				if (url.endsWith("/me")) {
					return me;
				}

				return { status: 200, data: url.endsWith("/companion/catalog") ? { categories: [], species: [], colors: [], accessories: [] } : { ...view, friends: [...view.friends, zoe] } };
			});
		}

		it("replaces the player's steps of the day before with those of the day", async () => {
			answerMe({ status: 200, data: { player: lea, companion: null, today: { date: "2026-11-14", steps: 3500, goal: 5000 }, streak: null } });
			const wrapper = await mountPage();

			expect(wrapper.get(".rank-1 .place-name").text()).toBe("Yanis");
			expect(wrapper.get(".rank-2 .place-name").text()).toBe("Toi");
		});

		it("leaves the player out of the podium rather than counting the day before", async () => {
			answerMe({ status: 500, data: {} });
			const wrapper = await mountPage();

			expect(wrapper.findAll(".place-name").map((name) => name.text()).sort()).toEqual(["Yanis", "Zoe"]);
		});

		it("reloads the friends once the player's steps move on to the next day", async () => {
			answerMe({ status: 500, data: {} });
			await mountPage();
			const friendLoads = () => httpRequest.mock.calls.filter(([, url]) => String(url).endsWith("/me/friends")).length;
			const before = friendLoads();

			usePlayer().today.value = { date: "2026-11-15", steps: 10, goal: 5000 };
			await flushPromises();

			expect(friendLoads()).toBe(before + 1);
		});

		it("lets the player cheer again the next day even when no friend shares their steps", async () => {
			const hidden = (sent: boolean) => ({ ...view, friends: [{ ...view.friends[0]!, cheer: { sent, received: false, streak: { days: 0, record: 0 } }, player: { ...view.friends[0]!.player, today: null } }] });
			answer(hidden(true));
			const wrapper = await mountPage();

			expect(wrapper.get("button.cheer-quick").attributes("aria-label")).toContain("déjà envoyé");

			answer(hidden(false));
			usePlayer().today.value = { date: "2026-11-14", steps: 0, goal: 5000 };
			await flushPromises();

			expect(wrapper.get("button.cheer-quick").attributes("aria-label")).toBe("Envoyer un coup de patte à Yanis");
		});
	});

	it("opens a friend's profile from the list, and reloads the list to show fresh steps", async () => {
		const wrapper = await mountPage();
		const loadsBefore = httpRequest.mock.calls.filter(([, url]) => String(url).endsWith("/me/friends")).length;

		await wrapper.get("button.profile-btn").trigger("click");
		await flushPromises();

		expect(wrapper.find("[aria-labelledby=\"friend-profile-title\"]").exists()).toBe(true);
		expect(wrapper.get("#friend-profile-title").text()).toBe("Yanis");
		expect(httpRequest.mock.calls.filter(([, url]) => String(url).endsWith("/me/friends")).length).toBe(loadsBefore + 1);
	});

	it("goes from the profile to the actions menu of the same friend", async () => {
		const wrapper = await mountPage();

		await wrapper.get("button.profile-btn").trigger("click");
		await flushPromises();
		await wrapper.get("[aria-labelledby=\"friend-profile-title\"] button.btn-ghost").trigger("click");

		expect(wrapper.find("[aria-labelledby=\"friend-profile-title\"]").exists()).toBe(false);
		expect(wrapper.get("#player-actions-title").text()).toBe("Yanis");
		expect(wrapper.text()).toContain("Retirer de mes amis");
	});

	it("closes the profile when the friend is no longer in the list", async () => {
		const wrapper = await mountPage();
		answer({ ...view, friends: [] });

		await wrapper.get("button.profile-btn").trigger("click");
		await flushPromises();

		expect(wrapper.find("[aria-labelledby=\"friend-profile-title\"]").exists()).toBe(false);
	});

	it("invites the player to add a first friend when the list is empty", async () => {
		answer({ ...view, friends: [] });
		const wrapper = await mountPage();

		await wrapper.get(".empty-state button").trigger("click");

		expect(wrapper.find("[aria-labelledby=\"add-friend-title\"]").exists()).toBe(true);
	});

	it("shows nothing in place of the steps of a friend who hides them", async () => {
		const hidden = { ...view.friends[0], player: { ...view.friends[0].player, today: null } };
		answer({ ...view, friends: [hidden] });
		const wrapper = await mountPage();

		expect(wrapper.find(".meta").exists()).toBe(false);
		expect(wrapper.find(".goal-bar").exists()).toBe(false);
	});

	it("offers a search from enough friends, and filters by pseudo", async () => {
		const many: Friendship[] = Array.from({ length: FRIEND_SEARCH_FROM }, (_, index) => ({
			...view.friends[0],
			id: 100 + index,
			player: { ...view.friends[0].player, id: 100 + index, pseudo: index === 0 ? "Inès" : `Joueur ${index}` }
		}));
		answer({ ...view, friends: many });
		const wrapper = await mountPage();

		await wrapper.get(".friend-search").setValue("ines");

		expect(wrapper.findAll("button.profile-btn")).toHaveLength(1);
		expect(wrapper.get("button.profile-btn").text()).toContain("Inès");
	});

	it("hides the search for a short list", async () => {
		const wrapper = await mountPage();

		expect(wrapper.find(".friend-search").exists()).toBe(false);
	});

	it("clears a notice by itself after a few seconds", async () => {
		const wrapper = await mountPage();
		vi.useFakeTimers();

		try {
			await wrapper.get("button.avatar-btn[aria-label=\"Ajouter un ami\"]").trigger("click");
			wrapper.findComponent({ name: "AddFriendSheet" }).vm.$emit("added", "Invitation envoyée.");
			await wrapper.vm.$nextTick();

			expect(wrapper.text()).toContain("Invitation envoyée.");
			expect(wrapper.find("[aria-labelledby=\"add-friend-title\"]").exists()).toBe(false);

			vi.advanceTimersByTime(4000);
			await wrapper.vm.$nextTick();

			expect(wrapper.text()).not.toContain("Invitation envoyée.");
		} finally {
			vi.useRealTimers();
		}
	});

	it("sends a cheer from the profile and shows it as sent", async () => {
		const wrapper = await mountPage();
		const cheered = { ...view, friends: [{ ...view.friends[0], cheer: { sent: true, received: false, streak: { days: 0, record: 0 } } }] };

		await wrapper.get("button.profile-btn").trigger("click");
		await flushPromises();
		answer(cheered);
		await wrapper.get("button.cheer-btn").trigger("click");
		await flushPromises();

		const cheerCall = httpRequest.mock.calls.find(([method, url]) => method === "POST" && String(url).endsWith("/me/friends/12/cheer"));

		expect(cheerCall).toBeDefined();
		expect(wrapper.get("button.cheer-btn").text()).toBe("Envoyé, à demain !");
		expect(wrapper.find(".toast").exists()).toBe(false);
	});

	it("sends a cheer straight from the list", async () => {
		const wrapper = await mountPage();
		const quick = wrapper.get("button.cheer-quick");

		expect(quick.attributes("aria-label")).toBe("Envoyer un coup de patte à Yanis");

		answer({ ...view, friends: [{ ...view.friends[0], cheer: { sent: true, received: false, streak: { days: 0, record: 0 } } }] });
		await quick.trigger("click");
		await flushPromises();

		expect(httpRequest.mock.calls.some(([method, url]) => method === "POST" && String(url).endsWith("/me/friends/12/cheer"))).toBe(true);
		expect(wrapper.get(".toast").text()).toBe("Coup de patte envoyé à Yanis");
		expect(wrapper.get("button.cheer-quick").attributes("disabled")).toBeDefined();
		expect(wrapper.get("button.cheer-quick").classes()).toContain("sent");
		expect(wrapper.find("[aria-labelledby=\"friend-profile-title\"]").exists()).toBe(false);
	});

	it("opens the profile to celebrate a milestone reached from the list", async () => {
		const wrapper = await mountPage();

		answer({ ...view, friends: [{ ...view.friends[0], cheer: { sent: true, received: true, streak: { days: 7, record: 7 } } }], unlocked: ["paw_scarf"] });
		await wrapper.get("button.cheer-quick").trigger("click");
		await flushPromises();

		expect(wrapper.get(".milestone").text()).toContain("Foulard de l'amitié");
	});

	it("reloads the list when the cheer was already sent from another phone", async () => {
		const wrapper = await mountPage();
		const cheered = { ...view, friends: [{ ...view.friends[0], cheer: { sent: true, received: false, streak: { days: 0, record: 0 } } }] };

		await wrapper.get("button.profile-btn").trigger("click");
		await flushPromises();
		answer(cheered);
		const served = httpRequest.getMockImplementation()!;
		httpRequest.mockImplementation(async (method: string, url: string, ...rest: unknown[]) => {
			if (method === "POST" && url.endsWith("/me/friends/12/cheer")) {
				return { status: 409, data: { message: "Tu as déjà envoyé un coup de patte à Yanis aujourd'hui." } };
			}

			return served(method, url, ...rest);
		});
		await wrapper.get("button.cheer-btn").trigger("click");
		await flushPromises();

		expect(wrapper.get(".form-error").text()).toBe("Tu as déjà envoyé un coup de patte à Yanis aujourd'hui.");
		expect(wrapper.get("button.cheer-btn").text()).toBe("Envoyé, à demain !");
		expect(wrapper.get("button.cheer-btn").attributes("disabled")).toBeDefined();
	});

	it("fills the cheer button of a friend who cheered the player, to invite an answer", async () => {
		answer({ ...view, friends: [{ ...view.friends[0], cheer: { sent: false, received: true, streak: { days: 0, record: 0 } } }] });
		const wrapper = await mountPage();

		expect(wrapper.get("button.cheer-quick").classes()).toContain("waiting");
	});

	it("shows the flame of the cheer streak next to the friend, lit once both cheered today", async () => {
		answer({ ...view, friends: [{ ...view.friends[0], cheer: { sent: true, received: true, streak: { days: 4, record: 9 } } }] });
		const wrapper = await mountPage();

		expect(wrapper.get(".name-row .streak").text()).toBe("4");
		expect(wrapper.get(".name-row .streak").classes()).toContain("active");
	});

	it("keeps the flame unlit until both friends cheered today", async () => {
		answer({ ...view, friends: [{ ...view.friends[0], cheer: { sent: false, received: true, streak: { days: 4, record: 9 } } }] });
		const wrapper = await mountPage();

		expect(wrapper.get(".name-row .streak").classes()).not.toContain("active");
		expect(wrapper.get("button.cheer-quick").classes()).toContain("waiting");
	});

	it("shows no flame without a cheer streak, even when the friend shares their steps streak", async () => {
		const wrapper = await mountPage();

		expect(wrapper.find(".name-row .streak").exists()).toBe(false);
	});

	it("celebrates the milestone in the profile after the cheer that reached it", async () => {
		const wrapper = await mountPage();
		const reached = { ...view, friends: [{ ...view.friends[0], cheer: { sent: true, received: true, streak: { days: 7, record: 7 } } }], unlocked: ["paw_scarf"] };

		await wrapper.get("button.profile-btn").trigger("click");
		await flushPromises();
		answer(reached);
		await wrapper.get("button.cheer-btn").trigger("click");
		await flushPromises();

		expect(wrapper.get(".milestone").text()).toContain("Foulard de l'amitié");

		await wrapper.get(".sheet-close").trigger("click");
		await wrapper.get("button.profile-btn").trigger("click");
		await flushPromises();

		expect(wrapper.find(".milestone").exists()).toBe(false);
	});
});
