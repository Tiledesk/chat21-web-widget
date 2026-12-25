# **CHAT21-WEB-WIDGET - Changelog** ver 5.0

### **Authors**: 
*Gabriele Panico* <br>
*Dario De Pascalis* <br>
### **Copyrigth**: 
*Tiledesk SRL*

# features-2612/generative-ui-v2 22/12/2026
- **changed** (features-2612/generative-ui-v2): v2 design tokens (docs/widget-tiledesk-restyling): default accent #0056BA, message text #292929 at 15/22 regular, muted #5B6475, new tokens for placeholder, field border, active field, online dot, passage headers, sizes, spacing and motion; radii 16 with a 6px tail for bubbles; no card shadows; antialiased text
- **changed** (features-2612/generative-ui-v2): the AI agent and the voice use the brand color instead of the purple #7B5BF0; the user bubble is the brand color at 14% with dark text
- **changed** (features-2612/generative-ui-v2): on a light customer color (luminance over 0.4, alpha composited on white) text and icons on the color turn almost black and the buttons on it dark with white text; links on white use the color darkened by 50% when light. A customized themeForegroundColor is kept as it is
- **changed** (features-2612/generative-ui-v2): the v1 default colors (#1359BD accent, #1A2234 text) still sent by projects become the v2 ones, as the older defaults already did
- **changed** (features-2612/generative-ui-v2): composer (3.5 of the v2 specs): one container with 20px corners and a 1px #D6DBE4 border, no shadow; text 15/22 (one line 22px), placeholder #8A93A3; round hover on the attach, emoji and mic buttons; the voice / send button stays the only colored element
- **changed** (features-2612/generative-ui-v2): composer active state, also from the keyboard: border #4F5868 plus a 4px halo of transparent black (box-shadow, so nothing moves), in 120ms; never the customer's color, no browser outline on the text field
- **changed** (features-2612/generative-ui-v2): conversation header (3.3 of the v2 specs): 64px, white with a rule under it, agent name in Space Grotesk 16/22, round buttons; close shown as an X (was a chevron-down), same action. With a customized theme the header keeps the customer colors and gradient; with hideHeaderConversation / embed it still takes no space (new --chat-conversation-header-height, 0px when hidden)
- **changed** (features-2612/generative-ui-v2): conversation rhythm 8px between messages of the same sender, 20px when the sender changes; received messages enter with a 6px rise in 220ms, the read tick fades in; nothing moves with reduced motion
- **changed** (features-2612/generative-ui-v2): "is typing" as three dots in a grey bubble beside the avatar
- **changed** (features-2612/generative-ui-v2): quick replies (text, action, link buttons) as grey filled pills with dark text, no border and no shadow; a customized theme, sent bubble or button color (buttonBackgroundColor, buttonHoverBackgroundColor) keeps the buttons as they were (new root class td-custom-buttons)
- **changed** (features-2612/generative-ui-v2): carousel cards with a 1px #E3E7EE border, 16px corners and no shadow
- **added** (features-2612/generative-ui-v2): blinking caret at the end of an answer while it is streaming (steady, without blinking, with reduced motion)
- **changed** (features-2612/generative-ui-v2): home (3.1 of the v2 specs): one colored block with 20px bottom corners holds the welcome (13px greeting, title in Space Grotesk 32/38), the reply time with the green dot and "Nuova conversazione" (white, label in the color, arrow in a circle of the color, radius 12, no shadow); flat color, a customized theme keeps its gradient; name of the widget in Space Grotesk 16, round buttons, close as an X
- **changed** (features-2612/generative-ui-v2): home conversations in a white card with a border, 56px rows separated by rules, "Vedi tutte" as its last row; the "Le tue conversazioni" title stays for screen readers only; on a wide panel the content stays in a 528px column
- **added** (features-2612/generative-ui-v2): suggested questions in the home (new setting showSuggestedQuestions, default false: widget configuration of the project, tiledeskSettings, attribute, URL tiledesk_showSuggestedQuestions; the questions for now from tiledeskSettings.suggestedQuestions): grey blocks with an arrow, 2 with conversations and 3 without, "Altre domande" for the next ones, entering one after the other; a question picked starts a new conversation (pre-chat form and departments included) and is sent as the user's first message of that conversation only (dropped if the pre-chat form is left; never sent in another conversation); index-dev.html turns them on with ?tiledesk_showSuggestedQuestions=true
- **added** (features-2612/generative-ui-v2): translation keys SUGGESTED_QUESTIONS and SUGGESTED_QUESTIONS_MORE (it, en, es, fr)
- **bug-fixed** (features-2612/generative-ui-v2): home conversations card: the rows fit the card again (time and unread count were cut on the right with long names or messages)
- **bug-fixed** (features-2612/generative-ui-v2): suggested questions of the home at the size of the mockups (questions 15px, «Altre domande» 13px): the global button reset of the widget made them smaller
- **changed** (features-2612/generative-ui-v2): all conversations: a thin rule under the search while the list is scrolled, so the rows go under a visible edge instead of looking cut
- **changed** (features-2612/generative-ui-v2): all conversations (3.2 of the v2 specs): 56px bar in the customer color (a customized theme keeps its gradient), title in Space Grotesk 16, round buttons, close as an X (was a chevron-down), same action; search field and rows 16px from the panel; no "Aperte" title (kept for screen readers)
- **added** (features-2612/generative-ui-v2): all conversations: "Conversazioni chiuse" row (archive icon in a grey circle, count, arrow) stuck at the bottom of the list while the open ones scroll; a click scrolls the list to the closed ones (no animation with reduced motion); closed rows with a grey avatar, regular name and a check instead of the clock (new input closedStyle of chat-list-conversations, off by default)
- **changed** (features-2612/generative-ui-v2): all conversations: "Nuova conversazione" 44px with a plus, radius 12, under a rule
- **added** (features-2612/generative-ui-v2): translation key CLOSED_CONVERSATIONS (it, en, es, fr); without it the row shows CONVERSATIONS_CLOSED as before
- **changed** (features-2612/generative-ui-v2): pre-chat form and topic choice (3.7 and 3.8 of the v2 specs): 56px bar in the customer color (a customized theme keeps its gradient) with "Nuova conversazione" as title (the widget title when the label is missing), title in Space Grotesk 16, round buttons, close as an X (was a chevron-down), same action; page title in Space Grotesk 20, line of help 15px in grey
- **changed** (features-2612/generative-ui-v2): pre-chat form fields: label 13px above the field in dark text, border #D6DBE4, active state as the composer (dark grey border and a soft halo, never the customer's color); placeholder --td-text-muted (WCAG 1.4.3); submit button 44px, 12px corners, 16px label; the note on the data under it, 12px, on the left
- **changed** (features-2612/generative-ui-v2): topic choice: flat 56px rows with the icon in a soft color circle (was a 10px tile), name 15px regular (was 13px semibold)
- **added** (features-2612/generative-ui-v2): voice mode in two layouts (3.6 of the v2 specs), new setting voiceLayout, default compact (widget configuration of the project, tiledeskSettings, attribute, URL tiledesk_voiceLayout; any value but "immersive" is compact)
- **changed** (features-2612/generative-ui-v2): compact voice mode: everything in the composer, about 100px: dot and state in the brand color (In ascolto, Elaborazione, Sto parlando, Microfono disattivato), a monochrome wave following the real level of the microphone, a round mute button and the dark "Termina" pill (was "Chiudi" with bars), the transcript under them on two lines; the panel over the composer is gone
- **added** (features-2612/generative-ui-v2): immersive voice mode: the conversation gives way to a cloud of 170 dots on one canvas, in the brand color: breathing while waiting, moving outwards with the microphone while listening, turning while thinking, waves from the centre with the voice played while speaking; every change blended (240/320/200 ms), the dots open from the centre in 400 ms and collapse in 300 ms at the end; only the last line under it (room for five lines), "Oppure scrivi un messaggio", mute and "Termina", which brings back the chat with its history; still sphere with reduced motion
- **added** (features-2612/generative-ui-v2): mute in a voice session: the microphone sends silence, the session stays on
- **added** (features-2612/generative-ui-v2): "Trascritto dalla voce" under a message the user said in a voice session
- **added** (features-2612/generative-ui-v2): translation keys VOICE_SPEAKING, VOICE_END, VOICE_MUTE, VOICE_UNMUTE, VOICE_MUTED, VOICE_WRITE_INSTEAD, VOICE_TRANSCRIBED, VOICE_CONVERSATION (it, en, es, fr); voiceLayout in index-dev.html and docs/sdk.md
- **bug-fixed** (features-2612/generative-ui-v2): voice answers with the words stuck together ("Ciao!Comepossoaiutartioggi?"): the v2 word spacing token (normal) broke the gap between the words of the voice answer; now 0em, the same look as before
- **bug-fixed** (features-2612/generative-ui-v2): text heavier than in the design on macOS: the antialiased text rendering of the v2 specs was only in the stylesheet of the unit tests, now also in the one of the widget
- **added** (features-2612/generative-ui-v2): new `voiceAutoStart` setting (off by default; project configuration, `tiledeskSettings`, attribute, URL `tiledesk_voiceAutoStart`): with `singleConversation` and the voice button the conversation opens already in voice mode, without pressing the voice button; the first message goes to the bot with `voice_mode: true` and leaves once the voice session is open (at most 15 seconds, also if the microphone is refused), so the bot's welcome is spoken; option in `index-dev.html`, documented in `docs/sdk.md`
- **added** (features-2612/generative-ui-v2): new test page `src/assets/twp/index-dev2.html` with one control for every configurable parameter (101, in 13 groups, with search, "only changed" / "only new" filters and presets), built from `src/assets/twp/widget-params.json` (name, type, default, which sources read it, notes); "Apply" reloads with the values in the link, plus the snippet for a website, the methods (open, close, restart, logout…), a message box and the log of the events. `index-dev.html` stays as it is
- **bug-fixed** (features-2612/generative-ui-v2): `index-dev2.html` froze the page with the voice on (stop, sending a message and recording took 6-8 s): its events log rewrote all its text at every `beforeMessageRender` / `afterMessageRender`, which the widget fires at every view update (about 60 a second with the voice on). Now the log keeps the last 300 lines, writes once per frame, merges repeats (×N), and shows the two render events only when their box is ticked
- **added** (features-2612/generative-ui-v2): link at the top of `index-dev.html` to `index-dev2.html` and back, keeping `tiledesk_projectid`
- **changed** (features-2612/generative-ui-v2): `voiceAutoStart` with `voiceLayout: 'immersive'`: the conversation opens straight on the sphere, connecting, without showing the chat before the voice session starts; back to the chat only if the session cannot open (microphone refused, closed conversation), never later than the 15 seconds the first message waits
- **bug-fixed** (features-2612/generative-ui-v2): voice session opened without a click on the page (`voiceAutoStart` with `open: true`): the browser keeps the sound off, so the answers (the welcome too) could not be heard and the session stayed blocked on the answer for 5-10 seconds. Now an answer that cannot be played ends at once and the session goes back to listening (its text is still shown); the first click or key in the widget or in its page turns the sound on for the next answers. A session started from the voice button is not affected
- **added** (features-2612/generative-ui-v2): `index-dev2.html`: ready configuration "Si apre subito in voce immersiva e legge il benvenuto" (`open`, `singleConversation`, voice button, `voiceLayout: 'immersive'`, `voiceAutoStart`)
- **changed** (features-2612/generative-ui-v2): immersive voice screen: the sphere sits in the middle of the free room and grows with the widget (a square as large as the room allows, up to the width of the widget, also in full screen; the dots grow with it); the state and the last line moved to the bottom, just over the microphone and "Termina", in room for 4 lines (a longer text shows its last 4 lines, the top one fading); state 12px with a dot that moves while something happens (soft halo while listening, quick blink while thinking, pulse while speaking, grey blink while connecting, grey and still when muted; a still halo with reduced motion)
- **changed** (features-2612/generative-ui-v2): immersive voice screen: no more "Oppure scrivi un messaggio" ("Termina" brings back the chat and its message box); the microphone button is red with a white icon while the microphone is off; no "Powered by" at the bottom of the immersive screen (it stays in the chat)
- **changed** (features-2612/generative-ui-v2): immersive voice screen: the agent's answer starts from its first lines and moves up one line at a time with the voice, the word being said always on the last line in view; the words still to say are lighter (the user's words stay at the bottom, last 4 lines); the karaoke of the voice now starts with the first sound played and follows the real length of the audio, long words lasting longer (also in the compact voice bubble)
- **added** (features-2612/generative-ui-v2): new `voiceIdleTimeout` setting (seconds, 0 = off by default; project configuration, `tiledeskSettings`, attribute, URL `tiledesk_voiceIdleTimeout`): the voice session ends by itself, as with "Termina", after that time without messages while listening (muted too); the time starts again when the user speaks (a lone word in the silence, which the speech recognition sends now and then, does not count), the agent answers or a message arrives, and stops while the agent thinks or speaks; in the last 10 s the state shows "Termino tra N s" (new key `VOICE_IDLE_ENDING`, it/en/es/fr; heard once by a screen reader); control in `index-dev.html`, 60 s in the immersive preset of `index-dev2.html`, `docs/sdk.md`

# features-2612/generative-ui-v1 22/12/2026
- **changed** (features-2612/generative-ui-v1): the open panel on desktop is as tall as the browser window (30px from the top, marginY from the bottom), no more 704px / 786px limit
- **added** (features-2612/generative-ui-v1): new embed setting (tiledesk_embed / tiledeskSettings.embed) for a widget inside a page area or an iframe: opens straight into a conversation, without header and without "Powered by" (also no empty "Powered by" row in the pre-chat form, department choice and all conversations), full size, always open

# features-2612/generative-ui-v1 18/12/2026
- **changed** (features-2612/generative-ui-v1): the reply buttons (text, action, link, carousel, html) are 1px under the message text: 13px with 14px messages, 15px on touch screens, and they follow a customized message size; a customized buttonFontSize is still used as it is
- **bug-fixed** (features-2612/generative-ui-v1): attachments allowed when the project has no extensions set in the Dashboard (Widget > allowedUploadExtentions): .jpg, .jpeg, .png, .gif, .pdf, .txt as in tiledesk-server; the widget offered also other images, .mp3, .xls and .xlsx that the server then refused
- **changed** (features-2612/generative-ui-v1): the messages of a person (human agent) are in a grey bubble with the avatar on the left, beside the last message of a series, and the name above the first; the chatbot stays plain text. The chatbot is recognised also when its sender is the bare bot id without "bot_" (ids taken from the conversation)
- **changed** (features-2612/generative-ui-v1): when a person joins the conversation the chat shows a centred card with avatar, name and "si è unito alla conversazione" (new keys MEMBER_JOINED_TEXT and MEMBER_JOINED_FALLBACK_NAME in it/en/es/fr), instead of the small gray pill with the garbled text "Giulia alla chat si è unito"; bots, system and the other info messages keep the pill
- **bug-fixed** (features-2612/generative-ui-v1): avatar initials are at most 2 (first and last word, "DP" instead of "DVD"), so they stay inside the circle; smaller letters in the conversation rows (13px); one initial on the overlapping agent avatars of the home
- **bug-fixed** (features-2612/generative-ui-v1): the conversation times ("2 minuti fa", "ieri") follow the widget language: they were always in English because no dayjs language file was loaded; now the browser formats them (Intl.RelativeTimeFormat), for every language and with no extra weight
- **bug-fixed** (features-2612/generative-ui-v1): "Nuova conversazione" in the home has a single 2px line on keyboard focus and a single colored border on hover, instead of a border plus a separate ring that looked like a double border
- **changed** (features-2612/generative-ui-v1): conversation rows (home and all conversations): the hover background keeps 12px inside and 12px from the panel edges, content at 24px in line with the title
- **bug-fixed** (features-2612/generative-ui-v1): a closed conversation with unread messages shows the unread count left of the clock, no longer on top of it
- **changed** (features-2612/generative-ui-v1): department choice aligned to the mockup: title "Di cosa hai bisogno?" with a subtitle, plain 56px rows (icon tile, name, arrow) with a grey hover background instead of the cards, close button in the bar, "Powered by" at the bottom
- **changed** (features-2612/generative-ui-v1): pre-chat form aligned to the mockup: title "Prima di iniziare" with a subtitle, 12px labels, 44px fields, "Inizia la conversazione" button with 14px corners, privacy note under it, close button in the bar, "Powered by" at the bottom
- **changed** (features-2612/generative-ui-v1): home aligned to the mockup: welcome in Inter 28px, card, reply time and recent conversations closer together, rows and section title in line at 28px (16px inside the hover background), smaller "vedi tutte" arrow, lighter "Powered by"
- **added** (features-2612/generative-ui-v1): "Tutte le conversazioni" has a search (name and last message, accents ignored, Esc clears it), open and closed conversations in two sections, a "Nuova conversazione" button at the bottom and the close button in the bar
- **changed** (features-2612/generative-ui-v1): short relative times ("2 min fa", "3 gg fa") and "adesso" in the widget language for the last 45 seconds; the unread message keeps its weight (the count shows it)
- **added** (features-2612/generative-ui-v1): new translation keys DEPARTMENT_TITLE, DEPARTMENT_SUBTITLE, PRECHAT_TITLE, PRECHAT_SUBTITLE, PRECHAT_SUBMIT, PRECHAT_PRIVACY, SEARCH_CONVERSATIONS, CONVERSATIONS_OPEN, CONVERSATIONS_CLOSED, NO_CONVERSATIONS_FOUND (it, en, es, fr); without them the old labels are used
- **changed** (features-2612/generative-ui-v1): one style for every received message, chatbot or operator: plain text without bubble, name or avatar in the narrow panel (bubble only with a customized received color); before, only the chatbot messages recognised as AI had it, so most AI agent answers showed in a bubble
- **changed** (features-2612/generative-ui-v1): the message box no longer turns blue while typing: a slightly darker grey border, no accent border and no ring (wide modes included)
- **bug-fixed** (features-2612/generative-ui-v1): profile photos asked once: a shared memory (24 hours, also in localStorage) answers every avatar (messages, home agents, conversation rows), so a missing photo gives at most one 404 per browser per day instead of several at every opening; no more hidden probe images

# features-2612/generative-ui-v1 17/12/2026
- **changed** (features-2612/generative-ui-v1): home with a band in the theme color under the bar and the welcome (lighter at the bottom, then a 90px fade to white behind the "Nuova conversazione" card); white title and buttons on the band, welcome on the left in Space Grotesk 28px, available agents as 40px avatars with a white ring above the card, social buttons 40px
- **changed** (features-2612/generative-ui-v1): conversation rows: 32px avatar, 13px name, time on the line of the name at the right, unread count and closed clock under it on the line of the message
- **bug-fixed** (features-2612/generative-ui-v1): the letter of the avatars is always white (agents in the home, conversation bar with the customer colors): it took the text color of the theme
- **bug-fixed** (features-2612/generative-ui-v1): reply time of the home 36px tall (the "Powered by" rule of the home reached it) and unread count 10px too high (global .c21-divBudge margin)
- **changed** (features-2612/generative-ui-v1): department choice with the same bar as the conversation (widget title, close on the right) and the question as a heading; one white card per department with a numbered accent badge and an arrow, accent border on hover, column at most 560px wide
- **changed** (features-2612/generative-ui-v1): pre-chat form with the same bar; label above each field and the field shaped like the message box (white, thin border, 12px corners, accent ring while typing, red border and message under it on error); checkbox and static text from the tokens; full width submit button in the theme color
- **fixed** (features-2612/generative-ui-v1): unit tests of department choice, pre-chat form and form builder declare the icon component (28 tests failed on an unknown chat-icon)
- **changed** (features-2612/generative-ui-v1): "Tutte le conversazioni" with the same bar as the conversation and the home rows (rounded, no dividers) in a column at most 560px wide; closed-conversation clock small, muted and centered; dead CSS and the always hidden close icon removed
- **bug-fixed** (features-2612/generative-ui-v1): theme gradient of the headers vertical, full color at the top and lighter at the bottom (180deg, it was 180grad: a diagonal that looked left to right)
- **bug-fixed** (features-2612/generative-ui-v1): no dark 1px line under a header with the theme gradient (the background now starts under the transparent border)
- **changed** (features-2612/generative-ui-v1): minimal home as in ChatGPT and Claude: the same 56px white bar as the conversation (theme gradient when customized), welcome centered on white, no dark band and no grey area
- **changed** (features-2612/generative-ui-v1): "Nuova conversazione" shaped like the message box (white, thin border, 16px corners, send arrow in the accent circle), reply time below with a green dot, available agents as small overlapping avatars above it
- **changed** (features-2612/generative-ui-v1): recent conversations in the home as simple rounded rows without card or dividers, at most 3, one "vedi tutte" link (no duplicate menu icon); social channels and "Powered by" on borderless rows; column at most 560px wide in the wide panel
- **bug-fixed** (features-2612/generative-ui-v1): "vedi tutte" in the home opens "Tutte le conversazioni" again: the box of the recent rows took the global page body rule (absolute, from 56px to the bottom) and covered the link
- **bug-fixed** (features-2612/generative-ui-v1): 8px between a truncated conversation name and its time in the conversation lists
- **bug-fixed** (features-2612/generative-ui-v1): AI answers look the same in text and voice conversations: light weight, 23px lines, words 6px apart, #0D0D0D, 12px above and below, as in the voice answers (shared variables in chat-text and chat-audio-sync)
- **changed** (features-2612/generative-ui-v1): composer laid out as in ChatGPT: attachment and emoji on the left; mic, then one round button on the right (voice while the field is empty, send as soon as there is text); no "Parla" label
- **changed** (features-2612/generative-ui-v1): "Chiudi chat" moved from the composer to the bottom row: powered by on the left, "Chiudi chat" on the right, both quiet text links with the same roll over (darker text, underlined label)
- **changed** (features-2612/generative-ui-v1): messages as in ChatGPT: user bubble #E4F1FE with #092241 text, 18px radius without tail; AI answer as plain text #0D0D0D; Inter 14px with 22px lines for user, AI and the prompt field (16px on touch screens, so iOS does not zoom the page)
- **changed** (features-2612/generative-ui-v1): accent #1359BD for send, voice and buttons (was #2B50E8); projects saved with #2B50E8 or #2a6ac1 get the new one, a customized color stays
- **added** (features-2612/generative-ui-v1): td-custom-sent-bubble: a project with its own sent bubble color (or theme color) keeps the solid bubble in that color
- **changed** (features-2612/generative-ui-v1): markdown in messages: space between paragraphs, lists and headings, 600 weight for bold and headings, rounded code blocks; more space when the turn changes
- **changed** (features-2612/generative-ui-v1): scroll to bottom as in ChatGPT: white circle with shadow and a dark arrow, centered above the composer (it no longer covers the last bubble), unread count in an accent badge
- **fixed** (features-2612/generative-ui-v1): the prompt field had the same 16px as every textarea (global rule) and a lighter 300 placeholder: now the same size, color and weight as the messages
- **fixed** (features-2612/generative-ui-v1): during a voice session the messages kept a different layout (no side margins, no avatar, no grouping): now the same as the archived conversation

# features-2612/generative-ui-v1 14/12/2026
- **added** (features-2612/generative-ui-v1): design tokens (--td-*) for colors, type, radii and shadows, written in one place by the new ThemeService from the widget settings
- **added** (features-2612/generative-ui-v1): Inter and Space Grotesk fonts, self-hosted (no request to Google Fonts from the customers' sites)
- **changed** (features-2612/generative-ui-v1): new default look: accent #2B50E8, agent bubble #F4F6FA, text #1A2234, Inter font; a widget with its own colors or font keeps them
- **changed** (features-2612/generative-ui-v1): launcher restyled: 56px by default, colored shadow from the theme color, visible keyboard focus
- **added** (features-2612/generative-ui-v1): unread conversations badge on the launcher, also announced by screen readers
- **changed** (features-2612/generative-ui-v1): conversation header restyled: white, 56px, title in Space Grotesk with an initial avatar, muted icon buttons with visible focus
- **changed** (features-2612/generative-ui-v1): AI agent answers show as plain text, without bubble and (in the narrow panel) without avatar; human operators keep bubble and avatar
- **changed** (features-2612/generative-ui-v1): message bubbles restyled: 14px radius with a tail corner, colors from the theme tokens, Inter 400 text
- **changed** (features-2612/generative-ui-v1): primary buttons (new conversation, close chat, rating, forms) use the theme tokens, 10px radius
- **changed** (features-2612/generative-ui-v1): home restyled: compact dark header with logo, widget title and welcome text; light gray body with the conversations card and a full-width "new conversation" button
- **changed** (features-2612/generative-ui-v1): conversation list rows restyled (34px avatar, bold name, muted preview, unread count in an accent pill); the "all conversations" page gets the white header
- **changed** (features-2612/generative-ui-v1): panel corners 20px; in the wide modes (max, top, fullscreen) the footer row is one card with the theme tokens and the AI agent avatar shows again
- **changed** (features-2612/generative-ui-v1): AI agent answers without the sender name above the text, 15px text (never smaller than the widget font size)
- **changed** (features-2612/generative-ui-v1): powered-by on its own line under the composer, 10px
- **changed** (features-2612/generative-ui-v1): conversation header: violet avatar with the voice icon when the AI agent is answering
- **changed** (features-2612/generative-ui-v1): new composer: one card with the text on the whole width and the controls inside it on a second row (attach and emoji on the left, voice and send on the right): about 348px of text instead of 263px on a 400px panel
- **changed** (features-2612/generative-ui-v1): one slot for mic and send: mic while the box is empty, send (accent circle, arrow up) as soon as there is text, so nothing moves while typing
- **changed** (features-2612/generative-ui-v1): voice mode is a labelled "Parla" pill in the AI color; while on, a dark "Chiudi" pill, the status in place of the text (violet dot while the agent speaks) and the transcript in a violet panel on the card
- **changed** (features-2612/generative-ui-v1): the composer keeps the same height at rest, while recording and in voice mode, so the messages above never jump
- **changed** (features-2612/generative-ui-v1): composer icons 18px in a 32px target, 44px on touch screens; secondary icons at full contrast instead of 30% opacity
- **fixed** (features-2612/generative-ui-v1): the voice button can be reached and used from the keyboard (Enter, Space)
- **added** (features-2612/generative-ui-v1): translation key STREAM_AUDIO_SHORT (it, en, es, fr) for the voice pill label
- **added** (features-2612/generative-ui-v1): while an audio message is being recorded the composer shows a blinking red dot, a timer and "Release to stop"; the mic turns red with a soft pulsing halo and stays in place under the finger
- **changed** (features-2612/generative-ui-v1): recorded audio preview restyled: muted trash, player on a light pill with the waveform in the theme accent, send as the accent circle with the arrow
- **fixed** (features-2612/generative-ui-v1): the audio preview waveform was always black (the canvas received a CSS var() it cannot read)
- **fixed** (features-2612/generative-ui-v1): a quick click on the mic, or a release while the browser asked for the microphone permission, left the microphone on with no way to stop it
- **fixed** (features-2612/generative-ui-v1): the emoji picker was cut on the right (the library adds the scrollbar width to its own); it now spans the composer width
- **added** (features-2612/generative-ui-v1): translation key AUDIO_RECORDING_RELEASE (it, en, es, fr)
- **fixed** (features-2612/generative-ui-v1): pressing "Parla" with some text in the box no longer loses it: the voice session used the box for the transcript and emptied it at the end; the typed text now comes back when the session closes (also if it fails to start); the "Parla" pill no longer looks disabled while there is text
- **changed** (features-2612/generative-ui-v1): removed the styles and code left unused by the restyle (old footer rules, launcher close-icon animations, unused tokens, the always-zero close-button height)
- **fixed** (features-2612/generative-ui-v1): a widget with its own theme colors (themeColor, themeForegroundColor or themeColorOpacity different from the default) keeps the conversation, home and conversations-list headers in its theme gradient and foreground color, and the voice indicator in its theme color, as before the restyle; the new white and dark headers are only for widgets with the default colors
- **fixed** (features-2612/generative-ui-v1): AI agent answers in a bubble of the received color when bubbleReceivedBackground is customized (no bubble with the default), in the customized received text color and font size when those are set
- **changed** (features-2612/generative-ui-v1): the design tokens are written in their own style element, placed before the customer's stylesheet (cssSource): a customer theme file can now change every --td-* token, theme color and bubbles included, without !important; values that could break out of the CSS rule are ignored; the token defaults have no specificity (:where), because launch.js loads the widget stylesheet at the end of the iframe body, after the tokens and the customer's file
- **fixed** (features-2612/generative-ui-v1): the redesigned conversation and home headers keep the classes they had before (.c21-header, .c21-header-button, .c21-title), so the customers' stylesheets (cssSource) written for them keep working; the old .c21-header layout rules skip them
- **fixed** (features-2612/generative-ui-v1): a project that still sends the old default colors (e.g. themeColor #2a6ac1 saved by older dashboards) gets the whole new look: the old defaults become the new ones (#2B50E8, #F4F6FA, #1A2234) before they are used, instead of the new layout with the old blue on bubbles, send and buttons

# 5.4.2
- **bug-fixed**: voice mode shows "Listening..." only once, in the message box
- **bug-fixed**: no send button in voice mode, so a voice message can no longer be sent twice
- **bug-fixed**: the voice transcript clears once the message is sent
- **bug-fixed**: starting or closing voice mode keeps the last messages in view
- **bug-fixed**: no new message beep while recording an audio message or in voice mode

# 5.4.1
- **bug-fixed**: a stored token the server no longer accepts (e.g. after the signing key is rotated) no longer makes the widget disappear for good: the visitor starts over as a new anonymous visitor; banned visitors are still hidden


# 5.4.0
- **added**: support to angular 22 engine
- **changed**: icons set

# 5.3.3
- **added**: with interruption on, the flow can set how much the assistant lowers its voice while you talk over it, how long it waits after you stop before the volume comes back, and the longest time the volume stays lowered (Voice settings in the Design Studio, sent by the speech proxy). Without them it keeps 15%, 1.2 s and 6 s

# 5.3.2

# 5.3.2-rc1
- **bug fixed**: a new guest could reopen and write in the conversation of a previous guest in the same browser (e.g. after the host site ran `localStorage.clear()`). The stored `recipientId` is now bound to the user that owns it (`recipientIdOwner`) and is discarded when another user is authenticated, after an anonymous sign-in, on `logOut()` and when the logged user changes
- **bug fixed**: `clear()` of the widget storage now clears `sessionStorage` when `persistence` is `session` (before it always cleared `localStorage`), so `logout` and `reInit` really remove the widget keys

# 5.3.1
- **bug fixed**: uploadService and tiledeskRequestSerivce cannot able to get tiledeskToken until widget is opened 

# 5.3.0
- **added**: you can talk with the assistant in real time. A voice mode button in the message box starts and stops the conversation; what you say appears in the chat, and the reply is both spoken and written
- **added**: while the assistant is speaking, the words light up one by one so you can follow the text along with the voice. Older messages stay as they are
- **added**: if interruption is enabled, you can start talking again while the assistant is still speaking. It lowers its voice right away and then stops to listen to you
- **added**: a soft keyboard sound plays while the assistant is preparing its answer, so the wait is not silent
- **changed**: the voice-note button stays hidden while a live voice conversation is in progress
- **changed**: audio controls are easier to use with a keyboard or a screen reader, and their labels follow the widget language
- **bug fixed**: a brand-new chat no longer looks archived, so you can write and send the first message

# 5.2.3
- **changed**: added "source" parameter to URL preview

# 5.2.1
- **bug fixed**: prevent avatar display when audio stream is active in conversation content
- **changed**: refined message margin logic and updated widget/firebase configuration for local development
- **changed**: simplified textarea background color and removed unused image in conversation footer
- **changed**: updated `remoteConfigUrl` settings for widget configuration
- **changed**: switched Docker builder stage base image to `node:20.12.2-bookworm-slim`
- **changed**: upgraded Angular and build tool dependencies to align with version 5.2.1
- **changed**: cleaned up and enhanced unit tests for conversation and audio components
- **added**: integrated Playwright for end-to-end testing
- **added**: comprehensive accessibility documentation for the Tiledesk Web Widget

# 5.2.0 

# 5.1.32-rc13
- **added**: VAD speech state events (`speechStart$`, `speechEnd$`) to improve UI/state transitions around user speech
- **changed**: stream audio footer UI — stream button expands into a “Terminate” pill with animated level bars driven by mic intensity; recorder icon hidden while streaming; textarea width adjusted while streaming
- **changed**: `StreamAudioSpectrum` — consolidated stream spectrum + stream button visuals into a single component with improved silence vs speaking handling and volume-driven bar heights
- **changed**: conversation layout while streaming — adjusted received bubble sizing (`fullSizeMessage`) and loading spinner spacing (`fullSize`) for full-width stream mode



# 5.1.35
- **bug fixed**: updated url preview, added displayed fields

# 5.1.34
- **bug fixed**: if last message is ulr_preview shows previous message buttons

# 5.1.33
- **bug fixed**: widget not loaded because blob block loading in lauch.js

# 5.1.33-rc7
- **added**: added more URL source types in kb_json_sources

# 5.1.33-rc5
- **added**: cssSource tiledeskSettings property to manage and override widget style 

# 5.1.33-rc4
- **bug fixed**: bug fixed extractUrlsFromText

# 5.1.32-rc18
- **bug fixed**: bug fix css kb_json_sources

# 5.1.32-rc17
- **bug fixed**: empty message in preview URLs

# 5.1.32-rc16
- **added**: added chat-json-sources to preview URLs

# 5.1.32-rc15
- **changed**: redemptionMs: 800

# 5.1.32-rc14
- **changed**: minor ui fixed

# 5.1.32-rc13
- **added**: VAD speech state events (`speechStart$`, `speechEnd$`) to improve UI/state transitions around user speech
- **changed**: stream audio footer UI — stream button expands into a “Terminate” pill with animated level bars driven by mic intensity; recorder icon hidden while streaming; textarea width adjusted while streaming
- **changed**: `StreamAudioSpectrum` — consolidated stream spectrum + stream button visuals into a single component with improved silence vs speaking handling and volume-driven bar heights
- **changed**: conversation layout while streaming — adjusted received bubble sizing (`fullSizeMessage`) and loading spinner spacing (`fullSize`) for full-width stream mode



# 5.1.32-rc12
- **changed**: voice acquisition blocking during TTS response — pause VAD after user speech ends until the TTS response cycle completes; added safety timeout and `isAcquisitionBlocked$` to drive UI (e.g. greyed spectrum)
- **chore**: version bump to `5.1.32-rc12`

# 5.1.32-rc11
- **added**: global TTS stop — `TtsAudioPlaybackCoordinator.stopAll()` + `stopAllPlayback$` to abort current and queued TTS playback and reveal full message text
- **changed**: stop TTS playback when closing stream audio
- **chore**: version bump to `5.1.32-rc11`

# 5.1.32-rc10
- **added**: TTS playback state (`isTTSPlaying$`) to coordinate voice UI and suppress mic segment emission while the bot is speaking
- **changed**: stream spectrum theme color turns grey while TTS is playing


# 5.1.32-rc9
- **added**: mic-triggered TTS interruption — when VAD detects user speech, stop current TTS playback, clear the queue, and reveal the full message text
- **added**: global TTS stop API (`TtsAudioPlaybackCoordinator.stopAll()` + `stopAllPlayback$`) to stop current + queued TTS playback from UI/events (e.g. close stream)
- **changed**: `chat-audio-sync` TTS playback now streams audio via authenticated POST to `message.metadata.src`, sending `voiceSettings` + `text` and `streaming: true`
- **changed**: stream UI spectrum — removed circular orb and stretched the spectrum line to fill the `#streamAudioAlert` width with 10px side padding
- **changed**: conversation content layout while streaming — adjusted received bubble left margin and loading spinner margins for full-size mode


# 5.1.32-rc8
- **changed**: updated the dev environment defaults to align with the stage setup (remote config URL, API endpoints, logging level, storage prefix, and related settings)

# 5.1.32-rc7
- **added**: `StreamAudioSpectrum` component for audio visualization in the streaming footer UI
- **added**: TTS playback coordinator queue — ensures TTS messages play sequentially without interrupting the previous one
- **changed**: `chat-audio-sync` — updated TTS audio handling to support streaming playback and improved autoplay/animation timing
- **changed**: iframe loader (`launch.js`, `launch_template.js`) — streamlined loading logic and improved error handling, with fixes for localhost environments

# 5.1.32-rc4
- **added**: “Close stream” control (`.close-stream-button`) — content and sheet bottom offset in fullscreen using `--chat-footer-stream-button-height` only while the stream is listening (`isStreamAudioActive`); variables in `_variables.scss`.
- **added**: `VoiceService.discardCurrentRecordingSegment()` — when a message arrives from another sender during streaming, the current WebM segment is discarded (no upload) without stopping mic/VAD; `interruptStreamDueToPeerMessage()` in the footer no longer clears `isStreamAudioActive`.
- **changed**: `#streamAudioAlert` — band above the footer with a frosted-glass look (`backdrop-filter`, semi-transparent `color-mix`).

# 5.1.32-rc3
- **changed**: `nginx.conf` (Docker image) — explicit MIME types for `.mjs`, `.wasm`, `.onnx` and `default_type` at `http` level (avoids `text/plain` on ONNX/VAD modules behind containerized deploys).
- **chore**: removed deprecated Amazon beta/prod deploy scripts from the repository.

# 5.1.32-rc2
- **bug fixed**: minor streaming icon UI fixed
- **changed**: Refactor stream audio button UI in the conversation footer (layout / classes).

# 5.1.32-rc1
- **added**: Voice pipeline — VAD (`@ricky0123/vad-web`) with ONNX Runtime WASM served from `/assets/onnx` (`copy-onnx-wasm`), `VoiceService` with `audioSegment$` (WebM segments) and optional STT/TTS via unified OpenAI provider using `HttpClient`, transcript / error fields on segment payloads.
- **added**: Stream audio UI in conversation footer — toggle, real-time volume stream and animated waveform (`volume$`); mic session lifecycle wired to upload segments on speech end.
- **added**: `MessageModel.isJustRecived` — set when ingesting messages (MQTT/Firebase `addCommandMessage` for `command.type === "message"`, and default for non-command messages in `addedMessage` / `addedNew`) to distinguish “new in session” vs history.
- **added**: `chat-audio-sync` for TTS messages — karaoke-style word sync to audio, full `message` input, typography aligned with text bubbles; skips animation when `isJustRecived === false`; after playback ends sets `message.isJustRecived = false` so replays show full text without re-animating.
- **bug fixed**: `AnalyserNode.getByteFrequencyData` TypeScript error — `Uint8Array` created from an explicit `ArrayBuffer` for correct DOM typings.
- **bug fixed**: `isStreamAudioActive` no longer derived from per-frame mic level (`volume > 1`), which caused the stream button / active state to flash continuously while listening.

# 5.1.30
- **bug fixed**: startHidden is not working properly

# 5.1.30-rc3
- **bug fixed**: bug fix user-typing with human is not available

# 5.1.30-rc2
- **bug fixed**: bug fix disabled user-typing with human

# 5.1.30-rc1
- **bug fixed**: startHidden is not working properly

# 5.1.28
- **bug fixed**: fixed Bot/Human conversation detection by correctly classifying bot replies

# 5.1.27
- **bug fixed**: centralized fullscreen management on mobile and handled the case of the closed widget that remained fullscreen
- **changed**: start with authentication if hasCalloutInWidgetConfig is true
- **changed**: Force authentication if ageChangeVisibilityDesktop or PageChangeVisibilityMobile is OPEN
- **changed**: Set the default autoStart value to false
- **added**: Added the open widget loading spinner
- **changed**: Load the widget without authentication and display the speech bubble

# 5.1.27-rc3
- **bug fixed**: fixed Bot/Human conversation detection by correctly classifying bot replies

# 5.1.27-rc2
- **bug fixed**: centralized fullscreen management on mobile and handled the case of the closed widget that remained fullscreen

# 5.1.27-rc1
- **added**: closeChatInConversation parameters
- **added**: close chat button under textarea footer component

# 5.1.26-rc6
- **changed**: mobile always opens fullscreen and ignores legacy stored size”.
- **changed**: changed user-typing 

# 5.1.26-rc5
- **changed**: Hide the resize-widget button when on mobile
- **added**: added "I'm thinking" when the bot responds

# 5.1.26
- **bug fixed**: attachment buttons text alignment

# 5.1.25
- **bug fixed**: attachment buttons in messages now respect the container max width and wrap/break long labels instead of being clipped

# 5.1.24
- **security**: hardened Markdown link rendering by blocking dangerous protocols (e.g. `javascript:`, `data:`, `vbscript:`) and preventing unsafe links from being rendered as anchors
- **changed**: refactored `MarkedPipe` to simplify Markdown parsing, improve link rendering via a custom `marked` renderer, and streamline newline handling (`\\n` → `\n`)

# 5.1.23
- **changed**: API for upload a file/iamges

# 5.1.22
- **changed**: Updated Launch.js for Wix and Shopify by bypassing scrdoc

# 5.1.21 
- **bug fixed**: saved the widget's size state to local storage (in HP conversations)

# 5.1.20
- **changed**: marked pipe do not render /n 

# 5.1.19 
- **bug fixed**: show bottom scroll button and unread message badge only when I'm not at the bottom of the page
- **changed**: allow HTML code to be inserted into messages, but do not parse the code. Ensure coexistence with Markdown.
- **bug fixed**: after sending a multi-line message, the text area remains open on multiple lines.
- **bug fixed**: fixed widget animation when opened
- **bug-fixed**: line-height in markdown
- **bug-fixed**: when i move to top mode and close the widget, the balloon moves to the right
- **changed**: saved the widget's size state to local storage. The parameter flow is (default → storage → settings → URL)

# 5.1.18
- **added**: Implemented Shadow DOM in the text component to isolate HTML and Markdown rendering in a safe and protected context
- **changed**: Adapted text component styles to support Shadow DOM (removed ::ng-deep, added styles for common markdown elements)
- **security**: HTML/Markdown content is now rendered in an isolated Shadow DOM, improving security and preventing interference with the rest of the application

# 5.1.17
- **bug-fixed**: set the maximum width on a message with iframe

# 5.1.16
- **changed**: "close chat" header conversation menu button enabled in chatbot-panel.html 

# 5.1.15 
- **changed**: Load local translations before remote ones

# 5.1.14 
- **bug-fixed**: stopped loading local language json file

# 5.1.13 
- **bug-fixed**: set default widget size
- **changed**: Updated the translations of the tooltips in the footer-component
- **changed**: Refactored the network-offline component and made it generic for displaying errors (now error-alert.component)
- **bug-fixed**: set the color of the buttons with visibility control to the font color (setButtonColors function)

# 5.1.12
- **bug-fixed**: check showEmojiFooterButton to enable/disable emojii
- **bug-fixed**: markdown is fired as an emojii and blocked by isEmojii check fn

# 5.1.7-rc7
- **bug-fixed**: button new_conversation always appear. added subscription to conversationAdded

# 5.1.7-rc6
- **added**: Added MAX_ATTACHMENT_ERROR error message when uploading a file larger than 10 MB

# 5.1.7-rc5
- **bug-fixed**: bug fixed BUTTON STYLES

# 5.1.7-rc4
- **bug-fixed**: bug fixed widget fullscreen style

# 5.1.7-rc3
- **changed**: replace extractUrls

# 5.1.7-rc2
- **bug-fixed**: translations completed
- **changed**: set wait to 0 if messages have already been read

# 5.1.7-rc1
- **changed**: replace fullname with firstname
- **added**: added tooltip on attachment an emoji
- **bug-fixed**: bug fixed button color
- **bug-fixed**: bug fixed min-height message-receive
- **bug-fixed**: bug-fixed css footer

# 5.1.7

# 5.1.6

# 5.1.5
# 5.1.4

# 5.1.3-rc1
- **changed** Check if the uploaded file extension directly matches one of those allowed in the control panel (e.g. .xls)

# 5.1.3

# 5.1.2-rc9
- **added** .xls and .xlsx to file Upload Accept

# 5.1.2-rc8
- **bug-fixed**: css margin icon
- **added**: added text verification to delete dangerous patterns

# 5.1.2-rc7
- **bug-fixed**: ctest button color (#ffffff)

# 5.1.2-rc6
- **bug-fixed**: cannot upload xlsx files

# 5.1.2-rc5
- **bug-fixed**: css buttons and bubble sender 

# 5.1.2-rc4
- **changed**: css sender fullname 

# 5.1.2-rc3
- **changed**: disabled badge on launcher-button
- **bug-fixed**: fullscreen widget position
- **bug-fixed**: handleIframeHeight disappears when the widget is closed and a new message arrives
- **changed**: changed avatar size

# 5.1.2-rc2
- **bug-fixed**: set css carousel
- **changed**: set css top-size

# 5.1.2-rc1
- **bug-fixed**: set left alignment, border-round as uipath, removed animation on over
- **changed**: Leave the same text area in the intermediate size
- **bug-fixed**: shadow that appears suddenly
- **bug-fixed**: missing animation from intermediate to large
- **changed**: reduce and update padding and resolution of text area icons
- **bug-fixed**: check button padding in the header

# 5.1.1-rc2
- **bug-fixed**: marked update @types/marked

# 5.1.1-rc1
- **bug-fixed**: marked pipe not renders urls

# 5.1.0

# 5.1.0-rc34
- **bug-fixed**: css fixed carousel

# 5.1.0-rc33
- **changed**: updated "marked library" from 4.0.16 to 16.3.0 - enabled list and table

# 5.1.0-rc32
- **bug-fixed**: overlay--popup

# 5.1.0-rc31
- **bug-fixed**: fixed the text area css

# 5.1.0-rc30
- **changed**: left-aligned buttons with variable widths, like UIPath
- **changed**: input text area, CSS changed, like ChatGPT style
- **changed**: increased chatbot width in top-size view with maximum width like UIPath
- **changed**: added dark screen in top-size view

# 5.1.0-rc29
- **bug-fixed**: Bug fix for vertical position of widget ball

# 5.1.0-rc28
- **changed**: added buttons to change widget size in header 
- **bug-fixed**: fixed bug widget's balloon position when closed 

# 5.1.0-rc27
- **bug-fixed**: minor fix on avatar image and textarea style 

# 5.1.0-rc26
- **added**: buttons attachments aligned to bubble message
- **changed**: enable new textarea style if width is grather than 688px
- **bug-fixed**: fullscreenMode is not enabled (css class override fullscreen style)

# 5.1.0-rc25
- **added**: allowedUploadExtentions property from api call

# 5.1.0-rc24
- **added**: size tiledeskSettings property

# 5.1.0-rc23
- **added**: hideHeaderConversation tiledeskSettings property

# 5.1.0-rc22
- **changed**: footer UI if fullscreenMode is enabled
- **changed**: buttons alignment if fullscreenMode is enabled
- **changed**: animation while increase/descrease widget size

# 5.1.0-rc21
- **bug-fixed**: shadow is visible while decrease widget size

# 5.1.0-rc20
- **added**: fontFamilySource settings variable
- **added**: --font-family-bubble-message as variable to manage custom font
- **removed**: fontSize and fontFamily as input property in bubble-message component

# 5.1.0-rc19
- **added**: ability to maximize, minimize and fullscreen the widget window
- **added**: variable for font-family attribute css value

# 5.0.102
- **bug-fixed**: cannot add message if array is empty

# 5.0.101
- **bug-fixed**: removed private note msgs

# 5.1.0-rc18
- **bug-fixed**: allowedOnSpecificUrl 

# 5.1.0-rc17
- **added**: allowedOnSpecificUrl and allowedOnSpecificUrlList to manage list of pattern url to allow to load the widget

# 5.1.0-rc16
- **added**: hideOnSpecificUrlList replaced in favour of hideOnSpecificDomainList

# 5.1.0-rc15
# 5.1.0-rc14
- **added**: ability to hide widget on selected domains based on hideOnSpecificDomainList variable

# 5.1.0-rc13
- **added**: ability to manage embedded chatbot-panel.html page into an iframe and hide some elements

# 5.1.0-rc12
- **added**: ability to get all my request from Tiledesk API

# 5.1.0-rc11
- **bug-fixed**: removed private note msgs

# 5.1.0-rc10
- **bug-fixed**: minor fix allowed urls

# 5.1.0-rc9
- **bug-fixed**: minor fix allowed urls

# 5.1.0-rc8
- **added**: ability to filter on urls attached to message textarea 

# 5.1.0-rc7
- **added**: ability to allows emoji after message is sent

# 5.1.0-rc6
- **removed**: hideRestartConversationOptionsMenu

# 5.1.0-rc5
# 5.1.0-rc4
- **bug-fixed**: Dockerfile for angular 18

# 5.1.0-rc3
- **added**: angular 18

# 5.1.0-rc2
- **added**: angular 17
# 5.0.99

# 5.0.99-rc1
- **bug-fixed**: audio duration not showed in mobile browser

# 5.0.98
- **bug-fixed**: meta info not rendered correctly

# 5.0.97

# 5.0.96

# 5.0.95
- **bug-fixed**: first message is fired twice ( from /event and from /messages with hiddenMesage)

# 5.0.94

# 5.0.94-rc7
- **added**: touchstart and touchend events for mobile mic footer button

# 5.0.94-rc6
- **bug-fixed**: logoChat is not rendered if contains special characters (ex. "(" or ")" ) in the name of the resource

# 5.0.94-rc5
- **bug-fixed**: onNewConversationWithMessage create new conv and not use che current one just created

# 5.0.94-rc4
- **added**: publish onMessageCreated only if status is >= 100

# 5.0.94-rc3
- **bug-fixed**: if hiddenMessage exist, onNewConversation event is not fired

# 5.0.94-rc2
- **added**: onNewConversation event in chatbot-panel.html page for logs 

# 5.0.94-rc1
- **changed**: postMessage to cds for current intentMessage

# 5.0.93
- **changed**: disabled sound on chatbot-panel.html

# 5.0.92
- **added**: displayOnDesktop and displayOnMobile parameters in test mode with true value

# 5.0.91

# 5.0.91-rc4
- **changed**: audio-track to audio component renamed

# 5.0.91-rc3
- **added**: showAudioRecorderFooterButton property variable

# 5.0.91-rc2
- **changed**: colors for chat-audio-track component managed

# 5.0.91-rc1
- **changed**: enabled showRegisterAudioFooterButton button 

# 5.0.90 in PROD

# 5.0.90-rc.4
- **added**: ability to manage footer audioRecord button

# 5.0.90-rc.2
- **added**: ability to manage footer attachment and emoji buttons

# 5.0.90-rc.1
- **bug-fixed**: if autoStart is false, container page is blocked on mobile when onPageChangeVisibilityMobile is set to 'open'
 
# 5.0.89 in PROD

# 5.0.88 in PROD

# 5.0.89-rc.2
- minor fix

# 5.0.89-rc.1
- **added**: remove recipientId from storage after conversation is closed

# 5.0.85-rc.2
- **added**: loading progress indicator while closing a conversation

# 5.0.85-rc.1
- **added**: hide header restart menu option if conversation is closed
- **removed**: continueConversationBeforeTime settings property

# 5.0.85 in PROD

# 5.0.84-rc.4
- **added**: checkAcceptedFile fn on dragleave event conversation-content component
- **added**: checkAcceptedFile fn  in conversation-footer component

# 5.0.84-rc.3
- **changed**: index-dev lib order import

# 5.0.84-rc.2
- **changed**: bootstrap, jquery and font-awesome libs

# 5.0.84-rc.1
- **removed**: innerHtml from document element

# 5.0.83 in PROD

# 5.0.83-rc.4
- **added**: confirm-close modal before close a chat

# 5.0.83-rc.3
- **added**: send '/start' info message on restart header menu option
- **bug-fixed**: close header menu option not send the last conversation id to close

# 5.0.83-rc.2
- **changed**: ui improvements on audio elements 

# 5.0.83-rc.1
- **added**: ability to send and receive voice message into the conversation

# 5.0.82 in PROD

# 5.0.82-rc.4
- **bug-fixed**: action buttons inside gallery not works

# 5.0.82-rc.3
- **changed**: close icon into home and conversation-detail components

# 5.0.82-rc.2
- **added**: automatically start widget after 5s

# 5.0.82-rc.1 
- **added**: automatically load widget if is on mobile device

# 5.0.81 in PROD

# 5.0.81-rc.2
- **added**: blank.html page to integrate widget on webview

# 5.0.81-rc.1 
- **added**: updateLeadInfo function in messageAdded subscription

# 5.0.80 in PROD

# 5.0.80-rc.2
- **changed**: background color network disconnection msg 

# 5.0.80-rc.1
- **added**: network-offline component to manage network connection/disconnection
- **added**: onDisconnect MQTT method to subscribe and manage reconnect/close/offline event
- **changed**: v0.1.12.8 chat21client.js

# 5.0.79 in PROD

# 5.0.79-rc.3
- **added**: downloadURL in metadata obj while sending message from tiledesk

# 5.0.79-rc.2
# 5.0.79-rc.1
- **added**: do not sound again on conv.added if chrome reconnect after inactivity timeout 

# 5.0.78 in PROD

# 5.0.77 in PROD

# 5.0.77-rc.2
- **bug-fixed**: if user click on proactive attachment button, widget show prechatForm 

# 5.0.77-rc.1
- **added**: ability to programmatically open an old conversation by request_id

# 5.0.76 in PROD

# 5.0.75 in PROD
- **bug-fixed**: WELCOME_TITLE and WELCOME_MSG translation labels not rendered

# 5.0.75-rc.1
- **added**: image preview iframe on image click

# 5.0.74 in PROD

# 5.0.74-rc.5
- **bug-fixed**: minor improvement labels

# 5.0.74-rc.4
- **added**: clearStorage method to index-dev.html file

# 5.0.74-rc.3
- **added**: brand-service and BrandResources class to manage resources

# 5.0.74-rc.2
- **added**: clearStorage public method from external iframe

# 5.0.74-rc.1
- minor improvement

# 5.0.73 in PROD

# 5.0.73-rc.1
- **bug-fixed**: labels fixed

# 5.0.72 in PROD

# 5.0.72-rc.3
- **changed**: API_URL template key in favour of SERVER_BASE_URL

# 5.0.71.5 in PROD

# 5.0.71.4 in PROD

# 5.0.72-rc.2
- **bug-fixed**: update attributes after setAttributeParameter external function is called

# 5.0.72-rc.1
- **changed**: set retain option in mqtt connection as FALSE

# 5.0.71.3 in PROD
- **bug-fixed**: removed img filter from home footer section

# 5.0.71.2 in PROD
- **bug-fixed**: widget do not restart conversation in chatbot-panel.html file

# 5.0.71.1 in PROD
- **bug-fixed**: WELCOME_TITLE and WELCOME_TITLE not showed if user change them on dashboard widget settings

# 5.0.71 in PROD

# 5.0.71-rc.13
- **bug-fixed**: wellcome message string

# 5.0.71-rc.12
- **changed**: index.js, index-dev.js and chatbot-panel.js UI improved 

# 5.0.71-rc.11
- **added**: INFO_MESSAGE_TYPE enum added to manage info message keys into message.attributes object
- **changed**: translations aligned for all lang
- **changed**: index.js, index-dev.js and chatbot-panel.js UI improved

# 5.0.71-rc.10
- **bug-fixed**: signInWithCustomToken override tiledesk_token key 

# 5.0.71-rc.9
- **added**: brandSrc env property

# 5.0.71-rc.8
- **changed**: chatbot-panel.html page UI (added header as style)
- **bug-fixed**: drop-zone area wrong height if footer in not visible
- **bug-fixed**: set archived conversations as read always 

# 5.0.71-rc.5
- **bug-fixed**: last-message box is visible also if text is empty

# 5.0.71-rc.4
- **added**: uploadProfile method into upload.service files
- **bug-fixed**: if hiddenMessage is present and user restart conversation from header menu, flow does not restart from beginning
- **bug-fixed**: do not disable url buttons on carousel element
- **bug-fixed**: do not sound if convAdded is fired and on reconnect event
- **bug-fixed**: init Rules only if widget is closed
- **removed**: 'Powereb By Tiledesk' on conversation and home components only for chatbot-panel.html page

# 5.0.71-rc.3
- **added**: delete method for firebase-upload service
- **added**: size attribute to metadata object while uploading file 
- **bug-fixed**: cannot read property of undefined while reading auth() in onOpenCloseWidget method with singleConversation mode active

# 5.0.71-rc.2
- **added**: hiddenMessage tiledesk property to start a conversation with an hidden info message
- **added**: ability to listen from parent message and start a new Conversation with an hidden intentName info message
- **changed**: minor UI fix carousel component

# 5.0.71-rc.1
- **added**: ability to start conversation from an intent hiddenMessage name
- **added**: postMessage to notice parent the current message
- **changed**: carousel UI if image is not available

# 5.0.70 in PROD

# 5.0.70-rc.1
- **changed**: chat21client.js version to v0.1.12.5
- **changed**: set callback function on chat21client.connect without wait the subscription get back

# 5.0.69 in PROD

# 5.0.69-rc.2
- **changed**: chat21client.js version to v0.1.12.5
- **changed**: set callback function on chat21client.connect without wait the subscription get back

# 5.0.69-rc.1
- **added**: display/dispose widget on mobile/desktop behavior
- **added**: open/close widget on page change behavior
- **added**: 'redirect' action link on message type 'redirect'

# 5.0.68 in PROD
- **bug-fixed**: metadata.includes is not a function at isAudio function

# 5.0.67 in PROD
- **bug-fixed**: when refresh the page and an already open conversation is selected, footer is blocked 
- **bug-fixed**: pdf preview image is not contained into its container
- **bug-fixed**: cannot push isHere() for presence management if user is disconnected and a notification is received

# 5.0.66 in PROD
- **added**: LWT e imHere() for presence management

# 5.0.65 in PROD

# 5.0.65-rc.1
- **added**: disconnectTime tiledesk property to manage the time before disconnecting from messaging system if no interaction is fired while the widget is in closed status
- **bug-fixed**: numbered list reduce the font-size of the bubble-message
- **bug-fixed**: init() method of conversationHandler.service is not called after a refresh page

# 5.0.64 in PROD
- **removed**: LWT e imHere() for presence management
- **removed**: tooltip lib

# 5.0.63 in PROD
- **added**: LWT e imHere() for presence management

# 5.0.63-rc.1
- **added**: skip info messages in conversations-list component

# 5.0.62 in PROD
- **added**: pending messages
- **added**: disconnect from messaging handler if no interaction exist within 1 minute
- **bug-fixed**: cannot able to send messages due to undefined in conversationHandlerService

# 5.0.61-rc.1
- **added**: 'flags' emojii category in conversatio-footer component
- **added**: 'share prototype' button inside 'chatbot-panel.html' page to copy link to clipboard
- **added**: forceDisconnet var to disconnet messaging client if no interaction is handled within 60s

# 5.0.60 in PROD

# 5.0.60-rc.2
- **bug-fixed**: callout not showed in index.html and index-dev.html pages

# 5.0.60-rc.1
- **bug-fixed**: index.html and index-dev.html pages don't load widet on mobile browsers

# 5.0.59 in PROD

# 5.0.59-rc.4
- **bug-fixed**: texarea remains disabled if messages array has the last (non ordered) timestamp message set with 'disabledTextArea' set to true

# 5.0.59-rc.3
- **bug-fixed**: if mobileMarginX or MobileMarginY is set, widget do not fit on fullscreen once is opened

# 5.0.59-rc.2
- **added**: handler for buttons in last-message component
- **changed**: tooltip custom directive
- **changed**: user-avatar size in last-message component

# 5.0.59-rc.1
- **added**: hashing while building dist files

# 5.0.58 in PROD

# 5.0.57 in PROD

# 5.0.57-rc.5
- **changed**: chat21client.js to v0.1.12.5 (window scope fixed)
- **changed**: tiledesk logo in conversation and home components

# 5.0.57-rc.4
- **changed**: set calloutStatus to false as default value

# 5.0.57-rc.3
- **changed**: tiledesk logo during conversation
- **changed**: show entire text of buttons
- **bug-fixed**: window.location is undefined in chat21client.js

# 5.0.57-rc.2
- **changed**: tiledesk logo during conversation
- **removed**: image loader wrapper
- **bug-fixed**: callout not render right height if heavy image is received

# 5.0.57-rc.1
- **added**: fileUploadAccept as a tiledesk property
- **added**: tiledesk logo during conversation
- **added**: presence manger on mqtt service
- **changed**: new conversation-footer UI
- **removed**: fileUploadAccept from envs and template

# 5.0.56 in PROD

# 5.0.56-rc.6
- **bug-fixed**: setPresence not fired due to undefined reading Query in database
- **bug-fixed**: multiple rules was done--> do only the first that match the regex

# 5.0.56-rc.5
- **added**: if hideFooterTextReply is set to true, hide footer input area and display logo
- **added**: mobileMarginX and mobileMarginY property to dev page
- **added**: root css variable to manage dynamic iframe height
- **changed**: minor UI changes in last-messsage and bubble-message components to display trasnsparent background if image/iframe/gif is received/sent
- **bug-fixed**: dynamic height in .messagePreview container div modify the height of the entire iframe also when it is open

# 5.0.56-rc.4
- **added**: function to manage messagePreview height programatically
- **added**: implementation of commands messages inside callout component
- **added**: isFirstMessage, isSameSender, isLastMessage, isFirstMessage function to utils-message
- **removed**:  margin-block of inner p html tag in chat-text base message component
- **bug-fixed**: cannot read trim() of undefined with image text message

# 5.0.56-rc.3
- **added**: widget loading in chatbot-panel.html page

# 5.0.56-rc.2
- **added**: firebase laxy loading
- **added**: dynamic base herf to load chunk files
- **added**: get and set method for chatClient mqtt lib
- **changed**: fire initWidget to 'complete' event of document
- **changed**: replace moment with dayjs
- **removed**: @import for sass/variables constants file
- **removed**: unsed directives and imports
- **removed**: ngx-moment and moment in favour of dayjs

# 5.0.56-rc.1
- **added**: custom colors to senderFullname to better distinguish the user
- **bug-fixed**: cannot read text.trim() of undefined if no text is sent with an image
- **bug-fixed**: markdown not split work correctly
- **bug-fixed**: dispose loader bubbles if wait command message is received

# 5.0.55 in PROD
- **added**: preflight property to /message API body

# 5.0.54 in PROD

# 5.0.53-rc.8
- **bug-fixed**: if tiledeskAuth get 401 error do logOut

# 5.0.53-rc.7
- **bug-fixed**: start message was shown twice
- **bug-fixed**: is showAvailableAgents is false and no conversations exist, 'new conversation' button not displayed 

# 5.0.53-rc.6
- **changed**: removed wait object from Rule model
- **bug-fixed**: splitted message lose original parent message attributes
- **bug-fixed**: preChat form element UI padding

# 5.0.53-rc.5
- **changed**: minor improvements for last-message component UI
- **changed**: last-message UI for long text message and long attachment buttons
- **removed**: automatic open widget after 3s on index.html
- **bug-fixed**: on click over callout not opens widget correctly if singleConversation is active                                                                     

# 5.0.53-rc.4
- **added**: proactive rules from /widget/botsRules
- **added**: imHere method for presence service
- **added**: limit parameter to message-attachment component
- **added**: send message on attachment button clicked on last-message component
- **added**: events service
- **added**: /requests/messages tiledesk api
- **added**: convertConversationToMessage utils function in last-message component
- **changed**: last-message UI
- **upgraded**: chat21client.js to v0.1.12.4
- **changed**: pipe files moved from /directives folder to /pipe folder
- **changed**: moved isSender function from service to utils-message
- **bug-fixed**: location.href and document.title is wrong (about:srcdoc)
- **bug-fixed**: wait 2s before publish ImHere event to MQTT presence

# 5.0.53 in PROD

# 5.0.53-rc.3
- **added**: html descriptions to index.html and index-dev.html
- **changed**: script tag for style.css to link tag with rel="stylesheet"
- **changed**: binding to tiledesk iframe from scr to srcdoc 
- **removed**: base_script.html 
- **removed**: jquery plugin
- **removed**: relativeLinkResolution from forRoot in RooterModule

# 5.0.53-rc.2
- **added**: angular 15 engine
- **added**: custom tooltip directive
- **changed**: buildOptimization ng build parameter to build-optimization
- **removed**: ng2-tooltip-directive and ng2-tooltip-directive-ng13fix
- **removed**: initializatoin of abstract variables in chat21-core abstract providers
- **removed**: enableIvy parameter from tsconfig.json

# 5.0.53-rc.1
- **added**: Rules class (work in progress)
- **added**: base_script.html to load element inside tiledesk-iframe
- **added**: getLoggerConfig to logger service
- **removed**: document.write() injection
- **removed**: unused html test file

# 5.0.52 in PROD

# 5.0.52-rc.4
- **bug-fixed**: getLastConversation for MQTTConversationsHandler service not return uid into conv object

# 5.0.52-rc.3
- **added**: build info in menu conversation-header component if singleConversation is enabled
- **bug-fixed**: splitted messages is shown twice
- **removed**: open automatically the widget after 3s in index-dev.html page

# 5.0.52-rc.1
- **changed**: background opacity in chatbot-panel html page
- **bug-fixed**: splitted messages is shown twice

# 5.0.51 in PROD

# 5.0.51-rc.2
- **added**: label to social channels
- **changed**: footer position index / index-dev / chatbot-panel
- **bug-fixed**: background size on mobile

# 5.0.51-rc.1
- **bug-fixed**: open method show prechat form if singleConversation mode is active
- **added**: first message text to whatsapp social channel link

# 5.0.50 in PROD
- **bug-fixed**: if only one department exist (not the default) widget starts conversation with default one

# 5.0.49 in PROD

# 5.0.49-rc.1
- **bug-fixed**: restartConversation default parameter was set to true
- **bug-fixed**: icon for html file moved to local resource
- **changed**: info-message UI

# 5.0.48 in PROD

# 5.0.48-rc.3
- **added**: startConversation method to start a new conversation from javascript method
- **added**: implementation of conversationChangedDetailed in MQTTConversationsHandler service
- **bug-fixed**: MQTTConversationsHandler service trigger onConversationsChanged every time conversation is loaded (is_new)

# 5.0.48-rc.2
- **added**: splitMessage in MQTTConversationHandler service
- **removed**: MESSAGE_TYPE_DATE

# 5.0.48-rc.1
- **bug-fixed**: chatbot-panel page not render background-image
- **bug-fixed**: if departmentID is the default department, widget do not setup its as departmentID to start convs with
- **bug-fixed**: if uploadEngine is native, set baseImageUrl as BASE_URL to upload and download images

# 5.0.47.1 in PROD

# 5.0.47 in PROD

# 5.0.47-rc.2
- **added**: whatsapp number added to home
- **added**: chatbot-panel page to host chatbot template
- **added**: facebbok messanger channel link to home component
- **added**: telegram channel link to home component

# 5.0.47-rc.1
- **added**: sourceTitle info in attributes
- **added**: restartConversation settings parameter to ALWAYS restart a conversation if singleConversation mode is active
- **bug-fixed**: aligned title header component vertically
- **bug-fixed**: chinese characters not displayed due to isEmojii function
- **bug-fixed**: mqtt-conversations-handler service publish wrong changed conversation

# 5.0.46 in PROD

# 5.0.46-rc.4
- **added**: participants property to index-dev list
- **changed**: converation-preview UI

# 5.0.46-rc.3
- **added**: participants tiledesk property to set specific chatbot/humans to talk with

# 5.0.46-rc.2
- **added**: scale on hover in message buttons
- **changed**: set themeColorOpacity to 100 as default value
- **bug-fixed**: 'Lead Updated' not fired if showInfoMessage property not contains 'LEAD_UPDATED' key

# 5.0.46-rc.1
- **bug-fixed**: localstorage save [object, object] for attributes key

# 5.0.45 in PROD
- **changed**: chat21client.js file to 1.12.3

# 5.0.44 in PROD
- **bug-fixed**: axios is undefined with MQTT engine

# 5.0.44-rc.1
- **added**: singleConversation and themeColorOpacity property on /widget api call
- **bug-fixed**: default image for file attachment non rendered

# 5.0.43 in PROD

# 5.0.43-rc.2
- **bug-fixed**: stylesMap is not defined yet

# 5.0.43-rc.1
- **bug-fixed**: form elements not set correctly themeColor variable
- **added**: dashboardBaseUrl to env to manage 'Go to Console' test-page button

# 5.0.42 in PROD

# 5.0.42-rc.1
- **bug-fixed**: if singleConversation is active, preChatForm is active and departmentID is still selected prechatForm component was shows for a fews
- **bug-fixed**: if singleConversation is active and close prechat icon is clicked, close widget, otherwize go to home
- **changed**: dynamically add shadow to chat21-conversation element
- **changed**: update widget status (open/closed) in app.component and not in launcher-button component

# 5.0.41 in PROD

# 5.0.41-rc.3
- **bug-fixed**: if singleConversation is active and allowReopen active, footer text-area is disabled

# 5.0.41-rc.3
- **added**: defaulf new label 
- **changed**: target from es2017 to es5

# 5.0.41-rc.2
- **added**: hideRestartConversationOptionsMenu property added to restar a new conversation ONLY IF singleConversation mode is active
- **removed**: fullscreenMode from message-attachment

# 5.0.41-rc.1
- **bug-fixed**: if bot has name 'Bot' and no 'bot_' prefix exist double avatar was shown
- **added**: remove bubble-message background if is image or iframe and no text is in message
- **added**: enbedJs variable to env and relative configurations file
- **changed**: frame and image loader background color
- **changed**: info-message UI

# 5.0.40 in PROD

# 5.0.40-rc.3
- **changed**: sender_fullname position and color
- merged: newUI branch into master

# 5.0.40-rc.2
- **bug-fixed**: if singleConversation is active, recipientId exist and widget is close, if open it not show preChatForm component

# 5.0.40-rc.1
- **added**: update userFullname and userEmail of user in customAttributes

# 5.0.39 in PROD

# 5.0.39-rc.8
- **changed**: color of sender_fullname -> same as bubbleReceivedTextColor
- **changed**: colors of footer, conversation-preview-footer, menu icons and typing's bounce(no dynamic color)

# 5.0.39-rc.7
- **bug-fixed**: if singleConversation mode is active and widget is closed, do not start new conversation flows
- **changed**: conversation-footer UI
- **changed**: conversation-preview component UI
- **changed**: selection-department UI
- **changed**: border-radius text-area
- **changed**: moved sender-fullname info from conversation-content to bubble-message
- **changed**: dynamically decide if show enbedJs element
- **added**: enbedJs and enbedJsBaseUrl property in envs file

# 5.0.39-rc.6
- **added**: ivy paraemter to angular build
- **added**: implemetation to es5 and es2017 files during prod-pre-dev envs
- **bug-fixed**: src url in *Enbed* option in index.html and index-dev.html files -> added dynamic url manadgement

# 5.0.39-rc.5
- **bug-fixed**: vendor.js file not found in prod env
- **bug-fixed**: home logo extension changed from png to svg
- **changed**: UI margin in home-conversations

# 5.0.39-rc.4
- **bug-fixed**: if no conversations and no agents available, 'new conversation' button not showed

# 5.0.39-rc.3
- **removed**: animation of incoming messages

# 5.0.39-rc.2
- **bug-fixed**: alignment of attachment buttons
- **bug-fixed**: footer images not contained into parent div
- **added**: new UI in home if only 1 agent is available and no conversations exists
- **changed**: bubbleReceivedBackground color and bubbleReceivedTextColor default value	
- **changed**: box-shadow in footer component
- **changed**: scroll bar thumb color
- **removed**: border from avatar

# 5.0.39-rc.1
- **added**: new UI

# 5.0.38 in PROD

# 5.0.38-rc.2
- **bug-fixed**: add programmatically shadow after widget is loaded
- **bug-fixed**: widget corners change if browser zoom is greater then 100%
 
# 5.0.38-rc.1
- **bug-fixed**: if only one department is active, singleConversation is active footer is not disabled if close a conversation and start a new one with hideFooterTextReply: true
- **bug-fixed**: if more than two department is active and new conversation is starting, component flashes before loaded (removed slid-in-right animation)

# 5.0.37 in PROD

# 5.0.37-rc.3
- **added**: if fullscreenMode is active, attachments button should be aligned left and not right
- **added**: multi-language to MEMBER_LEFT_GROUP and LEAD_UPDATED info messages
- **removed**: zone-flag import due to bad ui animation when close widget

# 5.0.37-rc.2
- **added**: onElementRendered event to scroll after image/frame is loaded
- **bug-fixed**: animation while opening widget due to 'load' zone-flag.ts varible
- **added**: onElementRendered event to scroll after a message-attachment is rendered in DOM

# 5.0.37-rc.1
- **bug-fixed**: error while trim an inexisting string in messageCommandGenerate
- **bug-fixed**: error while trin an inexisting string in generateMessageObject
- **bug-fixed**: showInfoMessage array options can't have a black space after ','
- **changed**: font color and size of sender_fullname in conversation-detail and home-conversations header titles components

# 5.0.36 in PROD

# 5.0.36-rc.1
- **added**: dispose external method to tiledesk widget
- **added**: manage behaviour for a banned user
- **added**: enabled possibility to continue old conversation (when singleConversation is active) if last timeout is less then continueConversationBeforeTime property value

# 5.0.35 in PROD
- **bug-fixed**: widget/chat must not modify original dimension of the attached file (image or video or gif ) before sending message
- **removed**: deprecated isOpen tiledesk settings
- **added**: open tiledesk property to enable widget to open/close itself after initialization

# 5.0.35-rc.3
- **bug-fixed**: cannot find property of undefined while close a conversation from upper-right menu in conversation-detail header component

# 5.0.35-rc.2
- **added**: block click event if conversation is archived in text and action attachment buttons
- **bug-fixed**: if conversation is archived and do a close->open action, then conversation is considered as active and not as archived

# 5.0.35-rc.1
- **bug-fixed**: bottom border on image component not rendered with blank text value (" ")
- **changed**: animation on open widget

# 5.0.34 in PROD

# 5.0.34-rc.1
- **removed**: widgetTitle input property from conversation-footer --> unused
- **added**: ability to close emojii picker if click on emoji icon again or click outside emojii picker component
- **bug-fixed**: after refresh, if conversation-detail component is loaded first, animation not fired (emoji-mart plugin was responsible)

# 5.0.33 in PROD

# 5.0.33-rc.1
- **added**: possibility continue to chat in an archived conversation if an agent reopen it
- **bug-fixed**: not show typing if info message arrive

# 5.0.32 in PROD

# 5.0.32-rc.2
- **bug-fixed**: error while closing chat from upper rigth menu option in conversation-detail header
- **bug-fixed**: topic.split is not a function while a conversataion is closed by an agent in MQTT-conversations-handler.service
- **changed**: default value of logger from DEBUG to ERROR

# 5.0.32-rc.1
- **removed**: hideBubbleInfoMessage settings property 
- **added**: showInfoMessage string array settings property to hide/show info message in conversation-detail component

# 5.0.31 in PROD

# 5.0.31-rc.1
- **added**: typingLocation settings property to locate the typing indicator
- **added**: tooltip added to info-message
- **added**: update user info on new message info received
- **added**: close conversation-preview component on 'Esc' keyboard button
- **changed**: new downloadUrl for native upload service
- **changed**: showLogoutOption default value changed from true to false
- **bug-fixed**: if textarea is greater then default heigth -> restore send button icon to its default position 

# 5.0.30 in PROD
- **changed**: max-age value for cache control reduced from 7 days to 5 minutes

# 5.0.29 in PROD

# 5.0.29-rc.1
- **changed**: reduced cache-control max-age from 7 days to 1 day

# 5.0.29-rc.1
- **changed**: restore default launcher icon
- **changed**: removed 'Powered by' string from home footer

# 5.0.28 in PROD

# 5.0.28-rc.2
- **changed**: hideSettings tiledesk property default value from false to true	
- **changed**: changed powered by on home footer default value
- **changed**: sound behaviour. before sounds when widget tab is hidden; now sounds when new conv added and conv changed (on every incoming message)
- **changed**: option menu home icon visible on mouse hover
- **added**: logout menu option in conversation-detail header if singleConversation mode is active

# 5.0.28-rc.1
- **bug-fixed**: if text is sent by keyboad return key and then emojii is selected, text area present a '\r' at the end
- **bug-fixed**: improve the loading of emoji-mart picker 
- **bug-fixed**: convesation component delayed to start when singleConversation mode is active
- **changed**: lancher icon with new tiledesk logo
- **changed**: tiledesk logos with new one 
- **added**: getLastConversation method for mqtt useful for singleConversation mode

# 5.0.27 in PROD
- **bug-fixed**: typing is active if leave and open the same conversations
- **bug-fixed**: reading null of undefined in home conversation while add animation
- **bug-fixed**: ipAddress not shown in attributes for Firefox and Safari

# 5.0.27-rc.2
- **bug-fixed**: typing is active if leave and open the same conversations
- **bug-fixed**: reading null of undefined in home conversation while add animation
- **bug-fixed**: ipAddress not shown in attributes for Firefox and Safari

# 5.0.27-rc.1
- **changed**: if message contains only one emoji remove bubble message background and increase the font-size
- **added**: singleConversation implementation

# 5.0.26 in PROD 
- **bug-fixed**: BSStateUpload is undefined while subscribe to native-upload service

# 5.0.25 in PROD

# 5.0.25-rc.3
- **added**: get baloonImage property value from remote request	

# 5.0.25-rc.2
- **added**: unbranding in home footer 

# 5.0.25-rc.1
- **bug-fixed**: humanize duration show wrong language format time

# 5.0.24.2 IN PROD

# 5.0.24.1 IN PROD
- **bug-fixed**: humanize duration show wrong language format time

# 5.0.24 IN PROD

# 5.0.24-rc.8
- **added**: emoji-mart picker 

# 5.0.24-rc.7
- **bug-fixed**: default translation for CLOSE_CHAT translation key in conversation-header menu option 

# 5.0.24-rc.6
- **added**: angular version updated from v5 to v12
- **changed**: content-type directive to contentTipe
- **changed**: moment import to "import * as moment from 'moment'"
- **changed**: http to httpClient
- **removed**: angular2-moment and installed ngx-moment

# 5.0.24-rc.5
 - **added**: close chat button option in upper-right menu concersation-detail header to close a chat from widget
 - **added**: amLocal pipe in tooltip message timestamp on mouse-hover event
 - **added**: hideCloseConversationOptionMenu tiledesk setting property to hide/show close conversation a chat from setting upper-right conversation heater menu option
 - **bug-fixed**: image url different from firebase show image fullscreen instead of download it as a file
 
# 5.0.24-rc.4
- **bug-fixed**: emojii function doesn't work when iframe is in bubble-message

# 5.0.24-rc.3
- **changed**: left alignment of attachment-buttons
- **changed**: emojii regex to catch message with only emojis

# 5.0.24-rc.2
- **bug-fixed**: parent width page was halved while widget is opened
- **bug-fixed**: keyboard automatically open when new conversation starts

# 5.0.24-rc.1
- **bug-fixed**: typing was showed for ms when came back to old conversation (BS was fired with last old value)
- **bug-fixed**: open widget do not fit fullscreen window on mobile
- **added**: message status update for splitted message (update parent message firebase node for FIREBASE)
- **changed**: right alignment for attachment-buttons same as right sent bubble messages

# 5.0.23 IN PROD

# 5.0.23-rc.5
- **added**: user-typing while splitting a message
- **added**: constants that specifies default user-typing time wait
- **bug-fixed**: typing was showed also after message arrives

# 5.0.23-rc.4
- **removed**: double subscription from firebase typing events
- **bug-fixed**: attachment buttons showed in each command_message

# 5.0.23-rc.3
 - **changed**: loagind spinner when conversation start -> replaced with user-typing component
 - **changed**: base bounce color for user-typing component
 - **added**: user-typing component (only spinner) when bot type a message
 - **bug-fixed**: emojii was not catched when message came from chat
 
# 5.0.23-rc.2
- **removed**: avatar on left side of typing 
- **bug-fixed**: command uid for a split msg moved up
- **bug-fixed**: typing was active also when sender type a message
- **bug-fixed**: do not notify commands message on child_changed firebase event

# 5.0.23-rc.1
- **added**: mobileMarginX and mobileMarginY tiledesk settings property to manage mobile launch button margin
- **added**: typing component moved from con-header to conv-content
- **bug-fixed**: align-right and align-left were both set if align equals to 'right'
- **bug-fixed**: splitted message update unexisted firebase msg node
- **removed**: align-right and align-left css class from iframe-stype.css -> now they are managed by mobileMarginX and mobileMarginY parameters
- **changed**: moved emotion check in firebase-conversation service to converation-content component

# 5.0.22 IN PROD

# 5.0.22-rc.9
- **bug-fixed**: transform string value of customAttribute url parameter to keyValue object
- **changed**: last step 'close' button UI star-rating component
- **changed**: info-message font size reduced
- **added**: hideBubbleInfoMessage tiledesk propery to manage bubble info message

# 5.0.22-rc.8
- **bug-fixed**: preChatFormJson error when passed through tiledeskSettings 

# 5.0.22-rc.7
- **changed**: errorLabel and label translation key restored to old values

# 5.0.21.1 IN PROD
- **bug-fixed**: z-index increased
- **bug-fixed**: errorLabel not translated if translate key is passed

# 5.0.22-rc.6
- **bug-fixed**: z-index increased
- **changed**: label and errorLabel key value for preChatFormJson

# 5.0.22-rc.5
- **added**: 'name' key property to static preChatFormjson

# 5.0.22-rc.4
- **bug-fixed**: not show info message if it can't retrive translations
- **bug-fixed**: reduced space for single emoticon when user send message 

# 5.0.22-rc.3
- **bug-fixed**: new conversation button do not deactivate itself and show conversation-footer text area when nativeRating is activate and only 1 department is active

# 5.0.22-rc.2
- **added**: nativeRating management

# 5.0.22-rc.1
- **added**: enabled info message for MEMBER_JOINED_GROUP (not for bot, only human)
- **added**: new conversation button in conversation-footer if conversation is archived. user can start new conversation from this button directly

# 5.0.21 IN PROD
- **bug-fixed**: first bubble message  flikers when new conversation starts

# 5.0.20 IN PROD

# 5.0.19.2 IN PROD

# 5.0.20-rc.4
- **bug-fixed**: when message comes from mobile app, message wasn't rendered because msg.attributes not exist 

# 5.0.19.1 IN PROD

# 5.0.20-rc.3
- **bug-fixed**: undefined when sendRate in last step

# 5.0.20-rc.2
- **bug-fixed**: (mqtt) new conversation was signed as archived conversation beacause archivedConversationHandlers get conversation detail from active conversation node
- **bug-fixed**: buttonBackgrounColor and buttonHovertextColor was setted programatically based on themeColor
- **bug-fixed**: sendMessage and sendSupportMessage external method provide more than 1 input parameter: now pass a MessageObj
- **bug-fixed**: space between lines was different if message contains emojii

# 5.0.20-rc.1
- **bug-fixed**: if widget is open on mobile browser, when user scroll on conversation messages, scrolls also parent hosting page --> added style to body page

# 5.0.19 IN PROD

# 5.0.19-rc.13
- **bug-fixed**: onBeforeInit was not called in launch function
- **bug-fixed**: link test inside bubble message not set text color dynamically
- **added**: setParmeter and setAttributeParameter methods added to external programmers

# 5.0.19-rc.12
- **added**: onBeforeInit tiledesk event
- **added**: checkImageExists function in image-repo.service
- **changed**: launch.js file -> replace onInit with onBeforeInit
- **bug-fixed**: window.Tiledesk function wasn't created if widget don't have any event queued
- **bug-fixed**: if tiledeskToken passed is different from stored one, remove item with key 'recipientId' in storage 

# 5.0.19-rc.11
- **bug-fixed**: widget sounds also when info message arrived: managed conversationChanged BS
- **bug-fixed**: if avatar image is not set, it delays in being shown the default placeholder image 
- **bug-fixed**: check if conversation.attributes has property subtype: 'info' before manageTabNotification
- **bug-fixed**: chatbot gif was grainly
- **bug-fixed**: do not show home component after department is selected -> show conversation component and then destroy select-department component
- **bug-fixed**: /file-alt-solid.png not found
- **bug-fixed**: getConversationDetail logic updates because if conversation is archived and widget tab is already closed, when user open it again, widget don't know the right status of the conversation and think always that is an active conversation
- **bug-fixed**: bubbleSentBackground and bubbleReceivedBackground errors while rgb color is passed as property value
- **added**: if previus message has same senderId, not show avatar and agent/bot placeholder
- **added**: subscription to on('value') firebase event in getConversationDetail method
- **added**: buttonBackgroundColor, buttonTextColor, buttonHoverBackgroundColor, buttonHoverTextColor tiledesk settings property to customize attachment buttons
- **added**: enabled splitting messages into different message objects
- **added**: loader in iframe bubblemessage component (WID-53)
- **added**: when user send/receive single emotion, it is showed without background and bigger than normal message text size
- **updated**: chat21client.js and mqtt-conversation-handler.ts
- **changed**: signInWithCustomToken and signInAnonymously function now return a Promise\<UserModel>
- **changed**: button to scroll conversation-content component now have background and fill color same as themeColor and foregroundColor on :hover event
- **changed**: show all-conversation option in home-conversation if exist at least one active or closed conversation

# 5.0.19-rc.10
- **bug-fixed**: widget sounds also when info message arrived: managed conversationChanged BS
- **bug-fixed**: if avatar image is not set, it delays in being shown the default placeholder image 
- **bug-fixed**: check if conversation.attributes has property subtype: 'info' before manageTabNotification
- **bug-fixed**: chatbot gif was grainly
- **bug-fixed**: do not show home component after department is selected -> show conversation component and then destroy select-department component
- **bug-fixed**: /file-alt-solid.png not found
- **bug-fixed**: getConversationDetail logic updates because if conversation is archived and widget tab is already closed, when user open it again, widget don't know the right status of the conversation and think always that is an active conversation
- **bug-fixed**: bubbleSentBackground and bubbleReceivedBackground errors while rgb color is passed as property value
- **added**: if previus message has same senderId, not show avatar and agent/bot placeholder
- added : subscription to on('value') firebase event in getConversationDetail method
- **added**: buttonBackgroundColor, buttonTextColor, buttonHoverBackgroundColor, buttonHoverTextColor tiledesk settings property to customize attachment buttons
- **added**: enabled splitting messages into different message objects
- **added**: loader in iframe bubblemessage component (WID-53)
- **added**: when user send/receive single emotion, it is showed without background and bigger than normal message text size
- updated: chat21client.js and mqtt-conversation-handler.ts
- **changed**: signInWithCustomToken and signInAnonymously function now return a Promise\<UserModel>
- **changed**: button to scroll conversation-content component now have background and fill color same as themeColor and foregroundColor on :hover event
- **changed**: show all-conversation option in home-conversation if exist at least one active or closed conversation

# 5.0.19-rc.9
- **changed**: button to scroll conversation-content component now have background and fill color same as themeColor and foregroundColor on :hover event
- **added**: info message component only when chat is closed (not visible yet)
- **added**: managed 'New Conversation' button on conversation footer when conversation is archived -> start new conversation workflow
- **bug-fixed**: image was resized with preview maximum dimensions and not with bubble-message maximum dimensions
- **bug-fixed**: chatbot gif was grainly
- **bug-fixed**: textAreaEl undefined 
- **bug-fixed**: if singleConversation and nativeRating is active, after rating is completed, go back to conversation detail
- **bug-fixed**: do not show home component after department is selected -> show conversation component and then destroy select-department component

# 5.0.19-rc.8
- **changed**: show all-conversation option in home-conversation if exist at least one active or closed conversation
- **bug-fixed**: mqtt is not definet in chat21client.js
- **bug-fixed**: /file-alt-solid.png not found 
- **added**: if singleConversation and nativeRating is active, after rating is completed, go back to conversation detail; if singleConversation is NOT active and nativeRating is active, after rating is completed, go to home component
- **added**: 'start new conversation' button in conversation-footer component if conversation is archived to have the possibility to start faster a new conversation
- **added**: not show footer if conversation is archived

# 5.0.19-rc.7
- **added**: nativeRating property to tiledesk settings to decide if show/hide rating component
- added : subscription to on('value') firebase event in getConversationDetail method
- updated: chat21client.js and mqtt-conversation-handler.ts
- **bug-fixed**: ratingWidget component not shown because getConversationDetail fired multiple times and change isConversationArchived boolean value
- **bug-fixed**: tiledesk_singleConversation property not get right value 

# 5.0.19-rc.6
- **added**: border to conversation-preview header
- **added**: singleConversation widget mode: if true and recipientId property IS NOT SET, widget loads the last active conversation by timestamp order; if true and recipientId property IS SET, widget loads current conversation 
- **removed**: 'px' to image component dimensions
- **bug-fixed**: getConversationDetail logic updates because if conversation is archived and widget tab is already closed, when user open it again, widget don't know the right status of the conversation and think always that is an active conversation

# 5.0.18.1 IN PROD 
- **bug-fixed**: property align not works when no one set it (WID-92)	
- **bug-fixed**: loading bounces not have same color of themeColor
- **bug-fixed**: bubbleSentBackground and bubbleReceivedBackground errors while rgb color is passed as property value (WID-86)	
- **bug-fixed**: disabled horizontal resize for form-textarea component
- **changed**: bubbleSentMessage gradiend from .5 to .8
- **changed**: bubbleMessage border radius from 8px to 20px
- **added**: management of keaboard tab button for preChatForm
- **added**: widgetVer attributes property 
- **added**: hideSettings tiledesk property to hide/show settings icon in home (WID-80)	

# 5.0.19-rc.5.1
- **bug-fixed**: cannot find module environments/firebase-config in firebase-conversations-handler

# 5.0.19-rc.5
- **added**: buttonBackgroundColor, buttonTextColor, buttonHoverBackgroundColor, buttonHoverTextColor tiledesk settings property to customize attachment buttons
- **changed**: bubblemessage ui when single emojii is in message text

# 5.0.19-rc.4
- **bug-fixed**: recipientId property from url was override by storage value (WID-87)
- **added**: loader in iframe bubblemessage component (WID-53)
- **added**: when user send/receive single emotion, it is showed without background and bigger than normal message text size

# 5.0.19-rc.3
- **changed**: border-radius bubble-message (same as buttons)
- **added**: enabled splitting messages into different message objects

# 5.0.19-rc.2
- **bug-fixed**: bubbleSentBackground and bubbleReceivedBackground errors while rgb color is passed as property value

# 5.0.19-rc.1
- **added**: if msg.type is 'html' enable possibility to render html code inside msg.text (WID-82)
- **added**: hideSettings tiledesk property to hide/show settings icon in home (WID-80)
- **added**: widgetVer attributes property in conversation (WID-79)
- **removed**: title tag from return-receipt svg icons
- **removed**: privacyField property from tiledesk settings and from components usage
- **bug-fixed**: disabled horizontal resize for form-textarea component
- **bug-fixed**: loading bounce don't have themeColor and foregroundColor right value as background and color css property (WID-84)

# 5.0.18 IN PROD

# 5.0.18-rc.13
- **bug-fixed**: action button not show animation on button clicked if multiple action button is in DOM but show animation in previous action button
- **bug-fixed**: when conversation menu-options is clicked, the focus is moved to footer and mobile keyboard opens
- **added**: control if form-text name contains 'email' to show relative keyboard 
- **removed**: chat-message-attachment component in last-message component due to incompatibility with conversation object
- **changed**: moved all info log to debug log expect for init and authenticated log event
- **changed**: box shadow of launcher-button

# 5.0.18-rc.12
- **bug-fixed**: if userFullname contains only one word, avatarPlaceholder function return null string
- **bug-fixed**: form label property changed from 'value' to 'label' to support multilanguage
- **changed**: action button attribute property changed from 'show_reply' to 'show_echo'

# 5.0.18-rc.11
- **bug-fixed**: form textarea label not showed
- **bug-fixed**: form textarea show error border also if regex is validated
- **bug-fixed**: default value of bubbleSentTextColor and bubbleReceivedTextColor
- bug fixed: blur radius of shadow in laucher button reduced

# 5.0.18-rc.10
- **removed**: border from widget
- **added**: box-shadow to widget components and launcher-button component
- **added**: programmatically set fontSize, fontColor & fontFamily to bubble message child components (buttons and text components)
- **added**: programmatically set bubble message background and foreground color with bubbleSentBackground, bubbleReceivedBackground, bubbleSentTextColor, bubbleSentTextColor
- **added**:  programatically set message attachment buttons font size with buttonFontSize
- **added**: linear gradient to bubble message background like conversation-header background
- **added**: bubbleSentBackground, bubbleMsgReceivedBackground, bubbleSentTextColor, bubbleSentTextColor, fontSize, fontFamily , buttonFontSize as tiledesk parameters
- **added**: invertColor function to programatically decide the text color (white or black) of message text based on background color
- **changed**: hideTextReply and typeMessagePlaceholder attributes message key property renamed
- **changed**: border radius of widget 
- **bug-fixed**: when HEX color is passed throw url or settings, getParameterByname return a boolean --> removed '#' and '|#|' from regex
- **bug-fixed**: errorLabel object changed for form textarea component

# 5.0.18-rc.9
- **updated**: star-rating-widget component UI
- **added**: conversation-preview component while loading an attachment or onPaste event on footer textarea

# 5.0.18-rc.8
- **added**: ability to insert a new line after the current position in the message text area by pressing the key combinations "ALT + ENTER", "CTRL + ENTER", "CMD + ENTER", "SHIFT + ENTER"
- **updated**: chat21-core lib
- **updated**: star-rating-widget component UI (in-progress)

# 5.0.18-rc.7
- **bug-fixed**: on image/file received, managed conversation-list last-message field
- **bug-fixed**: restored footer textarea if 'hideTextReply' changes
- **bug-fixed**: restored default preChatFormJson if error occurred while rendering a field
- **bug-fixed**: added loader while image msg is loaded (previously the loader was shown only in the case of a file type message)
- **bug-fixed**: bubble message now get same width of image/iframe - (WID-74)

# 5.0.18-rc.6
- **bug-fixed**: on hover in form-textarea border-bottom disappeared
- **bug-fixed**: footer textarea did not activate again if msg.attributes.hideTextReply return to become false or undefined
- **changed**: footer div css when hideTextReply is TRUE -> background color added
- **added**: footer textarea placeholder when hideTextReply is TRUE
- **added**: 'accept-language-parser' plugin to parse label and errorLabel for preChatForm
- **added**: userFullname and userEmail property using 'updateUserEmail' 'updateUserEmail' property in msg attributes on newMessageAdded

# 5.0.18-rc.5
- **bug-fixed**: if 'type' property in preChatFormJson not exist, field was not rendered
- **changed**: renamed 'description' with 'value' for preChatFormJson with type 'label'
- **changed**: set 'type' with 'static' value for preChatFormJson static fields
- **added**: 'value' property to type: static
- **added**: 'GO TO TEST PAGE' in index.html page only for users different from agents

# 5.0.18-rc.4
- **changed**: if 'label' property in preChatFormJson not exist, set 'name' property as its value
- **changed**: if 'name' property in preChatFormJson not exist, not render form field
- **changed**: if 'type' property in preChatFormJson not exist, set 'text' as default value
- **changed**: renamed 'label' with 'description' for preChatFormJson with type 'label'
- **added**: 'rows' property to preChatFormJson for type: 'textarea'
- **bug-fixed**: preChatFormJson was not shown if preChatFormCustomFieldsEnabled was true

# 5.0.18-rc.3
- **bug-fixed**: form error label was shown only on the first press of the submit button
- **changed**: 'errorLabel' property in preChatFormJson (now has the same structure of 'label' property)
- **changed**: 'type' property value in preChatFormJson from 'string' to 'text' for input text form field
- **added**: case insensitive to 'type' property in preChatFormJson

# 5.0.18-rc.2
- **bug-fixed**: timestamp not changed in list-conversations
- **bug-fixed**: waiting_time_reply not translate time with the same language of previous string
- **bug-fixed**: timestamp in list-conversations has not the correct widget language
- **bug-fixed**: onImageLoaded and onConversationLoaded were not called
- **changed**: replace msg text with 'sent an image' or 'sent an attachment' string for last_message_text property value
- **changed**: avatar conversations color
- **added**: custom preChatFormJson, preChatFormJson and preChatFormCustomFieldsEnabled properties from widget remote object - (WID-64)
- **added**: getPreChatFormJson() and setPreChatFormJson(form) as javascript method 
- **added**: validateRegex function to check for valid regex from preChatFormJson object

# 5.0.18-rc.1
- **bug-fixed**: userFullname passed from url not set correctly due to user info received after tiledesk auth response - (WID-68)
- **removed**: 2 unuseful log (app.component and localSessionStorage initialize)

# 5.0.17 - PROD

# 5.0.17-rc.5
- **bug-fixed**: while load widget test page, if change active tab, widget test page title flashes and show 1 conversation not read (also if all conversations are read) - (WID-63)
- **bug-fixed**: if widget is closed and receive an image, last-message component show 'Invalid date' as timestamp info message date ( WID-61)
- **changed**: onBeforeMessageSent and onAfterMessageSend events object 

# 5.0.17-rc.4
- **bug-fixed**: senderFullname and recipientFullname parameters in sendSupportMessage function was undefined
- **bug-fixed**: on new conversation started not saved recipientId in appStorage
- **bug-fixed**: on logged out, widget restart from last conversation opened (this occur because globals stores 'recipiedId' --> cleaned parameter)
- **bug-fixed**: if calloutTimer not set (default is -1), if use showCallout() method, emojii was not shown
- **changed**: onBeforeMessageSent event is emitted after calc recipientFullname

# 5.0.17-beta.1 - NATIVE-MQTT

# 5.0.17-rc.3 
- **bug-fixed**: endpoint parameter in mqtt.connect method in chat21clinet.js was hard-coded

# 5.0.17-rc.2 
- **changed**: loggerService accept string value as logLevel input parameter
- **changed**: LogLevel const in constant.ts to map string in number
- **updated**: env, README.md and env.sample to accept string for logLevel property
- **changed**: removed mqtt lib from package.json and used specific version in chat21client.js
- **changed**: upload mqtt.min.js lib locally from assets/js/mqtt folder 
- **bug-fixed**: iframe url is null -> changed metadata.url to metadata.src in if condition

# 5.0.17-rc.1 
- **bug-fixed**: if widget is opened in two or more tabs and i send a message, it sounds in other tabs--> do not sound if i send a message
- **bug-fixed**: onPaste if text exceeded the minHeight, move send-button to left to not overflow the text-area scrool bar
- **bug-fixed**: image was rendered above bubble message while loading it
- **bug-fixed**: onAuthStateChanged not fired after signInWithCustomToken
- **removed**: triggerOnLoggedOut - triggerOnLoggedIn, endMessageRender() method

# 5.0.16 - PROD

# 5.0.16-rc.2
- **bug-fixed**: when user open a reopened chat, starRatingComponent was shown
- **bug-fixed**: undefined conversation.uid in firebase-conversations-handler and firebase-archivedconversations-handler services
- **bug-fixed**: align, language and fullScreenMode settings options undefined in index-dev
- **bug-fixed**: hideAllWidget() methos is undefined fot index-dev.html page --> now used hideWidget()
- **changed**: set isLogEnable default value in customLogger (before was assigned in constractor section)
- **added**: clear button to events text area in index-dev.html page

# 5.0.16-rc.1
- **changed**: improved tiledesk script spaces

# 5.0.0-beta.3.15
- **bug-fixed**: archived conversation was removed when user viewed its detail for the first time
- **added**: paste event on conversation-footer only for image file type
- **changed**: new Tiledesk logo in poweredBy footer html code

# 5.0.0-beta.3.14
 - **bug-fixed**: badgeNumberConversation is 0
 - **changed**: remoteConfig of env.pre.ts to false

# 5.0.0-beta.3.13
- **bug-fixed**: same user after log out --> mqtt-auth not publish BSSignOut 
- **added**: isLogEnabled parameter from url/tiledeskSettings in customLogger 
- **added**: queue initilialization in index.html page
- **changed**: renamed hideConversationOptionsMenu tiledeskSetting with hideHeaderConversationOptionsMenu
- **changed**: method name of customLogger
- **changed**: refactoring log method in components and levels struct
- **removed**: startMessage, userPassword, isLogoutEnabled tiledesksettings properties
- **removed**: from app.config userEmail && userPassword auth method

# 5.0.0-beta.3.12 - NATIVE-MQTT
- **updated**: mqtt.min.js lib to 2.4.8
- **updated**: mqtt service classes

# 5.0.0-beta.3.11
- **added**: hideConversationOptionsMenu tiledeskSetting property to manage options menu in conversation header
- **added**: fileUploadAccept property in env to manage type of file attachment to upload in conversation-footer
- **added**: type property in conversation model
- **changed**: set themeColor for bounce in conversation-content while load data
- **changed**: set label loagind for bounce in conversation-content while load data
- **bug-fixed**: flashing of message when changes status--> removed slide-in-right and slide-in-left class style animation
- **bug-fixed**: custom baloonImage moved from div to img tag
- **bug-fixed**: text message in conversation-footer obscure the content if text is more than 1 line

# 5.0.0-beta.3.10
- **added**: logLevel tiledeskSetting property to manage log 
- **added**: enabled chance to open widget into a specific conv by url with tiledesk_recipientid
- **changed**: removed activeConversation json from storage and saved only uid with 'PREFIX_recipientId' key
- **bug-fixed**: window.Tiledesk.q undefined in launch.js

# 5.0.0-beta.3.9
- **added**: fade-in animation when open chat-internal-frame component for self action button
- **added**: title in chat-internal-frame header component
- **bug-fixed**: markdown rendering moved from sender to receiver --> added htmlEntitiesEncode pipe to chat-text component
- **bug-fixed**: chat-list-conversations last_message_text --> now not used innerHTML to render message in list
- **added**: LoggerService used in component (not conversationDetail component yet)
- **added**: async methods and events invocation of the Widget (call test-new.html) -> in progress 

# 5.0.0-beta.3.8
- **bug-fixed**: logger is undefined while load image in firebase-upload service 

# 5.0.0-beta.3.7
- **bug-fixed**: tiledesk-container showed with short dimension for ms on refresh --> removed showWidget() from signInWithCustomToken()
- **added**: css for chat-department component in list on hover
- **changed**: print of logger in firebase services to better understand source log component/service

# 5.0.0-beta.3.6 - NATIVE-MQTT
- **removed**: WELCOME translate property --> only used in chat-menu-option
- **updated**: mqtt services
- **bug-fixed**: native upload service --> removed encodeUri when load image

# 5.0.0-beta.3.5
- **bug-fixed**: mgs trimmed on sendMessage method when user send a message
- **bug-fixed**: removed black color from components header and used 'colorGradient' from globals settings
- **bug-fixed**: native-upload when load files tha contains white space in their name--> encodeUri fixed bug
- **bug-fixed**: on signOut, authenticate the same user --> clean g.tiledeskToken
- **bug-fixed**: on signOut, prechatForm not shown --> clan userFullname and userEmail from globals.attributes and globals.userFullname, globals.userEmail
- **changed**: now load svg file as a file, not as an image type
-**removed**: showWidgetNameInConversation from tiledeskSetting (used in chat-conversation-footer to set recipientFullname += '-' + widgetTitle)
- **added**: openExternalLinkButton tiledeskSettings property to manage self action link button from bot

# 5.0.0-beta.3.4
- **added**: soundEnabled, launcherWidth, launcherHeight, baloonImage, baloonShape tiledeskSettings property
- **changed**: behavior of footer while loading image/file --> not is ever active also while uploading
- **added**: fake bubble message while loading: NOT ACTIVE YET
- **added**: internal-frame component for self button url
- bug fixed: markdown behavior externalied from service classes

# 5.0.0-beta.3.3
- **bug-fixed**: rating page not shown while archive mqtt conv
- **bug-fixed**: last message shown on refresh for mqtt engine
- added. avatar-image, message-attachment components inside last-message component
 
# 5.0.0-beta.3.2
- **bug-fixed**: eyeeye-catcher card called once
- **added**: skipInfoMessage parameter for MQTTConversationHanlderService
- **added**: placeholder while image loading
- **added**: native-image-repo Service

# 5.0.0-beta.3.1 - NATIVE-MQTT
- updated: MQTT and FIREBASE services classes
- **added**: visibilityChange method to manage title and sound
- **removed**: old implementation of sound
- bug fixed: wrong number of badge shown when widget is closed

# 5.0.0-beta.3.0 - FIREBASE 
- **bug-fixed**: startWith of undefined in utils in chat21-core
- **bug-fixed**: isInfo of undefined in utils-message in chat21-core

# 5.0.0-beta.2.9
- **changed**: enabled sound on New message and on conversationChanged
- **changed**: uuid is now without '-' 
- **added**: image icon if conv.type is image in list-conversations

# 5.0.0-beta.2.8
- **bug-fixed**: customToken from url
- **removed**: headerDate from messageModel
- **bug-fixed**: set userFullname e userEmail parameter on signInAnonymously
- **bug-fixed**: set userFullname e userEmail parameter on prechatForm
- **added**: uploadService, native-UploadService, groupsHandlerService, appStorageService
- **changed**: uid for new conversation -> now is 'support-group-' + projectId + uuid()
- updated: MQTT and FIREBASE services classes
- **removed**: deleted sendMessage2 and references of AuthService2 

# 5.0.0-beta.2.7
- **bug-fixed**: scrollToButtom function undefined on badgeScroollToBottom in conversation component
- **bug-fixed**: attributes.payload undefined if customAttributes not valorized
- **bug-fixed**: updateConversationBadge on conversationChanged
- **bug-fixed**: icon sender as swg 


# 5.0.0-beta.2.6
- **bug-fixed**: translation error with /assets/ pages (ex. Tiledesk visitor page)
- **bug-fixed**: after archived a converversation when open new conversation always show rating component
- **bug-fixed**: conversationBadge not show when refresh closed widget 
- **bug-fixed**: prechat form shown always, not only the first time
- **changed**: startFromHome behavior changed (now if closed, open new conversation or saved conversation from storage)
- **added**: new sendMessage2 with attributes at runtime


# 5.0.0-beta.2.5
- **bug-fixed**: typing when open conversation-detail if last message was sent by agent
- **bug-fixed**: if new message arrived in conversation-detail and scrollDiv is at the end -> update is_new conversation attributes
- **bug-fixed**: merge local with remote translations
- **changed**: if last message came from user, show 'YOU' label in list-conversations
- **added**: info-message component for attributes.subtype message of type 'info/support'

# chat21-web-widget ver 4.0

# 4.0.90
- **bug-fixed**: save new conversation in local storage

# 4.0.89
- **bug-fixed**: new message on startFromHome false only when chat is opened
- **changed**: disabled soundMessage

# 4.0.88
- **bug-fixed**: Cannot read property 'g' of undefined

# 4.0.87
- **bug-fixed**: sound on new message

# 4.0.86
- **bug-fixed**: css logo and favicon in assets/twp/index.html
- **changed**: shown callout only the first time

# 4.0.85
- **bug-fixed**: width balloon message received

# 4.0.84
- **bug-fixed**: align widget left/right mobile/desktop

# 4.0.83
- **bug-fixed**: markdown on send messages
- **bug-fixed**: icon on url message
- **bug-fixed**: css with markdown actived
- **bug-fixed**: max-width iframe

# 4.0.82
- **bug-fixed**: markdown on received messages

# 4.0.81
- new: added type message 'iframe'

# 4.0.80
- **bug-fixed**: activeConversation undefined in local storage

# 4.0.79
- **bug-fixed**: changed min-height buttons in message

# 4.0.78
- **bug-fixed**: bug css align callout left
- **bug-fixed**: bug css width line text on mobile device
- new: installed emoji-regex
- **bug-fixed**: first character in the callout field
- **changed**: show link button in all messages not only on the last one

# 4.0.77
- new: changed css of the message with a single emoticon
- new: open widget on the last conversation

# 4.0.76
- new: added target self, parent, blank in button message

# 4.0.75
- new: added emoticon as the first character in the callout field

# 4.0.74
- **bug-fixed**: disabled auto zoom in input 'Text' - Safari on iPhone 
- **changed**: enabled callout on mobile device

# 4.0.73
- **bug-fixed**: resized image (sent in message) with attribute size

# 4.0.72
- new: send message on action button

# 4.0.71
- **changed**: changed animation and css in link and action buttons
- **changed**: changed widget logo logic (now: nologo or url image)

# 4.0.70
- new: added link and action buttons

# 4.0.69
- **changed**: remoteConfig: true

# 4.0.68
- **bug-fixed**: load remoteConfigUrl with HttpClient
- **bug-fixed**: logo widget max width
- **bug-fixed**: console.log

# 4.0.67
- **bug-fixed**: load remoteConfigUrl
- **bug-fixed**: avatar logo widget

# 4.0.66
- **bug-fixed**: showAttachmentButton
- **changed**: added baseurl to remoteConfigUrl

# 4.0.65
- **bug-fixed**: logo widget

# 4.0.64
- **changed**: send event "201" on first auth

# 4.0.63
- **bug-fixed**: badge conversations

# 4.0.62
- **bug-fixed**: logo widget
- **bug-fixed**: sound on new message

# 4.0.61
- **bug-fixed**: typing not work

# 4.0.60
- **changed**: added "event", "isLogged", "user_id" (in attributes) to triggerOnAuthStateChanged

# 4.0.59
- **bug-fixed**: show widget in index.html

# 4.0.58
- new: added trigger onConversationUpdated

# 4.0.57
- new: added check isValid to conversation list
- **changed**: changed notification sound
- **bug-fixed**: changed message error (firebase config is not defined in firebase-config.json...)
- **bug-fixed**: fixed error with startFromHome:false and notification new message
- **bug-fixed**: fixed error link on "go to console"
- new: added trigger onMessageCreated

# 4.0.54
- **bug-fixed**: log

# 4.0.51
- **bug-fixed**: read remoteConfigUrl from widget-config

# 4.0.50
- new: added ipAddress in attributes

# 4.0.49
- **bug-fixed**: show widget with startHidden true

# 4.0.48
- new: added startHidden

# 4.0.47
- new: added privacy policy

# 4.0.46A
- **bug-fixed**: right alignment of the buttons

# 4.0.46
- **bug-fixed**: test_widget_page responsive

# 4.0.45G
- **bug-fixed**: close mobile tooltip 
- **bug-fixed**: fixed error on tooltip configuration
- **bug-fixed**: order buttons in message

# 4.0.45C
- **bug-fixed**: customize css tooltip 

# 4.0.45B
- **bug-fixed**: css - button big message 

# 4.0.45A
- new: added tooltip to message

# 4.0.45
- **bug-fixed**: css - buttons aligned right in the message

# 4.0.44B
- **bug-fixed**: placeholder and logo widget in hp and conversation

# 4.0.44A
- **bug-fixed**: placeholder and logo widget in hp and conversation
- **bug-fixed**: name widget

# 4.0.44
- **changed**: renamed variable hideAttachButton in showAttachmentButton
- new: added showAllConversations parameter
- new: added placeholder and logo widget in hp and conversation

# 4.0.43B
- **changed**: step 1 sanitized messages
- **changed**: step 2 replaced \n in message
- **changed**: step 3 added markdown (only messages received)
- bug fix: changed width image with message

# 4.0.43A
- add: sanitize the output HTML

# 4.0.43
- bug fix: add word-wrap: break-word; on .message

# 4.0.42E
- bug fix: br message

# 4.0.42D
- **changed**: removed markdown in list-conversation

# 4.0.42C
- bug fix: url color in list-conversation
- bug fix: max-height in list-conversation

# 4.0.42B
- bug fix: url in _blank

# 4.0.42A
- bug fix: check archived chats


# 4.0.42
- new: add splitMessageForKey for video in chat (al momento non utilizzata!)
- new: add markdown messages (https://github.com/markedjs/marked, https://www.jamiecockrill.com/2018-04-30-marked-directive/, https://markrabey.com/2019/05/31/angular-markdown-pipe/)
- new: lock the archived chats
- new: added tiledesk_persistence
- **changed**: start page detail conversation on end intro animation
- bug fix: disabled button header until intro animation is complete


# 4.0.41A
- **changed**: remove BUTTON_DOWNLOAD_TRANSCRIPT
- new: added ngx-markdown step 1

# 4.0.41
- **changed**: show message with image and text (step1)

# 4.0.40
- new: dokerize project

# 4.0.39
- **changed**: email and fullname saved in attribute parameters after signInWithCustomToken

# 4.0.38
- bug fix: shown/hide iframe;
- **changed**: removed variables in local storage

# 4.0.37
- bug fix: triggerOnAuthStateChanged on error;

# 4.0.36
- **changed**: triggerOnAuthStateChanged on logout;

# 4.0.35
- bug fix: triggerOnAuthStateChanged on reinit, logout and error.

# 4.0.34
- bug fix: startFromHome

# 4.0.33
- **changed**: handling errors in authenticate

# 4.0.32
- **changed**: customize obsLoggedUser step1

# 4.0.31
- check: autoStart: false; persistence: 'session'; startFromHome: false; preChatForm: true
- bug fix: triggerOnAuthStateChanged;

# 4.0.30
- bug fix: limit 5 agent avatars;
- bug fix: removed log;
- bug fix: css callout;
- bug fix: load logo in test_widget_page;

# 4.0.29
- bug fix: changed tiledeskScriptBaseLocation in launc.js;

# 4.0.28
- bug fix: conversation.image;

# 4.0.27
- bug fix: removed timeout animation;
- bug fix: profile image or placeholder;
- bug fix: animations msg into;
- bug fix: asyncInit in launc.js;
- bug fix: limit 5 agents;

# 4.0.26
- bug fix: removed console.log;
- bug fix: renamed error in console.log;
- bug fix: showSpinner changed in html page

# 4.0.25
- bug fix: removed console.log; css close callout; vieport TWP page; 

# 4.0.24
- **changed**: set firebase.auth.Auth.Persistence.NONE;

# 4.0.23
- bug fix: tiledesk token in local storage

# 4.0.22
- bug fix: timeout spinner

# 4.0.21
- bug fix: with autoStart == false not start the login 
- bug fix: save tiledesk token in global
- bug fix: hide the spinner when the first message arrives

# 4.0.20
- new: added signInWithCustomToken before createCustomToken
# 4.0.19
- bug fix: signInWithCustomToken

# 4.0.18
- **changed**: add spinner to new conversation

# 4.0.17
- bug fix: shemaVersion, firebaseToken, tiledesk Token in storage without projectid
- bug fix: rating_message
- bug fix: callout and new message

# 4.0.16
- new: resigninAnonymousAuthentication 

# 4.0.15
- bug fix: show message in callout if attributes subtype != info

# 4.0.14
- bug fix: logout
- bug fix: first login
- bug fix: event on back to hp

# 4.0.13
- bug fix: removed id_user in events
- bug fix: single notification sound

# 4.0.12
- bug fix: event on first message
- new: logout if shemaVersion is != 4 
- new: add events onAuthStateChanged and onLoggedIn


# 4.0.11
- new: added sendSupportMessage

# 4.0.10
- new: added trigger onBeforeDepartmentsFormRender
- bug fix: url in twp
- bug fix: add new message

# 4.0.9
- updated twp 

# 4.0.8
- renamed tiledesk_widget_project in twp

# 4.0.7
- new: added filter on departments

# 4.0.6
- **bug-fixed**: enhanced moment support

# 4.0.5
- **bug-fixed**: Detect user language in initI18n.

# 4.0.4
- new: added currentConversationComponent in global
- new: added onNewConversationComponentInit trigger. Now to enabled greetings features you must add these lines of code:

```
window.tileDeskAsyncInit = function() {              
    window.tiledesk.on('onNewConversationComponentInit', function(event_data) {
       window.tiledesk.angularcomponent.component.g.currentConversationComponent.setAvailableAgentsStatus();
    });
}
```


# 4.0.1
- new: typing conversation

# 4.0.0
- stable version

# 3.0.28
- new: adds the ability to send a hidden message to start the conversation

# 3.0.27
- new: window.tiledesk.showCallout()  // open callout window if widget is closed
- bug fix: deleted hexadecimal with transparency x IE for display the border of the widget 
- bug fix: deleted min height widget
- bug fix: widget fullscreen con bordi netti
- bug fix: added css .rowMsg; 
- bug fix: changed customAttributes in json
- bug fix: changed name variables to customAttributes
- bug fix: changed wellcome in welcome
- bug fix: restoreTextArea (reset heigth text area on send message)
- bug fix: first scrollToBottom() 
- bug fix: add animation scrollToBottom
- bug fix: refactoring scrollToBottom()

# 3.0.26
- new: added parameter 'departmentID' 

# 3.0.25
- bug fix: translate

# 3.0.24
- bug fix: setupMyPresence on logout/login
- bug fix: css border 0 on iframe

# 3.0.22
- bug fix: custom auth in launch.js (function commented)

# 3.0.21
- bug fix:  c21-text-welcome change font 3.0em
- new: updated changelog

# 3.0.20
- bug fix:  c21-text-welcome change font 3.0em
- new: changed options icon
- new: changed animation fade-in-dw-up
- new: animation in  hp only on open widget
- new: added border to the widget
- new: added  uid attribute on each message
- new: removed shadow of the iframe
- bug fix: moved launcher button on iframe bottom 
- bug fix: changed z-index menu options.
- bug fix: launch.js on IE
- new: changed css on IE scrollbar, css buttons, css z-index, focus textarea
- bug fix: add attachment unique id on ConversationComponent
- bug fix: changed animation speed
- bug fix:  '"' in json in customAttributes
- new: add  variable customAttributes
- new: add  variable hideAttachButton
- bug fix: edges in full screen view 
- new: set image 'bot custom'  from js on trigger getImageUrlThumb
- bug fix:  bug on checkWritingMessages
- new: added animations on widget

# 3.0.19
- bug fix: css overflow: scroll  in bar of  the widget and callout (IE, Firefox-windows)
- bug fix: init not work in launch.js (IE)
- bug fix: triggers not work when the widget is in an iframe

# chat21-web-widget ver 2.0
# 1.020
- Add function reInit() widget
- Fixes bug 'undefined' on localstorage
- Fixes bug refresh list conversations
- Add Attachment in Attribute msg (buttons)
- Add setAttributeParameter
- Change url loading service variables from the server (without Auth)
- Fixes bug scroll to bottom messages with attachment

# 1.019
- Load variables from server by projectId
- Fixes bug clear localstorage

# 1.018
- Changes profile icons
- Fixes bug conversation badge

# 1.017
- Changes css of rating component

# 1.016
- Renames all keys of elements in sessionStorage ("projectId_"+key)
- Fixes bug hideHeaderCloseButton in detail conversation

# 1.015
- Fixes bug requester_id in attributes

# 1.014
- Fixes bug conversation.attributes

# 1.012
- Fixes bug show all conversations with only archived conversations 

# 1.011
- Fixes bug css rating 

# 1.010
- Fixes bug load image profile 
- limit number agents to 5
- change css ballon agent
- close callout on openwidget
- add external params showWaitTime, showAvailableAgents, showLogoutOption;

# 1.009
- Fixes align default to right

# 1.008
- resolved conflicts of normalize.scss
- resolved conflicts css generic
- adds CHANGELOG.md
