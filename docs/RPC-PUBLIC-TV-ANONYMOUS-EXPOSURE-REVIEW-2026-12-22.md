# Public TV Anonymous Exposure Review — 2026-12-22

## Scope and evidence

This review covers the public TV entry routes, the Apps Script web-app execution policy, the public RPC manifest, and the read-only adapters used by `tv.html` and `tv-mobile.html`.

Reviewed source files:
- `gas/appsscript.json`
- `gas/Code.gs`
- `gas/RpcManifest.js`
- `gas/PublicTvService.gs`
- `gas/MpasporQuotaService.gs`
- `gas/tv.html`
- `gas/tv-mobile.html`

This is a source-level security review. It is not a live HTTP test, a penetration test, a load test, or formal data-owner approval.

## Confirmed exposure boundary

1. The Apps Script web app is configured with `access: ANYONE_ANONYMOUS` and `executeAs: USER_DEPLOYING`.
2. `doGet(e)` exempts `view=tv` and `view=tv-mobile` from the normal authenticated route guard. The Kanwil and default application routes retain their permission checks.
3. The RPC manifest explicitly classifies 11 functions as `public_read_only`. Both TV pages call the public adapter family; the manifest is the source-level classification, not a substitute for runtime authorization.
4. The reviewed public adapters do not contain direct Sheets mutation calls. Dashboard/map/analytical responses use explicit projections, and the manual running-text endpoint currently returns an empty array.
5. No personal identity fields, user records, permissions, or raw transaction rows were observed in the explicit public projections reviewed. This conclusion is limited to these source paths and fixtures; it is not a proof against every dynamic or indirect execution path.

## Findings

### PTV-01 — Global frame embedding is enabled for authenticated and public views

**Severity: High (clickjacking exposure; exploitability depends on UI actions and browser/session context).**

`doGet(e)` applies `HtmlService.XFrameOptionsMode.ALLOWALL` to every rendered view, not only the public TV views. This includes the authenticated application and Kanwil surfaces. The public display may need embedding, but that requirement does not establish a need to allow arbitrary framing of authenticated workflows.

**Recommendation**
- Separate public TV rendering from authenticated application rendering.
- Use the default anti-framing behavior for authenticated views.
- Permit framing only for TV routes if an approved integration requirement exists.
- Verify the exact behavior in a deployed test project before changing the production web-app entrypoint.

No runtime change is included in this review.

### PTV-02 — Anonymous TV exposes operational location and capacity metadata

**Severity: High pending data-owner classification; not evidence of personal-data disclosure.**

`getPublicTvServicePoints()` returns a public service-point layer containing office relationships, names, location/address text, coordinates, daily capacity, booth count, maps links, service hours, and coordinate/reference status.

`getPublicTvMpasporQuota()` reads `OFFICE_REFERENCE` and returns office-level quota aggregates plus map markers containing office key, address, latitude/longitude, source URL, and quota index. The dashboard projection also publishes per-office M-Paspor and overall counts.

The public TV pages render some of these fields in their detail dialogs. Because the RPCs are anonymous, these values are available to anyone who can reach the Apps Script deployment, not only people physically viewing an office TV.

**Recommendation**
- Establish a signed-off publication matrix for each field and dataset.
- Until approval exists, publish only approved aggregate fields; keep daily capacity, booth counts, internal notes, exact reference addresses, source URLs, and office reference keys private.
- Treat verified public coordinates separately from operational capacity metadata.
- Add a publication status/approval record and tests before enabling additional fields.

No field has been removed in this PR because that would change the visible TV product and requires a data-owner decision.

### PTV-03 — No application-level anonymous caller throttling was identified

**Severity: Medium (availability and quota exhaustion risk).**

The public adapters perform server-side reads, including reads of canonical dashboards and `OFFICE_REFERENCE`. Dashboard and map cores do use the shared Apps Script script cache with a 10-second TTL (`READ_CACHE_TTL_SEC`); this reduces repeated sheet reads but is not caller throttling. `getPublicTvMpasporQuota()` still reads `OFFICE_REFERENCE` on each call. The TV page refreshes runtime data every 60 seconds and the mobile page refreshes its dashboard every 300 seconds. The reviewed paths do not implement an application-level per-caller rate limit, request budget, or abuse circuit breaker. Apps Script platform quotas are not an application-specific rate-limiting policy.

**Recommendation**
- Measure normal TV refresh frequency and concurrent display count first.
- Review the existing 10-second shared dashboard/map cache against the 60-second TV refresh cadence; consider caching the M-Paspor reference join and service-point snapshot with explicit invalidation and a safe stale-data policy.
- If request throttling is required, choose a design that can actually identify or partition callers. Do not treat a single global lock/counter as a robust per-client limiter.
- Consider a controlled gateway only if direct access to the Apps Script deployment can also be restricted; an edge limit is ineffective while the underlying anonymous Apps Script URL remains directly reachable.

No rate limiter or cache behavior was changed without workload evidence.

### PTV-04 — Public office-level aggregates reveal internal operational distribution

**Severity: Medium; publication decision required.**

The public dashboard, analytical running text, and Passport YoY adapters expose monthly totals, office-level totals/rankings, service categories, and year-over-year comparison values. These are aggregate values and the reviewed projections do not include identity-level transaction records, but they still reveal office-level workload distribution and service performance.

**Recommendation**
- Obtain explicit approval for public office-level ranking and historical comparisons.
- If only provincial totals are approved, aggregate at province level before the public adapter rather than hiding fields in the client.

## Required decisions before production certification

1. Data owner approves the public field matrix for service-point metadata, M-Paspor quota, office-level rankings, and YoY values.
2. Security owner decides whether public TV must be embeddable and defines the exact allowed origins/routes.
3. Operations owner defines expected refresh rate, number of concurrent TV clients, cache freshness, and availability objective.
4. Runtime UAT verifies the deployed anonymous surface and confirms that authenticated application views cannot be framed by untrusted origins.
5. A separate production release gate reviews any resulting runtime changes.

## Regression protection added in this branch

`gas/public-tv-exposure-boundary.test.js` locks:
- the exact 11-function anonymous RPC manifest;
- the anonymous deployment and execution identity;
- the two TV route exemptions and protected default/Kanwil route guards;
- the global `ALLOWALL` framing behavior as a tracked, review-required setting;
- TV page RPC calls being classified as `public_read_only`;
- the public adapter source files remaining free of direct mutation API calls.

The test is a drift detector. Passing it does not approve the currently exposed operational fields, prove runtime safety, or provide rate limiting.

## Change boundary

This review changes tests and documentation only. It does not modify `main`, Apps Script runtime behavior, Script Properties, ACLs, deployment configuration, canonical datasets, historical baselines, or Gate 9.1. No production deployment is authorized or performed.
