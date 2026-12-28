# Project architecture rules

- Live Draft projector behavior is configured through `LiveDraftSettings` stored in `drafts.live_settings`, so every host device and kiosk reads one synchronized source of truth.
- Completed Live Draft reports are broadcast from persisted `draft_results`; the projector never runs or invents its own scoring.

## DH Score for every game and feature

- Review DH Score **during design** for each game, mode, feature and expansion. Name the member outcome and the saved record proving it. Revisit old goals when changing status strings, identities, eligibility, formats or limits.
- Ship a verified Feat, identify existing coverage, or document a reason to defer credit. Never award clicks, private activity, untrusted saves or repeated copies of one result.
- Follow [DH Score and Feats](docs/DH_FEATS.md). Update the coverage test for new areas and exceptions. Include source, threshold, retry, privacy and historical-import tests. Run `npm run check:score` and report the scoring decision in the handoff.
