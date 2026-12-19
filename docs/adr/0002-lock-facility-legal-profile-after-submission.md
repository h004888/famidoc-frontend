# Lock Facility Legal Profile After Submission and Activation

`FacilityLegalView` and `PUT /api/v1/facilities/me/legal-profile` lock direct editing of the initial Legal Profile form once `onboardingStatus` reaches `LEGAL_SUBMITTED` or `ACTIVE`.

- **When `LEGAL_SUBMITTED`**: All fields and documents are locked while Admins review an immutable snapshot under Decree 96/2023/NĐ-CP.
- **When `ACTIVE`**: The page switches from disabled inputs to a 3-tier governance layout:
  1. **Immediate self-service** (`PATCH /api/v1/facilities/me/basic-profile` + avatar upload): `avatarUrl`, `hotline`, `contactEmail`.
  2. **Admin-reviewed revisions** (`POST /api/v1/facilities/me/profile-revisions`): `facilityName`, `representativeName`, `licenseNumber`, `licenseIssuer`, `licenseDate`, address fields, B2B bank account, and replacement scan files.
  3. **Immutable contract identity**: `taxCode` (MST) cannot be changed via self-service or revisions once `ACTIVE` (changing MST requires terminating the existing contract and onboarding the new legal entity).

## Consequences

- Facilities cannot call `PUT /api/v1/facilities/me/legal-profile` or `DELETE /api/v1/facilities/me/legal-documents/:documentId` in `LEGAL_SUBMITTED` or `ACTIVE`.
- `SubmitFacilityRevisionDto` omits both `hotline` (edited immediately) and `taxCode` (immutable after activation).
