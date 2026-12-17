# Site memory

<!-- site-memory/1 -->

What this site's agents (the engineer, its repairs, the designer and the maker) decided and learned, so a mistake fixed once stays fixed.
Every build, repair and design run reads it first. It is your file: edit, add or delete any line, and add sections of your own.
One line per entry: `- date · what — why: reason (from where)`.
An owner decision that relays your words reads `- date · intent — owner's words: "…" — examples, not rules: … — why: …`: your words kept verbatim, the intent in one sentence, and what you named only as an example.

## Owner decisions
_(none yet)_

## Never do
_(none yet)_

## Product decisions
- 2026-12-16 · 首页示例只在主动试听后出现，不改用户参数；成品图必须从当前混音峰值绘制。 — why: 用户要核对剪辑落点，固定示意波形无法反映静音、换版与实际文件。 (from run_1d655208-e38-design)

## Open issues
_(none yet)_

## Lessons
- 2026-12-17 · /privacy/ indexability lives in lib/site-config.json routes[].index (sitemap and robots meta both read it); its description must be changed in BOTH lib/site-config.json and content/privacy.json because the content file w — why: Growth task 2026-12-17 made /privacy/ index,follow in production only; editing one file left the old description rendered. Preview noindex comes from NEXT_PUBLIC_BUILD_ENV, never from the route flag. (from run_1146733d-8c2)
