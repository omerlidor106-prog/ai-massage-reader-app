# ai-message-reader-app

An app that reads messages from AI chatbots aloud, in Hebrew and English.

**קורא הודעות** — מדביקים הודעה מצ'אטבוט (Claude, Gemini ועוד), והאפליקציה:
- מציגה אותה בצורה מסודרת, כולל משוואות בכתיב מתמטי אמיתי;
- מקריאה אותה בעברית ובאנגלית, כולל הקראה של משוואות במילים;
- מסמנת את המשפט ואת המילה שמוקראים כרגע וגוללת אחריהם;
- מאפשרת לשנות מהירות תוך כדי הקראה, ולגעת בכל מילה כדי להתחיל ממנה;
- שומרת היסטוריה במכשיר בלבד, עם אפשרות מחיקה.

Works on Android and Windows (Chrome or Edge). Installable from the browser, works offline.

**Open the app:** https://omerlidor106-prog.github.io/ai-message-reader-app/

**Android app** (keeps reading with the screen off, with media controls): https://raw.githubusercontent.com/omerlidor106-prog/ai-message-reader-app/main/download/message-reader.apk

Developer notes are in `CLAUDE.md`. Tests: `npm test`, `npm run test:browser` and `npm run test:android`.
