#!/bin/sh
set -e

# Default values
MAIL_DOMAINS="${MAIL_DOMAINS:-example.com}"
LMTP_HOST="${LMTP_HOST:-lmtp}"
LMTP_PORT="${LMTP_PORT:-2525}"

# Get first domain for myhostname
FIRST_DOMAIN=$(echo "$MAIL_DOMAINS" | cut -d',' -f1 | tr -d ' ')

echo "Configuring Postfix..."
echo "  Domains: $MAIL_DOMAINS"
echo "  LMTP: $LMTP_HOST:$LMTP_PORT"

# Replace placeholders in main.cf
sed -e "s/MAIL_DOMAIN_PLACEHOLDER/$FIRST_DOMAIN/g" \
    -e "s/MAIL_DOMAINS_PLACEHOLDER/$MAIL_DOMAINS/g" \
    -e "s/LMTP_HOST_PLACEHOLDER/$LMTP_HOST/g" \
    -e "s/LMTP_PORT_PLACEHOLDER/$LMTP_PORT/g" \
    /etc/postfix/main.cf.template > /etc/postfix/main.cf

# Create required directories
mkdir -p /var/spool/postfix
mkdir -p /var/lib/postfix

# Set permissions
chown -R postfix:postfix /var/spool/postfix
chown -R postfix:postfix /var/lib/postfix

# Initialize postfix aliases
newaliases 2>/dev/null || true

echo "Postfix configuration complete."

# Execute command
exec "$@"
