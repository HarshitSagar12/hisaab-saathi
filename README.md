# Hisaab Saathi · हिसाब साथी

Concept demo for **Vyapar Sahayak × Jagriti** (Case Union 4.0): a WhatsApp-style credit (udhaar) ledger for shops and traders that sell on credit in Purvanchal.

- Languages: Hindi, Bhojpuri, Awadhi, Urdu, English (switch at top right, or open with `#bho`, `#awa`, `#ur`, `#en`).
- Flow: notebook scan → record credit by voice/text/tap → record payment → send statement from the owner's own WhatsApp in the customer's language → customer pays by UPI (mock) → owner confirms → 8 pm summary.
- Static site, no build step, no API keys. Voice uses the browser's Web Speech API (best in Chrome). All data is fictional and stored only in the visitor's browser.
- Bhojpuri, Awadhi and Urdu copy is a draft for native-speaker review.

Hosting: GitHub Pages from the `main` branch root (static, no build). Voice needs Chrome or Edge; the microphone prompt appears on first tap.
