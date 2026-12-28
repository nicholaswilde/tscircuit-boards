import { runAllChecks } from "@tscircuit/checks";
import { Circuit } from "@tscircuit/core";
import {
  Children,
  cloneElement,
  Fragment,
  isValidElement,
  type ReactElement,
  type ReactNode,
} from "react";
import { createKicadFootprintResolver } from "./kicad";
import { createLocalNgspiceEngine, isNgspiceAvailable } from "./ngspice";

type CircuitElement = ReturnType<
  InstanceType<typeof Circuit>["getCircuitJson"]
>[number];

export async function renderCircuit(element: ReactElement) {
  const circuit = new Circuit({
    platform: {
      footprintLibraryMap: {
        kicad: createKicadFootprintResolver(),
      },
      ...(isNgspiceAvailable()
        ? { spiceEngineMap: { ngspice: createLocalNgspiceEngine() } }
        : {}),
    },
  });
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
    simulationGraphs: json.filter(
      (
        el,
      ): el is Extract<
        CircuitElement,
        { type: "simulation_transient_voltage_graph" }
      > => el.type === "simulation_transient_voltage_graph",
    ),
  };
}

export interface ProbeSummary {
  values: number[];
  initial: number;
  final: number;
}

export async function simulateBoard(
  boardElement: ReactElement,
  testbench: ReactElement,
) {
  if (!isNgspiceAvailable()) {
    throw new Error("ngspice binary not found in PATH.");
  }

  const root =
    typeof boardElement.type === "function"
      ? (boardElement.type as (props: Record<string, unknown>) => ReactNode)(
          boardElement.props as Record<string, unknown>,
        )
      : boardElement;

  if (!isValidElement<{ children?: ReactNode }>(root)) {
    throw new Error("simulateBoard expects a board ReactElement.");
  }

  const boardChildren = Children.toArray(root.props.children).map((child, i) =>
    isValidElement(child) ? cloneElement(child, { key: `board-${i}` }) : child,
  );
  const tbChildren = (
    isValidElement<{ children?: ReactNode }>(testbench) &&
    testbench.type === Fragment
      ? Children.toArray(testbench.props.children)
      : [testbench]
  ).map((child, i) =>
    isValidElement(child) ? cloneElement(child, { key: `tb-${i}` }) : child,
  );

  const cloned = cloneElement(
    root,
    { routingDisabled: true } as Partial<{
      children?: ReactNode;
      routingDisabled: boolean;
    }>,
    ...boardChildren,
    ...tbChildren,
  );

  const { json, errors, simulationGraphs } = await renderCircuit(cloned);
  const voltageByProbe: Record<string, ProbeSummary> = {};

  for (const graph of simulationGraphs) {
    const key = graph.name ?? graph.simulation_transient_voltage_graph_id;
    const values = graph.voltage_levels;
    voltageByProbe[key] = {
      values,
      initial: values[0] ?? Number.NaN,
      final: values.at(-1) ?? Number.NaN,
    };
  }

  return { json, errors, simulationGraphs, voltageByProbe };
}
