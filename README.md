# MD MOBIN Portfolio

## Local admin panel

The owner-only admin panel runs on your own computer and is not part of the public website. The public `/admin.html` editor has been removed. To start the local panel, install Node.js 18 or newer, open PowerShell in this folder, then run:

```powershell
Copy-Item admin-local/.env.example admin-local/.env
notepad admin-local/.env
node admin-local/server.js
```

In `admin-local/.env`, set `ADMIN_PASSWORD` to a private password with at least 16 characters. Set `GITHUB_TOKEN` to a fine-grained personal access token limited to the `codermobin/Portfolio` repository with **Contents: Read and write** permission. Leave the other settings as provided unless your repository or branch changes. Do not share or commit `.env`.

Open `http://127.0.0.1:4173/admin`. The server binds only to loopback, requires the local password, rate limits failed sign-ins, uses short-lived HttpOnly/SameSite session cookies and CSRF checks, and holds the GitHub token on the server. Keep Node.js running while using the panel. If the page is unavailable, restart the server from this folder.

The panel can edit profile/contact details, skills, achievement figures, resume, projects, and certificates. It stages changes until you choose **Publish to GitHub**, then creates one commit on `main`. It supports certificate PDFs/images and project images/files. Files are limited to 15 MB each and 20 MB per publish. Removing an item removes its unshared file from the current branch in the same commit; previous commits remain in GitHub history.

The `admin-local/` directory is intentionally excluded from GitHub. Keep a private local copy of its server and admin files, plus `.env`. The public portfolio design remains unchanged.

Create a fine-grained token: https://github.com/settings/personal-access-tokens/new?name=Portfolio%20Admin&target_name=codermobin&expires_in=90&contents=write

## Portfolio files

- `index.html`, `styles.css`, and `script.js` contain the public site.
- `portfolio-data.json` stores editable portfolio content.
- `certificates/` stores certificate files shown by the portfolio.
- `mdmobin-resume.pdf` is the current resume file.