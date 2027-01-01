import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const config = JSON.parse(readFileSync("capacitor.config.json", "utf8"));
const styles = readFileSync("android/app/src/main/res/values/styles.xml", "utf8");

describe("barres système d'Android", () => {
	it("keeps dark icons over the light app, whatever the system theme", () => {
		expect(config.plugins?.SystemBars?.style).toBe("LIGHT");
	});

	it("keeps a light window behind the bars, whatever the system theme", () => {
		expect(styles).toContain('name="AppTheme.NoActionBar" parent="Theme.AppCompat.Light.NoActionBar"');
		expect(styles).not.toContain("DayNight");
	});
});
