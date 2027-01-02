import { mockNuxtImport, mountSuspended } from "@nuxt/test-utils/runtime";
import { flushPromises } from "@vue/test-utils";
import { beforeEach, describe, expect, it, vi } from "vitest";
import ProfilPage from "~/pages/profil.vue";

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

const saved = {
	player: { id: 7, email: "noe@example.com", pseudo: "Noe", birth_date: "2004-03-05", gender: null, ambition: "go_out", profile_completed: true, stats: { total_steps: 0, quests_done: 0, friends_count: 0 } },
	companion: null
};

type Page = Awaited<ReturnType<typeof mountSuspended>>;

function next(page: Page): HTMLButtonElement {
	return page.get(".onboarding-next").element as HTMLButtonElement;
}

async function typeBirthDate(page: Page, day: string, month: string, year: string): Promise<void> {
	const parts = page.findAll(".date-part");
	await parts[0].setValue(day);
	await parts[1].setValue(month);
	await parts[2].setValue(year);
}

async function reachAmbition(page: Page): Promise<void> {
	await page.get("input[aria-label='Pseudo']").setValue("Noe");
	await page.get("form").trigger("submit");
	await typeBirthDate(page, "5", "3", "2004");
	await page.get("form").trigger("submit");
	await page.findAll(".choice")[3].trigger("click");
	await vi.waitFor(() => expect(page.find("[aria-label='Ambition']").exists()).toBe(true));
}

describe("page profil", () => {
	beforeEach(() => {
		clearNuxtState();
		httpRequest.mockReset();
		navigateTo.mockReset();
		storage.clear();
	});

	it("asks one question at a time and unlocks the button once the answer is valid", async () => {
		const page = await mountSuspended(ProfilPage);

		expect(page.text()).toContain("comment on t'appelle");
		expect(next(page).disabled).toBe(true);

		await page.get("input[aria-label='Pseudo']").setValue("No");

		expect(next(page).disabled).toBe(true);
		expect(page.text()).toContain("3 caractères minimum");

		await page.get("input[aria-label='Pseudo']").setValue("Noe");
		await page.get("form").trigger("submit");

		expect(page.text()).toContain("Enchanté, Noe !");
	});

	it("blocks an impossible date and a player under 15", async () => {
		const page = await mountSuspended(ProfilPage);
		await page.get("input[aria-label='Pseudo']").setValue("Noe");
		await page.get("form").trigger("submit");

		await typeBirthDate(page, "31", "02", "2004");

		expect(page.text()).toContain("Cette date n'existe pas.");
		expect(next(page).disabled).toBe(true);

		await typeBirthDate(page, "01", "01", String(new Date().getFullYear() - 5));

		expect(page.text()).toContain("au moins 15 ans");
		expect(next(page).disabled).toBe(true);
	});

	it("moves on as soon as the player picks an answer, even to keep it private", async () => {
		const page = await mountSuspended(ProfilPage);

		await reachAmbition(page);

		expect(next(page).disabled).toBe(true);
		expect(next(page).textContent).toContain("C'est parti !");
	});

	it("sends the whole profile once the last answer is chosen", async () => {
		httpRequest.mockResolvedValue({ status: 200, data: saved });
		const page = await mountSuspended(ProfilPage);
		await reachAmbition(page);

		await page.findAll(".choice")[1].trigger("click");
		await page.get("form").trigger("submit");
		await flushPromises();

		expect(httpRequest.mock.calls[0][3]).toEqual({ pseudo: "Noe", birth_date: "2004-03-05", gender: null, ambition: "go_out" });
		expect(navigateTo).toHaveBeenCalledWith("/", { replace: true });
	});

	it("goes back to the pseudo with the server message when it is already taken", async () => {
		httpRequest.mockResolvedValue({ status: 422, data: { message: "Ce pseudo est déjà pris.", errors: { pseudo: ["Ce pseudo est déjà pris."] } } });
		const page = await mountSuspended(ProfilPage);
		await reachAmbition(page);

		await page.findAll(".choice")[0].trigger("click");
		await page.get("form").trigger("submit");
		await flushPromises();

		expect(page.find("input[aria-label='Pseudo']").exists()).toBe(true);
		expect(page.text()).toContain("Ce pseudo est déjà pris.");
	});

	it("shows every field on one filled page when editing", async () => {
		await useSession().open("jeton-1", true, 7);
		usePlayer().player.value = { ...saved.player, ambition: "explore" } as never;
		const page = await mountSuspended(ProfilPage);
		await flushPromises();
		await vi.waitFor(() => expect((page.get("input[aria-label='Pseudo']").element as HTMLInputElement).value).toBe("Noe"));

		expect((page.get("input[aria-label='Pseudo']").element as HTMLInputElement).value).toBe("Noe");
		expect(page.findAll(".date-part").map((part) => (part.element as HTMLInputElement).value)).toEqual(["05", "03", "2004"]);
		expect(page.get(".choice.selected[aria-checked='true']").text()).toContain("Je préfère ne pas le dire");
		expect(page.findAll(".choice.selected").at(-1)?.text()).toContain("Explorer mon quartier");
	});

	it("saves the edited profile and goes back to the account", async () => {
		httpRequest.mockResolvedValue({ status: 200, data: saved });
		await useSession().open("jeton-1", true, 7);
		usePlayer().player.value = saved.player as never;
		const page = await mountSuspended(ProfilPage);
		await vi.waitFor(() => expect((page.get("input[aria-label='Pseudo']").element as HTMLInputElement).value).toBe("Noe"));

		await page.get("input[aria-label='Pseudo']").setValue(" Noemie ");
		await typeBirthDate(page, "6", "4", "2003");
		await page.findAll(".choice").at(-1)?.trigger("click");
		await page.get("form").trigger("submit");
		await flushPromises();

		expect(httpRequest.mock.calls.at(-1)?.[3]).toMatchObject({ pseudo: "Noemie", birth_date: "2003-04-06" });
		expect(navigateTo).toHaveBeenCalledWith("/compte", { replace: true });
	});

	it("goes back to the previous question and keeps the answer", async () => {
		const page = await mountSuspended(ProfilPage);
		await page.get("input[aria-label='Pseudo']").setValue("Noe");
		await page.get("form").trigger("submit");

		await page.get("[aria-label='Étape précédente']").trigger("click");

		expect((page.get("input[aria-label='Pseudo']").element as HTMLInputElement).value).toBe("Noe");
	});

	it("shows a general message when the server fails", async () => {
		httpRequest.mockResolvedValue({ status: 503, data: {} });
		const page = await mountSuspended(ProfilPage);
		await reachAmbition(page);
		await page.findAll(".choice")[0].trigger("click");
		await page.get("form").trigger("submit");
		await flushPromises();

		expect(page.get(".form-error").text()).not.toBe("");
		expect(page.find("[aria-label='Ambition']").exists()).toBe(true);
	});
});
