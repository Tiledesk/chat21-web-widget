# Tiledesk Web Widget — Accessibility Conformance Report

**EN 301 549 v3.2.1 / WCAG 2.1 Level AA — self-assessment (draft)**

> **DRAFT — not for distribution yet.** The results in this report come from code review, automated
> unit tests and live automated checks of the running widget (19 December 2026: axe-core, keyboard,
> zoom and reflow, text spacing, reduced motion, four languages). No result has yet been confirmed with
> a screen reader or by an independent evaluator: see § 6. The terms follow the VPAT® 2.5 INT convention.

| | |
|---|---|
| Product | Tiledesk Web Widget (`@chat21/chat21-web-widget`) |
| Version | 5.5.x, the first release with the accessibility work of December 2026 *[confirm at release]* |
| Technology | Angular 22 application in a same-origin iframe created by `launch.js` on the customer site; Angular CDK `A11yModule` for focus traps; `@ngx-translate` for the four interface languages (it, en, es, fr) |
| Report date | 19 December 2026 |
| Evaluation method | Source code review with WCAG contrast calculations on the colour tokens (`src/app/sass/_variables.scss`), plus Karma/Jasmine unit tests. Live checks on 19 December 2026: local build connected to the Tiledesk stage environment, Chrome with axe-core 4.14 (WCAG 2.0, 2.1 and 2.2 A and AA rules) on the closed widget, home, department choice and conversation; keyboard-only walk-through; 320 × 640 and 640 × 400 viewports; WCAG text-spacing values; reduced motion; it, en, es, fr |
| Evaluator | Tiledesk engineering (internal) |
| Customer-facing statement | [`ACCESSIBILITY-STATEMENT.md`](./ACCESSIBILITY-STATEMENT.md) |

**Terms**
- **Supports:** the widget meets the criterion, as far as code review can tell.
- **Partially supports:** some parts of the widget do not meet the criterion.
- **Does not support:** most of the widget does not meet the criterion.
- **Not applicable:** the criterion does not apply to the widget interface. It may still apply to content that the site owner provides.
- **Not evaluated:** the criterion needs a test that has not been done yet.

**Summary of the 50 WCAG 2.1 A and AA criteria**

| Result | Count |
|---|---|
| Supports | 37 |
| Partially supports | 5 (1.1.1, 1.3.5, 1.4.3, 3.1.2, 4.1.2) |
| Does not support | 0 |
| Not applicable | 8 (1.2.1, 1.2.2, 1.2.3, 1.2.4, 1.2.5, 2.4.5, 2.5.4, 3.3.4) |
| Not evaluated | 0 |

---

## 1. WCAG 2.1 Level A

| Criterion | Result | Remarks |
|---|---|---|
| 1.1.1 Non-text Content | Partially supports | Icon buttons, avatars, message ticks, typing indicators and the image viewer have text alternatives in the widget language, and decorative icons are hidden from assistive technology. **Exception:** a received image is named by its file name, because the widget cannot describe what it shows. Meaningful names are part of the content (statement L3). |
| 1.2.1 Audio-only and Video-only (Prerecorded) | Not applicable | The widget provides no prerecorded media of its own. Audio and video sent in a conversation are site-owner content. Spoken chatbot replies are also shown as text. |
| 1.2.2 Captions (Prerecorded) | Not applicable | As 1.2.1 |
| 1.2.3 Audio Description or Media Alternative (Prerecorded) | Not applicable | As 1.2.1 |
| 1.3.1 Info and Relationships | Supports | The message area is `role="log"` and each message is an article. The sender is named to screen readers when it changes, and an agent's name is shown above their first message. The panel title and the conversation title are headings. Lists are lists, form labels are linked to their fields, and the conversation rows are read as they show (time, sender, message) plus the unread count and the closed state. |
| 1.3.2 Meaningful Sequence | Supports | DOM order matches visual order. No positive `tabindex` is used. |
| 1.3.3 Sensory Characteristics | Supports | Interface instructions do not depend on shape, colour or position. |
| 1.4.1 Use of Color | Supports | Links in messages are underlined. The unread count is a number, the closed state has an icon with a text name, and errors are written out. |
| 1.4.2 Audio Control | Supports | The new-message sound is short and can be turned off from the options menu. Audio messages play only on request. |
| 2.1.1 Keyboard | Supports | All controls are native buttons, links or form fields. This includes the chatbot reply buttons, the star rating, and voice recording (press to start and press to stop, in addition to press-and-hold). |
| 2.1.2 No Keyboard Trap | Supports | Focus is held only inside modal dialogs, and Esc or the close button always leaves them. The live check found that Tab did nothing in the message box; fixed, Tab now moves to the next control. |
| 2.1.4 Character Key Shortcuts | Supports | No single-character shortcuts. |
| 2.2.1 Timing Adjustable | Supports | The interface sets no time limits. A conversation that the site owner's chatbot closes for inactivity can be restarted, and its history stays available. |
| 2.2.2 Pause, Stop, Hide | Supports | Moving indicators (typing, thinking, voice level) show a live state and stop with it. All animations stop when *reduce motion* is set. |
| 2.3.1 Three Flashes or Below Threshold | Supports | No flashing content. |
| 2.4.1 Bypass Blocks | Supports | Skip link to the composer. |
| 2.4.2 Page Titled | Supports | The widget iframe and its document are titled in the widget language ("Chat di assistenza", "Support chat"). |
| 2.4.3 Focus Order | Supports | Opening the panel from the launcher moves focus into the panel, and closing it returns focus to the launcher. Dialogs (department, start form, attachment preview, close confirmation, link panel) move focus in and give it back. The image viewer keeps Tab on its close button. |
| 2.4.4 Link Purpose (In Context) | Supports | Interface links and buttons have descriptive names. The purpose of links written in messages depends on the content. |
| 2.5.1 Pointer Gestures | Supports | The carousel has previous and next buttons as well as swipe. Recording works with a single press. |
| 2.5.2 Pointer Cancellation | Supports | Press-and-hold recording can be discarded before sending, and the single-press mode acts on click. |
| 2.5.3 Label in Name | Supports | Visible labels are included in the accessible names. The conversation rows have no separate name: they are named by their visible text (checked live with axe). |
| 2.5.4 Motion Actuation | Not applicable | No motion-operated functions. |
| 3.1.1 Language of Page | Supports | `<html lang>` of the widget document follows the loaded interface language. The live check found Italian text under `lang="en"` when the project has labels only in Italian; fixed, the widget keeps its own labels of the asked language. Checked live in it, en, es and fr. |
| 3.2.1 On Focus | Supports | No change of context on focus. |
| 3.2.2 On Input | Supports | No change of context on input. Forms are submitted with a button. |
| 3.3.1 Error Identification | Supports | Errors are shown in text, announced (`role="alert"`) and linked to their fields (`aria-invalid`, `aria-describedby`). |
| 3.3.2 Labels or Instructions | Supports | Every field has a visible label. Placeholders are not the only label. |
| 4.1.1 Parsing | Supports | One id (`c21-app-list-conversations`) appears twice when the home panel is shown. No ARIA attribute refers to it, so assistive technology is not affected. This criterion is obsolete in WCAG 2.2. |
| 4.1.2 Name, Role, Value | Partially supports | Widget controls have a name, role and state (`aria-expanded`, `aria-pressed`, `aria-disabled`), and dialogs are named. **Exception:** the third-party emoji picker has not been evaluated (statement L4). |

## 2. WCAG 2.1 Level AA

| Criterion | Result | Remarks |
|---|---|---|
| 1.2.4 Captions (Live) | Not applicable | No live synchronised media. |
| 1.2.5 Audio Description (Prerecorded) | Not applicable | As 1.2.1 |
| 1.3.4 Orientation | Supports | No orientation lock. |
| 1.3.5 Identify Input Purpose | Partially supports | Fields recognised by name get an `autocomplete` token: name, given and family name, email, phone, organisation. Custom start-form fields with other names (for example an address) get none. |
| 1.4.3 Contrast (Minimum) | Partially supports | In the default theme: body text 15.9:1, secondary text 5.7:1, white on the accent colour 6.6:1, placeholders 5.7:1, avatar initials at least 4.6:1, home intro text at least 4.7:1, info-message links 5.8:1. **Exceptions:** in voice mode the words not yet spoken are 2.3:1 for a few seconds (statement L5); a light custom brand colour lowers the contrast of the white text on it (statement L2). |
| 1.4.4 Resize Text | Supports | Zoom is no longer blocked by the viewport. Checked live at 200% (640 × 400): no content lost or cut. |
| 1.4.5 Images of Text | Supports | No images of text in the interface. |
| 1.4.10 Reflow | Supports | Below 451 px the open widget fills the screen, and the new-message preview fits 320 px. Checked live at 320 px: the launcher margins pushed the open panel out of the screen; fixed. |
| 1.4.11 Non-text Contrast | Supports | Focus ring: 2 px of the panel colour plus 2 px of the accent colour (6.6:1 on white). The composer border on focus is 5.7:1. At rest the composer has a grey fill, a placeholder and send and microphone buttons. The chatbot reply buttons are identified by their text. |
| 1.4.12 Text Spacing | Supports | Checked live with the WCAG values (line height 1.5, letter spacing 0.12, word spacing 0.16, paragraph spacing 2) at 320 × 640 and 640 × 400: no text cut or overlapped. |
| 1.4.13 Content on Hover or Focus | Supports | The time tooltips of info messages stay open under the pointer and close with Esc. |
| 2.4.5 Multiple Ways | Not applicable | A single embedded application, not a set of pages. |
| 2.4.6 Headings and Labels | Supports | Headings name each panel. Back buttons are named "Back" in the widget language. |
| 2.4.7 Focus Visible | Supports | A focus ring on every control, checked live with the keyboard (the microphone button had none; fixed). Text fields show a 5.7:1 border or outline while focused. |
| 3.1.2 Language of Parts | Partially supports | Interface text follows the widget language. Messages written in another language are not marked with their own language (statement L6). |
| 3.2.3 Consistent Navigation | Supports | The header controls stay in the same place on every panel. |
| 3.2.4 Consistent Identification | Supports | The same functions have the same names and icons throughout. |
| 3.3.3 Error Suggestion | Supports | Error messages say what to fix (required field, email format, the site owner's custom message). |
| 3.3.4 Error Prevention (Legal, Financial, Data) | Not applicable | The widget makes no legal or financial commitments. |
| 4.1.3 Status Messages | Supports | The following are announced without moving focus: new messages, typing and thinking, uploads in progress, and errors (`role="alert"`). |

## 3. WCAG 2.2 additions (informative, not required by EN 301 549 v3.2.1)

| Criterion | Result | Remarks |
|---|---|---|
| 2.4.11 Focus Not Obscured (Minimum) | Not evaluated | Live test needed with the on-screen keyboard and short screens. |
| 2.5.7 Dragging Movements | Supports | The carousel has buttons. |
| 2.5.8 Target Size (Minimum) | Supports | 32 px visible controls with 44 px touch areas in the composer and header. |
| 3.2.6 Consistent Help | Not applicable | The widget is itself the help channel. |
| 3.3.7 Redundant Entry | Not evaluated | |
| 3.3.8 Accessible Authentication (Minimum) | Not applicable | The widget does not ask visitors to log in. |

## 4. Other chapters of EN 301 549

| Chapter | Result | Remarks |
|---|---|---|
| 4 Functional performance statements | See chapter 9 | Met through the WCAG criteria above, subject to the live checks. |
| 5 Generic requirements | Not applicable | The widget has no closed functionality and no biometrics. |
| 6 ICT with two-way voice communication | Not evaluated | Voice mode lets the visitor talk to the chatbot. Text chat is always available alongside it. Requirements such as 6.2 (real-time text) have not been assessed (statement L5). |
| 7 ICT with video capabilities | Not applicable | No video player of its own. |
| 9 Web | See §§ 1–2 | |
| 10 Non-web documents | Not applicable | |
| 11 Software | Not applicable | Web content, covered by chapter 9. |
| 12.1 Product documentation | Partially supports | This report and the accessibility statement describe the accessibility features. A user guide for keyboard and screen-reader use is still to be written. |
| 12.2 Support services | Not evaluated | The accessibility contact and response commitments are still to be defined (statement § 6). |

---

## 5. Changes made in December 2026

Four groups of changes, on the branch `features-2612/accessibility`:

1. **Blocking issues and focus:**
   - chatbot reply buttons as real buttons;
   - keyboard-operable star rating with translated names;
   - visible two-colour focus ring;
   - focus moved into the panel on open and back to the launcher on close;
   - Esc closes the widget.
2. **Serious issues:**
   - composer fill;
   - placeholder and small-link contrast;
   - zoom unblocked;
   - single-press recording;
   - error alerts announced;
   - darker avatar colours;
   - sender named on screen and to screen readers.
3. **Minor issues:**
   - fixed texts translated;
   - typing, thinking and message state announced;
   - descriptive names for rows, back buttons and the message preview;
   - no positive `tabindex` and `autocomplete` in the start form;
   - the link panel is a dialog, and the image viewer keeps focus;
   - tooltips that can be hovered and dismissed;
   - reduced motion in JavaScript animations;
   - contrast fixes;
   - 320 px preview.
4. **Documentation:** this report and the accessibility statement, which replace the May 2026 documents.
5. **Live checks (19 December 2026):**
   - Tab no longer blocked in the message box;
   - the attach button no longer contains the file field (nested controls);
   - focus ring on the microphone button;
   - home window buttons in the widget language from the first opening;
   - local labels kept when the project has labels only in another language;
   - open panel inside a 320 px screen;
   - conversation rows named by their visible text.

Every change has unit tests for keyboard operation, names, announcements and form attributes. Details are in the `CHANGELOG.md` entries under `features-2612/accessibility`.

---

## 6. Next steps before this report can be published

1. **Screen reader checks**, which may change results in this report: NVDA with Firefox and Chrome, VoiceOver on macOS and iOS, TalkBack on Android. The automated live checks are done (§ 5).
2. Fix what the screen reader checks find, and evaluate the emoji picker, the start form and the rating with axe on stage.
3. Evaluate voice mode against EN 301 549 chapter 6.
4. Fill in the *[to be defined]* items: version, accessibility contact, response time.
5. **Independent audit** by a certified accessibility professional, for example an IAAP-certified one, to replace this self-assessment.
6. Add automated axe checks to the release pipeline.

---

## 7. Revision history

| Date | Change |
|---|---|
| 12 May 2026 | Earlier "complete statement": "WCAG 2.2 AA — substantially conformant", scores 4.5/5. **Withdrawn.** It did not reflect the keyboard, focus, contrast and announcement issues found in December 2026. |
| 19 December 2026 | Rewritten as a self-assessed conformance report after the December 2026 fixes. Then updated with the live automated checks: 1.4.12 evaluated, fixes for 1.4.10, 2.1.2, 2.4.7, 2.5.3 and 3.1.1. Draft until the screen reader checks are done. |
