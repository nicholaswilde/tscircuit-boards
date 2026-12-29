import boardMeta from "./board.json";

// ponytail: omit <keepout> because circuit-json-to-kicad sets pads/footprints not_allowed over NPTH holes -> restore once exporter supports pad exemption; clearance enforced in index.test.tsx
function MountingHole({ name, x, y }: { name: string; x: number; y: number }) {
  return (
    <>
      <hole name={name} diameter="3.2mm" pcbX={x} pcbY={y} />
      <silkscreencircle radius="3mm" pcbX={x} pcbY={y} strokeWidth="0.15mm" />
    </>
  );
}

export default () => (
  <board
    width="45mm"
    height="35mm"
    schSheetName="Main"
    pcbStyle={{ viaPadDiameter: "0.6mm", viaHoleDiameter: "0.3mm" }}
  >
    <schematicsheet
      name="Main"
      displayName="Zigbee Garland Controller"
      sheetIndex={0}
      sheetSize="A4"
    />
    <schematicsection name="Power/Charger" displayName="Power/Charger" />
    <schematicsection
      name="Load Sharing & LDO"
      displayName="Load Sharing & LDO"
    />
    <schematicsection name="Battery Sense" displayName="Battery Sense" />
    <schematicsection name="XIAO" displayName="XIAO" />
    <schematicsection name="LED Driver" displayName="LED Driver" />
    <net name="VUSB" isPowerNet nominalTraceWidth="0.5mm" />
    <net name="VBAT" isPowerNet nominalTraceWidth="0.5mm" />
    <net name="VSYS" isPowerNet nominalTraceWidth="0.5mm" />
    <net name="V3V3" isPowerNet nominalTraceWidth="0.5mm" />
    <net name="GND" isGroundNet nominalTraceWidth="0.5mm" />
    <net name="BAT_SENSE_EN" />

    {/* 2-layer RF keepout beneath XIAO ESP32-C6 ceramic antenna (y ≈ -3..-6mm);
        width 11.5mm clears J_XIAO_L/J_XIAO_R KiCad courtyards (-7.85/+3.85) by 0.10mm */}
    <keepout
      shape="rect"
      layers={["top", "bottom"]}
      pcbX={-2}
      pcbY={-5.5}
      width="11.5mm"
      height="7.4mm"
    />

    <copperpour
      name="GND_POUR"
      connectsTo="net.GND"
      layer="bottom"
      clearance="0.25mm"
      boardEdgeMargin="0.3mm"
      cutoutMargin="0.3mm"
    />

    <silkscreentext text="XIAO USB-C" pcbX={-2} pcbY={15.2} fontSize="1mm" />
    <silkscreentext text="+" pcbX={-17.8} pcbY={7.4} fontSize="1.2mm" />
    <silkscreentext text="-" pcbX={-15.5} pcbY={0.9} fontSize="1.2mm" />
    <silkscreentext text="+" pcbX={18.5} pcbY={-2.4} fontSize="1.2mm" />
    <silkscreentext text="-" pcbX={18.5} pcbY={6.8} fontSize="1.2mm" />
    <silkscreentext text="BAT SW" pcbX={-18.8} pcbY={-9.8} fontSize="0.85mm" />
    <silkscreentext
      text="LED ON/OFF"
      pcbX={-5.8}
      pcbY={-15.4}
      fontSize="0.85mm"
    />
    <silkscreentext
      text="Zigbee Garland Controller"
      pcbX={5.5}
      pcbY={-13.8}
      fontSize="0.9mm"
    />
    <silkscreentext
      text={`v${boardMeta.version}`}
      pcbX={5.5}
      pcbY={-15.4}
      fontSize="0.9mm"
    />

    {/* M3 standoff mounting holes (3.2mm NPTH drill, 3.5mm inset -> 38mm x 28mm spacing) */}
    <MountingHole name="H_TL" x={-19} y={14} />
    <MountingHole name="H_TR" x={19} y={14} />
    <MountingHole name="H_BL" x={-19} y={-14} />
    <MountingHole name="H_BR" x={19} y={-14} />

    {/* Battery input (right-angle JST-PH facing left edge) & disconnect switch */}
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
      schSectionName="Power/Charger"
      schX={-11.5}
      schY={5.5}
      pcbX={-15.5}
      pcbY={6}
      pcbRotation={-90}
      doNotPlace
    >
      <footprint insertionDirection="from_bottom" />
    </connector>

    <switch
      name="SW1"
      type="spst"
      manufacturerPartNumber="PZ254V-11-02P"
      supplierPartNumbers={{ jlcpcb: ["C492401"] }}
      footprint="pinrow2"
      schRotation={270}
      schSectionName="Power/Charger"
      schX={-9.2}
      schY={6.2}
      pcbX={-18}
      pcbY={-6.5}
      pcbRotation={90}
      doNotPlace
    />

    {/* Series P-MOSFET reverse-battery polarity guard (drain=SW1, source=VBAT, gate=GND) */}
    <mosfet
      name="Q6"
      manufacturerPartNumber="AO3401A"
      supplierPartNumbers={{ jlcpcb: ["C15127"] }}
      channelType="p"
      mosfetMode="enhancement"
      footprint="sot23_w2.4mm_p0.95mm_pl0.8mm_pw0.8mm"
      pinLabels={{ pin1: "gate", pin2: "source", pin3: "drain" }}
      schSectionName="Power/Charger"
      schX={-9.2}
      schY={3.6}
      pcbX={-10.0}
      pcbY={-7.2}
      pcbRotation={180}
    />

    {/* Removable 2x(1x7) female headers for Seeed Studio XIAO ESP32-C6 (15.24mm row spacing) */}
    <pinheader
      name="J_XIAO_L"
      pinCount={7}
      gender="female"
      pitch="2.54mm"
      footprint="kicad:Connector_PinSocket_2.54mm/PinSocket_1x07_P2.54mm_Vertical"
      pinLabels={{
        pin1: "D0_GPIO0",
        pin2: "D1_GPIO1",
        pin3: "D2_GPIO2",
        pin4: "D3_GPIO21",
        pin5: "D4_SDA",
        pin6: "D5_SCL",
        pin7: "D6_TX",
      }}
      pinAttributes={{
        D3_GPIO21: { doNotConnect: true },
        D4_SDA: { doNotConnect: true },
        D5_SCL: { doNotConnect: true },
        D6_TX: { doNotConnect: true },
      }}
      schFacingDirection="right"
      schWidth={1.055}
      schSectionName="XIAO"
      schX={1.2}
      schY={5.5}
      pcbX={-9.62}
      pcbY={12.12}
      doNotPlace
    />

    <pinheader
      name="J_XIAO_R"
      pinCount={7}
      gender="female"
      pitch="2.54mm"
      footprint="kicad:Connector_PinSocket_2.54mm/PinSocket_1x07_P2.54mm_Vertical"
      pinLabels={{
        pin1: "5V",
        pin2: "GND",
        pin3: "3V3",
        pin4: "D10_MOSI",
        pin5: "D9_MISO",
        pin6: "D8_SCK",
        pin7: "D7_RX",
      }}
      pinAttributes={{
        D10_MOSI: { doNotConnect: true },
        D9_MISO: { doNotConnect: true },
        D8_SCK: { doNotConnect: true },
        D7_RX: { doNotConnect: true },
      }}
      schFacingDirection="left"
      schWidth={0.96}
      schSectionName="XIAO"
      schX={4.8}
      schY={5.5}
      pcbX={5.62}
      pcbY={12.12}
      doNotPlace
    />

    {/* Onboard LiPo charger (MCP73831T-2ACI/OT, ~213mA with 4.7k PROG).
        Note: MCP73831 STAT is tri-state push-pull to VUSB (5V); do NOT wire
        directly to a 3.3V ESP32-C6 GPIO (exceeds 3.6V abs max). Switch to
        open-drain MCP73832 or add a divider/clamp if adding HA charge sense. */}
    <chip
      name="U_CHG"
      manufacturerPartNumber="MCP73831T-2ACI/OT"
      supplierPartNumbers={{ jlcpcb: ["C424093"] }}
      footprint="sot23_5"
      pinLabels={{
        pin1: "STAT",
        pin2: "VSS",
        pin3: "VBAT",
        pin4: "VDD",
        pin5: "PROG",
      }}
      pinAttributes={{
        VDD: { requiresPower: true },
        VSS: { requiresGround: true },
        VBAT: { providesPower: true },
      }}
      schPinArrangement={{
        leftSide: { direction: "top-to-bottom", pins: ["VDD", "PROG"] },
        rightSide: { direction: "top-to-bottom", pins: ["VBAT", "STAT"] },
        bottomSide: { direction: "left-to-right", pins: ["VSS"] },
      }}
      schSectionName="Power/Charger"
      schX={-5.5}
      schY={5.8}
      pcbX={-2.5}
      pcbY={9.5}
    />

    <resistor
      name="R_PROG"
      resistance="4.7kohm"
      manufacturerPartNumber="0805W8F4701T5E"
      supplierPartNumbers={{ jlcpcb: ["C17673"] }}
      footprint="0805"
      schRotation={270}
      schSectionName="Power/Charger"
      schX={-7.2}
      schY={4.0}
      pcbX={-5.8}
      pcbY={12.6}
      pcbRotation={180}
    />

    <capacitor
      name="C_CHG_IN"
      capacitance="4.7uF"
      manufacturerPartNumber="CL21A475KAQNNNE"
      supplierPartNumbers={{ jlcpcb: ["C1779"] }}
      footprint="0805"
      schRotation={270}
      schSectionName="Power/Charger"
      schX={-7.2}
      schY={7.2}
      pcbX={2.1}
      pcbY={8.0}
    />

    <capacitor
      name="C_CHG_BAT"
      capacitance="4.7uF"
      manufacturerPartNumber="CL21A475KAQNNNE"
      supplierPartNumbers={{ jlcpcb: ["C1779"] }}
      footprint="0805"
      schRotation={270}
      schSectionName="Power/Charger"
      schX={-3.5}
      schY={4.2}
      pcbX={-5.8}
      pcbY={8.5}
      pcbRotation={90}
    />

    <resistor
      name="R_CHG_LED"
      resistance="1kohm"
      manufacturerPartNumber="0805W8F1001T5E"
      supplierPartNumbers={{ jlcpcb: ["C17513"] }}
      footprint="0805"
      schRotation={270}
      schSectionName="Power/Charger"
      schX={-3.5}
      schY={7.2}
      pcbX={13.0}
      pcbY={12.8}
    />

    <led
      name="LED_CHG"
      color="yellow"
      manufacturerPartNumber="KT-0805Y"
      supplierPartNumbers={{ jlcpcb: ["C2296"] }}
      footprint="0805"
      pinLabels={{ pin1: "anode", pin2: "cathode" }}
      schRotation={270}
      schSectionName="Power/Charger"
      schX={-3.5}
      schY={5.6}
      pcbX={13.0}
      pcbY={15.5}
    />

    {/* Power-path load sharing: Schottky diode (VSYS > 4.2V on USB) + P-MOSFET */}
    <diode
      name="D1"
      manufacturerPartNumber="B5819W"
      supplierPartNumbers={{ jlcpcb: ["C8598"] }}
      footprint="sod123_p3.4mm_pl1.2mm_pw0.95mm"
      pinLabels={{ pin1: "cathode", pin2: "anode" }}
      schSectionName="Load Sharing & LDO"
      schX={2.5}
      schY={-2.5}
      pcbX={0.0}
      pcbY={4.5}
      pcbRotation={0}
    />

    <mosfet
      name="Q2"
      manufacturerPartNumber="AO3401A"
      supplierPartNumbers={{ jlcpcb: ["C15127"] }}
      channelType="p"
      mosfetMode="enhancement"
      footprint="sot23_w2.4mm_p0.95mm_pl0.8mm_pw0.8mm"
      pinLabels={{ pin1: "gate", pin2: "source", pin3: "drain" }}
      schSectionName="Load Sharing & LDO"
      schX={2.5}
      schY={-5.0}
      pcbX={-5.6}
      pcbY={3.5}
    />

    <resistor
      name="R_USB_PD"
      resistance="10kohm"
      manufacturerPartNumber="0805W8F1002T5E"
      supplierPartNumbers={{ jlcpcb: ["C17414"] }}
      footprint="0805"
      schRotation={270}
      schSectionName="Load Sharing & LDO"
      schX={0.5}
      schY={-5.0}
      pcbX={2.1}
      pcbY={12.0}
    />

    {/* Battery-mode 3.3V LDO (no active output discharge) + USB-disable inverter.
        Proto note: measure XIAO SGM6029 backfeed sleep current on 3V3 rail. */}
    <chip
      name="U_LDO"
      manufacturerPartNumber="RT9013-33GB"
      supplierPartNumbers={{ jlcpcb: ["C47773"] }}
      footprint="sot23_5"
      pinLabels={{
        pin1: "VIN",
        pin2: "GND",
        pin3: "EN",
        pin4: "NC",
        pin5: "VOUT",
      }}
      pinAttributes={{
        VIN: { requiresPower: true },
        GND: { requiresGround: true },
        VOUT: { providesPower: true },
      }}
      schPinArrangement={{
        leftSide: { direction: "top-to-bottom", pins: ["VIN", "EN"] },
        rightSide: { direction: "top-to-bottom", pins: ["VOUT", "NC"] },
        bottomSide: { direction: "left-to-right", pins: ["GND"] },
      }}
      schSectionName="Load Sharing & LDO"
      schX={8.5}
      schY={-4.5}
      pcbX={9.6}
      pcbY={2.2}
      pcbRotation={0}
    />

    <mosfet
      name="Q3"
      manufacturerPartNumber="AO3400A"
      supplierPartNumbers={{ jlcpcb: ["C20917"] }}
      channelType="n"
      mosfetMode="enhancement"
      footprint="sot23_w2.4mm_p0.95mm_pl0.8mm_pw0.8mm"
      pinLabels={{ pin1: "gate", pin2: "source", pin3: "drain" }}
      schSectionName="Load Sharing & LDO"
      schX={5.0}
      schY={-6.8}
      pcbX={9.6}
      pcbY={10.0}
      pcbRotation={0}
    />

    <resistor
      name="R_EN_PU"
      resistance="100kohm"
      manufacturerPartNumber="0805W8F1003T5E"
      supplierPartNumbers={{ jlcpcb: ["C149504"] }}
      footprint="0805"
      schRotation={270}
      schSectionName="Load Sharing & LDO"
      schX={6.0}
      schY={-4.8}
      pcbX={9.6}
      pcbY={-4.4}
      pcbRotation={0}
    />

    <capacitor
      name="C_LDO_IN"
      capacitance="1uF"
      manufacturerPartNumber="CL21B105KBFNNNE"
      supplierPartNumbers={{ jlcpcb: ["C28323"] }}
      footprint="0805"
      schRotation={270}
      schSectionName="Load Sharing & LDO"
      schX={6.0}
      schY={-2.5}
      pcbX={9.6}
      pcbY={-1.2}
      pcbRotation={0}
    />

    <capacitor
      name="C_LDO_OUT"
      capacitance="10uF"
      manufacturerPartNumber="CL21A106KAYNNNE"
      supplierPartNumbers={{ jlcpcb: ["C15850"] }}
      footprint="0805"
      schRotation={270}
      schSectionName="Load Sharing & LDO"
      schX={11.0}
      schY={-5.0}
      pcbX={9.6}
      pcbY={6.6}
      pcbRotation={0}
    />

    <capacitor
      name="C_3V3_BULK"
      capacitance="22uF"
      manufacturerPartNumber="CL21A226MAQNNNE"
      supplierPartNumbers={{ jlcpcb: ["C45783"] }}
      footprint="0805"
      schRotation={270}
      schSectionName="Load Sharing & LDO"
      schX={12.75}
      schY={-5.0}
      pcbX={2.0}
      pcbY={1.8}
      pcbRotation={0}
    />

    {/* Switched zero-drain battery voltage sense divider (D2_GPIO2 enable -> D1_GPIO1 ADC) */}
    <mosfet
      name="Q4"
      manufacturerPartNumber="AO3401A"
      supplierPartNumbers={{ jlcpcb: ["C15127"] }}
      channelType="p"
      mosfetMode="enhancement"
      footprint="sot23_w2.4mm_p0.95mm_pl0.8mm_pw0.8mm"
      pinLabels={{ pin1: "gate", pin2: "source", pin3: "drain" }}
      schSectionName="Battery Sense"
      schX={-7.2}
      schY={-4.5}
      pcbX={-18.5}
      pcbY={-1.4}
    />

    <mosfet
      name="Q5"
      manufacturerPartNumber="AO3400A"
      supplierPartNumbers={{ jlcpcb: ["C20917"] }}
      channelType="n"
      mosfetMode="enhancement"
      footprint="sot23_w2.4mm_p0.95mm_pl0.8mm_pw0.8mm"
      pinLabels={{ pin1: "gate", pin2: "source", pin3: "drain" }}
      schSectionName="Battery Sense"
      schX={-9.5}
      schY={-6.5}
      pcbX={-13.8}
      pcbY={-1.4}
    />

    <resistor
      name="R_BAT_PU"
      resistance="100kohm"
      manufacturerPartNumber="0805W8F1003T5E"
      supplierPartNumbers={{ jlcpcb: ["C149504"] }}
      footprint="0805"
      schRotation={270}
      schSectionName="Battery Sense"
      schX={-9.5}
      schY={-3.5}
      pcbX={-13.2}
      pcbY={-5.2}
      pcbRotation={90}
    />

    <resistor
      name="R_BAT_EN_PD"
      resistance="100kohm"
      manufacturerPartNumber="0805W8F1003T5E"
      supplierPartNumbers={{ jlcpcb: ["C149504"] }}
      footprint="0805"
      schRotation={270}
      schSectionName="Battery Sense"
      schX={-11.5}
      schY={-6.5}
      pcbX={-15.2}
      pcbY={-5.2}
      pcbRotation={90}
    />

    <resistor
      name="R_BAT_TOP"
      resistance="10kohm"
      manufacturerPartNumber="0805W8F1002T5E"
      supplierPartNumbers={{ jlcpcb: ["C17414"] }}
      footprint="0805"
      schRotation={270}
      schSectionName="Battery Sense"
      schX={-5.0}
      schY={-4.0}
      pcbX={-12.5}
      pcbY={9.4}
      pcbRotation={90}
    />

    <resistor
      name="R_BAT_BOT"
      resistance="10kohm"
      manufacturerPartNumber="0805W8F1002T5E"
      supplierPartNumbers={{ jlcpcb: ["C17414"] }}
      footprint="0805"
      schRotation={270}
      schSectionName="Battery Sense"
      schX={-5.0}
      schY={-6.8}
      pcbX={-12.5}
      pcbY={12.8}
      pcbRotation={90}
    />

    <capacitor
      name="C_BAT_ADC"
      capacitance="100nF"
      manufacturerPartNumber="CC0805KRX7R9BB104"
      supplierPartNumbers={{ jlcpcb: ["C49678"] }}
      footprint="0805"
      schRotation={270}
      schSectionName="Battery Sense"
      schX={-3.2}
      schY={-6.8}
      pcbX={-15.4}
      pcbY={10.2}
      pcbRotation={90}
    />

    {/* LED garland low-side MOSFET driver */}
    <resistor
      name="R1"
      resistance="220ohm"
      manufacturerPartNumber="0805W8F2200T5E"
      supplierPartNumbers={{ jlcpcb: ["C17557"] }}
      footprint="0805"
      schSectionName="LED Driver"
      schX={7.8}
      schY={4.5}
      pcbX={9.2}
      pcbY={-10.0}
      pcbRotation={0}
    />

    <resistor
      name="R2"
      resistance="10kohm"
      manufacturerPartNumber="0805W8F1002T5E"
      supplierPartNumbers={{ jlcpcb: ["C17414"] }}
      footprint="0805"
      schRotation={270}
      schSectionName="LED Driver"
      schX={9.0}
      schY={2.5}
      pcbX={9.2}
      pcbY={-7.2}
      pcbRotation={0}
    />

    <mosfet
      name="Q1"
      manufacturerPartNumber="AO3400A"
      supplierPartNumbers={{ jlcpcb: ["C20917"] }}
      channelType="n"
      mosfetMode="enhancement"
      footprint="sot23_w2.4mm_p0.95mm_pl0.8mm_pw0.8mm"
      pinLabels={{ pin1: "gate", pin2: "source", pin3: "drain" }}
      schSectionName="LED Driver"
      schX={10.5}
      schY={3.8}
      pcbX={13.5}
      pcbY={-8.2}
      pcbRotation={0}
    />

    <switch
      name="SW2"
      type="spdt"
      manufacturerPartNumber="SK12D07VG4"
      supplierPartNumbers={{ jlcpcb: ["C393937"] }}
      noConnect={["pin3"]}
      schSectionName="LED Driver"
      schX={9.2}
      schY={7.0}
      pcbX={-9.5}
      pcbY={-12.0}
      doNotPlace
      footprint={
        <footprint
          insertionDirection="from_above"
          cutoutApertureDirection="from_bottom"
        >
          <platedhole
            shape="circle"
            portHints={["1"]}
            pcbX={-2}
            pcbY={0}
            holeDiameter="0.9mm"
            outerDiameter="1.5mm"
          />
          <platedhole
            shape="circle"
            portHints={["2"]}
            pcbX={0}
            pcbY={0}
            holeDiameter="0.9mm"
            outerDiameter="1.5mm"
          />
          <platedhole
            shape="circle"
            portHints={["3"]}
            pcbX={2}
            pcbY={0}
            holeDiameter="0.9mm"
            outerDiameter="1.5mm"
          />
          <platedhole
            shape="pill"
            pcbX={-4.15}
            pcbY={0}
            holeWidth="0.9mm"
            holeHeight="1.7mm"
            outerWidth="1.6mm"
            outerHeight="2.4mm"
          />
          <platedhole
            shape="pill"
            pcbX={4.15}
            pcbY={0}
            holeWidth="0.9mm"
            holeHeight="1.7mm"
            outerWidth="1.6mm"
            outerHeight="2.4mm"
          />
          <silkscreenpath
            route={[
              { x: -4.35, y: 2.2 },
              { x: 4.35, y: 2.2 },
              { x: 4.35, y: -2.2 },
              { x: -4.35, y: -2.2 },
              { x: -4.35, y: 2.2 },
            ]}
          />
          <silkscreenpath
            route={[
              { x: -2.0, y: -2.2 },
              { x: -2.0, y: -4.85 },
              { x: 0, y: -4.85 },
              { x: 0, y: -2.2 },
            ]}
          />
          <courtyardrect width="9.9mm" height="5.0mm" pcbX={0} pcbY={0} />
        </footprint>
      }
    />

    {/* Parallel 10ohm 1206 (Basic) -> 5.0ohm / 0.5W LED current limit */}
    <resistor
      name="R3A"
      resistance="10ohm"
      manufacturerPartNumber="1206W4F100JT5E"
      supplierPartNumbers={{ jlcpcb: ["C17903"] }}
      footprint="1206"
      schRotation={-90}
      schSectionName="LED Driver"
      schX={11.0}
      schY={6.2}
      pcbX={15.5}
      pcbY={10.3}
    />

    <resistor
      name="R3B"
      resistance="10ohm"
      manufacturerPartNumber="1206W4F100JT5E"
      supplierPartNumbers={{ jlcpcb: ["C17903"] }}
      footprint="1206"
      schRotation={-90}
      schSectionName="LED Driver"
      schX={12.3}
      schY={6.2}
      pcbX={15.5}
      pcbY={7.8}
    />

    {/* Reverse flyback/ESD clamp across J_LED */}
    <diode
      name="D2"
      manufacturerPartNumber="B5819W"
      supplierPartNumbers={{ jlcpcb: ["C8598"] }}
      footprint="sod123_p3.4mm_pl1.2mm_pw0.95mm"
      pinLabels={{ pin1: "cathode", pin2: "anode" }}
      schRotation={90}
      schSectionName="LED Driver"
      schX={12.3}
      schY={3.8}
      pcbX={15.0}
      pcbY={-4.5}
      pcbRotation={180}
    />

    <connector
      name="J_LED"
      manufacturerPartNumber="KF350-3.5-2P"
      supplierPartNumbers={{ jlcpcb: ["C474892"] }}
      footprint="kicad:TerminalBlock_Phoenix/TerminalBlock_Phoenix_PT-1,5-2-3.5-H_1x02_P3.50mm_Horizontal"
      pinLabels={{ pin1: "LED_POS", pin2: "LED_NEG" }}
      schPinArrangement={{
        leftSide: { direction: "top-to-bottom", pins: ["LED_POS", "LED_NEG"] },
      }}
      schSectionName="LED Driver"
      schX={14.0}
      schY={5.0}
      pcbX={17}
      pcbY={0.5}
      pcbRotation={90}
      doNotPlace
    >
      <footprint insertionDirection="from_bottom" />
    </connector>

    {/* Battery input through disconnect switch and reverse-polarity guard to VBAT rail */}
    <trace
      name="BAT_RAW"
      from=".J_BAT > .BAT_RAW"
      to=".SW1 > .pin1"
      thickness="0.6mm"
    />
    <trace
      name="BAT_SW"
      from=".SW1 > .pin2"
      to=".Q6 > .drain"
      thickness="0.6mm"
    />
    <trace from=".Q6 > .source" to="net.VBAT" />
    <trace from=".Q6 > .gate" to="net.GND" />
    <trace from=".J_BAT > .GND" to="net.GND" />

    {/* XIAO female header power & signal ties */}
    <trace from=".J_XIAO_R > .5V" to="net.VUSB" />
    <trace from=".J_XIAO_R > .GND" to="net.GND" />
    <trace from=".J_XIAO_R > .3V3" to="net.V3V3" />
    <trace name="LED_PWM" from=".J_XIAO_L > .D0_GPIO0" to=".R1 > .pin1" />

    {/* Onboard LiPo charger (MCP73831) */}
    <trace from=".U_CHG > .VDD" to="net.VUSB" />
    <trace from=".U_CHG > .VSS" to="net.GND" />
    <trace from=".U_CHG > .VBAT" to="net.VBAT" />
    <trace name="CHG_PROG" from=".U_CHG > .PROG" to=".R_PROG > .pin1" />
    <trace from=".R_PROG > .pin2" to="net.GND" />
    <trace from=".C_CHG_IN > .pin1" to="net.VUSB" />
    <trace from=".C_CHG_IN > .pin2" to="net.GND" />
    <trace from=".C_CHG_BAT > .pin1" to="net.VBAT" />
    <trace from=".C_CHG_BAT > .pin2" to="net.GND" />
    <trace name="CHG_LED_VDD" from=".R_CHG_LED > .pin1" to=".U_CHG > .VDD" />
    <trace
      name="CHG_LED_ANODE"
      from=".R_CHG_LED > .pin2"
      to=".LED_CHG > .anode"
    />
    <trace name="CHG_STAT" from=".LED_CHG > .cathode" to=".U_CHG > .STAT" />

    {/* Power-path load sharing: D1 blocks VUSB backfeed; Q2 drain=VBAT, source=VSYS */}
    <trace from=".D1 > .anode" to="net.VUSB" />
    <trace from=".D1 > .cathode" to="net.VSYS" />
    <trace from=".Q2 > .gate" to="net.VUSB" />
    <trace from=".Q2 > .drain" to="net.VBAT" />
    <trace from=".Q2 > .source" to="net.VSYS" />
    <trace from=".R_USB_PD > .pin1" to="net.VUSB" />
    <trace from=".R_USB_PD > .pin2" to="net.GND" />

    {/* Battery-mode 3.3V LDO disabled whenever VUSB is high */}
    <trace from=".U_LDO > .VIN" to="net.VSYS" />
    <trace from=".U_LDO > .GND" to="net.GND" />
    <trace from=".U_LDO > .VOUT" to="net.V3V3" />
    <trace from=".R_EN_PU > .pin1" to="net.VSYS" />
    <trace name="LDO_EN_PU" from=".R_EN_PU > .pin2" to=".U_LDO > .EN" />
    <trace name="LDO_EN_DRV" from=".Q3 > .drain" to=".U_LDO > .EN" />
    <trace from=".Q3 > .gate" to="net.VUSB" />
    <trace from=".Q3 > .source" to="net.GND" />
    <trace from=".C_LDO_IN > .pin1" to="net.VSYS" />
    <trace from=".C_LDO_IN > .pin2" to="net.GND" />
    <trace from=".C_LDO_OUT > .pin1" to="net.V3V3" />
    <trace from=".C_LDO_OUT > .pin2" to="net.GND" />
    <trace from=".C_3V3_BULK > .pin1" to="net.V3V3" />
    <trace from=".C_3V3_BULK > .pin2" to="net.GND" />

    {/* Switched battery voltage sense divider: D2_GPIO2 high enables Q5->Q4, D1_GPIO1 reads VBAT/2 */}
    <trace from=".Q4 > .source" to="net.VBAT" />
    <trace name="BAT_SENSE_SRC" from=".R_BAT_PU > .pin1" to=".Q4 > .source" />
    <trace name="BAT_SENSE_PU" from=".R_BAT_PU > .pin2" to=".Q4 > .gate" />
    <trace name="BAT_SENSE_GATE" from=".Q5 > .drain" to=".Q4 > .gate" />
    <trace from=".Q5 > .source" to="net.GND" />
    <trace from=".J_XIAO_L > .D2_GPIO2" to="net.BAT_SENSE_EN" />
    <trace from=".Q5 > .gate" to="net.BAT_SENSE_EN" />
    <trace name="BAT_SENSE_PD" from=".R_BAT_EN_PD > .pin1" to=".Q5 > .gate" />
    <trace from=".R_BAT_EN_PD > .pin2" to="net.GND" />
    <trace name="BAT_SENSE_SW" from=".Q4 > .drain" to=".R_BAT_TOP > .pin1" />
    <trace
      name="BAT_ADC"
      from=".R_BAT_TOP > .pin2"
      to=".J_XIAO_L > .D1_GPIO1"
    />
    <trace
      name="BAT_DIV_MID"
      from=".R_BAT_TOP > .pin2"
      to=".R_BAT_BOT > .pin1"
    />
    <trace from=".R_BAT_BOT > .pin2" to="net.GND" />
    <trace
      name="BAT_ADC_FILT"
      from=".R_BAT_TOP > .pin2"
      to=".C_BAT_ADC > .pin1"
    />
    <trace from=".C_BAT_ADC > .pin2" to="net.GND" />

    {/* LED garland driver fed from VSYS through SW2 cutoff switch */}
    <trace from="net.VSYS" to=".SW2 > .pin1" />
    <trace
      name="LED_SW_OUT_B"
      from=".SW2 > .pin2"
      to=".R3B > .pin1"
      thickness="0.5mm"
      pcbPath={[
        { x: 0, y: 2.0 },
        { x: 16.0, y: 2.0 },
        { x: 16.0, y: 6.4 },
        { x: 21.5, y: 6.4 },
        { x: 21.5, y: 10.0 },
        { x: 22.3, y: 10.8 },
        { x: 22.3, y: 18.6 },
      ]}
    />
    <trace
      name="LED_SW_OUT_A"
      from=".R3B > .pin1"
      to=".R3A > .pin1"
      thickness="0.5mm"
    />
    <trace
      name="LED_POS_A"
      from=".R3A > .pin2"
      to=".J_LED > .LED_POS"
      thickness="0.5mm"
    />
    <trace
      name="LED_POS_B"
      from=".R3B > .pin2"
      to=".J_LED > .LED_POS"
      thickness="0.5mm"
    />
    <trace
      name="LED_FLYBACK_K"
      from=".D2 > .cathode"
      to=".J_LED > .LED_POS"
      thickness="0.5mm"
    />
    <trace
      name="LED_FLYBACK_A"
      from=".D2 > .anode"
      to=".J_LED > .LED_NEG"
      thickness="0.5mm"
    />
    <trace
      name="LED_NEG"
      from=".J_LED > .LED_NEG"
      to=".Q1 > .drain"
      thickness="0.6mm"
    />
    <trace from=".Q1 > .source" to="net.GND" />
    <trace name="LED_GATE" from=".R1 > .pin2" to=".Q1 > .gate" />
    <trace name="LED_GATE_PD" from=".R1 > .pin2" to=".R2 > .pin1" />
    <trace from=".R2 > .pin2" to="net.GND" />
  </board>
);
