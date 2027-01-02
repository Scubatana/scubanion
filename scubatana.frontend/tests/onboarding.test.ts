import { describe, expect, it } from "vitest";
import { birthDateError, birthDateReady, codeDigits, datePartsOf, isEmail, isoBirthDate, pseudoReady, stepOfField } from "~/utils/onboarding";

const today = new Date(2026, 11, 8);

describe("onboarding rules", () => {
	it("recognises an email address", () => {
		expect(isEmail(" lea@scubanion.fr ")).toBe(true);
		expect(isEmail("lea@scubanion")).toBe(false);
		expect(isEmail("lea")).toBe(false);
		expect(isEmail("lea@mail.scubanion.fr")).toBe(true);
	});

	it("refuses an email address whose domain has an empty part", () => {
		expect(isEmail("lea@scubanion..fr")).toBe(false);
		expect(isEmail("lea@.scubanion.fr")).toBe(false);
		expect(isEmail("lea@scubanion.fr.")).toBe(false);
	});

	it("checks a very long address without slowing down", () => {
		const started = performance.now();

		expect(isEmail(`lea@${".".repeat(50000)}@`)).toBe(false);
		expect(performance.now() - started).toBeLessThan(200);
	});

	it("keeps only the six digits of a pasted code", () => {
		expect(codeDigits("Code : 084 673")).toBe("084673");
		expect(codeDigits("12345678")).toBe("123456");
	});

	it("accepts a pseudo between 3 and 20 characters", () => {
		expect(pseudoReady("  No ")).toBe(false);
		expect(pseudoReady("Noe")).toBe(true);
		expect(pseudoReady("x".repeat(21))).toBe(false);
	});

	it("builds the date sent to the server from the three boxes", () => {
		expect(isoBirthDate({ day: "5", month: "3", year: "2004" })).toBe("2004-03-05");
		expect(isoBirthDate({ day: "31", month: "02", year: "2004" })).toBeNull();
		expect(isoBirthDate({ day: "05", month: "03", year: "04" })).toBeNull();
		expect(datePartsOf("2004-03-05")).toEqual({ day: "05", month: "03", year: "2004" });
		expect(datePartsOf(null)).toEqual({ day: "", month: "", year: "" });
	});

	it("explains a wrong birth date only once the year is typed", () => {
		expect(birthDateError({ day: "31", month: "02", year: "20" }, today)).toBe("");
		expect(birthDateError({ day: "31", month: "02", year: "2004" }, today)).toBe("Cette date n'existe pas.");
		expect(birthDateError({ day: "01", month: "01", year: "1900" }, today)).toBe("Vérifie l'année.");
		expect(birthDateError({ day: "09", month: "12", year: "2011" }, today)).toBe("Il faut avoir au moins 15 ans pour jouer.");
		expect(birthDateReady({ day: "08", month: "12", year: "2011" }, today)).toBe(true);
	});

	it("knows which step holds each field", () => {
		expect(stepOfField("pseudo")).toBe(0);
		expect(stepOfField("birth_date")).toBe(1);
		expect(stepOfField("ambition")).toBe(3);
		expect(stepOfField("other")).toBe(-1);
	});
});
