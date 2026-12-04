# SaleProof API - progress report

Updated by each change script. Status is only marked Done after tests passed.

| # | Module | Status | Change |
|---|--------|--------|--------|
| 0 | Health, config, MongoDB connection, security headers, CORS, rate limit, error handler | Done (before) | - |
| 0 | Login, /auth/me, logout, hashed passwords, expiring sessions | Done (before) | - |
| 1 | Auth hardening: route guards (signed in / editor / owner), change password, one-time invite and reset links, last login | Done | change33 |
| 1 | Admin Users API: list (page, search, filter, sort), invite, edit role / block, delete, new link | Done | change33 |
| 1 | Page Access API (which pages Editor / Viewer cannot open) | Done | change33 |
| 2 | Shops and Subdomains API: list (page, search, status filter, sort, counts), add, edit, go live / pause, icon, delete, live subdomain check | Done | change34 |
| 3 | Content Manager and Theme API: save draft, discard, publish to live, waiting-to-publish list (draft / live store reused by later modules) | Done | change35 |
| 4 | Data Manager API: list (page, search, format / status filter, sort, counts), upload as draft, edit draft, remove, shop assignment checked, waiting list and publish / discard in Publish Center | Done | change36 - change38 |
| 5 | Media Library API: upload (file is the request body), list (page, search, kind filter, sort, counts), preview / download file, rename, delete | Done | change39 |
| 5 | Downloads API: add file or link (draft), upload file, edit details, switch on / off, delete, waiting list and publish / discard in Publish Center | Done | change39 |
| 6 | Ads Manager, Feature Toggles, Integrations | Todo | |
| 7 | Publish Center history (versions, rollback), Backup / Restore, Overview numbers | Todo | |
| 8 | Public read API for saleproof-client | Todo | |
| 9 | Forgot-password by email (needs the email service from Integrations) | Todo | |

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

Tests: npm run check (typecheck + unit tests, no database needed). npm run test:db (real database, temporary database that is deleted).
