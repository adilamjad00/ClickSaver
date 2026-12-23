# Selling Pro

Pro is open to everyone until `billing.config.json` holds both an organization ID and a checkout link. The code for buying,
activating and moving a licence is in place and covered by unit tests with a fake payment server. It has **not** been tried
against Polar itself, so do step 4.

1. Create a [Polar](https://polar.sh) account and organization. Check first that it pays out to your country.
2. Create a one-time product, "ClickSaver Pro", $9. Add the **License keys** benefit. An activation limit of 3 lets a buyer
   use a few computers; the extension frees a slot when they press Remove.
3. Create a checkout link for the product. Its success page can point to `/support/`.
4. Try it in Polar's sandbox first: set `api` to `https://sandbox-api.polar.sh`, use the sandbox organization ID and link,
   run `npm run build`, load `dist/`, buy with a test card, activate, remove, activate again.
5. Put the live values in `billing.config.json`:

   ```json
   {
     "provider": "polar",
     "api": "https://api.polar.sh",
     "organizationId": "your organization ID",
     "checkoutUrl": "your checkout link",
     "price": "$9"
   }
   ```

6. Add the refund terms and your contact address to `web/terms/index.html`, and change the Pro paragraph in
   `web/privacy/index.html` from "not on sale yet".
7. Raise the version, run `npm run release`, upload the ZIP and deploy the website.

The organization ID and checkout link are public values. Never put a Polar access token in this file.

Before selling, decide what early-access users keep. The website says that anything set up before then keeps working:
existing shortcuts still run, and new use of Pro features needs a key.

Also decide about backups: downloading one is free, but importing it counts as Pro. If you want free users to restore their own
backup, that needs a small code change before you start selling.
