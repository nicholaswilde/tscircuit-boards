import { runAllChecks } from "@tscircuit/checks";
import { Circuit } from "@tscircuit/core";
import type { ReactElement } from "react";

export async function renderCircuit(element: ReactElement) {
  const circuit = new Circuit();
  circuit.add(element);
  await circuit.renderUntilSettled();

  const json = circuit.getCircuitJson();
  const errors = json.filter((el: any) => el.type?.endsWith("_error"));
  const drcErrors = await runAllChecks(json);

  return {
    json,
    errors,
    drcErrors,
    board: json.find((el: any) => el.type === "pcb_board") as any,
    components: json.filter(
      (el: any) => el.type === "source_component",
    ) as any[],
    traces: json.filter((el: any) => el.type === "source_trace") as any[],
  };
}
