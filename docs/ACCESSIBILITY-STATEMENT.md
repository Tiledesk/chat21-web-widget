# Accessibility Statement — Tiledesk Web Widget

> **DRAFT — not for distribution yet.** This statement is based on a self-assessment by code review and
> automated checks of the running widget. Before it is given to customers, the screen reader checks listed in § 7 must be completed and the items marked
> *[to be defined]* must be filled in.

| | |
|---|---|
| Product | Tiledesk Web Widget (`@chat21/chat21-web-widget`), the chat window embedded in customer websites |
| Version | 5.5.x, the first release that includes the accessibility work of December 2026 *[confirm at release]* |
| Standard | EN 301 549 v3.2.1, chapter 9, which requires WCAG 2.1 Level AA. Design target: WCAG 2.2 Level AA |
| Conformance status | **Partially conformant**: some parts do not yet fully conform (see § 4) |
| Date of this statement | 19 December 2026 |
| Detailed report | [`TILEDESK_WIDGET_ACCESSIBILITY_STATEMENT_COMPLETE.md`](./TILEDESK_WIDGET_ACCESSIBILITY_STATEMENT_COMPLETE.md): criterion-by-criterion conformance report |
| Other languages | Italian: [`ACCESSIBILITY-STATEMENT.it.md`](./ACCESSIBILITY-STATEMENT.it.md) |

---

## 1. Who this statement is for

- **Site owners** who embed the widget in their website and must meet the European Accessibility Act (Directive (EU) 2019/882) or a similar obligation. The widget is part of your customer service, so it is part of your service's accessibility.
- **People who use the widget** with assistive technology, the keyboard only, zoom, or reduced motion.

The obligation to publish accessibility information for a service sits with the organisation that offers the service. This statement covers the widget; your own statement should cover your website and refer to this one for the chat.

---

## 2. Scope

**Covered:** the widget interface that Tiledesk builds: the launcher button, the home panel, the list of conversations, department selection, the start form, the conversation (header, messages, reply buttons, carousel, image viewer, composer, attachments, voice recording), the satisfaction rating, and the dialogs.

**Not covered**, because Tiledesk does not author it:
- the content of messages written by your agents or your chatbots (text, links, images, audio, video, buttons);
- the colours, texts, and custom CSS that you set in the widget configuration;
- your website outside the widget.

---

## 3. What you can expect

- **Keyboard.** Every control can be reached with Tab and used with Enter or Space, including the chatbot reply buttons, the star rating, and voice recording (press once to start, once to stop). When the panel opens from the launcher, focus moves into it; when it closes, focus returns to the launcher. Esc closes the widget and every dialog inside it.
- **Visible focus.** A two-colour focus ring (6.6:1 on white), visible also on a header in the brand colour.
- **Screen readers.**
  - New messages are announced, together with who wrote them (chatbot, agent, or you).
  - The chat also announces when someone is writing, when the chatbot is thinking, and when an error occurs.
  - The state of each sent message (sending, sent, delivered) can be read on the message.
  - Controls, conversation rows and dialogs have names in the widget language.
- **Language.** The interface follows the widget language (Italian, English, Spanish, French), and the page language is declared to assistive technology.
- **Zoom and small screens.** Zoom is not blocked. Below 451 px wide the widget uses the whole screen.
- **Reduced motion.** With *reduce motion* set in the operating system, animations, transitions and smooth scrolling are turned off.
- **Forms.** Labels are linked to their fields, and errors are announced and linked to their fields. Name, email, phone and company fields declare their purpose, so browsers can fill them in.
- **Contrast.** In the default theme, text is at least 4.5:1, and secondary text is 5.7:1.

---

## 4. Known limitations

| # | Limitation | Who can act | Plan |
|---|---|---|---|
| L1 | **Not yet tested with screen readers.** The results in this statement come from code review, automated unit tests and automated checks of the running widget (axe-core, keyboard only, 200% and 400% zoom, 320 px screen, text spacing, reduced motion, the four languages). Tests with NVDA, VoiceOver and TalkBack are still to be run. | Tiledesk | Screen reader checks, then an independent audit (§ 7) |
| L2 | **Custom colours can lower contrast.** If the brand colour is light, white text on it (header, launcher, buttons) can fall below 4.5:1. | Site owner | Choose a brand colour with at least 4.5:1 against white. Tiledesk plans a contrast warning in the dashboard. |
| L3 | **Images, audio and video sent in a conversation.** The widget cannot describe an image: it names it by its file name. Audio messages have no transcript. | Site owner (chatbot and agent content) | Give images a meaningful file name or a caption. Provide a text version of audio and video content. Spoken chatbot replies are always shown as text too. |
| L4 | **Emoji picker.** A third-party component that has not been evaluated. | Tiledesk | Evaluate it, or replace it with an accessible picker. Typing emoji with the system keyboard always works. |
| L5 | **Voice mode.** While the chatbot speaks, words not yet spoken are shown in light grey (2.3:1) for a few seconds. Voice mode has not been evaluated against EN 301 549 chapter 6 (two-way voice communication). Text chat is always available as an alternative. | Tiledesk | Evaluate chapter 6. Review the colour of pending words. |
| L6 | **Message language.** Messages written in a language other than the widget language are not marked with their own language, so a screen reader may read them with the wrong pronunciation. | Tiledesk | Under evaluation |

---

## 5. What site owners should do

1. **Colours:** check that the brand colour and the text colour you choose have at least 4.5:1 contrast. Use a contrast checker such as the WebAIM Contrast Checker.
2. **Custom CSS:** if you restyle the widget, do not remove the focus ring, and do not reduce text contrast or font size.
3. **Chatbot and agent content:**
   - write button labels that make sense on their own;
   - give images meaningful names or captions;
   - provide a text version of audio and video;
   - avoid instructions that depend on colour or position, such as "click the green button on the right".
4. **Language:** set the widget language to match your site, or let it follow the visitor's browser.
5. **Updates:** keep the widget up to date. Accessibility fixes ship with normal releases.
6. **Your statement:** mention the chat widget in your own accessibility statement and link to this one. List the feedback channel of § 6, or your own.

---

## 6. Feedback and contact

If something in the widget is hard or impossible to use, tell us:
- **Contact:** *[to be defined: accessibility contact address or form]*
- **What to include:** the page address, the browser and assistive technology you use, and what you were trying to do.
- **Response:** *[to be defined: target response time]*

If you are a visitor of a website that uses the widget, you can also contact the owner of that website, who is responsible for the service.

If you are not satisfied with the response, you can contact the market surveillance authority for accessibility in your EU Member State.

---

## 7. How this statement was prepared

| Step | Status |
|---|---|
| Review of the source code against WCAG 2.1 AA, with contrast ratios calculated on the colour tokens | Done, December 2026 |
| Fixes of the issues found: 4 groups of changes on the accessibility branch | Done, December 2026 |
| Automated unit tests for keyboard operation, names, announcements and form attributes | Done |
| Automated checks of the running widget: axe-core, keyboard only, 200% and 400% zoom, 320 px width, text spacing, reduced motion, the four languages | Done, 19 December 2026; the issues found were fixed |
| Screen reader checks: NVDA, VoiceOver, TalkBack | **To do** |
| Independent audit by a certified accessibility professional (for example IAAP-certified) | **Planned** |
| Automated accessibility checks (axe) in the release pipeline | **Planned** |

This statement will be reviewed after the screen reader checks, after the independent audit, and at least once a year.

**Previous versions.** The statement dated 11–12 May 2026 described the widget as "substantially conformant" with WCAG 2.2 AA. That assessment was not accurate. A code review in December 2026 found two blocking keyboard issues (chatbot reply buttons and star rating) and several serious ones (focus visibility, contrast, announcements). Those issues have now been fixed, and this version replaces the earlier statement.
