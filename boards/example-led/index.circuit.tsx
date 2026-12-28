export default () => (
  <board width="20mm" height="15mm" schSheetName="Main">
    <schematicsheet name="Main" displayName="Example LED" sheetIndex={0} />
    <pinheader
      name="J1"
      pinCount={2}
      pitch="2.54mm"
      schX={-3}
      schY={0}
      pcbX={-6}
      pcbY={0}
      pinLabels={{ pin1: "VCC", pin2: "GND" }}
    />
    <resistor
      name="R1"
      resistance="330ohm"
      footprint="0603"
      schX={0}
      schY={0}
      pcbX={0}
      pcbY={2}
    />
    <led
      name="D1"
      color="green"
      footprint="0603"
      schX={3}
      schY={0}
      pcbX={5}
      pcbY={2}
    />
    <trace name="VCC_TO_R1" from=".J1 > .pin1" to=".R1 > .pin1" />
    <trace name="R1_TO_LED" from=".R1 > .pin2" to=".D1 > .anode" />
    <trace name="LED_TO_GND" from=".D1 > .cathode" to=".J1 > .pin2" />
  </board>
);
