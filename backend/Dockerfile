FROM php:8.5-fpm-alpine

WORKDIR /var/www/html

RUN apk add --no-cache \
    postgresql-dev \
    libzip-dev \
    libpng-dev \
    libjpeg-turbo-dev \
    freetype-dev \
    icu-dev \
    oniguruma-dev \
    $PHPIZE_DEPS \
    && docker-php-ext-configure gd --with-freetype --with-jpeg \
    && docker-php-ext-install \
        pdo_pgsql \
        pgsql \
        mbstring \
        bcmath \
        gd \
        zip \
    && apk del $PHPIZE_DEPS

COPY --from=composer:2 /usr/bin/composer /usr/bin/composer
COPY uploads.ini /usr/local/etc/php/conf.d/uploads.ini

COPY . .

RUN if [ -f composer.json ]; then composer install --no-interaction --no-dev --optimize-autoloader --no-scripts; fi

RUN chown -R www-data:www-data /var/www/html/storage /var/www/html/bootstrap/cache 2>/dev/null || true

EXPOSE 9000

# storage/ and bootstrap/cache/ are bind-mounted at runtime (dev bind-mount
# on the host, or a git checkout in prod), which shadows the chown above
# with whatever ownership the mounted directory already has. Re-apply
# both on every start so www-data/PHP-FPM can always write there: logs,
# and the images of the maps.
CMD ["sh", "-c", "chown -R www-data:www-data storage; chmod -R ug+rwX storage bootstrap/cache && exec php-fpm"]
