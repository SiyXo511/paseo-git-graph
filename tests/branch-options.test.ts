import { expect, it } from "vitest";
import { buildBranchOptions } from "../client/branch-options";
import type { GitRef } from "../shared/git-graph";

function ref(
  name: string,
  kind: GitRef["kind"],
  hash = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
): GitRef {
  return {
    name,
    kind,
    hash,
    remote: kind === "remote",
  };
}

it("groups sorted local and remote branches and marks the current one", () => {
  const options = buildBranchOptions(
    [
      ref("zeta", "local"),
      ref("main", "local"),
      ref("origin/zeta", "remote"),
      ref("origin/alpha", "remote"),
      ref("v1.0.0", "tag"),
    ],
    "main",
  );

  expect(options.local).toEqual([
    {
      label: "main",
      value: "main",
      kind: "local",
      current: true,
    },
    {
      label: "zeta",
      value: "zeta",
      kind: "local",
      current: false,
    },
  ]);
  expect(options.remote).toEqual([
    {
      label: "origin/alpha",
      value: "origin/alpha",
      kind: "remote",
      current: false,
    },
    {
      label: "origin/zeta",
      value: "origin/zeta",
      kind: "remote",
      current: false,
    },
  ]);
});
