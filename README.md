# Acid Global Resources website

The website for Acid's FiveM scripts: PvP, melee and VIP resources for FiveM servers.

**Live site:** https://cydin.github.io

[![Acid website](assets/share.png)](https://cydin.github.io)

## Links

- [Tebex store](https://acid.tebex.io/)
- [Discord](https://discord.gg/AYBDqXWRd4)
- [Script versions](https://github.com/cydin/script_versions)

## What is on the site

- **Scripts:** each script with its price, supported frameworks, dependencies and a small demo or picture.
- **Version check:** customers enter their version and see whether an update is available. The data comes from `version.json` in [script_versions](https://github.com/cydin/script_versions).
- **How it works and FAQ:** buying, installing, updates, licences and refunds.

## Update the site from the admin panel

Open https://cydin.github.io/admin/ and sign in with a GitHub token. You can edit scripts, text, FAQ, versions, links, colours and the announcement bar, and preview every change before you publish it.

### Create the token

1. Open [GitHub's new token page](https://github.com/settings/personal-access-tokens/new).
2. Under **Repository access**, choose **Only select repositories**, then pick `cydin.github.io` and `script_versions`.
3. Under **Permissions**, add **Contents** and set it to **Read and write**.
4. Generate the token and paste it into the admin sign-in page.

Never commit the token or share it. The admin panel sends it only to GitHub and keeps it only for the current tab.

Publishing from the admin panel creates a commit on `master`, so run `git pull` before you edit the files on your computer.

## Edit the files

The site is plain HTML, CSS and JavaScript. There is no build step.

```sh
git clone https://github.com/cydin/cydin.github.io.git
cd cydin.github.io
python -m http.server 8000
```

Then open http://localhost:8000. Pushing to `master` publishes the site through GitHub Pages, usually within a few minutes.

| Path | What it is |
| --- | --- |
| `index.html` | The whole home page, with its styles and scripts |
| `404.html` | The page shown for a wrong address |
| `favicon.ico` | The browser tab icon |
| `assets/` | Logo, flag, icons, fonts and the link-sharing picture |
| `assets/uploads/` | Pictures added from the admin panel (created on first upload) |
| `admin/` | The admin panel |
| `wwwroot/` | An older Hypnonema video player page for FiveM, kept so existing links still work |

### Keep the admin panel working

The admin panel reads and writes `index.html` directly. If you change the page by hand, keep these parts:

- `data-edit="Section: Field"` marks text that can be edited. Add it to any new text element and it appears in the panel.
- `data-link="store"` and `data-link="discord"` mark the main links.
- `id="productGrid"`, `id="notice"`, `id="theme"` and `id="pick"`, plus the `card` and `faq-list` classes, hold the scripts, announcement, colours, version check and FAQ.

Save the file as UTF-8, or characters such as dashes and apostrophes will break.

## Copyright

© 2026 Acid Global Resources. All rights reserved.

The code is public because the site is hosted on GitHub Pages. That does not give permission to copy, reuse or republish the design, text, logo or code. To ask for permission, open a ticket on [Discord](https://discord.gg/AYBDqXWRd4).

This notice does not cover third-party parts, which keep their own licences: the fonts, the flag of Malaysia, and the Hypnonema player in `wwwroot/`.

## Credits

- Fonts: Anybody and Instrument Sans, under the SIL Open Font License. The licence files are in `assets/`.
- Flag of Malaysia: public domain.

Acid is not affiliated with Rockstar Games, Take-Two Interactive or Cfx.re.
