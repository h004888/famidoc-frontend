# Lock Facility Legal Profile After Submission and Activation

`FacilityLegalView` and `PUT /api/v1/facilities/me/legal-profile` lock all three sections of a **Partner Facility**'s **Legal Profile** (operating license & tax details, B2B settlement bank account, and scanned documents) once `onboardingStatus` reaches `LEGAL_SUBMITTED` or `ACTIVE`. We decided to keep the entire profile locked in both states—allowing self-service edits only in `PENDING_LEGAL` and `REJECTED`—so Admins review an immutable snapshot during verification and approved legal/payout records cannot be altered unilaterally after activation under Decree 96/2023/NĐ-CP. When `ACTIVE`, the UI displays a verification badge and lock-reason banner directing facilities to contact an Admin for any post-approval changes.

## Considered Options

- **Unlock B2B bank account and contact fields after `ACTIVE`**: Allow facilities to edit hotline, address, or payout bank account while keeping license fields locked. Rejected to prevent unauthorized payout-account changes and keep all legal/settlement changes gated by Admin review.

## Consequences

- Facilities cannot self-edit any field on `/facility/legal-profile` after submitting (`LEGAL_SUBMITTED`) or approval (`ACTIVE`); post-approval updates require Admin intervention.
- Admin-provisioned identity fields (`facilityName` and `address`, when already populated during account creation) remain read-only on `/facility/legal-profile` and are preserved by the Backend even while `onboardingStatus` is `PENDING_LEGAL` or `REJECTED`.
- Any missing optional/legacy fields on pre-seeded `ACTIVE` facility records remain read-only on `/facility/legal-profile` until an Admin updates them or transitions the facility out of `ACTIVE`.
