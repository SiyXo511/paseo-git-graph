import type { GitRef } from "../shared/git-graph";

export type BranchOption = {
  label: string;
  value: string;
  kind: "local" | "remote";
  current: boolean;
};

export type BranchOptionGroups = {
  local: BranchOption[];
  remote: BranchOption[];
};

export function buildBranchOptions(
  refs: GitRef[],
  currentBranch: string | null,
): BranchOptionGroups {
  const groups: BranchOptionGroups = { local: [], remote: [] };

  for (const ref of refs) {
    if (ref.kind !== "local" && ref.kind !== "remote") continue;
    groups[ref.kind].push({
      label: ref.name,
      value: ref.name,
      kind: ref.kind,
      current: ref.kind === "local" && ref.name === currentBranch,
    });
  }

  groups.local.sort((left, right) => left.label.localeCompare(right.label));
  groups.remote.sort((left, right) => left.label.localeCompare(right.label));
  return groups;
}
