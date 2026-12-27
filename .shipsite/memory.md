# Site memory

<!-- site-memory/1 -->

What this site's agents (the engineer, its repairs, the designer and the maker) decided and learned, so a mistake fixed once stays fixed.
Every build, repair and design run reads it first. It is your file: edit, add or delete any line, and add sections of your own.
One line per entry: `- date · what — why: reason (from where)`.
An owner decision that relays your words reads `- date · intent — owner's words: "…" — examples, not rules: … — why: …`: your words kept verbatim, the intent in one sentence, and what you named only as an example.

## Owner decisions
- 2026-12-25 · Mount the unified Google sign-in bridge and verified Stripe relay modules in worker.mjs on the current code, sharing the site's fulfilment logic, without creating pages or changing pricing. — owner's words: "Mount the platform unified Google sign-in bridge and verified Stripe relay modules in worker.mjs on the current code (exact provided files), sharing the site fulfillment logic; never create pages or change pricing." — examples, not rules: never create pages; change pricing — why: The operator wants the sign-in and payment fulfilment wired in on the existing code without new pages or pricing edits. (from owner)

## Never do
_(none yet)_

## Product decisions
- 2026-12-17 · Google sign-in is wired in backend/auth.mjs (start/callback/me/logout/config, D1 sessions) and GOOGLE_CLIENT_ID/SECRET are on both Workers, but there is no visible sign-in entry: the site is free-first and a repair never — why: free-first is the one rule the build check/QA follow (no data-shipsite-google-login control, no /sign-in/ or /account/ routes). Production's live /api/auth/google/start still 303s home until that release; the dev Worker proves the new flow. (from run_2809bbf1-998)
- 2026-12-16 · 首页示例只在主动试听后出现，不改用户参数；成品图必须从当前混音峰值绘制。 — why: 用户要核对剪辑落点，固定示意波形无法反映静音、换版与实际文件。 (from run_1d655208-e38-design)

## Open issues
- 2026-12-26 · Live payments cannot go live until the shared relay gateway owner-payments-f85d35b0 registry includes prj_94814080-688 (host aiinstrumentalgenerator.com): its ingress/hosts maps list 16 other projects, POST /probe/prj_94 — why: Gateway script read from Cloudflare API 2026-12-26: 'prj_94814080-688' and 'aiinstrumentalgenerator.com' absent from entry.mjs maps; live probe curl returned 404. Site's catalog (4 products with correct metadata) and live Stripe bindings already in place. (from run_f5f3ac8f-3bf)
- 2026-12-26 · Production serves version ecb0d58a (old script: payStatus without project/products reading), while current code + restored PAYMENT_PROVIDER/PAYMENT_SECRET_KEY live only in undeployed versions; /api/pay/status answers key — why: Turns 1–6 of run: live status contradicted active-version bindings because secret-change versions (GOOGLE_* etc.) carry an older script; sha256 of latest upload (cd52e9a5…) ≠ active version etag (31e933d8…). Signed probe unverified: OWNER_RELAY_SECRET value is (from run_1be7f6e1-6b9)
- 2026-12-24 · 本站改动通道被仓库分支重置冲突拦住：任何 patch_site_source 都会在动文件前停止，直到仓库分支与线上版本重新对齐。 — why: 2026-12-22 至 12-24 连续六次同一失败，页面扩写无法开工；恢复前不要再重复提交同一改动。 (from dijiang:turn_2a493aca661d46398a9a)

## Lessons
- 2026-12-17 · Free-first site: /api/pay/checkout & /api/pay/portal intentionally 303 to /pricing/ (backend/api.mjs); no official Shipsite offline checkout fixtures exist in this environment and no payment test config is bound, so an o — why: checkoutfix1217 investigation: repo has no tests/fixtures dir, wrangler.toml has only preview/production D1 (no test binding), check_backend floor/resources empty, check_site_setup ownerNotAdded=[PAYMENT_SECRET_KEY,PAYMENT_TEST_SECRET_KEY] with no products/web (from run_425140f4-e69)
- 2026-12-17 · The Worker's /api/_site/events props allowlist must keep the kit's page_view props (entrance, referrer, utm_*, attempt_id, sample_code) and store id as 'evt_'+16 hex with the payload sid; stripping entrance made QA see " — why: Post-launch finding on ver_8f409026: D1 held page_view without entrance because backend/api.mjs filtered the prop out; after extending the allowlist a real browser run on the dev Worker produced page_view entrance:true and export format:wav rows. (from run_88a84130-051)
- 2026-12-17 · Contact storage failures from QA were the inbox_guard per-fingerprint daily cap (20) being hit by the shared runner IP, not a broken route; cap is now 100 in backend/api.mjs. Measurement needs no page code: the kit's Too — why: QA repeatedly reported "contact not stored" while POST answered 201 only under the cap; browser run on the dev Worker produced all five event rows including export without any custom tracking code. (from run_8f409026-f36)
- 2026-12-17 · Verify Google id_tokens via oauth2.googleapis.com/tokeninfo (Google checks the signature; the Worker checks iss/aud/exp/nonce), never local JWKS: www.googleapis.com is outside this site's approved backend contract and op — why: The backend floor rejects www.googleapis.com, and Google's own auth client libraries fetch JWKS from that same unapproved host. tokeninfo is Google's documented validation endpoint on an approved host (probed live: 400 invalid_token for a forged token). (from run_2809bbf1-998)
- 2026-12-17 · /privacy/ indexability lives in lib/site-config.json routes[].index (sitemap and robots meta both read it); its description must be changed in BOTH lib/site-config.json and content/privacy.json because the content file w — why: Growth task 2026-12-17 made /privacy/ index,follow in production only; editing one file left the old description rendered. Preview noindex comes from NEXT_PUBLIC_BUILD_ENV, never from the route flag. (from run_1146733d-8c2)
