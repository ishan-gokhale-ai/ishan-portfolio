# Ishan Gokhale portfolio

Personal design and woodworking portfolio. Static HTML, CSS, JavaScript and locally hosted images and fonts.

## Cloudflare Pages

- Production branch: main
- Framework preset: None
- Build command: python3 build.py
- Build output directory: dist
- Root directory: leave blank

## Editing

Edit content.json for project titles, wood species and captions. Edit intro.json for the biography. Run python3 build.py to regenerate HTML. Layout and animation live in dist/style.css and dist/intro.js. Keep original photo proportions and the approved captions.

All original photographs and fonts are included. The public portfolio is static. Cloudflare publishes updates from the production branch automatically once connected.

## Publish from an iPhone

Open `/upload/` in Safari, unlock it with the private publishing key, and choose one photo. Enter a title, wood type, and description, then choose First, Last, or the existing project the new photo should follow. The preview uses the portfolio's existing caption format. Save the page to the iPhone Home Screen for quick access.

The uploader prepares a JPEG, removes photo metadata, and submits the image, caption, and selected position together. A Cloudflare Pages Function commits them atomically to this repository. Publishing is protected by a private upload-only key; the GitHub credential stays in an encrypted server secret. The function fails closed until those secrets are configured.

See [PUBLISHING.md](PUBLISHING.md) for the one-time connection and the optional Photos share-sheet Shortcut.

### Checks

```sh
python3 -m unittest discover -s tests -p 'test_build.py' -v
node --test tests/publish.test.mjs
node --check dist/upload/upload.js
python3 build.py
```
