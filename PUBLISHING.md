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

1. Choose one photo from Photos or take a new one.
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

The delivered interface is a mobile upload page that can be added to the Home Screen. A native **Photos → Share** Shortcut has not been installed or supplied as a signed Shortcut. It can be added separately if desired; the website uploader is usable without it.

## Sources

- [Cloudflare: Git integration and automatic deployments](https://developers.cloudflare.com/pages/configuration/git-integration/)
- [GitHub: Fine-grained personal access tokens](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens)
- [GitHub: Cross-origin API requests](https://docs.github.com/en/rest/using-the-rest-api/using-cors-and-jsonp-to-make-cross-origin-requests)
- [GitHub: Git trees and atomic commits](https://docs.github.com/en/rest/git/trees)
