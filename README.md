# 🎅 Family Secret Santa

A family Secret Santa site for GitHub Pages, with Firebase (free Spark plan) for logins and data.

**How it works:**
1. **Log in**: everyone creates an account with their email and a password.
2. **Profile**: avatar, household, favourite colour, sizes, likes and dislikes.
3. **Wishlist**: this year's ideas, each rated ⭐ to ⭐⭐⭐, with optional shop links.
4. **The hat 🎩**: the organizer fills the hat, then each person taps it to pull their own slip.
5. **Their wishlist**: see your giftee's profile and wishlist, and tick what you're buying (only you see your ticks).
6. **Secret chats**: chat with your giftee under a codename, and with your own Santa. Guess who your Santa is, or reveal yourself.
7. **🎄 Elf Lounge**: the family group chat, where everyone appears as a Christmas animal and no real names are shown.

## One-time Firebase setup (≈5 minutes)

Your project is `family-secret-santa-5ae11`, and `config.js` already contains its web config.

1. **Turn on email logins:** Firebase console → **Security → Authentication → Sign-in method** → **Email/Password** → Enable → Save.
2. **Add the security rules:** **Databases & Storage → Realtime Database → Rules** tab. Delete everything there, paste the whole contents of `database.rules.json`, and click **Publish**.
3. **Allow your GitHub site to log people in:** **Authentication → Settings → Authorized domains → Add domain**, then add `YOUR-GITHUB-USERNAME.github.io`.

## Put it on GitHub Pages

1. Create a repository (e.g. `secret-santa`) and upload every file in this folder.
2. Go to **Settings → Pages → Build and deployment → Deploy from a branch**, choose `main` and `/ (root)`, and save.
3. After about a minute, the site is live at `https://YOUR-GITHUB-USERNAME.github.io/secret-santa/`.

## Running your Secret Santa

1. **You (organizer):** open the site, create an account, then press **Create Secret Santa**. Fill in your profile and wishlist.
2. In the **👑 Organizer** tab, tap **Share on WhatsApp** to send the invite link to the family group.
3. **Everyone else:** opens the link → creates an account → joins → fills in their profile and wishlist.
4. Once everyone shows ✅ ready, press **🎩 Close sign-ups & fill the hat**.
5. Everyone opens the site and taps the hat to pull their slip. Then the chatting and gift-hunting begins! 🎁

Forgot a password? Tap **Forgot your password?** on the login screen and Firebase emails a reset link.

## Who can see what

| Data | Who can see it |
| --- | --- |
| Your match (who you're buying for) | Only you |
| Your profile & wishlist | Family members in the same Secret Santa |
| "I'm getting this" ticks | Only you |
| Secret chats | Only the Santa and giftee in that chat |
| Elf Lounge messages | Family members, shown only with animal names |
| Invite link | Only the organizer (and whoever they share it with) |

The database rules in `database.rules.json` enforce this. Things to know:
- **The organizer's browser does the draw**, so a very technical organizer could dig the matches out of the browser's developer tools. The app itself never shows them.
- **As the Firebase project owner, you can see all data in the Firebase console.** Pinky promise not to peek 🤞
- **Don't store anything sensitive here** (no addresses or bank details). It's built for a fun family game.

## Files

| File | What it does |
| --- | --- |
| `index.html` | Page shell |
| `app.js` | All screens and logic |
| `backend-firebase.js` | Firebase login + database connection |
| `config.js` | Your Firebase web config (meant to be public) |
| `style.css` | The festive look |
| `database.rules.json` | Security rules to paste into Firebase |
