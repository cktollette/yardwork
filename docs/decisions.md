# Decisions

One line per decision: number, date, the call, reversibility. History before D-088 is in
`decisionlog.md` (frozen).

- **D-088** (2026-11-30): Agent sessions run the build loop end to end and merge on green CI plus
  independent review, with a weekly digest to Kent. Supersedes the plan gate (D-010), the
  explicit-go rule (D-060), and human-run pre-merge smoke tests. Reason: Kent has no build time;
  speed to market over process practice. Reversible: easy.
- **D-089** (2026-11-30): Admin tracking cut to the feature backlog only. Experience log, expense
  tracker, session close-outs, and the Notion Decision Log are retired. Reversible: easy.
- **D-090** (2026-11-30): Standing spend limit of $50 per month without asking; over that, Kent
  gets an immediate notification for sign-off. Build sessions run daily and work runs in two
  parallel tracks (app; site and design). Reversible: easy.
- **D-091** (2026-12-01): Home screen design calls (`docs/design/home.md`). One filled action on
  populated Home that swaps with the week (start a mow, then share it); cards are border-only and
  shadows stay on floating chrome; selected chips fill `primary`, not `greenLight`; new `track`
  token and a cool `border`; MOW button gets a `greenLight` ring. Reversible: easy.
- **D-092** (2026-12-02): In-app feedback is a prefilled email (`mailto:` to klippaapp@gmail.com)
  from a Profile row, not a form posting to a server. Reason: the live privacy policy says we
  operate no servers and collect nothing in-app; a feedback endpoint would need a policy change
  and a privacy label change, and email needs neither and no new dependency. Cost: agents read it
  only once the inbox is forwarded (Blocked on Kent). Reversible: easy.
