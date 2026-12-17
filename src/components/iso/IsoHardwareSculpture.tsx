import React from 'react';
import type { Entity } from '../../schema/atlas';
import { ISO_COS, ISO_SIN, hexToRgba, pointsToSvgPath, shadeHexColor, type IsoPoint } from './isoMath';

export type HardwareSculptureArchetype =
  | 'cpu-socket'
  | 'gpu-accelerator'
  | 'dram-dimm'
  | 'root-complex'
  | 'switch-fabric'
  | 'controller-asic'
  | 'nand-3d-stack'
  | 'capacitor-pmic'
  | 'queue-ring'
  | 'register-bank'
  | 'security-hsm'
  | 'bmc-module'
  | 'connector-phy'
  | 'software-stack'
  | 'hardware-module';

const ARCHETYPE_TOKEN_MAP: Record<string, HardwareSculptureArchetype> = {
  // CPU & compute sockets
  'cpu-socket': 'cpu-socket',
  cpu: 'cpu-socket',
  'processor-unit': 'cpu-socket',
  'compute-hardware': 'cpu-socket',
  'system-root': 'cpu-socket',

  // GPU & AI accelerator complexes
  'gpu-accelerator': 'gpu-accelerator',
  gpu: 'gpu-accelerator',
  accelerator: 'gpu-accelerator',

  // DRAM DIMMs & memory arrays
  'dram-dimm': 'dram-dimm',
  memory: 'dram-dimm',
  'memory-stick': 'dram-dimm',
  'memory-hardware': 'dram-dimm',
  'sram-buffer': 'dram-dimm',
  'memory-region': 'dram-dimm',

  // Root Complex & multi-port coherent hubs
  'root-complex': 'root-complex',
  router: 'root-complex',
  'interconnect-root': 'root-complex',
  'translation-hardware': 'root-complex',
  'interconnect-unit': 'root-complex',

  // Switch fabrics & crossbars
  'switch-fabric': 'switch-fabric',
  network: 'switch-fabric',
  'fabric-switch': 'switch-fabric',
  'fabric-root': 'switch-fabric',
  'arrow-left-right': 'switch-fabric',
  'share-2': 'switch-fabric',

  // Controller ASICs & silicon engines
  'controller-asic': 'controller-asic',
  chip: 'controller-asic',
  microchip: 'controller-asic',
  'circuit-board': 'controller-asic',
  'protocol-controller': 'controller-asic',
  'dma-engine': 'controller-asic',
  'ecc-hardware': 'controller-asic',
  'nand-interface': 'controller-asic',
  'firmware-engine': 'controller-asic',
  'background-engine': 'controller-asic',
  'integrity-engine': 'controller-asic',
  'command-extension': 'controller-asic',
  'coordination-engine': 'controller-asic',
  'memory-controller': 'controller-asic',
  'soc-root': 'controller-asic',

  // 3D NAND & HBF stacked wafer towers
  'hbf-cube': 'nand-3d-stack',
  'nand-3d-stack': 'nand-3d-stack',
  layers: 'nand-3d-stack',
  'hard-drive': 'nand-3d-stack',
  'hard-disk': 'nand-3d-stack',
  'square-stack': 'nand-3d-stack',
  database: 'nand-3d-stack',
  disc: 'nand-3d-stack',
  'nand-stack': 'nand-3d-stack',
  'nand-array': 'nand-3d-stack',
  'hbf-root': 'nand-3d-stack',
  'logic-die': 'nand-3d-stack',
  'media-package': 'nand-3d-stack',
  'media-die': 'nand-3d-stack',
  'media-plane': 'nand-3d-stack',
  'media-block': 'nand-3d-stack',
  'media-page': 'nand-3d-stack',
  'storage-root': 'nand-3d-stack',
  'storage-domain': 'nand-3d-stack',
  'storage-group': 'nand-3d-stack',
  'namespace-unit': 'nand-3d-stack',
  'storage-region': 'nand-3d-stack',
  'placement-subsystem': 'nand-3d-stack',
  'placement-group': 'nand-3d-stack',
  'placement-handle': 'nand-3d-stack',
  'placement-unit': 'nand-3d-stack',

  // PLP Capacitors & PMIC power/thermal units
  'capacitor-pmic': 'capacitor-pmic',
  'battery-charging': 'capacitor-pmic',
  battery: 'capacitor-pmic',
  zap: 'capacitor-pmic',
  thermometer: 'capacitor-pmic',
  'power-hardware': 'capacitor-pmic',
  'thermal-hardware': 'capacitor-pmic',
  'hardware-control': 'capacitor-pmic',
  'fault-injector': 'capacitor-pmic',
  'alert-triangle': 'capacitor-pmic',

  // Circular submission/completion ring buffers
  'queue-ring': 'queue-ring',
  'list-ordered': 'queue-ring',
  workflow: 'queue-ring',
  activity: 'queue-ring',
  'git-branch': 'queue-ring',
  'queue-structure': 'queue-ring',
  'queue-optimization': 'queue-ring',
  'telemetry-buffer': 'queue-ring',
  'event-mechanism': 'queue-ring',

  // Register banks & lookup tables
  'register-bank': 'register-bank',
  binary: 'register-bank',
  table: 'register-bank',
  grid: 'register-bank',
  'grid-3x3': 'register-bank',
  'layout-grid': 'register-bank',
  sliders: 'register-bank',
  settings: 'register-bank',
  cog: 'register-bank',
  'register-space': 'register-bank',
  'mapping-table': 'register-bank',
  'counter-bank': 'register-bank',
  'interrupt-table': 'register-bank',
  'interrupt-controller': 'register-bank',
  'log-page': 'register-bank',
  'log-subsystem': 'register-bank',
  'telemetry-table': 'register-bank',
  'telemetry-subsystem': 'register-bank',
  'firmware-unit': 'register-bank',
  'error-engine': 'register-bank',

  // Cryptographic HSMs & security enclaves
  'security-hsm': 'security-hsm',
  shield: 'security-hsm',
  'shield-check': 'security-hsm',
  lock: 'security-hsm',
  key: 'security-hsm',
  'key-round': 'security-hsm',
  'security-root': 'security-hsm',
  'security-interface': 'security-hsm',
  'security-processor': 'security-hsm',
  'security-provider': 'security-hsm',
  'crypto-engine': 'security-hsm',
  'attestation-engine': 'security-hsm',
  'policy-engine': 'security-hsm',
  'session-engine': 'security-hsm',

  // OOB / BMC management modules
  'bmc-module': 'bmc-module',
  server: 'bmc-module',
  gauge: 'bmc-module',
  eye: 'bmc-module',
  radio: 'bmc-module',
  'management-controller': 'bmc-module',
  'management-endpoint': 'bmc-module',
  'transport-engine': 'bmc-module',
  'management-store': 'bmc-module',
  'management-buffer': 'bmc-module',

  // Edge connectors & SerDes PHYs
  'connector-phy': 'connector-phy',
  cable: 'connector-phy',
  'phy-layer': 'connector-phy',
  'phy-controller': 'connector-phy',
  'endpoint-interface': 'connector-phy',
  'interconnect-tsv': 'connector-phy',
  'debug-interface': 'connector-phy',
  'protocol-layer': 'connector-phy',

  // Software & kernel layers
  'software-stack': 'software-stack',
  terminal: 'software-stack',
  'file-code': 'software-stack',
  folder: 'software-stack',
  globe: 'software-stack',
  'software-layer': 'software-stack',
  'kernel-subsystem': 'software-stack',
  'kernel-driver': 'software-stack',
};

function normalizeToken(raw: string | undefined | null): string {
  if (!raw) return '';
  return raw.trim().toLowerCase().replace(/[\s_]+/g, '-');
}

/**
 * Resolve generic 3D hardware sculpture archetype from `entity.visualArchetype ?? entity.iconType ?? entity.category`.
 */
export function resolveSculptureArchetype(
  entity: Pick<Entity, 'visualArchetype' | 'iconType' | 'category'>,
): HardwareSculptureArchetype {
  for (const candidate of [entity.visualArchetype, entity.iconType, entity.category]) {
    const token = normalizeToken(candidate);
    if (!token) continue;
    const exact = ARCHETYPE_TOKEN_MAP[token];
    if (exact) return exact;
  }
  return 'hardware-module';
}

/* ------------------------------------------------------------------------- */
/* Micro 2:1 Isometric Geometry Primitives                                   */
/* ------------------------------------------------------------------------- */

function ptIso(x: number, y: number, z = 0): IsoPoint {
  return {
    x: (x - y) * ISO_COS,
    y: (x + y) * ISO_SIN - z,
  };
}

function isoPrismPaths(x: number, y: number, w: number, h: number, z0: number, z1: number) {
  const top = pointsToSvgPath(
    [ptIso(x, y, z1), ptIso(x + w, y, z1), ptIso(x + w, y + h, z1), ptIso(x, y + h, z1)],
    true,
  );
  const left = pointsToSvgPath(
    [ptIso(x, y + h, z1), ptIso(x + w, y + h, z1), ptIso(x + w, y + h, z0), ptIso(x, y + h, z0)],
    true,
  );
  const right = pointsToSvgPath(
    [ptIso(x + w, y + h, z1), ptIso(x + w, y, z1), ptIso(x + w, y, z0), ptIso(x + w, y + h, z0)],
    true,
  );
  return { top, left, right };
}

function isoLinePath(x1: number, y1: number, x2: number, y2: number, z: number): string {
  return pointsToSvgPath([ptIso(x1, y1, z), ptIso(x2, y2, z)], false);
}

interface PrismProps {
  x: number;
  y: number;
  w: number;
  h: number;
  z0: number;
  z1: number;
  topFill: string;
  leftFill: string;
  rightFill: string;
  stroke?: string;
  strokeWidth?: number;
  opacity?: number;
}

const MicroPrism: React.FC<PrismProps> = ({
  x,
  y,
  w,
  h,
  z0,
  z1,
  topFill,
  leftFill,
  rightFill,
  stroke = 'rgba(15, 23, 42, 0.45)',
  strokeWidth = 0.55,
  opacity = 1,
}) => {
  const { top, left, right } = isoPrismPaths(x, y, w, h, z0, z1);
  return (
    <g opacity={opacity}>
      {z1 > z0 && (
        <>
          <path d={left} fill={leftFill} stroke={stroke} strokeWidth={strokeWidth} strokeLinejoin="round" />
          <path d={right} fill={rightFill} stroke={stroke} strokeWidth={strokeWidth} strokeLinejoin="round" />
        </>
      )}
      <path d={top} fill={topFill} stroke={stroke} strokeWidth={strokeWidth} strokeLinejoin="round" />
    </g>
  );
};

export interface IsoHardwareSculptureProps {
  entity: Pick<Entity, 'visualArchetype' | 'iconType' | 'category' | 'zoneColor'>;
  accentColor?: string;
  theme: 'light' | 'dark';
  scale?: number;
  isHighlighted?: boolean;
}

export const IsoHardwareSculpture: React.FC<IsoHardwareSculptureProps> = React.memo(
  ({ entity, accentColor, theme, scale = 1, isHighlighted = false }) => {
    const archetype = resolveSculptureArchetype(entity);
    const accent = accentColor || entity.zoneColor || '#3B82F6';
    const brightAccent = shadeHexColor(accent, theme === 'dark' ? 0.35 : 0.15);
    const deepAccent = shadeHexColor(accent, -0.35);

    // Common hardware materials
    const pcbTop = theme === 'dark' ? '#0F3D33' : '#134E4A';
    const pcbLeft = '#0B2F28';
    const pcbRight = '#06201B';
    const siliconTop = theme === 'dark' ? '#1E293B' : '#334155';
    const siliconLeft = '#0F172A';
    const siliconRight = '#020617';
    const metalTop = theme === 'dark' ? '#CBD5E1' : '#E2E8F0';
    const metalLeft = theme === 'dark' ? '#94A3B8' : '#CBD5E1';
    const metalRight = theme === 'dark' ? '#64748B' : '#94A3B8';
    const gold = '#FBBF24';
    const goldDark = '#D97706';
    const rimStroke = isHighlighted ? brightAccent : 'rgba(15, 23, 42, 0.55)';

    return (
      <g transform={`scale(${scale.toFixed(3)})`} pointerEvents="none">
        {archetype === 'cpu-socket' && (
          <>
            {/* Multi-layer PCB organic substrate */}
            <MicroPrism
              x={-13}
              y={-13}
              w={26}
              h={26}
              z0={0}
              z1={2.6}
              topFill={pcbTop}
              leftFill={pcbLeft}
              rightFill={pcbRight}
              stroke={rimStroke}
            />
            {/* Gold LGA pin rim contacts along front edges */}
            {[-9, -5, -1, 3, 7, 11].map((t) => {
              const pL = ptIso(t, 13, 0.8);
              const pR = ptIso(13, t, 0.8);
              return (
                <React.Fragment key={t}>
                  <circle cx={pL.x} cy={pL.y} r={0.85} fill={gold} />
                  <circle cx={pR.x} cy={pR.y} r={0.85} fill={goldDark} />
                </React.Fragment>
              );
            })}
            {/* Stepped brushed-metal IHS flange */}
            <MicroPrism
              x={-9.8}
              y={-9.8}
              w={19.6}
              h={19.6}
              z0={2.6}
              z1={5.2}
              topFill={metalLeft}
              leftFill={metalRight}
              rightFill="#475569"
            />
            {/* Upper IHS heatspreader plateau */}
            <MicroPrism
              x={-7.4}
              y={-7.4}
              w={14.8}
              h={14.8}
              z0={5.2}
              z1={7.8}
              topFill={metalTop}
              leftFill={metalLeft}
              rightFill={metalRight}
              stroke={hexToRgba(accent, 0.65)}
            />
            {/* Multi-core die grid lines etched on IHS */}
            <path
              d={[
                isoLinePath(-5.2, -1.8, 5.2, -1.8, 8.0),
                isoLinePath(-5.2, 1.8, 5.2, 1.8, 8.0),
                isoLinePath(-1.8, -5.2, -1.8, 5.2, 8.0),
                isoLinePath(1.8, -5.2, 1.8, 5.2, 8.0),
              ].join(' ')}
              stroke={accent}
              strokeWidth={0.85}
              opacity={0.9}
            />
            {/* Pin-1 gold corner fiducial */}
            <circle cx={ptIso(-10.5, 10.5, 2.8).x} cy={ptIso(-10.5, 10.5, 2.8).y} r={1.1} fill={gold} />
          </>
        )}

        {archetype === 'gpu-accelerator' && (
          <>
            {/* Wide CoWoS silicon interposer base */}
            <MicroPrism
              x={-15}
              y={-12.5}
              w={30}
              h={25}
              z0={0}
              z1={2.4}
              topFill={siliconTop}
              leftFill={siliconLeft}
              rightFill={siliconRight}
              stroke={goldDark}
            />
            {/* Copper heatsink cooling fins along back rail */}
            {[-12, -7, -2, 3, 8].map((fx) => (
              <MicroPrism
                key={fx}
                x={fx}
                y={-11.5}
                w={2.8}
                h={3.2}
                z0={2.4}
                z1={7.4}
                topFill={gold}
                leftFill={goldDark}
                rightFill="#92400E"
                strokeWidth={0.35}
              />
            ))}
            {/* Back pair of 3D HBM3e cube towers */}
            {[-13.5, 8.2].map((hx) =>
              [0, 1, 2].map((tier) => (
                <MicroPrism
                  key={`hb-b-${hx}-${tier}`}
                  x={hx}
                  y={-6.8}
                  w={5.2}
                  h={6.8}
                  z0={2.4 + tier * 2.1}
                  z1={4.2 + tier * 2.1}
                  topFill={tier === 2 ? brightAccent : shadeHexColor(accent, -0.25)}
                  leftFill={deepAccent}
                  rightFill={siliconRight}
                  strokeWidth={0.4}
                />
              )),
            )}
            {/* Central gleaming GPU compute die */}
            <MicroPrism
              x={-6.8}
              y={-6.5}
              w={13.6}
              h={16.5}
              z0={2.4}
              z1={7.6}
              topFill="#0F172A"
              leftFill="#1E293B"
              rightFill="#020617"
              stroke={brightAccent}
              strokeWidth={0.75}
            />
            {/* Tensor SM execution grid on central die */}
            <path
              d={[
                isoLinePath(-4.8, -2, 4.8, -2, 7.8),
                isoLinePath(-4.8, 2.2, 4.8, 2.2, 7.8),
                isoLinePath(-4.8, 6.4, 4.8, 6.4, 7.8),
                isoLinePath(-1.6, -4.8, -1.6, 8.4, 7.8),
                isoLinePath(1.6, -4.8, 1.6, 8.4, 7.8),
              ].join(' ')}
              stroke={brightAccent}
              strokeWidth={0.75}
              opacity={0.92}
            />
            {/* Front pair of 3D HBM3e cube towers */}
            {[-13.5, 8.2].map((hx) =>
              [0, 1, 2].map((tier) => (
                <MicroPrism
                  key={`hb-f-${hx}-${tier}`}
                  x={hx}
                  y={2.0}
                  w={5.2}
                  h={6.8}
                  z0={2.4 + tier * 2.1}
                  z1={4.2 + tier * 2.1}
                  topFill={tier === 2 ? brightAccent : shadeHexColor(accent, -0.25)}
                  leftFill={deepAccent}
                  rightFill={siliconRight}
                  strokeWidth={0.4}
                />
              )),
            )}
          </>
        )}

        {archetype === 'dram-dimm' && (
          <>
            {/* Dual DIMM retention socket rails & upright angled PCB sticks */}
            {[-5.5, 3.5].map((sy) => (
              <React.Fragment key={sy}>
                {/* Slot base */}
                <MicroPrism
                  x={-13.5}
                  y={sy - 1.5}
                  w={27}
                  h={4.2}
                  z0={0}
                  z1={2.2}
                  topFill={metalLeft}
                  leftFill={siliconLeft}
                  rightFill={siliconRight}
                />
                {/* Gold edge-connector fingers */}
                {[-10, -6, -2, 2, 6, 10].map((gx) => (
                  <MicroPrism
                    key={gx}
                    x={gx}
                    y={sy - 0.3}
                    w={2.0}
                    h={1.8}
                    z0={2.0}
                    z1={3.4}
                    topFill={gold}
                    leftFill={gold}
                    rightFill={goldDark}
                    strokeWidth={0.25}
                  />
                ))}
                {/* Upright isometric DIMM PCB stick */}
                <MicroPrism
                  x={-12.5}
                  y={sy - 0.5}
                  w={25}
                  h={2.2}
                  z0={3.2}
                  z1={13.5}
                  topFill={brightAccent}
                  leftFill={pcbTop}
                  rightFill={pcbRight}
                  stroke={rimStroke}
                />
                {/* Dark DRAM IC packages mounted on the DIMM face */}
                {[-10, -4.5, 1.5, 7].map((cx) => (
                  <MicroPrism
                    key={cx}
                    x={cx}
                    y={sy + 1.5}
                    w={3.8}
                    h={0.9}
                    z0={4.8}
                    z1={11.6}
                    topFill={siliconTop}
                    leftFill="#0F172A"
                    rightFill="#020617"
                    stroke={hexToRgba(brightAccent, 0.5)}
                    strokeWidth={0.35}
                  />
                ))}
              </React.Fragment>
            ))}
          </>
        )}

        {archetype === 'root-complex' && (
          <>
            {/* 4-way isometric I/O port tongues (N, S, E, W) */}
            <MicroPrism x={-4.5} y={-15.5} w={9} h={4} z0={0} z1={2.4} topFill={gold} leftFill={goldDark} rightFill="#92400E" />
            <MicroPrism x={-15.5} y={-4.5} w={4} h={9} z0={0} z1={2.4} topFill={gold} leftFill={goldDark} rightFill="#92400E" />
            <MicroPrism x={11.5} y={-4.5} w={4} h={9} z0={0} z1={2.4} topFill={gold} leftFill={goldDark} rightFill="#92400E" />
            <MicroPrism x={-4.5} y={11.5} w={9} h={4} z0={0} z1={2.4} topFill={gold} leftFill={goldDark} rightFill="#92400E" />

            {/* Silicon hub base carrier */}
            <MicroPrism
              x={-12}
              y={-12}
              w={24}
              h={24}
              z0={0}
              z1={3.4}
              topFill={siliconTop}
              leftFill={siliconLeft}
              rightFill={siliconRight}
              stroke={rimStroke}
            />
            {/* Elevated crossbar silicon core */}
            <MicroPrism
              x={-7.8}
              y={-7.8}
              w={15.6}
              h={15.6}
              z0={3.4}
              z1={7.6}
              topFill={shadeHexColor(accent, -0.45)}
              leftFill={deepAccent}
              rightFill={siliconRight}
              stroke={brightAccent}
            />
            {/* Glowing 4-way crossbar matrix lines & central snoop hub */}
            <path
              d={[
                isoLinePath(-6.2, 0, 6.2, 0, 7.8),
                isoLinePath(0, -6.2, 0, 6.2, 7.8),
                isoLinePath(-4.5, -4.5, 4.5, 4.5, 7.8),
                isoLinePath(-4.5, 4.5, 4.5, -4.5, 7.8),
              ].join(' ')}
              stroke={brightAccent}
              strokeWidth={1.0}
            />
            <circle cx={ptIso(0, 0, 8.0).x} cy={ptIso(0, 0, 8.0).y} r={2.3} fill={gold} stroke={siliconRight} strokeWidth={0.6} />
          </>
        )}

        {archetype === 'switch-fabric' && (
          <>
            {/* Multi-lane switch crossbar chassis */}
            <MicroPrism
              x={-14.5}
              y={-11.5}
              w={29}
              h={23}
              z0={0}
              z1={6.2}
              topFill={siliconTop}
              leftFill={siliconLeft}
              rightFill={siliconRight}
              stroke={rimStroke}
            />
            {/* Upper switch matrix plate */}
            <MicroPrism
              x={-11}
              y={-8.5}
              w={22}
              h={17}
              z0={6.2}
              z1={7.5}
              topFill="#0F172A"
              leftFill={deepAccent}
              rightFill={siliconRight}
              stroke={hexToRgba(brightAccent, 0.7)}
            />
            {/* Parallel crossbar lane traces */}
            {[-5, -1.6, 1.8, 5.2].map((ly) => (
              <path
                key={`hl-${ly}`}
                d={isoLinePath(-9, ly, 9, ly, 7.7)}
                stroke={brightAccent}
                strokeWidth={0.85}
                opacity={0.9}
              />
            ))}
            {[-6, -2, 2, 6].map((lx) => (
              <path
                key={`vl-${lx}`}
                d={isoLinePath(lx, -6.8, lx, 6.8, 7.7)}
                stroke={gold}
                strokeWidth={0.65}
                opacity={0.75}
              />
            ))}
            {/* Front-left & front-right glowing port status LEDs */}
            {[-10, -5, 0, 5, 10].map((px, idx) => {
              const ledPt = ptIso(px, 11.5, 3.2);
              return (
                <circle
                  key={px}
                  cx={ledPt.x}
                  cy={ledPt.y}
                  r={1.05}
                  fill={idx % 2 === 0 ? '#34D399' : brightAccent}
                />
              );
            })}
          </>
        )}

        {archetype === 'controller-asic' && (
          <>
            {/* Dark BGA silicon package substrate */}
            <MicroPrism
              x={-13.5}
              y={-13.5}
              w={27}
              h={27}
              z0={0}
              z1={2.8}
              topFill="#1E293B"
              leftFill="#0F172A"
              rightFill="#020617"
              stroke={rimStroke}
            />
            {/* Gold perimeter bond pads */}
            {[-9, -4.5, 0, 4.5, 9].map((b) => {
              const p1 = ptIso(b, -11.6, 3.0);
              const p2 = ptIso(b, 11.6, 3.0);
              const p3 = ptIso(-11.6, b, 3.0);
              const p4 = ptIso(11.6, b, 3.0);
              return (
                <React.Fragment key={b}>
                  <circle cx={p1.x} cy={p1.y} r={0.75} fill={gold} />
                  <circle cx={p2.x} cy={p2.y} r={0.75} fill={gold} />
                  <circle cx={p3.x} cy={p3.y} r={0.75} fill={gold} />
                  <circle cx={p4.x} cy={p4.y} r={0.75} fill={gold} />
                </React.Fragment>
              );
            })}
            {/* 4 Exposed internal ASIC engine tiles (FE / DMA / ECC / Core) */}
            {[
              { x: -8.5, y: -8.5, fill: brightAccent },
              { x: 0.8, y: -8.5, fill: shadeHexColor(accent, 0.05) },
              { x: -8.5, y: 0.8, fill: shadeHexColor(accent, -0.12) },
              { x: 0.8, y: 0.8, fill: gold },
            ].map((tile, idx) => (
              <MicroPrism
                key={idx}
                x={tile.x}
                y={tile.y}
                w={7.7}
                h={7.7}
                z0={2.8}
                z1={6.6}
                topFill={tile.fill}
                leftFill={deepAccent}
                rightFill={siliconRight}
                stroke="#020617"
                strokeWidth={0.5}
              />
            ))}
          </>
        )}

        {archetype === 'nand-3d-stack' && (
          <>
            {/* Base Logic / Interposer Die */}
            <MicroPrism
              x={-12}
              y={-12}
              w={24}
              h={24}
              z0={0}
              z1={2.5}
              topFill={pcbTop}
              leftFill={pcbLeft}
              rightFill={pcbRight}
              stroke={goldDark}
            />
            {/* 5 Vertically Stacked 3D Wafer / Die Tiers with glowing active tier */}
            {[0, 1, 2, 3, 4].map((tier) => {
              const z0 = 3.2 + tier * 2.9;
              const z1 = z0 + 1.85;
              const isActiveTier = tier === 3;
              return (
                <React.Fragment key={tier}>
                  <MicroPrism
                    x={-9.6}
                    y={-9.6}
                    w={19.2}
                    h={19.2}
                    z0={z0}
                    z1={z1}
                    topFill={
                      isActiveTier
                        ? '#38BDF8'
                        : tier === 4
                          ? shadeHexColor(accent, 0.22)
                          : shadeHexColor(accent, -0.22 + tier * 0.06)
                    }
                    leftFill={isActiveTier ? '#0284C7' : deepAccent}
                    rightFill={isActiveTier ? '#0369A1' : siliconRight}
                    stroke={isActiveTier ? '#E0F2FE' : rimStroke}
                    strokeWidth={isActiveTier ? 0.85 : 0.45}
                  />
                </React.Fragment>
              );
            })}
            {/* Vertical TSV / Channel Pillars piercing front-left, front, and front-right edges */}
            {[
              [-9.6, 9.6],
              [0, 9.6],
              [9.6, 9.6],
              [9.6, 0],
              [9.6, -9.6],
            ].map(([px, py], i) => {
              const bot = ptIso(px, py, 2.5);
              const top = ptIso(px, py, 16.8);
              return (
                <line
                  key={i}
                  x1={bot.x}
                  y1={bot.y}
                  x2={top.x}
                  y2={top.y}
                  stroke={gold}
                  strokeWidth={1.15}
                  strokeLinecap="round"
                  opacity={0.92}
                />
              );
            })}
          </>
        )}

        {archetype === 'capacitor-pmic' && (
          <>
            {/* Power PMIC regulation plane */}
            <MicroPrism
              x={-13.5}
              y={-12.5}
              w={27}
              h={25}
              z0={0}
              z1={2.2}
              topFill={pcbTop}
              leftFill={pcbLeft}
              rightFill={pcbRight}
              stroke={rimStroke}
            />
            {/* Back ferrite VRM inductor choke cubes */}
            {[-10.5, 1.5].map((ix) => (
              <MicroPrism
                key={ix}
                x={ix}
                y={-9.5}
                w={8.5}
                h={7.5}
                z0={2.2}
                z1={7.2}
                topFill={siliconTop}
                leftFill={siliconLeft}
                rightFill={siliconRight}
                stroke={metalRight}
              />
            ))}
            {/* 3 Cylindrical Amber Polymer Tantalum Hold-Up Capacitors */}
            {[
              { cx: -7.5, cy: 4.5 },
              { cx: 0.5, cy: 4.5 },
              { cx: 8.5, cy: 4.5 },
            ].map((cap, idx) => {
              const bot = ptIso(cap.cx, cap.cy, 2.5);
              const top = ptIso(cap.cx, cap.cy, 12.2);
              const rX = 4.2;
              const rY = 2.4;
              return (
                <g key={idx}>
                  {/* Cylinder wall */}
                  <path
                    d={`M ${(top.x - rX).toFixed(2)} ${top.y.toFixed(2)} L ${(bot.x - rX).toFixed(2)} ${bot.y.toFixed(2)} A ${rX} ${rY} 0 0 0 ${(bot.x + rX).toFixed(2)} ${bot.y.toFixed(2)} L ${(top.x + rX).toFixed(2)} ${top.y.toFixed(2)} Z`}
                    fill={idx === 1 ? '#F59E0B' : '#D97706'}
                    stroke="#78350F"
                    strokeWidth={0.55}
                  />
                  {/* Metallic top cap */}
                  <ellipse
                    cx={top.x}
                    cy={top.y}
                    rx={rX}
                    ry={rY}
                    fill="#FDE68A"
                    stroke="#92400E"
                    strokeWidth={0.55}
                  />
                  {/* Polarity stripe */}
                  <line
                    x1={top.x - 1.8}
                    y1={top.y - 0.5}
                    x2={top.x + 1.8}
                    y2={top.y + 0.5}
                    stroke="#92400E"
                    strokeWidth={0.9}
                  />
                </g>
              );
            })}
          </>
        )}

        {archetype === 'queue-ring' && (
          <>
            {/* Base ring controller plate */}
            <MicroPrism
              x={-13.5}
              y={-13.5}
              w={27}
              h={27}
              z0={0}
              z1={2.0}
              topFill={siliconTop}
              leftFill={siliconLeft}
              rightFill={siliconRight}
              stroke={rimStroke}
            />
            {/* 8 Segmented 3D Isometric Circular Ring Buffer Slots */}
            {[0, 1, 2, 3, 4, 5, 6, 7].map((slotIdx) => {
              const angle = (slotIdx / 8) * Math.PI * 2;
              const sx = Math.cos(angle) * 7.8 - 2.3;
              const sy = Math.sin(angle) * 7.8 - 2.3;
              const isHead = slotIdx === 2;
              const isQueued = slotIdx === 1 || slotIdx === 3;
              return (
                <MicroPrism
                  key={slotIdx}
                  x={sx}
                  y={sy}
                  w={4.6}
                  h={4.6}
                  z0={2.0}
                  z1={isHead ? 7.8 : isQueued ? 5.6 : 4.2}
                  topFill={isHead ? '#38BDF8' : isQueued ? brightAccent : metalLeft}
                  leftFill={isHead ? '#0284C7' : deepAccent}
                  rightFill={siliconRight}
                  stroke={isHead ? '#FFFFFF' : rimStroke}
                  strokeWidth={isHead ? 0.8 : 0.45}
                />
              );
            })}
            {/* Central doorbell / pointer hub */}
            <circle cx={ptIso(0, 0, 4.2).x} cy={ptIso(0, 0, 4.2).y} r={2.2} fill={gold} stroke={siliconRight} strokeWidth={0.5} />
          </>
        )}

        {archetype === 'register-bank' && (
          <>
            {/* 3 Stepped 3D Isometric Bit-Register / Lookup Matrix Slabs */}
            {[
              { y: -11.5, z1: 10.2, activeCol: 1 },
              { y: -3.2, z1: 7.2, activeCol: 2 },
              { y: 5.1, z1: 4.4, activeCol: 0 },
            ].map((row, rIdx) => (
              <React.Fragment key={rIdx}>
                {[-11.5, -5.5, 0.5, 6.5].map((cx, cIdx) => {
                  const isBitSet = cIdx === row.activeCol || (rIdx === 1 && cIdx === 0);
                  return (
                    <MicroPrism
                      key={cIdx}
                      x={cx}
                      y={row.y}
                      w={5.2}
                      h={6.4}
                      z0={0}
                      z1={row.z1}
                      topFill={isBitSet ? brightAccent : metalTop}
                      leftFill={isBitSet ? deepAccent : metalRight}
                      rightFill={siliconLeft}
                      stroke={rimStroke}
                      strokeWidth={0.48}
                    />
                  );
                })}
              </React.Fragment>
            ))}
          </>
        )}

        {archetype === 'security-hsm' && (
          <>
            {/* Vaulted cryptographic enclave main body */}
            <MicroPrism
              x={-12}
              y={-12}
              w={24}
              h={24}
              z0={0}
              z1={7.2}
              topFill="#1E1B4B"
              leftFill="#0F172A"
              rightFill="#020617"
              stroke={brightAccent}
              strokeWidth={0.75}
            />
            {/* 4 Armored corner bolsters */}
            {[
              [-13, -13],
              [8.5, -13],
              [-13, 8.5],
              [8.5, 8.5],
            ].map(([bx, by], idx) => (
              <MicroPrism
                key={idx}
                x={bx}
                y={by}
                w={4.5}
                h={4.5}
                z0={0}
                z1={8.4}
                topFill={gold}
                leftFill={goldDark}
                rightFill="#78350F"
                strokeWidth={0.4}
              />
            ))}
            {/* Raised glowing cipher crest plate on top */}
            <MicroPrism
              x={-5.8}
              y={-5.8}
              w={11.6}
              h={11.6}
              z0={7.2}
              z1={9.4}
              topFill={brightAccent}
              leftFill={deepAccent}
              rightFill="#312E81"
              stroke="#FFFFFF"
              strokeWidth={0.55}
            />
            <circle cx={ptIso(0, 0, 9.8).x} cy={ptIso(0, 0, 9.8).y} r={1.8} fill="#FFFFFF" />
          </>
        )}

        {archetype === 'bmc-module' && (
          <>
            {/* OOB Mezzanine Controller Board */}
            <MicroPrism
              x={-13.5}
              y={-11.5}
              w={27}
              h={23}
              z0={0}
              z1={2.6}
              topFill={pcbTop}
              leftFill={pcbLeft}
              rightFill={pcbRight}
              stroke={rimStroke}
            />
            {/* BMC ARM SoC with dark heatsink */}
            <MicroPrism
              x={-10.5}
              y={-8.5}
              w={11}
              h={11}
              z0={2.6}
              z1={6.8}
              topFill={siliconTop}
              leftFill={siliconLeft}
              rightFill={siliconRight}
              stroke={brightAccent}
            />
            {/* Shielded metallic OOB RJ45 / MCTP Management Port Housing */}
            <MicroPrism
              x={2.5}
              y={-5.5}
              w={9.5}
              h={13}
              z0={2.6}
              z1={9.6}
              topFill={metalTop}
              leftFill={metalLeft}
              rightFill={metalRight}
              stroke="#334155"
            />
            {/* Dual heartbeat LEDs (emerald & amber) */}
            <circle cx={ptIso(-7, 7.5, 3.0).x} cy={ptIso(-7, 7.5, 3.0).y} r={1.3} fill="#34D399" />
            <circle cx={ptIso(-3, 7.5, 3.0).x} cy={ptIso(-3, 7.5, 3.0).y} r={1.3} fill={gold} />
          </>
        )}

        {archetype === 'connector-phy' && (
          <>
            {/* EDSFF / High-Speed Edge Connector Shroud */}
            <MicroPrism
              x={-14}
              y={-10.5}
              w={28}
              h={12}
              z0={0}
              z1={6.2}
              topFill={siliconTop}
              leftFill={siliconLeft}
              rightFill={siliconRight}
              stroke={rimStroke}
            />
            {/* Edge-card PCB tongue extending forward */}
            <MicroPrism
              x={-13}
              y={1.5}
              w={26}
              h={9.5}
              z0={0}
              z1={2.4}
              topFill={pcbTop}
              leftFill={pcbLeft}
              rightFill={pcbRight}
            />
            {/* Gleaming gold-finger EDSFF contact pads */}
            {[-10.5, -7, -3.5, 0, 3.5, 7, 10.5].map((gx) => (
              <MicroPrism
                key={gx}
                x={gx - 1.0}
                y={2.5}
                w={2.0}
                h={7.8}
                z0={2.4}
                z1={3.3}
                topFill={gold}
                leftFill={gold}
                rightFill={goldDark}
                strokeWidth={0.25}
              />
            ))}
          </>
        )}

        {archetype === 'software-stack' && (
          <>
            {/* 3 Floating Translucent Layered Software Plates */}
            {[
              { z0: 1.0, z1: 2.6, alpha: 0.48 },
              { z0: 5.4, z1: 7.0, alpha: 0.68 },
              { z0: 9.8, z1: 11.4, alpha: 0.9 },
            ].map((layer, idx) => (
              <MicroPrism
                key={idx}
                x={-11.5}
                y={-11.5}
                w={23}
                h={23}
                z0={layer.z0}
                z1={layer.z1}
                topFill={hexToRgba(brightAccent, layer.alpha)}
                leftFill={hexToRgba(accent, layer.alpha * 0.85)}
                rightFill={hexToRgba(deepAccent, layer.alpha)}
                stroke={idx === 2 ? '#FFFFFF' : brightAccent}
                strokeWidth={0.6}
              />
            ))}
            {/* Code / ring glyph lines on top floating plate */}
            <path
              d={[
                isoLinePath(-7.5, -4.5, 5.5, -4.5, 11.7),
                isoLinePath(-7.5, 0, 7.5, 0, 11.7),
                isoLinePath(-7.5, 4.5, 2.5, 4.5, 11.7),
              ].join(' ')}
              stroke="#FFFFFF"
              strokeWidth={1.1}
              strokeLinecap="round"
            />
          </>
        )}

        {archetype === 'hardware-module' && (
          <>
            {/* Multi-chip module substrate */}
            <MicroPrism
              x={-13}
              y={-13}
              w={26}
              h={26}
              z0={0}
              z1={2.6}
              topFill={pcbTop}
              leftFill={pcbLeft}
              rightFill={pcbRight}
              stroke={rimStroke}
            />
            {/* Dual silicon chiplets */}
            <MicroPrism
              x={-9.5}
              y={-8.5}
              w={8.5}
              h={17}
              z0={2.6}
              z1={6.8}
              topFill={brightAccent}
              leftFill={deepAccent}
              rightFill={siliconRight}
            />
            <MicroPrism
              x={1.0}
              y={-8.5}
              w={8.5}
              h={17}
              z0={2.6}
              z1={5.8}
              topFill={metalTop}
              leftFill={metalLeft}
              rightFill={metalRight}
            />
          </>
        )}
      </g>
    );
  },
);

IsoHardwareSculpture.displayName = 'IsoHardwareSculpture';
