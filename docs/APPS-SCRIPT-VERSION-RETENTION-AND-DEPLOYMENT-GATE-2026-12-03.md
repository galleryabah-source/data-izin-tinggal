# Apps Script Version Retention and Deployment Gate

**Updated:** 2026-12-03  
**Status:** ACTION REQUIRED — Apps Script project reached the 200-version limit.  
**Canonical production deployment:** `AKfycbzwhcpZWp8LhyidPFsvqwBQ6ZrgXjEB60NkyNmaQYsiewsvm9uZ_pwPdrG5xZINF2NK`

## 1. Verified state

- Latest confirmed production version: **332**.
- Deployment run: https://github.com/galleryabah-source/data-izin-tinggal/actions/runs/47074852283
- Deployment run result: SUCCESS.
- A later test-only commit completed source validation and `clasp push`, but immutable version creation failed with: `Cannot create more versions: Script has reached the limit of 200 versions.`
- Failed run: https://github.com/galleryabah-source/data-izin-tinggal/actions/runs/47075072115
- The failed run did not create a new immutable version or update the canonical deployment. Version 332 remains the last confirmed active release.

## 2. New deployment workflow protections

The deployment workflow now:
- runs validation for Apps Script source and deployment-workflow changes;
- skips production version creation for documentation-only, package-only, and Node-only test-shim changes;
- detects deployable source changes separately from general repository changes;
- checks retained Apps Script version capacity before `clasp push`;
- fails closed if version output cannot be parsed or the 200-version limit has been reached.

The workflow does not automatically delete versions.

## 3. Safe version-retention policy

Before deleting any version, the owner/reviewer must:

1. Enumerate every Apps Script deployment and identify the immutable version each deployment references.
2. Preserve the active canonical production version.
3. Preserve versions required by any other active deployment or approved rollback candidate.
4. Preserve the latest certified production rollback points and versions whose evidence is still required by an active audit/incident.
5. Match candidate versions to Git commit SHA and GitHub deployment-evidence artifacts.
6. Approve a written deletion list before removing any version.
7. Delete only versions confirmed to be unreferenced and no longer required.
8. Re-run the deployment workflow and verify the new immutable version, deployment ID, commit SHA, and evidence artifact.

Never bulk-delete versions by age alone. Never delete the active production version or a version still referenced by an active deployment.

## 4. Recovery procedure

After owner-approved retention cleanup:
- confirm the remaining version count is below 200;
- rerun the deployment workflow from a reviewed source commit;
- verify validation and RPC security checks;
- verify Apps Script source push;
- verify immutable version creation;
- verify canonical deployment update;
- download/review the deployment evidence artifact;
- run production runtime smoke and browser UAT before declaring the release production-certified.

## 5. Important distinction

A successful `clasp push` updates the Apps Script project source, but it does not change the active web-app deployment by itself. The canonical deployment changes only after an immutable version is created and the deployment update succeeds.

A failed version creation or deployment must therefore be recorded as:
- source push: SUCCESS or FAILED;
- immutable version: FAILED or NOT CREATED;
- canonical deployment: UNCHANGED;
- production certification: NOT PASSED.

No version pruning or production access-policy change is authorized by this document. Owner approval is required for deletion of historical versions.
