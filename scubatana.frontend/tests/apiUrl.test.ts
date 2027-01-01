import { describe, expect, it } from "vitest";
import { withoutTrailingSlashes } from "~/utils/apiUrl";

describe("withoutTrailingSlashes", () => {
	it.each([
		["https://api.example.com", "https://api.example.com"],
		["https://api.example.com/", "https://api.example.com"],
		["https://api.example.com///", "https://api.example.com"],
		["https://api.example.com/v1/", "https://api.example.com/v1"],
		["///", ""],
		["", ""]
	])("turns %j into %j", (url, expected) => {
		expect(withoutTrailingSlashes(url)).toBe(expected);
	});

	it("stays fast on a very long run of slashes followed by another character", () => {
		const url = `${"/".repeat(200000)}a`;
		const start = performance.now();

		expect(withoutTrailingSlashes(url)).toBe(url);
		expect(performance.now() - start).toBeLessThan(500);
	});
});
