# Book Buddies Bazaar: Setup (Google Sheet + GitHub Pages)

Total time: about 10 minutes. Everything is free.

## Part 1: Google Sheet backend

1. Go to https://sheets.google.com and create a blank sheet named **Book Buddies Bazaar Data**.
2. Open **Extensions → Apps Script**. Delete the sample code and paste the whole of `Code.gs`. Click **Save**.
3. Click **Deploy → New deployment**.
   - Click the gear icon and choose **Web app**.
   - Execute as: **Me**.
   - Who has access: **Anyone**.
   - Click **Deploy**, then **Authorize access** (choose your account; if you see "Google hasn't verified this app", click **Advanced → Go to project**).
4. Copy the **Web app URL** (it ends in `/exec`).
5. Open `config.js` and replace `PASTE_YOUR_WEB_APP_URL_HERE` with that URL.

The tabs **Rooms**, **People** and **Matches** are created automatically the first time the app is used. They keep the history of every group, who joined, and who was matched with whom.

If you edit `Code.gs` later, use **Deploy → Manage deployments → Edit → New version** so the same URL keeps working.

## Part 2: Deploy on GitHub Pages

```bash
git init
git add .
git commit -m "Book Swap app"
git branch -M main
git remote add origin https://github.com/<your-username>/book-swap.git
git push -u origin main
```

Then in the repo: **Settings → Pages → Deploy from a branch → main / (root) → Save**.
Your site: `https://<your-username>.github.io/book-swap/`

## Using it

1. Open the site and click **Create group**. You land on the organizer page (the address contains `admin=...`; bookmark it).
2. Click **Copy group link** and send that link to everyone. It never changes.
3. Everyone adds their name, genres and a 4-digit PIN.
4. When all are in, the organizer clicks **Draw matches**.
5. Everyone opens the same group link, picks their name, enters their PIN and sees who to buy for.

## Notes

- Matches and PINs are stored only in your Sheet, never sent to other people's browsers. Only you (the sheet owner) can read them, so do not open the Matches tab if you want to stay surprised.
- The page refreshes every 15 seconds to show new people.
- Anyone with the group link can join until the draw, so share it only with your group.
