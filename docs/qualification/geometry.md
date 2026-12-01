# Synthetic geometry qualification

Run this check to compare the installed geometry pipeline against dimensions
and distances that can be calculated independently. The harness runs the
built CLI as a separate process and checks its JSON and exit codes. It
generates temporary fixtures from original geometry covered by the
[repository license](../../LICENSE). The check uses no customer models.

From a source checkout with Node.js 24 and the repository's pinned pnpm:

```sh
pnpm install --frozen-lockfile
pnpm exec turbo run build --filter=@voxelspy/cli
node docs/qualification/geometry.mjs
```

Save the JSON output alongside the commit, Node version, operating system and
architecture when comparing separate runs. A nonzero harness exit means the
check failed. Within a successful harness report, individual CLI invocations
can have deliberately nonzero exit codes.

| Fixture or query                                                     | Independent expectation                                                                                        | Acceptance threshold                                                                                             |
| -------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Offset STL with caller-specified millimetres and Z-up                | Minimum (5, 7, 11) mm, size 10 × 20 × 30 mm                                                                    | 1e-9 mm per component                                                                                            |
| Offset OBJ in inches and Y-up                                        | Rotate (x, y, z) to (x, -z, y) and multiply by 25.4. Minimum (127, -1041.4, 177.8) mm, size 254 × 762 × 508 mm | 1e-9 mm per component                                                                                            |
| glTF and GLB with exactly representable fractional metre coordinates | File conventions yield minimum (125, -1500, 250) mm, size 250 × 1000 × 500 mm                                  | 1e-9 mm per component                                                                                            |
| 3MF with declared centimetres                                        | Minimum (50, 70, 110) mm, size 100 × 200 × 300 mm                                                              | 1e-9 mm per component                                                                                            |
| Original faceted STEP cuboid with declared inches                    | Minimum (127, 177.8, 279.4) mm, size 254 × 508 × 762 mm                                                        | 0.0001 mm per component                                                                                          |
| Point above STL box                                                  | Closest point (9, 17, 41) mm at distance 5 mm                                                                  | 1e-9 mm                                                                                                          |
| Oblique x + z = 31 mm section                                        | One closed rectangle with sides 20 mm and 10√2 mm. Area 200√2 mm², perimeter 40 + 20√2 mm                      | 1e-8 mm² for area and 1e-8 mm for perimeter                                                                      |
| Identical box and 3 mm taller revision                               | Sampled maximum of 0 and 3 mm respectively. A 2 mm deviation policy fails only the taller revision             | 1e-9 mm and codes 0 and 1                                                                                        |
| Two copies of the box with an explicit X translation                 | X translations 15 and 11 mm produce 5 and 1 mm gaps. Translation 9 mm produces crossing surfaces               | 1e-9 mm on known gaps. Exact requested placement retained. Crossing requires at least one detected triangle pair |
| Two parallel open triangles with overlapping projections             | 0.25 mm exact gap. Default sampled result may miss a 0.5 mm requirement                                        | Expose approximation and sample spacing. The opt-in bound requires sufficient evidence                           |
| Gap with ample margin                                                | At 50 mm X translation the 40 mm gap supports a 2 mm threshold after subtracting maximum spacing               | Calculated estimate agrees within 1e-9 mm and passes the bound                                                   |
| Exhausted query budget or unresolved input frame                     | Budget refusal stays indeterminate. Missing source interpretation stays an input error                         | CLI codes 2 and 3 respectively                                                                                   |

The glTF, GLB and 3MF fixtures reuse the low-level container writers to
package literal vertices in the file frame. The oracle derives the expected
coordinates from those vertices without using the importer or transform
implementation. These cases exercise this project's writer/reader combination.
External exporters, STEP curved faces and CAD assemblies require separate checks.
The numerical thresholds above are test tolerances for these known fixtures.

## Why a sampled gap can appear clear

Two triangles lie on parallel planes 0.25 mm apart. Their projections overlap
at (14, -0.1), so no pair of surface points can be closer than 0.25 mm and
this distance is attained. The overlap contains no sampled vertex or centroid
from either triangle. For this fixture, the current CLI reports a sampled
minimum of about 1.436 mm and a maximum spacing bound of about 18.856 mm.
The default 0.5 mm clearance gate exits 0 with an explicit undersampling
warning. With `--require-clearance-bound`, this same computation exits 2
with `boundPolicy.outcome` set to `insufficient-evidence`. The sampled
engine result remains visible in the report, and text, SARIF and Markdown
explain the policy outcome.

For each minimizing surface point, a sample is within the spacing bound.
Distance to the opposite surface can increase by at most that spacing.
Under exact arithmetic, the sampled minimum minus the spacing is therefore
a lower bound. The CLI uses the corresponding floating-point estimate and
requires it to exceed the configured gap. A negative estimate is recorded
as zero. Observed tight samples and detected triangle intersections still
fail the policy. This surface test has no solid containment or CAD
tessellation error analysis. An entire solid can be inside another with
separated surfaces.

The browser's Clearance & Fit report shows the sampled result and the
sampling-bound assessment side by side. Its version 1 JSON evidence adds
`evidence.clearanceBound` with the outcome and amount, while retaining the
sampled measurement, warnings, provenance and placements in the existing
fields. The lower estimate applies to the represented triangle surfaces.
If there is insufficient evidence, open the source at a finer tessellation
or retest with an independent measurement before relying on that clearance.

For a facility pilot, record the source format, units, coordinate system and
expected reference measurements for each permitted model. Set the allowable
error with the team responsible for the measurement, then compare against
their independent CAD dimensions or measured parts. Include near-threshold
features, curved shapes, thin sections and cases expected to be indeterminate.
Document the exporter and tessellation settings alongside the evidence.
