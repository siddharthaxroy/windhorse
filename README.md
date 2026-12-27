# Windhorse

One app for three practices. It asks which one each time you open it:

- **Quiet Bell**: a meditation timer with bells, a journal and reflections
- **Iron Lotus**: a log for strength training
- **Cloud Path**: a log for treadmill and outdoor runs

It runs in any modern browser and installs on Android like an ordinary app.
Plain JavaScript, no third-party packages, no build step.

## Try it on this computer

You need [Node.js](https://nodejs.org) (already installed here). In this folder:

    npm start

Then open <http://localhost:8080>. Entries you record at this address stay separate
from those at your online address, unless you connect both to sync.

## Put it online, then on your phone

Android only installs web apps from a secure (https) address. GitHub Pages gives
you one for free. The app's *code* will be public; your journal is not part of it.

1. Sign in at <https://github.com> and create a new **public** repository, for
   example `windhorse`.
2. On its page choose **uploading an existing file** (or **Add file > Upload
   files**), drag in everything *inside* this folder, and commit.
3. Go to **Settings > Pages**. Under **Branch** choose `main` and `/ (root)`, and save.
4. After a minute or two the app is at `https://YOUR-NAME.github.io/windhorse/`.
5. Open that address in Chrome on your phone, then **menu (three dots) > Add to Home screen > Install**.
6. Use the same address in your computer's browser.

**Already online under another name, such as `quiet-bell`?** Keep that repository
and address, and upload the new files over the old ones. Your entries and the
installed app carry on as before. The new name and icon on your phone can take a
few days to appear.

## Sync your phone and computer

1. On GitHub: **your picture > Settings > Developer settings > Personal access
   tokens > Fine-grained tokens > Generate new token**.
2. Choose an expiry date. Under **Permissions**, add the *account* permission
   **Gists** with **Read and write**. Add nothing else. Copy the token.
3. In the app on your phone: **Home > Settings > Sync**. Enter the token and a long
   passphrase, and choose **Yes, start a new one**.
4. In the app on your computer, enter the same passphrase and a token (the same
   one, or a second one made the same way). If it says no journal was found,
   go back and paste the **Sync ID** shown in the phone's settings.

After that it syncs by itself whenever you open the app, log something or
edit your reflections. When
the token expires, disconnect and connect again with a new one; nothing is lost.

**Keep the passphrase somewhere safe.** Nobody can recover it. If you lose it,
your entries remain on your devices, but the copy on GitHub cannot be opened.

If you edit your reflections on both devices before they have synced, both
versions are kept, one below the other, so you can combine them yourself.

## The bell when the screen is locked

By default the screen stays on during a sit, which is the most dependable. If
you turn that off, the sit continues as background audio, like a music player.
Some phones stop background apps aggressively, so try a 2-minute sit with the
screen locked first. If the bell doesn't come, set Chrome's battery use to
**Unrestricted** in Android's app settings, or keep the screen on.

The bell uses the *media* volume, not the ringer volume.

## Changing things

| To change | Edit |
|---|---|
| Colours | the four lists at the top of `css/style.css` |
| Names of the app's sections | `SECTIONS` in `js/app.js` |
| Preset lengths, interval choices, thresholds, the 10-second settling time | the top of `js/app.js` |
| Bell sounds (pitch, fade, shimmer) | `VOICES` in `js/bells.js` |
| Meditation statistics | `summarise()` in `js/stats.js`, then `tiles` in `js/app.js` |
| Strength and running statistics | `js/workouts.js`, then `drawRecords()` in `js/training.js` |
| Strength and running forms | `index.html`, then `js/training.js` |
| Drawings | `js/art.js` (Tibetan dusk, Zen paper) and `js/paintings.js` (Great Wave, Florentine fresco, home cards, borders) |

Run `npm test` afterwards, then upload the changed files to GitHub. If you add a
file, also list it in `sw.js`, which makes the app work offline.

## Privacy and security

- Everything you record is stored in your browser on each device. There is no tracking.
- The synced copy is encrypted before it leaves the device (AES-256-GCM, with a
  key made from your passphrase). This matters because a "secret" gist is only
  unlisted: anyone who has its link can open it.
- The page is only allowed to run its own code and to contact GitHub.
- The token is stored in the browser on each device. Someone who can use your
  unlocked browser could read it, which is why it should have only the Gists
  permission. If you lose a device, delete the token on GitHub.
- All your sites under `YOUR-NAME.github.io` share browser storage, so only
  publish code you trust there.

**Download as CSV** in each journal gives you a file that opens directly in R
(`read.csv`) or Python (`pandas.read_csv`).
Weights are always in kilograms and distances in kilometres there.
