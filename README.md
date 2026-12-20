# Web Content Migration Workbench

Turn authorized HTML page collections into a migration review. Extract titles, descriptions, headings, text, links and image references. Map old URLs to a new HTTPS base, flag target collisions and noindex pages, and export redirect and link review CSVs with a JSON report.

## Try it

Open https://web-content-migration-workbench.pages.dev/ for a free local preview of up to three supplied pages. The browser processes the pasted HTML locally. The example can be edited directly. Unmapped internal links are candidates for review and have not been checked for HTTP errors.

The MCP endpoint is https://web-content-migration-workbench.pages.dev/mcp . Free tools accept up to three supplied pages. The paid POST /v1/pack endpoint accepts up to twelve supplied pages or six explicitly authorized public HTTPS URLs from one origin. The scan respects robots.txt, rejects redirects, uses bounded reads and timeouts, and does not send credentials or execute JavaScript. Sites that require authentication or rendering are unsupported. Only scan sites you have permission to access.

Example request body

```json
{
  "destination": "https://new.example/blog/",
  "pages": [
    {"url":"https://old.example/guide","html":"<title>Guide</title><main><a href='/faq'>FAQ</a></main>"},
    {"url":"https://old.example/faq","html":"<title>FAQ</title><main>Answers</main>","targetPath":"questions"}
  ]
}
```

For a live scan, replace pages with `"urls":["https://your-public-site.org/guide"],"authorized":true`. Individual scan failures appear in the report when at least one page succeeds. Redirect suggestions require human review before deployment. The tool does not modify your site.

## Payments

The paid batch costs 30 USDC on Base through x402. GET /payments lists the configured wallet and manual payment contact methods. Manual delivery requires arrangement. Stripe checkout endpoints require the STUDIO_STRIPE_SECRET_KEY Worker secret and verify the request hash against the paid checkout session. Without that secret they return 503. Payment infrastructure and Cloudflare usage may incur provider fees or usage charges.

## Development

Run `npm ci`, `npm test` and `npm run build:pages`. Deploy with `npx wrangler pages deploy pages --project-name web-content-migration-workbench --branch main`. Configure secrets through the Cloudflare dashboard or Wrangler. The Worker uses the public fetch routing compatibility flag. Review Cloudflare billing and limits before enabling production traffic.

## License

MIT. See LICENSE and THIRD_PARTY_NOTICES.md for dependencies and attribution.
