# Proposed clinic workspace — not implemented

This document records the proposed next product direction. It is separate from the existing visual simulation MVP. No American Dental Association endorsement, adoption or certification is claimed.

## Proposed demonstration

A fictional patient with missing tooth 46 returns for a consultation. A clinician reviews the chart and entered findings, selects options to discuss, compares visual previews and an editable estimate, records the agreed plan, then hands the same plan version to reception for scheduling. The software should assist communication and keep clinician decisions explicit.

## Work remaining

| Area | Existing foundation | Proposed addition |
| --- | --- | --- |
| Patient record | Local exported photo cases and scan-bound plans | Durable patient records and case history |
| Options | Bounded demonstration filters and manual visual previews | Clinician-reviewed comparison with recorded rationale |
| Acceptance | Clinician review flag and printed summary | Versioned patient acceptance and consent workflow |
| Reception | Exported report/estimate | Accepted-plan handoff, appointments and follow-up |
| Multiple staff | Single-browser workflow | Authentication, clinic roles and controlled concurrent access |
| Offline work | Standalone photo file and manual exports | Durable offline records, conflict handling and tested synchronization |
| Operations | Private demonstration hosting | Deployment configuration, backups, restore tests and access/audit controls appropriate to the intended use |
| Clinical validation | Geometry and software tests | Dentist review, case-based usability evaluation and defined clinical limits |

## Evidence to collect before wider use

Run a bounded pilot alongside an existing practice workflow. Measure whether clinicians can complete a case, explain options and produce a correct estimate/report; record failures, time spent and whether staff choose to use it again. Verify on the actual phones and computers, including low connectivity, restart/reopen, export recovery and supported 3D rendering. Evaluate any future patient-data service and intended claims before expanding deployment.

This is a proposed scope, not a delivery commitment, validated treatment engine or replacement for existing practice software.
