# Pilot qualification

VoxelSpy can support a supervised model review pilot. The local qualification
covers specific workloads and versions. Use the records below to decide what
the pilot can evaluate and where to collect additional evidence.

| Workstream            | Available now                                                                                                                                                | Pilot acceptance                                                                                                                                                                                           |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Dimensional evidence  | Built CLI checks against known synthetic dimensions, sections, format transforms, comparison and clearance. A sampling bound qualifies the clearance result. | Agree on reference values and allowable error with the facility. Exercise its exporters, curved CAD geometry, assemblies, small features and deliberate indeterminate cases.                               |
| Device workflows      | Reproducible fixture pack and result sheet for desktop, touch, local exports and retained PDM sessions.                                                      | Record results on physical devices with the operating system, browser, GPU, build and measurable observations.                                                                                             |
| Access and deployment | PDM sign-in for configured OIDC, GitHub or magic links. A synthetic OIDC flow was exercised behind loopback HTTPS.                                           | Verify the intended identity provider, proxy, certificate, approved operator access, and logging policy at the pilot origin. Commission an independent security review.                                    |
| Recovery              | Encrypted transfer includes the exact PDM app image. A synthetic isolated restore preserved database rows and authenticated source and artifact downloads.   | Transfer to the actual approved destination. Recover the key separately and restore on replacement hardware. Record elapsed time and maximum observed data loss.                                           |
| Reliability           | Bounded concurrent requests, immutable replay verification, downloaded-byte checks, and a queued job completing after worker restart.                        | Agree on workloads, user counts, model sizes and latency budgets. Monitor representative traffic, test sustained operation and exercise interruption during real long-running work once such a job exists. |

For each pilot run, record the exact application and toolkit revisions,
fixture hashes, method, expected outcome, actual outcome, timing, and evidence
location. Keep confidential source geometry and operator details in your
private evidence store. Treat measurements as review evidence within their
method limits. Obtain sign-off through the facility's established inspection
and release process.

- [Synthetic geometry qualification](geometry.md)
- [Physical-device acceptance](../../DEVICE-ACCEPTANCE.md)
- [PDM operator guides](https://github.com/SyrSyn/voxelspy-pdm/tree/work/initial-pdm/docs/usage)
