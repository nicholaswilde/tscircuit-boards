import { runAllChecks } from "@tscircuit/checks";
import { Circuit } from "@tscircuit/core";
import type { ReactElement } from "react";

type CircuitElement = ReturnType<
  InstanceType<typeof Circuit>["getCircuitJson"]
>[number];

export async function renderCircuit(element: ReactElement) {
  const circuit = new Circuit();
  circuit.add(element);
  await circuit.renderUntilSettled();

  const json = circuit.getCircuitJson();
  const errors = json.filter((el) => el.type.endsWith("_error"));
  const drcErrors = await runAllChecks(json);

  return {
    json,
    errors,
    drcErrors,
    board: json.find(
      (el): el is Extract<CircuitElement, { type: "pcb_board" }> =>
        el.type === "pcb_board",
    ),
    components: json.filter(
      (el): el is Extract<CircuitElement, { type: "source_component" }> =>
        el.type === "source_component",
    ),
    traces: json.filter(
      (el): el is Extract<CircuitElement, { type: "source_trace" }> =>
        el.type === "source_trace",
    ),
  };
}
