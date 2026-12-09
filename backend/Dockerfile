FROM php:8.2-cli

# Install system deps (+ OPcache: compiled PHP stays in memory instead of being re-read on every request)
RUN apt-get update && apt-get install -y \
    git \
    unzip \
    libzip-dev \
    libpng-dev \
    libonig-dev \
    libxml2-dev \
    libpq-dev \
    default-mysql-client \
    && docker-php-ext-install pdo_mysql pdo_pgsql pgsql zip opcache \
    && rm -rf /var/lib/apt/lists/*

# OPcache settings. enable_cli is needed because the server below runs on the CLI.
# validate_timestamps=0: the code never changes inside a running container (a deploy builds a new one).
RUN { \
      echo "opcache.enable=1"; \
      echo "opcache.enable_cli=1"; \
      echo "opcache.memory_consumption=128"; \
      echo "opcache.interned_strings_buffer=16"; \
      echo "opcache.max_accelerated_files=20000"; \
      echo "opcache.validate_timestamps=0"; \
    } > /usr/local/etc/php/conf.d/opcache.ini

# Install Composer
COPY --from=composer:latest /usr/bin/composer /usr/bin/composer

WORKDIR /var/www

# Copy Laravel
COPY . .

# Install PHP deps
RUN composer install --no-dev --optimize-autoloader

# Prepare Laravel
RUN mkdir -p storage/framework/cache/data \
             storage/framework/sessions \
             storage/framework/views \
             storage/logs \
             bootstrap/cache \
    && chmod -R 775 storage bootstrap/cache
RUN php artisan storage:link || true

# 4 worker processes, so requests are served side by side instead of one at a time.
ENV PHP_CLI_SERVER_WORKERS=4

EXPOSE 10000

# config/route/event caches are built at start-up, when Render's environment variables are available.
CMD php artisan migrate --force \
    && php artisan config:cache \
    && php artisan route:cache \
    && php artisan event:cache \
    && php -S 0.0.0.0:10000 -t public
