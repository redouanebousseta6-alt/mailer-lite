FROM alpine:3.19

# Install Postfix
RUN apk add --no-cache postfix postfix-lmtp

# Copy configuration
COPY main.cf /etc/postfix/main.cf.template
COPY master.cf /etc/postfix/master.cf
COPY entrypoint.sh /entrypoint.sh

RUN chmod +x /entrypoint.sh

EXPOSE 25

ENTRYPOINT ["/entrypoint.sh"]
CMD ["postfix", "start-fg"]
