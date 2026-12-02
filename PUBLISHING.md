# Publishing from an iPhone

The website supports one photo per new project, with the same three fields as the existing portfolio:

- **Title** — for example, `Tamboti ring box`.
- **Wood type** — for example, `Tamboti | Maple`.
- **Description** — a short description of the piece.

Choose **First**, **Last**, or **After [an existing project]**. Placement uses a stable project ID, so another upload does not silently change which project the new photo follows.

## One-time connection

The existing Cloudflare Pages project remains `ishan-portfolio`, with `main` as the production branch, `python3 build.py` as its build command, and `dist` as its output folder. No new hosting project or database is needed.

1. In GitHub, create a **fine-grained personal access token** for the resource owner `ishan-gokhale-ai`. Select **only** `ishan-portfolio`. Give it **Contents: Read and write**; Metadata read access is included automatically. Choose an expiration you can maintain. The publisher stops accepting uploads if that token expires or is revoked. No workflow or account administration permissions are needed.
2. Generate a separate random publishing key with at least 32 characters. A password manager can generate and save it. This is the key used on the iPhone; it is not the GitHub token.
3. In Cloudflare, open **Workers & Pages → ishan-portfolio → Settings → Variables and Secrets**. For **Production**, add these two values as **encrypted secrets**:

   | Secret | Value |
   | --- | --- |
   | `PORTFOLIO_GITHUB_TOKEN` | The GitHub token from step 1 |
   | `PORTFOLIO_UPLOAD_TOKEN` | The separate random publishing key from step 2 |

4. Deploy the code from `main` after saving the secrets. Cloudflare secret changes take effect on a subsequent deployment. Do not configure production publishing credentials for preview deployments.
5. Open **https://ishangokhale.com/upload/** in iPhone Safari and enter the publishing key. Optionally select **Remember on this device**. The saved key can be removed with **Lock**. Add the page to the Home Screen using Safari's Share menu.

Never put either secret in a repository file, a public Shortcut, a URL, or a screenshot. A key stored by the uploader is only the upload-specific key; the browser never receives the GitHub token.

## Daily use

1. Open the upload page and choose one photo from the library or camera.
2. Enter the title, wood type, and description. Separate wood species with ` | `.
3. Choose the position and review the photo and caption preview.
4. Tap **Publish project** once.

The page first says **publishing** after the repository accepts the update. It says **live** only after it finds the new project on the public website. Cloudflare deployment time varies. If a request is interrupted, retry from the same page without changing its fields; the request ID prevents a duplicate.

Photos are resized to a maximum 2400-pixel longest edge and re-encoded as JPEG, preserving their proportions. The server also removes EXIF, IPTC, and comment metadata. The original photo in the iPhone library is not changed. If Safari cannot decode a photo format, export a JPEG or PNG copy and choose that copy.

## Optional: Photos → Share → Post to portfolio

The API also supports Apple Shortcuts. This is an optional interface to the same publisher, independent of the Home Screen upload page. It requires creating the Shortcut in Apple's Shortcuts app; this repository does not contain an installed or signed Shortcut.

Create a Shortcut named **Post to portfolio**, enable **Show in Share Sheet**, and accept **Images**. Configure it for one photo per run. If it is launched without shared input, use **Select Photos** with multiple selection turned off.

Build these actions in order:

1. Keep the selected/shared image in a variable named `Photo`.
2. Read its width and height. If its longest edge is greater than 2400 pixels, use **Resize Image** to set that edge to 2400 and leave the other edge automatic. Otherwise keep its current size.
3. Use **Convert Image** to make a JPEG. Turn off metadata preservation if that option is shown. Keep the result in `JPEG`. Check photo orientation in a first test before using the Shortcut routinely.
4. Use **Ask for Input** three times, with text input: `Project title`, `Wood type`, and `Description`. Keep the results as `Title`, `Wood`, and `Description`.
5. Add the private publishing key locally to the Shortcut as a Text value named `Publishing Key`. Do not share an exported Shortcut containing this value.
6. Use **Get Contents of URL** on `https://ishangokhale.com/api/publish`, method **GET**, with the header `Authorization` set to `Bearer [Publishing Key]`.
7. Read the returned dictionary. If it contains `error`, show that error and stop. Save the dictionary as `Portfolio`.
8. Get `choices` from `Portfolio`, then use **Choose from List**, with multiple selection off. This shows `First`, `Last`, and entries such as `After 2. Butter dish`.
9. Get `positions` from `Portfolio`, then get the value whose key is the chosen label. Save it as `Position`.
10. Generate a UUID and save it as `Request ID`. Keep this UUID unchanged if you add a retry loop around the upload request.
11. Use **Show Alert** to confirm the title, wood, description, and chosen position. Leave the Cancel button enabled.
12. Use **Get Contents of URL** on the same URL, method **POST**, with `Authorization: Bearer [Publishing Key]`. Choose **Form** as the request body and add:

    | Form field | Type | Value |
    | --- | --- | --- |
    | `image` | File | `JPEG` |
    | `title` | Text | `Title` |
    | `wood` | Text | `Wood` |
    | `description` | Text | `Description` |
    | `position` | Text | `Position` |
    | `request_id` | Text | `Request ID` |

13. Inspect the response. If `error` exists, show it. Otherwise show **Project submitted. Your website is publishing.** The response's `url` links to the new project once its deployment finishes.

The Shortcut should not call the GitHub API or contain the GitHub token. Do not label an accepted API response as already live. A newly generated UUID means a new project, so rerunning the entire Shortcut after an ambiguous network failure can create another entry; check the website first or keep the same UUID for retries.

Apple requires its own sharing/signing flow for installable Shortcut files. An unsigned property-list file is not a finished iPhone installation.

## Maintenance

- To revoke phone publishing, replace `PORTFOLIO_UPLOAD_TOKEN` in Cloudflare and redeploy, then update the key on the phone.
- To renew GitHub access, replace `PORTFOLIO_GITHUB_TOKEN` and redeploy.
- The uploader only adds projects. Existing captions and positions can still be edited in the paired `content.json` and `photos.json` arrays.
- Every accepted upload is a single Git commit containing the image and both updated data arrays. An ordinary Git revert can undo an upload.
- Upload routes are the only routes that invoke Pages Functions; the public portfolio and images remain static.

## Sources

- [Apple: Run a Shortcut from another app](https://support.apple.com/guide/shortcuts/apd163eb9f95/ios)
- [Apple: Request an API with Get Contents of URL](https://support.apple.com/guide/shortcuts/apd58d46713f/ios)
- [Apple: Run and sign Shortcuts from the Mac command line](https://support.apple.com/guide/shortcuts-mac/apd455c82f02/mac)
- [Cloudflare: Pages Function bindings and encrypted secrets](https://developers.cloudflare.com/pages/functions/bindings/)
- [Cloudflare: Git integration and automatic deployments](https://developers.cloudflare.com/pages/configuration/git-integration/)
- [GitHub: Git trees and atomic commits](https://docs.github.com/en/rest/git/trees)
