# Publishing from an iPhone

The upload page writes directly to GitHub. Cloudflare's existing connection automatically builds and publishes each commit to `main`. There is no separate upload server, Cloudflare login step, or Cloudflare secret configuration.

## One-time setup

1. On GitHub, sign in to **ishan-gokhale-ai**. Open **Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token**.
2. Name it **Ishan portfolio publisher**. Select **ishan-gokhale-ai** as resource owner. Choose an expiration; the upload page's setup link suggests one year. The token must be replaced after it expires.
3. Under **Repository access**, choose **Only select repositories → ishan-portfolio**.
4. Under repository permissions, set **Contents: Read and write**. GitHub includes Metadata read access automatically. No Actions, administration, organization, or other account permissions are needed.
5. Generate the token and save it in your password manager. Open **https://ishangokhale.com/upload/** on the iPhone and paste it into **GitHub token**.
6. Optionally select **Remember on this device**, then **Connect to GitHub**. Loading the current project list verifies read access without publishing any test content. A first real upload verifies write permission.
7. In Safari's Share menu, choose **Add to Home Screen** for quick access.

Create the token on GitHub and enter it privately on your own device. Never place it in repository files, screenshots, URLs, or chat.

## Daily use

For the Photos Share-menu workflow, first install the signed **Publish to My Website** Shortcut from **https://ishangokhale.com/upload/shortcut/**. Open the downloaded `.shortcut` file in Shortcuts and tap **Add Shortcut**. The source is in `shortcuts/Publish-to-My-Website.cherri`.

1. In Photos, open one photo, tap **Share**, then **Publish to My Website** in the action list. The uploader opens; tap **Import shared photo**, then **Paste** if iOS asks. Alternatively, open the uploader directly and choose a photo.
2. Enter **Title**, **Wood type**, and **Description**, matching the existing portfolio. Separate wood species with ` | `.
3. Choose **First**, **Last**, or **After [an existing project]**.
4. Review the preview and tap **Publish project**.

The image and both data arrays are committed together. Placement uses a stable project ID, so concurrent changes do not silently change which project the new photo follows. The public site retains its existing layout and typography.

The page first says **publishing** after GitHub accepts the commit. It says **live** only after finding the new project on the public website. Cloudflare deployment time varies. If a request is interrupted, retry in the same open draft; its request ID prevents a duplicate. Editing a draft after an uncertain response keeps the same request ID, so an already-published version is detected instead of duplicated.

Photos are re-encoded as JPEG with a maximum 2400-pixel longest edge. The publisher also removes EXIF/XMP, IPTC, and comment metadata before sending the image to GitHub. Proportions are preserved, and the original photo in the iPhone library is unchanged. If the browser cannot open a photo format, choose a JPEG or PNG copy. Verify iPhone-specific HEIC decoding and orientation with the first real photo.

## Where the token lives

The token is used in this browser to authorize GitHub API calls. It is never embedded in public website code or sent to Cloudflare as an upload credential. Without **Remember on this device**, the uploader retains it only in page memory until the page is closed or reloaded. Remembering explicitly stores it in this browser's local storage, which is convenient but is not an encrypted password vault. Use it only on a device you control.

**Disconnect** clears the remembered browser copy and the active connection. To revoke the token itself, delete it in GitHub's fine-grained token settings. To renew it, create a replacement with the same single-repository permissions, disconnect, and enter the new one.

The GitHub token can modify the selected repository's contents. Restricting it to `ishan-portfolio` is therefore an essential setup step. The page always targets that repository and the `main` branch. No secret values are written into commits, request URLs, error messages, or logs.

## Deployment and maintenance

- Keep the existing Cloudflare Pages settings: project `ishan-portfolio`, production branch `main`, build command `python3 build.py`, output `dist`.
- Deploy the prepared code by merging the feature branch into `main`; the existing integration handles the rest.
- Connecting and publishing are enabled only at `https://ishangokhale.com/upload/`. Feature-branch previews show a link to that production uploader and cannot connect or publish.
- To undo an upload, revert its Git commit. Existing captions and ordering can also be edited in the paired `content.json` and `photos.json` arrays.
- No Cloudflare runtime secrets or Functions are used. The earlier server-based publisher was replaced by this direct GitHub approach.

## Photos share menu

The signed **Publish to My Website** Shortcut is supplied at `/upload/Publish-to-My-Website.shortcut`, with installation instructions at `/upload/shortcut/`. It receives Images from the Share Sheet and rejects zero or multiple photos. It resizes the longest edge to 2400 pixels, converts to JPEG with metadata disabled, and copies a versioned base64 payload to a local-only clipboard that expires after ten minutes. It opens only the fixed URL `https://ishangokhale.com/upload/?from=photos`; no photo or credential is in the URL.

The uploader remains the caption, placement, preview, and publishing interface. Its **Import shared photo** button reads the clipboard only after a deliberate tap; Safari may require a further Paste confirmation. A native paste field is available if clipboard API access is unavailable. Only the exact photo payload format is accepted, and it is decoded and re-encoded as an image before publication. No photo is sent to GitHub until Publish.

Import is available before GitHub authentication so copying a GitHub token cannot overwrite the only photo copy. The imported photo stays in page memory while connecting. If anything else is copied before import, or ten minutes elapse, run the Shortcut again. Use the same browser for your remembered GitHub connection; the Shortcut opens the default browser.

The main portfolio and its public navigation contain no links to `/upload/` or the installation page. Both pages have `noindex, nofollow` metadata and response headers. They remain directly accessible by URL; obscurity is not authentication, and publishing still requires a valid repository token.

The Shortcut was compiled with Cherri v2.4.0 and signed through the official Cherri Playground’s HubSign export. Only the credential-free workflow definition was submitted for signing; no personal photo or token was involved. The compiled action graph and browser handoff are checked here, but installation and execution on a physical iPhone require the owner’s first run.

## Sources

- [Cloudflare: Git integration and automatic deployments](https://developers.cloudflare.com/pages/configuration/git-integration/)
- [GitHub: Fine-grained personal access tokens](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens)
- [GitHub: Cross-origin API requests](https://docs.github.com/en/rest/using-the-rest-api/using-cors-and-jsonp-to-make-cross-origin-requests)
- [GitHub: Git trees and atomic commits](https://docs.github.com/en/rest/git/trees)

- [Apple: Run a shortcut from another app](https://support.apple.com/guide/shortcuts/launch-a-shortcut-from-another-app-apd163eb9f95/ios)
- [WebKit: Clipboard access and explicit paste](https://webkit.org/blog/10855/async-clipboard-api/)
