import { parseArgs } from "node:util";
import { checkClearance, type ClearanceCheckResult } from "@voxelspy/analysis";
import { parsePlacement } from "../placement.js";
import { CliUsageError } from "../cli-error.js";
import {
  EXIT_INDETERMINATE,
  EXIT_OK,
  EXIT_POLICY_FAILED,
  type ExitCode,
} from "../exit-codes.js";
import { buildExecutionBudget } from "../execution-budget.js";
import type { CommandIO } from "../io.js";
import {
  importFailureExitCode,
  printImportFailure,
} from "../import-outcome.js";
import { loadModel } from "../load-model.js";
import {
  parseAxisOption,
  parseOptionalPositiveInteger,
  parseRequiredMillimetres,
  parseUnitOption,
} from "../parsing.js";
import { evaluatePolicy, type PolicyCheck } from "../policy.js";
import { buildMarkdownSummary, writeMarkdownFile } from "../markdown-report.js";
import { buildSarifLog, writeSarifFile, type SarifFinding } from "../sarif.js";
import { printSampleSpacing, printWarnings } from "../uncertainty-text.js";

export const CLEARANCE_HELP = `Usage: voxelspy clearance <first> <second> --clearance <mm> [options]

Checks surfaces of two independently placed parts: collision regions, the
sampled minimum surface-to-surface distance, regions below the desired
clearance, and EXACT intersecting-triangle-pair interference evidence.
Both parts default to identity. Explicit rigid placement is available;
no automatic alignment occurs. Translations use canonical millimetres.

Source-frame options:
  --first-unit <unit>        micrometre|millimetre|centimetre|metre|inch|foot
  --first-axis <axis>        right-handed-z-up|right-handed-y-up
  --second-unit <unit>
  --second-axis <axis>
  --first-transform <matrix>   16 comma-separated column-major rigid entries
  --second-transform <matrix>  proper rotation + translation, no scale/shear

Method options:
  --clearance <mm>           required desired minimum clearance
  --max-tight-regions <n>    cap ranked tight regions returned (<= 2048)
  --max-interfering-pairs <n> cap reported interfering triangle pairs (<= 2048)

Resource options:
  --max-work-units <n>
  --max-memory-bytes <n>
  --max-input-bytes <n>
  --max-triangles <n>

Policy (clearance always evaluates a surface-distance policy):
  by default, a completed check exits 0 only when state is "clear"; "tight"
  or "interfering" exit 1.
  --allow-tight                only "interfering" exits 1; "tight" now passes
  --require-clearance-bound    require sampled distance minus spacing to exceed the threshold
                                (incompatible with --allow-tight)
  --fail-on-indeterminate      treat an indeterminate outcome as a policy failure
                                (default: indeterminate exits 2, not 0 or 1)

Output:
  --json                      emit the full ClearanceCheckResult as JSON
  --sarif <path>              write a SARIF 2.1.0 log for code-scanning ingestion
  --markdown <path>           write a compact Markdown summary (for a PR comment)
  --help                      show this message

--sarif and --markdown only change what is written to those files; they never
change the process exit code (see "Exit codes" in the README).
`;

export async function clearanceCommand(
  argv: readonly string[],
  io: CommandIO,
): Promise<ExitCode> {
  const { values, positionals } = parseArgs({
    args: [...argv],
    allowPositionals: true,
    strict: true,
    options: {
      "first-unit": { type: "string" },
      "first-axis": { type: "string" },
      "second-unit": { type: "string" },
      "second-axis": { type: "string" },
      "first-transform": { type: "string" },
      "second-transform": { type: "string" },
      clearance: { type: "string" },
      "max-tight-regions": { type: "string" },
      "max-interfering-pairs": { type: "string" },
      "max-work-units": { type: "string" },
      "max-memory-bytes": { type: "string" },
      "max-input-bytes": { type: "string" },
      "max-triangles": { type: "string" },
      "allow-tight": { type: "boolean", default: false },
      "require-clearance-bound": { type: "boolean", default: false },
      "fail-on-indeterminate": { type: "boolean", default: false },
      json: { type: "boolean", default: false },
      sarif: { type: "string" },
      markdown: { type: "string" },
      help: { type: "boolean", default: false },
    },
  });

  if (values.help) {
    io.stdout(CLEARANCE_HELP);
    return EXIT_OK;
  }

  const [firstPath, secondPath] = positionals;
  if (firstPath === undefined || secondPath === undefined) {
    throw new CliUsageError(
      "clearance requires two positional arguments: <first> <second>.",
    );
  }

  const desiredClearance = parseRequiredMillimetres(
    "--clearance",
    values.clearance,
  );
  const maxTightRegions = parseOptionalPositiveInteger(
    "--max-tight-regions",
    values["max-tight-regions"],
  );
  const maxInterferingTrianglePairs = parseOptionalPositiveInteger(
    "--max-interfering-pairs",
    values["max-interfering-pairs"],
  );
  const maxWorkUnits = parseOptionalPositiveInteger(
    "--max-work-units",
    values["max-work-units"],
  );
  const maxMemoryBytes = parseOptionalPositiveInteger(
    "--max-memory-bytes",
    values["max-memory-bytes"],
  );
  const maxInputBytes = parseOptionalPositiveInteger(
    "--max-input-bytes",
    values["max-input-bytes"],
  );
  const maxTriangles = parseOptionalPositiveInteger(
    "--max-triangles",
    values["max-triangles"],
  );
  const allowTight = values["allow-tight"] === true;
  const requireClearanceBound = values["require-clearance-bound"] === true;
  if (allowTight && requireClearanceBound) {
    throw new CliUsageError(
      "--require-clearance-bound cannot be used with --allow-tight.",
    );
  }
  const failOnIndeterminate = values["fail-on-indeterminate"] === true;
  const sarifPath = values.sarif;
  const markdownPath = values.markdown;

  const firstUnit = parseUnitOption("--first-unit", values["first-unit"]);
  const firstAxis = parseAxisOption("--first-axis", values["first-axis"]);
  const secondUnit = parseUnitOption("--second-unit", values["second-unit"]);
  const secondAxis = parseAxisOption("--second-axis", values["second-axis"]);

  const firstTransform = parsePlacement(
    "--first-transform",
    values["first-transform"],
  );
  const secondTransform = parsePlacement(
    "--second-transform",
    values["second-transform"],
  );
  const firstImport = await loadModel(
    firstPath,
    "model.clearance.first",
    { unit: firstUnit, axis: firstAxis, maxInputBytes, maxTriangles },
    "First",
  );
  if (!firstImport.ok) {
    printImportFailure(firstImport, "First", io.stderr);
    return importFailureExitCode(firstImport.result.code);
  }
  const secondImport = await loadModel(
    secondPath,
    "model.clearance.second",
    { unit: secondUnit, axis: secondAxis, maxInputBytes, maxTriangles },
    "Second",
  );
  if (!secondImport.ok) {
    printImportFailure(secondImport, "Second", io.stderr);
    return importFailureExitCode(secondImport.result.code);
  }

  const executionBudget = buildExecutionBudget(maxWorkUnits, maxMemoryBytes);

  let result: ClearanceCheckResult;
  try {
    result = checkClearance(
      {
        first: {
          model: firstImport.result.model,
          modelToComparison: firstTransform,
        },
        second: {
          model: secondImport.result.model,
          modelToComparison: secondTransform,
        },
        desiredClearanceMillimetres: desiredClearance,
      },
      {
        ...(maxTightRegions === undefined ? {} : { maxTightRegions }),
        ...(maxInterferingTrianglePairs === undefined
          ? {}
          : { maxInterferingTrianglePairs }),
        ...(executionBudget === undefined ? {} : { executionBudget }),
      },
    );
  } catch (error) {
    if (error instanceof RangeError) throw new CliUsageError(error.message);
    throw new CliUsageError(
      `The clearance request was invalid: ${error instanceof Error ? error.message : String(error)}`,
    );
  }

  const boundPolicy = requireClearanceBound
    ? assessClearanceBound(result)
    : undefined;
  if (values.json) {
    io.stdout(
      JSON.stringify(
        {
          command: "clearance",
          first: {
            path: firstPath,
            sourceName: firstImport.sourceName,
            modelToComparison: firstTransform,
            provenance: firstImport.result.model.provenance,
          },
          second: {
            path: secondPath,
            sourceName: secondImport.sourceName,
            modelToComparison: secondTransform,
            provenance: secondImport.result.model.provenance,
          },
          result,
          ...(boundPolicy === undefined ? {} : { boundPolicy }),
        },
        null,
        2,
      ),
    );
  }

  if (!values.json) {
    io.stdout(
      `First model-to-comparison (column-major, mm): ${JSON.stringify(firstTransform)}`,
    );
    io.stdout(
      `Second model-to-comparison (column-major, mm): ${JSON.stringify(secondTransform)}`,
    );
    io.stdout(
      `First source frame: ${JSON.stringify(firstImport.result.model.provenance)}`,
    );
    io.stdout(
      `Second source frame: ${JSON.stringify(secondImport.result.model.provenance)}`,
    );
  }

  if (result.state === "indeterminate") {
    if (!values.json) {
      io.stdout(`Clearance check INDETERMINATE: ${result.code}`);
      for (const reason of result.reasons) io.stdout(`  ${reason}`);
    }
    if (sarifPath !== undefined || markdownPath !== undefined) {
      const artifactUris = [firstImport.sourceName, secondImport.sourceName];
      const finding: SarifFinding = {
        ruleId: "indeterminate-analysis",
        message: `Clearance check indeterminate (${result.code}): ${result.reasons.join("; ")}`,
        artifactUris,
        properties: { code: result.code, reasons: result.reasons },
      };
      if (sarifPath !== undefined) {
        writeSarifFile(
          sarifPath,
          buildSarifLog({
            command: "clearance",
            artifacts: artifactUris.map((uri) => ({ uri })),
            findings: [finding],
            runProperties: {
              state: "indeterminate",
              placements: { first: firstTransform, second: secondTransform },
            },
          }),
        );
      }
      if (markdownPath !== undefined) {
        writeMarkdownFile(
          markdownPath,
          buildMarkdownSummary({
            command: "clearance",
            verdict: "indeterminate",
            headline: `Checked clearance between \`${firstImport.sourceName}\` and \`${secondImport.sourceName}\` -- the engine could not produce a decidable result.`,
            metrics: [{ label: "Outcome code", value: result.code }],
            policyChecks: [],
            caveats: [
              `Model-to-comparison placements (column-major, canonical mm): first ${JSON.stringify(firstTransform)}, second ${JSON.stringify(secondTransform)}.`,
              "The clearance check was indeterminate: nothing about the geometry was proven true or false. This is fail-closed, not a pass.",
              ...result.reasons,
            ],
            warnings: [],
          }),
        );
      }
    }
    return failOnIndeterminate ? EXIT_POLICY_FAILED : EXIT_INDETERMINATE;
  }

  const checks: PolicyCheck[] = [
    {
      id: "clearance-state",
      description: allowTight
        ? 'state is not "interfering"'
        : 'state is "clear" (not "tight" or "interfering")',
      passed: allowTight
        ? result.state !== "interfering"
        : result.state === "clear",
      detail: `state=${result.state}, minimum distance=${result.minimumDistanceMillimetres} mm, desired=${result.desiredClearanceMillimetres} mm, interfering triangle pairs=${result.interference.detectedPairCount}`,
    },
  ];
  const evaluation = evaluatePolicy(checks);
  const marginIndeterminate = boundPolicy?.outcome === "insufficient-evidence";
  const boundDetail =
    boundPolicy === undefined
      ? undefined
      : `Sampling-bound policy: ${boundPolicy.outcome}. Computed lower estimate ${boundPolicy.lowerEstimateMillimetres ?? "unavailable"} mm, threshold ${desiredClearance} mm. This policy covers tessellated surface distance only.`;

  if (sarifPath !== undefined || markdownPath !== undefined) {
    const artifactUris = [firstImport.sourceName, secondImport.sourceName];
    const findings: SarifFinding[] = [];
    const [clearanceCheck] = checks;
    if (clearanceCheck !== undefined && !clearanceCheck.passed) {
      findings.push({
        ruleId: "clearance-violation",
        message: `${clearanceCheck.description} -- ${clearanceCheck.detail}`,
        artifactUris,
        properties: {
          state: result.state,
          minimumDistanceMillimetres: result.minimumDistanceMillimetres,
          desiredClearanceMillimetres: result.desiredClearanceMillimetres,
          interferingTrianglePairs: result.interference.detectedPairCount,
          tightRegionsDetected: result.tightRegions.detectedRegionCount,
        },
      });
    }
    if (marginIndeterminate && boundDetail !== undefined) {
      findings.push({
        ruleId: "indeterminate-analysis",
        message: boundDetail,
        artifactUris,
        properties: { boundPolicy },
      });
    }
    const spacing =
      result.uncertainty.parameters["maxSampleSpacingMillimetres"];
    const undersampled = result.uncertainty.parameters["undersampled"] === true;
    findings.push({
      ruleId: "approximate-result",
      message: `checkClearance's minimum-distance/closest-point/tight-region evidence is sampled, not exact (interference.trianglePairs alone is exact).${
        typeof spacing === "number"
          ? ` Sample spacing bound: ${spacing} mm.`
          : ""
      } A passing policy result is not a stronger claim than that bound supports.`,
      artifactUris,
      properties: { uncertainty: result.uncertainty },
    });
    if (undersampled) {
      findings.push({
        ruleId: "undersampled-region",
        message:
          "The sample spacing bound exceeds the requested --clearance value; a feature confined to a single coarse triangle's interior could have been missed entirely.",
        artifactUris,
        properties: { uncertainty: result.uncertainty },
      });
    }
    if (sarifPath !== undefined) {
      writeSarifFile(
        sarifPath,
        buildSarifLog({
          command: "clearance",
          artifacts: artifactUris.map((uri) => ({ uri })),
          findings,
          runProperties: {
            placements: { first: firstTransform, second: secondTransform },
            method: result.method,
            desiredClearanceMillimetres: result.desiredClearanceMillimetres,
            semantics: result.semantics,
            uncertainty: result.uncertainty,
            ...(boundPolicy === undefined ? {} : { boundPolicy }),
          },
        }),
      );
    }
    if (markdownPath !== undefined) {
      const caveats = [
        `Model-to-comparison placements (column-major, canonical mm): first ${JSON.stringify(firstTransform)}, second ${JSON.stringify(secondTransform)}.`,
        "This is an APPROXIMATE result: minimum-distance/closest-point/tight-region evidence is sampled at each part's triangle vertices and centroids, not measured continuously across the surface. Only interference.trianglePairs (exact triangle-triangle intersection) is exact.",
      ];
      if (typeof spacing === "number") {
        caveats.push(
          `Sample spacing bound: ${spacing} mm (the farthest any surface point could be from its nearest sample).`,
        );
      }
      if (undersampled) {
        caveats.push(
          "UNDERSAMPLED: the sample spacing bound exceeds the requested clearance -- a feature confined to a single coarse triangle's interior could have been missed entirely.",
        );
      }
      if (boundDetail !== undefined) caveats.push(boundDetail);
      writeMarkdownFile(
        markdownPath,
        buildMarkdownSummary({
          command: "clearance",
          verdict: marginIndeterminate
            ? "indeterminate"
            : evaluation.passed
              ? "policy passed"
              : "policy failed",
          headline: `Checked clearance between \`${firstImport.sourceName}\` (first) and \`${secondImport.sourceName}\` (second).`,
          metrics: [
            { label: "State", value: result.state },
            {
              label: "Minimum distance",
              value: `${result.minimumDistanceMillimetres} mm`,
            },
            {
              label: "Desired clearance",
              value: `${result.desiredClearanceMillimetres} mm`,
            },
            {
              label: "Interfering triangle pairs",
              value: `${result.interference.detectedPairCount} (exact, not sampled)`,
            },
            {
              label: "Tight regions",
              value: String(result.tightRegions.detectedRegionCount),
            },
          ],
          policyChecks: checks,
          caveats,
          warnings: result.warnings,
        }),
      );
    }
  }

  if (!values.json) {
    io.stdout(
      `State: ${result.state} (minimum distance ${result.minimumDistanceMillimetres} mm, desired ${result.desiredClearanceMillimetres} mm)`,
    );
    io.stdout(
      `Interference: ${result.interference.detectedPairCount} intersecting triangle pair(s) detected (exact, not sampled).`,
    );
    io.stdout(
      `Tight regions: ${result.tightRegions.detectedRegionCount} detected below desired clearance.`,
    );
    printSampleSpacing(result.uncertainty, io);
    printWarnings(result.warnings, io);
    io.stdout("Policy checks:");
    for (const check of checks) {
      io.stdout(
        `  [${check.passed ? "PASS" : "FAIL"}] ${check.description} -- ${check.detail}`,
      );
    }
    if (boundDetail !== undefined) io.stdout(boundDetail);
    io.stdout(
      marginIndeterminate
        ? "Policy result: INDETERMINATE"
        : evaluation.passed
          ? "Policy result: PASSED"
          : "Policy result: FAILED",
    );
  }

  if (marginIndeterminate) {
    return failOnIndeterminate ? EXIT_POLICY_FAILED : EXIT_INDETERMINATE;
  }
  return evaluation.passed ? EXIT_OK : EXIT_POLICY_FAILED;
}

function assessClearanceBound(result: ClearanceCheckResult) {
  if (result.state === "indeterminate") {
    return {
      outcome: "engine-indeterminate",
      lowerEstimateMillimetres: null,
    } as const;
  }
  // Distance to the opposite surface is 1-Lipschitz. A sample within the
  // spacing bound of a minimizing point can overstate its distance by at
  // most that spacing, for the represented triangle meshes in exact
  // arithmetic. The engine values themselves are computed in floating point.
  const spacing = result.uncertainty.parameters["maxSampleSpacingMillimetres"];
  const lowerEstimateMillimetres =
    typeof spacing === "number" &&
    Number.isFinite(spacing) &&
    spacing >= 0 &&
    Number.isFinite(result.minimumDistanceMillimetres) &&
    result.minimumDistanceMillimetres >= 0
      ? Math.max(0, result.minimumDistanceMillimetres - spacing)
      : null;
  if (result.state !== "clear") {
    return { outcome: "violation-observed", lowerEstimateMillimetres } as const;
  }
  const supportsClearance =
    lowerEstimateMillimetres !== null &&
    lowerEstimateMillimetres > result.desiredClearanceMillimetres;
  return {
    outcome: supportsClearance ? "supported" : "insufficient-evidence",
    lowerEstimateMillimetres,
  } as const;
}
