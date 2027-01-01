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

1. در [supabase.com](https://supabase.com) یک پروژه رایگان بسازید. در SQL Editor هر دو فایل `supabase/migrations/001_initial_schema.sql` و `supabase/migrations/002_extension_link_codes.sql` را به ترتیب اجرا کنید.
2. از [aistudio.google.com](https://aistudio.google.com/apikey) یک کلید رایگان Gemini بگیرید. در ترمینال، بعد از `supabase link`:

   ```bash
   supabase secrets set GEMINI_API_KEY=your_key
   supabase functions deploy enrich-word --use-api
   supabase functions deploy generate-daily-paragraph --use-api
   supabase functions deploy create-extension-code --use-api
   supabase functions deploy redeem-extension-code --use-api --no-verify-jwt
   ```

در داشبورد، مسیر Authentication → URL Configuration را عوض کنید. Site URL را `leitner-english://auth/callback` بگذارید و در Redirect URLs این دو را اضافه کنید: `leitner-english://**` و `exp://**`. اگر این کار را نکنید، ایمیل تأیید به `http://localhost:3000/` می‌رود. خاموش کردن Confirm email این لینک را حذف می‌کند و ثبت‌نام همان لحظه وارد می‌شود.

3. اپ را اجرا کنید. اگر لازم است `.env` بسازید؛ نمونه در `.env.example` همین پروژه است و اگر فایل را نسازید اپ به پروژه پیش‌فرض وصل می‌شود.

   ```bash
   cd mobile-app
   npm install
   npx expo start
   ```

   با Expo Go ثبت‌نام کنید. از تنظیمات، «اتصال افزونه کروم» یک کد یک‌بارمصرف می‌دهد.
4. در Chrome بروید به `chrome://extensions`، حالت Developer را روشن کنید و **Load unpacked** را روی پوشه `chrome-extension/dist` بگذارید. در پنجره افزونه فقط همان کد را وارد کنید. آدرس سوپابیس و رمز در افزونه نیست. برای APK، بخش EAS پایین را ببینید.

دیکشنری انگلیسی↔فارسی داخل خود اپ است و بدون اینترنت کار می‌کند. مرور لایتنر، متن روزانه و ذخیره واژه به همان حساب سوپابیس وصل می‌شوند.

## 1. Supabase

Create a project at [supabase.com](https://supabase.com). In **Project Settings → API** copy:

- Project URL, shaped like `https://YOUR_REF.supabase.co`
- `anon` public key

Accounts are created only in the phone app. Signup sends `emailRedirectTo` for this app’s link, `leitner-english://auth/callback` in a build and the `exp://…/--/auth/callback` URL while you are in Expo Go. The confirmation message currently opens `http://localhost:3000/` because that is Supabase’s default Site URL and the redirect is not on the allow list. Set both of these under **Authentication → URL Configuration** before testing signup with email confirmation on:

| Field | Value |
| --- | --- |
| Site URL | `leitner-english://auth/callback` |
| Redirect URLs | `leitner-english://auth/callback` |
| Redirect URLs | `leitner-english://**` |
| Redirect URLs | `exp://**` |

`leitner-english://` is the app scheme (`app.json`). `exp://**` is only so Expo Go on your LAN can receive the link; the host and port change, so the wildcard is the practical allow-list entry. Open the confirmation email on the same phone that submitted the form. The app reads the `code` (PKCE) or the `access_token` and `refresh_token` in the link and finishes the session. After that you can open **اتصال افزونه کروم**.

If you would rather skip the email, turn off **Authentication → Sign In / Providers → Email → Confirm email**. Signup then returns a session immediately and the redirect is unused. Leaving that switch on without the URLs above is what sends people to `localhost:3000`.

### Database

Open the SQL editor and run the migrations in order: `supabase/migrations/001_initial_schema.sql`, then `supabase/migrations/002_extension_link_codes.sql`. The first creates:

- `words` — one row per saved word, unique per user, with three English examples and three Persian sentences that keep the English word in place
- `leitner_settings` — box count (3–7), an interval in days for each box, daily review cap, new-word cap, and what a wrong answer does
- `daily_paragraphs` — one generated paragraph per user per date

Row level security is on for all three tables. A signed-in user can only read and write rows whose `user_id` is `auth.uid()`. A trigger creates default settings when someone signs up. The function `ensure_leitner_settings()` does the same for accounts that already existed.

The second migration adds `extension_link_codes` and `extension_link_attempts`. Codes are stored as SHA-256 hashes. There are no client policies on those tables; only the Edge Functions, using the service role, can read or write them.

If you use the Supabase CLI instead of the SQL editor:

```bash
supabase login
supabase link --project-ref YOUR_REF
supabase db push
```

`YOUR_REF` is the id in the project URL.

### Gemini and Edge Functions

Create a key at [Google AI Studio](https://aistudio.google.com/apikey). The functions call `generativelanguage.googleapis.com` and default to `gemini-3.5-flash-lite`. Override the model with the `GEMINI_MODEL` secret if you want another Gemini model id. A 429, 500, or 503 is retried with a short backoff, then the function tries `GEMINI_FALLBACK_MODELS` (by default `gemini-2.5-flash-lite` and `gemini-2.0-flash-lite`). If every attempt fails, the app and the extension show: «سرویس هوش مصنوعی الان شلوغ است. چند لحظه صبر کنید و دوباره تلاش کنید.»

From the repo root, with the [Supabase CLI](https://supabase.com/docs/guides/cli) installed and the project linked:

```bash
supabase secrets set GEMINI_API_KEY=your_key
# optional:
# supabase secrets set GEMINI_MODEL=gemini-3.5-flash-lite
# supabase secrets set GEMINI_FALLBACK_MODELS=gemini-2.5-flash-lite,gemini-2.0-flash-lite
# supabase secrets set EXTENSION_CODE_PEPPER=a-long-random-string
supabase functions deploy enrich-word --use-api
supabase functions deploy generate-daily-paragraph --use-api
supabase functions deploy create-extension-code --use-api
supabase functions deploy redeem-extension-code --use-api --no-verify-jwt
```

`config.toml` already sets `verify_jwt = false` for `redeem-extension-code`. Pass `--no-verify-jwt` as well so a Windows `supabase functions deploy <name> --use-api` does not leave the gateway requiring a user JWT. The anon key the extension sends is not a user session.

`SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` are already present in the function runtime. Do not put the Gemini key or the service role key in the extension or the app. `create-extension-code` checks the phone’s access token and returns a short code. `redeem-extension-code` is public: it hashes the code, deletes the matching unexpired row, and mints a normal Supabase session with `generateLink` plus `verifyOtp`. Failed guesses are limited per IP. The service role never leaves the function.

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

The extension does not ask for an email, a password, or a Supabase URL. Those values are baked in at build time (`chrome-extension/src/config.ts`, overridable with `SUPABASE_URL` and `SUPABASE_ANON_KEY`). The anon key is public. When the popup is logged out it shows one code field and **اتصال**. Enter the code from the phone. That redeems a real session, which refreshes on its own, so later word saves still go through row level security as that user. **قطع اتصال** drops the session. The popup then shows how many words you have, how many are due, the five newest words, and a box to add a word by typing it.

On any normal webpage, select one to three English words. A **+ Leitner** button appears next to the selection (the UI is in a shadow root, so the page’s CSS does not restyle it). Clicking that button saves the word and opens the extension popup. The popup shows «در حال جستجو و ذخیره…», then the Persian meaning, pronunciation, three English sentences, and three Persian sentences that keep the English word. If the lookup fails, the popup shows a Persian error. The right-click item **افزودن به لایتنر** uses the same flow. If Chrome cannot open the popup, the same loading, result, or Persian error appears in a card on the page.

The manifest allows requests only to this project’s Supabase host. The extension stores the session in `chrome.storage.local`, not the service role key.

## 3. Mobile app

```bash
cd mobile-app
npm install
npx expo start
```

The app defaults to this project’s URL and anon key. Copy `.env.example` to `.env` only if you need to point at a different project.

Install [Expo Go](https://expo.dev/go) on the phone and scan the QR code. Create the account here. In **تنظیمات لایتنر**, **اتصال افزونه کروم** shows an 8-character code and a countdown. It expires in about 10 minutes, works once, and regenerating replaces it. Type that code into the extension.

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
supabase/migrations/002_extension_link_codes.sql
supabase/functions/create-extension-code/index.ts
supabase/functions/redeem-extension-code/index.ts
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
