# SaleProof API - progress report

Updated by each change script. Status is only marked Done after tests passed.

| #   | Module                                                                                                                                                                                          | Status        | Change              |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- | ------------------- |
| 0   | Health, config, MongoDB connection, security headers, CORS, rate limit, error handler                                                                                                           | Done (before) | -                   |
| 0   | Login, /auth/me, logout, hashed passwords, expiring sessions                                                                                                                                    | Done (before) | -                   |
| 1   | Auth hardening: route guards (signed in / editor / owner), change password, one-time invite and reset links, last login                                                                         | Done          | change33            |
| 1   | Admin Users API: list (page, search, filter, sort), invite, edit role / block, delete, new link                                                                                                 | Done          | change33            |
| 1   | Page Access API (which pages Editor / Viewer cannot open)                                                                                                                                       | Done          | change33            |
| 2   | Shops and Subdomains API: list (page, search, status filter, sort, counts), add, edit, go live / pause, icon, delete, live subdomain check                                                      | Done          | change34            |
| 3   | Content Manager and Theme API: save draft, discard, publish to live, waiting-to-publish list (draft / live store reused by later modules)                                                       | Done          | change35            |
| 4   | Data Manager API: list (page, search, format / status filter, sort, counts), upload as draft, edit draft, remove, shop assignment checked, waiting list and publish / discard in Publish Center | Done          | change36 - change38 |
| 5   | Media Library API: upload (file is the request body), list (page, search, kind filter, sort, counts), preview / download file, rename, delete                                                   | Done          | change39            |
| 5   | Downloads API: add file or link (draft), upload file, edit details, switch on / off, delete, waiting list and publish / discard in Publish Center                                               | Done          | change39            |
| 6   | Feature Toggles API: list, save draft (only real changes kept), discard, publish in Publish Center                                                                                              | Done          | change40            |
| 6   | Ads Manager API: list, save whole ad list as draft (checked links, images, dates), discard, publish in Publish Center                                                                           | Done          | change40            |
| 6   | Integrations API (Owner only): list, save, remove. Secret fields are encrypted (SECRETS_KEY) and never sent back                                                                                | Done          | change40            |
| 7   | Publish history and rollback: GET /publish/history, GET /publish/history/:id, POST /publish/history/:id/rollback (a waiting draft is kept)                                                      | Done          | change42            |
| 7   | Backup / Restore (Owner only): GET /backup, POST /backup/restore. Restore saves drafts only, Publish Center then publishes. Covers site settings (content, theme, features, ads)                | Done          | change42            |
| 7   | Overview numbers: GET /overview (shops, data sets, media, downloads, waiting to publish)                                                                                                        | Done          | change42            |
| 8   | Public read API for saleproof-client: GET /public/site (live content, theme, features, ads for a shop)                                                                                          | Done (part)   | change40            |
| 8   | Public read API: GET /public/shops/:sub, /public/shops/:sub/data, /public/downloads, /public/downloads/:id/file                                                                                 | Done          | change41            |
| 5   | Media Library upload check: the real bytes must match the name (png, jpg, gif, webp, pdf); programs and web pages in disguise are refused; the real type replaces the one the browser sent      | Done          | change43            |
| 5   | Media Library thumbnails: GET /media/:id/thumb gives a small WebP picture (320 px) for the grid, made on first use and kept in memory                                                           | Done          | change45            |
| 9   | Forgot-password by email (needs the email service from Integrations)                                                                                                                            | Todo          |                     |

Known limits right now

- Publishing works now for Content, Theme, Data sets and Downloads. Other modules (features, components, downloads) join the same publish list when their module is built. Versions and rollback come in module 7.
- Content keys are checked for format only, not against a fixed list. The list of texts stays in the admin screen.
- Theme logo is a data URL under 512 KB. Real file upload arrives with module 5.
- Shops keep a datasetId (which data set a shop shows). It must be a real data set. A data set that a shop shows cannot be removed, and Publish Center discard keeps such drafts.
- Data sets: published data is locked (no edit). Changing live data comes with versions and rollback in module 7. Records are kept as one JSON text per data set (up to 2000 records, request up to 2 MB).
- Real database tests clean up by dropping their collections (the Atlas user may not drop a database). Old empty test databases named saleproof_test_xxxx can be deleted by hand in Atlas.
- Shop icons are small PNG data URLs (as the admin screen makes them). Real file upload arrives with module 5.
- The admin screens still read and write the browser (localStorage). They are connected to the API one module at a time, in later changes.
- "Forgot password" cannot send email yet (module 9). An Owner can create a link in Admin Users instead.
- Two Owners changing each other at the exact same moment could still leave no Owner. Recovery: npm run create-owner.
- Uploaded files are kept in the UPLOAD_DIR folder (default uploads/, not in git) and their details in MongoDB. Back up the folder together with the database. Media Library files up to 25 MB, Downloads up to 500 MB. Pages and programs (html, js, exe...) are refused in the Media Library.
- A live download keeps its file (a new file means a new download). Its title, description, version, link and on / off can still be changed and apply at once. Versions and rollback come with module 7.
- Files are not deleted when a shop or page still shows them, because nothing stores that link yet. The public read API (module 8) will serve published downloads.
- Feature Toggles and Ads Manager publish with the others in Publish Center. Ads target shop ids as given (the API does not check that a shop exists yet). A live ad also needs its slot switched on in Feature Toggles (ad-top, ad-list, ad-detail) to be shown on GET /public/site.
- Integrations: set SECRETS_KEY in .env (see .env.example) before saving secret fields. Keep a copy of the key: without it saved secrets cannot be read. Plain (non-secret) fields work without it. Nothing reads these secrets yet; the email and payment modules will decrypt them on the server only.
- GET /public/site only shows published (live) values, never drafts. It needs no sign-in and is cached for 30 seconds.

- Public shop routes show only shops that are live; a paused, pending or unknown shop is a plain 404. Shop data is shown only when its data set is published. Public downloads show only published and switched-on items, and the page can be hidden with the Downloads page switch in Feature Toggles. Download files are served by this API (the client site does not need them in its public folder). Visitors are limited to 30 file downloads a minute per address.

- Media Library checks the first bytes of every upload (package file-type). Downloads are not checked this way, because programs (exe) are allowed there.

- Thumbnails use the package sharp (a program part is installed with it; npm does this by itself). SVG and broken pictures have none (415). They are kept in memory only (300 pictures), so a restart makes them again.

Tests: npm run check (typecheck + unit tests, no database needed). npm run test:db (real database, temporary database that is deleted).
