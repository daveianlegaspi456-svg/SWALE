# Swale

Campus buy-and-swap web app for Caraga State University (Ampayon). Students post items, then buy, swap or message each other. Built for CSC-106.

**Live site:** https://swale-ten.vercel.app

## Features
- Sign in with Google (Supabase Auth)
- Post, edit and delete listings with photos
- Buy or swap, with an optional suggested cash top-up
- Messages between buyer and seller
- Report listings; admin review

## Tech stack
| Part | Tool |
|---|---|
| Front end | HTML, CSS, JavaScript (no build step) |
| Database, login, photos | Supabase |
| Hosting | Vercel (deploys automatically from `main`) |
| Code | GitHub |

## Folder structure
```
index.html              page markup
css/styles.css          all styles
js/supabase-client.js   Supabase connection
js/app.js               page logic
docs/SRS.md             software requirements specification
```

## Run it locally
Open `index.html` in a browser, or run `python3 -m http.server` in this folder and visit http://localhost:8000.

## Security note
Only the Supabase **publishable** key is in this repo, and it is safe in a browser because the database uses row level security. Never commit a `sb_secret_` key or a Google client secret.

## Workflow
- `main` is the live site. Do not commit to it directly.
- Make a branch (`feature/...` or `fix/...`), commit small changes with clear messages, then open a pull request and merge it.
