# `@voxelspy/cli`

A headless Node command-line tool for the same bounded geometry comparison
and inspection `@voxelspy/analysis` and `@voxelspy/importers` provide to the
browser tool -- built so a CI pipeline (or any script) can gate on geometry
without a browser. It reads local files, writes text or JSON to stdout, and
makes no network requests and sends no telemetry.

This is `apps/cli`, a private, unpublished workspace package with a `voxelspy`
bin entry, matching the conventions of `apps/web` and the `packages/*`
libraries it depends on (`workspace:^`).

## Design principle: never overclaim

Every method this CLI calls (`analyzeModelPair`'s `surface-distance`,
`checkClearance`) is documented by `@voxelspy/analysis` as **approximate**:
distances are sampled at each triangle's vertices and centroid, not measured
everywhere on the surface. A passing exit code is not proof of anything
stronger than that sampling supports. Concretely:

- Every `compare` and `clearance` run -- **passing or failing** -- prints the
  sample-spacing bound (`uncertainty.parameters.maxSampleSpacingMillimetres`):
  the farthest any point on an analyzed triangle could be from the nearest
  sample. When that bound exceeds the requested tolerance/clearance, the run
  also prints an explicit `UNDERSAMPLED` line -- a feature confined to one
  coarse triangle's interior could have been missed entirely, with no defect
  in the tolerance value itself.
- `clearance`'s exact evidence (`interference.trianglePairs`, confirmed by a
  true triangle-triangle intersection test) is always reported and labeled
  separately from the sampled `minimumDistanceMillimetres` -- an
  `"interfering"` state driven by a detected pair is real; a `"clear"` state
  is a sampled result bounded by the spacing above, never a geometric
  guarantee.
- An indeterminate or resource-limited outcome is never silently treated as
  a pass. It gets its own exit code (`2`), distinct from both `0` and `1`,
  unless the caller explicitly opts into stricter gating with
  `--fail-on-indeterminate`.
- Import failures, resource-limit refusals, and indeterminate analysis
  outcomes always print their real code and message (or reasons), never a
  generic "something went wrong."

## Commands

Run `voxelspy <command> --help` for the full, current option list; this
section documents the policy semantics behind each option, which is easy to
get wrong from `--help` text alone.

### `voxelspy compare <baseline> <candidate>`

Runs `analyzeModelPair` with the `surface-distance` method (1.0.0) and
reports ranked changed regions -- the same method and semantics the browser
tool's comparison view uses.

**Source-frame options** (STL/OBJ never declare unit/axis, so one of each is
required for import to succeed): `--baseline-unit`, `--baseline-axis`,
`--candidate-unit`, `--candidate-axis`. Values: unit is one of
`micrometre|millimetre|centimetre|metre|inch|foot`; axis is one of
`right-handed-z-up|right-handed-y-up`. These are passed to `importModel` as
`userUnit`/`userAxis` (an explicit caller correction, not an embedded
declaration).

**Method options:** `--tolerance <mm>` (required; `surface-distance`'s
distance tolerance) and `--max-regions <n>` (caps ranked regions returned,
&le; 2048; the true detected count is always reported regardless).

**Resource options:** `--max-work-units`/`--max-memory-bytes` map to
`AnalysisRequest.executionBudget`; `--max-input-bytes`/`--max-triangles`
(applied to both files) lower -- never raise -- `@voxelspy/importers`'
`IMPORTER_SAFETY_LIMITS`. Oversized regular files are refused before reading
their contents; reads remain bounded if a file grows while being read.

**Policy options** (a completed run with none of these specified always
exits `0` -- it is informational only):

| Option                    | Fails when                                                                                                                                      |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `--max-deviation <mm>`    | the true maximum distance (`surface.maximum-distance`, across _all_ detected regions, independent of `--max-regions` truncation) exceeds `<mm>` |
| `--fail-on-regions <n>`   | the true detected changed-region count exceeds `<n>` (pass `0` to fail on any change)                                                           |
| `--require-watertight`    | either baseline or candidate is not closed (has boundary or non-manifold edges)                                                                 |
| `--fail-on-indeterminate` | the analysis outcome is `indeterminate` (default: indeterminate exits `2`, not `0` or `1`)                                                      |

Both baseline and candidate are placed at identity in the comparison frame
(no alignment/pre-placement option is exposed yet -- see "Known limitations").

**`--figure <path>`** writes a deterministic SVG comparison figure -- see
"Comparison figure (`compare --figure`)" under "Automation output" below.

### `voxelspy inspect <model>`

Runs `inspectModel` -- topology findings, a watertightness verdict, a
per-mesh breakdown, and the same bounded geometry summary the browser's
Inspect view shows. This is a single-model report; it never compares two
files.

**Source-frame options:** `--unit`, `--axis` (same values as `compare`).

**Resource options:** `--max-input-bytes`/`--max-triangles` (import);
`--max-topology-examples` (0-50) / `--max-mesh-breakdown-entries` (0-2000)
bound the size of the returned report, not what is detected -- `count`
fields are always the true total.

**Policy options** (none specified &rarr; always exits `0`):

| Option                    | Fails when                                                                                                     |
| ------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `--require-watertight`    | `watertightness.state !== "closed"`                                                                            |
| `--fail-on-degenerate`    | at least one degenerate (zero/non-finite-area) triangle is present                                             |
| `--fail-on-non-manifold`  | at least one non-manifold edge is present                                                                      |
| `--fail-on-indeterminate` | inspection hit its own resource-limit ceiling (an internal `InspectionResourceLimitError`; default: exits `2`) |

`inspectModel`'s own findings are exact (not sampled) -- it reports on the
tessellated mesh's actual topology, so there is no sample-spacing bound to
print here, unlike `compare`/`clearance`.

### `voxelspy clearance <first> <second>`

Runs `checkClearance` -- collision regions, the sampled minimum
surface-to-surface distance, regions below a desired clearance, and _exact_
intersecting-triangle-pair interference evidence, between two independently
placed parts.

**Source-frame options:** `--first-unit`, `--first-axis`, `--second-unit`,
`--second-axis`.

**Method options:** `--clearance <mm>` (required; the desired minimum
clearance), `--max-tight-regions` (&le; 2048), `--max-interfering-pairs`
(&le; 2048).

**Resource options:** `--max-work-units`/`--max-memory-bytes`
(`CheckClearanceOptions.executionBudget`); `--max-input-bytes`/`--max-triangles`
(import, applied to both files).

**Policy: unlike `compare`/`inspect`, checking fit is this command's entire
purpose, not an opt-in extra.** By default, a completed check exits `0` only
when `state === "clear"`; `"tight"` or `"interfering"` exit `1`.
`--allow-tight` relaxes this so only `"interfering"` exits `1`.
`--fail-on-indeterminate` promotes an indeterminate outcome from exit `2` to
exit `1` (default: `2`).

For a conservative surface-distance gate, opt in with
`--require-clearance-bound`. The CLI subtracts the reported maximum sample
spacing from the sampled minimum distance and clamps the result to zero.
For a completed result with no observed violation, it requires that computed
lower estimate to **exceed** the desired clearance. If the estimate is
unavailable or too small, the process exits `2` for insufficient evidence,
or `1` with `--fail-on-indeterminate`. Tight samples and detected triangle
intersections still fail with exit `1`. This flag conflicts with
`--allow-tight` and leaves the engine's result unchanged.

The reasoning applies to the represented triangle meshes in exact arithmetic.
Distance to the opposite surface can increase by at most the distance moved
to a sample. The returned estimate uses floating-point inputs and provides
no CAD error bound or solid-containment check. JSON includes a `boundPolicy`
field when this flag is used. Text, Markdown and SARIF also report an
insufficient-evidence outcome. See the [synthetic geometry qualification
guide](../../docs/qualification/geometry.md) for the oracle and a reproduced
sampling miss.

Both parts default to identity in the shared comparison frame.
`--first-transform` and `--second-transform` accept 16 comma-separated
column-major matrix entries, validated as proper rigid transforms (rotation
and translation only; scaling, shear and reflection are refused). Translation
is in canonical millimetres after source normalization. These placements are
explicit caller decisions, not estimated alignment. JSON, text, SARIF and
Markdown retain the actual placements.

### Measurements, sections and printability evidence

`voxelspy measure <model> --kind <kind>` supports these queries:

- `bounding-extent`: exact placed vertex bounds and dimensions.
- `point-to-point --first x,y,z --second x,y,z`: distance and delta between
  arbitrary supplied coordinates; surface membership is not verified.
- `point-to-surface --point x,y,z`: closest point and distance on the mesh.
- `snap-point --point x,y,z`, or `snap-point --ray-origin x,y,z
--ray-direction x,y,z`: closest surface point or nearest ray intersection.
  `--snap-tolerance <mm>` controls vertex/edge/face classification (0–1000).
  A ray miss is a completed evidence result, not a failed policy.

`voxelspy section <model> --point x,y,z --normal x,y,z` intersects a plane
with the tessellated mesh. Its nonzero normal is normalized by the engine.
Results contain open/closed polylines, exact polyline perimeter and closed-loop
area. Area sign does not identify holes or solid regions. `--max-loops`
(1–2000) and `--max-loop-points` (1–200000 shared points) bound returned
geometry while retaining detected counts and per-loop metrics.

`voxelspy printability <model>` reports directional wall-thickness probes,
overhangs, connected islands, scale observations and optional build-volume
fit. It **never certifies that a model will print**. It always includes the
engine disclaimer; completed evidence exits `0` even when findings are
present or the build volume does not fit. Options are:

- `--thin-threshold <mm>` (0–100000), `--max-sample-triangles <n>`
  (1–200000), `--max-findings <n>` (1–2048).
- `--build-direction x,y,z` (nonzero), `--overhang-angle <degrees>`
  (0–90 from vertical), `--max-overhang-regions <n>` (1–2048).
- `--max-components <n>` (1–2048).
- `--build-volume x,y,z`: positive dimensions in millimetres. Only six
  permutations of the axis-aligned dimensions are checked, not arbitrary
  rotations.

Wall thickness is a sampled inward directional probe, not the true minimum
thickness. Unsampled triangles have no coverage; missed probes and sample
spacing remain explicit in output.

These three commands share `--unit`, `--axis`, `--max-input-bytes`,
`--max-triangles`, `--max-work-units`, `--max-memory-bytes`, `--json` and
`--fail-on-indeterminate`. STL/OBJ require explicit source unit and axis.
All query coordinates are canonical millimetres in right-handed Z-up with
identity placement, after audited source-frame normalization. Queries and
numeric tuples reject missing, non-finite and inapplicable values; for tuples
starting with a minus sign use `--point=-1,0,0` (similarly for transforms).

Their deterministic JSON envelopes have `outputVersion: 1`, `command`,
`model: { path, sourceName, provenance, warnings }`, `request` (query or plane
and engine options including placement), and the engine `result` unchanged.
Engine resource/numeric-range refusals carry `error: { code, message }` and
exit `2`, or `1` with `--fail-on-indeterminate`; invalid input exits `3`.
Import refusals retain the existing stderr/exit behavior. Text output includes
source normalization, request and the complete bounded engine evidence.
These commands currently emit text or JSON; SARIF/Markdown are available on
compare, inspect and clearance only.

```sh
voxelspy measure part.stl --unit millimetre --axis right-handed-z-up \
  --kind point-to-surface --point=5,5,13 --json
voxelspy section part.stl --unit millimetre --axis right-handed-z-up \
  --point=0,0,5 --normal=0,0,1 --json
voxelspy printability part.stl --unit millimetre --axis right-handed-z-up \
  --build-volume=200,200,200 --max-sample-triangles 1000 --json
```

## Exit codes

Every command returns exactly one of four stable codes, in this priority
order (a usage problem is caught before any engine runs; an indeterminate
result is reported before policy evaluation, since a policy cannot be
honestly evaluated against a result the engine did not produce):

| Code | Name                        | Meaning                                                                                                                                                                                                                                                                                                                                                        |
| ---- | --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `0`  | policy passed               | The engine produced a complete result and every policy option the caller specified was satisfied. A run with no policy options specified always exits `0` when the engine completes -- there was nothing to gate on.                                                                                                                                           |
| `1`  | policy failed               | The engine produced a complete result and at least one specified policy option was violated. Also used for an indeterminate outcome when `--fail-on-indeterminate` was passed.                                                                                                                                                                                 |
| `2`  | indeterminate / fail-closed | The engine could not produce a decidable result: `state: "indeterminate"` from `analyzeModelPair`/`checkClearance`, an `InspectionResourceLimitError`, a `WorkBudgetExceeded`, an import rejected with `code: "resource-limit"`, or insufficient sampled evidence with `--require-clearance-bound`. Nothing was proven either way -- never conflated with `0`. |
| `3`  | usage or input error        | The command line, an option value, or the input file was invalid before geometry analysis could meaningfully run: missing/unreadable files, an unrecognized extension, a bad option value, or an import rejected with `code: "invalid-input" \| "unsupported-input" \| "unsafe-archive" \| "needs-input"`.                                                     |

The full rationale (including why import's `resource-limit` code lands in
bucket `2` rather than `3`, and why `resource-limit` is distinguished from
every other import failure code) is documented in `src/exit-codes.ts`.

## Output

**Text (default).** Human-readable summary: the effective method, key
metrics, the sample-spacing bound and any `UNDERSAMPLED` line (`compare`,
`clearance`), topology findings (`inspect`), warnings, and a `Policy checks:`
section naming each specified option, its pass/fail state, and the concrete
observed value it was checked against -- so a failing (or passing) run is
never a bare exit code with no explanation.

**`--json` (compare, inspect and clearance).** Emits one JSON object to stdout instead of the text summary
(warnings/errors from import still go to stderr as text). The object always
has a `command` field and carries the underlying library result verbatim
under `result` (or, for `inspect`'s resource-limit path, an `error` field),
plus the resolved input file paths/source names:

```jsonc
// compare --json
{ "command": "compare", "baseline": { "path", "sourceName" }, "candidate": { "path", "sourceName" }, "result": AnalysisResult }
// inspect --json
{ "command": "inspect", "model": { "path", "sourceName" }, "result": InspectionResult }
// clearance --json
{ "command": "clearance", "first": { "path", "sourceName" }, "second": { "path", "sourceName" }, "result": ClearanceCheckResult }
```

`compare`'s `result` is a full `@voxelspy/contracts` `AnalysisResult` --
schema-validated, with the same `warnings`, `uncertainty`, `metrics`, and
`regions` shape the browser tool renders. `inspect`'s `InspectionResult` and
`clearance`'s `ClearanceCheckResult` are `@voxelspy/analysis`-level result
types (there is no dedicated `@voxelspy/contracts` schema for either yet),
but both are the exact same values the library returns, including the
`MeshAssessment` validation evidence and (for `clearance`) the sampling
uncertainty and exact interference evidence.

**Determinism.** All command JSON is deterministic for identical inputs:
model IDs and request IDs are fixed constants, placements are explicit
caller values (identity by default), and underlying engine calls are pure
for the same input bytes/options. No timestamps or random IDs are generated.

## Automation output (`--sarif`, `--markdown`, `--figure`)

Compare, inspect and clearance additionally accept two output-file options, independent of
(and combinable with) `--json`; `compare` additionally accepts a third:

- **`--sarif <path>`** writes a [SARIF](https://sarifweb.azurewebsites.net/)
  2.1.0 log to `<path>`, for a code-scanning system (GitHub code scanning,
  or any other SARIF consumer) to ingest the same way it ingests a linter or
  SAST tool. `--sarif` (a file path) was chosen over a `--format sarif`
  stdout mode because SARIF, `--json`, and the human-readable text summary
  are three independent, simultaneously useful outputs for a CI step (a bot
  posts the Markdown as a PR comment, uploads the SARIF as a code-scanning
  artifact, and still wants the text summary in the job log) -- forcing a
  single `--format` choice would make that combination require running the
  command twice.
- **`--markdown <path>`** writes a compact Markdown summary to `<path>`,
  the kind of text a CI bot posts as a pull-request comment or a job
  summary: what was compared, the verdict, the key numbers, and the
  caveats.
- **`--figure <path>`** (`compare` only) writes a deterministic SVG
  "comparison figure" to `<path>` -- see "Comparison figure (`compare
--figure`)" below for what it draws and why.

**None of these options changes the process exit code.** Exit codes are
decided exactly as documented above, before any of these files is written;
a policy failure still exits `1` (and an indeterminate outcome still exits
`2`) whether or not `--sarif`/`--markdown`/`--figure` were passed. A usage
error (exit `3`, caught before any engine runs) writes none of them -- there
is no result to report, and stderr already carries the message. `--figure`
is additionally isolated at the implementation level: if building the
figure itself fails (see "Bounding strategy" below), the command writes a
small fallback SVG stating why and continues exactly as if `--figure` had
not been passed -- a figure problem never turns a successful `compare` run
into a crash or a different exit code.

### SARIF rule catalogue and level mapping

Every SARIF result maps to exactly one of these rule ids, with a level
fixed per rule (never chosen ad hoc per finding) -- defined in
`src/sarif.ts`:

| Rule id                          | Level     | Emitted when                                                                                                                                                                                                            |
| -------------------------------- | --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `deviation-exceeds-threshold`    | `error`   | `compare --max-deviation` failed                                                                                                                                                                                        |
| `region-count-exceeds-threshold` | `error`   | `compare --fail-on-regions` failed                                                                                                                                                                                      |
| `not-watertight`                 | `error`   | `compare`/`inspect --require-watertight` failed                                                                                                                                                                         |
| `non-manifold-edges`             | `error`   | `inspect --fail-on-non-manifold` failed                                                                                                                                                                                 |
| `degenerate-triangles`           | `error`   | `inspect --fail-on-degenerate` failed                                                                                                                                                                                   |
| `clearance-violation`            | `error`   | `clearance`'s fit-gate check failed (`"tight"` without `--allow-tight`, or `"interfering"`)                                                                                                                             |
| `indeterminate-analysis`         | `error`   | the outcome was indeterminate, a resource-limit refusal, or a work-budget ceiling -- **always recorded, independent of `--fail-on-indeterminate`**, which only changes the exit code, never whether this finding exists |
| `approximate-result`             | `note`    | **always recorded** on every `compare`/`clearance` run (their method is always `semantics: "approximate"`), whether the run passed or failed                                                                            |
| `undersampled-region`            | `warning` | on top of `approximate-result`, whenever the sample-spacing bound exceeds the requested tolerance/clearance                                                                                                             |

### Honesty rules this mapping follows

- **An unproven pass is never silently "clean."** `compare`/`clearance` are
  always approximate methods (sampled at each triangle's vertices and
  centroid), so `approximate-result` is recorded on every run regardless of
  outcome -- `results: []` never means "nothing to disclose" for an
  approximate method, only "no policy violation." `inspect`'s topology
  findings are exact (not sampled), so a genuinely clean `inspect` run can
  legitimately produce zero results.
- **No invented source positions.** A geometry finding has no line number.
  Every result's `locations` point only at the model file(s) involved
  (`physicalLocation.artifactLocation.uri`, using the same source file name
  the text/`--json` output reports), with no `region` -- region/triangle
  evidence (changed-region ids and anchors, topology-finding examples,
  interfering-triangle-pair counts) goes in the result's `message` text and
  `properties` instead.
- **A policy failure is `error`; indeterminate is never a pass.** Both are
  SARIF's strongest severity short of a tool crash, matching that both are
  hard CI-gate conditions -- `error` regardless of whether the specific
  `--fail-on-*` flag that would promote the process exit code was passed.
- **Provenance travels with the run, not just the exit code.** Every SARIF
  log's `runs[0].properties` carries the same method id/version, effective
  tolerance (or desired clearance), `semantics`, and `uncertainty`
  (description + sample-spacing-bound parameters) the text/`--json` output
  already reports, so a SARIF consumer never has to re-derive them.

### Determinism

No SARIF result carries a generated timestamp or random identifier.
`invocations[].startTimeUtc` is the one place SARIF conventionally records
a timestamp; this CLI only ever sets it from an explicitly-supplied value
(exposed as an internal `timestampUtc` builder option, not currently wired
to a CLI flag since nothing in this slice needs it) and omits `invocations`
entirely by default. Running the same command with the same `--sarif`/
`--markdown` paths twice therefore produces byte-identical files, matching
the determinism guarantee `--json` already makes.

### Comparison figure (`compare --figure`)

CI has no GPU and no browser, so this cannot be a real 3D render. `--figure
<path>` instead writes a deterministic **SVG** -- text, no graphics device,
no new dependency (built as escaped strings in `src/figure.ts`), embeddable
directly in a Markdown PR comment and viewable in any browser.

**Viewpoint choice.** The figure draws three fixed axis-aligned orthographic
views -- top (X-Y), front (X-Z), side (Y-Z) -- the standard engineering
multiview convention, instead of one isometric view. Reasoning: an
axis-aligned orthographic projection of a point is just dropping the third
coordinate, so the renderer's projection math has no rotation matrix or
trigonometry to get subtly wrong; and a single isometric angle can hide a
changed region behind the silhouette it draws, where three axis-aligned
views together cannot both hide the same region (a region invisible face-on
in one view is edge-on, not hidden, in one of the other two).

**Non-colour encoding (never colour alone).** Every changed-region category
(`added` | `removed` | `deviation`) is marked on three independent
non-colour channels, so the figure stays legible in grayscale or to a
colour-blind reader: a distinct SVG `<pattern>` fill hatch (diagonal /
counter-diagonal / crosshatch), a distinct `stroke-dasharray` outline
(solid `"0"` / dashed `"6,3"` / dotted `"1,3"`), and a distinct anchor-marker
shape (circle / square / triangle) carrying the category's letter. The
legend always spells out colour, pattern, dash, shape, and a full-word label
for all three categories -- never only the categories the current
comparison happens to use -- plus the baseline/candidate bounding-box
styling (solid gray vs. dashed blue).

**Rounding rule.** SVG does not need Float64 precision. Every coordinate or
size written into an SVG attribute is rounded to two decimal places
(`Math.round(value * 100) / 100`, formatted with a fixed `toFixed(2)`, `-0`
normalized to `0`) before being stringified -- fixing this rule keeps output
both small and stable across runs, independent of whatever long,
run-irrelevant tail of digits the projection arithmetic happens to produce.
Millimetre values quoted in surrounding text (headline, verdict) are left at
their normal precision, unrounded, matching how the text/`--json`/Markdown
outputs already report them.

**Bounding strategy (never a gigabyte of SVG for a million-triangle
model).** Unchanged surface is _never_ drawn as geometry, at any model
size -- only its bounding box (one rectangle per view, baseline solid gray,
candidate dashed blue) is drawn for each model as a whole, an O(1) cost
independent of triangle count. Changed-region geometry is drawn from the
actual triangles the analysis reported -- resolved back to world-space
positions exclusively via `@voxelspy/analysis`'s supported
`flattenedTriangleLocator` (never a re-derived traversal) -- but bounded
twice over: at most 50 regions (by rank, i.e. `orderedRegionIds` order) ever
receive any drawing, and across those, at most 400 triangles total are ever
drawn as full triangle geometry. A region beyond either budget still gets
its anchor marker, label, and a bounds-only rectangle (from the region's own
reported `bounds`, always present even when triangle geometry is not) --
it is never silently dropped. **Every omission is stated in the figure
itself** (its caption text, not only this document): how many of the true
detected region count are shown, how many available regions were not drawn,
how many triangles among shown regions were left out, and how many shown
regions had no resolved triangle geometry at all and fell back to a
bounds-only box. If resolving the figure's own geometry fails outright (for
example, the same execution-budget ceiling the caller configured for the
comparison is also too small for the figure's own flatten/locate step), the
command falls back to a small, still-valid, still-accessible SVG stating
that the figure is unavailable and why -- never a crash, and never a
silently empty file.

**Determinism.** No timestamp, random id, or platform-dependent formatting
is ever emitted; the rounding rule above removes the one remaining source of
run-to-run drift (floating-point tail digits). Running `compare --figure`
twice against the same inputs and options produces a byte-identical SVG,
matching the determinism guarantee `--json`/`--sarif`/`--markdown` already
make.

**Accessibility.** Every figure -- including the "figure unavailable"
fallback -- carries a `<title>` (the comparison headline) and a `<desc>`
(the verdict plus a summary of what the views show and omit), so a screen
reader gets the substance of the comparison, not silence.

**Honesty caveat.** The figure's `<desc>` and on-figure caption both state
plainly that it is a projection of tessellated, sampled comparison geometry,
not a rendered proof of exact shape -- matching this package's "Design
principle: never overclaim" above. A passing verdict drawn next to two
clean-looking bounding boxes is not a stronger claim than the sampled
`surface-distance` result it illustrates already makes.

**Markdown integration.** When both `--figure` and `--markdown` are passed,
the Markdown summary includes a `### Figure` section with a
`![Comparison figure](<path>)` image reference, so a CI bot posting that
summary as a PR comment embeds the figure directly.

### Using the example workflow

`.github/workflows/geometry-check.yml` is a `workflow_dispatch`-triggered
example wiring this together: build the workspace, generate two tiny
synthetic STL fixtures, run `voxelspy compare --sarif --markdown` against
them, upload the SARIF (both as a build artifact and via
`github/codeql-action/upload-sarif` for code scanning), post the Markdown
to the job summary, and fail the job when the policy gate fails. It is a
template to copy and adapt -- as written it compares two throwaway
fixtures, not any real, versioned asset in this repository -- see the
comments at the top of that file for exactly what it does and does not
demonstrate.

## Resource bounds

This CLI adds no new geometry ceilings of its own -- every `--max-*` option
only _lowers_ an existing engine or importer ceiling, never raises it:

- Import: `IMPORTER_SAFETY_LIMITS` (32 MiB input, 500,000 triangles,
  1,500,000 vertices).
- Analysis (`compare`): `ANALYSIS_LIMITS` (3,000,000 combined expanded
  vertices, 1,000,000 combined expanded triangles, 768 MiB estimated
  memory, 2,200,000,000 work units, 2,048 reported regions).
- Clearance: the same `ANALYSIS_LIMITS` expanded-geometry/memory ceilings,
  plus its own `MAX_TIGHT_REGIONS`/`MAX_INTERFERING_TRIANGLE_PAIRS` (2,048
  each).
- Inspection: the same expanded-geometry ceilings, plus
  `MAX_TOPOLOGY_EXAMPLES` (50) / `MAX_MESH_BREAKDOWN_ENTRIES` (2,000).

A `--max-input-bytes` (or `--max-triangles`) smaller than the actual file
produces an exit-`2` `resource-limit` refusal with the exact configured
ceiling and actual size named -- not the generic "did not satisfy the
public contract" message `importModel` would otherwise give for the same
underlying cause.

## Known limitations

- `compare` has no placement/alignment option and always requests sampled
  `surface-distance`; the exact `axis-aligned-box-solid` method is not exposed.
  Clearance accepts explicit rigid placements but does not estimate alignment.
- No `simplify` or `diagnoseMeshHealth` CLI commands yet. Those engine APIs
  remain available through `@voxelspy/analysis`.
- Measurement and section exactness refers to the supplied tessellated mesh,
  not any original curved/CAD surface. Printability has no pass/fail verdict.

## Verification

```sh
pnpm install
pnpm exec turbo run lint typecheck test build --filter=@voxelspy/cli
```

Tests (`vitest`) generate small STL/OBJ fixtures in a temporary directory
and exercise the command layer directly (no subprocess spawning): each
command's happy path, every policy option's pass and fail branch, `--json`
shape and determinism, a work-budget-exhausted indeterminate run, an
unresolved-source-frame import failure, and bad usage (missing arguments,
missing required options, out-of-range option values, unknown flags).

Within this workspace (the package is private and unpublished), run the
built CLI directly:

```sh
node apps/cli/dist/cli.js compare baseline.stl candidate.stl \
  --tolerance 0.05 --baseline-unit millimetre --baseline-axis right-handed-z-up \
  --candidate-unit millimetre --candidate-axis right-handed-z-up
```

A real install (`npm install -g` from a published tarball, which this
package does not currently produce) would expose this as the `voxelspy`
binary named in `package.json#bin`.
