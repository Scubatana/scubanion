import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_GOAL, nextReminder, parseRemindersEnabled, REMINDER_ID } from "~/utils/reminders";

const mocks = vi.hoisted(() => ({
	native: true,
	storage: new Map<string, string>(),
	permission: "granted" as "granted" | "denied" | "prompt",
	requested: "granted" as "granted" | "denied",
	schedule: vi.fn(),
	cancel: vi.fn()
}));

vi.mock("@capacitor/core", async (importOriginal) => ({
	...(await importOriginal<typeof import("@capacitor/core")>()),
	Capacitor: { isNativePlatform: () => mocks.native }
}));

vi.mock("@capacitor/local-notifications", () => ({
	LocalNotifications: {
		checkPermissions: async () => ({ display: mocks.permission }),
		requestPermissions: async () => ({ display: mocks.requested }),
		schedule: mocks.schedule,
		cancel: mocks.cancel
	}
}));

vi.mock("@capacitor/preferences", () => ({
	Preferences: {
		get: async ({ key }: { key: string }) => ({ value: mocks.storage.get(key) ?? null }),
		set: async ({ key, value }: { key: string; value: string }) => {
			mocks.storage.set(key, value);
		},
		remove: async ({ key }: { key: string }) => {
			mocks.storage.delete(key);
		}
	}
}));

function player() {
	return {
		id: 7,
		email: "lea@example.com",
		pseudo: "Lea",
		birth_date: "2004-05-12",
		gender: null,
		ambition: "fitness" as const,
		profile_completed: true,
		stats: { total_steps: 0, quests_done: 0, friends_count: 0 }
	};
}

describe("nextReminder", () => {
	const morning = new Date(2026, 10, 30, 9, 0);
	const today = { date: "2026-11-30", steps: 1200, goal: 6000 };

	it("rings tonight at 19:00 while the goal is not reached", () => {
		const reminder = nextReminder(morning, today, 1200);

		expect(reminder.at).toEqual(new Date(2026, 10, 30, 19, 0));
		expect(reminder.body).toContain("6 000 pas");
	});

	it("waits for tomorrow once the goal is reached", () => {
		expect(nextReminder(morning, today, 6000).at).toEqual(new Date(2026, 11, 1, 19, 0));
	});

	it("waits for tomorrow after 19:00, even across a month", () => {
		expect(nextReminder(new Date(2026, 10, 30, 19, 0), today, 0).at).toEqual(new Date(2026, 11, 1, 19, 0));
	});

	it("ignores a goal reached on another day and falls back to the default goal", () => {
		expect(nextReminder(morning, { ...today, date: "2026-11-29" }, 9000).at).toEqual(new Date(2026, 10, 30, 19, 0));
		expect(nextReminder(morning, null, 0).body).toContain(DEFAULT_GOAL.toLocaleString("fr-FR"));
	});

	it("warns tonight that a running streak is about to stop", () => {
		const reminder = nextReminder(morning, today, 1200, { days: 6, active: false });

		expect(reminder.at).toEqual(new Date(2026, 10, 30, 19, 0));
		expect(reminder.title).toBe("Ta série est en jeu");
		expect(reminder.body).toContain("série de 6 jours");
	});

	it("counts today in tomorrow's streak once the goal is reached", () => {
		expect(nextReminder(morning, today, 6000, { days: 6, active: false }).body).toContain("série de 7 jours");
		expect(nextReminder(morning, today, 6000, { days: 7, active: true }).body).toContain("série de 7 jours");
	});

	it("keeps the plain reminder for a one-day streak or when the streak is unknown", () => {
		expect(nextReminder(morning, today, 1200, { days: 1, active: false }).title).toBe("Ton compagnon t'attend");
		expect(nextReminder(new Date(2026, 10, 30, 20, 0), today, 0, { days: 6, active: false }).title).toBe("Ton compagnon t'attend");
	});

	it("reads the stored switch safely", () => {
		expect(parseRemindersEnabled("true")).toBe(true);
		expect(parseRemindersEnabled("false")).toBe(false);
		expect(parseRemindersEnabled(null)).toBe(false);
	});
});

describe("useReminders", () => {
	beforeEach(() => {
		mocks.native = true;
		mocks.storage.clear();
		mocks.permission = "granted";
		mocks.requested = "granted";
		mocks.schedule.mockReset().mockResolvedValue(undefined);
		mocks.cancel.mockReset().mockResolvedValue(undefined);
		clearNuxtState();
		usePlayer().player.value = player();
		usePlayer().today.value = { date: "2026-11-30", steps: 0, goal: 5000 };
	});

	it("is off by default and schedules nothing", async () => {
		await useReminders().refresh();

		expect(useReminders().enabled.value).toBe(false);
		expect(mocks.schedule).not.toHaveBeenCalled();
	});

	it("schedules one reminder when switched on and remembers the choice per player", async () => {
		expect(await useReminders().setEnabled(true)).toBe(true);

		expect(mocks.storage.get("reminders.7")).toBe("true");
		expect(mocks.schedule).toHaveBeenCalledTimes(1);
		expect(mocks.schedule.mock.calls[0][0].notifications).toHaveLength(1);
		expect(mocks.schedule.mock.calls[0][0].notifications[0].id).toBe(REMINDER_ID);

		clearNuxtState();
		usePlayer().player.value = player();

		expect(await useReminders().ensureLoaded()).toBe(true);
	});

	it("stays off when the phone refuses notifications", async () => {
		mocks.permission = "prompt";
		mocks.requested = "denied";

		expect(await useReminders().setEnabled(true)).toBe(false);
		expect(useReminders().enabled.value).toBe(false);
		expect(mocks.schedule).not.toHaveBeenCalled();
	});

	it("cancels the reminder when switched off, on logout and on account deletion", async () => {
		await useReminders().setEnabled(true);
		await useReminders().setEnabled(false);

		expect(mocks.cancel).toHaveBeenLastCalledWith({ notifications: [{ id: REMINDER_ID }] });
		expect(mocks.storage.get("reminders.7")).toBe("false");

		await useReminders().setEnabled(true);
		mocks.cancel.mockClear();
		await useReminders().reset();

		expect(mocks.cancel).toHaveBeenCalledTimes(1);
		expect(useReminders().enabled.value).toBe(false);

		await useReminders().discard();

		expect(mocks.storage.has("reminders.7")).toBe(false);
	});

	it("does nothing outside the Android app", async () => {
		mocks.native = false;

		expect(await useReminders().setEnabled(true)).toBe(false);
		expect(mocks.schedule).not.toHaveBeenCalled();
		expect(mocks.cancel).not.toHaveBeenCalled();
	});
});
