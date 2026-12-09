# Auto-Send B2B Staffing Contract on Legal Profile Approval

Approving a **Partner Facility**'s **Legal Profile** (`verifyFacilityLegal`) previously only updated `verificationStatus` to `ACTIVE`, while the Admin UI displayed `"Đang hoạt động chính thức"` even before any **B2B Staffing Contract** was signed. We decided to: (1) distinguish Admin UI labels so `ACTIVE` legal status without an active **B2B Staffing Contract** displays `"Đã duyệt pháp lý · Chờ ký B2B"` instead of `"Đang hoạt động chính thức"`, and (2) automatically create and send a default **B2B Staffing Contract** (`PENDING_FACILITY_SIGNATURE`, 12-month term in UTC+7, platform default revenue split) immediately after legal approval.

## Considered Options

- **Require manual B2B contract creation after legal approval**: Keeps `DoctorsModule` decoupled from `ContractsModule`, but forces Admins to perform an extra manual step and leaves newly approved facilities idle until an Admin creates the contract.
- **Roll back legal approval if Documenso fails during auto-creation**: Ensures atomic approval + contract creation, but blocks legal verification whenever the external e-signature service has transient downtime. Rejected in favor of preserving legal approval and surfacing `autoB2bContractWarning` for manual retry.

## Consequences

- `DoctorsModule` imports `ContractsModule` (which exports `CONTRACTS_SERVICE_TOKEN`); `ContractsModule` must not import `DoctorsModule` to avoid a circular dependency.
- Existing facilities that already have an active or in-progress **B2B Staffing Contract** ignore `ConflictException` idempotently during legal approval.
