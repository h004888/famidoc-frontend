# Place Force Majeure Doctor Replacement in Doctor Management and Contract Detail

`FacilityDoctorIncidentsPanel` implements **Force Majeure Replacement** (Clause 5.2.a of a **Four-Party Family Contract**) and was previously mounted at the bottom of `/facility/contracts` (`FacilityUnifiedContractsView`). Because `/facility/contracts` lists both **B2B Staffing Contracts** and **Four-Party Family Contracts**, facilities that only had a **B2B Staffing Contract** saw an out-of-context doctor-replacement workflow below their contract table. We removed the panel from `/facility/contracts` and kept it in two contextually accurate places: inside individual **Four-Party Family Contract** details (`/facility/coordination/[id]`) for single-contract action, and on **Doctor Management** (`/facility/doctors`, `FacilityStaffView`) for facility-wide SLA tracking when a doctor incident affects multiple active contracts.

## Considered Options

- **Keep only inside `/facility/coordination/[id]`**: Avoids any facility-wide panel, but forces coordinators to open each affected **Four-Party Family Contract** one by one when a doctor has an incident across multiple households.
- **Move facility-wide panel to `/facility/schedules`**: Fits schedule coordination, but **Force Majeure Replacement** reassigns the contract-level primary doctor rather than a single appointment slot, so `/facility/doctors` matches the doctor-centric trigger.

## Consequences

- `/facility/contracts` remains a pure contract list/filter view for both **B2B Staffing Contracts** and **Four-Party Family Contracts**.
- Facility-wide doctor continuity incidents and SLA countdowns are managed on `/facility/doctors`, while contract-specific incidents remain accessible inside `/facility/coordination/[id]`.
