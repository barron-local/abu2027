import type { EngRobotType } from './partsCatalog.ts';

/**
 * Clean Engineering Electrical Power & Signal Architecture Diagram (SVG)
 * compliant with ABU Robocon 2027 V1.1 §11.10–11.13 & §12.2.
 */
export function ElectricalSchematic({ robot, voltage }: { robot: EngRobotType; voltage: number }) {
  const driveCount = robot === 'BR' ? '8× Drive Motors' : '4× Drive Motors';
  return (
    <div className="elec-schematic">
      <div className="elec-head">
        <strong>ELECTRICAL BLOCK DIAGRAM ({robot})</strong>
        <span>Rule §11.12 ≤ 24V nom • §11.13 ≤ 42V max</span>
      </div>
      <svg viewBox="0 0 640 240" className="elec-svg" role="img" aria-label="Electrical power and control wiring diagram">
        <defs>
          <marker id="arrRed" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 0 L 10 5 L 0 10 z" fill="#ef4444" />
          </marker>
          <marker id="arrCyan" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 0 L 10 5 L 0 10 z" fill="#38bdf8" />
          </marker>
        </defs>

        {/* Power Bus Lines (24V Red) */}
        <line x1="115" y1="55" x2="165" y2="55" stroke="#ef4444" strokeWidth="3" markerEnd="url(#arrRed)" />
        <line x1="275" y1="55" x2="325" y2="55" stroke="#ef4444" strokeWidth="3" markerEnd="url(#arrRed)" />
        <line x1="435" y1="55" x2="485" y2="55" stroke="#ef4444" strokeWidth="3" markerEnd="url(#arrRed)" />
        <path d="M 380 80 L 380 130 L 485 130" fill="none" stroke="#ef4444" strokeWidth="2.5" markerEnd="url(#arrRed)" />
        <path d="M 380 80 L 380 185 L 275 185" fill="none" stroke="#eab308" strokeWidth="2.2" />

        {/* Signal Lines (CAN/PWM/UART Cyan) */}
        <path d="M 220 185 L 220 130 L 325 130" fill="none" stroke="#38bdf8" strokeWidth="2" strokeDasharray="5 3" markerEnd="url(#arrCyan)" />
        <line x1="435" y1="130" x2="485" y2="185" stroke="#38bdf8" strokeWidth="2" strokeDasharray="5 3" markerEnd="url(#arrCyan)" />
        <line x1="115" y1="185" x2="165" y2="185" stroke="#a78bfa" strokeWidth="2" strokeDasharray="4 3" markerEnd="url(#arrCyan)" />

        {/* Nodes */}
        <rect x="15" y="30" width="100" height="50" rx="6" fill="#171b24" stroke="#eab308" strokeWidth="1.5" />
        <text x="65" y="51" fill="#fde047" fontSize="10" fontWeight="700" textAnchor="middle">BATTERY</text>
        <text x="65" y="66" fill="#94a3b8" fontSize="9" textAnchor="middle">{voltage.toFixed(1)}V LiPo/Fe</text>

        <rect x="165" y="30" width="110" height="50" rx="6" fill="#171b24" stroke="#ef4444" strokeWidth="1.5" />
        <text x="220" y="51" fill="#fca5a5" fontSize="10" fontWeight="700" textAnchor="middle">E-STOP (§12.2)</text>
        <text x="220" y="66" fill="#94a3b8" fontSize="9" textAnchor="middle">Main SSR / Relay</text>

        <rect x="325" y="30" width="110" height="50" rx="6" fill="#171b24" stroke="#f97316" strokeWidth="1.5" />
        <text x="380" y="51" fill="#fdba74" fontSize="10" fontWeight="700" textAnchor="middle">PDB + FUSES</text>
        <text x="380" y="66" fill="#94a3b8" fontSize="9" textAnchor="middle">40A / 20A Branch</text>

        <rect x="485" y="30" width="140" height="50" rx="6" fill="#171b24" stroke="#38bdf8" strokeWidth="1.5" />
        <text x="555" y="51" fill="#bae6fd" fontSize="10" fontWeight="700" textAnchor="middle">MOTOR DRIVERS</text>
        <text x="555" y="66" fill="#94a3b8" fontSize="9" textAnchor="middle">{driveCount}</text>

        <rect x="485" y="105" width="140" height="50" rx="6" fill="#171b24" stroke="#10b981" strokeWidth="1.5" />
        <text x="555" y="126" fill="#6ee7b7" fontSize="10" fontWeight="700" textAnchor="middle">ACTUATORS</text>
        <text x="555" y="141" fill="#94a3b8" fontSize="9" textAnchor="middle">Lift + Gripper + Wrist</text>

        <rect x="165" y="160" width="110" height="50" rx="6" fill="#171b24" stroke="#38bdf8" strokeWidth="1.5" />
        <text x="220" y="181" fill="#7dd3fc" fontSize="10" fontWeight="700" textAnchor="middle">MCU + BUCK 5V</text>
        <text x="220" y="196" fill="#94a3b8" fontSize="9" textAnchor="middle">STM32 / Teensy (TBD)</text>

        <rect x="15" y="160" width="100" height="50" rx="6" fill="#171b24" stroke="#a78bfa" strokeWidth="1.5" />
        <text x="65" y="181" fill="#ddd6fe" fontSize="10" fontWeight="700" textAnchor="middle">SENSORS</text>
        <text x="65" y="196" fill="#94a3b8" fontSize="9" textAnchor="middle">LiDAR / IMU / Enc</text>

        <rect x="485" y="165" width="140" height="45" rx="6" fill="#171b24" stroke="#64748b" strokeWidth="1.2" />
        <text x="555" y="185" fill="#e2e8f0" fontSize="9" fontWeight="700" textAnchor="middle">NO TR↔BR COMMS</text>
        <text x="555" y="199" fill="#94a3b8" fontSize="8" textAnchor="middle">Strict Rule §11.10</text>
      </svg>
    </div>
  );
}
