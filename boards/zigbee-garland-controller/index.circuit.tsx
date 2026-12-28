export default () => (
  <board width="45mm" height="35mm">
    <net name="VBAT" isPowerNet />
    <net name="GND" isGroundNet />

    <connector
      name="J_BAT"
      standard="jst_ph"
      manufacturerPartNumber="S2B-PH-K-S(LF)(SN)"
      supplierPartNumbers={{ jlcpcb: ["C173752"] }}
      footprint="kicad:Connector_JST/JST_PH_S2B-PH-K_1x02_P2.00mm_Horizontal"
      pinLabels={{ pin1: "BAT_RAW", pin2: "GND" }}
      schPinArrangement={{
        topSide: { direction: "left-to-right", pins: ["BAT_RAW"] },
        bottomSide: { direction: "left-to-right", pins: ["GND"] },
      }}
      schX={-12}
      schY={1.5}
      pcbX={-15.5}
      pcbY={9}
      pcbRotation={-90}
    >
      <footprint insertionDirection="from_bottom" />
    </connector>

    <switch
      name="SW1"
      type="spst"
      footprint="pinrow2"
      schRotation={90}
      schX={-8}
      schY={4}
      pcbX={-18}
      pcbY={-4}
      pcbRotation={90}
    />

    <chip
      name="U1"
      manufacturerPartNumber="XIAO-ESP32-C6"
      footprint="dip14_w15.24mm"
      pinLabels={{
        pin1: "D0_GPIO0",
        pin2: "D1_GPIO1",
        pin3: "D2_GPIO2",
        pin4: "D3_GPIO21",
        pin5: "D4_SDA",
        pin6: "D5_SCL",
        pin7: "D6_TX",
        pin8: "D7_RX",
        pin9: "D8_SCK",
        pin10: "D9_MISO",
        pin11: "D10_MOSI",
        pin12: "3V3",
        pin13: "GND",
        pin14: "5V",
      }}
      pinAttributes={{
        D0_GPIO0: { providesPower: false },
        "3V3": { providesPower: true },
        GND: { requiresGround: true },
        "5V": { requiresPower: true },
      }}
      schX={-2}
      schY={0}
      pcbX={-3}
      pcbY={3}
    />

    <pinheader
      name="J_XIAO_BAT"
      pinCount={2}
      pitch="2.54mm"
      footprint="pinrow2"
      pinLabels={{ pin1: "BAT_POS", pin2: "BAT_NEG" }}
      showSilkscreenPinLabels={true}
      schWidth={1.0}
      schX={-8}
      schY={-4}
      pcbX={-3}
      pcbY={-12}
    />

    <resistor
      name="R1"
      resistance="220ohm"
      footprint="0805"
      schX={4}
      schY={1}
      pcbX={9}
      pcbY={8}
    />

    <resistor
      name="R2"
      resistance="10kohm"
      footprint="0805"
      schRotation={270}
      schX={6.5}
      schY={-2}
      pcbX={9}
      pcbY={2}
      pcbRotation={180}
    />

    <mosfet
      name="Q1"
      manufacturerPartNumber="IRLZ44N"
      channelType="n"
      mosfetMode="enhancement"
      footprint="to220_3"
      pinLabels={{ pin1: "gate", pin2: "drain", pin3: "source" }}
      schX={9}
      schY={0}
      pcbX={12}
      pcbY={-9}
    />

    <resistor
      name="R3"
      resistance="4.7ohm"
      footprint="1206"
      schRotation={-90}
      schX={13.2}
      schY={3.4}
      pcbX={15}
      pcbY={10}
    />

    <pinheader
      name="J_LED"
      pinCount={2}
      pitch="2.0mm"
      footprint="pinrow2_p2.0mm_nopinlabels"
      pinLabels={{ pin1: "LED_POS", pin2: "LED_NEG" }}
      schFacingDirection="left"
      schWidth={1.0}
      schX={15.5}
      schY={2.9}
      pcbX={18}
      pcbY={2}
      pcbRotation={90}
    />

    {/* Battery input through disconnect switch to VBAT rail */}
    <trace from=".J_BAT > .BAT_RAW" to=".SW1 > .pin1" />
    <trace from=".SW1 > .pin2" to="net.VBAT" />

    {/* VBAT rail to XIAO BAT+ pad and LED garland series resistor */}
    <trace from="net.VBAT" to=".J_XIAO_BAT > .BAT_POS" />
    <trace from="net.VBAT" to=".R3 > .pin1" />
    <trace from=".R3 > .pin2" to=".J_LED > .LED_POS" />

    {/* Gate drive network: U1.D0_GPIO0 -> R1 -> Q1.gate + R2 pull-down */}
    <trace from=".U1 > .D0_GPIO0" to=".R1 > .pin1" />
    <trace from=".R1 > .pin2" to=".Q1 > .gate" />
    <trace from=".R1 > .pin2" to=".R2 > .pin1" />
    <trace from=".R2 > .pin2" to="net.GND" />

    {/* Low-side MOSFET switching of LED garland */}
    <trace from=".J_LED > .LED_NEG" to=".Q1 > .drain" />
    <trace from=".Q1 > .source" to="net.GND" />

    {/* Common ground ties */}
    <trace from=".J_BAT > .GND" to="net.GND" />
    <trace from=".U1 > .GND" to="net.GND" />
    <trace from=".J_XIAO_BAT > .BAT_NEG" to="net.GND" />
  </board>
);
