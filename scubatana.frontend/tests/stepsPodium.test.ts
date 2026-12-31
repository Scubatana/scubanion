import { mountSuspended } from "@nuxt/test-utils/runtime";
import { describe, expect, it } from "vitest";
import FriendsPodium from "~/components/FriendsPodium.vue";
import { stepsPodium, type Friendship, type PodiumEntry } from "~/utils/friends";
import { formatCount } from "~/utils/labels";

function friend(id: number, pseudo: string, steps: number | null): Friendship {
	return {
		id,
		since: "2026-10-13",
		cheer: { sent: false, received: false, streak: { days: 0, record: 0 } },
		player: {
			id: id + 100,
			pseudo,
			companion: null,
			today: steps === null ? null : { date: "2026-12-15", steps, goal: 5000 },
			streak: null,
		},
	};
}

function me(steps: number): PodiumEntry {
	return { friendshipId: null, pseudo: "Lea", steps, companion: null };
}

describe("podium des pas du jour", () => {
	it("ranks the player with friends, leaving out hidden steps and empty days", () => {
		const podium = stepsPodium([friend(1, "Yanis", 4200), friend(2, "Zoe", null), friend(3, "Amine", 0), friend(4, "Lina", 7100)], me(5000));

		expect(podium?.top.map((entry) => entry.pseudo)).toEqual(["Lina", "Lea", "Yanis"]);
		expect(podium?.top[1]?.friendshipId).toBeNull();
		expect(podium?.myRank).toBeNull();
	});

	it("tells the player how many steps are missing to reach the podium", () => {
		const podium = stepsPodium([friend(1, "Yanis", 4200), friend(2, "Lina", 7100), friend(3, "Amine", 3000)], me(1800));

		expect(podium?.top.map((entry) => entry.pseudo)).toEqual(["Lina", "Yanis", "Amine"]);
		expect(podium?.myRank).toBe(4);
		expect(podium?.stepsToPodium).toBe(1200);
	});

	it("puts the player first on a tie", () => {
		expect(stepsPodium([friend(1, "Yanis", 3000)], me(3000))?.top[0]?.friendshipId).toBeNull();
	});

	it("shows nothing with fewer than two people who walked today", () => {
		expect(stepsPodium([friend(1, "Yanis", 4200)], null)).toBeNull();
		expect(stepsPodium([friend(1, "Yanis", 4200)], me(0))).toBeNull();
		expect(stepsPodium([friend(1, "Yanis", 4200), friend(2, "Zoe", null)], null)).toBeNull();
	});

	it("opens a friend's profile from the podium, but not the player's own place", async () => {
		const podium = stepsPodium([friend(1, "Yanis", 4200), friend(2, "Lina", 7100), friend(3, "Amine", 3000)], me(1800))!;
		const wrapper = await mountSuspended(FriendsPodium, { props: { podium, busy: false } });
		const places = wrapper.findAll("button.place-btn");

		expect(places.map((place) => place.attributes("aria-label"))).toEqual([
			`1er : Lina, ${formatCount(7100)} pas. Voir sa fiche`,
			`2e : Yanis, ${formatCount(4200)} pas. Voir sa fiche`,
			`3e : Amine, ${formatCount(3000)} pas. Voir sa fiche`,
		]);
		expect(wrapper.get(".my-rank").text()).toBe(`Tu es 4e · encore ${formatCount(1200)} pas pour le podium`);

		await places[0]!.trigger("click");

		expect(wrapper.emitted("open")).toEqual([[2]]);
	});
});
