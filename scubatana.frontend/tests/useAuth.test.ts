import { mockNuxtImport } from "@nuxt/test-utils/runtime";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PENDING_EMAIL_TTL_MS } from "~/utils/pendingEmail";

const { httpRequest, navigateTo, storage, removedFolders, sensor } = vi.hoisted(() => ({
	sensor: { emit: null as ((count: number) => void) | null },
	httpRequest: vi.fn(),
	navigateTo: vi.fn(),
	storage: new Map<string, string>(),
	removedFolders: [] as string[]
}));

vi.mock("~/utils/http", () => ({ httpRequest }));

vi.mock("~/utils/stepCounter", () => ({
	stepSensorAvailable: async () => true,
	stepPermissionGranted: async () => true,
	watchSteps: async (onCount: (count: number) => void) => {
		sensor.emit = onCount;

		return async () => undefined;
	},
	readRecordedSteps: async () => []
}));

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

vi.mock("@capacitor/filesystem", () => ({
	Directory: { Data: "DATA" },
	Filesystem: {
		rmdir: async ({ path }: { path: string }) => {
			removedFolders.push(path);
		}
	}
}));

mockNuxtImport("navigateTo", () => navigateTo);

const newPlayer = {
	id: 1,
	email: "lea@example.com",
	pseudo: null,
	birth_date: null,
	gender: null,
	ambition: null,
	profile_completed: false,
	stats: { total_steps: 0, quests_done: 0, friends_count: 0 }
};

describe("useAuth", () => {
	beforeEach(() => {
		httpRequest.mockReset();
		navigateTo.mockReset();
		storage.clear();
		removedFolders.length = 0;
		clearNuxtState();
	});

	it("normalizes the email and remembers it for the verification screen", async () => {
		httpRequest.mockResolvedValue({ status: 204, data: null });
		const auth = useAuth();

		await auth.requestCode("  Lea@Example.COM ");

		expect(httpRequest.mock.calls[0][3]).toEqual({ email: "lea@example.com" });
		expect(auth.pendingEmail.value).toBe("lea@example.com");
	});

	it("finds the pending email again after the app was closed while the code was on its way", async () => {
		httpRequest.mockResolvedValue({ status: 204, data: null });
		await useAuth().requestCode("lea@example.com");
		clearNuxtState();

		const auth = useAuth();
		await auth.restorePendingEmail();

		expect(auth.pendingEmail.value).toBe("lea@example.com");
	});

	it("forgets the pending email once its code has expired", async () => {
		vi.useFakeTimers();
		httpRequest.mockResolvedValue({ status: 204, data: null });
		await useAuth().requestCode("lea@example.com");
		clearNuxtState();
		vi.advanceTimersByTime(PENDING_EMAIL_TTL_MS);

		const auth = useAuth();
		await auth.restorePendingEmail();
		vi.useRealTimers();

		expect(auth.pendingEmail.value).toBeNull();
	});

	it("keeps no pending email when the request fails", async () => {
		httpRequest.mockResolvedValue({ status: 422, data: { errors: { email: ["invalide"] } } });
		const auth = useAuth();

		await expect(auth.requestCode("pas-un-email")).rejects.toMatchObject({ status: 422 });

		expect(auth.pendingEmail.value).toBeNull();
	});

	it("opens the session with the profile flag returned by the server", async () => {
		const auth = useAuth();
		httpRequest.mockResolvedValueOnce({ status: 204, data: null });
		await auth.requestCode("lea@example.com");
		httpRequest.mockResolvedValueOnce({ status: 200, data: { token: "jeton-1", player: newPlayer } });

		await auth.verifyCode("123456", true);

		expect(httpRequest.mock.calls[1][3]).toEqual({ email: "lea@example.com", code: "123456", terms_accepted: true });
		expect(useSession().token.value).toBe("jeton-1");
		expect(useSession().profileCompleted.value).toBe(false);
		expect(storage.get("session.token")).toBe("jeton-1");
		expect(usePlayer().player.value?.email).toBe("lea@example.com");
		expect(auth.pendingEmail.value).toBeNull();
		expect(storage.has("auth.pendingEmail")).toBe(false);
	});

	it("opens no session when the code is refused", async () => {
		const auth = useAuth();
		httpRequest.mockResolvedValueOnce({ status: 204, data: null });
		await auth.requestCode("lea@example.com");
		httpRequest.mockResolvedValueOnce({ status: 422, data: { errors: { code: ["Ce code est incorrect ou expiré."] } } });

		await expect(auth.verifyCode("000000", true)).rejects.toMatchObject({ status: 422 });

		expect(useSession().token.value).toBeNull();
		expect(auth.pendingEmail.value).toBe("lea@example.com");
	});

	it("revokes the token on the server and clears the session on logout", async () => {
		await useSession().open("jeton-1", true);
		useQuests().quests.value = [{ id: 1, quest_id: 1, name: "Quête", description: null, icon: null, period: "once", expires_at: null, status: "active", step: 1, steps: 1, tasks: [], step_rewards: [], quest_rewards: [], rewards_to_claim: [] }];
		usePlayer().player.value = { ...newPlayer, profile_completed: true };
		httpRequest.mockResolvedValue({ status: 204, data: null });

		await useAuth().logout();

		expect(httpRequest.mock.calls[0][1]).toMatch(/\/api\/auth\/logout$/);
		expect(httpRequest.mock.calls[0][2].Authorization).toBe("Bearer jeton-1");
		expect(useSession().token.value).toBeNull();
		expect(usePlayer().player.value).toBeNull();
		expect(useQuests().quests.value).toEqual([]);
		expect(storage.size).toBe(0);
	});

	it("sends the last steps before the token is revoked on logout", async () => {
		await useSession().open("jeton-1", true);
		usePlayer().player.value = { ...newPlayer, profile_completed: true };
		const answer = { status: 200, data: { today: { date: "2026-10-13", steps: 0, goal: 5000 }, streak: null, total_steps: 0 } };
		httpRequest.mockResolvedValue(answer);
		await useSteps().start(true);
		sensor.emit?.(100);
		sensor.emit?.(150);
		await new Promise((resolve) => setTimeout(resolve, 0));
		sensor.emit?.(340);
		await new Promise((resolve) => setTimeout(resolve, 0));
		httpRequest.mockClear();

		await useAuth().logout();

		expect(httpRequest.mock.calls.map(([, url]) => String(url).slice(String(url).indexOf("/api")))).toEqual(["/api/me/steps", "/api/auth/logout"]);
		expect(httpRequest.mock.calls[0][2].Authorization).toBe("Bearer jeton-1");
		expect(httpRequest.mock.calls[0][3].days[0].steps).toBe(240);
	});

	it("stops counting for good even when counting starts again during the logout", async () => {
		await useSession().open("jeton-1", true);
		usePlayer().player.value = { ...newPlayer, profile_completed: true };
		httpRequest.mockImplementation(async (_method: string, url: string) => {
			if (url.endsWith("/auth/logout")) {
				await useSteps().start(true);
			}

			return { status: 204, data: null };
		});

		await useAuth().logout();

		expect(useSteps().status.value).toBe("idle");
	});

	it("clears the session on logout even when the server is unreachable", async () => {
		await useSession().open("jeton-1", true);
		httpRequest.mockRejectedValue(new TypeError("Failed to fetch"));

		await useAuth().logout();

		expect(useSession().token.value).toBeNull();
		expect(storage.size).toBe(0);
	});

	it("deletes the account on the server, then forgets everything kept on the phone", async () => {
		await useSession().open("jeton-1", true);
		usePlayer().player.value = { ...newPlayer, profile_completed: true };
		storage.set("steps.ledger.1", JSON.stringify({ days: { "2026-10-13": 300 } }));
		storage.set("quests.pending.1", JSON.stringify([{ questId: 1, taskId: 2, body: {} }]));
		storage.set("consents.1", JSON.stringify({ steps: false, location: false }));
		storage.set("passages.pending.1", JSON.stringify([{ token: "chateau-01.t3k2w0.AbCdEfGhIjKlMnOp", recorded_at: "2026-10-13T15:00:00.000Z", latitude: 43.69, longitude: 7.28 }]));
		storage.set("quests.album.1", JSON.stringify([{ id: "5-9-1", quest: "Souvenirs de balade", task: "Prends une photo", taken_at: "2026-10-13T15:00:00.000Z" }]));
		storage.set("steps.device", "telephone-de-lea");
		httpRequest.mockResolvedValue({ status: 204, data: null });

		await useAuth().deleteAccount();

		const [method, url, headers, body] = httpRequest.mock.calls[0];
		expect(method).toBe("DELETE");
		expect(url).toMatch(/\/api\/me\?confirm=1$/);
		expect(headers.Authorization).toBe("Bearer jeton-1");
		expect(body).toBeUndefined();
		expect(useSession().token.value).toBeNull();
		expect(usePlayer().player.value).toBeNull();
		expect([...storage.keys()]).toEqual(["steps.device"]);
		expect(removedFolders).toEqual(["souvenirs/1"]);
	});

	it("keeps the session and the local steps when the account could not be deleted", async () => {
		await useSession().open("jeton-1", true);
		usePlayer().player.value = { ...newPlayer, profile_completed: true };
		storage.set("steps.ledger.1", JSON.stringify({ days: { "2026-10-13": 300 } }));
		httpRequest.mockRejectedValue(new TypeError("Failed to fetch"));

		await expect(useAuth().deleteAccount()).rejects.toThrow();

		expect(useSession().token.value).toBe("jeton-1");
		expect(storage.has("steps.ledger.1")).toBe(true);
	});
});
