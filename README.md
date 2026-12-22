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


