<?php

namespace App\Support;

use Symfony\Component\HttpFoundation\Response;

class FrameworkErrorMessage
{
	private const UNAUTHORIZED_ACTION = 'This action is unauthorized.';

	public static function replacing(int $status, string $message): ?string
	{
		return match (true) {
			$status === Response::HTTP_UNAUTHORIZED => 'Ta session a expiré. Reconnecte-toi.',
			$status === Response::HTTP_FORBIDDEN && $message === self::UNAUTHORIZED_ACTION => "Cette action ne t'est pas permise.",
			$status === Response::HTTP_NOT_FOUND => "Cet élément n'existe plus ou n'est plus disponible.",
			$status === Response::HTTP_METHOD_NOT_ALLOWED => "Cette action n'est pas possible.",
			$status === Response::HTTP_TOO_MANY_REQUESTS => 'Trop de tentatives. Réessaie dans un moment.',
			$status >= Response::HTTP_INTERNAL_SERVER_ERROR && ! config('app.debug') => 'Une erreur est survenue. Réessaie.',
			default => null,
		};
	}
}
