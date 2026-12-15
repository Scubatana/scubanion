/**
 * Consentements RGPD explicites pour la captation des capteurs de l'appareil (pas et géolocalisation).
 *
 * Fonctionnement (docs/cahier-des-charges.md § 6.5) :
 * - Les consentements sont activés par défaut ; l'accord explicite reste la fenêtre d'autorisation du téléphone,
 *   sans laquelle rien n'est capté.
 * - Le consentement est rattaché à l'appareil local et au joueur (clé consents.<playerId>),
 *   car l'accès aux capteurs matériels est propre à chaque terminal physique.
 * - Tout consentement peut être révoqué à tout moment depuis les paramètres (/parametres),
 *   et il repasse à non tant que le téléphone refuse l'autorisation.
 */
export interface PrivacyConsents {
	steps: boolean;
	location: boolean;
}

export function defaultConsents(): PrivacyConsents {
	return { steps: true, location: true };
}

export function parseConsents(raw: string | null): PrivacyConsents {
	if (raw === null) {
		return defaultConsents();
	}

	try {
		const parsed = JSON.parse(raw) as Partial<PrivacyConsents> | null;

		return {
			steps: typeof parsed?.steps === "boolean" ? parsed.steps : true,
			location: typeof parsed?.location === "boolean" ? parsed.location : true
		};
	} catch {
		return defaultConsents();
	}
}
