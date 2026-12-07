#!/bin/sh
set -e

if [ -z "$APP_KEY" ]; then
	echo "APP_KEY manquante : la générer avec « php artisan key:generate --show » et la renseigner dans le .env racine." >&2
	exit 1
fi

php artisan optimize

# Les migrations et les comptes du broker ne sont pas lancés ici, mais par le service migrate du compose.

chown -R www-data:www-data storage bootstrap/cache

exec "$@"
