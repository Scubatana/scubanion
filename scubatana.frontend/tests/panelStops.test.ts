import { describe, expect, it } from "vitest";
import { floatingOpacity, nearestSnap, neighborSnap, panelStops, resistedHeight, settleDuration, settleSnap, tappedSnap, upwardSpeed } from "~/utils/snapPanel";

const stops = { collapsed: 60, middle: 300, open: 600 };

describe("calculs du panneau", () => {
	it("spreads the three stops over the free space", () => {
		expect(panelStops({ available: 600, header: 60, content: null, reserved: 170 })).toEqual({ collapsed: 60, middle: 270, open: 600 });
	});

	it("fits the middle stop to a card, without going past the open stop", () => {
		expect(panelStops({ available: 600, header: 60, content: 120, reserved: 170 }).middle).toBe(180);
		expect(panelStops({ available: 200, header: 60, content: 400, reserved: 170 })).toEqual({ collapsed: 60, middle: 200, open: 200 });
	});

	it("never opens smaller than its header when the keyboard leaves no room", () => {
		expect(panelStops({ available: 20, header: 60, content: null, reserved: 170 })).toEqual({ collapsed: 60, middle: 60, open: 60 });
	});

	it("follows the finger between the stops and resists past the edges", () => {
		expect(resistedHeight(420, stops)).toBe(420);
		expect(resistedHeight(700, stops)).toBe(620);
		expect(resistedHeight(10, stops)).toBe(50);
	});

	it("measures the speed over the last moments only", () => {
		expect(upwardSpeed([{ y: 900, time: 0 }, { y: 500, time: 1000 }, { y: 460, time: 1040 }])).toBe(1);
		expect(upwardSpeed([])).toBe(0);
		expect(upwardSpeed([{ y: 500, time: 10 }])).toBe(0);
	});

	it("settles on the nearest stop after a slow move", () => {
		expect(nearestSnap(170, stops)).toBe("collapsed");
		expect(settleSnap(190, 0, stops)).toBe("middle");
		expect(settleSnap(440, 0, stops)).toBe("middle");
		expect(settleSnap(460, 0, stops)).toBe("open");
	});

	it("goes to the next stop in the direction of a quick move", () => {
		expect(settleSnap(80, 1, stops)).toBe("middle");
		expect(settleSnap(310, 1, stops)).toBe("open");
		expect(settleSnap(590, -1, stops)).toBe("middle");
		expect(settleSnap(290, -1, stops)).toBe("collapsed");
		expect(settleSnap(620, 1, stops)).toBe("open");
		expect(settleSnap(50, -1, stops)).toBe("collapsed");
	});

	it("moves one stop at a time with a tap or the arrows", () => {
		expect([tappedSnap("collapsed"), tappedSnap("middle"), tappedSnap("open")]).toEqual(["middle", "open", "collapsed"]);
		expect(neighborSnap("open", 1)).toBe("open");
		expect(neighborSnap("collapsed", -1)).toBe("collapsed");
	});

	it("keeps the animation short, and fades what has no room left", () => {
		expect(settleDuration(0)).toBe(180);
		expect(settleDuration(-5000)).toBe(360);
		expect([floatingOpacity(200, 160), floatingOpacity(120, 160), floatingOpacity(40, 160), floatingOpacity(0, 0)]).toEqual([1, 0.5, 0, 1]);
	});
});
