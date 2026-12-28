export default () => (
  <board width="20mm" height="15mm">
    <pinheader
      name="J1"
      pinCount={2}
      pitch="2.54mm"
      pcbX={-6}
      pcbY={0}
      pinLabels={{ pin1: "VCC", pin2: "GND" }}
    />
    <resistor
      name="R1"
      resistance="330ohm"
      footprint="0603"
      pcbX={0}
      pcbY={2}
    />
    <led
      name="D1"
      color="green"
      footprint="0603"
      pcbX={5}
      pcbY={2}
    />
    <trace from=".J1 > .pin1" to=".R1 > .pin1" />
    <trace from=".R1 > .pin2" to=".D1 > .anode" />
    <trace from=".D1 > .cathode" to=".J1 > .pin2" />
  </board>
)
