# Ishan Gokhale portfolio

Personal design and woodworking portfolio. Static HTML, CSS, JavaScript and locally hosted images and fonts.

## Cloudflare Pages

- Production branch: main
- Framework preset: None
- Build command: python3 build.py
- Build output directory: dist
- Root directory: leave blank

Cloudflare automatically builds and publishes pushes to the production branch. No Cloudflare account changes, Functions, runtime secrets, or database are needed for the uploader.

## Editing

Edit content.json for project titles, wood species and descriptions. Edit intro.json for the biography. Run python3 build.py to regenerate HTML. Layout and animation live in dist/style.css and dist/intro.js. Keep original photo proportions and the approved captions. Photos and projects are paired arrays; their ordering is the portfolio ordering.

## Publish from an iPhone

Install the signed **Publish to My Website** Apple Shortcut from `/upload/shortcut/` to start in Photos: **Share → Publish to My Website → Import shared photo**. The uploader remains the screen for captions, placement and review, and has no links from the main portfolio. You can also open `/upload/` in Safari. Connect it with a fine-grained GitHub token restricted to this repository with Contents read/write permission. Choose one photo; enter the title, wood type, and description; then choose First, Last, or the existing project it should follow. Review the preview and publish. Add the page to the iPhone Home Screen for quick access.

The browser prepares a JPEG, removes photo metadata, and commits the image and both project manifests to GitHub in one atomic update. Cloudflare's existing Git integration then publishes it. The token is entered privately on the user's device and sent only to GitHub; optional device storage is off by default. Disconnect removes the locally saved copy. See [PUBLISHING.md](PUBLISHING.md) for setup and maintenance.

### Checks

```sh
python3 -m unittest discover -s tests -p 'test_build.py' -v
node --test tests/publish.test.mjs tests/shared-photo.test.mjs
node --check dist/upload/upload.js
python3 build.py
```
