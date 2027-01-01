import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const manifest = readFileSync("android/app/src/main/AndroidManifest.xml", "utf8");
const styles = readFileSync("assets/css/app.css", "utf8");

function layer(selector: string): number {
	const rule = styles.slice(styles.indexOf(`\n${selector} {`)).split("}")[0];

	return Number(/z-index: (\d+)/.exec(rule)?.[1]);
}

describe("déclarations Android", () => {
	it("declares the camera app, otherwise Capacitor does not see it and opens the gallery", () => {
		expect(/<queries>[\s\S]*<\/queries>/.exec(manifest)?.[0]).toContain("android.media.action.IMAGE_CAPTURE");
	});
});

describe("superposition des fenêtres", () => {
	it("keeps the permission window above the sheets", () => {
		expect(layer(".prompt-backdrop")).toBeGreaterThan(layer(".sheet-backdrop"));
	});
});
