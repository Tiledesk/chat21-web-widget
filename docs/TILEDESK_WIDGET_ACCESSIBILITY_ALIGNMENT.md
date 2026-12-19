# Tiledesk Web Widget — Accessibility Approach and Roadmap

**Date:** 19 December 2026
**Language:** English

This document explains how Tiledesk works on the accessibility of the web chat widget, where it stands today, and what comes next. It is context for customers, integrators and accessibility specialists. It is not a conformance claim, a certificate or an audit report.

| Document | What it is for |
|---|---|
| [`ACCESSIBILITY-STATEMENT.md`](./ACCESSIBILITY-STATEMENT.md) | Accessibility statement for site owners and users: status, known limitations, what site owners should do, feedback |
| [`TILEDESK_WIDGET_ACCESSIBILITY_STATEMENT_COMPLETE.md`](./TILEDESK_WIDGET_ACCESSIBILITY_STATEMENT_COMPLETE.md) | Conformance report: every WCAG 2.1 A/AA criterion and the other EN 301 549 chapters, with remarks |
| This document | Approach and roadmap |

---

## 1. Why it matters

Since 28 June 2025 the European Accessibility Act (Directive (EU) 2019/882) applies to many services sold to consumers in the EU, customer service included. The technical reference is EN 301 549, which for web content requires WCAG 2.1 Level AA.

The widget is the customer-service channel embedded in our customers' websites. If the widget is not accessible, their service is not accessible, however good the rest of their site is. Micro-enterprises that provide services are exempt from the Act, but most of our customers are not.

## 2. Standards we work to

- **Required:** EN 301 549 v3.2.1, chapter 9, which means WCAG 2.1 Level AA, the 50 success criteria at levels A and AA.
- **Design target:** WCAG 2.2 Level AA, which adds requirements such as minimum target size and focus not obscured.
- **Patterns:** WAI-ARIA 1.2 and the ARIA Authoring Practices, for dialogs, live regions, the carousel and grouped buttons.

## 3. Where we stand (December 2026)

A code review in December 2026 showed that the widget did not meet WCAG 2.1 AA:
- the chatbot reply buttons and the star rating could not be used from the keyboard;
- the 2026 visual redesign had made the focus ring and the composer border too faint and had hidden the sender's name;
- several contrasts, announcements and names were missing.

The May 2026 statements did not reflect this, and they have been replaced.

The issues found were fixed in four groups of changes, each with unit tests. The detailed list is in the conformance report, § 5. On the basis of code review and automated live checks, the widget now supports 37 of the 50 criteria, partially supports 5, and 8 do not apply.

**This is a self-assessment.** It becomes a reliable claim only after the screen reader checks and an independent audit (§ 5).

## 4. How we keep it accessible

- **Native first:** buttons are `<button>`, links are `<a>` and fields are native inputs. ARIA is used only where HTML has no equivalent: the message log, dialogs, the carousel and status messages.
- **Names in every language:** each label that assistive technology reads comes from the translation files (it, en, es, fr), never from fixed text in the code.
- **Tokens for colour and focus:**
  - colours and the focus ring are design tokens (`--td-*`), so a contrast fix applies to every component;
  - new tokens are checked for 4.5:1 for text and 3:1 for controls before they are used.
- **Reduced motion:** CSS animations and JavaScript motion both follow the system setting.
- **Tests:** keyboard operation, names, announcements and form attributes are covered by unit tests, so regressions fail the build.

## 5. Roadmap

| Step | What | Status |
|---|---|---|
| 1 | Code review and fixes: blocking, serious and minor issues | Done, December 2026 |
| 2 | Rewritten statement and conformance report | Done, draft |
| 3 | Automated live checks: axe-core, keyboard only, 200%/400% zoom, 320 px, text spacing, reduced motion, four languages; fixes of what they found | Done, 19 December 2026 |
| 3b | Screen reader checks: NVDA, VoiceOver, TalkBack | Next |
| 4 | Fixes from the screen reader checks; evaluation of the emoji picker and of voice mode (EN 301 549 chapter 6) | After step 3b |
| 5 | Dashboard warning when a brand colour gives less than 4.5:1 with white text | Planned |
| 6 | Independent audit by a certified accessibility professional | Planned |
| 7 | Automated axe checks in the release pipeline, and an accessibility check for every new screen | Planned |
| 8 | Review of the statement at every major release, and at least once a year | Ongoing |

## 6. Shared responsibility

Tiledesk is responsible for the widget interface. Site owners are responsible for:
- the colours, texts and custom CSS they configure;
- the content their agents and chatbots send, including images, audio, video and button labels;
- their own accessibility statement, which should cover the chat by referring to ours.

The accessibility statement, § 5, lists what site owners should do.

## 7. Contact

For accessibility questions about the widget, or to report a problem, contact Tiledesk through *[accessibility contact — to be defined]*.
