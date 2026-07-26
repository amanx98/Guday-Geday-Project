/**
 * Manually vetted runner pool.
 *
 * Deliberately a hardcoded list, not open signup: someone collecting a
 * stranger's ID and certificates is a trust-and-safety problem, and vetting is
 * an operational task rather than a feature. Adding a runner means editing this
 * file after meeting them.
 */
export interface Runner {
  id: string;
  name: string;
  phone: string;
  zones: string[];
  vettedOn: string;
  completedTasks: number;
}

export const RUNNERS: Runner[] = [
  {
    id: "runner_dawit",
    name: "ዳዊት ተስፋዬ",
    phone: "0911223344",
    zones: ["ቦሌ ወረዳ 03", "ቦሌ ወረዳ 04"],
    vettedOn: "2026-07-05",
    completedTasks: 0,
  },
  {
    id: "runner_hanna",
    name: "ሐና ግርማ",
    phone: "0922334455",
    zones: ["ይካ ወረዳ 08", "ቦሌ ወረዳ 03"],
    vettedOn: "2026-07-11",
    completedTasks: 0,
  },
  {
    id: "runner_mulugeta",
    name: "ሙሉጌታ አበራ",
    phone: "0933445566",
    zones: ["ኮልፌ ወረዳ 02"],
    vettedOn: "2026-07-18",
    completedTasks: 0,
  },
];

export function getRunner(runnerId: string): Runner | undefined {
  return RUNNERS.find((runner) => runner.id === runnerId);
}
