#!/bin/sh
set -e

MAIL_DOMAINS="${MAIL_DOMAINS:-omail.best}"
LMTP_HOST="${LMTP_HOST:-mailer-lmtp}"
LMTP_PORT="${LMTP_PORT:-2525}"

FIRST_DOMAIN=$(echo "$MAIL_DOMAINS" | cut -d',' -f1 | tr -d ' ')

echo "Configuring Postfix for domains: $MAIL_DOMAINS"

sed -e "s/MAIL_DOMAIN_PLACEHOLDER/$FIRST_DOMAIN/g" \
    -e "s/MAIL_DOMAINS_PLACEHOLDER/$MAIL_DOMAINS/g" \
    -e "s/LMTP_HOST_PLACEHOLDER/$LMTP_HOST/g" \
    -e "s/LMTP_PORT_PLACEHOLDER/$LMTP_PORT/g" \
    /etc/postfix/main.cf.template > /etc/postfix/main.cf

mkdir -p /var/spool/postfix /var/lib/postfix
chown -R postfix:postfix /var/spool/postfix /var/lib/postfix
newaliases 2>/dev/null || true

echo "Postfix ready."
exec "$@"
