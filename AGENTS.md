# Project continuity

Read `PRODUCT_DECISIONS.md` for Johan’s agreed app scope and simplicity preferences before changing product behavior. Use `STORE_LAUNCH_GUIDE.md` for current release status and outstanding checks. Use `CHATGPT_ADDON_PLAN.md` for the latest `v70` Web PWA summary and the shared ChatGPT MCP addon plan.

Johan's standing priority is the fastest valid route to approval and public launch on both Google Play and the App Store. Prioritize actual release blockers, reuse verified artifacts and defer optional polish. Report observed store states accurately: prepared or submitted does not mean approved or publicly available.

Both **Codex** and **Antigravity** share full read/write access to `/home/johan/meetapp` (branch `codex/launch-readiness`). Check `git status` and `git log -n 5` before editing to stay in sync and stage explicit file paths only. Read the current dated section of `STORE_LAUNCH_GUIDE.md` for live build and submission status; older entries are historical. Keep product changes local / on the Web PWA unless Johan has explicitly authorized native release work. Follow the current conversation's authorization, and never infer a new build or store submission from a saved handoff.

**Launch freeze reconfirmed by Johan, 31 December 2026 — applies to both agents:** keep the submitted Android **23** and iOS **24** builds and existing review/test process undisturbed. Calendar, popup changes and other optional UX improvements are Web PWA changes for now, to be included in the first normal mobile update after launch. Do not bump native versions, build/upload replacement packages, withdraw reviews or resubmit merely to include polish. If an observed launch blocker requires native release work, explain it and follow Johan's authorization. Web edits must not quietly change backend behavior or disclosures relied on by the submitted apps. Do not create scheduled monitoring.

Preserve the three-tab navigation, Google/Apple sign-in, shared activity comments and absence of private messages. Avoid adding features, explanatory copy or account flows beyond the requested scope. Keep reviewer-access administration separate from the ordinary app experience.
