# Jobs & Stage Templates — Frontend Integration Spec

This document describes the new `stageChoice` flow for job creation and update,
plus the `GET /stage-templates` endpoint that backs it. It is the canonical
reference for any frontend that talks to `agentpro-api` job endpoints.

## Background

Different job types follow different recruitment pipelines:

| Job type | Pipeline |
| --- | --- |
| Overseas deployment | `screening → medical → interview → visa → offer → placed` |
| Domestic hospitality | `screening → interview → offer → placed` |
| Office role | `screening → test → interview → offer → placed` |
| Custom | whatever the user defines |

Rather than hardcoding one pipeline, the API now exposes **named templates**
via `GET /stage-templates`, and `CreateJobDto` / `UpdateJobDto` accept a
`stageChoice` field that selects one of them.

## Authentication

All endpoints below require a JWT in the `Authorization` header:

```
Authorization: Bearer <jwt>
```

The JWT must contain a `companyId` claim (already standard for this app).

## 1. List available stage templates

```
GET /stage-templates
Authorization: Bearer <jwt>
```

**Response 200:**

```json
{
  "templates": [
    {
      "key": "overseas",
      "name": "Overseas Deployment",
      "description": "Full overseas pipeline including medical checks and visa processing.",
      "stages": ["screening", "medical", "interview", "visa", "offer", "placed"],
      "isDefault": false,
      "isCustom": false,
      "sortOrder": 10
    },
    {
      "key": "domestic",
      "name": "Domestic Hiring",
      "description": "Standard local pipeline covering screening, interview, offer and placement.",
      "stages": ["screening", "interview", "offer", "placed"],
      "isDefault": true,
      "isCustom": false,
      "sortOrder": 20
    },
    {
      "key": "office",
      "name": "Office Role",
      "description": "Office pipeline with an additional skills test before the interview.",
      "stages": ["screening", "test", "interview", "offer", "placed"],
      "isDefault": false,
      "isCustom": false,
      "sortOrder": 30
    },
    {
      "key": "custom",
      "name": "Custom Pipeline",
      "description": "Define your own stages for this job. Use this when none of the defaults fit.",
      "stages": [],
      "isDefault": false,
      "isCustom": true,
      "sortOrder": 40
    }
  ]
}
```

Exactly one template will have `isDefault: true`. Exactly one will have
`isCustom: true`.

**Errors:** standard NestJS envelope:

```json
{ "statusCode": 401, "message": "Unauthorized" }
```

## 2. Create a job

```
POST /jobs
Authorization: Bearer <jwt>
Content-Type: application/json
```

### New fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `stageChoice` | `'default' \| 'overseas' \| 'domestic' \| 'office' \| 'custom'` | optional | Selects the recruitment pipeline. |
| `stages` | `string[]` | conditional | Required when `stageChoice === 'custom'`. Otherwise optional — see precedence below. |

### `stageChoice` precedence

The resolved `stages` array stored on the job is determined by this matrix:

| `stageChoice` | `stages` supplied? | Result |
| --- | --- | --- |
| omitted / `'default'` | ignored | The template flagged `isDefault: true` is used. Any supplied `stages` is ignored — the whole point of `'default'` is consistency. |
| `'overseas'` / `'domestic'` / `'office'` | no | The named template's `stages` array is used. |
| `'overseas'` / `'domestic'` / `'office'` | yes (non-empty) | The supplied `stages` **override** the template's array. Use this for "near-default with one tweak". |
| `'custom'` | **required** | The supplied `stages` are used (normalized: trimmed, de-duplicated, empties dropped). |

### Worked examples

**Use the system default** — backwards compatible, no UI change required:

```json
POST /jobs
{
  "title": "Hotel Housekeeper",
  "location": "Nairobi",
  "fixedSalary": 25000
}
```

The created job will have `stages: ['screening', 'interview', 'offer', 'placed']`.

**Use the overseas pipeline explicitly:**

```json
POST /jobs
{
  "title": "Domestic Worker — Saudi Arabia",
  "location": "Riyadh",
  "fixedSalary": 1200,
  "currency": "SAR",
  "stageChoice": "overseas"
}
```

**Use the office pipeline with one tweak** (replace `'test'` with `'aptitude'`):

```json
POST /jobs
{
  "title": "Junior Accountant",
  "location": "Nairobi",
  "fixedSalary": 60000,
  "stageChoice": "office",
  "stages": ["screening", "aptitude", "interview", "offer", "placed"]
}
```

**Define a fully custom pipeline:**

```json
POST /jobs
{
  "title": "Sales Lead",
  "location": "Mombasa",
  "fixedSalary": 80000,
  "stageChoice": "custom",
  "stages": ["sourcing", "phone_screen", "panel", "offer", "placed"]
}
```

### Errors

| Code | When | Body |
| --- | --- | --- |
| 400 | `stageChoice` is not one of the allowed values | `{ "statusCode": 400, "message": ["stageChoice must be one of: 'default', 'overseas', 'domestic', 'office', 'custom'"], "error": "Bad Request" }` |
| 400 | `stageChoice: 'custom'` with no / empty `stages` | `{ "statusCode": 400, "message": "When stageChoice is 'custom', at least one non-empty stage must be supplied in 'stages'" }` |
| 400 | `stageChoice` is an unknown template key | `{ "statusCode": 404, "message": "Stage template 'foo' not found" }` |

### Response

The created job is returned in full, including the resolved `stages` array:

```json
{
  "_id": "...",
  "title": "Sales Lead",
  "stages": ["sourcing", "phone_screen", "panel", "offer", "placed"],
  ...
}
```

## 3. Update a job's stages

```
PATCH /jobs/:id
Authorization: Bearer <jwt>
Content-Type: application/json
```

The same `stageChoice` / `stages` fields are accepted, with the same precedence
rules as creation.

**Short-circuit:** if neither `stageChoice` nor `stages` is sent, the job's
existing `stages` array is left untouched.

**Replace the pipeline on an existing job:**

```json
PATCH /jobs/abc123
{ "stageChoice": "overseas" }
```

The job's `stages` becomes the overseas template. Any candidates assigned to
this job keep their existing `currentStage` — but if you change the pipeline
mid-flight, those candidates may end up sitting at a stage that no longer
exists. Recommended: only change stages before any assignments exist, or use
a custom `stages` array that keeps the existing stages as a subset.

## 4. Reading the resolved stages back

`GET /jobs/:id` (and `GET /jobs`) return the resolved `stages` array on each
job. The frontend should treat this value as the source of truth for what
the actual recruitment pipeline is — it may differ from what the user
originally picked if a template was edited after job creation.

## 5. UI flow recommendations

### A. Recommended: modal-driven picker

1. When the user opens the job-creation form, fetch `GET /stage-templates`
   once and cache it for the session.
2. Render a radio group of the non-custom templates, with `name` as the
   label and `description` as helper text. Highlight whichever has
   `isDefault: true` with a "Recommended" badge.
3. Add a final radio: "Custom pipeline" — when selected, reveal an editable
   list of stages (text input + add/remove buttons).
4. On submit:
   - If the user picked a named template and didn't tweak it, send only
     `{ stageChoice: '<key>' }`.
   - If they tweaked, send `{ stageChoice: '<key>', stages: [...] }`.
   - If they picked Custom, send `{ stageChoice: 'custom', stages: [...] }`.

### B. No-frontend-change fallback

If the frontend hasn't been updated yet, omit `stageChoice` and `stages`
entirely. The job will get the system default pipeline (currently
`'domestic'`). This is **backward compatible** — every existing client
keeps working.

## 6. Things this spec does NOT cover

- Per-company template customization. Templates are global for now.
- Stage transitions (e.g. "must pass medical before interview"). That's a
  state-machine feature, separate from template selection.
- Renaming or hiding built-in templates from the picker.
- Swagger / OpenAPI generation. The API is currently documented only via
  this file.
