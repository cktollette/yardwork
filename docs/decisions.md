# Decisions

One line per decision: number, date, the call, reversibility. History before D-088 is in
`decisionlog.md` (frozen).

- **D-088** (2026-11-30): Agent sessions run the build loop end to end and merge on green CI plus
  independent review, with a weekly digest to Kent. Supersedes the plan gate (D-010), the
  explicit-go rule (D-060), and human-run pre-merge smoke tests. Reason: Kent has no build time;
  speed to market over process practice. Reversible: easy.
- **D-089** (2026-11-30): Admin tracking cut to the feature backlog only. Experience log, expense
  tracker, session close-outs, and the Notion Decision Log are retired. Reversible: easy.
