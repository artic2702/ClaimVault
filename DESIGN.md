# Design

ClaimVault follows its own design system. Do not add new styles.

- **Tokens:** `apps/web/src/app/globals.css` (light and dark follow the device)
- **Components:** `apps/web/src/components/ui/index.tsx` and `claimvault.css`
- **Page layouts:** `apps/web/src/components/ui/screens.css`

## Rules

- Phone first at 375px. Bottom nav below 1024px, side nav from 1024px.
- `primary` marks the main action, selected tab and links. Never decoration or status.
- Status always shows an icon and words, never colour alone.
- The 12-block bar is for warranty time only.
- Geist at weight 500; 600 for page titles only. Body and inputs are 16px.
- Tap targets are at least 44px. Focus is a 3px ring.
- Dates are DD MMM YYYY. Money uses ₹ with Indian grouping.
- Sentence case, short everyday words, no exclamation marks.
