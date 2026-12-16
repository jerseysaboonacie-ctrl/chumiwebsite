Mon Nov 30 18:05:59 +07 2026
Fresh copy qaV2/clean of current project; baseline hashes start.sha
- round1 diff read. Tests only strengthened (removed lines are imports / THAI regex). src/content/menu.json, shop.json, public/img unchanged from round 0.
- cand NEW: qr.saveFailed tells customer to copy name+amount into bank app, but PromptPay ID is never shown => dead end (contract 0.13d wording, lead)
- cand NEW: refund on closing prepared order fails (storage full): message "could not be recorded" & stamps lost (9.5)
