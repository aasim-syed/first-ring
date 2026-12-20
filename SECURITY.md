# Security

First Ring is a **training simulation**. It is not connected to any emergency service.

- Never commit `.env.local` or API keys. `.env.example` lists the variables and is safe to share.
- `SKIP_TWILIO_SIGNATURE=1` is a local-development flag and is ignored when `NODE_ENV=production`.
- ConversationRelay sockets are authenticated with an HMAC-signed call id (`APP_SECRET`).
- Found a vulnerability? Please open a private security advisory on GitHub instead of a public issue.
