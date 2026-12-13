# Leitner English

An English vocabulary system with Leitner boxes. You save a word from any webpage or from the phone, Gemini writes a Persian meaning plus examples, and the same Supabase account reviews those words on a spaced schedule.

The repo has three parts:

| Path | What it is |
| --- | --- |
| `supabase/` | Postgres schema, row level security, and two Edge Functions that call the free Gemini API |
| `chrome-extension/` | Manifest V3 extension. Load `chrome-extension/dist` unpacked |
| `mobile-app/` | Expo + TypeScript app: review, daily reading, offline dictionary, word list, settings |
| `shared/` | Scheduling, dictionary search, and their tests |

A word saved in the extension shows up in the app, and a review in the app updates the same row.

## شروع سریع

1. در [supabase.com](https://supabase.com) یک پروژه رایگان بسازید. در SQL Editor فایل `supabase/migrations/001_initial_schema.sql` را یک بار اجرا کنید.
2. از [aistudio.google.com](https://aistudio.google.com/apikey) یک کلید رایگان Gemini بگیرید. در ترمینال، بعد از `supabase link`:

   ```bash
   supabase secrets set GEMINI_API_KEY=your_key
   supabase functions deploy enrich-word
   supabase functions deploy generate-daily-paragraph
   ```

3. در Chrome بروید به `chrome://extensions`، حالت Developer را روشن کنید و **Load unpacked** را روی پوشه `chrome-extension/dist` بگذارید. در پنجره افزونه، آدرس پروژه و کلید anon را وارد کنید و با ایمیل و رمز ثبت‌نام کنید.
4. در `mobile-app` فایل `.env` بسازید (نمونه در `.env.example`)، همان آدرس و کلید anon را بگذارید، بعد:

   ```bash
   cd mobile-app
   npm install
   npx expo start
   ```

   با Expo Go روی گوشی باز کنید. برای APK، بخش EAS پایین را ببینید.

دیکشنری انگلیسی↔فارسی داخل خود اپ است و بدون اینترنت کار می‌کند. مرور لایتنر، متن روزانه و ذخیره واژه به همان حساب سوپابیس وصل می‌شوند.

## 1. Supabase

Create a project at [supabase.com](https://supabase.com). In **Project Settings → API** copy:

- Project URL, shaped like `https://YOUR_REF.supabase.co`
- `anon` public key

For a smoother first test, open **Authentication → Providers → Email** and turn off “Confirm email”. You can turn it back on later; until a user confirms, neither the extension nor the app receives a session.

### Database

Open the SQL editor and run `supabase/migrations/001_initial_schema.sql` once. That creates:

- `words` — one row per saved word, unique per user, with three English examples and three Persian sentences that keep the English word in place
- `leitner_settings` — box count (3–7), an interval in days for each box, daily review cap, new-word cap, and what a wrong answer does
- `daily_paragraphs` — one generated paragraph per user per date

Row level security is on for all three tables. A signed-in user can only read and write rows whose `user_id` is `auth.uid()`. A trigger creates default settings when someone signs up. The function `ensure_leitner_settings()` does the same for accounts that already existed.

If you use the Supabase CLI instead of the SQL editor:

```bash
supabase login
supabase link --project-ref YOUR_REF
supabase db push
```

`YOUR_REF` is the id in the project URL.

### Gemini and Edge Functions

Create a key at [Google AI Studio](https://aistudio.google.com/apikey). The functions call `generativelanguage.googleapis.com` and default to `gemini-2.5-flash`. Override the model with the `GEMINI_MODEL` secret if you want another Gemini model id.

From the repo root, with the [Supabase CLI](https://supabase.com/docs/guides/cli) installed and the project linked:

```bash
supabase secrets set GEMINI_API_KEY=your_key
# optional:
# supabase secrets set GEMINI_MODEL=gemini-2.5-flash
supabase functions deploy enrich-word
supabase functions deploy generate-daily-paragraph
```

`SUPABASE_URL` and `SUPABASE_ANON_KEY` are already present in the function runtime. Do not put the Gemini key in the extension or the app. Both clients send the user’s Supabase access token; the function checks it and then calls Gemini.

`enrich-word` accepts:

```json
{ "word": "resilient", "context": "optional sentence", "source_url": "https://example.com", "save": true }
```

`save` defaults to true. A new word starts in box 1 and is due immediately. Saving the same word again refreshes the meaning and examples and leaves the box, the schedule, and the review counts alone.

`generate-daily-paragraph` accepts `{ "date": "2026-12-12", "forceRegenerate": false }`. Omit `date` and the function uses today’s UTC date; the app sends the phone’s local date instead. A row for that user and date is returned as-is unless `forceRegenerate` is true. With no saved words, the function returns a short Persian notice and does not call Gemini. With one or two words, it still writes a paragraph and says that a few starter words were mixed in.

Both functions answer browser preflight requests so the extension and the app can call them.

## 2. Chrome extension

The folder you load is the built one:

`chrome-extension/dist`

1. Open `chrome://extensions`.
2. Turn on **Developer mode**.
3. **Load unpacked** and choose `chrome-extension/dist`.

To rebuild after changing `chrome-extension/src`:

```bash
cd chrome-extension
npm install
npm run build
```

Then press Reload on the extension card.

In the popup, paste the Supabase URL and anon key, then sign up or sign in with email and password. The popup shows how many words you have, how many are due, the five newest words, and a box to add a word by typing it.

On any normal webpage, select one to three English words. A **+ Leitner** button appears next to the selection (the UI is in a shadow root, so the page’s CSS does not restyle it). The right-click item **Add to Leitner English** does the same thing. The card shows a loading state, then the Persian meaning, pronunciation, three English sentences, three Persian sentences that keep the English word, and a badge: **Added to Box 1** or **Already in Leitner**.

The extension needs permission to talk to whatever Supabase host you configure, so the manifest allows HTTPS requests. It only stores the URL, the anon key, and the session in `chrome.storage.local`.

## 3. Mobile app

```bash
cd mobile-app
cp .env.example .env
```

Edit `.env`:

```bash
EXPO_PUBLIC_SUPABASE_URL=https://YOUR_REF.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
```

```bash
npm install
npx expo start
```

Install [Expo Go](https://expo.dev/go) on the phone and scan the QR code. Sign in with the same email as the extension.

The session is stored with AsyncStorage. Persian text is laid out right to left; English text stays left to right. The interface uses Vazirmatn and Literata.

### مرور لایتنر

The first tab shows every box you configured, with the total number of words and how many are due today. **شروع مرور** builds a session from `leitner_settings`:

- already-studied cards whose review day is today or earlier, up to `daily_review_limit`
- words that have never been reviewed, up to `new_words_per_day` minus the ones you introduced earlier today

The front of a card is the English word, phonetic spelling, part of speech, and a speak button (`expo-speech`). Tap the card for the Persian meaning, three English sentences, and three Persian sentences with the target word highlighted. Every English word in those sentences is tappable.

**بلد بودم** moves the word up one box (it stays in the last box if it is already there) and sets the next review to `box_intervals_days[newBox - 1]` days out, at noon in the phone’s time zone. **یادم نبود** either sends it back to box 1 or moves it back one box, depending on the setting, then schedules that box’s interval.

### متن روزانه

Today’s paragraph is loaded from `daily_paragraphs`, or generated once if it is missing. Learned words are highlighted. The Persian translation can be shown or hidden. **ساخت دوباره متن امروز** calls the function with `forceRegenerate`. Older dates are listed under the paragraph.

Tapping an English word opens a sheet with the offline dictionary hit and **افزودن به لایتنر**, which calls `enrich-word`.

### دیکشنری

The offline dictionary is a SQLite file built from the 2015 English Wiktionary Persian extract (CC BY-SA 3.0 and GFDL; see `mobile-app/dictionary/LICENSE-DATA.md`) plus an original supplement of learner words and phrases. The app copies that file on first launch. Search auto-detects Persian versus English, and the chips force EN→FA or FA→EN. Both directions work with no network. If a word is missing, **جستجو با جمنای و افزودن** uses the Edge Function. English headwords and the **افزودن به لایتنر** button save through the same function.

Rebuild the database after editing the supplement or the Wiktionary source:

```bash
npm run build:dictionary --prefix shared
```

That writes `mobile-app/assets/dictionary.db`. Bump `DICTIONARY_VERSION` in `mobile-app/src/dictionary/bootstrap.ts` when you ship a new file, so installed apps replace the old copy.

### لغات و تنظیمات

Search and filter saved words by box, open a word, delete it, or add one by typing. Example sentences use the same tappable English text.

**تنظیمات** writes `leitner_settings` directly:

- number of boxes, 3 to 7
- a day interval for each box, for example `1, 3, 7, 14, 30`
- daily review limit
- new words per day
- **برگشت به خانه ۱** or **یک خانه عقب‌تر**

If you lower the number of boxes, words sitting in a higher box are moved down to the new last box. Sign out is on the same screen. While a session exists, the screen shows the account email and that it is synced with Supabase.

### APK with EAS

```bash
cd mobile-app
npm install -g eas-cli
eas login
eas build -p android --profile preview
```

`eas.json` sets `preview` and `production` Android builds to produce an APK. The first time, EAS asks you to create the project on expo.dev. The `.env` values must be available to the build. For EAS, either commit nothing secret and set them as [EAS environment variables](https://docs.expo.dev/eas/environment-variables/), or run a build that has the file locally with `eas build --local`.

`eas build -p android --profile production` is the same APK path with the production profile.

## Checks

Node 22 or newer:

```bash
npm test --prefix shared
npm run typecheck --prefix shared
npm run typecheck --prefix chrome-extension
npm run typecheck --prefix mobile-app
npm run build --prefix chrome-extension
```

`shared` tests cover box moves, intervals, the Tehran calendar day around midnight, the daily caps, and dictionary search in both directions against the bundled database (including `book` / `کتاب`, `hello` / `سلام`, and `resilient`).

## Layout

```
supabase/migrations/001_initial_schema.sql
supabase/functions/enrich-word/index.ts
supabase/functions/generate-daily-paragraph/index.ts
chrome-extension/src/          source
chrome-extension/dist/         load this in Chrome
mobile-app/App.tsx
mobile-app/src/screens/
mobile-app/assets/dictionary.db
shared/src/leitner.ts
shared/src/dictionary.ts
```
