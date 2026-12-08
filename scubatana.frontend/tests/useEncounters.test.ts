import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "~/utils/apiError";
import { LOCATION_CONSENT_REQUIRED, meetErrorMessage, meetMessage } from "~/utils/encounters";
import { LOCATION_REQUIRED } from "~/utils/geolocation";

const { httpRequest, storage, currentPosition } = vi.hoisted(() => ({
	httpRequest: vi.fn(),
	storage: new Map<string, string>(),
	currentPosition: vi.fn()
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

vi.mock("~/utils/geolocation", async (importOriginal) => ({
	...(await importOriginal<typeof import("~/utils/geolocation")>()),
	currentPosition
}));

const here = { latitude: 43.6953, longitude: 7.2806, accuracy_m: 9, mocked: false, recorded_at: "2026-12-08T14:00:00.000Z" };

function allowLocation(allowed: boolean): void {
	storage.set("consents.7", JSON.stringify({ steps: false, location: allowed }));
}

function meetCall(): [string, string, Record<string, string>, Record<string, unknown>] | undefined {
	return httpRequest.mock.calls.find(([method, url]) => method === "POST" && String(url).endsWith("/me/encounters"));
}

describe("encounter messages", () => {
	it("celebrates a new encounter and says when it was already counted today", () => {
		expect(meetMessage({ player: { pseudo: "Noe" }, met_at: "2026-12-08T14:00:00+01:00", new: true })).toBe("Rencontre avec Noe validée !");
		expect(meetMessage({ player: { pseudo: "Noe" }, met_at: "2026-12-08T14:00:00+01:00", new: false })).toBe("Ta rencontre avec Noe est déjà comptée pour aujourd'hui.");
	});

	it("shows the reason given by the server for a refused encounter", () => {
		const tooFar = "Vous semblez trop loin l'un de l'autre : rapprochez-vous, puis scanne à nouveau.";
		const expired = "Ce QR code n'est plus valable. Demande à l'autre joueur de l'afficher à nouveau.";

		expect(meetErrorMessage(new ApiError(422, "Certaines informations sont incorrectes.", { position: tooFar }))).toBe(tooFar);
		expect(meetErrorMessage(new ApiError(422, "Certaines informations sont incorrectes.", { token: expired }))).toBe(expired);
		expect(meetErrorMessage(new ApiError(409, "Complète ton profil avant de valider une rencontre."))).toBe("Complète ton profil avant de valider une rencontre.");
		expect(meetErrorMessage(new Error(LOCATION_CONSENT_REQUIRED))).toBe(LOCATION_CONSENT_REQUIRED);
		expect(meetErrorMessage("???")).toBe("Une erreur est survenue. Réessaie.");
	});
});

describe("useEncounters", () => {
	beforeEach(async () => {
		httpRequest.mockReset();
		currentPosition.mockReset();
		storage.clear();
		clearNuxtState();
		await useSession().open("jeton-1", true, 7);
		usePlayer().player.value = {
			id: 7,
			email: "lea@example.com",
			pseudo: "Lea",
			birth_date: "2004-05-12",
			gender: null,
			ambition: "meet_people",
			profile_completed: true,
			stats: { total_steps: 0, quests_done: 0, friends_count: 0 }
		};
		httpRequest.mockImplementation(async (method: string, url: string) => {
			if (method === "POST" && url.endsWith("/me/encounters")) {
				return { status: 201, data: { player: { pseudo: "Noe" }, met_at: "2026-12-08T14:00:00+01:00", new: true } };
			}

			return { status: 200, data: { quests: [] } };
		});
	});

	it("fetches my encounter QR", async () => {
		httpRequest.mockResolvedValueOnce({ status: 200, data: { token: "jeton-qr", expires_at: "2026-12-08T14:01:00+01:00" } });

		await expect(useEncounters().fetchQr()).resolves.toEqual({ token: "jeton-qr", expires_at: "2026-12-08T14:01:00+01:00" });
		expect(httpRequest.mock.calls[0][1]).toMatch(/\/api\/me\/encounters\/qr$/);
	});

	it("sends the scanned token with my current position", async () => {
		allowLocation(true);
		currentPosition.mockResolvedValue(here);

		const result = await useEncounters().meet("  jeton-de-noe ");

		expect(result.player.pseudo).toBe("Noe");
		expect(meetCall()?.[3]).toEqual({ token: "jeton-de-noe", ...here });
	});

	it("refuses to meet without the location consent and never calls the server", async () => {
		allowLocation(false);

		await expect(useEncounters().meet("jeton-de-noe")).rejects.toThrow(LOCATION_CONSENT_REQUIRED);
		expect(currentPosition).not.toHaveBeenCalled();
		expect(meetCall()).toBeUndefined();
	});

	it("still asks the server when the phone cannot locate itself, so it can use the last position", async () => {
		allowLocation(true);
		currentPosition.mockRejectedValue(new Error(LOCATION_REQUIRED));

		await useEncounters().meet("jeton-de-noe");

		expect(meetCall()?.[3]).toEqual({ token: "jeton-de-noe" });
	});

	it("passes on the refusal of the server", async () => {
		allowLocation(true);
		currentPosition.mockResolvedValue(here);
		httpRequest.mockResolvedValueOnce({ status: 422, data: { message: "Certaines informations sont incorrectes.", errors: { position: ["Vous semblez trop loin l'un de l'autre : rapprochez-vous, puis scanne à nouveau."] } } });

		const failure = useEncounters().meet("jeton-de-noe");

		await expect(failure).rejects.toBeInstanceOf(ApiError);
		expect(meetErrorMessage(await failure.catch((error: unknown) => error))).toBe("Vous semblez trop loin l'un de l'autre : rapprochez-vous, puis scanne à nouveau.");
	});
});
