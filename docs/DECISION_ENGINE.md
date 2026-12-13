# JobPilot AI --- Decision Engine

**Version:** 2.0 (SaaS 3-Layer Validation)  
**Status:** Active  
**Related documents:** `MVP.md`, `AGENT_WORKFLOW.md`, `AGENT_DESIGN.md`

## 1. Purpose

The Decision Engine decides whether a discovered job is genuine, satisfies the user's configured search criteria and profile eligibility, and computes a deterministic CV & profile match score (`0–100%`).

Use fixed backend rules for important decisions. LLMs may assist with CV fact extraction and drafting, but never override eligibility gates or approve unsupported claims.

## 2. Decision flow

```text
New Live Job (Verified External http(s) URL & Active)
   ↓
Step 1: Search Criteria Gate (Target Roles, Location / Remote-vs-Onsite Mode, Freshness Window, Excluded Companies)
   ├── Fail → Reject with specific Search Criteria reason
   └── Pass
         ↓
Step 2: Profile Eligibility Gate (Experience Level / Years, Work Auth / Sponsorship)
         ├── Fail → Reject with specific Profile reason
         └── Pass
               ↓
Step 3: CV & Profile Match Score (Skills 40%, Role 25%, Experience 15%, Location 10%, Education 10%)
               ↓
         Meets Minimum Score Threshold?
               ├── No → Filtered out from Validated view (kept inspectable when filter disabled)
               └── Yes → Listed as Validated Match with Verified External Apply Link ↗
```

## 3. Eligibility checks

Check these before surfacing a job as a validated match:

-   Is the job URL a valid, non-placeholder external `http(s)://` link?
-   Is the role within the user's configured `target_roles`?
-   Is the location or work mode (`All`, `Remote Only`, or `On-site`) acceptable?
-   Is the posting within the configured date freshness window (`1`, `3`, `7`, or `30` days)?
-   Is the company excluded by `excluded_companies`?
-   Is the required experience level compatible with the candidate's confirmed experience and `experience_levels` (`fresher`, `junior`, `mid`, `senior`)?
-   Are work authorization and sponsorship requirements compatible?

Each check returns:

-   `PASS`
-   `FAIL`
-   `UNKNOWN`

A failed required check rejects the job (`eligibility_passed = False`). Unsearchable query parameters (such as unstandardized salary expectations across international boards or unverifiable hybrid split policies) are intentionally excluded from primary search filters so UI controls map 1:1 to live job search APIs.

## 4. Weighted match score

The deterministic scoring weights implemented in `backend/app/services/matching_engine.py`:

| Factor | Weight |
|---|---|
| **Skills match** | **40%** |
| **Role and responsibility match** | **25%** |
| **Experience fit** | **15%** |
| **Location and work mode** | **10%** |
| **Education fit** | **10%** |
| **Total** | **100%** |

Salary, when optionally disclosed by an employer, is displayed informatively on job cards without penalizing the ~70%+ of listings that omit compensation.

The score measures CV-to-job alignment. It does not predict hiring outcomes.

## 5. Match outcomes

Initial configurable thresholds:

-   **80--100:** Strong match.
-   **65--79:** Possible match; review or prepare according to settings.
-   **Below 65:** Do not prepare an automatic application.

These are starting values, not proven hiring benchmarks. Test them
against real job listings and adjust them.

## 6. Auto-apply approval rules

A job can be submitted automatically only if all checks pass:

1.  Auto-apply is enabled by the user.
2.  The source and submission method permit automation.
3.  Eligibility checks pass.
4.  The match score meets the configured threshold.
5.  The job has not already been applied to.
6.  All mandatory answers come from verified candidate facts.
7.  Application limits allow another submission.
8.  No CAPTCHA, MFA, or access restriction blocks the process.

If any condition fails, do not submit.

## 7. Decision results

  Result                      Action
  --------------------------- -----------------------------------------------
  `REJECTED`                  Job fails a required eligibility check.
  `LOW_MATCH`                 Score is below the configured threshold.
  `NEEDS_REVIEW`              Important information is unknown.
  `READY`                     Job and application materials pass checks.
  `BLOCKED`                   Automation is not permitted or is restricted.
  `APPROVED_FOR_SUBMISSION`   All policy checks pass.

## 8. Important rules

-   Never let the LLM make the final submission decision.
-   Never invent candidate facts to improve a score.
-   Keep the reason for every decision.
-   Do not treat missing job data as a positive match.
-   Recheck eligibility and permissions immediately before submission.

------------------------------------------------------------------------

## Review

-   [ ] Eligibility checks are suitable.
-   [ ] Match-score weights are reasonable starting values.
-   [ ] Auto-apply rules are clear.

After approval, prepare `ARCHITECTURE.md`.
