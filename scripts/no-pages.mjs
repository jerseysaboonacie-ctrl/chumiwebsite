// The preview build takes orders from an unapproved draft menu, so it must never run on Cloudflare Pages.
if (process.env.CF_PAGES) { console.error("chumi-build: preview-on-cloudflare the preview build must never be deployed"); process.exit(1); }
