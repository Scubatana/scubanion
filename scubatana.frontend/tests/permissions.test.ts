import { beforeEach, describe, expect, it, vi } from "vitest";
import { accessOf, openSensorSettings, sensorAccess } from "~/utils/permissions";

const { positionPermission, positionAccess, openLocationSettings, stepSensorAvailable, stepPermission, stepPermissionGranted, openStepSettings } = vi.hoisted(() => ({
	positionPermission: vi.fn(),
	positionAccess: vi.fn(),
	openLocationSettings: vi.fn(),
	stepSensorAvailable: vi.fn(),
	stepPermission: vi.fn(),
	stepPermissionGranted: vi.fn(),
	openStepSettings: vi.fn()
}));

vi.mock("~/utils/geolocation", async (importOriginal) => ({
	...(await importOriginal<typeof import("~/utils/geolocation")>()),
	positionPermission,
	positionAccess,
	openLocationSettings
}));

vi.mock("~/utils/stepCounter", async (importOriginal) => ({
	...(await importOriginal<typeof import("~/utils/stepCounter")>()),
	stepSensorAvailable,
	stepPermission,
	stepPermissionGranted,
	openStepSettings
}));

describe("sensor permissions", () => {
	beforeEach(() => {
		vi.resetAllMocks();
		stepSensorAvailable.mockResolvedValue(true);
	});

	it("treats every unknown state as a refusal", () => {
		expect(["granted", "unsupported", "prompt", "denied", "prompt-with-rationale"].map(accessOf)).toEqual(["granted", "unsupported", "prompt", "denied", "denied"]);
	});

	it("reads the position permission without asking the player", async () => {
		positionPermission.mockResolvedValue("prompt");

		expect(await sensorAccess("location", false)).toBe("prompt");
		expect(positionAccess).not.toHaveBeenCalled();
	});

	it("does not ask again for a permission already given", async () => {
		positionPermission.mockResolvedValue("granted");

		expect(await sensorAccess("location", true)).toBe("granted");
		expect(positionAccess).not.toHaveBeenCalled();
	});

	it.each([["granted", "granted"], ["denied", "denied"]])("asks for the position and reports the answer: %s", async (answer, expected) => {
		positionPermission.mockResolvedValue("prompt");
		positionAccess.mockResolvedValue(answer);

		expect(await sensorAccess("location", true)).toBe(expected);
		expect(positionAccess).toHaveBeenCalledWith(true);
	});

	it.each([[true, "granted"], [false, "denied"]])("asks for the steps and reports the answer: %s", async (answer, expected) => {
		stepPermission.mockResolvedValue("prompt");
		stepPermissionGranted.mockResolvedValue(answer);

		expect(await sensorAccess("steps", true)).toBe(expected);
	});

	it("says the steps are unsupported on a phone without the sensor", async () => {
		stepSensorAvailable.mockResolvedValue(false);

		expect(await sensorAccess("steps", true)).toBe("unsupported");
		expect(stepPermission).not.toHaveBeenCalled();
		expect(stepPermissionGranted).not.toHaveBeenCalled();
	});

	it("opens the settings of the right sensor", async () => {
		await openSensorSettings("location");

		expect(openLocationSettings).toHaveBeenCalledOnce();
		expect(openStepSettings).not.toHaveBeenCalled();

		await openSensorSettings("steps");

		expect(openStepSettings).toHaveBeenCalledOnce();
	});
});
