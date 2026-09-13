# Technical debt

Known issues inherited from the Rocket.new export or deferred during the Sanwaro restructure.
Resolve before production unless noted.

## Before production

| Item | Where | Notes |
|---|---|---|
| Rocket runtime scripts | `src/app/layout.tsx` | `rocket-web.js` and `rocket-shot.js` load from `static.rocket.new` on **every** route, including the partner dashboard. Kept temporarily during the UI restructure. Verify whether they are needed; remove if not. Never add them to partner components manually. |
| Images hosted on Rocket's CDN | `img.rocket.new` URLs in homepage, for-business and mock data | If the Rocket account/CDN goes away these images break. Move to our own storage or `public/`. |
| Rocket dev loader | `next.config.mjs` (`@dhiwise/component-tagger/nextLoader`) | Dev-only JSX tagger. Remove along with the `rocketCritical` block in `package.json` once we leave Rocket. |
| `npm start` runs the dev server | `package.json` | `start` is `next dev`; production start is `npm run serve`. Swap before deploying. |
| `package-lock.json` is git-ignored | `.gitignore` | Lockfile should be committed for reproducible installs. |
| Site URL points at Rocket | `.env` | `NEXT_PUBLIC_SITE_URL` is a `builtwithrocket.new` domain, so `robots.txt`, `sitemap.xml` and `metadataBase` currently advertise that host. Set the real domain before launch. |
| Unused provider env keys | `.env` | Supabase, OpenAI, Gemini, Anthropic, Perplexity, Stripe, AdSense placeholders are unused. Prune, and add a `.env.example`. |
| Contact/social placeholders | `src/config/site.ts` | Support/partnership emails (`*.example`), phone and social links are placeholders. |
| Store links | `src/config/site.ts` | App Store / Google Play badges point to `/download` until listings exist. |

## Code quality

| Item | Notes |
|---|---|
| Opacity modifiers on theme colours don't work | Theme colours are hex CSS variables, so classes like `text-primary/40`, `bg-foreground/80`, `border-success/20`, `text-muted-foreground/60` are **never generated** (verified in the baseline build). Existing homepage/footer usages silently render without the intended tint. Fixing it globally (RGB-channel variables) would visibly change the approved homepage, so it needs a deliberate design review. New code uses solid `soft`/`foreground` tokens instead. |
| All external images are `unoptimized` | `AppImage` disables Next image optimisation for any `http` URL. |
| `AppIcon` imports whole heroicon sets | String-name lookup (`import *`) ships every icon to the client. Consider direct imports for the dashboard. |
| Duplicated reveal-on-scroll logic | ~13 homepage/for-business sections copy the same IntersectionObserver. New code uses `useRevealOnScroll`; existing sections intentionally untouched to protect the approved design. |
| Inline `style={{ fontWeight }}` + non-existent `font-700` classes | Rocket pattern. New code uses `font-semibold` / `font-bold`. |
| `next lint` is deprecated | Next 15.5 warns that `next lint` goes away in Next 16; migrate to the ESLint CLI with a flat config. |
| Outdated browserslist data | `npx update-browserslist-db@latest` |
