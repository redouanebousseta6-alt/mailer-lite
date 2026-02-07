#!/bin/bash
set -e

echo "=========================================="
echo "  MailerLite Production Deployment"
echo "=========================================="

# Step 1: Update the n8n Caddyfile to include MailerLite routes
echo ""
echo "[1/6] Updating Caddyfile..."

cat > /root/n8n-final/Caddyfile << 'CADDYEOF'
n8n.netto-brutto.com {
    reverse_proxy n8n:5678 {
        flush_interval -1
    }
}

app.omail.best {
    reverse_proxy mailer-web:3000
    header {
        X-Content-Type-Options nosniff
        X-Frame-Options DENY
        X-XSS-Protection "1; mode=block"
        Referrer-Policy strict-origin-when-cross-origin
    }
}

api.omail.best {
    reverse_proxy mailer-api:3001
    header {
        X-Content-Type-Options nosniff
    }
}
CADDYEOF

echo "  Caddyfile updated."

# Step 2: Build and start MailerLite containers
echo ""
echo "[2/6] Building MailerLite containers (this takes a few minutes)..."

cd /root/mailer-lite
docker compose -f docker-compose.prod.yml build

# Step 3: Start infrastructure first
echo ""
echo "[3/6] Starting database and Redis..."

docker compose -f docker-compose.prod.yml up -d mailer-postgres mailer-redis mailer-minio

echo "  Waiting for services to be healthy..."
sleep 15

# Step 4: Run database migrations
echo ""
echo "[4/6] Running database migrations..."

docker compose -f docker-compose.prod.yml run --rm mailer-api npx prisma migrate deploy
docker compose -f docker-compose.prod.yml run --rm mailer-api npx tsx prisma/seed.ts

# Step 5: Start all services
echo ""
echo "[5/6] Starting all MailerLite services..."

docker compose -f docker-compose.prod.yml up -d

# Step 6: Reload Caddy to pick up new routes
echo ""
echo "[6/6] Reloading Caddy..."

cd /root/n8n-final
docker compose restart caddy

echo ""
echo "=========================================="
echo "  Deployment Complete!"
echo "=========================================="
echo ""
echo "  Web UI:  https://app.omail.best"
echo "  API:     https://api.omail.best"
echo "  SMTP:    port 25 (receiving email)"
echo ""
echo "  Check status: docker ps"
echo "  Check logs:   docker logs mailer-api -f"
echo "=========================================="
