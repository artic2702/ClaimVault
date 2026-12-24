<!-- impeccable:product-schema 1 -->
# Product

## Platform

web

## Stack

Next.js (App Router), React, TypeScript, Tailwind and TanStack Query for the UI. A separate NestJS API with PostgreSQL, Prisma and Redis. Installable as a PWA in a later phase.

## Users

People in Indian households who keep bills and warranties. Some use ClaimVault alone for their own things; others share a vault with their family. They mostly use a phone: adding an item soon after buying it, and looking it up when something breaks.

## Product Purpose

Keep every bill and warranty in one place, and say when a warranty is about to end. It succeeds when someone makes a claim in time, with the bill ready.

## Positioning

Main promise: never miss a warranty claim.

## Operating Context

- Each person has a personal vault, and can also belong to one or more family vaults.
- A family vault is joined with a code or a link from its owner.
- Dates and money follow Indian conventions: DD MMM YYYY, and rupees with Indian digit grouping.

## Capabilities and Constraints

- Personal items are never visible to family members.
- Family members can add and edit items. Deleting needs a permission the vault owner gives.
- Screens must not offer or advertise a feature before it works. Reminders, receipt scanning, barcode scanning and photo storage arrive in later phases.
- Next.js is the UI only. All data access and authorization live in the NestJS API.

## Brand Commitments

- The name is ClaimVault. There is no logo yet.
- The ClaimVault design system is the visual authority. New screens are composed from its components, with no new styles.
- Voice: short, everyday words, addressed to "you". Sentence case. No emoji and no exclamation marks.

## Evidence on Hand

None yet. Do not invent user counts, testimonials or reviews.

## Product Principles

- Show what needs attention first.
- Ask only for what is needed; everything else is optional.
- Say how to fix a problem, not just that there is one.
- Keep private things private by default.

## Accessibility & Inclusion

WCAG 2.2 AA on every screen, in light and dark.
