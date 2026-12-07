# Accountabiliabuddy

A phone app for you and a friend to do 50 pull-ups a day and see each other's progress live. It's a web app you add to your home screen, so it works on iPhone and Android without going through an app store.

**Live at https://tobesity01-star.github.io/accountabiliabuddy/**

It has four tabs:

- **Pull-ups** and **Chin-ups:** each has its own target of 50 a day. Log each set with one tap and it appears as a tally mark on a shared board. Below the board are today's sets, streaks, a calendar of past days and some running totals. Pull-ups and chin-ups are counted separately, so chin-ups don't count towards your 50 pull-ups.

  Once a week there's a PB attempt: max pull-ups on Monday and max chin-ups on Tuesday. A card at the top of the tab shows whether you've each done yours, and the tab gets a dot while yours is still to do.
- **Hang:** a dead hang timer. Tap Start, get on the bar during the countdown, then tap anywhere on the screen once you drop. It beeps at the start and when you pass your PB, and keeps the screen awake while it runs.
- **PBs:** your records next to your buddy's. Max pull-ups and max chin-ups come from max sets you log as PB attempts, and those reps also count towards that day's 50. Dead hang is simply your longest hang.

## Try it now (demo mode)

With no setup, the app runs in demo mode. Your data stays in your browser, and a made-up buddy called Sam logs a set or a hang every 40 seconds or so, so you can see live updates working.

```powershell
python -m http.server 5173
```

Then open http://localhost:5173.

## Set it up for real (about 15 minutes)

You need a free **Supabase** account, which stores the data and handles sign-in. **GitHub Pages** hosts the app for free from this repository.

### 1. Create the database

1. Sign up at [supabase.com](https://supabase.com) and create a new project. Pick the region closest to you. Keep a note of the database password it asks for, though the app never needs it.
2. In the project, open **SQL Editor**, start a new query, paste in everything from [supabase/schema.sql](supabase/schema.sql), and press **Run**. You should see "Success. No rows returned".

   **Whenever `schema.sql` changes, run it again the same way.** It only adds what's missing and never deletes data.
3. Go to **Authentication → Sign In / Providers → Email** and turn off **Confirm email**. That way you can sign straight in without waiting for an email. (If you'd rather keep it on, set **Authentication → URL Configuration → Site URL** to the app's address from step 3 so the confirmation link goes to the right place.)

### 2. Connect the app to it

1. In Supabase, open **Project Settings → API Keys** (or **Data API**) and copy the **Project URL** and the **anon** / **publishable** key.
2. Paste them into [js/config.js](js/config.js):

   ```js
   export const SUPABASE_URL = 'https://abcd1234.supabase.co';
   export const SUPABASE_ANON_KEY = 'eyJhbGciOi...';
   ```

   That key is meant to be public, so it's fine for it to be in the app. Never paste the **service_role** / **secret** key here.

### 3. Put it online

1. Commit and push the `js/config.js` change from step 2.
2. On a free GitHub account, Pages only works for public repositories, so make it public: on GitHub, open the repository's **Settings → General**, scroll to **Danger Zone**, and choose **Change visibility → Make public**. Anyone using the app can read its code in their browser anyway. Your sets stay private, because they're in Supabase behind the app's sign-in, and only collaborators can change the code.
3. Still in **Settings**, open **Pages**. Under **Build and deployment**, set **Source** to **Deploy from a branch**, then choose the `main` branch and the `/ (root)` folder, and press **Save**.
4. A minute or two later, the app is live at `https://<your-github-name>.github.io/accountabiliabuddy/`.

After that, every push to `main` updates the live app by itself, whichever of you pushed it.

We tried Netlify and Vercel first. Netlify's free plan puts a "Powered by Netlify" badge over the tab bar. Vercel's free plan won't publish changes from anyone but the account owner when the repository is private.

### 4. Get you both on it

1. Each of you opens the address on your phone. Use **Safari** on iPhone.
2. Tap **Create account**, enter your name, email and a password.
3. Add it to your home screen. On iPhone: Share → Add to Home Screen. On Android: ⋮ menu → Add to home screen. It then opens full screen like a normal app.
4. Once you've both joined, go back to Supabase and turn off **Authentication → Sign In / Providers → Allow new users to sign up**. This stops strangers from joining. Anyone signed in can see everyone's sets, so this is what keeps the board to just the two of you.

## Working on it together

The code lives at https://github.com/tobesity01-star/accountabiliabuddy. It's public, so anyone can read it, but only collaborators can change it. To get a copy on your computer:

```powershell
git clone https://github.com/tobesity01-star/accountabiliabuddy.git
```

Then run it locally as shown in [Try it now](#try-it-now-demo-mode). Once `js/config.js` has the Supabase details, your local copy uses the real database, so sets you log there are real sets.

**To test without touching real data, add `?demo` to the address:** http://localhost:5173/?demo. You get demo mode with the made-up buddy, whatever's in `js/config.js`, and a note at the top tells you you're in test mode.

To avoid treading on each other:

1. Make each change on its own branch: `git switch -c better-calendar`.
2. Push it and open a pull request on GitHub so the other person can take a look.
3. Merge it into `main`. That puts it live a minute or two later. You can watch it go out under the repository's **Actions** tab.

## Good to know

- **A day runs midnight to midnight on your own phone.** Sets count towards the day you logged them.
- **A streak stays alive until the day is over.** If you haven't finished today yet, it counts back from yesterday.
- **The team streak** counts days when you both hit 50. Pull-ups and chin-ups each have their own.
- **The weekly PB attempt** comes round from midnight on its day. If you miss the day, it stays on the card until you've done it or the week ends on Sunday night. A max set logged from the PBs tab counts too. To change the days, edit `pbDay` in [js/activities.js](js/activities.js) (1 is Monday, 7 is Sunday).
- **Free Supabase projects pause after a week with no use.** Daily logging keeps it awake. If it does pause, press Restore in the Supabase dashboard.
- **The daily goals and the quick-add buttons** are set in [js/activities.js](js/activities.js). To add another daily exercise with its own tab (dips, say), add it to `ACTIVITIES` and `DAILY` there, add an empty `<div id="view-dips" class="view" hidden></div>` and a tab link in `index.html`, then add a max-set record if you want one on the PBs tab.
- **Hang times are as good as your tap.** The timer stops the moment your finger touches the screen, so keep the phone within reach of the bar.
- **Sound:** on iPhone the beeps follow the silent switch, so flip it off if you want to hear them.

## What's in here

| Path | What it is |
| --- | --- |
| `index.html`, `app.css` | The page and its styles |
| `js/app.js` | Starts the app: sign-in, loading, live updates, tabs, settings |
| `js/views/daily.js` | The Pull-ups and Chin-ups tabs: weekly PB card, board, today's sets, calendar, totals |
| `js/views/hang.js` | The Hang tab and the full-screen timer |
| `js/views/pbs.js` | The PBs tab |
| `js/views/amount-sheet.js` | The "how many?" pop-up used for odd sets and max sets |
| `js/actions.js` | Logging and deleting, with undo |
| `js/state.js` | The data in memory, and who's who |
| `js/stats.js` | Daily totals, streaks and personal bests |
| `js/pb-week.js` | When the weekly PB attempt is due, and who's done it |
| `js/activities.js` | What you can log, the daily goal, and which records count as PBs |
| `js/tally.js` | Draws the tally marks |
| `js/ui.js`, `js/format.js`, `js/dates.js` | Small helpers |
| `js/store/` | Saving and loading: `supabase.js` for real use, `demo.js` for demo mode |
| `supabase/schema.sql` | Database tables and access rules |
| `sw.js`, `manifest.webmanifest`, `icons/` | What lets it install to your home screen and open with a bad signal |
| `.nojekyll` | Tells GitHub Pages to publish the files exactly as they are |
| `tools/make-icons.mjs` | Redraws the icons (`node tools/make-icons.mjs`) |

## Ideas for later

- **Push notifications** when your buddy logs a set, plus an evening reminder if you're short. This needs a small Supabase Edge Function to send them. On iPhone, notifications only work after the app is added to the home screen.
- **Running and gym sessions.** Add them to `js/activities.js`; the database already accepts any activity type.
- **Import runs from Strava** automatically.
- **Fix a forgotten set** by logging it against yesterday.
