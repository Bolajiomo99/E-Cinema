-- Live payments: the moment the site first ran with live payment keys. Everything paid before it
-- was test money (PayPal sandbox, Paystack and Flutterwave test keys), so studio payouts, shop
-- instalments and refunds leave those seats alone. One row at most; it is never moved.
CREATE TABLE IF NOT EXISTS payment_mode (
  id         boolean PRIMARY KEY DEFAULT true CHECK (id),
  live_since timestamptz NOT NULL DEFAULT now()
);
