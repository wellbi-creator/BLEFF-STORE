# Telegram Stars payment lifecycle

All digital goods sold inside the Telegram Mini App are charged in Telegram Stars using currency code XTR.

## Trusted flow

1. The Mini App sends raw Telegram initData and a product/variant identifier to the backend.
2. The backend verifies the initData signature and freshness, loads the current active product and price, validates required recipient fields, and creates a pending order snapshot.
3. The backend creates an invoice in XTR. The client never supplies the trusted amount.
4. On pre-checkout, the bot revalidates the stored order owner, currency, amount, and pending state before answering Telegram.
5. Only a verified successful_payment update marks the order paid.
6. Store Telegram charge identifiers with a unique constraint and process webhook updates idempotently.
7. Notify the owner and move the order to manual processing.
8. Fulfillment and status changes are recorded as append-only order events.

## Refunds and support

Refunds are a separate privileged operation. Verify ownership and charge identifiers, require recent admin re-authentication, call Telegram's refund method from the server, and record the result. Provide /paysupport, clear terms, and a published refund/support policy.

## Never

- Trust a Mini App redirect as proof of payment.
- Mark an order paid from pre_checkout_query.
- Trust client-calculated prices or totals.
- Process the same successful payment twice.
- Request customer passwords, login codes, recovery phrases, or account access.
