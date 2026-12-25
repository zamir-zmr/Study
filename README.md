# Animal Sounds PWA

**Before publishing:** Gemini API terms bar apps directed at or likely used by under-18s.
For a real kids' release, set `USE_AI = false` in `js/app.js`.

1. Add 5 licensed MP3s to `assets/sounds/` (cat, dog, cow, lion, duck). Without them the app speaks "Meow" etc.
2. GitHub: create an empty repo, then
   `git init && git add . && git commit -m "init" && git branch -M main && git remote add origin <repo-url> && git push -u origin main`
3. Vercel: Add New → Project → Import the repo. Framework preset: Other. Deploy.
4. Project Settings → Environment Variables → add `GEMINI_API_KEY` (optional: `GEMINI_MODEL`).
5. Deployments → latest → Redeploy.
6. Test in Android Chrome: Play sound, speak a correct and a wrong answer, tap Install.
   Then turn on airplane mode, reopen, and test sounds and tap buttons.
   iPhone: Safari → Share → Add to Home Screen.

After changing any file, bump `CACHE` in `sw.js`.

## Live voice
`api/token.js` makes a short-lived token; the key stays on Vercel. The token route is public, so watch your API usage. `USE_AI = false` turns live voice off.
