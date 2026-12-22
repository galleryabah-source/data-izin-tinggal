# Route-specific iframe policy — INTAL WEB APP

## Scope
This change narrows the HtmlService X-Frame-Options policy in `doGet(e)`. It does not change authentication, RPC permissions, data projections, storage, Script Properties, ACLs, or deployment configuration.

## Policy
- `view=tv` and `view=tv-mobile`: explicitly retain `HtmlService.XFrameOptionsMode.ALLOWALL` for the public display surfaces.
- Every other route (default app, daily input, and Kanwil): explicitly uses `HtmlService.XFrameOptionsMode.DEFAULT`.
- Route authorization executes before the response is evaluated and framed.

## Evidence and limitations
- Source inspection found no iframe/embed consumer in `gas/index.html`, `gas/tv.html`, or `gas/tv-mobile.html` that requires the authenticated application itself to be frameable.
- The app uses `<base target="_top">` for top-level navigation; this is not evidence that the app must permit arbitrary parent frames.
- The static regression contract checks that ALLOWALL is limited to the two public TV routes and that non-TV routes use DEFAULT.
- This source-level change is not runtime browser UAT. After an approved deployment, verify that public TV can still be embedded by its intended display host and that authenticated/default/Kanwil pages cannot be framed by an untrusted origin.
- No deployment, merge, canonical data mutation, ACL change, or Script Properties change is performed by this branch.

## Release status
Feature branch only. Await CI, review, owner approval, and controlled runtime UAT before any production release.
