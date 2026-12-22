import type { GlossaryTerm } from '../../schema/atlas';

export const glossary: GlossaryTerm[] = [
  // =========================================================================
  // 1. FLEXIBLE DATA PLACEMENT (FDP), WRITE/READ COMMANDS & DIRECTIVES
  // =========================================================================
  {
    id: 'gloss-nvme-fdp',
    term: 'FDP',
    aliases: ['Flexible Data Placement'],
    kind: 'protocol-concept',
    fullName: 'Flexible Data Placement',
    meaning:
      'Endurance-Group-scoped NVMe data placement framework that lets hosts direct writes to isolated Reclaim Units via Placement Identifiers (PIDs), preventing mixed-lifetime streams from colliding in the same flash erase block and driving Write Amplification toward 1.0.',
    bitsOrValues: 'Feature 1Dh (enable) · Directive 02h (Data Placement) · Logs 20h–23h',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 3.2.4 & Section 8.1.12',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 3.2.4 & Section 8.1.12 (p. 643)',
    relatedEntityIds: [
      'nvme-fdp-subsystem',
      'nvme-fdp-reclaim-group',
      'nvme-fdp-ruh',
      'nvme-fdp-reclaim-unit',
    ],
  },
  {
    id: 'gloss-nvme-cdw12-dtype',
    term: 'CDW12.DTYPE',
    aliases: ['DTYPE', 'CDW11.DTYPE'],
    kind: 'register-field',
    fullName: 'Directive Type',
    meaning:
      'Selects the NVMe Directive governing how Directive Specific (DSPEC) metadata is interpreted on an I/O Write or Directive Send/Receive command; setting DTYPE=02h activates Flexible Data Placement (Data Placement Directive) on NVM Write commands.',
    bitsOrValues:
      'Write CDW12[23:20] (Directive Send/Recv CDW11[15:8]): 00h=None/Identify, 01h=Streams, 02h=Data Placement, 0Fh=Vendor Specific',
    specName: 'NVM Express NVM Command Set Specification, Rev 1.3',
    sectionRef: 'Section 3.3.6 (Fig. 71) & Base 2.4 Fig. 702–703',
    sourceCitation:
      'NVM Command Set Specification, Rev 1.3, Section 3.3.6 Fig. 71 (p. 54); NVMe Base 2.4, Fig. 702–703',
    relatedEntityIds: ['nvme-fdp-subsystem', 'nvme-io-sq', 'nvme-zns-kv-extensions'],
  },
  {
    id: 'gloss-nvme-cetype',
    term: 'CETYPE',
    aliases: ['CDW12.CETYPE'],
    kind: 'register-field',
    fullName: 'Command Extension Type',
    meaning:
      'Indicates whether Command Dword 13 carries standard Dataset Management (DSM) hints (CETYPE=0h) or an extended Key Per I/O command extension format (CETYPE!=0h) on NVM Write and Read commands.',
    bitsOrValues: 'Write/Read CDW12[19:16]: 0h = standard DSPEC + DSM layout (Fig. 72/55); non-zero = Key Per I/O extension (Fig. 73/56)',
    specName: 'NVM Express NVM Command Set Specification, Rev 1.3',
    sectionRef: 'Section 3.3.4 (Fig. 54–56) & Section 3.3.6 (Fig. 71–73)',
    sourceCitation:
      'NVM Command Set Specification, Rev 1.3, Fig. 54–56 (pp. 49–50) & Fig. 71–73 (pp. 54–55)',
    relatedEntityIds: ['nvme-fdp-subsystem', 'nvme-io-sq', 'nvme-namespace'],
  },
  {
    id: 'gloss-nvme-cdw13-dspec',
    term: 'CDW13.DSPEC',
    aliases: ['DSPEC'],
    kind: 'register-field',
    fullName: 'Directive Specific (Write CDW13)',
    meaning:
      '16-bit Directive Specific value in NVM Write CDW13 associated with CDW12.DTYPE; when DTYPE=02h (Data Placement), DSPEC carries the 16-bit Placement Identifier (PID) directing the controller to a target Reclaim Group and Placement Handle.',
    bitsOrValues: 'Write CDW13[31:16] (16 bits): Stream ID (DTYPE=01h) or 16-bit PID (DTYPE=02h)',
    specName: 'NVM Express NVM Command Set Specification, Rev 1.3',
    sectionRef: 'Section 3.3.6 (Fig. 72–73) & Base 2.4 Fig. 296–297, 703',
    sourceCitation:
      'NVM Command Set Specification, Rev 1.3, Fig. 72–73 (pp. 54–55); NVMe Base 2.4, Fig. 296–297 (p. 294) & Fig. 703',
    relatedEntityIds: ['nvme-fdp-subsystem', 'nvme-fdp-ruh', 'nvme-io-sq'],
  },
  {
    id: 'gloss-nvme-pid',
    term: 'PID',
    kind: 'register-field',
    fullName: 'Placement Identifier',
    meaning:
      '16-bit FDP placement tag carried in Write CDW13.DSPEC (when DTYPE=02h) that splits into an optional Reclaim Group Identifier (RGID) in the upper RGIF bits and a namespace Placement Handle (PHNDL) in the remaining lower bits.',
    bitsOrValues: '16 bits: RGIF=0 -> PHNDL[15:0]; RGIF>0 -> RGID[15:(16-RGIF)] + PHNDL[(15-RGIF):0]',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.13.1.29 (Fig. 296–297) & Section 8.1.12',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Fig. 296–297 (p. 294) & Section 8.1.12 (p. 643)',
    relatedEntityIds: ['nvme-fdp-subsystem', 'nvme-fdp-reclaim-group', 'nvme-fdp-ruh'],
  },
  {
    id: 'gloss-nvme-rgif',
    term: 'RGIF',
    kind: 'register-field',
    fullName: 'Reclaim Group Identifier Format',
    meaning:
      '4-bit field in the FDP Configuration Descriptor (Log 20h) declaring how many most-significant bits of the 16-bit Placement Identifier (PID) encode the Reclaim Group Identifier (RGID); 0h is permitted only for single-Reclaim-Group configurations (NRG=1).',
    bitsOrValues: 'Log 20h Fig. 294 Byte 02 (FDPA) Bits[3:0]: 0h if NRG=1 (all 16 bits PHNDL); 1h–Fh when NRG>1',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.13.1.29 (Fig. 294 & Fig. 296–297)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Fig. 294 (p. 292) & Fig. 296–297 (p. 294)',
    relatedEntityIds: ['nvme-fdp-reclaim-group', 'nvme-fdp-subsystem'],
  },
  {
    id: 'gloss-nvme-rgid',
    term: 'RGID',
    aliases: ['DSPEC.RGID'],
    kind: 'register-field',
    fullName: 'Reclaim Group Identifier',
    meaning:
      'Zero-based index (0 to NRG-1) selecting which physical Reclaim Group within an FDP Endurance Group receives a write; encoded in the top RGIF bits of the 16-bit Placement Identifier and ignored when NRG=1.',
    bitsOrValues: 'PID Bits[15:(16-RGIF)] when RGIF > 0; valid range 0 .. (NRG - 1)',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.13.1.29 (Fig. 297) & Section 3.2.4',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Fig. 297 (p. 294) & Section 8.1.12 (p. 643)',
    relatedEntityIds: ['nvme-fdp-reclaim-group', 'nvme-fdp-subsystem'],
  },
  {
    id: 'gloss-nvme-phndl',
    term: 'PHNDL',
    aliases: ['DSPEC.PHNDL', 'CDW11.PHNDL'],
    kind: 'register-field',
    fullName: 'Placement Handle',
    meaning:
      'Per-namespace indirection index (0 to NPHNDLS-1) carried in the lower (16-RGIF) bits of the Placement Identifier (PID) and bound at Namespace Creation to an Endurance Group Reclaim Unit Handle (RUH); writes without DTYPE=02h default to PHNDL=0h.',
    bitsOrValues: 'PID Bits[(15-RGIF):0] (or Feature 1Eh CDW11[15:0]); max 128 handles per namespace',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.13.1.29 (Fig. 296–297) & Section 5.2.30.1.22 (Fig. 502)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Fig. 296–297 (p. 294) & Fig. 502 (p. 479)',
    relatedEntityIds: ['nvme-fdp-ruh', 'nvme-namespace', 'nvme-fdp-subsystem'],
  },
  {
    id: 'gloss-nvme-cdw13-dsm',
    term: 'CDW13.DSM',
    aliases: ['DSM'],
    kind: 'register-field',
    fullName: 'Dataset Management Attributes (Write/Read CDW13)',
    meaning:
      '8-bit workload hint byte in NVM Write and Read CDW13 (when CETYPE=0h) supplying Incompressible (INCPRS), Sequential Request (SEQREQ), Access Latency (AL), and Access Frequency (AF) hints to guide controller caching and placement. Also abbreviates the Dataset Management I/O command (Opcode 09h) used for Deallocate/TRIM.',
    bitsOrValues: 'CDW13[7:0]: Bit 7 INCPRS · Bit 6 SEQREQ · Bits 5:4 AL · Bits 3:0 AF',
    specName: 'NVM Express NVM Command Set Specification, Rev 1.3',
    sectionRef: 'Section 3.3.4 (Fig. 55) & Section 3.3.6 (Fig. 72)',
    sourceCitation:
      'NVM Command Set Specification, Rev 1.3, Fig. 55 (p. 50) & Fig. 72 (p. 54)',
    relatedEntityIds: ['nvme-fdp-subsystem', 'nvme-io-sq', 'nvme-zns-kv-extensions'],
  },
  {
    id: 'gloss-nvme-incprs',
    term: 'INCPRS',
    aliases: ['DSM.INCPRS'],
    kind: 'register-field',
    fullName: 'Incompressible Hint',
    meaning:
      'Single-bit Dataset Management hint in Write/Read CDW13.DSM indicating whether the host payload is already compressed or encrypted and therefore not compressible by controller hardware.',
    bitsOrValues: 'CDW13.DSM Bit 7: 1b = data not compressible; 0b = no compression information provided',
    specName: 'NVM Express NVM Command Set Specification, Rev 1.3',
    sectionRef: 'Section 3.3.4 (Fig. 55) & Section 3.3.6 (Fig. 72)',
    sourceCitation:
      'NVM Command Set Specification, Rev 1.3, Fig. 55 (p. 50) & Fig. 72 (p. 54)',
    relatedEntityIds: ['nvme-fdp-subsystem', 'nvme-io-sq'],
  },
  {
    id: 'gloss-nvme-seqreq',
    term: 'SEQREQ',
    aliases: ['DSM.SEQREQ'],
    kind: 'register-field',
    fullName: 'Sequential Request Hint',
    meaning:
      'Single-bit Dataset Management hint in Write/Read CDW13.DSM indicating that the command belongs to a sequential stream spanning multiple Read or Write commands so the controller can optimize prefetching or stripe coalescing.',
    bitsOrValues: 'CDW13.DSM Bit 6: 1b = part of sequential access; 0b = no sequential info provided',
    specName: 'NVM Express NVM Command Set Specification, Rev 1.3',
    sectionRef: 'Section 3.3.4 (Fig. 55) & Section 3.3.6 (Fig. 72)',
    sourceCitation:
      'NVM Command Set Specification, Rev 1.3, Fig. 55 (p. 50) & Fig. 72 (p. 54)',
    relatedEntityIds: ['nvme-fdp-subsystem', 'nvme-io-sq', 'ssd-ftl-engine'],
  },
  {
    id: 'gloss-nvme-al',
    term: 'AL',
    aliases: ['DSM.AL'],
    kind: 'register-field',
    fullName: 'Access Latency Hint',
    meaning:
      '2-bit Dataset Management hint in Write/Read CDW13.DSM communicating the host application latency tolerance for the accessed logical blocks.',
    bitsOrValues: 'CDW13.DSM Bits[5:4]: 00b=None, 01b=Idle (longer OK), 10b=Normal, 11b=Low (smallest possible)',
    specName: 'NVM Express NVM Command Set Specification, Rev 1.3',
    sectionRef: 'Section 3.3.4 (Fig. 55) & Section 3.3.6 (Fig. 72)',
    sourceCitation:
      'NVM Command Set Specification, Rev 1.3, Fig. 55 (p. 50) & Fig. 72 (p. 54)',
    relatedEntityIds: ['nvme-fdp-subsystem', 'nvme-io-sq'],
  },
  {
    id: 'gloss-nvme-af',
    term: 'AF',
    aliases: ['DSM.AF'],
    kind: 'register-field',
    fullName: 'Access Frequency Hint',
    meaning:
      '4-bit Dataset Management hint in Write/Read CDW13.DSM describing expected read/write hotness of the LBA range to help the FTL separate hot, cold, and one-time data.',
    bitsOrValues:
      'CDW13.DSM Bits[3:0]: 0h=None, 1h=Typical, 2h=Infreq W/R, 3h=Infreq W/Freq R, 4h=Freq W/Infreq R, 5h=Freq W/R, 6h=One-time, 7h=Speculative Rd (Read), 8h=Near-future overwrite (Read)',
    specName: 'NVM Express NVM Command Set Specification, Rev 1.3',
    sectionRef: 'Section 3.3.4 (Fig. 55) & Section 3.3.6 (Fig. 72)',
    sourceCitation:
      'NVM Command Set Specification, Rev 1.3, Fig. 55 (p. 50) & Fig. 72 (p. 54)',
    relatedEntityIds: ['nvme-fdp-subsystem', 'nvme-io-sq', 'ssd-ftl-engine'],
  },
  {
    id: 'gloss-nvme-fua',
    term: 'FUA',
    aliases: ['CDW12.FUA'],
    kind: 'register-field',
    fullName: 'Force Unit Access',
    meaning:
      'NVM I/O command flag requiring Write data and metadata to be committed to non-volatile media (or PLP-protected persistence domain) before posting completion, and requiring Read commands to return data from non-volatile media rather than stale volatile cache.',
    bitsOrValues: 'Write/Read/Compare/Write Zeroes CDW12 Bit 30: 1b = force non-volatile commit/read; 0b = normal caching',
    specName: 'NVM Express NVM Command Set Specification, Rev 1.3',
    sectionRef: 'Section 3.3.4 (Fig. 54) & Section 3.3.6 (Fig. 71)',
    sourceCitation:
      'NVM Command Set Specification, Rev 1.3, Fig. 54 (p. 49) & Fig. 71 (p. 54)',
    relatedEntityIds: ['nvme-io-sq', 'ssd-dram-write-buffer', 'ssd-pmic-plp-hw'],
  },
  {
    id: 'gloss-nvme-lr',
    term: 'LR',
    aliases: ['CDW12.LR'],
    kind: 'register-field',
    fullName: 'Limited Retry',
    meaning:
      'NVM I/O command flag instructing the controller to cap internal error recovery and read-retry escalation so latency-sensitive requests fail fast rather than stalling behind deep soft-LDPC or XOR recovery.',
    bitsOrValues: 'Write/Read/Compare/Verify CDW12 Bit 31: 1b = apply limited retry efforts; 0b = apply all error recovery means',
    specName: 'NVM Express NVM Command Set Specification, Rev 1.3',
    sectionRef: 'Section 3.3.4 (Fig. 54) & Section 3.3.6 (Fig. 71)',
    sourceCitation:
      'NVM Command Set Specification, Rev 1.3, Fig. 54 (p. 49) & Fig. 71 (p. 54)',
    relatedEntityIds: ['nvme-io-sq', 'ssd-ecc-ldpc-engine', 'ssd-embedded-cores'],
  },
  {
    id: 'gloss-nvme-cdw12-prinfo',
    term: 'CDW12.PRINFO',
    aliases: ['PRINFO', 'CDW12.PRINFOW', 'PRINFOR', 'PRINFOW'],
    kind: 'register-field',
    fullName: 'Protection Information Action and Check Field',
    meaning:
      '4-bit End-to-End Data Protection control field in NVM Write, Read, Compare, Verify, and Copy commands specifying PRACT (strip/insert offload) and PRCHK check enables for Guard CRC, Application Tag, and Reference Tag.',
    bitsOrValues: 'CDW12[29:26]: Bit 29 PRACT · Bit 28 GRDCHK · Bit 27 ATCHK · Bit 26 RTCHK',
    specName: 'NVM Express NVM Command Set Specification, Rev 1.3',
    sectionRef: 'Section 2.1.5 (Fig. 11) & Section 3.3.6 (Fig. 71)',
    sourceCitation:
      'NVM Command Set Specification, Rev 1.3, Section 2.1.5 Fig. 11 (p. 21) & Fig. 71 (p. 54)',
    relatedEntityIds: ['nvme-pi-engine', 'nvme-namespace', 'nvme-io-sq'],
  },
  {
    id: 'gloss-nvme-pract',
    term: 'PRACT',
    aliases: ['PRINFO.PRACT', 'PRINFOR.PRACT', 'PRINFOW.PRACT'],
    kind: 'register-field',
    fullName: 'Protection Information Action',
    meaning:
      'Most-significant bit of PRINFO enabling controller offload of Protection Information: on Write, PRACT=1b causes the controller to generate and insert PI (skipping host PI transfer when MS equals PI size); on Read, PRACT=1b checks PI and strips it when MS equals PI size.',
    bitsOrValues: 'PRINFO Bit 3 (CDW12 Bit 29): 0b = pass-through & check per PRCHK; 1b = controller insert (Write) / strip (Read)',
    specName: 'NVM Express NVM Command Set Specification, Rev 1.3',
    sectionRef: 'Section 2.1.5 (Fig. 11) & Section 5.3.2.1–5.3.2.2 (Fig. 174–175)',
    sourceCitation:
      'NVM Command Set Specification, Rev 1.3, Fig. 11 (p. 21) & Section 5.3.2 (pp. 141–145)',
    relatedEntityIds: ['nvme-pi-engine', 'nvme-namespace'],
  },
  {
    id: 'gloss-nvme-prchk',
    term: 'PRCHK',
    aliases: ['GRDCHK', 'ATCHK', 'RTCHK'],
    kind: 'register-field',
    fullName: 'Protection Information Check Mask',
    meaning:
      '3-bit enable mask inside PRINFO controlling which T10 Protection Information fields the controller verifies during I/O: Guard CRC (GRDCHK), Application Tag (ATCHK), and Reference Tag (RTCHK).',
    bitsOrValues: 'PRINFO Bits[2:0] (CDW12[28:26]): Bit 2 GRDCHK · Bit 1 ATCHK · Bit 0 RTCHK',
    specName: 'NVM Express NVM Command Set Specification, Rev 1.3',
    sectionRef: 'Section 2.1.5 (Fig. 11) & Section 5.3.3',
    sourceCitation:
      'NVM Command Set Specification, Rev 1.3, Fig. 11 (p. 21) & Section 5.3.3 (p. 151)',
    relatedEntityIds: ['nvme-pi-engine', 'nvme-namespace'],
  },
  {
    id: 'gloss-nvme-fdps',
    term: 'FDPS',
    aliases: ['CTRATT.FDPS'],
    kind: 'register-field',
    fullName: 'Flexible Data Placement Support',
    meaning:
      'Capability bit in the Identify Controller data structure (CTRATT) advertising whether the controller supports Flexible Data Placement (Feature 1Dh/1Eh, Logs 20h–23h, and Data Placement Directive 02h).',
    bitsOrValues: 'Identify Controller (CNS 01h) CTRATT Bytes[99:96] Bit 19: 1b = FDP supported; 0b = not supported',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.14.2.1 (Fig. 338)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 5.2.14.2.1 Fig. 338 (p. 338)',
    relatedEntityIds: ['nvme-fdp-subsystem', 'nvme-controller'],
  },
  {
    id: 'gloss-nvme-fdpe',
    term: 'FDPE',
    aliases: ['CDW12.FDPE'],
    kind: 'register-field',
    fullName: 'Flexible Data Placement Enable',
    meaning:
      'Control bit in Set Features FID 1Dh (CDW12) that enables or disables FDP for the Endurance Group specified by CDW11.ENDGID; changing FDPE requires deleting existing namespaces in that Endurance Group first and clears FDP Logs 22h and 23h.',
    bitsOrValues: 'Feature 1Dh CDW12 Bit 0: 1b = FDP enabled; 0b = FDP disabled',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.30.1.21 (Fig. 500)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 5.2.30.1.21 Fig. 500 (p. 478)',
    relatedEntityIds: ['nvme-fdp-subsystem', 'nvme-endurance-group'],
  },
  {
    id: 'gloss-nvme-fdpcv',
    term: 'FDPCV',
    kind: 'register-field',
    fullName: 'FDP Configuration Valid',
    meaning:
      'Validity bit inside each FDP Configuration Descriptor in Log Page 20h (FDPA byte) signaling whether that configuration profile can be activated via Feature 1Dh or must be ignored by the host.',
    bitsOrValues: 'Log 20h Fig. 294 Byte 02 (FDPA) Bit 7: 1b = valid FDP configuration; 0b = invalid/ignore',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.13.1.29 (Fig. 294)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 5.2.13.1.29 Fig. 294 (p. 292)',
    relatedEntityIds: ['nvme-fdp-subsystem', 'nvme-endurance-group'],
  },
  {
    id: 'gloss-nvme-fdpcidx',
    term: 'FDPCIDX',
    aliases: ['CDW12.FDPCIDX'],
    kind: 'register-field',
    fullName: 'FDP Configuration Index',
    meaning:
      'Zero-based index in Set Features FID 1Dh (CDW12) selecting which valid FDP Configuration Descriptor from Log Page 20h (defining NRG, NRUH, RGIF, RUNS, and RUHTs) to activate on the target Endurance Group.',
    bitsOrValues: 'Feature 1Dh CDW12 Bits[15:8]: 0-based index into Log 20h FDP Configuration Descriptor List',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.30.1.21 (Fig. 500)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 5.2.30.1.21 Fig. 500 (p. 478)',
    relatedEntityIds: ['nvme-fdp-subsystem', 'nvme-endurance-group'],
  },
  {
    id: 'gloss-nvme-cdw11-endgid',
    term: 'CDW11.ENDGID',
    aliases: ['ENDGID'],
    kind: 'register-field',
    fullName: 'Endurance Group Identifier',
    meaning:
      'Non-zero 16-bit identifier uniquely naming an Endurance Group within an NVM subsystem; passed in CDW11 of Feature 1Dh, Log 09h, and FDP Logs 20h–23h to target wear telemetry and FDP configuration scope.',
    bitsOrValues: 'CDW11[15:0] (or Identify NS Bytes[103:102]): 1h–FFFFh valid; 0h reserved/invalid',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 3.2.3, Fig. 224 & Fig. 499',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Fig. 224 (p. 236) & Fig. 499 (p. 478)',
    relatedEntityIds: ['nvme-endurance-group', 'nvme-fdp-subsystem'],
  },
  {
    id: 'gloss-nvme-runs',
    term: 'RUNS',
    kind: 'register-field',
    fullName: 'Reclaim Unit Nominal Size',
    meaning:
      '64-bit byte size of each physical erase-aligned Reclaim Unit in an FDP Configuration Descriptor (Log 20h); hosts align write bursts and Dataset Management deallocations to RUNS to avoid partial-block garbage collection.',
    bitsOrValues: 'Log 20h Fig. 294 Bytes[23:16] (8 B): nominal RU capacity in bytes',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.13.1.29 (Fig. 294)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 5.2.13.1.29 Fig. 294 (p. 292)',
    relatedEntityIds: ['nvme-fdp-reclaim-unit', 'nvme-fdp-reclaim-group'],
  },
  {
    id: 'gloss-nvme-nrg',
    term: 'NRG',
    kind: 'register-field',
    fullName: 'Number of Reclaim Groups',
    meaning:
      '32-bit non-zero count of Reclaim Groups exposed by an FDP Configuration Descriptor in Log Page 20h (e.g., NRG=1 for Single Reclaim Group or NRG equal to flash die count for Die Placement).',
    bitsOrValues: 'Log 20h Fig. 294 Bytes[07:04] (4 B): non-zero count; valid RGIDs are 0 .. (NRG-1)',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.13.1.29 (Fig. 294)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 5.2.13.1.29 Fig. 294 (p. 292)',
    relatedEntityIds: ['nvme-fdp-reclaim-group', 'nvme-fdp-subsystem'],
  },
  {
    id: 'gloss-nvme-nruh',
    term: 'NRUH',
    kind: 'register-field',
    fullName: 'Number of Reclaim Unit Handles',
    meaning:
      '16-bit non-zero count of Reclaim Unit Handles supported by an FDP Endurance Group configuration, reported in both FDP Configurations Log 20h and RUH Usage Log 21h.',
    bitsOrValues: 'Log 20h Fig. 294 Bytes[09:08] & Log 21h Fig. 298 Bytes[01:00] (2 B): non-zero RUH count',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.13.1.29 (Fig. 294) & Section 5.2.13.1.30 (Fig. 298)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Fig. 294 (p. 292) & Fig. 298 (p. 294)',
    relatedEntityIds: ['nvme-fdp-ruh', 'nvme-fdp-subsystem'],
  },
  {
    id: 'gloss-nvme-erutl',
    term: 'ERUTL',
    kind: 'register-field',
    fullName: 'Estimated Reclaim Unit Time Limit',
    meaning:
      '32-bit duration in seconds reported in Log Page 20h estimating how long an open Reclaim Unit may remain active on a Reclaim Unit Handle before the controller may seal and reassign it (logging FDP Event 01h) to protect NAND open-block retention.',
    bitsOrValues: 'Log 20h Fig. 294 Bytes[27:24] (4 B): seconds; 0h = time limit not reported',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.13.1.29 (Fig. 294)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 5.2.13.1.29 Fig. 294 (p. 292)',
    relatedEntityIds: ['nvme-fdp-reclaim-unit', 'nvme-fdp-ruh'],
  },
  {
    id: 'gloss-nvme-fdpvwc',
    term: 'FDPVWC',
    kind: 'register-field',
    fullName: 'FDP Volatile Write Cache',
    meaning:
      'Bit in the FDP Configuration Descriptor (Log 20h FDPA byte) indicating whether a volatile write cache is present for this FDP configuration; datacenter PLP-protected profiles typically report FDPVWC=0b.',
    bitsOrValues: 'Log 20h Fig. 294 Byte 02 (FDPA) Bit 4: 1b = volatile write cache present; 0b = not present',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.13.1.29 (Fig. 294)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 5.2.13.1.29 Fig. 294 (p. 292)',
    relatedEntityIds: ['nvme-fdp-subsystem', 'ssd-dram-write-buffer'],
  },
  {
    id: 'gloss-nvme-ruh',
    term: 'RUH',
    kind: 'protocol-concept',
    fullName: 'Reclaim Unit Handle',
    meaning:
      'Endurance-Group-scoped placement indirection handle (numbered 0 to NRUH-1) that references one active empty/open Reclaim Unit in each Reclaim Group, isolating independent write lifetimes even across shared namespaces.',
    bitsOrValues: 'Numbered 0 .. (NRUH - 1); mapped from namespace PHNDLs; 1 active RU per RG',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 3.2.4 (Fig. 70) & Section 8.1.12 (Fig. 730–732)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 3.2.4 Fig. 70 & Section 8.1.12 (p. 643)',
    relatedEntityIds: ['nvme-fdp-ruh', 'nvme-fdp-reclaim-unit', 'nvme-fdp-subsystem'],
  },
  {
    id: 'gloss-nvme-ru',
    term: 'RU',
    kind: 'protocol-concept',
    fullName: 'Reclaim Unit',
    meaning:
      'Erase-aligned physical allocation unit of non-volatile storage inside a Reclaim Group (nominal capacity RUNS bytes); at most one Reclaim Unit Handle references an open RU at any time, allowing whole-RU deallocation without valid-page copying.',
    bitsOrValues: 'Nominal capacity RUNS bytes; remaining capacity tracked by RUAMW blocks',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 3.2.4 (Fig. 70) & Section 8.1.12',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 3.2.4 Fig. 70 & Section 8.1.12 (p. 643)',
    relatedEntityIds: ['nvme-fdp-reclaim-unit', 'nvme-fdp-reclaim-group', 'nand-block'],
  },
  {
    id: 'gloss-nvme-ruht',
    term: 'RUHT',
    kind: 'register-field',
    fullName: 'Reclaim Unit Handle Type',
    meaning:
      'Byte in each RUH Descriptor of FDP Configurations Log 20h defining garbage collection isolation guarantees: Initially Isolated (1h) permits GC to merge across Initially Isolated RUHs in the same RG, whereas Persistently Isolated (2h) keeps GC strictly within the same RUH.',
    bitsOrValues: 'Log 20h Fig. 295 Byte 00: 1h = Initially Isolated, 2h = Persistently Isolated, C0h–FFh = Vendor Specific',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.13.1.29 (Fig. 295) & Section 8.1.12 (Fig. 731–732)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Fig. 295 (p. 293) & Section 8.1.12 (p. 643)',
    relatedEntityIds: ['nvme-fdp-ruh', 'ssd-gc-wear-leveling'],
  },
  {
    id: 'gloss-nvme-ruhid',
    term: 'RUHID',
    kind: 'register-field',
    fullName: 'Reclaim Unit Handle Identifier',
    meaning:
      '16-bit Endurance-Group-level handle index (0 to NRUH-1) bound to a namespace Placement Handle at creation and returned in I/O Management Receive (MO=01h) RUH Status Descriptors and FDP Events Log 23h.',
    bitsOrValues: 'RUH Status Descriptor (NVM 1.3 Fig. 21) Bytes[03:02] (2 B): 0 .. (NRUH - 1)',
    specName: 'NVM Express NVM Command Set Specification, Rev 1.3',
    sectionRef: 'Section 3.2.1.1 (Fig. 21) & Section 4.1.6.4 (Fig. 134)',
    sourceCitation:
      'NVM Command Set Specification, Rev 1.3, Section 3.2.1.1 Fig. 21 & Section 4.1.6.4 Fig. 134',
    relatedEntityIds: ['nvme-fdp-ruh', 'nvme-namespace'],
  },
  {
    id: 'gloss-nvme-ruha',
    term: 'RUHA',
    kind: 'register-field',
    fullName: 'Reclaim Unit Handle Attributes',
    meaning:
      'Status byte in Reclaim Unit Handle Usage Log Page 21h indicating whether each RUH in the Endurance Group is unused, explicitly assigned to a namespace via a host Placement Handle List, or controller-assigned.',
    bitsOrValues: 'Log 21h Fig. 299 Byte 00: 0h = Unused, 1h = Host Specified, 2h = Controller Specified',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.13.1.30 (Fig. 299)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 5.2.13.1.30 Fig. 299 (p. 295)',
    relatedEntityIds: ['nvme-fdp-ruh', 'nvme-namespace'],
  },
  {
    id: 'gloss-nvme-ruamw',
    term: 'RUAMW',
    kind: 'register-field',
    fullName: 'Reclaim Unit Available Media Writes',
    meaning:
      '64-bit counter in the RUH Status Descriptor (I/O Management Receive MO=01h) reporting how many logical blocks can still be written to the active Reclaim Unit before capacity exhaustion triggers an implicit rollover (Event 81h).',
    bitsOrValues: 'NVM 1.3 Fig. 21 Bytes[15:08] (8 B): remaining writable logical blocks',
    specName: 'NVM Express NVM Command Set Specification, Rev 1.3',
    sectionRef: 'Section 3.2.1.1 (Fig. 21)',
    sourceCitation:
      'NVM Command Set Specification, Rev 1.3, Section 3.2.1.1 Fig. 21',
    relatedEntityIds: ['nvme-fdp-reclaim-unit', 'nvme-fdp-ruh'],
  },
  {
    id: 'gloss-nvme-earutr',
    term: 'EARUTR',
    kind: 'register-field',
    fullName: 'Estimated Active Reclaim Unit Time Remaining',
    meaning:
      '32-bit countdown in seconds inside the RUH Status Descriptor indicating how long the active Reclaim Unit may remain open before reaching ERUTL and being reassigned by the controller.',
    bitsOrValues: 'NVM 1.3 Fig. 21 Bytes[07:04] (4 B): seconds remaining (0h = not reported)',
    specName: 'NVM Express NVM Command Set Specification, Rev 1.3',
    sectionRef: 'Section 3.2.1.1 (Fig. 21)',
    sourceCitation:
      'NVM Command Set Specification, Rev 1.3, Section 3.2.1.1 Fig. 21',
    relatedEntityIds: ['nvme-fdp-reclaim-unit', 'nvme-fdp-ruh'],
  },
  {
    id: 'gloss-nvme-hbmw',
    term: 'HBMW',
    aliases: ['MBMW', 'MBE'],
    kind: 'register-field',
    fullName: 'Host Bytes / Media Bytes Written & Erased (Log 22h)',
    meaning:
      '128-bit saturating counters in FDP Statistics Log Page 22h tracking Host Bytes with Metadata Written (HBMW), Media Bytes with Metadata Written (MBMW), and Media Bytes Erased (MBE), allowing exact host calculation of WAF = MBMW / HBMW.',
    bitsOrValues: 'Log 22h Fig. 300: HBMW[15:00] · MBMW[31:16] · MBE[47:32] (16 B each, saturating)',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.13.1.31 (Fig. 300)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 5.2.13.1.31 Fig. 300 (p. 295)',
    relatedEntityIds: ['nvme-fdp-subsystem', 'ssd-gc-wear-leveling'],
  },
  {
    id: 'gloss-nvme-nphndls',
    term: 'NPHNDLS',
    kind: 'register-field',
    fullName: 'Number of Placement Handles',
    meaning:
      '16-bit count in Namespace Management Create Host Specified Fields specifying how many Placement Handle entries (PHNDL 0..NPHNDLS-1) map to Endurance Group RUHIDs in the Placement Handle List; 0h delegates single-RUH selection to the controller.',
    bitsOrValues: 'NVM 1.3 Fig. 134 Bytes[393:392] (2 B): 0 .. min(NRUH, 128)',
    specName: 'NVM Express NVM Command Set Specification, Rev 1.3',
    sectionRef: 'Section 4.1.6.3–4.1.6.4 (Fig. 134)',
    sourceCitation:
      'NVM Command Set Specification, Rev 1.3, Section 4.1.6.3–4.1.6.4 Fig. 134',
    relatedEntityIds: ['nvme-namespace', 'nvme-fdp-ruh'],
  },
  {
    id: 'gloss-nvme-sv',
    term: 'SV',
    aliases: ['CDW10.SV'],
    kind: 'register-field',
    fullName: 'Save Bit (Set Features)',
    meaning:
      'Control bit in Set Features CDW10 requesting that the controller persist the feature value across power cycles and resets; changing FDP Feature 1Dh requires SV=1b whenever ONCS.SSFS=1b.',
    bitsOrValues: 'Set Features (09h) CDW10 Bit 31: 1b = save across power/reset; 0b = volatile',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.30 (Fig. 464) & Section 5.2.30.1.21',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 5.2.30 Fig. 464 (p. 454) & Section 5.2.30.1.21 (p. 478)',
    relatedEntityIds: ['nvme-controller', 'nvme-fdp-subsystem'],
  },
  {
    id: 'gloss-nvme-ssfs',
    term: 'SSFS',
    aliases: ['ONCS.SSFS'],
    kind: 'register-field',
    fullName: 'Save and Select Feature Support',
    meaning:
      'Capability bit in Identify Controller ONCS advertising controller support for the Save bit (SV=1b) in Set Features and non-zero Select values (Default/Saved/Supported Capabilities) in Get Features.',
    bitsOrValues: 'Identify Controller (CNS 01h) ONCS Bytes[521:520] Bit 4: 1b = supported; 0b = not supported',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.14.2.1 (Fig. 338)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 5.2.14.2.1 Fig. 338 (p. 338)',
    relatedEntityIds: ['nvme-controller', 'nvme-fdp-subsystem'],
  },
  {
    id: 'gloss-nvme-doper',
    term: 'DOPER',
    aliases: ['CDW11.DOPER'],
    kind: 'register-field',
    fullName: 'Directive Operation',
    meaning:
      '8-bit operation code in Directive Send (19h) and Directive Receive (1Ah) CDW11 selecting the sub-operation for the chosen Directive Type (for example, DOPER=01h with DTYPE=00h executes Enable Directive).',
    bitsOrValues: 'Directive Send/Receive CDW11 Bits[7:0]: e.g., DTYPE=00h DOPER=01h Enable Directive',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.8 (Fig. 186) & Section 8.1.9.2.2',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Fig. 186 (p. 202) & Section 8.1.9.2.2 (p. 616)',
    relatedEntityIds: ['nvme-fdp-subsystem', 'nvme-zns-kv-extensions'],
  },
  {
    id: 'gloss-nvme-endir',
    term: 'ENDIR',
    aliases: ['CDW12.ENDIR'],
    kind: 'register-field',
    fullName: 'Enable Directive Bit',
    meaning:
      'Enable flag in Directive Send (Opcode 19h, DTYPE=00h Identify, DOPER=01h) CDW12 that activates or disables the target I/O directive specified in CDW12.DTYPE (such as Data Placement Directive 02h) on a namespace.',
    bitsOrValues: 'Directive Send Identify CDW12 Bit 0: 1b = enable target CDW12.DTYPE; 0b = disable',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 8.1.9.2.2 (Fig. 706)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 8.1.9.2.2 Fig. 706 (p. 616)',
    relatedEntityIds: ['nvme-fdp-subsystem', 'nvme-namespace'],
  },
  {
    id: 'gloss-nvme-rae',
    term: 'RAE',
    aliases: ['CDW10.RAE'],
    kind: 'register-field',
    fullName: 'Retain Asynchronous Event',
    meaning:
      'Bit in Get Log Page (Opcode 02h) CDW10 controlling whether reading the log page clears (RAE=0b) or preserves (RAE=1b) the associated Asynchronous Event so the controller can re-arm future notifications; OOB NVMe-MI tunneling always treats RAE as 1b so host AEN state stays intact.',
    bitsOrValues: 'Get Log Page CDW10 Bit 15: 0b = clear AEN on completion; 1b = retain AEN',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.13 (Fig. 204)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 5.2.13 Fig. 204 (p. 213)',
    relatedEntityIds: ['nvme-aer-cdq', 'nvme-admin-sq', 'nvme-mi-endpoint'],
  },
  {
    id: 'gloss-nvme-log-20h',
    term: 'Log 20h',
    aliases: ['Log Page 20h'],
    kind: 'command-log',
    fullName: 'FDP Configurations Log Page (LID 20h)',
    meaning:
      'Endurance-Group-scoped NVMe log page enumerating all supported FDP Configuration Descriptors (FDPCV, FDPVWC, RGIF, NRG, NRUH, RUNS, ERUTL, and per-RUH RUHT isolation types) so the host can pick an index for Feature 1Dh.',
    bitsOrValues: 'LID 20h · Scope: Endurance Group (CDW11.ENDGID) · Fig. 293–295',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.13.1.29 (Fig. 293–295)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 5.2.13.1.29 Fig. 293–295 (pp. 292–293)',
    relatedEntityIds: ['nvme-fdp-subsystem', 'nvme-fdp-reclaim-group', 'nvme-endurance-group'],
  },
  {
    id: 'gloss-nvme-log-21h',
    term: 'Log 21h',
    aliases: ['Log Page 21h'],
    kind: 'command-log',
    fullName: 'Reclaim Unit Handle Usage Log Page (LID 21h)',
    meaning:
      'Endurance-Group-scoped log page reporting NRUH and per-RUH usage attributes (RUHA: 0h Unused, 1h Host Specified, 2h Controller Specified) so hosts can audit which RUHs are bound to active namespaces.',
    bitsOrValues: 'LID 21h · Scope: Endurance Group · NRUH[01:00], RUHA descriptors',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.13.1.30 (Fig. 298–299)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 5.2.13.1.30 Fig. 298–299 (pp. 294–295)',
    relatedEntityIds: ['nvme-fdp-ruh', 'nvme-fdp-subsystem', 'nvme-endurance-group'],
  },
  {
    id: 'gloss-nvme-log-22h',
    term: 'Log 22h',
    aliases: ['Log Page 22h'],
    kind: 'command-log',
    fullName: 'FDP Statistics Log Page (LID 22h)',
    meaning:
      'Endurance-Group-scoped telemetry log exposing 128-bit saturating counters for Host Bytes with Metadata Written (HBMW), Media Bytes with Metadata Written (MBMW), and Media Bytes Erased (MBE) to verify near-1.0 FDP Write Amplification.',
    bitsOrValues: 'LID 22h · 64B header · HBMW[15:00], MBMW[31:16], MBE[47:32]',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.13.1.31 (Fig. 300)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 5.2.13.1.31 Fig. 300 (p. 295)',
    relatedEntityIds: ['nvme-fdp-subsystem', 'nvme-endurance-group', 'ssd-gc-wear-leveling'],
  },
  {
    id: 'gloss-nvme-log-23h',
    term: 'Log 23h',
    aliases: ['Log Page 23h'],
    kind: 'command-log',
    fullName: 'FDP Events Log Page (LID 23h)',
    meaning:
      'Endurance-Group-scoped 64-byte-per-entry event log recording FDP Host Events (FDPET=1b: 0h RU Not Written to Capacity, 1h Time Limit Exceeded, 2h CLR Modified RUH, 3h Invalid PID) and Controller Events (FDPET=0b: 80h Media Reallocated, 81h Implicitly Modified RUH).',
    bitsOrValues: 'LID 23h · CDW10.FDPET[8]: 1b=Host Events (0h–3h), 0b=Controller Events (80h–81h)',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.13.1.32 (Fig. 301–303)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 5.2.13.1.32 Fig. 301–303 (pp. 296–297)',
    relatedEntityIds: ['nvme-fdp-subsystem', 'nvme-fdp-reclaim-unit', 'nvme-aer-cdq'],
  },
  {
    id: 'gloss-nvme-fid-1dh',
    term: 'FID 1Dh',
    aliases: ['Feature 1Dh', 'FID=1Dh'],
    kind: 'command-log',
    fullName: 'Flexible Data Placement Feature (FID 1Dh)',
    meaning:
      'Saveable Admin Feature (Set/Get Features) enabling or disabling FDP on an Endurance Group (CDW11.ENDGID) and activating a selected FDP Configuration Index (CDW12.FDPCIDX, CDW12.FDPE=1b); requires zero existing namespaces in the group.',
    bitsOrValues: 'FID 1Dh · CDW11.ENDGID[15:0] · CDW12.FDPCIDX[15:8], FDPE[0] · SV=1b if SSFS=1b',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.30.1.21 (Fig. 499–500)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 5.2.30.1.21 Fig. 499–500 (p. 478)',
    relatedEntityIds: ['nvme-fdp-subsystem', 'nvme-endurance-group'],
  },
  {
    id: 'gloss-nvme-fid-1eh',
    term: 'FID 1Eh',
    aliases: ['Feature 1Eh', 'FID=1Eh'],
    kind: 'command-log',
    fullName: 'Flexible Data Placement Events Feature (FID 1Eh)',
    meaning:
      'Admin Feature enabling or disabling individual FDP Event Types (from Log 23h Fig. 303) on the Reclaim Unit Handle referenced by a namespace Placement Handle (CDW11.PHNDL, NOET, CDW12.FDPEE).',
    bitsOrValues: 'FID 1Eh · CDW11.NOET[23:16], PHNDL[15:0] · CDW12.FDPEE[0]',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.30.1.22 (Fig. 501–506)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 5.2.30.1.22 Fig. 501–506 (pp. 479–480)',
    relatedEntityIds: ['nvme-fdp-subsystem', 'nvme-fdp-ruh', 'nvme-aer-cdq'],
  },
  {
    id: 'gloss-nvme-opcode-01h',
    term: 'Opcode 01h',
    aliases: ['OPC 01h'],
    kind: 'command-log',
    fullName: 'NVM Write (I/O 01h) / Create I/O SQ (Admin 01h)',
    meaning:
      'In the NVM I/O Command Set, Opcode 01h is Write (transferring logical blocks and optional metadata/FDP placement tags from host to NVM). In the Admin Command Set, Opcode 01h is Create I/O Submission Queue.',
    bitsOrValues: 'NVM I/O 01h (Func 000000b, DTD 01b Host->Ctrl) · Admin 01h (Create I/O SQ)',
    specName: 'NVM Express NVM Command Set Specification, Rev 1.3',
    sectionRef: 'Section 3.3.6 (Fig. 22, 70–73) & Base 2.4 Section 5.3.2 (Fig. 143)',
    sourceCitation:
      'NVM Command Set Specification, Rev 1.3, Fig. 22 & Section 3.3.6 (pp. 54–55); NVMe Base 2.4, Fig. 143 (p. 176)',
    relatedEntityIds: ['nvme-io-sq', 'nvme-fdp-subsystem', 'nvme-admin-sq'],
  },
  {
    id: 'gloss-nvme-opcode-02h',
    term: 'Opcode 02h',
    aliases: ['OPC 02h'],
    kind: 'command-log',
    fullName: 'NVM Read (I/O 02h) / Get Log Page (Admin 02h)',
    meaning:
      'In the NVM I/O Command Set, Opcode 02h is Read (fetching logical blocks and optional Protection Information from NVM to host). In the Admin Command Set, Opcode 02h is Get Log Page (retrieving SMART, Telemetry, Error, and FDP logs).',
    bitsOrValues: 'NVM I/O 02h (Func 000000b, DTD 10b Ctrl->Host) · Admin 02h (Get Log Page)',
    specName: 'NVM Express NVM Command Set Specification, Rev 1.3',
    sectionRef: 'Section 3.3.4 (Fig. 22, 53–56) & Base 2.4 Section 5.2.13 (Fig. 143)',
    sourceCitation:
      'NVM Command Set Specification, Rev 1.3, Fig. 22 & Section 3.3.4 (pp. 49–50); NVMe Base 2.4, Fig. 143 (p. 176)',
    relatedEntityIds: ['nvme-io-sq', 'nvme-pi-engine', 'nvme-admin-sq'],
  },
  {
    id: 'gloss-nvme-opcode-19h',
    term: 'Opcode 19h',
    aliases: ['OPC 19h'],
    kind: 'command-log',
    fullName: 'Directive Send (Admin 19h) / NVM Copy (I/O 19h)',
    meaning:
      'In the Admin Command Set, Opcode 19h is Directive Send (used with DOPER=01h, ENDIR=1b to enable Directives like FDP Data Placement 02h). In the NVM I/O Command Set, Opcode 19h is Copy (in-drive LBA-to-LBA copy offloading host bus traffic).',
    bitsOrValues: 'Admin 19h (Directive Send, CDW11 DTYPE/DOPER) · NVM I/O 19h (Copy)',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.8 (Fig. 143, 184–186) & NVM Cmd Set 1.3 Section 3.3.2 (Fig. 22)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Fig. 143 (p. 176) & Section 5.2.8 (pp. 201–202); NVM Command Set 1.3, Fig. 22',
    relatedEntityIds: ['nvme-fdp-subsystem', 'nvme-zns-kv-extensions', 'nvme-admin-sq'],
  },
  {
    id: 'gloss-nvme-opcode-1ch',
    term: 'Opcode 1Ch',
    aliases: ['OPC 1Ch'],
    kind: 'command-log',
    fullName: 'Virtualization Management Admin Command (Opcode 1Ch)',
    meaning:
      'Privileged Admin command executed on an SR-IOV Primary Controller to allocate primary Flexible Resources (ACT=1h), assign VQ/VI slices to Offline Secondary Controllers (ACT=8h), and transition Secondary Controllers Offline (ACT=7h) or Online (ACT=9h).',
    bitsOrValues: 'Admin 1Ch (Func 000111b, DTD 00b) · CDW10: CNTLID[31:16], RT[10:8], ACT[3:0] · CDW11.NR[15:0]',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.3.6 (Fig. 143, 587–590)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Fig. 143 (p. 176) & Section 5.3.6 Fig. 587–590 (pp. 530–532)',
    relatedEntityIds: ['nvme-virt-mgmt-cmd', 'nvme-primary-controller', 'nvme-secondary-controller'],
  },
  {
    id: 'gloss-nvme-cns-01h',
    term: 'CNS 01h',
    kind: 'command-log',
    fullName: 'Identify Controller Data Structure (CNS 01h)',
    meaning:
      '4 KiB Identify (Opcode 06h) data structure reporting global controller capabilities including PCI VID/SSVID, MDTS, CNTLID, CTRATT (FDPS), OACS (VMS), ONCS (SSFS), SQES/CQES, AERL, SGLS, and SUBNQN.',
    bitsOrValues: 'Identify (06h) CDW10.CNS = 01h · 4,096 B data buffer (Fig. 338)',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.14.2.1 (Fig. 336 & Fig. 338)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Fig. 336 (p. 336) & Section 5.2.14.2.1 Fig. 338 (p. 338)',
    relatedEntityIds: ['nvme-controller', 'nvme-subsystem', 'nvme-admin-sq'],
  },
  {
    id: 'gloss-nvme-cns-14h',
    term: 'CNS 14h',
    kind: 'command-log',
    fullName: 'Primary Controller Capabilities Data Structure (CNS 14h)',
    meaning:
      'Identify structure retrieved on a Primary Controller (using CDW10.CNTID) detailing its supported resource types (CRT: VQRS/VIRS) and total, assigned, primary-allocated, private, secondary-max, and granularity counts for VQ and VI resources.',
    bitsOrValues: 'Identify (06h) CDW10.CNS = 14h · Reports VQFRT/VQRFA/VQRFAP/VQPRT & VIFRT/VIRFA/VIRFAP/VIPRT',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.14.3.1 (Fig. 360)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 5.2.14.3.1 Fig. 360 (p. 400)',
    relatedEntityIds: ['nvme-primary-controller', 'nvme-flex-resources-vqvi'],
  },
  {
    id: 'gloss-nvme-cns-15h',
    term: 'CNS 15h',
    kind: 'command-log',
    fullName: 'Secondary Controller List Data Structure (CNS 15h)',
    meaning:
      'Identify structure returning up to 127 32-byte Secondary Controller Entries associated with a Primary Controller, reporting each VF-hosted controller SCID, PCID, SCS.OLS Online/Offline state, SR-IOV VFN, and assigned NVQ/NVI counts.',
    bitsOrValues: 'Identify (06h) CDW10.CNS = 15h · Byte 00 NUMENT (0..127) + 32B SC Entries (Fig. 361–362)',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.14.3.2 (Fig. 361–362)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 5.2.14.3.2 Fig. 361–362 (p. 401)',
    relatedEntityIds: ['nvme-secondary-controller', 'nvme-primary-controller', 'pcie-sriov-vf-array'],
  },
  {
    id: 'gloss-nvme-csi',
    term: 'CSI',
    aliases: ['CDW11.CSI', 'CDW14.CSI'],
    kind: 'register-field',
    fullName: 'Command Set Identifier (NVMe) / Command Slot Identifier (NVMe-MI)',
    meaning:
      'In NVMe Base 2.4, CSI is the 8-bit Command Set Identifier in Identify CDW11 and Get Log Page CDW14 distinguishing NVM (00h), Key Value (01h), ZNS (02h), Subsystem Local Memory (03h), and Computational Programs (04h) namespaces. In NVMe-MI 2.2 message headers (Byte 1 bit 0), CSI selects Command Slot 0 or 1.',
    bitsOrValues: 'NVMe Identify CDW11[31:24] / Log CDW14[31:24]: 00h=NVM, 01h=KV, 02h=ZNS, 03h=SLM, 04h=CPN',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.14.1 (Fig. 334, 337) & NVMe-MI 2.2 Fig. 20',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Fig. 334 (p. 335) & Fig. 337 (p. 338); NVMe-MI Rev 2.2, Sec. 3.1.1 Fig. 20',
    relatedEntityIds: ['nvme-storage-hierarchy', 'nvme-zns-kv-extensions', 'nvme-mi-endpoint'],
  },

  // =========================================================================
  // 2. NVME CONTROLLER REGISTERS, BAR0 PROPERTIES, DOORBELLS & CMB/PMR
  // =========================================================================
  {
    id: 'gloss-nvme-cc-en',
    term: 'CC.EN',
    kind: 'register-field',
    fullName: 'Controller Configuration Enable',
    meaning:
      'Master controller enable bit in BAR0 Controller Configuration (CC): transitioning 0b->1b starts the controller and asserts CSTS.RDY=1b once ready, whereas clearing 1b->0b executes a Controller Reset that deletes all I/O queues and resets controller state.',
    bitsOrValues: 'BAR0+14h (CC) Bit 0 (RW, reset 0b): 1b = enabled; 1b->0b = Controller Reset',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 3.1.4 (Fig. 33, 41)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 3.1.4 Fig. 33 (pp. 52–54) & Fig. 41 (p. 60)',
    relatedEntityIds: ['nvme-bar0-registers', 'nvme-controller'],
  },
  {
    id: 'gloss-nvme-cc-ams',
    term: 'CC.AMS',
    kind: 'register-field',
    fullName: 'Arbitration Mechanism Selected',
    meaning:
      '3-bit field in CC selecting how the controller arbitrates Submission Queue fetches across ASQ and I/O SQs: Round Robin (mandatory default) or Weighted Round Robin with Urgent Priority Class (WRRUPC).',
    bitsOrValues: 'BAR0+14h (CC) Bits[13:11] (RW): 000b=Round Robin, 001b=WRRUPC, 111b=Vendor Specific',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 3.1.4 (Fig. 41)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 3.1.4 Fig. 41 (p. 60)',
    relatedEntityIds: ['nvme-cmd-arbiter', 'nvme-bar0-registers', 'nvme-controller'],
  },
  {
    id: 'gloss-nvme-cc-mps',
    term: 'CC.MPS',
    kind: 'register-field',
    fullName: 'Host Memory Page Size',
    meaning:
      '4-bit exponent in CC configuring the host memory page size used for PRP alignment, ASQ/ACQ base alignment, and HMB sizing; must lie within [CAP.MPSMIN, CAP.MPSMAX] and be set while CC.EN=0b.',
    bitsOrValues: 'BAR0+14h (CC) Bits[10:7] (RW): Page Size = 2^(12 + MPS) bytes (0h=4 KiB .. Fh=128 MiB)',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 3.1.4 (Fig. 41)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 3.1.4 Fig. 41 (p. 60)',
    relatedEntityIds: ['nvme-bar0-registers', 'nvme-prp-sgl-dma', 'nvme-controller'],
  },
  {
    id: 'gloss-nvme-cc-shn',
    term: 'CC.SHN',
    kind: 'register-field',
    fullName: 'Shutdown Notification',
    meaning:
      '2-bit field in CC allowing host software to initiate either a Normal Shutdown (flushing caches and completing in-flight commands gracefully) or an Abrupt Shutdown prior to power removal, monitored via CSTS.SHST.',
    bitsOrValues: 'BAR0+14h (CC) Bits[15:14] (RW): 00b=None, 01b=Normal Shutdown, 10b=Abrupt Shutdown',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 3.1.4 (Fig. 41)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 3.1.4 Fig. 41 (p. 60)',
    relatedEntityIds: ['nvme-bar0-registers', 'nvme-controller'],
  },
  {
    id: 'gloss-nvme-cc-crime',
    term: 'CC.CRIME',
    kind: 'register-field',
    fullName: 'Controller Ready Independent of Media Enable',
    meaning:
      'Control bit in CC enabling Controller Ready Independent of Media mode (when CAP.CRMS=11b) so the controller asserts CSTS.RDY=1b within CRTO.CRIMT for non-media Admin commands before NAND media finishes mounting by CRTO.CRWMT.',
    bitsOrValues: 'BAR0+14h (CC) Bit 24 (RW if CAP.CRMS=11b, else RO 0b): 0b=CRWM, 1b=CRIM',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 3.1.4 (Fig. 41) & Section 3.5.3–3.5.4',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Fig. 41 (p. 60) & Section 3.5.3–3.5.4',
    relatedEntityIds: ['nvme-bar0-registers', 'nvme-controller'],
  },
  {
    id: 'gloss-nvme-cc-iosqes',
    term: 'CC.IOSQES',
    aliases: ['CC.IOCQES'],
    kind: 'register-field',
    fullName: 'I/O Submission & Completion Queue Entry Sizes',
    meaning:
      'Power-of-two entry size fields in CC required before creating any I/O queues: IOSQES=6h configures 64-byte SQEs (2^6) and IOCQES=4h configures 16-byte CQEs (2^4) for the NVM Command Set.',
    bitsOrValues: 'BAR0+14h (CC): IOSQES Bits[19:16] = 6h (64 B) · IOCQES Bits[23:20] = 4h (16 B)',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 3.1.4 (Fig. 41)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 3.1.4 Fig. 41 (p. 60)',
    relatedEntityIds: ['nvme-bar0-registers', 'nvme-io-sq', 'nvme-io-cq'],
  },
  {
    id: 'gloss-nvme-csts-rdy',
    term: 'CSTS.RDY',
    kind: 'register-field',
    fullName: 'Controller Status Ready',
    meaning:
      'Handshake status bit in BAR0 Controller Status (CSTS) that the controller sets to 1b when ready to process Submission Queue entries after CC.EN=1b, and clears to 0b after CC.EN=0b once controller reset completes and registers can be reconfigured.',
    bitsOrValues: 'BAR0+1Ch (CSTS) Bit 0 (RO, reset 0b): 1b = ready for commands; 0b = disabled/reset done',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 3.1.4 (Fig. 42)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 3.1.4 Fig. 42 (p. 63)',
    relatedEntityIds: ['nvme-bar0-registers', 'nvme-controller'],
  },
  {
    id: 'gloss-nvme-csts-cfs',
    term: 'CSTS.CFS',
    kind: 'register-field',
    fullName: 'Controller Fatal Status',
    meaning:
      'Status bit in CSTS asserted to 1b when an unrecoverable fatal controller error occurs that cannot be reported through an Admin or I/O Completion Queue, or while an SR-IOV Secondary Controller is in the Offline state.',
    bitsOrValues: 'BAR0+1Ch (CSTS) Bit 1 (RO): 1b = fatal error (or Offline Secondary Ctrl); 0b = healthy',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 3.1.4 (Fig. 42)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 3.1.4 Fig. 42 (p. 63)',
    relatedEntityIds: ['nvme-bar0-registers', 'nvme-controller', 'ocp-error-recovery-c1'],
  },
  {
    id: 'gloss-nvme-csts-shst',
    term: 'CSTS.SHST',
    kind: 'register-field',
    fullName: 'Shutdown Status',
    meaning:
      '2-bit status field in CSTS reporting progress of a host-requested shutdown initiated via CC.SHN (or NSSD), transitioning from Normal Operation (00b) through Shutdown Processing Occurring (01b) to Shutdown Processing Complete (10b).',
    bitsOrValues: 'BAR0+1Ch (CSTS) Bits[3:2] (RO): 00b=Normal, 01b=In Progress, 10b=Complete',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 3.1.4 (Fig. 42)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 3.1.4 Fig. 42 (p. 63)',
    relatedEntityIds: ['nvme-bar0-registers', 'nvme-controller'],
  },
  {
    id: 'gloss-nvme-csts-nssro',
    term: 'CSTS.NSSRO',
    kind: 'register-field',
    fullName: 'NVM Subsystem Reset Occurred',
    meaning:
      'Read/Write-1-to-Clear bit in CSTS indicating that the most recent NVM Subsystem Reset occurred while power remained applied (rather than a cold power-on reset); valid when CAP.NSSRS=1b.',
    bitsOrValues: 'BAR0+1Ch (CSTS) Bit 4 (RWC): 1b = NSSR occurred with power applied; write 1b to clear',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 3.1.4 (Fig. 42)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 3.1.4 Fig. 42 (p. 63)',
    relatedEntityIds: ['nvme-bar0-registers', 'nvme-subsystem'],
  },
  {
    id: 'gloss-nvme-cap-dstrd',
    term: 'CAP.DSTRD',
    kind: 'register-field',
    fullName: 'Doorbell Stride',
    meaning:
      '4-bit capability field in BAR0 CAP defining the byte spacing between consecutive Submission Queue Tail and Completion Queue Head doorbell registers starting at BAR0+1000h; stride = 2^(2 + DSTRD) bytes (0h = packed 4-byte stride).',
    bitsOrValues: 'BAR0+00h (CAP) Bits[35:32] (RO): stride = (4 << DSTRD) bytes (0h = 4 B)',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 3.1.4.1 (Fig. 36)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 3.1.4.1 Fig. 36 (p. 55)',
    relatedEntityIds: ['nvme-bar0-registers', 'nvme-shadow-doorbell'],
  },
  {
    id: 'gloss-nvme-cap-mqes',
    term: 'CAP.MQES',
    kind: 'register-field',
    fullName: 'Maximum Queue Entries Supported',
    meaning:
      'Zero-based 16-bit capability field in BAR0 CAP advertising the maximum number of entries supported in any individual I/O Submission Queue or I/O Completion Queue on a PCIe NVMe controller (minimum 1h = 2 entries; e.g., 03FFh = 1,024 entries).',
    bitsOrValues: 'BAR0+00h (CAP) Bits[15:0] (RO, 0-based): max entries = MQES + 1 (min 1h -> 2)',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 3.1.4.1 (Fig. 36)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 3.1.4.1 Fig. 36 (p. 55)',
    relatedEntityIds: ['nvme-bar0-registers', 'nvme-io-sq', 'nvme-io-cq'],
  },
  {
    id: 'gloss-nvme-cap-cmbs',
    term: 'CAP.CMBS',
    kind: 'register-field',
    fullName: 'Controller Memory Buffer Supported',
    meaning:
      'Capability bit in BAR0 CAP indicating whether the PCIe controller exposes a Controller Memory Buffer (CMB) whose BAR location and size become visible once CMBMSC.CRE is set to 1b.',
    bitsOrValues: 'BAR0+00h (CAP) Bit 57 (RO): 1b = CMB supported; 0b = not supported',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 3.1.4.1 (Fig. 36)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 3.1.4.1 Fig. 36 (p. 55)',
    relatedEntityIds: ['nvme-cmb-pmr', 'nvme-bar0-registers'],
  },
  {
    id: 'gloss-nvme-cap-cps',
    term: 'CAP.CPS',
    kind: 'register-field',
    fullName: 'Controller Power Scope',
    meaning:
      '2-bit capability field in BAR0 CAP specifying the power-removal and shutdown boundary governed by the controller (Controller, Domain, or entire NVM Subsystem scope).',
    bitsOrValues: 'BAR0+00h (CAP) Bits[47:46] (RO): 00b=Not Reported, 01b=Controller, 10b=Domain, 11b=NVM Subsystem',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 3.1.4.1 (Fig. 36)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 3.1.4.1 Fig. 36 (p. 55)',
    relatedEntityIds: ['nvme-bar0-registers', 'nvme-subsystem', 'nvme-domain'],
  },
  {
    id: 'gloss-nvme-cap-crms',
    term: 'CAP.CRMS',
    kind: 'register-field',
    fullName: 'Controller Ready Modes Supported',
    meaning:
      '2-bit capability field in BAR0 CAP advertising whether the controller supports Controller Ready With Media (CRWMS, bit 59) and optionally Controller Ready Independent of Media (CRIMS, bit 60).',
    bitsOrValues: 'BAR0+00h (CAP) Bits[60:59] (RO): 01b=CRWM only, 11b=CRWM + CRIM supported',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 3.1.4.1 (Fig. 36)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 3.1.4.1 Fig. 36 (p. 55)',
    relatedEntityIds: ['nvme-bar0-registers', 'nvme-controller'],
  },
  {
    id: 'gloss-nvme-cap-to',
    term: 'CAP.TO',
    aliases: ['CAP.CQR'],
    kind: 'register-field',
    fullName: 'Controller Timeout & Contiguous Queues Required',
    meaning:
      'CAP.TO reports the worst-case time in 500 ms units for CSTS.RDY to transition after CC.EN changes (pre-CRTO baseline), while CAP.CQR indicates whether I/O queues must be physically contiguous in host memory.',
    bitsOrValues: 'BAR0+00h (CAP): TO Bits[31:24] (500 ms units) · CQR Bit 16 (1b = contiguous required)',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 3.1.4.1 (Fig. 36)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 3.1.4.1 Fig. 36 (p. 55)',
    relatedEntityIds: ['nvme-bar0-registers', 'nvme-controller'],
  },
  {
    id: 'gloss-nvme-aqa-asqs',
    term: 'AQA.ASQS',
    aliases: ['AQA', 'AQA.ACQS'],
    kind: 'register-field',
    fullName: 'Admin Queue Attributes (ASQS / ACQS)',
    meaning:
      '32-bit BAR0 register programmed while CC.EN=0b to define the zero-based sizes of the Admin Submission Queue (ASQS, 2..4,096 entries) and Admin Completion Queue (ACQS, 2..4,096 entries).',
    bitsOrValues: 'BAR0+24h (AQA, RW): ACQS Bits[27:16] · ASQS Bits[11:0] (0-based, legal 1h–FFFh)',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 3.1.4 (Fig. 44)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 3.1.4 Fig. 44 (p. 66)',
    relatedEntityIds: ['nvme-bar0-registers', 'nvme-admin-sq', 'nvme-admin-cq'],
  },
  {
    id: 'gloss-nvme-asq',
    term: 'ASQ',
    aliases: ['ASQ.ASQB'],
    kind: 'register-field',
    fullName: 'Admin Submission Queue Base Address',
    meaning:
      '64-bit BAR0 register holding the page-aligned physical base address (bits 63:12) of the physically contiguous host-memory Admin Submission Queue (Queue ID 0) configured before asserting CC.EN=1b.',
    bitsOrValues: 'BAR0+28h (8 B, RW): ASQB Bits[63:12] page-aligned per CC.MPS; Bits[11:0] RO 0h',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 3.1.4 (Fig. 45)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 3.1.4 Fig. 45 (p. 66)',
    relatedEntityIds: ['nvme-admin-sq', 'nvme-bar0-registers', 'host-dram-memory'],
  },
  {
    id: 'gloss-nvme-acq',
    term: 'ACQ',
    aliases: ['ACQ.ACQB'],
    kind: 'register-field',
    fullName: 'Admin Completion Queue Base Address',
    meaning:
      '64-bit BAR0 register holding the page-aligned physical base address (bits 63:12) of the physically contiguous, zero-initialized Admin Completion Queue (Queue ID 0, always mapped to Interrupt Vector 0).',
    bitsOrValues: 'BAR0+30h (8 B, RW): ACQB Bits[63:12] page-aligned per CC.MPS; Bits[11:0] RO 0h',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 3.1.4 (Fig. 46)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 3.1.4 Fig. 46 (p. 67)',
    relatedEntityIds: ['nvme-admin-cq', 'nvme-bar0-registers', 'host-dram-memory'],
  },
  {
    id: 'gloss-nvme-nssr-nssrc',
    term: 'NSSR.NSSRC',
    aliases: ['NSSR'],
    kind: 'register-field',
    fullName: 'NVM Subsystem Reset Control',
    meaning:
      '32-bit BAR0 reset trigger register; writing the ASCII magic value 4E564D65h ("NVMe") triggers a subsystem-wide NVM Subsystem Reset (setting CSTS.NSSRO=1b across controllers when CAP.NSSRS=1b), while all other writes are ignored and reads return 0h.',
    bitsOrValues: 'BAR0+20h (NSSR, RW): write 4E564D65h ("NVMe") to trigger NSSR; reads return 0h',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 3.1.4 (Fig. 43)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 3.1.4 Fig. 43 (p. 66)',
    relatedEntityIds: ['nvme-bar0-registers', 'nvme-subsystem', 'ocp-error-recovery-c1'],
  },
  {
    id: 'gloss-nvme-crto-crwmt',
    term: 'CRTO.CRWMT',
    kind: 'register-field',
    fullName: 'Controller Ready With Media Timeout',
    meaning:
      '16-bit read-only timeout in BAR0 CRTO stating the worst-case time (in 500 ms units) for the controller and all attached namespaces/media to become ready after CC.EN transitions 0b->1b in CRWM mode (or for media to finish mounting in CRIM mode).',
    bitsOrValues: 'BAR0+68h (CRTO) Bits[15:0] (RO): 500 ms units (>= CRTO.CRIMT)',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 3.1.4 (Fig. 57)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 3.1.4 Fig. 57 (p. 73)',
    relatedEntityIds: ['nvme-bar0-registers', 'nvme-controller'],
  },
  {
    id: 'gloss-nvme-crto-crimt',
    term: 'CRTO.CRIMT',
    kind: 'register-field',
    fullName: 'Controller Ready Independent of Media Timeout',
    meaning:
      '16-bit read-only timeout in BAR0 CRTO specifying the worst-case time (in 500 ms units, up to FFh = 127.5 s) for CSTS.RDY to assert 1b when CC.CRIME=1b (0h if CAP.CRMS.CRIMS=0b).',
    bitsOrValues: 'BAR0+68h (CRTO) Bits[31:16] (RO): 500 ms units (0h if CRIM unsupported)',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 3.1.4 (Fig. 57)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 3.1.4 Fig. 57 (p. 73)',
    relatedEntityIds: ['nvme-bar0-registers', 'nvme-controller'],
  },
  {
    id: 'gloss-nvme-cmbmsc-cre',
    term: 'CMBMSC.CRE',
    aliases: ['CMBMSC', 'CMBMSC.CMSE'],
    kind: 'register-field',
    fullName: 'CMB Capabilities Registers Enabled',
    meaning:
      'Enable bit in the 64-bit BAR0 CMB Memory Space Control register (CMBMSC) that exposes valid CMBLOC (38h) and CMBSZ (3Ch) contents when set to 1b; CMBMSC.CMSE (bit 1) then activates the controller memory address window.',
    bitsOrValues: 'BAR0+50h (CMBMSC, 8 B, RW): Bit 0 CRE · Bit 1 CMSE · Bits[63:12] CBA',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 3.1.4 (Fig. 52) & Section 8.2.1',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 3.1.4 Fig. 52 (p. 71) & Section 8.2.1',
    relatedEntityIds: ['nvme-cmb-pmr', 'nvme-bar0-registers'],
  },
  {
    id: 'gloss-nvme-pmrctl-en',
    term: 'PMRCTL.EN',
    aliases: ['PMRCTL'],
    kind: 'register-field',
    fullName: 'Persistent Memory Region Enable',
    meaning:
      'Control bit in BAR0 PMRCTL enabling host PCIe memory reads and writes to the Persistent Memory Region BAR; the region is ready for access once PMRSTS.NRDY clears to 0b.',
    bitsOrValues: 'BAR0+E04h (PMRCTL, 4 B) Bit 0 (RW, reset 0b): 1b = enable PMR; 0b = disable PMR',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 3.1.4 (Fig. 59) & Section 8.2.5',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 3.1.4 Fig. 59 (p. 74) & Section 8.2.5',
    relatedEntityIds: ['nvme-cmb-pmr', 'nvme-bar0-registers'],
  },
  {
    id: 'gloss-nvme-pmrsts-nrdy',
    term: 'PMRSTS.NRDY',
    aliases: ['PMRSTS'],
    kind: 'register-field',
    fullName: 'Persistent Memory Region Not Ready',
    meaning:
      'Status bit in BAR0 PMRSTS polled by the host during PMR enable/disable handshakes: PMR is accessible only when PMRCTL.EN=1b and PMRSTS.NRDY=0b.',
    bitsOrValues: 'BAR0+E08h (PMRSTS, 4 B) Bit 8 (RO): 0b (with EN=1b) = ready; 1b = not ready',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 3.1.4 (Fig. 60) & Section 8.2.5',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 3.1.4 Fig. 60 (p. 75) & Section 8.2.5',
    relatedEntityIds: ['nvme-cmb-pmr', 'nvme-bar0-registers'],
  },
  {
    id: 'gloss-nvme-oacs-vms',
    term: 'OACS.VMS',
    kind: 'register-field',
    fullName: 'Virtualization Management Supported',
    meaning:
      'Bit 7 of Optional Admin Command Support (OACS) in Identify Controller (CNS 01h) indicating that the controller is an SR-IOV Primary Controller supporting the Virtualization Management Admin command (Opcode 1Ch).',
    bitsOrValues: 'Identify Controller (CNS 01h) OACS Bytes[257:256] Bit 7: 1b = Opcode 1Ch supported',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.14.2.1 (Fig. 338)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 5.2.14.2.1 Fig. 338 (p. 338)',
    relatedEntityIds: ['nvme-primary-controller', 'nvme-virt-mgmt-cmd'],
  },
  {
    id: 'gloss-nvme-sqytdbl',
    term: 'SQyTDBL',
    aliases: ['SQ0TDBL', 'SQxTDBL'],
    kind: 'register-field',
    fullName: 'Submission Queue y Tail Doorbell',
    meaning:
      'Write-only 32-bit BAR0 MMIO doorbell register written by the host with the updated 16-bit Submission Queue Tail index (SQT) after posting one or more 64-byte SQEs into queue y (y=0 for Admin SQ).',
    bitsOrValues: 'BAR0 + 1000h + (2y * (4 << CAP.DSTRD)) · Bits[15:0] SQT (RW, reset 0h)',
    specName: 'NVMe over PCIe Transport Specification, Rev 1.4',
    sectionRef: 'Section 3.1.2.1 (Fig. 4–5)',
    sourceCitation:
      'NVMe over PCIe Transport Specification, Rev 1.4, Section 3.1.2 Fig. 4 (p. 9) & Fig. 5 (p. 10)',
    relatedEntityIds: ['nvme-bar0-registers', 'nvme-admin-sq', 'nvme-io-sq'],
  },
  {
    id: 'gloss-nvme-cqyhdbl',
    term: 'CQyHDBL',
    aliases: ['CQ0HDBL', 'CQxHDBL'],
    kind: 'register-field',
    fullName: 'Completion Queue y Head Doorbell',
    meaning:
      'Write-only 32-bit BAR0 MMIO doorbell register written by the host with the updated 16-bit Completion Queue Head index (CQH) after consuming 16-byte CQEs from queue y, releasing CQ slots and acknowledging MSI-X interrupts.',
    bitsOrValues: 'BAR0 + 1000h + ((2y + 1) * (4 << CAP.DSTRD)) · Bits[15:0] CQH (RW, reset 0h)',
    specName: 'NVMe over PCIe Transport Specification, Rev 1.4',
    sectionRef: 'Section 3.1.2.1 (Fig. 4 & Fig. 6)',
    sourceCitation:
      'NVMe over PCIe Transport Specification, Rev 1.4, Section 3.1.2 Fig. 4 (p. 9) & Fig. 6 (p. 10)',
    relatedEntityIds: ['nvme-bar0-registers', 'nvme-admin-cq', 'nvme-io-cq'],
  },
  {
    id: 'gloss-nvme-sq1tdbl',
    term: 'SQ1TDBL',
    kind: 'register-field',
    fullName: 'I/O Submission Queue 1 Tail Doorbell',
    meaning:
      'BAR0 MMIO doorbell register for I/O Submission Queue 1 (offset 1008h when CAP.DSTRD=0h); writing the new tail pointer notifies the controller to DMA-fetch newly queued I/O SQEs from SQ1.',
    bitsOrValues: 'BAR0 + 1000h + (2 * (4 << CAP.DSTRD)) (1008h @ DSTRD=0h) · Bits[15:0] SQT',
    specName: 'NVMe over PCIe Transport Specification, Rev 1.4',
    sectionRef: 'Section 3.1.2 (Fig. 4–5)',
    sourceCitation:
      'NVMe over PCIe Transport Specification, Rev 1.4, Section 3.1.2 Fig. 4 (p. 9) & Fig. 5 (p. 10)',
    relatedEntityIds: ['nvme-io-sq', 'nvme-bar0-registers'],
  },
  {
    id: 'gloss-nvme-cq1hdbl',
    term: 'CQ1HDBL',
    kind: 'register-field',
    fullName: 'I/O Completion Queue 1 Head Doorbell',
    meaning:
      'BAR0 MMIO doorbell register for I/O Completion Queue 1 (offset 100Ch when CAP.DSTRD=0h); host writes advance the consumed CQE head pointer in CQ1 and re-arm interrupt delivery.',
    bitsOrValues: 'BAR0 + 1000h + (3 * (4 << CAP.DSTRD)) (100Ch @ DSTRD=0h) · Bits[15:0] CQH',
    specName: 'NVMe over PCIe Transport Specification, Rev 1.4',
    sectionRef: 'Section 3.1.2 (Fig. 4 & Fig. 6)',
    sourceCitation:
      'NVMe over PCIe Transport Specification, Rev 1.4, Section 3.1.2 Fig. 4 (p. 9) & Fig. 6 (p. 10)',
    relatedEntityIds: ['nvme-io-cq', 'nvme-bar0-registers'],
  },
  {
    id: 'gloss-nvme-shadow-doorbell',
    term: 'Shadow Doorbell',
    aliases: ['Shadow Doorbell Buffer', 'Opcode 7Ch'],
    kind: 'protocol-concept',
    fullName: 'Shadow Doorbell Buffer (Doorbell Buffer Config, Opcode 7Ch)',
    meaning:
      'Host-memory page registered via Doorbell Buffer Config (Admin Opcode 7Ch, PRP1) mirroring BAR0 SQyTDBL/CQyHDBL entries so virtualized or busy drivers update queue tails in DRAM and ring expensive MMIO doorbells only when crossing EventIdx.',
    bitsOrValues: 'Admin Opcode 7Ch PRP1 · 32-bit entries at 2y*(4<<DSTRD) & (2y+1)*(4<<DSTRD)',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.3.5 (Fig. 143, 584–585)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Fig. 143 (p. 176) & Section 5.3.5 Fig. 584–585 (p. 529)',
    relatedEntityIds: ['nvme-shadow-doorbell', 'nvme-bar0-registers', 'host-dram-memory'],
  },
  {
    id: 'gloss-nvme-eventidx',
    term: 'EventIdx',
    aliases: ['EventIdx Buffer'],
    kind: 'protocol-concept',
    fullName: 'Event Index (EventIdx) Buffer',
    meaning:
      'Companion host-memory page registered via Doorbell Buffer Config (Opcode 7Ch, PRP2) written by the controller with the latest doorbell index requiring notification, suppressing redundant VM-Exit MMIO doorbell writes while the controller is actively polling.',
    bitsOrValues: 'Admin Opcode 7Ch PRP2 · 32-bit threshold entries parallel to Shadow Doorbell Buffer',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.3.5 (Fig. 584 & Fig. 586)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 5.3.5 Fig. 584 & Fig. 586 (p. 529)',
    relatedEntityIds: ['nvme-shadow-doorbell', 'host-dram-memory'],
  },
  {
    id: 'gloss-nvme-cmb',
    term: 'CMB',
    kind: 'protocol-concept',
    fullName: 'Controller Memory Buffer',
    meaning:
      'General-purpose read/write memory region inside the SSD controller exposed over a PCIe BAR (described by CMBLOC/CMBSZ and enabled via CMBMSC) allowing hosts to place I/O SQs, CQs, PRP/SGL lists, or P2P DMA data buffers directly on the drive.',
    bitsOrValues: 'CAP.CMBS[57] · CMBLOC(38h) · CMBSZ(3Ch) · CMBMSC(50h)',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 3.1.4 (Fig. 47–48, 52–55) & Section 8.2.1',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Fig. 47–48 (pp. 67–68), Fig. 52–55 (pp. 71–72) & Section 8.2.1',
    relatedEntityIds: ['nvme-cmb-pmr', 'nvme-bar0-registers', 'nvme-io-sq'],
  },
  {
    id: 'gloss-nvme-pmr',
    term: 'PMR',
    kind: 'protocol-concept',
    fullName: 'Persistent Memory Region',
    meaning:
      'Byte-addressable non-volatile memory region exposed across an entire PCIe BAR (PMRCAP.BIR) that retains written data across power cycles once enabled via PMRCTL.EN=1b and PMRSTS.NRDY=0b.',
    bitsOrValues: 'CAP.PMRS[56] · PMRCAP(E00h) · PMRCTL(E04h) · PMRSTS(E08h) · PMRMSCL/U(E14h–E18h)',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 3.1.4 (Fig. 58–64) & Section 8.2.5',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Fig. 58–64 (pp. 73–77) & Section 8.2.5',
    relatedEntityIds: ['nvme-cmb-pmr', 'nvme-bar0-registers'],
  },

  // =========================================================================
  // 3. NVME COMMAND & QUEUE STRUCTURES (SQE, CQE, PRP, SGL, AER, CDQ)
  // =========================================================================
  {
    id: 'gloss-nvme-sqe',
    term: 'SQE',
    kind: 'protocol-concept',
    fullName: 'Submission Queue Entry',
    meaning:
      'Fixed 64-byte NVMe command descriptor placed by the host into an Admin or I/O Submission Queue ring buffer containing CDW0 (OPC/FUSE/PSDT/CID), NSID, MPTR, DPTR (PRP1/PRP2 or SGL1), and command-specific dwords CDW10–CDW15.',
    bitsOrValues: '64 bytes (CDW0–CDW15; 2^6 via CC.IOSQES=6h)',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 4.1.1 (Fig. 92–93)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 4.1.1 Fig. 92 (p. 139) & Fig. 93 (p. 140)',
    relatedEntityIds: ['nvme-io-sq', 'nvme-admin-sq', 'host-nvme-driver'],
  },
  {
    id: 'gloss-nvme-cqe',
    term: 'CQE',
    kind: 'protocol-concept',
    fullName: 'Completion Queue Entry',
    meaning:
      'Fixed 16-byte completion descriptor DMA-written by the controller into a Completion Queue containing command-specific DW0–DW1, SQ Head Pointer (SQHD) and SQID in DW2, and CID, Phase Tag (P), and Status Field (SCT/SC) in DW3.',
    bitsOrValues: '16 bytes (DW0–DW3; 2^4 via CC.IOCQES=4h)',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 4.2.1 (Fig. 97–99, 101)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 4.2.1 Fig. 97–98 (p. 144) & Fig. 99/101 (p. 145)',
    relatedEntityIds: ['nvme-io-cq', 'nvme-admin-cq', 'nvme-msix-coalescing'],
  },
  {
    id: 'gloss-nvme-cdw0-psdt',
    term: 'CDW0.PSDT',
    aliases: ['PSDT'],
    kind: 'register-field',
    fullName: 'PRP or SGL for Data Transfer',
    meaning:
      '2-bit selector in SQE CDW0 specifying whether Data Pointer (DPTR) uses Physical Region Pages (PRPs) or Scatter Gather Lists (SGLs); PCIe Admin commands strictly require PSDT=00b (PRPs only).',
    bitsOrValues: 'SQE CDW0 Bits[15:14]: 00b=PRPs, 01b=SGL (MPTR addr), 10b=SGL (MPTR SGL seg), 11b=Reserved',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 4.1.1 (Fig. 92)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 4.1.1 Fig. 92 (p. 139)',
    relatedEntityIds: ['nvme-prp-sgl-dma', 'nvme-io-sq', 'nvme-admin-sq'],
  },
  {
    id: 'gloss-nvme-fuse',
    term: 'FUSE',
    aliases: ['CDW0.FUSE'],
    kind: 'register-field',
    fullName: 'Fused Operation Field',
    meaning:
      '2-bit field in SQE CDW0 linking two adjacent commands in the same Submission Queue into a single atomic fused operation (such as Compare + Write) executed without intervening modifications.',
    bitsOrValues: 'SQE CDW0 Bits[9:8]: 00b=Normal, 01b=First fused cmd, 10b=Second fused cmd, 11b=Reserved',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 4.1.1 (Fig. 92)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 4.1.1 Fig. 92 (p. 139)',
    relatedEntityIds: ['nvme-io-sq', 'nvme-controller'],
  },
  {
    id: 'gloss-nvme-cid',
    term: 'CID',
    aliases: ['CDW0.CID', 'DW3.CID'],
    kind: 'register-field',
    fullName: 'Command Identifier',
    meaning:
      '16-bit host-assigned tag unique among all outstanding commands on a given Submission Queue, echoed back in CQE DW3[15:0] alongside SQID so the host matches out-of-order completions (FFFFh is reserved for non-command errors).',
    bitsOrValues: 'SQE CDW0[31:16] & CQE DW3[15:0]: 0000h–FFFEh (FFFFh avoided)',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 4.1.1 (Fig. 92) & Section 4.2.1 (Fig. 99)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Fig. 92 (p. 139) & Fig. 99 (p. 145)',
    relatedEntityIds: ['nvme-io-sq', 'nvme-io-cq', 'nvme-admin-sq', 'nvme-admin-cq'],
  },
  {
    id: 'gloss-nvme-opc',
    term: 'OPC',
    aliases: ['CDW0.OPC'],
    kind: 'register-field',
    fullName: 'Command Opcode',
    meaning:
      '8-bit operation code in SQE CDW0[7:0] identifying the Admin or I/O command to execute; bits 7:2 encode the function while bits 1:0 encode Data Transfer Direction (00b None, 01b Host->Ctrl, 10b Ctrl->Host, 11b Bi-Directional).',
    bitsOrValues: 'SQE CDW0 Bits[7:0]: Function[7:2] + DTD[1:0]',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 4.1.1 (Fig. 92)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 4.1.1 Fig. 92 (p. 139)',
    relatedEntityIds: ['nvme-io-sq', 'nvme-admin-sq', 'nvme-controller'],
  },
  {
    id: 'gloss-nvme-nsid',
    term: 'NSID',
    kind: 'register-field',
    fullName: 'Namespace Identifier',
    meaning:
      '32-bit identifier in SQE Bytes 07:04 selecting the target namespace for an I/O or namespace-scoped Admin command; cleared to 0h when unused and set to FFFFFFFFh for supported broadcast operations.',
    bitsOrValues: 'SQE Bytes[07:04] (4 B): 0h=unused, 1h–FFFFFFFEh=target NS, FFFFFFFFh=broadcast',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 4.1.1 (Fig. 93)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 4.1.1 Fig. 93 (p. 140)',
    relatedEntityIds: ['nvme-namespace', 'nvme-io-sq', 'nvme-admin-sq'],
  },
  {
    id: 'gloss-nvme-mptr',
    term: 'MPTR',
    kind: 'register-field',
    fullName: 'Metadata Pointer',
    meaning:
      '64-bit physical address (or SGL segment pointer when PSDT=10b) in SQE Bytes 23:16 pointing to a separate host metadata buffer used by DIX (MSET=0b) namespaces.',
    bitsOrValues: 'SQE Bytes[23:16] (8 B): separate metadata buffer address for DIX transfers',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 4.1.1 (Fig. 93)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 4.1.1 Fig. 93 (p. 140)',
    relatedEntityIds: ['nvme-pi-engine', 'nvme-prp-sgl-dma', 'nvme-namespace'],
  },
  {
    id: 'gloss-nvme-slba',
    term: 'SLBA',
    kind: 'register-field',
    fullName: 'Starting Logical Block Address',
    meaning:
      '64-bit starting LBA across Command Dword 10 (bits 31:0) and Command Dword 11 (bits 63:32) specifying the first logical block accessed by NVM Read, Write, Compare, Verify, and Write Zeroes commands.',
    bitsOrValues: 'Write/Read CDW10[31:0] + CDW11[31:0] -> 64-bit SLBA (0 .. NSZE-1)',
    specName: 'NVM Express NVM Command Set Specification, Rev 1.3',
    sectionRef: 'Section 3.3.4 (Fig. 53) & Section 3.3.6 (Fig. 70)',
    sourceCitation:
      'NVM Command Set Specification, Rev 1.3, Fig. 53 (p. 49) & Fig. 70 (p. 54)',
    relatedEntityIds: ['nvme-io-sq', 'nvme-namespace', 'ssd-l2p-mapping-table'],
  },
  {
    id: 'gloss-nvme-nlb',
    term: 'NLB',
    aliases: ['CDW12.NLB'],
    kind: 'register-field',
    fullName: 'Number of Logical Blocks',
    meaning:
      'Zero-based 16-bit block count in NVM Read/Write CDW12[15:0] specifying how many consecutive logical blocks to transfer (actual block count = NLB + 1, capped by controller MDTS).',
    bitsOrValues: 'Write/Read CDW12 Bits[15:0] (0-based): blocks transferred = NLB + 1 (1..65,536)',
    specName: 'NVM Express NVM Command Set Specification, Rev 1.3',
    sectionRef: 'Section 3.3.4 (Fig. 54) & Section 3.3.6 (Fig. 71)',
    sourceCitation:
      'NVM Command Set Specification, Rev 1.3, Fig. 54 (p. 49) & Fig. 71 (p. 54)',
    relatedEntityIds: ['nvme-io-sq', 'nvme-namespace'],
  },
  {
    id: 'gloss-nvme-prp',
    term: 'PRP',
    kind: 'protocol-concept',
    fullName: 'Physical Region Page',
    meaning:
      '64-bit host physical memory page pointer sized to CC.MPS (typically 4 KiB) with a dword-aligned byte offset (bits 1:0 = 00b); chains of PRPs form PRP Lists to describe scatter-gather DMA payloads without byte-length fields.',
    bitsOrValues: '64-bit pointer: Page Base Address[63:n+1] + Offset[n:0] (bits 1:0 = 00b)',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 4.3.1 (Fig. 110–111)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 4.3.1 Fig. 110–111 (p. 158)',
    relatedEntityIds: ['nvme-prp-sgl-dma', 'ssd-host-frontend', 'host-dram-memory'],
  },
  {
    id: 'gloss-nvme-prp1',
    term: 'PRP1',
    kind: 'register-field',
    fullName: 'PRP Entry 1 (SQE Data Pointer)',
    meaning:
      'First 64-bit Physical Region Page pointer in SQE Bytes 31:24 locating the start of the command data buffer (may carry a non-zero dword-aligned offset within the first CC.MPS memory page).',
    bitsOrValues: 'SQE Bytes[31:24] (8 B): first page address + optional dword-aligned offset',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 4.1.1 (Fig. 93) & Section 4.3.1 (Fig. 110)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Fig. 93 (p. 140) & Fig. 110 (p. 158)',
    relatedEntityIds: ['nvme-prp-sgl-dma', 'nvme-io-sq', 'nvme-admin-sq'],
  },
  {
    id: 'gloss-nvme-prp2',
    term: 'PRP2',
    kind: 'register-field',
    fullName: 'PRP Entry 2 (SQE Second Page or PRP List Pointer)',
    meaning:
      'Second 64-bit PRP field in SQE Bytes 39:32: reserved when the transfer fits inside PRP1, holds the page-aligned address of the second page if exactly one page boundary is crossed, or points to a PRP List in host memory when spanning more than two pages.',
    bitsOrValues: 'SQE Bytes[39:32] (8 B): 2nd page base (offset 0) or PRP List pointer',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 4.1.1 (Fig. 93) & Section 4.3.1 (Fig. 110–111)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Fig. 93 (p. 140) & Fig. 110–111 (p. 158)',
    relatedEntityIds: ['nvme-prp-sgl-dma', 'nvme-io-sq', 'nvme-admin-sq'],
  },
  {
    id: 'gloss-nvme-sgl',
    term: 'SGL',
    aliases: ['SGL1'],
    kind: 'protocol-concept',
    fullName: 'Scatter Gather List',
    meaning:
      'Linked list of 16-byte descriptors (starting in SQE Bytes 39:24 as SGL1 when CDW0.PSDT=01b/10b) describing arbitrary byte-granularity host memory extents via Data Block (0h), Bit Bucket (1h), Segment (2h), Last Segment (3h), and Keyed Data Block (4h) descriptors.',
    bitsOrValues: '16 B descriptors · Byte 15 SGLID: SGLDT[7:4] (0h–5h) + SGLDST[3:0]',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 4.3.2 (Fig. 93, 115–119)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Fig. 93 (p. 140) & Section 4.3.2 Fig. 115–119 (pp. 159–162)',
    relatedEntityIds: ['nvme-prp-sgl-dma', 'ssd-host-frontend', 'host-dram-memory'],
  },
  {
    id: 'gloss-nvme-aer',
    term: 'AER',
    aliases: ['Opcode 0Ch', 'OPC 0Ch'],
    kind: 'command-log',
    fullName: 'Asynchronous Event Request (NVMe Admin Opcode 0Ch)',
    meaning:
      'Long-lived Admin command armed in advance by the host (up to AERL+1 outstanding) that completes asynchronously only when an enabled SMART, Namespace, Telemetry, or OCP DSSD notice occurs, returning AET/AEI/LID in CQE DW0. (In PCIe transport contexts, AER also refers to Advanced Error Reporting.)',
    bitsOrValues: 'Admin Opcode 0Ch (no data transfer) · CQE DW0: AET[2:0], AEI[15:8], LID[23:16]',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.2 (Fig. 143, 150–152)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Fig. 143 (p. 176) & Section 5.2.2 Fig. 150–152 (pp. 184–185)',
    relatedEntityIds: ['nvme-aer-cdq', 'nvme-admin-sq', 'nvme-admin-cq'],
  },
  {
    id: 'gloss-nvme-cdq',
    term: 'CDQ',
    aliases: ['Opcode 45h'],
    kind: 'command-log',
    fullName: 'Controller Data Queue',
    meaning:
      'Fixed-slot circular host-memory queue created via the Controller Data Queue Admin command (Opcode 45h) into which the controller directly posts structured event or migration records tracked by a Phase Tag bit (CDQP) and Tail Pointer Trigger.',
    bitsOrValues: 'Admin Opcode 45h · PRP1 contiguous or PRP List (CDW11.PC[0]) · CQE DW0.CDQID[15:0]',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.5 (Fig. 143, 168–175) & Section 8.1.7',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Fig. 143 (p. 176), Fig. 168–175 (pp. 198–199) & Section 8.1.7',
    relatedEntityIds: ['nvme-aer-cdq', 'host-dram-memory'],
  },
  {
    id: 'gloss-nvme-phase-tag',
    term: 'Phase Tag',
    aliases: ['CDQP'],
    kind: 'protocol-concept',
    fullName: 'Completion Queue Entry Phase Tag (P Bit)',
    meaning:
      'Single polarity bit in CQE DW3 bit 16 that lets the host detect newly posted completions in memory without an MMIO read: the host zeroes CQ memory (P=0b), and the controller writes P=1b on pass 1, flipping polarity every ring wrap.',
    bitsOrValues: 'CQE DW3 Bit 16 (P): initialized 0b by host; inverted each pass through the CQ ring',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 4.2.1 (Fig. 99) & Section 4.2.4',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 4.2.1 Fig. 99 (p. 145) & Section 4.2.4',
    relatedEntityIds: ['nvme-io-cq', 'nvme-admin-cq'],
  },
  {
    id: 'gloss-nvme-sqhd',
    term: 'SQHD',
    aliases: ['DW2.SQHD', 'CQ0.SQHD', 'CQ1.SQHD'],
    kind: 'register-field',
    fullName: 'Submission Queue Head Pointer (CQE DW2)',
    meaning:
      '16-bit index returned in every Completion Queue Entry (DW2 bits 15:0) reporting how far the controller has consumed SQEs from the associated Submission Queue (SQID), freeing those ring slots for reuse by the host.',
    bitsOrValues: 'CQE DW2 Bits[15:0]: current SQ Head pointer for CQE DW2.SQID[31:16]',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 4.2.1 (Fig. 98)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 4.2.1 Fig. 98 (p. 144)',
    relatedEntityIds: ['nvme-io-cq', 'nvme-io-sq', 'nvme-admin-cq'],
  },
  {
    id: 'gloss-nvme-sqid',
    term: 'SQID',
    aliases: ['DW2.SQID'],
    kind: 'register-field',
    fullName: 'Submission Queue Identifier',
    meaning:
      '16-bit identifier in CQE DW2 bits 31:16 identifying which Submission Queue originated the completed command, essential when multiple I/O SQs share one Completion Queue.',
    bitsOrValues: 'CQE DW2 Bits[31:16] (2 B): 0h = Admin SQ, 1h–FFFFh = I/O SQ',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 4.2.1 (Fig. 98)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 4.2.1 Fig. 98 (p. 144)',
    relatedEntityIds: ['nvme-io-cq', 'nvme-io-sq', 'nvme-admin-cq'],
  },
  {
    id: 'gloss-nvme-sct',
    term: 'SCT',
    kind: 'register-field',
    fullName: 'Status Code Type',
    meaning:
      '3-bit category field inside the CQE DW3 Status Field classifying whether Status Code (SC) is Generic, Command Specific, Media/Data Integrity, Path Related, or Vendor Specific.',
    bitsOrValues: 'CQE DW3 Bits[27:25]: 0h=Generic, 1h=Command Specific, 2h=Media/Integrity, 3h=Path, 7h=Vendor',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 4.2.3 (Fig. 101–102)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 4.2.3 Fig. 101–102 (p. 145)',
    relatedEntityIds: ['nvme-io-cq', 'nvme-admin-cq'],
  },
  {
    id: 'gloss-nvme-sc',
    term: 'SC',
    kind: 'register-field',
    fullName: 'Status Code',
    meaning:
      '8-bit completion result code in CQE DW3 bits 24:17 interpreted under Status Code Type (SCT), where SCT=0h and SC=00h denotes Successful Completion and non-zero codes specify the exact protocol or media error.',
    bitsOrValues: 'CQE DW3 Bits[24:17]: 00h (with SCT=0h) = Successful Completion',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 4.2.3 (Fig. 101)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 4.2.3 Fig. 101 (p. 145)',
    relatedEntityIds: ['nvme-io-cq', 'nvme-admin-cq'],
  },

  // =========================================================================
  // 4. VIRTUALIZATION MANAGEMENT (SR-IOV PRIMARY / SECONDARY CONTROLLERS)
  // =========================================================================
  {
    id: 'gloss-nvme-cntlid',
    term: 'CNTLID',
    aliases: ['CNTID', 'CTLID'],
    kind: 'register-field',
    fullName: 'Controller Identifier',
    meaning:
      '16-bit subsystem-unique identifier assigned to each NVMe controller (Primary, Secondary, or standalone), used in Identify Controller (CNS 01h), Virtualization Management CDW10[31:16], Namespace Attachment, and NVMe-MI Admin tunneling.',
    bitsOrValues: '16 bits (e.g., Virt Mgmt CDW10[31:16], Identify CNS 14h Bytes[01:00])',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.14.3.1 (Fig. 360) & Section 5.3.6 (Fig. 587)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Fig. 360 (p. 400) & Fig. 587 (p. 530)',
    relatedEntityIds: ['nvme-primary-controller', 'nvme-virt-mgmt-cmd', 'nvme-controller'],
  },
  {
    id: 'gloss-nvme-scid',
    term: 'SCID',
    kind: 'register-field',
    fullName: 'Secondary Controller Identifier',
    meaning:
      '16-bit Controller Identifier of a VF-hosted Secondary Controller reported in each 32-byte entry of the Secondary Controller List (Identify CNS 15h) and targeted by Virtualization Management (Opcode 1Ch).',
    bitsOrValues: 'Identify CNS 15h SC Entry (Fig. 362) Bytes[01:00] (2 B)',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.14.3.2 (Fig. 362)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 5.2.14.3.2 Fig. 362 (p. 401)',
    relatedEntityIds: ['nvme-secondary-controller', 'nvme-virt-mgmt-cmd'],
  },
  {
    id: 'gloss-nvme-pcid',
    term: 'PCID',
    kind: 'register-field',
    fullName: 'Primary Controller Identifier',
    meaning:
      '16-bit Controller Identifier of the PF-hosted Primary Controller that owns and manages the Flexible Resources and Online/Offline lifecycle of a Secondary Controller entry in Identify CNS 15h.',
    bitsOrValues: 'Identify CNS 15h SC Entry (Fig. 362) Bytes[03:02] (2 B)',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.14.3.2 (Fig. 362)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 5.2.14.3.2 Fig. 362 (p. 401)',
    relatedEntityIds: ['nvme-primary-controller', 'nvme-secondary-controller'],
  },
  {
    id: 'gloss-nvme-vfn',
    term: 'VFN',
    kind: 'register-field',
    fullName: 'Virtual Function Number',
    meaning:
      '16-bit SR-IOV Virtual Function Number associated with a Secondary Controller in Identify CNS 15h (1..TotalVFs for SR-IOV VFs, or 0h if not bound to an SR-IOV VF), correlating NVMe SCIDs with PCIe VF BDFs.',
    bitsOrValues: 'Identify CNS 15h SC Entry (Fig. 362) Bytes[09:08] (2 B): 1..TotalVFs (0h if non-VF)',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.14.3.2 (Fig. 362)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 5.2.14.3.2 Fig. 362 (p. 401)',
    relatedEntityIds: ['nvme-secondary-controller', 'pcie-sriov-vf-array'],
  },
  {
    id: 'gloss-nvme-scs-ols',
    term: 'SCS.OLS',
    aliases: ['OLS'],
    kind: 'register-field',
    fullName: 'Secondary Controller Online State',
    meaning:
      'Bit 0 of the Secondary Controller State byte in Identify CNS 15h indicating whether the VF-hosted Secondary Controller is Online (1b, usable by guest drivers) or Offline (0b, CSTS.CFS=1b, required state for VQ/VI resource assignment).',
    bitsOrValues: 'Identify CNS 15h SC Entry Byte 04 Bit 0: 1b = Online; 0b = Offline',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.14.3.2 (Fig. 362)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 5.2.14.3.2 Fig. 362 (p. 401)',
    relatedEntityIds: ['nvme-secondary-controller', 'nvme-virt-mgmt-cmd'],
  },
  {
    id: 'gloss-nvme-cdw11-nr',
    term: 'CDW11.NR',
    aliases: ['NR'],
    kind: 'register-field',
    fullName: 'Number of Controller Resources (Virtualization Management)',
    meaning:
      '16-bit count in Virtualization Management (Opcode 1Ch) CDW11 specifying how many VQ or VI Flexible Resources to allocate to the Primary Controller (ACT=1h) or assign to an Offline Secondary Controller (ACT=8h).',
    bitsOrValues: 'Virtualization Management (1Ch) CDW11 Bits[15:0] (2 B): requested VQ/VI count',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.3.6 (Fig. 588)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 5.3.6 Fig. 588 (p. 531)',
    relatedEntityIds: ['nvme-virt-mgmt-cmd', 'nvme-flex-resources-vqvi'],
  },
  {
    id: 'gloss-nvme-vqfrt',
    term: 'VQFRT',
    kind: 'register-field',
    fullName: 'VQ Resources Flexible Total',
    meaning:
      '32-bit capacity count in Primary Controller Capabilities (Identify CNS 14h) stating the total pool of Flexible Virtual Queue (SQ+CQ pair) resources managed by the Primary Controller.',
    bitsOrValues: 'Identify CNS 14h (Fig. 360) Bytes[35:32] (4 B)',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.14.3.1 (Fig. 360)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 5.2.14.3.1 Fig. 360 (p. 400)',
    relatedEntityIds: ['nvme-primary-controller', 'nvme-flex-resources-vqvi'],
  },
  {
    id: 'gloss-nvme-vifrt',
    term: 'VIFRT',
    kind: 'register-field',
    fullName: 'VI Resources Flexible Total',
    meaning:
      '32-bit capacity count in Primary Controller Capabilities (Identify CNS 14h) stating the total pool of Flexible Virtual Interrupt (MSI-X vector) resources managed by the Primary Controller.',
    bitsOrValues: 'Identify CNS 14h (Fig. 360) Bytes[67:64] (4 B)',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.14.3.1 (Fig. 360)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 5.2.14.3.1 Fig. 360 (p. 400)',
    relatedEntityIds: ['nvme-primary-controller', 'nvme-flex-resources-vqvi'],
  },
  {
    id: 'gloss-nvme-vqrfap',
    term: 'VQRFAP',
    kind: 'register-field',
    fullName: 'VQ Resources Flexible Allocated to Primary',
    meaning:
      '16-bit field in Primary Controller Capabilities (Identify CNS 14h) reporting how many Flexible VQ resources are allocated to the Primary Controller itself (on top of its permanent VQPRT private pool; updated via ACT=1h after a non-CR reset).',
    bitsOrValues: 'Identify CNS 14h (Fig. 360) Bytes[41:40] (2 B)',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.14.3.1 (Fig. 360)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 5.2.14.3.1 Fig. 360 (p. 400)',
    relatedEntityIds: ['nvme-primary-controller', 'nvme-flex-resources-vqvi'],
  },
  {
    id: 'gloss-nvme-virfap',
    term: 'VIRFAP',
    kind: 'register-field',
    fullName: 'VI Resources Flexible Allocated to Primary',
    meaning:
      '16-bit field in Primary Controller Capabilities (Identify CNS 14h) reporting how many Flexible VI (MSI-X vector) resources are allocated to the Primary Controller on top of its private VIPRT vectors.',
    bitsOrValues: 'Identify CNS 14h (Fig. 360) Bytes[73:72] (2 B)',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.14.3.1 (Fig. 360)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 5.2.14.3.1 Fig. 360 (p. 400)',
    relatedEntityIds: ['nvme-primary-controller', 'nvme-flex-resources-vqvi'],
  },
  {
    id: 'gloss-nvme-nvq',
    term: 'NVQ',
    kind: 'register-field',
    fullName: 'Number of VQ Flexible Resources Assigned',
    meaning:
      '16-bit count in a Secondary Controller List entry (Identify CNS 15h) reporting how many Flexible Virtual Queue resources are currently assigned to that Secondary Controller (minimum 2 required for Online: Admin + >=1 I/O queue pair).',
    bitsOrValues: 'Identify CNS 15h SC Entry (Fig. 362) Bytes[11:10] (2 B): >= 2 required for Online',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.14.3.2 (Fig. 362) & Section 8.2.7.1',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Fig. 362 (p. 401) & Section 8.2.7.1 (p. 750)',
    relatedEntityIds: ['nvme-secondary-controller', 'nvme-flex-resources-vqvi'],
  },
  {
    id: 'gloss-nvme-nvi',
    term: 'NVI',
    kind: 'register-field',
    fullName: 'Number of VI Flexible Resources Assigned',
    meaning:
      '16-bit count in a Secondary Controller List entry (Identify CNS 15h) reporting how many Flexible Virtual Interrupt (MSI-X) resources are currently assigned to that Secondary Controller (minimum 1 covering Vector 0 required for Online).',
    bitsOrValues: 'Identify CNS 15h SC Entry (Fig. 362) Bytes[13:12] (2 B): >= 1 required for Online',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.14.3.2 (Fig. 362) & Section 8.2.7.2',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Fig. 362 (p. 401) & Section 8.2.7.2 (p. 750)',
    relatedEntityIds: ['nvme-secondary-controller', 'nvme-flex-resources-vqvi', 'pcie-msix-table'],
  },
  {
    id: 'gloss-nvme-nrm',
    term: 'NRM',
    aliases: ['DW0.NRM'],
    kind: 'register-field',
    fullName: 'Number of Controller Resources Modified',
    meaning:
      '16-bit return value in Virtualization Management (Opcode 1Ch) CQE DW0 reporting the actual number of VQ or VI resources allocated or assigned, which may differ from requested CDW11.NR due to hardware granularity (VQGRAN/VIGRAN).',
    bitsOrValues: 'Virtualization Management (1Ch) CQE DW0 Bits[15:0] (Fig. 590)',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.3.6 (Fig. 590)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 5.3.6 Fig. 590 (p. 532)',
    relatedEntityIds: ['nvme-virt-mgmt-cmd', 'nvme-flex-resources-vqvi'],
  },
  {
    id: 'gloss-nvme-vq',
    term: 'VQ',
    kind: 'protocol-concept',
    fullName: 'Virtual Queue Resource',
    meaning:
      'Hardware controller virtualization unit managing one Submission Queue and one Completion Queue (resource ID equals QID); Primary Controllers keep >=2 Private VQs while Secondary Controllers require >=2 Flexible VQs before going Online.',
    bitsOrValues: '1 VQ = 1 SQ + 1 CQ · Virt Mgmt CDW10.RT = 000b',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 8.2.7.1 (Fig. 796)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 8.2.7.1 Fig. 796 (p. 750)',
    relatedEntityIds: ['nvme-flex-resources-vqvi', 'nvme-primary-controller', 'nvme-secondary-controller'],
  },
  {
    id: 'gloss-nvme-vi',
    term: 'VI',
    kind: 'protocol-concept',
    fullName: 'Virtual Interrupt Resource',
    meaning:
      'Hardware controller virtualization unit managing one MSI-X interrupt vector (resource ID equals vector number); Primary Controllers retain >=1 Private VI (Vector 0) and Secondary Controllers require >=1 Flexible VI before going Online.',
    bitsOrValues: '1 VI = 1 MSI-X vector · Virt Mgmt CDW10.RT = 001b',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 8.2.7.2 (Fig. 796)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 8.2.7.2 Fig. 796 (p. 750)',
    relatedEntityIds: ['nvme-flex-resources-vqvi', 'pcie-msix-table', 'nvme-secondary-controller'],
  },

  // =========================================================================
  // 5. STORAGE HIERARCHY, EXTENSIONS, PI, FIRMWARE, LOGS & FEATURES
  // =========================================================================
  {
    id: 'gloss-nvme-did',
    term: 'DID',
    kind: 'register-field',
    fullName: 'Domain Identifier',
    meaning:
      '16-bit identifier of the smallest indivisible power, capacity, and communication isolation Domain inside an NVM subsystem (0h when CTRATT.MDS=0b single-domain; non-zero unique IDs in multi-domain subsystems reported via CNS 18h and Log 09h).',
    bitsOrValues: 'Identify CNS 18h Bytes[01:00] & Log 09h Bytes[07:06] (2 B): 0h (single) or 1h–FFFFh',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 3.2.5, Section 5.2.14.2.15 (Fig. 351) & Fig. 225',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 3.2.5, Fig. 225 (p. 237) & Fig. 351',
    relatedEntityIds: ['nvme-domain', 'nvme-storage-hierarchy', 'nvme-endurance-group'],
  },
  {
    id: 'gloss-nvme-nvm-set',
    term: 'NVM Set',
    aliases: ['NVMSETID'],
    kind: 'protocol-concept',
    fullName: 'NVM Set (Deterministic I/O Isolation Partition)',
    meaning:
      'Logical and physical media partition (identified by 16-bit NVMSETID) contained wholly within one Endurance Group that isolates namespaces for Predictable Latency Mode (DTWIN/NDWIN) and inherits Optimal Write Size (OWS).',
    bitsOrValues: 'Identify CNS 04h (Fig. 343–345) · NVMSETID 16-bit (0h if unsupported)',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 3.2.2 & Section 5.2.14.2.4 (Fig. 343–345)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 3.2.2 & Fig. 343–345 (pp. 386–387)',
    relatedEntityIds: ['nvme-nvm-set', 'nvme-endurance-group', 'nvme-storage-hierarchy'],
  },
  {
    id: 'gloss-nvme-endurance-group',
    term: 'Endurance Group',
    kind: 'protocol-concept',
    fullName: 'NVMe Endurance Group',
    meaning:
      'Wear-management and reliability boundary within a single Domain (identified by non-zero 16-bit ENDGID) that contains one or more NVM Sets or FDP Reclaim Groups and aggregates wear telemetry in Log Page 09h.',
    bitsOrValues: '16-bit ENDGID (1h–FFFFh) · Identify CNS 19h (up to 2,047 groups) · Log 09h · Feature 1Dh',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 3.2.3 & Section 5.2.14.2.16 (Fig. 353)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 3.2.3, Fig. 225 (p. 237) & Section 5.2.14.2.16',
    relatedEntityIds: ['nvme-endurance-group', 'nvme-domain', 'nvme-fdp-subsystem'],
  },
  {
    id: 'gloss-nvme-zns',
    term: 'ZNS',
    kind: 'protocol-concept',
    fullName: 'Zoned Namespaces Command Set',
    meaning:
      'NVMe I/O Command Set (CSI=02h) partitioning namespace LBA space into sequential-write-required Zones with explicit Write Pointers, Zone Append, and Changed Zone List (Log BFh) so hosts eliminate controller-side garbage collection.',
    bitsOrValues: 'CSI = 02h · I/O Cmd Set Vector Bit 2 (ZNSCS) · Log BFh · Status Codes B8h–BFh',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 2.3.2 (Fig. 5), Fig. 337 & Fig. 355',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 2.3.2 Fig. 5, Fig. 337 (p. 338) & Fig. 355',
    relatedEntityIds: ['nvme-zns-kv-extensions', 'nvme-storage-hierarchy', 'nvme-namespace'],
  },
  {
    id: 'gloss-nvme-kv',
    term: 'KV',
    kind: 'protocol-concept',
    fullName: 'Key Value Command Set',
    meaning:
      'NVMe I/O Command Set (CSI=01h) exposing variable-length key-value object Store/Retrieve/Delete/Exist operations directly inside a namespace without block-level LBA translation (configured via Feature 20h).',
    bitsOrValues: 'CSI = 01h · I/O Cmd Set Vector Bit 1 (KVCS) · Feature 20h',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 2.3.2 (Fig. 5), Fig. 337 & Fig. 355',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 2.3.2 Fig. 5, Fig. 337 (p. 338) & Fig. 355',
    relatedEntityIds: [
      'nvme-zns-kv-extensions',
      'nvme-namespace',
      'nvme-storage-hierarchy',
      'ssd-ftl-engine',
    ],
  },
  {
    id: 'gloss-nvme-pi',
    term: 'PI',
    kind: 'protocol-concept',
    fullName: 'End-to-End Protection Information',
    meaning:
      'Per-logical-block T10 integrity tuple (8B 16b Guard CRC-16, or 16B 32b CRC-32C / 64b Guard) combining Guard CRC, Application Tag, and Reference/Storage Tag verified end-to-end across host, DMA, DRAM, and NAND media (Types 1, 2, or 3).',
    bitsOrValues: 'Format NVM CDW10.PI[7:5]: 000b=Off, 001b=Type 1, 010b=Type 2, 011b=Type 3',
    specName: 'NVM Express NVM Command Set Specification, Rev 1.3',
    sectionRef: 'Section 5.3 (Fig. 11–12, 91, 128, 153–159)',
    sourceCitation:
      'NVM Command Set Specification, Rev 1.3, Section 2.1.5 Fig. 11–12 (pp. 21–22) & Section 5.3 (pp. 130–151)',
    relatedEntityIds: ['nvme-pi-engine', 'nvme-namespace'],
  },
  {
    id: 'gloss-nvme-dif',
    term: 'DIF',
    kind: 'protocol-concept',
    fullName: 'Data Integrity Field (Contiguous Extended LBA)',
    meaning:
      'End-to-End Protection Information transfer mode where metadata and PI travel contiguously interleaved after each logical block in a single DPTR buffer (e.g., 512+8B Extended LBA), configured by Format NVM MSET=1b.',
    bitsOrValues: 'Format NVM CDW10.MSET[4] = 1b (Extended LBA) · Identify NS MC.MTELBAS Bit 0',
    specName: 'NVM Express NVM Command Set Specification, Rev 1.3',
    sectionRef: 'Section 5.3 (Fig. 91, 123, 153)',
    sourceCitation:
      'NVM Command Set Specification, Rev 1.3, Section 5.3 Fig. 91, Fig. 123 & Fig. 153 (pp. 130–137)',
    relatedEntityIds: ['nvme-pi-engine', 'nvme-namespace'],
  },
  {
    id: 'gloss-nvme-dix',
    term: 'DIX',
    kind: 'protocol-concept',
    fullName: 'Data Integrity Extension (Separate Metadata Buffer)',
    meaning:
      'End-to-End Protection Information transfer mode where logical block data transfers via DPTR while metadata and trailing PI transfer via a separate host memory buffer pointed to by MPTR (e.g., 4 KiB + 64 B), configured by Format NVM MSET=0b.',
    bitsOrValues: 'Format NVM CDW10.MSET[4] = 0b (Separate MPTR) · Identify NS MC.MTSBS Bit 1',
    specName: 'NVM Express NVM Command Set Specification, Rev 1.3',
    sectionRef: 'Section 5.3 (Fig. 91, 123, 154)',
    sourceCitation:
      'NVM Command Set Specification, Rev 1.3, Section 5.3 Fig. 91, Fig. 123 & Fig. 154 (pp. 130–137)',
    relatedEntityIds: ['nvme-pi-engine', 'nvme-namespace', 'nvme-prp-sgl-dma'],
  },
  {
    id: 'gloss-nvme-lba',
    term: 'LBA',
    kind: 'protocol-concept',
    fullName: 'Logical Block Address',
    meaning:
      'Zero-based index of the smallest host-addressable data unit in an NVM namespace (power-of-two sector size such as 512 B or 4 KiB defined by LBAF), spanning 0 through NSZE-1 and mapped by the SSD FTL to physical NAND pages.',
    bitsOrValues: 'Valid range: 0 .. (NSZE - 1) · Typical sector sizes: 512 B (2^9) or 4,096 B (2^12)',
    specName: 'NVM Express NVM Command Set Specification, Rev 1.3',
    sectionRef: 'Section 2.1 & Section 2.1.1',
    sourceCitation:
      'NVM Command Set Specification, Rev 1.3, Section 2.1 & Section 2.1.1',
    relatedEntityIds: ['nvme-namespace', 'ssd-l2p-mapping-table'],
  },
  {
    id: 'gloss-nvme-nsze',
    term: 'NSZE',
    kind: 'register-field',
    fullName: 'Namespace Size',
    meaning:
      '64-bit total logical size of an NVM namespace expressed in logical blocks (defining the valid LBA address range 0..NSZE-1), reported in Identify Namespace (CNS 00h) and supplied during Namespace Management creation.',
    bitsOrValues: 'Identify Namespace (Fig. 123) Bytes[07:00] (8 B): total logical blocks',
    specName: 'NVM Express NVM Command Set Specification, Rev 1.3',
    sectionRef: 'Section 2.1.1 & Section 4.1.5.1 (Fig. 123)',
    sourceCitation:
      'NVM Command Set Specification, Rev 1.3, Section 2.1.1 & Section 4.1.5.1 Fig. 123 (pp. 85–93)',
    relatedEntityIds: ['nvme-namespace'],
  },
  {
    id: 'gloss-nvme-ncap',
    term: 'NCAP',
    aliases: ['NUSE'],
    kind: 'register-field',
    fullName: 'Namespace Capacity (and Utilization NUSE)',
    meaning:
      '64-bit maximum number of logical blocks that may be allocated in an NVM namespace at any point in time (NSZE >= NCAP >= NUSE; equals NSZE when thin provisioning NSFEAT.THINP=0b).',
    bitsOrValues: 'Identify Namespace (Fig. 123): NCAP Bytes[15:08] · NUSE Bytes[23:16] (8 B each)',
    specName: 'NVM Express NVM Command Set Specification, Rev 1.3',
    sectionRef: 'Section 2.1.1 & Section 4.1.5.1 (Fig. 123)',
    sourceCitation:
      'NVM Command Set Specification, Rev 1.3, Section 2.1.1 & Section 4.1.5.1 Fig. 123 (pp. 85–93)',
    relatedEntityIds: ['nvme-namespace'],
  },
  {
    id: 'gloss-nvme-lbaf',
    term: 'LBAF',
    aliases: ['FLBAS'],
    kind: 'register-field',
    fullName: 'LBA Format / Formatted LBA Size',
    meaning:
      '4-byte descriptor in Identify Namespace (CNS 00h) defining logical block size (LBADS = 2^n bytes), metadata size (MS), and Relative Performance (RP); FLBAS (Byte 26) identifies the active LBAF index and MSET mode.',
    bitsOrValues: 'LBAF[31:0]: RP[25:24] · LBADS[23:16] (9=512B, 12=4KiB) · MS[15:0]',
    specName: 'NVM Express NVM Command Set Specification, Rev 1.3',
    sectionRef: 'Section 4.1.5.1 (Fig. 123, 125) & Section 5.6',
    sourceCitation:
      'NVM Command Set Specification, Rev 1.3, Fig. 123 & Fig. 125 (pp. 85–94) & Section 5.6 (pp. 160–162)',
    relatedEntityIds: ['nvme-namespace', 'nvme-pi-engine'],
  },
  {
    id: 'gloss-nvme-ca-011b',
    term: 'CA=011b',
    kind: 'command-log',
    fullName: 'Firmware Commit Action 011b (Hitless Immediate Activation)',
    meaning:
      'Firmware Commit (Admin Opcode 10h, CDW10.CA[5:3]=011b) requesting that the downloaded or existing firmware image in slot FS be activated immediately without a controller reset; fails with status 0Bh/10h/11h/12h if a reset is required or MTFA would be exceeded.',
    bitsOrValues: 'Firmware Commit (10h) CDW10.CA[5:3] = 011b · FS[2:0] slot 0..7',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.9 (Fig. 187–189)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 5.2.9 Fig. 187–189 (pp. 202–204)',
    relatedEntityIds: ['ocp-firmware-boot-slot', 'ssd-nor-spi-boot', 'nvme-controller'],
  },
  {
    id: 'gloss-nvme-stc',
    term: 'STC',
    aliases: ['CDW12.STC'],
    kind: 'register-field',
    fullName: 'Storage Tag Check (NVM I/O) / Self-test Code (DST)',
    meaning:
      'In NVM Read/Write/Compare/Verify (CDW12 bit 24), STC enables End-to-End Storage Tag checking against LBST/LBSTM when LBAF STS>0. In Device Self-test (Opcode 14h, CDW10[3:0]), STC selects Short (1h), Extended (2h), Refresh (3h), or Abort (Fh) self-test.',
    bitsOrValues: 'NVM I/O CDW12[24] (1b=check Storage Tag) · DST CDW10[3:0] (1h=Short, 2h=Ext, 3h=Refresh, Fh=Abort)',
    specName: 'NVM Express NVM Command Set Specification, Rev 1.3',
    sectionRef: 'Section 2.1.5 (Fig. 12) & Base 2.4 Section 5.2.6 (Fig. 177)',
    sourceCitation:
      'NVM Command Set Specification, Rev 1.3, Fig. 12 (p. 22) & Fig. 54/71 (pp. 49, 54); NVMe Base 2.4, Fig. 177 (p. 199)',
    relatedEntityIds: ['nvme-pi-engine', 'nvme-controller'],
  },
  {
    id: 'gloss-nvme-dst',
    term: 'DST',
    aliases: ['Opcode 14h', 'Log 06h'],
    kind: 'command-log',
    fullName: 'Device Self-test (Admin Opcode 14h & Log Page 06h)',
    meaning:
      'Controller diagnostic workflow initiated via Admin Opcode 14h (Short, Extended, Host-Initiated Refresh, or Abort) across controller and selected namespaces, reporting progress and the last 20 28-byte self-test results in Log Page 06h.',
    bitsOrValues: 'Admin Opcode 14h (CDW10.STC[3:0]) · Log 06h (CDSTO, CDSTC 0–100%, 20x 28B RDS)',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.6 (Fig. 176–179) & Section 5.2.13.1.7 (Fig. 218–219)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 5.2.6 (p. 199) & Fig. 218–219 (pp. 229–230)',
    relatedEntityIds: ['nvme-controller', 'nvme-admin-sq'],
  },
  {
    id: 'gloss-nvme-pel',
    term: 'PEL',
    kind: 'command-log',
    fullName: 'Persistent Event Log',
    meaning:
      'Subsystem-wide non-volatile ring log (Log Page 0Dh) capturing timestamped lifecycle events—firmware commits, power-on resets, format/sanitize, thermal excursions, and controller ready timeout violations—read via Establish/Read/Release Context actions.',
    bitsOrValues: 'Log Page 0Dh · CDW10 Action[9:8]: 00b=Read, 01b=Establish+Read, 02h=Release Context',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.13.1.14 (Fig. 232–236)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 5.2.13.1.14 Fig. 232–236 (pp. 247–250)',
    relatedEntityIds: ['ocp-telemetry-engine', 'nvme-subsystem', 'nvme-admin-sq'],
  },
  {
    id: 'gloss-nvme-log-03h',
    term: 'Log 03h',
    aliases: ['Log Page 03h'],
    kind: 'command-log',
    fullName: 'Firmware Slot Information Log Page (LID 03h)',
    meaning:
      '512-byte log page identifying the currently active firmware slot (AFI.CAFS), the slot scheduled to activate on next reset (AFI.NAFS), and 8-byte ASCII revision strings (FRS1..FRS7) for up to seven firmware slots.',
    bitsOrValues: 'LID 03h · 512 B · Byte 00 AFI (NAFS[6:4], CAFS[2:0]) · FRS1..7 Bytes[63:08]',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.13.1.4 (Fig. 209, 215)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 5.2.13.1.4 Fig. 215',
    relatedEntityIds: ['ocp-firmware-boot-slot', 'ssd-nor-spi-boot', 'nvme-controller'],
  },
  {
    id: 'gloss-nvme-log-08h',
    term: 'Log 08h',
    aliases: ['Log Page 08h'],
    kind: 'command-log',
    fullName: 'Telemetry Controller-Initiated Log Page (LID 08h)',
    meaning:
      'Controller-triggered diagnostic snapshot log (512B header + 512B Data Blocks across Data Areas 1–4) capturing internal assert/fault state whenever Telemetry Controller-Initiated Data Available (TCDA=1h) is raised alongside TCDGN and Reason Identifier (RID).',
    bitsOrValues: 'LID 08h · 512 B header: Byte 382 TCDA, Byte 383 TCDGN, Bytes[511:384] RID',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.13.1.9 (Fig. 209, 223)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 5.2.13.1.9 Fig. 223 (p. 235)',
    relatedEntityIds: ['ocp-telemetry-engine', 'ocp-error-recovery-c1', 'nvme-controller'],
  },
  {
    id: 'gloss-nvme-log-09h',
    term: 'Log 09h',
    aliases: ['Log Page 09h'],
    kind: 'command-log',
    fullName: 'Endurance Group Information Log Page (LID 09h)',
    meaning:
      '512-byte wear and capacity telemetry log for a target ENDGID reporting Endurance Group Critical Warnings (EGCW), Available Spare (AVSP/AVSPT), Percentage Used (PUSED), Domain ID (DID), Endurance Estimate (EE), and Data vs Media Units Written.',
    bitsOrValues: 'LID 09h · CDW11.ENDGID[15:0] · 512 B: EGCW[00], AVSP[03], PUSED[05], DID[07:06]',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.13.1.10 (Fig. 224–225)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 5.2.13.1.10 Fig. 224–225 (pp. 236–237)',
    relatedEntityIds: ['nvme-endurance-group', 'ssd-gc-wear-leveling'],
  },
  {
    id: 'gloss-nvme-log-0dh',
    term: 'Log 0Dh',
    aliases: ['Log Page 0Dh'],
    kind: 'command-log',
    fullName: 'Persistent Event Log Page (LID 0Dh)',
    meaning:
      'NVM-subsystem-scoped persistent event archive (512-byte header + variable event entries, Types 01h–DFh) requiring context establishment (Action=01b) before multi-chunk reading so ongoing events do not shift offsets mid-read.',
    bitsOrValues: 'LID 0Dh · 512 B header (TNEV[07:04], TLL[15:08], LREV=03h) + event entries',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.13.1.14 (Fig. 232–236)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 5.2.13.1.14 Fig. 232–236 (pp. 247–250)',
    relatedEntityIds: ['ocp-telemetry-engine', 'nvme-subsystem'],
  },
  {
    id: 'gloss-nvme-feature-0dh',
    term: 'Feature 0Dh',
    aliases: ['FID 0Dh'],
    kind: 'command-log',
    fullName: 'Host Memory Buffer Feature (FID 0Dh)',
    meaning:
      'Controller-scoped Admin Feature enabling the Host Memory Buffer (CDW11.EHM=1b) and supplying a contiguous 128-bit descriptor list (HSIZE, HMDLLA/HMDLUA, HMDLEC) granting the SSD exclusive PCIe DMA access to host DRAM.',
    bitsOrValues: 'FID 0Dh · CDW11: EHM[0], MR[1], HMNARE[2], CTZ[3] · CDW12 HSIZE · CDW13–15 HMDL',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.30.2.3 (Fig. 545–553) & Section 8.2.4',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Fig. 545–553 (pp. 513–515) & Section 8.2.4 (p. 740)',
    relatedEntityIds: ['host-dram-memory', 'ssd-l2p-mapping-table', 'nvme-controller'],
  },
  {
    id: 'gloss-nvme-opcode-06h',
    term: 'Opcode 06h',
    aliases: ['OPC 06h'],
    kind: 'command-log',
    fullName: 'Identify Admin Command (Opcode 06h)',
    meaning:
      'Mandatory Admin command returning 4 KiB capability and topology data structures selected by CDW10.CNS (such as CNS 00h Namespace, 01h Controller, 14h Primary Controller Capabilities, and 15h Secondary Controller List).',
    bitsOrValues: 'Admin Opcode 06h (DTD 10b Ctrl->Host) · CDW10.CNS[7:0], CNTID[31:16] · CDW11.CSI[31:24]',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.14 (Fig. 143, 333–336)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Fig. 143 (p. 176) & Section 5.2.14 Fig. 333–336 (pp. 335–336)',
    relatedEntityIds: ['nvme-controller', 'nvme-admin-sq'],
  },
  {
    id: 'gloss-nvme-opcode-09h',
    term: 'Opcode 09h',
    aliases: ['OPC 09h'],
    kind: 'command-log',
    fullName: 'Set Features (Admin 09h) / Dataset Management (I/O 09h)',
    meaning:
      'In the Admin Command Set, Opcode 09h is Set Features (configuring FIDs like Number of Queues 07h, HMB 0Dh, FDP 1Dh, and FDP Events 1Eh). In the NVM I/O Command Set, Opcode 09h is Dataset Management (passing LBA ranges with AD=1b to Deallocate/TRIM blocks).',
    bitsOrValues: 'Admin 09h (Set Features: CDW10.FID[7:0], SV[31]) · NVM I/O 09h (Dataset Mgmt: CDW11.AD[2])',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.30 (Fig. 143, 464) & NVM Cmd Set 1.3 Section 3.3.3 (Fig. 22)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Fig. 143 (p. 176) & Fig. 464 (p. 454); NVM Command Set 1.3, Fig. 22',
    relatedEntityIds: ['nvme-admin-sq', 'nvme-zns-kv-extensions', 'nvme-fdp-reclaim-unit'],
  },
  {
    id: 'gloss-nvme-opcode-0dh',
    term: 'Opcode 0Dh',
    aliases: ['OPC 0Dh'],
    kind: 'command-log',
    fullName: 'Namespace Management Admin Command (Opcode 0Dh)',
    meaning:
      'Admin command used to Create (SEL=0h) or Delete (SEL=1h) namespaces within an Endurance Group, supplying NSZE, NCAP, FLBAS, DPS, CSI, and (under FDP) NPHNDLS and the Placement Handle List.',
    bitsOrValues: 'Admin Opcode 0Dh · CDW10.SEL[3:0] (0h=Create, 1h=Delete) · CDW11.CSI[31:24]',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.25 (Fig. 143) & NVM Cmd Set 1.3 Section 4.1.6.4 (Fig. 134)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Fig. 143 (p. 176) & Section 5.2.25; NVM Command Set 1.3, Fig. 134',
    relatedEntityIds: ['nvme-namespace', 'nvme-fdp-ruh', 'nvme-admin-sq'],
  },
  {
    id: 'gloss-nvme-opcode-80h',
    term: 'Opcode 80h',
    aliases: ['OPC 80h'],
    kind: 'command-log',
    fullName: 'Format NVM Admin Command (Opcode 80h)',
    meaning:
      'Admin command that low-level formats NVM media to a chosen LBA Format (LBAFL/LBAFU), Metadata Setting (MSET: DIF vs DIX), Protection Information Type (PI/PIL), and optional User Data or Cryptographic Secure Erase (SES).',
    bitsOrValues: 'Admin Opcode 80h · CDW10: LBAFU[13:12], SES[11:9], PIL[8], PI[7:5], MSET[4], LBAFL[3:0]',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.11 (Fig. 143) & NVM Cmd Set 1.3 Fig. 91',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Fig. 143 (p. 176) & Section 5.2.11; NVM Command Set 1.3, Fig. 91',
    relatedEntityIds: ['nvme-namespace', 'nvme-pi-engine', 'nvme-lockdown-sanitize'],
  },
  {
    id: 'gloss-nvme-opcode-84h',
    term: 'Opcode 84h',
    aliases: ['OPC 84h'],
    kind: 'command-log',
    fullName: 'Sanitize Admin Command (Opcode 84h)',
    meaning:
      'Subsystem-wide media sanitization command initiating Block Erase, Crypto Erase, or Overwrite across all user data, caches, and Management Endpoint buffers so no prior user data can be recovered (tracked via Sanitize Status Log 81h).',
    bitsOrValues: 'Admin Opcode 84h · CDW10.SANACT[2:0]: 2h=Block Erase, 3h=Overwrite, 4h=Crypto Erase',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.26 (Fig. 143)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Fig. 143 (p. 176) & Section 5.2.26',
    relatedEntityIds: ['nvme-lockdown-sanitize', 'nvme-mi-aem-buffer'],
  },

  // =========================================================================
  // 6. NVME MANAGEMENT INTERFACE (NVME-MI 2.2)
  // =========================================================================
  {
    id: 'gloss-nvme-mi-spec',
    term: 'NVMe-MI',
    kind: 'protocol-concept',
    fullName: 'NVM Express Management Interface',
    meaning:
      'Out-of-band (over MCTP SMBus/I2C, I3C, or PCIe VDM) and in-band tunneled management architecture letting a BMC monitor health, read VPD/FRU, receive async alerts, and tunnel NVMe Admin commands even when the host OS or PCIe link is down.',
    bitsOrValues: 'MCTP MT=4h · Max OOB message 4,224 B · 32-bit CRC-32C MIC (IC=1b) · 2 Command Slots',
    specName: 'NVM Express Management Interface Specification, Rev 2.2',
    sectionRef: 'Section 1.3.1 (Fig. 2) & Section 3.1 (Fig. 19–21)',
    sourceCitation:
      'NVM Express Management Interface Specification, Rev 2.2, Section 1.3.1 Fig. 2 & Section 3.1 Fig. 19–21',
    relatedEntityIds: ['nvme-mi-endpoint', 'nvme-mi-mctp-transport', 'host-bmc'],
  },
  {
    id: 'gloss-nvme-mctp',
    term: 'MCTP',
    kind: 'protocol-concept',
    fullName: 'Management Component Transport Protocol',
    meaning:
      'DMTF transport-independent packet framing protocol (DSP0236) carrying NVMe-MI (MT=4h) and SPDM messages across SMBus/I2C, I3C, or PCIe VDM links with multi-packet fragmentation (SOM/EOM, Pkt Seq #, Msg Tag) and Endpoint ID (EID) routing.',
    bitsOrValues: 'MCTP Byte 0: IC[7] + MT[6:0]=4h (NVMe-MI) · Default MTU 64 B (up to 250 B SMBus / PCIe MPS)',
    specName: 'NVM Express Management Interface Specification, Rev 2.2',
    sectionRef: 'Section 1.3.1 (Fig. 2), Section 3.1.1 (Fig. 20) & Section 3.2 (Fig. 23)',
    sourceCitation:
      'NVM Express Management Interface Specification, Rev 2.2, Section 1.3.1 Fig. 2, Section 3.1.1 Fig. 20 & Section 3.2 Fig. 23',
    relatedEntityIds: ['nvme-mi-mctp-transport', 'nvme-mi-endpoint', 'host-bmc'],
  },
  {
    id: 'gloss-nvme-smbus',
    term: 'SMBus',
    aliases: ['SMBus/I2C'],
    kind: 'protocol-concept',
    fullName: 'System Management Bus (2-Wire OOB Interface)',
    meaning:
      'Auxiliary-powered 2-wire serial management bus (100 kHz / 400 kHz / 1 MHz) carrying MCTP NVMe-MI messages (default address 3Ah), IPMI FRU/VPD EEPROM reads (A6h/A4h), and legacy Appendix A Basic Management health registers (D4h) while main PCIe is off.',
    bitsOrValues: 'Default 2-Wire Addresses (Fig. 16): 3Ah/3Bh (ME) · A6h/A4h (FRU) · D4h (Basic Mgmt)',
    specName: 'NVM Express Management Interface Specification, Rev 2.2',
    sectionRef: 'Section 2.2 (Fig. 16), Section 3.2.1 & Appendix A (Fig. 199)',
    sourceCitation:
      'NVM Express Management Interface Specification, Rev 2.2, Section 2.2 Fig. 16, Section 3.2.1 & Appendix A Fig. 199',
    relatedEntityIds: ['nvme-mi-mctp-transport', 'nvme-mi-vpd-fru', 'host-bmc'],
  },
  {
    id: 'gloss-nvme-vpd',
    term: 'VPD',
    kind: 'protocol-concept',
    fullName: 'Vital Product Data',
    meaning:
      'Standardized IPMI FRU-formatted inventory and capability metadata stored in an SSD FRU Information Device—containing Common Header, Product Info, NVMe MultiRecord (RTI=0Bh), and PCIe Port descriptors—read via NVMe-MI VPD Read (05h) or I2C.',
    bitsOrValues: 'MI Opcode 05h VPD Read (M) / 06h VPD Write (O) · NMD0 DOFST[15:0], NMD1 DLEN[15:0]',
    specName: 'NVM Express Management Interface Specification, Rev 2.2',
    sectionRef: 'Section 5 (Fig. 68, 131–136) & Section 8.2 (Fig. 170–176)',
    sourceCitation:
      'NVM Express Management Interface Specification, Rev 2.2, Section 5 Fig. 68/131–136 & Section 8.2 Fig. 170–176',
    relatedEntityIds: ['nvme-mi-vpd-fru', 'nvme-mi-endpoint'],
  },
  {
    id: 'gloss-nvme-fru',
    term: 'FRU',
    kind: 'protocol-concept',
    fullName: 'Field Replaceable Unit Information Device',
    meaning:
      'Non-volatile IPMI-structured EEPROM on an NVMe SSD or carrier exposing Vital Product Data (serial number, power limits, PCIe port speeds, and topology records) over SMBus/I2C (A6h non-Carrier, A4h Carrier) and NVMe-MI VPD Read even under auxiliary standby power.',
    bitsOrValues: 'SMBus A6h/A7h (SSD) or A4h/A5h (Carrier) · Element Descriptor TYP=08h (Fig. 196)',
    specName: 'NVM Express Management Interface Specification, Rev 2.2',
    sectionRef: 'Section 1.3.1.2, Section 2.2 (Fig. 16) & Section 8.2 (Fig. 170–171, 196)',
    sourceCitation:
      'NVM Express Management Interface Specification, Rev 2.2, Section 2.2 Fig. 16 & Section 8.2 Fig. 170–171, 196',
    relatedEntityIds: ['nvme-mi-vpd-fru', 'host-bmc'],
  },
  {
    id: 'gloss-nvme-aem',
    term: 'AEM',
    kind: 'command-log',
    fullName: 'Asynchronous Event Message (NVMe-MI)',
    meaning:
      'Unsolicited out-of-band NVMe-MI message (NMIMT=5h, IC=1b) pushed by a Management Endpoint to an armed BMC carrying an AE Occurrence List (up to 4 KiB) for health, temperature, firmware activation, or sanitize alerts without continuous polling.',
    bitsOrValues: 'NMIMT = 5h · ROR = 0b · IC = 1b · AE Occurrence List (Fig. 61) <= 4 KiB · OOB only',
    specName: 'NVM Express Management Interface Specification, Rev 2.2',
    sectionRef: 'Section 4.1.3 & Section 4.4 (Fig. 61, 63, 65)',
    sourceCitation:
      'NVM Express Management Interface Specification, Rev 2.2, Section 4.1.3 & Section 4.4 Fig. 61–65',
    relatedEntityIds: ['nvme-mi-aem-buffer', 'nvme-mi-endpoint', 'host-bmc'],
  },
  {
    id: 'gloss-nvme-mi-commands',
    term: 'MI',
    aliases: ['MI Commands', 'NMIMT'],
    kind: 'command-log',
    fullName: 'NVMe Management Interface Command Set (NMIMT=1h)',
    meaning:
      'Core NVMe-MI Command Set (NMIMT=1h, permitted both OOB and in-band via Admin 1Dh/1Eh) providing Read MI Data Structure (00h), Subsystem/Controller Health Status Poll (01h/02h), Config Set/Get (03h/04h), VPD Read/Write (05h/06h), Reset (07h), and SES Receive (08h).',
    bitsOrValues: 'NMH Byte 1 NMIMT[6:3]: 0h=CtrlPrim, 1h=MI Cmd (00h–0Fh), 2h=Admin Tunnel, 4h=PCIe, 5h=AEM',
    specName: 'NVM Express Management Interface Specification, Rev 2.2',
    sectionRef: 'Section 3.1.1 (Fig. 20) & Section 5 (Fig. 67–72)',
    sourceCitation:
      'NVM Express Management Interface Specification, Rev 2.2, Section 3.1.1 Fig. 20 & Section 5 Fig. 67–72 (pp. 96–97)',
    relatedEntityIds: ['nvme-mi-endpoint', 'nvme-mi-mctp-transport'],
  },
  {
    id: 'gloss-nvme-nmh-meb',
    term: 'NMH.MEB',
    kind: 'register-field',
    fullName: 'Management Endpoint Buffer Bit (NVMe-MI Message Header)',
    meaning:
      'Bit 0 of Byte 2 in the 4-byte NVMe-MI Message Header indicating whether command/response payload is carried inline in Message Data (0b) or staged inside the Management Endpoint Buffer (1b, zeroed on Sanitize).',
    bitsOrValues: 'NVMe-MI Message Header Byte 2 Bit 0: 0b = inline Message Data; 1b = ME Buffer',
    specName: 'NVM Express Management Interface Specification, Rev 2.2',
    sectionRef: 'Section 3.1.1 (Fig. 20)',
    sourceCitation:
      'NVM Express Management Interface Specification, Rev 2.2, Section 3.1.1 Fig. 20',
    relatedEntityIds: ['nvme-mi-endpoint', 'nvme-mi-aem-buffer'],
  },

  // =========================================================================
  // 7. SSD FTL, ECC / LDPC & 3D NAND FLASH MEDIA PHYSICS
  // =========================================================================
  {
    id: 'gloss-nvme-ftl',
    term: 'FTL',
    kind: 'protocol-concept',
    fullName: 'Flash Translation Layer',
    meaning:
      'Core SSD controller firmware layer that hides NAND flash erase-before-write constraints from the host by performing out-of-place page allocation, L2P address translation, garbage collection, wear leveling, bad-block management, and FDP stream placement.',
    bitsOrValues: 'Out-of-place write · L2P mapping · GC · Wear Leveling · Bad Block Management',
    specName: 'Inside Solid State Drives (SSDs), 2nd Ed.',
    sectionRef: 'Ch. 1 Sec. 1.5 (pp. 10–11) & Ch. 9 Sec. 9.1.3.2 (pp. 238–241)',
    sourceCitation:
      'Inside Solid State Drives (SSDs), 2nd Ed., Ch. 1 Sec. 1.5 (pp. 10–11), Ch. 9 Sec. 9.1.3.2 (pp. 238–241) & Ch. 10 Sec. 10.3 (pp. 360–361)',
    relatedEntityIds: ['ssd-ftl-engine', 'ssd-l2p-mapping-table', 'ssd-gc-wear-leveling'],
  },
  {
    id: 'gloss-nvme-l2p',
    term: 'L2P',
    kind: 'protocol-concept',
    fullName: 'Logical-to-Physical Mapping Table',
    meaning:
      'FTL indirection table (cached in MPECC-protected controller DRAM or HMB and checkpointed to NAND) translating each host NSID+LBA Indirection Unit to its current physical NAND Channel/Die/Plane/Block/Page address.',
    bitsOrValues: 'Typical footprint ~1 GiB DRAM per 1 TiB NAND (4 B entry per 4 KiB IU)',
    specName: 'Inside Solid State Drives (SSDs), 2nd Ed.',
    sectionRef: 'Ch. 1 Sec. 1.5 (pp. 10–11), Ch. 9 Sec. 9.1.3.2 (pp. 239–240) & Ch. 10 Sec. 10.3 (pp. 360–361)',
    sourceCitation:
      'Inside Solid State Drives (SSDs), 2nd Ed., Ch. 1 Sec. 1.5 Fig. 1.10 (pp. 10–11), Ch. 9 Sec. 9.1.3.2 (pp. 239–240) & Ch. 10 Sec. 10.3 (pp. 360–361)',
    relatedEntityIds: ['ssd-l2p-mapping-table', 'ssd-dram-write-buffer', 'ssd-ftl-engine'],
  },
  {
    id: 'gloss-nvme-gc',
    term: 'GC',
    kind: 'protocol-concept',
    fullName: 'Garbage Collection',
    meaning:
      'Background FTL compaction process that selects fragmented flash victim blocks, migrates remaining valid pages to fresh open blocks, updates L2P entries, and erases the victim blocks back into the free block pool—the primary driver of Write Amplification.',
    bitsOrValues: 'Victim selection (greedy / cost-benefit) -> valid page copy -> block erase -> free pool',
    specName: 'Inside Solid State Drives (SSDs), 2nd Ed.',
    sectionRef: 'Ch. 9 Sec. 9.1.3.3 (pp. 241–242) & Ch. 10 Sec. 10.1–10.2 (pp. 344–351)',
    sourceCitation:
      'Inside Solid State Drives (SSDs), 2nd Ed., Ch. 9 Sec. 9.1.3.3 (pp. 241–242) & Ch. 10 Sec. 10.1–10.2 (pp. 344–351)',
    relatedEntityIds: ['ssd-gc-wear-leveling', 'ssd-ftl-engine', 'nand-block'],
  },
  {
    id: 'gloss-nvme-waf',
    term: 'WAF',
    kind: 'protocol-concept',
    fullName: 'Write Amplification Factor',
    meaning:
      'Ratio of total physical bytes written to NAND flash media divided by logical bytes written by the host (MBMW / HBMW in FDP Log 22h); lower WAF directly increases drive endurance and sustained write throughput.',
    bitsOrValues: 'WAF = (NAND Media Bytes Written) / (Host Bytes Written) >= 1.0',
    specName: 'Inside Solid State Drives (SSDs), 2nd Ed.',
    sectionRef: 'Ch. 3 Sec. 3.6 (Fig. 3.12, p. 56), Ch. 7 (p. 190) & Ch. 9 Sec. 9.1.4 (Eq. 9.4, pp. 248–250)',
    sourceCitation:
      'Inside Solid State Drives (SSDs), 2nd Ed., Ch. 3 Fig. 3.12 (p. 56), Ch. 7 (p. 190) & Ch. 9 Sec. 9.1.4 Eq. 9.4 (pp. 248–250)',
    relatedEntityIds: ['ssd-gc-wear-leveling', 'nvme-fdp-subsystem', 'nvme-endurance-group'],
  },
  {
    id: 'gloss-nvme-iu',
    term: 'IU',
    kind: 'protocol-concept',
    fullName: 'Indirection Unit',
    meaning:
      'Smallest logical address granularity tracked by the SSD FTL L2P mapping table (typically 4 KiB, reported via Identify Namespace NPWG per OCP NVMe-OPT-7); host writes unaligned to IU force read-modify-write padding and increment OCP SMART-21.',
    bitsOrValues: 'Reported in Identify NS NPWG (OCP NVMe-OPT-7) · Unaligned starts logged in SMART-21 (Log C0h Bytes 143:136)',
    specName: 'OCP Datacenter NVMe SSD Specification, v2.8',
    sectionRef: 'Section 4.6 (NVMe-OPT-7, p. 18) & Section 4.8.6 (SMART-21, p. 31); Inside SSDs Ch. 9 Sec. 9.1.3.2 (p. 240)',
    sourceCitation:
      'OCP Datacenter NVMe SSD Specification, v2.8, Sec. 4.6 NVMe-OPT-7 (p. 18) & Sec. 4.8.6 SMART-21 (p. 31); Inside SSDs 2nd Ed., Ch. 9 Sec. 9.1.3.2 (p. 240)',
    relatedEntityIds: ['ssd-ftl-engine', 'ssd-l2p-mapping-table', 'ocp-smart-extended-c0'],
  },
  {
    id: 'gloss-nvme-ldpc',
    term: 'LDPC',
    aliases: ['QC-LDPC'],
    kind: 'protocol-concept',
    fullName: 'Low-Density Parity-Check Code',
    meaning:
      'Capacity-approaching linear error-correcting code defined by a sparse parity-check matrix H (valid iff H * c^T = 0) decoded via iterative Belief Propagation / Min-Sum across fast Hard-Decision reads and multi-level Soft-Decision LLR sensing.',
    bitsOrValues: 'Coding rate ~0.84–0.93 · Hard Decode -> Soft LLR Decode -> Superpage XOR RAID',
    specName: 'Inside Solid State Drives (SSDs), 2nd Ed.',
    sectionRef: 'Ch. 9 Sec. 9.5 (Fig. 9.38–9.40, pp. 290–306) & Ch. 12 (pp. 417–451)',
    sourceCitation:
      'Inside Solid State Drives (SSDs), 2nd Ed., Ch. 9 Sec. 9.5 (pp. 290–306) & Ch. 12 Sec. 12.5 (pp. 417–451)',
    relatedEntityIds: ['ssd-ecc-ldpc-engine', 'ssd-nand-channel-ctrl'],
  },
  {
    id: 'gloss-nvme-uecc',
    term: 'UECC',
    kind: 'protocol-concept',
    fullName: 'Uncorrectable Error Correction Code Failure',
    meaning:
      'Read failure occurring when raw NAND bit errors exceed hard LDPC, shifted-Vth read-retries, soft-decision LLR decoding, and superpage XOR parity recovery—incrementing OCP SMART-6 (Uncorrectable Read Error Count) and bounded by UBER-1 (< 1 sector / 10^18 bits).',
    bitsOrValues: 'OCP Log C0h SMART-6 Bytes[63:56] · UBER-1 target < 1 sector per 10^18 bits read',
    specName: 'OCP Datacenter NVMe SSD Specification, v2.8',
    sectionRef: 'Section 4.8.6 (SMART-6, p. 31) & Section 7.1 (UBER-1, p. 219); Inside SSDs Ch. 9 Sec. 9.5.2 (pp. 301–302)',
    sourceCitation:
      'OCP Datacenter NVMe SSD Specification, v2.8, Sec. 4.8.6 SMART-6 (p. 31) & Sec. 7.1 UBER-1 (p. 219); Inside SSDs 2nd Ed., Ch. 9 Sec. 9.5.2 Alg. 1 (pp. 301–302)',
    relatedEntityIds: ['ssd-ecc-ldpc-engine', 'ocp-smart-extended-c0'],
  },
  {
    id: 'gloss-nvme-ecc',
    term: 'ECC',
    kind: 'protocol-concept',
    fullName: 'Error Correction Code',
    meaning:
      'Redundant parity bits appended to NAND flash codewords (BCH or QC-LDPC) and controller/host DRAM (MPECC / SECDED) to detect and correct raw bit flips caused by P/E cycling wear, charge retention loss, read disturb, or cosmic soft errors.',
    bitsOrValues: 'NAND: BCH / Hard+Soft LDPC + XOR · Controller SRAM/DRAM: HFIFO Parity + MPECC',
    specName: 'Inside Solid State Drives (SSDs), 2nd Ed.',
    sectionRef: 'Ch. 1 Sec. 1.5.4 (pp. 12–13), Ch. 8 Sec. 8.3.3 (pp. 212–214) & Ch. 11–12',
    sourceCitation:
      'Inside Solid State Drives (SSDs), 2nd Ed., Ch. 1 Sec. 1.5.4 (pp. 12–13), Ch. 8 Sec. 8.3.3 & 8.5.1 (pp. 212–220) & Ch. 9 Sec. 9.1.3.7–9.1.3.8 (pp. 243–245)',
    relatedEntityIds: ['ssd-ecc-ldpc-engine', 'ssd-dram-write-buffer', 'nand-page'],
  },
  {
    id: 'gloss-nvme-mpecc',
    term: 'MPECC',
    kind: 'protocol-concept',
    fullName: 'Memory Protection ECC',
    meaning:
      'End-to-end internal SSD data-path ECC protecting user data and FTL L2P metadata while staged inside controller DRAM and traversing between embedded firmware processors and DRAM (errors logged in OCP SMART-8).',
    bitsOrValues: 'Guards controller DRAM payload & L2P metadata · Tracked in OCP SMART-8 (Log C0h Bytes 79:72)',
    specName: 'Inside Solid State Drives (SSDs), 2nd Ed.',
    sectionRef: 'Ch. 8 Sec. 8.5.1 (Fig. 8.12, pp. 219–220) & Ch. 9 Sec. 9.1.3.8 (p. 245)',
    sourceCitation:
      'Inside Solid State Drives (SSDs), 2nd Ed., Ch. 8 Sec. 8.5.1 Fig. 8.12 (pp. 219–220) & Ch. 9 Sec. 9.1.3.8 (p. 245)',
    relatedEntityIds: ['ssd-dram-write-buffer', 'ssd-host-frontend', 'ocp-smart-extended-c0'],
  },
  {
    id: 'gloss-nvme-llr',
    term: 'LLR',
    kind: 'protocol-concept',
    fullName: 'Log-Likelihood Ratio',
    meaning:
      'Signed reliability metric fed into Soft-Decision LDPC Belief Propagation decoders, computed by sensing a NAND page at multiple shifted read reference voltages (Vref) to bin each cell threshold voltage into confidence intervals (R0..R3).',
    bitsOrValues: 'LLR = ln(P(bit=0 | Vth bin) / P(bit=1 | Vth bin)) · Multi-level soft sensing',
    specName: 'Inside Solid State Drives (SSDs), 2nd Ed.',
    sectionRef: 'Ch. 9 Sec. 9.5.1.2 (p. 297), Sec. 9.5.2.2 (Fig. 9.39, pp. 301–305) & Ch. 12 Sec. 12.5.1 (p. 429)',
    sourceCitation:
      'Inside Solid State Drives (SSDs), 2nd Ed., Ch. 9 Sec. 9.5.1.2 (p. 297), Alg. 1 (p. 301), Fig. 9.39 (p. 305) & Ch. 12 Sec. 12.5.1 (p. 429)',
    relatedEntityIds: ['ssd-ecc-ldpc-engine', 'ssd-nand-channel-ctrl'],
  },
  {
    id: 'gloss-nvme-plp',
    term: 'PLP',
    kind: 'protocol-concept',
    fullName: 'Power Loss Protection',
    meaning:
      'Board-level PMIC and hold-up capacitor array (e.g., 35V polymer tantalum bank) that detects sudden main rail loss and powers DRAM and NAND long enough to flush 100% of acknowledged host writes and FTL metadata to non-volatile flash.',
    bitsOrValues: 'OCP PLP-1..PLP-9 · 15-min capacitor health check (SMART-19) · Feature C2h ROM/WTM fallback',
    specName: 'OCP Datacenter NVMe SSD Specification, v2.8',
    sectionRef: 'Section 7.8 (PLP-1..PLP-9, p. 225); Inside SSDs Ch. 8 Sec. 8.5.2 (Fig. 8.13, pp. 220–221)',
    sourceCitation:
      'OCP Datacenter NVMe SSD Specification, v2.8, Section 7.8 (p. 225); Inside SSDs 2nd Ed., Ch. 8 Sec. 8.5.2 Fig. 8.13 (pp. 220–221)',
    relatedEntityIds: ['ssd-pmic-plp-hw', 'ocp-plp-capacitor-ctrl', 'ssd-dram-write-buffer'],
  },
  {
    id: 'gloss-nvme-onfi',
    term: 'ONFI',
    aliases: ['Toggle DDR'],
    kind: 'protocol-concept',
    fullName: 'Open NAND Flash Interface (and Toggle DDR Bus)',
    meaning:
      'High-speed 8-bit/16-bit parallel DDR flash channel standard (DQ[7:0], DQS, CE#, CLE, ALE, R/B#) connecting the SSD controller backend to stacked NAND packages; ONFI uses CLK+W/R# whereas Toggle-Mode uses RE#+WE#+bidirectional DQS.',
    bitsOrValues: '8–16 parallel flash channels · Double Data Rate (DQS both edges) · Multi-CE# die interleaving',
    specName: 'Inside Solid State Drives (SSDs), 2nd Ed.',
    sectionRef: 'Ch. 1 Sec. 1.4 (Fig. 1.7–1.8, pp. 6–8) & Ch. 6 Sec. 6.3.1 (pp. 144–145)',
    sourceCitation:
      'Inside Solid State Drives (SSDs), 2nd Ed., Ch. 1 Sec. 1.4 Fig. 1.7–1.8 (pp. 6–8) & Ch. 6 Sec. 6.3.1 (pp. 144–145)',
    relatedEntityIds: ['ssd-nand-channel-ctrl', 'nand-package'],
  },
  {
    id: 'gloss-nvme-tr',
    term: 'tR',
    kind: 'protocol-concept',
    fullName: 'NAND Page Read Latency',
    meaning:
      'Internal NAND flash array sensing time required to bias wordlines, sense bitline cell threshold voltages, and transfer a full flash page from the cell array into the plane Page Buffer before DDR bus readout.',
    bitsOrValues: 'Typical array read time (Table 3.1): ~25 us (SLC), 50–60 us (MLC), 80–90 us (TLC), 300 us (QLC)',
    specName: 'Inside Solid State Drives (SSDs), 2nd Ed.',
    sectionRef: 'Ch. 3 Table 3.1 (p. 53)',
    sourceCitation:
      'Inside Solid State Drives (SSDs), 2nd Ed., Ch. 3 Table 3.1 (p. 53)',
    relatedEntityIds: ['nand-die', 'nand-plane', 'nand-page'],
  },
  {
    id: 'gloss-nvme-tprog',
    term: 'tPROG',
    kind: 'protocol-concept',
    fullName: 'NAND Page Program Time',
    meaning:
      'Internal NAND flash array programming duration during which Incremental Step-Pulse Programming (ISPP) injects charge into selected wordline cells and runs verify loops; hidden across channels via multi-die interleaving and cache registers.',
    bitsOrValues: 'Typical program time (Table 3.1): ~200 us (SLC), 800–1,200 us (MLC), 3,000 us (TLC), 15,000 us (QLC)',
    specName: 'Inside Solid State Drives (SSDs), 2nd Ed.',
    sectionRef: 'Ch. 3 Table 3.1 (p. 53)',
    sourceCitation:
      'Inside Solid State Drives (SSDs), 2nd Ed., Ch. 3 Table 3.1 (p. 53)',
    relatedEntityIds: ['nand-die', 'nand-plane', 'nand-page'],
  },
  {
    id: 'gloss-nvme-tbers',
    term: 'tBERS',
    kind: 'protocol-concept',
    fullName: 'NAND Block Erase Time',
    meaning:
      'Internal NAND flash erase latency required to apply high-voltage Fowler-Nordheim tunneling pulses across an entire block substrate/p-well and verify that all wordline cells have returned to the erased (ER) threshold state.',
    bitsOrValues: 'Typical block erase time: ~1.5 ms to 10 ms per block (Ch. 3 Table 3.1 & Ch. 10 Sec. 10.2.2.1)',
    specName: 'Inside Solid State Drives (SSDs), 2nd Ed.',
    sectionRef: 'Ch. 3 Table 3.1 (p. 53) & Ch. 10 Sec. 10.2.2.1 (p. 350)',
    sourceCitation:
      'Inside Solid State Drives (SSDs), 2nd Ed., Ch. 3 Table 3.1 (p. 53) & Ch. 10 Sec. 10.2.2.1 (p. 350)',
    relatedEntityIds: ['nand-block', 'nand-die', 'ssd-gc-wear-leveling'],
  },
  {
    id: 'gloss-nvme-pe-cycles',
    term: 'P/E Cycles',
    aliases: ['P/E'],
    kind: 'protocol-concept',
    fullName: 'Program/Erase Endurance Cycles',
    meaning:
      'Cumulative count of program and erase cycles sustained by a NAND flash block; repeated high-voltage tunneling traps electrons in the tunnel oxide, gradually widening threshold voltage distributions and raising Raw Bit Error Rate (RBER) toward end of life.',
    bitsOrValues: 'Typical endurance (Table 3.1): ~50k SLC · ~20k MLC · ~3–7k TLC · ~1k QLC',
    specName: 'Inside Solid State Drives (SSDs), 2nd Ed.',
    sectionRef: 'Ch. 3 Table 3.1 (p. 53), Ch. 7 Sec. 7.1 (p. 183) & Ch. 9 Sec. 9.3.1 (p. 259)',
    sourceCitation:
      'Inside Solid State Drives (SSDs), 2nd Ed., Ch. 3 Table 3.1 (p. 53), Ch. 7 Sec. 7.1 (p. 183), Ch. 8 Fig. 8.7 (p. 213) & Ch. 9 Sec. 9.3.1 (p. 259)',
    relatedEntityIds: ['nand-block', 'ssd-gc-wear-leveling', 'nvme-endurance-group'],
  },
  {
    id: 'gloss-nvme-wear-leveling',
    term: 'Wear Leveling',
    kind: 'protocol-concept',
    fullName: 'Dynamic and Static Wear Leveling',
    meaning:
      'FTL endurance management balancing P/E erase counts uniformly across every block in an Endurance Group: Dynamic Wear Leveling allocates the least-worn free blocks for hot writes, while Static Wear Leveling (e.g., Dual-Pool TH=16) relocates cold static data off low-wear blocks.',
    bitsOrValues: 'Dynamic (hot free-pool selection) + Static (Dual-Pool / Evenness-Aware cold migration)',
    specName: 'Inside Solid State Drives (SSDs), 2nd Ed.',
    sectionRef: 'Ch. 8 Sec. 8.3.4 (p. 215) & Ch. 10 Sec. 10.2–10.3 (pp. 344–361)',
    sourceCitation:
      'Inside Solid State Drives (SSDs), 2nd Ed., Ch. 8 Sec. 8.3.4 (p. 215), Ch. 9 Sec. 9.1.3.2 (pp. 240–241) & Ch. 10 (pp. 344–361)',
    relatedEntityIds: ['ssd-gc-wear-leveling', 'ssd-ftl-engine', 'nand-block'],
  },
  {
    id: 'gloss-nvme-read-disturb',
    term: 'Read Disturb',
    kind: 'protocol-concept',
    fullName: 'NAND Read Disturb',
    meaning:
      'Weak unintended electron injection into unread cells sharing a NAND block whenever high pass-through voltage (Vpass) is applied to unselected wordlines during repeated reads; mitigated via adaptive Vpass tuning and Read Reclaim block relocation.',
    bitsOrValues: 'Shifts low-Vth states (ER/P1) upward -> mitigated by Vpass tuning & Read Reclaim',
    specName: 'Inside Solid State Drives (SSDs), 2nd Ed.',
    sectionRef: 'Ch. 7 Sec. 7.1 (p. 183), Ch. 9 Sec. 9.3.5 (Fig. 9.19, pp. 266–267) & Sec. 9.4.3–9.4.5',
    sourceCitation:
      'Inside Solid State Drives (SSDs), 2nd Ed., Ch. 7 Sec. 7.1 (p. 183), Ch. 9 Sec. 9.3.5 Fig. 9.19 (pp. 266–267) & Sec. 9.4.3/9.4.5 (pp. 277, 283)',
    relatedEntityIds: ['nand-block', 'ssd-gc-wear-leveling', 'ssd-nand-channel-ctrl'],
  },
  {
    id: 'gloss-nvme-over-provisioning',
    term: 'Over-Provisioning',
    aliases: ['Overprovisioning'],
    kind: 'protocol-concept',
    fullName: 'Flash Over-Provisioning (OP)',
    meaning:
      'Physical NAND flash capacity reserved above user-addressable LBA capacity—OP = (PBA - LBA) / LBA—to provide free spare blocks for garbage collection, lower Write Amplification, bad-block replacement, and superpage parity.',
    bitsOrValues: 'OP = (Physical Flash Capacity - User LBA Capacity) / User LBA Capacity',
    specName: 'Inside Solid State Drives (SSDs), 2nd Ed.',
    sectionRef: 'Ch. 3 Sec. 3.6 (pp. 53–56) & Ch. 9 Sec. 9.1.4 (Eq. 9.4–9.5, Fig. 9.5, pp. 248–251)',
    sourceCitation:
      'Inside Solid State Drives (SSDs), 2nd Ed., Ch. 3 Sec. 3.6 (pp. 53–56) & Ch. 9 Sec. 9.1.4 Eq. 9.4–9.5 & Fig. 9.5 (pp. 248–251)',
    relatedEntityIds: ['ssd-soc-platform', 'ssd-gc-wear-leveling', 'ssd-ftl-engine'],
  },
  {
    id: 'gloss-nvme-superblock',
    term: 'Superblock',
    kind: 'protocol-concept',
    fullName: 'FTL Superblock',
    meaning:
      'Logical erase/allocation stripe formed by grouping blocks across multiple NAND channels, dies, and planes so the FTL writes sequentially at peak aggregate bandwidth and aligns erase domains (e.g., FDP Reclaim Units).',
    bitsOrValues: 'Striped across Nc channels x Nd dies x planes · Same-plane bad-block remapping',
    specName: 'Inside Solid State Drives (SSDs), 2nd Ed.',
    sectionRef: 'Ch. 9 Sec. 9.1.1 (Fig. 9.2, pp. 237–238) & Sec. 9.1.3.9 (pp. 246–247)',
    sourceCitation:
      'Inside Solid State Drives (SSDs), 2nd Ed., Ch. 9 Sec. 9.1.1 Fig. 9.2 (pp. 237–238) & Sec. 9.1.3.9 (pp. 246–247)',
    relatedEntityIds: ['ssd-ftl-engine', 'nand-block', 'nvme-fdp-reclaim-unit'],
  },
  {
    id: 'gloss-nvme-superpage',
    term: 'Superpage',
    kind: 'protocol-concept',
    fullName: 'FTL Superpage (and Superpage XOR Parity)',
    meaning:
      'Set of same-offset physical pages spanning every block in a Superblock, programmed concurrently in parallel across dies/planes and protected by an outer Superpage-Level XOR RAID parity page to survive single-die or UECC codeword failures.',
    bitsOrValues: 'Parallel multi-die write unit + XOR RAID outer parity stripe (Fig. 9.4)',
    specName: 'Inside Solid State Drives (SSDs), 2nd Ed.',
    sectionRef: 'Ch. 9 Sec. 9.1.1 (Fig. 9.2, pp. 237–238) & Sec. 9.1.3.10 (Fig. 9.4, pp. 247–248)',
    sourceCitation:
      'Inside Solid State Drives (SSDs), 2nd Ed., Ch. 9 Sec. 9.1.1 Fig. 9.2 (pp. 237–238) & Sec. 9.1.3.10 Fig. 9.4 (pp. 247–248)',
    relatedEntityIds: ['ssd-ftl-engine', 'ssd-ecc-ldpc-engine', 'nand-page'],
  },
  {
    id: 'gloss-nvme-slc',
    term: 'SLC',
    kind: 'protocol-concept',
    fullName: 'Single-Level Cell NAND Flash',
    meaning:
      'NAND flash operating mode storing 1 bit per cell across 2 wide threshold voltage states (ER, P1), delivering the lowest read/program latency, highest endurance (~50k P/E), and fast burst/PLP staging caches before TLC folding.',
    bitsOrValues: '1 bit/cell · 2 Vth states · ~25 us read / ~200 us program / ~50k P/E (Table 3.1)',
    specName: 'Inside Solid State Drives (SSDs), 2nd Ed.',
    sectionRef: 'Ch. 3 Table 3.1 (p. 53) & Ch. 8 Sec. 8.3 (Fig. 8.2, p. 208)',
    sourceCitation:
      'Inside Solid State Drives (SSDs), 2nd Ed., Ch. 3 Table 3.1 (p. 53) & Ch. 8 Sec. 8.3 Fig. 8.2 (p. 208)',
    relatedEntityIds: ['nand-page', 'nand-block', 'nand-plane'],
  },
  {
    id: 'gloss-nvme-tlc',
    term: 'TLC',
    kind: 'protocol-concept',
    fullName: 'Triple-Level Cell NAND Flash',
    meaning:
      'Mainstream enterprise 3D NAND mode storing 3 bits per cell (LSB/CSB/MSB pages) across 8 tightly spaced threshold voltage distributions (ER, P1–P7), requiring Foggy-Fine ISPP programming and strong LDPC ECC.',
    bitsOrValues: '3 bits/cell · 8 Vth states (ER, P1–P7) · ~80–90 us read / ~3–7k P/E (Table 3.1)',
    specName: 'Inside Solid State Drives (SSDs), 2nd Ed.',
    sectionRef: 'Ch. 3 Table 3.1 (p. 53), Ch. 8 Fig. 8.2 (p. 208) & Ch. 9 Fig. 9.18, 9.34 (pp. 264, 289)',
    sourceCitation:
      'Inside Solid State Drives (SSDs), 2nd Ed., Ch. 3 Table 3.1 (p. 53), Ch. 8 Fig. 8.2 (p. 208) & Ch. 9 Sec. 9.2–9.3 (pp. 251–267)',
    relatedEntityIds: ['nand-page', 'nand-block', 'nand-die'],
  },
  {
    id: 'gloss-nvme-qlc',
    term: 'QLC',
    kind: 'protocol-concept',
    fullName: 'Quad-Level Cell NAND Flash',
    meaning:
      'Ultra-high-density 3D NAND mode storing 4 bits per cell across 16 narrow threshold voltage states, maximizing capacity per die for read-intensive workloads at the expense of tighter Vth margins, higher latency, and lower P/E endurance (~1k cycles).',
    bitsOrValues: '4 bits/cell · 16 Vth states · ~300 us read / ~1k P/E endurance (Table 3.1)',
    specName: 'Inside Solid State Drives (SSDs), 2nd Ed.',
    sectionRef: 'Ch. 3 Table 3.1 (p. 53) & Ch. 7 Sec. 7.1 (p. 183)',
    sourceCitation:
      'Inside Solid State Drives (SSDs), 2nd Ed., Ch. 3 Table 3.1 (p. 53) & Ch. 7 Sec. 7.1 (p. 183)',
    relatedEntityIds: ['nand-page', 'nand-block', 'nand-die'],
  },
  {
    id: 'gloss-nvme-ispp',
    term: 'ISPP',
    kind: 'protocol-concept',
    fullName: 'Incremental Step-Pulse Programming',
    meaning:
      'Closed-loop NAND programming algorithm applying escalating voltage pulses (Vpgm stepped by dV) alternated with Vverify reads—blocking bitlines via String Select Line (SSL) inhibit once each cell reaches its target Vth state (staged Binary -> Foggy -> Fine on TLC).',
    bitsOrValues: 'Staircase Vpgm pulses + Vverify + per-bitline SSL inhibit (Foggy-Fine on TLC)',
    specName: 'Inside Solid State Drives (SSDs), 2nd Ed.',
    sectionRef: 'Ch. 6 Sec. 6.6 & Ch. 9 Sec. 9.2.4',
    sourceCitation:
      'Inside Solid State Drives (SSDs), 2nd Ed., Ch. 6 Sec. 6.6 & Ch. 9 Sec. 9.2.1–9.2.4 (pp. 251–254)',
    relatedEntityIds: ['nand-page', 'nand-block', 'nand-plane'],
  },
  {
    id: 'gloss-nvme-hmb',
    term: 'HMB',
    kind: 'protocol-concept',
    fullName: 'Host Memory Buffer',
    meaning:
      'Host DRAM region allocated by the OS driver and granted exclusively to a DRAM-less or DRAM-light NVMe controller via Set Features FID 0Dh (sized between Identify Controller HMMIN and HMPRE) to cache hot L2P mapping tables over PCIe DMA.',
    bitsOrValues: 'Feature 0Dh · Identify Ctrl HMPRE[275:272] / HMMIN[279:276] (4 KiB units) · 128-bit HMDL entries',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.30.2.3 (Fig. 545–553) & Section 8.2.4',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 5.2.30.2.3 Fig. 545–553 (pp. 513–515) & Section 8.2.4 (p. 740)',
    relatedEntityIds: ['host-dram-memory', 'ssd-l2p-mapping-table', 'nvme-controller'],
  },

  // =========================================================================
  // 8. EXTENDED NVME BASE 2.4 & NVM 1.3 REGISTERS, ATTRIBUTES & FIELDS
  // =========================================================================
  {
    id: 'gloss-nvme-nssd-nssc',
    term: 'NSSD.NSSC',
    aliases: ['NSSD'],
    kind: 'register-field',
    fullName: 'NVM Subsystem Shutdown Control',
    meaning:
      '32-bit BAR0 property initiating a subsystem-wide (or domain-wide when CAP.CPS=10b) shutdown across all controllers: writing 4E726D6Ch ("Nrml") starts a Normal NVM Subsystem Shutdown and 41627074h ("Abpt") starts an Abrupt NVM Subsystem Shutdown.',
    bitsOrValues: 'BAR0+64h (NSSD, RW): 4E726D6Ch ("Nrml") Normal · 41627074h ("Abpt") Abrupt · reads 0h',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 3.1.4.20 (Fig. 56)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 3.1.4.20 Fig. 56 (p. 72)',
    relatedEntityIds: ['nvme-bar0-registers', 'nvme-subsystem', 'nvme-controller'],
  },
  {
    id: 'gloss-nvme-csts-st',
    term: 'CSTS.ST',
    kind: 'register-field',
    fullName: 'Controller Status Shutdown Type',
    meaning:
      'Bit 6 of BAR0 CSTS distinguishing whether CSTS.SHST reflects a single-controller shutdown (0b, via CC.SHN) or an NVM Subsystem Shutdown (1b, via NSSD.NSSC; remains set until an NVM Subsystem Reset).',
    bitsOrValues: 'BAR0+1Ch (CSTS) Bit 6 (RO): 0b = Controller Shutdown; 1b = NVM Subsystem Shutdown',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 3.1.4 (Fig. 42)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 3.1.4 Fig. 42 (p. 63)',
    relatedEntityIds: ['nvme-bar0-registers', 'nvme-controller', 'nvme-subsystem'],
  },
  {
    id: 'gloss-nvme-cap-nsss',
    term: 'CAP.NSSS',
    kind: 'register-field',
    fullName: 'NVM Subsystem Shutdown Supported',
    meaning:
      'Capability bit in BAR0 CAP indicating whether the controller supports NVM Subsystem Shutdown via NSSD (BAR0+64h) and reports shutdown scope through CAP.CPS.',
    bitsOrValues: 'BAR0+00h (CAP) Bit 58 (RO): 1b = NVM Subsystem Shutdown supported; 0b = not supported',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 3.1.4.1 (Fig. 36)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 3.1.4.1 Fig. 36 (p. 55)',
    relatedEntityIds: ['nvme-bar0-registers', 'nvme-subsystem'],
  },
  {
    id: 'gloss-nvme-cap-crms-crims',
    term: 'CAP.CRMS.CRIMS',
    aliases: ['CRIMS'],
    kind: 'register-field',
    fullName: 'Controller Ready Independent of Media Support',
    meaning:
      'Upper bit of CAP.CRMS (BAR0 CAP bit 60) advertising whether the host may enable Controller Ready Independent of Media mode via CC.CRIME=1b (mandated 0b by OCP NVMe-CFG-20 so all namespaces are ready at CSTS.RDY=1b).',
    bitsOrValues: 'BAR0+00h (CAP) Bit 60 (RO): 1b = CRIM mode supported; 0b = CRWM mode only',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 3.1.4.1 (Fig. 36)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 3.1.4.1 Fig. 36 (p. 55)',
    relatedEntityIds: ['nvme-bar0-registers', 'nvme-controller'],
  },
  {
    id: 'gloss-nvme-cap-pmrs',
    term: 'CAP.PMRS',
    kind: 'register-field',
    fullName: 'Persistent Memory Region Supported',
    meaning:
      'Capability bit in BAR0 CAP indicating whether the controller implements a Persistent Memory Region (PMRCAP/PMRCTL/PMRSTS at BAR0+E00h..E18h).',
    bitsOrValues: 'BAR0+00h (CAP) Bit 56 (RO): 1b = PMR supported; 0b = not supported',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 3.1.4.1 (Fig. 36)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 3.1.4.1 Fig. 36 (p. 55)',
    relatedEntityIds: ['nvme-cmb-pmr', 'nvme-bar0-registers'],
  },
  {
    id: 'gloss-nvme-cap-bps',
    term: 'CAP.BPS',
    kind: 'register-field',
    fullName: 'Boot Partitions Supported',
    meaning:
      'Capability bit in BAR0 CAP indicating whether the controller supports NVMe Boot Partitions accessible prior to full I/O queue setup via BPINFO/BPRSEL/BPMBL.',
    bitsOrValues: 'BAR0+00h (CAP) Bit 45 (RO): 1b = Boot Partitions supported; 0b = not supported',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 3.1.4.1 (Fig. 36)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 3.1.4.1 Fig. 36 (p. 55)',
    relatedEntityIds: ['nvme-boot-partition', 'nvme-bar0-registers'],
  },
  {
    id: 'gloss-nvme-cap-css',
    term: 'CAP.CSS',
    aliases: ['CC.CSS'],
    kind: 'register-field',
    fullName: 'Command Sets Supported (CAP.CSS) / Selected (CC.CSS)',
    meaning:
      'CAP.CSS advertises whether the controller supports the NVM Command Set (NCSS), multiple I/O Command Sets (IOCSS), or Admin-only (NOIOCSS); host writes CC.CSS while CC.EN=0b to select the active mode (000b NVM, 110b All I/O Sets, 111b Admin-only).',
    bitsOrValues: 'CAP[44:37] (NCSS[0], IOCSS[6], NOIOCSS[7]) · CC[6:4] (000b NVM, 110b All I/O, 111b Admin)',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 3.1.4.1 (Fig. 36) & Section 3.1.4 (Fig. 41)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Fig. 36 (p. 55) & Fig. 41 (p. 60)',
    relatedEntityIds: ['nvme-bar0-registers', 'nvme-controller', 'nvme-storage-hierarchy'],
  },
  {
    id: 'gloss-nvme-cap-mpsmin',
    term: 'CAP.MPSMIN',
    aliases: ['CAP.MPSMAX', 'CAP.AMS'],
    kind: 'register-field',
    fullName: 'Memory Page Size Min/Max & Arbitration Supported',
    meaning:
      'CAP.MPSMIN and CAP.MPSMAX define the legal host page size bounds 2^(12+n) bytes accepted in CC.MPS (typically 4 KiB minimum), while CAP.AMS advertises supported arbitration mechanisms (WRRUPC and Vendor Specific).',
    bitsOrValues: 'CAP: MPSMIN[51:48] · MPSMAX[55:52] · AMS[18:17] (RO)',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 3.1.4.1 (Fig. 36)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 3.1.4.1 Fig. 36 (p. 55)',
    relatedEntityIds: ['nvme-bar0-registers', 'nvme-cmd-arbiter'],
  },
  {
    id: 'gloss-nvme-bpinfo-brs',
    term: 'BPINFO.BRS',
    aliases: ['BPINFO', 'BPINFO.BPSZ', 'BPRSEL', 'BPMBL.BMBBA'],
    kind: 'register-field',
    fullName: 'Boot Partition Registers (BPINFO / BPRSEL / BPMBL)',
    meaning:
      'BAR0 Boot Partition control registers: BPINFO reports partition size BPSZ (128 KiB multiples) and Boot Read Status BRS (00b Idle, 01b In Progress, 10b Complete, 11b Error); BPRSEL triggers a DMA read into the 4 KiB-aligned host buffer in BPMBL.BMBBA.',
    bitsOrValues: 'BPINFO(40h): BRS[25:24], BPSZ[14:0] · BPRSEL(44h): BPID[31], BPROF[29:10], BPRSZ[9:0] · BPMBL(48h): BMBBA[63:12]',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 3.1.4.13–3.1.4.15 (Fig. 49–51)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 3.1.4.13–3.1.4.15 Fig. 49–51 (pp. 69–70)',
    relatedEntityIds: ['nvme-boot-partition', 'nvme-bar0-registers'],
  },
  {
    id: 'gloss-nvme-cmbloc',
    term: 'CMBLOC.BIR',
    aliases: ['CMBLOC', 'CMBLOC.OFST', 'CMBLOC.CQPDS', 'CMBSZ', 'CMBSZ.SQS', 'CMBSZ.LISTS'],
    kind: 'register-field',
    fullName: 'Controller Memory Buffer Location & Size Registers',
    meaning:
      'BAR0 registers enabled via CMBMSC.CRE=1b describing which PCIe BAR (CMBLOC.BIR) and offset (CMBLOC.OFST) map the CMB, whether queue contiguity is relaxed (CQPDS), and what CMB holds (CMBSZ.SQS Submission Queues, CMBSZ.LISTS PRP/SGL lists).',
    bitsOrValues: 'CMBLOC(38h): OFST[31:12], CQPDS[4], BIR[2:0] · CMBSZ(3Ch): SZ[31:12], SZU[11:8], LISTS[2], SQS[0]',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 3.1.4 (Fig. 47–48)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 3.1.4 Fig. 47 (p. 67) & Fig. 48 (p. 68)',
    relatedEntityIds: ['nvme-cmb-pmr', 'nvme-bar0-registers'],
  },
  {
    id: 'gloss-nvme-cmbmsc-cba',
    term: 'CMBMSC.CBA',
    aliases: ['CMBSTS.CBAI'],
    kind: 'register-field',
    fullName: 'CMB Controller Base Address & Invalid Status',
    meaning:
      'CMBMSC.CBA sets the 52-bit page-aligned controller memory space base address for host-to-CMB P2P/DMA references; if CBA is invalid when CRE=1b and CMSE=1b, the controller asserts CMBSTS.CBAI=1b.',
    bitsOrValues: 'CMBMSC(50h): CBA[63:12] (RW) · CMBSTS(58h): CBAI[0] (RO: 1b = invalid CBA)',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 3.1.4 (Fig. 52–53)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 3.1.4 Fig. 52 (p. 70) & Fig. 53 (p. 71)',
    relatedEntityIds: ['nvme-cmb-pmr', 'nvme-bar0-registers'],
  },
  {
    id: 'gloss-nvme-pmrcap',
    term: 'PMRCAP.PMRTO',
    aliases: ['PMRCAP', 'PMRCAP.BIR', 'PMRCAP.PMRWBM'],
    kind: 'register-field',
    fullName: 'Persistent Memory Region Capabilities (BIR / PMRTO / PMRWBM)',
    meaning:
      'BAR0+E00h capability register identifying the PCIe BAR dedicated to PMR (BIR), the readiness timeout after toggling PMRCTL.EN (PMRTO in PMRTU units), and supported write-barrier persistence mechanisms (PMRWBM: CMR / CPMTSTSR).',
    bitsOrValues: 'PMRCAP(E00h, RO): PMRTO[23:16] · PMRWBM[13:10] (CMR[0], CPMTSTSR[1]) · BIR[7:5]',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 3.1.4 (Fig. 58)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 3.1.4 Fig. 58 & Section 8.2.5',
    relatedEntityIds: ['nvme-cmb-pmr', 'nvme-bar0-registers'],
  },
  {
    id: 'gloss-nvme-ctratt-mds',
    term: 'CTRATT.MDS',
    kind: 'register-field',
    fullName: 'Multi-Domain Subsystem Attribute',
    meaning:
      'Bit 10 of Controller Attributes (CTRATT) in Identify Controller indicating whether the NVM subsystem supports multiple Domains (1b, non-zero DIDs and ANA reporting) or operates as a single domain (0b).',
    bitsOrValues: 'Identify Controller (CNS 01h) CTRATT Bytes[99:96] Bit 10: 1b = multi-domain; 0b = single domain',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.14.2.1 (Fig. 338)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 5.2.14.2.1 Fig. 338 (p. 338)',
    relatedEntityIds: ['nvme-domain', 'nvme-subsystem'],
  },
  {
    id: 'gloss-nvme-ctratt-elbas',
    term: 'CTRATT.ELBAS',
    kind: 'register-field',
    fullName: 'Extended LBA Formats Supported',
    meaning:
      'Bit 15 of Identify Controller CTRATT advertising controller support for Extended LBA Formats (up to 64 LBAFs plus 16b-with-STS, 32b CRC-32C Guard, and 64b Guard Protection Information) once enabled by Host Behavior Support Feature 16h LBAFEE=1h.',
    bitsOrValues: 'Identify Controller (CNS 01h) CTRATT Bytes[99:96] Bit 15: 1b = extended PI/LBAFs supported',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.14.2.1 (Fig. 338)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 5.2.14.2.1 Fig. 338 (p. 338)',
    relatedEntityIds: ['nvme-pi-engine', 'nvme-namespace'],
  },
  {
    id: 'gloss-nvme-lpa-da4s',
    term: 'LPA.DA4S',
    aliases: ['DA4S'],
    kind: 'register-field',
    fullName: 'Telemetry Data Area 4 Support (Log Page Attributes)',
    meaning:
      'Bit 6 of Identify Controller Log Page Attributes (LPA, Byte 261) indicating that Telemetry Host-Initiated (Log 07h) and Telemetry Controller-Initiated (Log 08h) support extended Data Area 4 beyond the 32 MiB DA1–DA3 limit.',
    bitsOrValues: 'Identify Controller (CNS 01h) LPA Byte 261 Bit 6: 1b = Data Area 4 supported; 0b = DA1–DA3 only',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.14.2.1 (Fig. 338) & Section 5.2.13.1.8 (Fig. 221)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Fig. 338 (p. 338) & Fig. 221 (p. 233)',
    relatedEntityIds: ['ocp-telemetry-engine', 'nvme-controller'],
  },
  {
    id: 'gloss-nvme-dw3-status',
    term: 'DW3.STATUS',
    kind: 'register-field',
    fullName: 'Completion Queue Entry Status Field (CQE DW3)',
    meaning:
      'Upper 15 bits of CQE DW3 (bits 31:17) encoding Do Not Retry (DNR), More (M), Command Retry Delay (CRD), Status Code Type (SCT, bits 27:25), and Status Code (SC, bits 24:17); value 0000h signals Successful Completion.',
    bitsOrValues: 'CQE DW3 Bits[31:17]: DNR[31], M[30], CRD[29:28], SCT[27:25], SC[24:17]',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 4.2.1 (Fig. 99) & Section 4.2.3 (Fig. 101)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 4.2.1 Fig. 99 & Section 4.2.3 Fig. 101 (p. 145)',
    relatedEntityIds: ['nvme-io-cq', 'nvme-admin-cq'],
  },
  {
    id: 'gloss-nvme-dlfeat-drb',
    term: 'DLFEAT.DRB',
    aliases: ['DLFEAT'],
    kind: 'register-field',
    fullName: 'Deallocate Logical Block Read Behavior',
    meaning:
      '3-bit field in Identify Namespace DLFEAT (Byte 33) specifying deterministic bytes returned when reading a previously deallocated (TRIMmed) logical block: 001b guarantees all-00h bytes and 010b guarantees all-FFh bytes.',
    bitsOrValues: 'Identify NS (CNS 00h) Byte 33 Bits[2:0]: 000b=Not reported, 001b=00h, 010b=FFh',
    specName: 'NVM Express NVM Command Set Specification, Rev 1.3',
    sectionRef: 'Section 4.1.5.1 (Fig. 123)',
    sourceCitation:
      'NVM Command Set Specification, Rev 1.3, Section 4.1.5.1 Fig. 123 (Byte 33)',
    relatedEntityIds: ['nvme-namespace', 'ssd-ftl-engine'],
  },
  {
    id: 'gloss-nvme-fna-fns',
    term: 'FNA.FNS',
    aliases: ['FNA.SENS'],
    kind: 'register-field',
    fullName: 'Format NVM Attributes (Namespace / Secure Erase Scope)',
    meaning:
      'Bits in Identify Controller FNA (Byte 524) declaring whether a Format NVM command applies across all namespaces in the subsystem (1b) or per targeted namespace (0b) for formatting (FNS, bit 0) and cryptographic/user secure erase (SENS).',
    bitsOrValues: 'Identify Controller Byte 524 (FNA): FNS[0] Format scope · SENS Secure Erase scope (1b=all NS, 0b=per NS)',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.14.2.1 (Fig. 338) & Section 5.2.11 (Fig. 194)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Fig. 338 (p. 338) & Section 5.2.11 Fig. 194',
    relatedEntityIds: ['nvme-namespace', 'nvme-lockdown-sanitize'],
  },
  {
    id: 'gloss-nvme-sanicap-vers',
    term: 'SANICAP.VERS',
    aliases: ['SANICAP'],
    kind: 'register-field',
    fullName: 'Sanitize Verification Support',
    meaning:
      'Bit 3 of Identify Controller Sanitize Capabilities (SANICAP) indicating support for Media Verification and Post-Verification Deallocation states during NVM subsystem Sanitize operations.',
    bitsOrValues: 'Identify Controller SANICAP Bit 3: 1b = Media Verification & Post-Verification Deallocation supported',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.14.2.1 (Fig. 338)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 5.2.14.2.1 Fig. 338 (p. 338)',
    relatedEntityIds: ['nvme-lockdown-sanitize', 'nvme-subsystem'],
  },
  {
    id: 'gloss-nvme-sstat-sos',
    term: 'SSTAT.SOS',
    aliases: ['SSTAT', 'SSI.SANS'],
    kind: 'register-field',
    fullName: 'Sanitize Operation Status & Sanitize State (Log 81h)',
    meaning:
      'Status fields in Sanitize Status Log Page 81h: SSTAT.SOS reports high-level completion outcome (Never Started, Sanitized, Sanitizing, Failed, Unexpected Deallocate) while SSI.SANS reports the granular sanitize FSM state (Idle through Post-Verification Deallocation).',
    bitsOrValues: 'Log 81h Fig. 312: SSTAT[03:02].SOS[2:0] (000b–100b) · SSI[36].SANS[3:0] (0h–6h)',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.13.1.38 (Fig. 312)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 5.2.13.1.38 Fig. 312 (p. 312)',
    relatedEntityIds: ['nvme-lockdown-sanitize'],
  },
  {
    id: 'gloss-nvme-sanact',
    term: 'SANACT',
    aliases: ['CDW11.OVRPAT'],
    kind: 'register-field',
    fullName: 'Sanitize Action & Overwrite Pattern',
    meaning:
      'CDW10.SANACT selects the Sanitize operation (Exit Failure Mode, Block Erase, Overwrite, Crypto Erase, Exit Media Verification); when SANACT=011b (Overwrite), CDW11.OVRPAT supplies the 32-bit overwrite pattern.',
    bitsOrValues: 'Sanitize (84h): CDW10.SANACT[2:0] (1h–5h) · CDW11.OVRPAT[31:0] (32-bit pattern)',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.26 (Fig. 452)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 5.2.26 Fig. 452 (p. 449)',
    relatedEntityIds: ['nvme-lockdown-sanitize'],
  },
  {
    id: 'gloss-nvme-cdw15-lbat',
    term: 'CDW15.LBAT',
    aliases: ['CDW15.LBATM', 'LBAT', 'LBATM'],
    kind: 'register-field',
    fullName: 'Logical Block Application Tag & Mask',
    meaning:
      '16-bit Application Tag (LBAT, bits 15:0) and 16-bit Application Tag Mask (LBATM, bits 31:16) in NVM I/O Command Dword 15 used to insert or verify the T10 Protection Information Application Tag when ATCHK=1b.',
    bitsOrValues: 'NVM Read/Write/Compare/Copy CDW15: LBATM[31:16] · LBAT[15:0]',
    specName: 'NVM Express NVM Command Set Specification, Rev 1.3',
    sectionRef: 'Section 3.3.2 (Fig. 38) & Section 3.3.6 (Fig. 75)',
    sourceCitation:
      'NVM Command Set Specification, Rev 1.3, Fig. 38 (p. 32) & Fig. 75 (p. 55)',
    relatedEntityIds: ['nvme-pi-engine', 'nvme-namespace'],
  },
  {
    id: 'gloss-nvme-ilbrt',
    term: 'ILBRT',
    aliases: ['PI.ST'],
    kind: 'register-field',
    fullName: 'Initial Logical Block Reference Tag & Storage Tag',
    meaning:
      'Variable-width Protection Information tag tuple packed across CDW2[15:0], CDW3[31:0], and CDW14[31:0] carrying the Storage Tag (PI.ST / LBST) and Initial Logical Block Reference Tag (ILBRT, incremented per block in PI Types 1 and 2).',
    bitsOrValues: '16b Guard: 32b in CDW14 (STS=0) · 32b Guard: up to 80b across CDW2/3/14 · 64b Guard: 48b across CDW3/14',
    specName: 'NVM Express NVM Command Set Specification, Rev 1.3',
    sectionRef: 'Section 5.3.1.4.1 (Fig. 165–167)',
    sourceCitation:
      'NVM Command Set Specification, Rev 1.3, Section 5.3.1.4.1 Fig. 165–167',
    relatedEntityIds: ['nvme-pi-engine', 'nvme-namespace'],
  },
  {
    id: 'gloss-nvme-mset-pil-ses',
    term: 'MSET',
    aliases: ['PIL', 'SES'],
    kind: 'register-field',
    fullName: 'Format NVM Metadata Settings (MSET), PI Location (PIL) & Secure Erase (SES)',
    meaning:
      'Format NVM (Opcode 80h) CDW10 configuration fields: MSET chooses separate DIX buffer (0b) vs contiguous DIF extended LBA (1b), PIL sets PI byte position (0b = trailing metadata), and SES selects None (000b), User Data Erase (001b), or Crypto Erase (010b).',
    bitsOrValues: 'Format NVM CDW10: SES[11:9] · PIL[8] (0b last bytes) · MSET[4] (0b DIX / 1b DIF)',
    specName: 'NVM Express NVM Command Set Specification, Rev 1.3',
    sectionRef: 'Section 4.1 (Fig. 91) & Base 2.4 Section 5.2.11 (Fig. 195)',
    sourceCitation:
      'NVM Command Set Specification, Rev 1.3, Fig. 91 (p. 63); NVMe Base 2.4, Section 5.2.11 Fig. 195',
    relatedEntityIds: ['nvme-namespace', 'nvme-pi-engine'],
  },
  {
    id: 'gloss-nvme-cdw10-mo',
    term: 'CDW10.MO',
    aliases: ['CDW10.MOS'],
    kind: 'register-field',
    fullName: 'I/O Management Operation (MO) & Specific Field (MOS)',
    meaning:
      'Command Dword 10 fields of I/O Management Receive (Opcode 12h) and I/O Management Send (Opcode 1Dh): MO=01h selects RUH Status retrieval (Receive) or manual RUH Rollover Update (Send), while MOS supplies operation-specific parameters such as NPID count.',
    bitsOrValues: 'I/O Mgmt Receive/Send CDW10: MOS[31:16] · MO[7:0] (01h = RUH Status / RUH Update)',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 7.3 (Fig. 651) & Section 7.4 (Fig. 655)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 7.3 Fig. 651 & Section 7.4 Fig. 655',
    relatedEntityIds: ['nvme-fdp-ruh', 'nvme-io-sq'],
  },
  {
    id: 'gloss-nvme-cdw10-nr-ad',
    term: 'CDW10.NR',
    aliases: ['CDW11.AD'],
    kind: 'register-field',
    fullName: 'Dataset Management Number of Ranges (NR) & Deallocate Attribute (AD)',
    meaning:
      'Dataset Management (I/O Opcode 09h) fields specifying how many 16-byte LBA Range descriptors are submitted (CDW10.NR, 0-based up to 256) and setting CDW11.AD=1b to Deallocate (TRIM) those logical blocks.',
    bitsOrValues: 'Dataset Mgmt (09h): CDW10.NR[7:0] (0-based 1..256 ranges) · CDW11.AD[2] (1b = Deallocate)',
    specName: 'NVM Express NVM Command Set Specification, Rev 1.3',
    sectionRef: 'Section 3.3.3',
    sourceCitation:
      'NVM Command Set Specification, Rev 1.3, Section 3.3.3 (Dataset Management Command)',
    relatedEntityIds: ['nvme-zns-kv-extensions', 'nvme-fdp-reclaim-unit', 'ssd-ftl-engine'],
  },
  {
    id: 'gloss-nvme-cdw10-cntlid-rt-sel',
    term: 'CDW10.CNTLID',
    aliases: ['CDW10.RT', 'CDW10.SEL', 'CDW10.QID'],
    kind: 'register-field',
    fullName: 'Admin Command Dword 10 Identifiers (CNTLID / RT / SEL / QID)',
    meaning:
      'Standard Admin SQE CDW10 selector fields: Virtualization Management (1Ch) targets CDW10.CNTLID[31:16] and Resource Type RT[10:8] (VQ/VI); Get Features/NS Mgmt/Attachment use SEL to pick Current/Default/Create/Attach; Queue Create/Delete uses QID[15:0].',
    bitsOrValues: 'Virt Mgmt: CNTLID[31:16], RT[10:8] · GetFeat: SEL[10:8] · Queue Ops: QID[15:0]',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.12 (Fig. 198), Section 5.3.1–5.3.4 (Fig. 572, 582) & Section 5.3.6 (Fig. 587)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Fig. 198 (p. 209), Fig. 572, Fig. 582 & Fig. 587 (p. 530)',
    relatedEntityIds: ['nvme-virt-mgmt-cmd', 'nvme-admin-sq', 'nvme-io-sq'],
  },
  {
    id: 'gloss-nvme-cdw11-pc-qprio',
    term: 'CDW11.PC',
    aliases: ['CDW11.QPRIO', 'CDW11.THR', 'CDW11.TIME'],
    kind: 'register-field',
    fullName: 'Queue Contiguity/Priority & Interrupt Coalescing Parameters',
    meaning:
      'Create I/O SQ/CQ CDW11 sets Physically Contiguous (PC, required 1b if CAP.CQR=1b) and Queue Priority class (QPRIO: Urgent/High/Medium/Low for WRRUPC); Feature 08h CDW11 configures Interrupt Coalescing threshold (THR) and aggregation window (TIME, 100 us units).',
    bitsOrValues: 'Create I/O SQ: PC[0], QPRIO[2:1] · Feature 08h: TIME[15:8] (100 us), THR[7:0] (0-based CQEs)',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.30.2.1 (Fig. 543) & Section 5.3.1–5.3.2',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Fig. 543 (p. 512) & Section 5.3.1–5.3.2',
    relatedEntityIds: ['nvme-io-sq', 'nvme-cmd-arbiter', 'nvme-msix-coalescing'],
  },
  {
    id: 'gloss-nvme-plm-dtwin-ndwin',
    term: 'STSNVMS.PLMW',
    aliases: ['ETYP.DEAT', 'ETYP.MVEAT', 'DTWIN', 'NDWIN', 'PLM'],
    kind: 'register-field',
    fullName: 'Predictable Latency Mode Window & Autonomous Transition Events',
    meaning:
      'Predictable Latency Mode (Features 13h/14h, Log 0Ah) alternates an NVM Set between a Deterministic Window (DTWIN, STSNVMS.PLMW=001b, low bounded latency) and a Non-Deterministic maintenance Window (NDWIN, 010b, GC/refresh); ETYP.DEAT/MVEAT flag autonomous fallback transitions.',
    bitsOrValues: 'Log 0Ah Fig. 227: STSNVMS[00].PLMW[2:0] (001b DTWIN, 010b NDWIN) · ETYP[03:02] DEAT[15], MVEAT[14]',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.13.1.11 (Fig. 227) & Section 8.1.21',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Fig. 227 (p. 239) & Section 8.1.21',
    relatedEntityIds: ['nvme-nvm-set'],
  },
  {
    id: 'gloss-nvme-rlc-rle-rlm',
    term: 'RLC.RLE',
    aliases: ['RLC.RLM'],
    kind: 'register-field',
    fullName: 'Rate Limiting Enable & Mode (Feature 28h)',
    meaning:
      'Configuration fields inside the NVM Command Set Rate Limiting data buffer (Feature 28h, Bytes 1:0) enabling controller I/O bandwidth and IOPS throttling (RLE bit 15) in either Hard Limit (RLM=0h) or Soft Limit (RLM=1h) mode.',
    bitsOrValues: 'Feature 28h Data Buffer (Fig. 107) RLC Bytes[1:0]: RLE[15] (1b=enabled) · RLM[3:0] (0h Hard, 1h Soft)',
    specName: 'NVM Express NVM Command Set Specification, Rev 1.3',
    sectionRef: 'Section 4.1.3.9 (Fig. 107) & Section 5.10',
    sourceCitation:
      'NVM Command Set Specification, Rev 1.3, Section 4.1.3.9 Fig. 107 & Section 5.10',
    relatedEntityIds: ['nvme-zns-kv-extensions', 'nvme-controller'],
  },
  {
    id: 'gloss-nvme-cfila-cs',
    term: 'CFILA.CS',
    kind: 'register-field',
    fullName: 'Command and Feature Lockdown Contents Selected',
    meaning:
      '2-bit selector in Command and Feature Lockdown Log Page 14h (Byte 0 bits 5:4) reporting whether the log lists lockable opcodes/FIDs (00b), opcodes/FIDs currently prohibited on the Admin SQ (01b), or currently prohibited out-of-band via Management Endpoint (10b).',
    bitsOrValues: 'Log 14h Fig. 276 Byte 0 Bits[5:4]: 00b=Prohibitable, 01b=Admin Prohibited, 10b=OOB Prohibited',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.13.1.20 (Fig. 276)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 5.2.13.1.20 Fig. 276 (p. 280)',
    relatedEntityIds: ['nvme-lockdown-sanitize', 'nvme-mi-endpoint'],
  },
  {
    id: 'gloss-nvme-aen-aet-aei-lid',
    term: 'AEN',
    aliases: ['AET', 'AEI', 'LID'],
    kind: 'protocol-concept',
    fullName: 'Asynchronous Event Notification (AET / AEI / LID)',
    meaning:
      'Event completion posted by the controller onto an armed AER (Opcode 0Ch), encoding Asynchronous Event Type (AET[2:0]), Event Information (AEI[15:8]), and the associated Log Page Identifier (LID[23:16]) for the host to inspect.',
    bitsOrValues: 'AER CQE DW0: AET[2:0] (0=Err, 1=SMART, 2=Notice, 7=Vendor) · AEI[15:8] · LID[23:16]',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.2 (Fig. 150–152)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 5.2.2 Fig. 150–152 (pp. 184–185)',
    relatedEntityIds: ['nvme-aer-cdq', 'nvme-admin-cq'],
  },
  {
    id: 'gloss-nvme-wrrupc',
    term: 'WRRUPC',
    kind: 'protocol-concept',
    fullName: 'Weighted Round Robin with Urgent Priority Class',
    meaning:
      'NVMe Submission Queue arbitration policy (CC.AMS=001b) prioritizing Admin and Urgent-class queues strictly ahead of Weighted Round Robin High, Medium, and Low service classes weighted by Feature 01h (HPW/MPW/LPW/AB).',
    bitsOrValues: 'CC.AMS = 001b · Configured via Feature 01h (AB, LPW, MPW, HPW) & Create I/O SQ QPRIO',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 3.1.4 (Fig. 41) & Section 5.2.30.1.1 (Fig. 467)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Fig. 41 (p. 60) & Fig. 467 (p. 458)',
    relatedEntityIds: ['nvme-cmd-arbiter', 'nvme-io-sq'],
  },
  {
    id: 'gloss-nvme-mdts-subnqn-nguid',
    term: 'MDTS',
    aliases: ['SUBNQN', 'NGUID', 'NQN', 'CLR', 'ANA'],
    kind: 'register-field',
    fullName: 'Core Subsystem Identity & Limit Terms (MDTS / SUBNQN / NGUID / CLR / ANA)',
    meaning:
      'Identify Controller MDTS (Byte 77) caps per-command transfer size (2^MDTS * minimum page size); SUBNQN (Bytes 1023:768) uniquely names the subsystem; NGUID identifies a namespace globally; CLR denotes a Controller Level Reset; ANA manages multi-path Asymmetric Namespace Access.',
    bitsOrValues: 'Identify Ctrl Fig. 338: MDTS Byte 77 · SUBNQN Bytes[1023:768] (256 B UTF-8)',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.14.2.1 (Fig. 338) & Section 3.2.5',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 5.2.14.2.1 Fig. 338 (p. 338)',
    relatedEntityIds: ['nvme-subsystem', 'nvme-controller', 'nvme-namespace'],
  },
  {
    id: 'gloss-nvme-nsqa-ncqa',
    term: 'NSQA',
    aliases: ['NCQA', 'NSQR', 'NCQR'],
    kind: 'register-field',
    fullName: 'Number of I/O Submission & Completion Queues Requested/Allocated',
    meaning:
      'Zero-based 16-bit queue counts negotiated via Set Features Number of Queues (FID 07h): host submits requested NSQR/NCQR in CDW11 (max 65,534) and controller returns allocated NSQA/NCQA in CQE DW0 before I/O queue creation.',
    bitsOrValues: 'Feature 07h: CDW11 NCQR[31:16], NSQR[15:0] -> CQE DW0 NCQA[31:16], NSQA[15:0] (0-based)',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.30.1.5 (Fig. 472–473)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 5.2.30.1.5 Fig. 472–473',
    relatedEntityIds: ['nvme-controller', 'nvme-io-sq', 'nvme-io-cq'],
  },
  {
    id: 'gloss-nvme-vq-vi-pool-fields',
    term: 'VQRFA',
    aliases: ['VQPRT', 'VQFRSM', 'VQGRAN', 'VIRFA', 'VIPRT', 'VIFRSM', 'VIGRAN'],
    kind: 'register-field',
    fullName: 'Primary Controller VQ / VI Pool Accounting Fields (CNS 14h)',
    meaning:
      'Fields in Primary Controller Capabilities (Identify CNS 14h, Fig. 360) tracking secondary-assigned counts (VQRFA/VIRFA), permanent primary private floors (VQPRT>=2, VIPRT>=1), per-secondary caps (VQFRSM/VIFRSM), and preferred allocation granularity (VQGRAN/VIGRAN).',
    bitsOrValues: 'CNS 14h Fig. 360: VQ Bytes[39:36..47:46] · VI Bytes[71:68..79:78]',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.14.3.1 (Fig. 360)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 5.2.14.3.1 Fig. 360 (p. 400)',
    relatedEntityIds: ['nvme-primary-controller', 'nvme-flex-resources-vqvi'],
  },

  // =========================================================================
  // 9. STANDARD NVME LOG PAGES, FEATURES, OPCODES & IDENTIFY CNS
  // =========================================================================
  {
    id: 'gloss-nvme-log-01h',
    term: 'Log 01h',
    aliases: ['Log Page 01h'],
    kind: 'command-log',
    fullName: 'Error Information Log Page (LID 01h)',
    meaning:
      'Controller-scoped array of 64-byte error records (up to ELPE+1 entries) logging extended command failure context including Error Count, SQID, CID, Status Field, Parameter Error Location, LBA, and NSID.',
    bitsOrValues: 'LID 01h · Scope: Controller · 64 B entries (max ELPE + 1)',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.13.1.2 (Fig. 209, 212)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Fig. 209 (p. 215) & Fig. 212 (p. 218)',
    relatedEntityIds: ['nvme-controller', 'nvme-admin-sq'],
  },
  {
    id: 'gloss-nvme-log-02h',
    term: 'Log 02h',
    aliases: ['Log Page 02h'],
    kind: 'command-log',
    fullName: 'SMART / Health Information Log Page (LID 02h)',
    meaning:
      'Mandatory 512-byte NVMe health telemetry log reporting Critical Warning flags, Composite Temperature, Available Spare and Threshold, Percentage Used, Data Units Read/Written, Host Commands, Power Cycles, Unsafe Shutdowns, and Media Errors.',
    bitsOrValues: 'LID 02h · 512 B · Scope: Controller (NSID=0h/FFFFFFFFh) or Namespace (if LPA.SMARTS=1b)',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.13.1.3 (Fig. 209, 213)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Fig. 209 (p. 215) & Fig. 213 (p. 220)',
    relatedEntityIds: ['ocp-smart-extended-c0', 'nvme-controller', 'nvme-mi-endpoint'],
  },
  {
    id: 'gloss-nvme-log-04h',
    term: 'Log 04h',
    aliases: ['Log Page 04h'],
    kind: 'command-log',
    fullName: 'Changed Attached Namespace List Log Page (LID 04h)',
    meaning:
      'Controller-scoped log returning up to 1,024 Namespace IDs whose attributes or attachment state changed since the last log read, paired with the Namespace Attribute Changed Asynchronous Event.',
    bitsOrValues: 'LID 04h · Scope: Controller · 4 KiB Namespace List (up to 1,024 NSIDs)',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.13.1.5 (Fig. 209) & Section 4.6.2 (Fig. 140)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 5.2.13.1.5 & Fig. 209 (p. 215)',
    relatedEntityIds: ['nvme-namespace', 'nvme-aer-cdq'],
  },
  {
    id: 'gloss-nvme-log-07h',
    term: 'Log 07h',
    aliases: ['Log Page 07h'],
    kind: 'command-log',
    fullName: 'Telemetry Host-Initiated Log Page (LID 07h)',
    meaning:
      'Host-triggered debug snapshot log (512B header + 512B Data Blocks across Data Areas 1–3, plus DA4 when LPA.DA4S=1b); setting CDW10.CTHID=1b captures a fresh snapshot bounded by MCDA.',
    bitsOrValues: 'LID 07h · CDW10: MCDA[11:9], CTHID[8] · Header THDA1LB..THDA4LB (Bytes 08–19)',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.13.1.8 (Fig. 220–222)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 5.2.13.1.8 Fig. 220 (p. 231), Fig. 221 (p. 233) & Fig. 222 (p. 234)',
    relatedEntityIds: ['ocp-telemetry-engine', 'nvme-controller'],
  },
  {
    id: 'gloss-nvme-log-0ah',
    term: 'Log 0Ah',
    aliases: ['Log Page 0Ah'],
    kind: 'command-log',
    fullName: 'Predictable Latency Per NVM Set Log Page (LID 0Ah)',
    meaning:
      '512-byte NVM-Set-scoped status log reporting current Predictable Latency Mode window (STSNVMS.PLMW: DTWIN vs NDWIN), autonomous transition events (ETYP.DEAT/MVEAT), and monotonically decreasing remaining read/write/time estimates.',
    bitsOrValues: 'LID 0Ah · 512 B · Scope: Domain / NVM subsystem · STSNVMS[00], ETYP[03:02]',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.13.1.11 (Fig. 209, 227)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Fig. 209 (p. 215) & Fig. 227 (p. 239)',
    relatedEntityIds: ['nvme-nvm-set'],
  },
  {
    id: 'gloss-nvme-log-0fh',
    term: 'Log 0Fh',
    aliases: ['Log Page 0Fh'],
    kind: 'command-log',
    fullName: 'Endurance Group Event Aggregate Log Page (LID 0Fh)',
    meaning:
      'Aggregate directory listing every 16-bit Endurance Group Identifier (ENDGID) that has experienced an enabled Endurance Group event (Feature 18h), allowing hosts to inspect only affected Log 09h entries.',
    bitsOrValues: 'LID 0Fh · Bytes[07:00] NUMENT + ordered 2-byte ENDGID entries (Fig. 261)',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.13.1.15 (Fig. 209, 261)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Fig. 209 (p. 215) & Fig. 261 (p. 269)',
    relatedEntityIds: ['nvme-endurance-group', 'nvme-aer-cdq'],
  },
  {
    id: 'gloss-nvme-log-14h',
    term: 'Log 14h',
    aliases: ['Log Page 14h'],
    kind: 'command-log',
    fullName: 'Command and Feature Lockdown Log Page (LID 14h)',
    meaning:
      'Security audit log reporting which Admin opcodes, Feature IDs, and Set Features attributes can be locked or are currently prohibited over Admin SQ or OOB Management Endpoint via the Lockdown command (Opcode 24h).',
    bitsOrValues: 'LID 14h · 512 B standard / Enhanced format · CFILA.CS[5:4] selects list',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.13.1.20 (Fig. 209, 276–277)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Fig. 209 (p. 215) & Fig. 276–277 (p. 280)',
    relatedEntityIds: ['nvme-lockdown-sanitize', 'nvme-mi-endpoint'],
  },
  {
    id: 'gloss-nvme-log-80h',
    term: 'Log 80h',
    aliases: ['Log Page 80h'],
    kind: 'command-log',
    fullName: 'Reservation Notification Log Page (LID 80h)',
    meaning:
      '64-byte FIFO event log dequeuing the oldest unmasked namespace Reservation Notification (Registration Preempted 1h, Reservation Released 2h, or Reservation Preempted 3h) along with Log Page Count (LPC) and NSID.',
    bitsOrValues: 'LID 80h · 64 B · LPC[07:00], RNLPT[08] (1h–3h), NALP[09], NSID[15:12]',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.13.1.37 (Fig. 209, 311)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Fig. 209 (p. 215) & Fig. 311 (p. 311)',
    relatedEntityIds: ['nvme-reservation-engine', 'nvme-namespace'],
  },
  {
    id: 'gloss-nvme-log-81h',
    term: 'Log 81h',
    aliases: ['Log Page 81h'],
    kind: 'command-log',
    fullName: 'Sanitize Status Log Page (LID 81h)',
    meaning:
      '512-byte progress and audit log tracking Sanitize Progress (SPROG), Sanitize Status (SSTAT.SOS), Sanitize State (SSI.SANS), and estimated completion times for Overwrite, Block Erase, and Crypto Erase.',
    bitsOrValues: 'LID 81h · 512 B · SPROG[01:00], SSTAT[03:02], SSI[36] (Fig. 312)',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.13.1.38 (Fig. 209, 312)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Fig. 209 (p. 215) & Fig. 312 (p. 312)',
    relatedEntityIds: ['nvme-lockdown-sanitize', 'nvme-mi-endpoint'],
  },
  {
    id: 'gloss-nvme-log-bfh',
    term: 'Log BFh',
    aliases: ['Log Page BFh'],
    kind: 'command-log',
    fullName: 'Changed Zone List Log Page (LID BFh)',
    meaning:
      'Zoned Namespaces (CSI 02h) log page listing up to 511 Zone Starting LBAs whose zone state or attributes transitioned unexpectedly (such as entering Read-Only or Offline), referenced by NVMe Base 2.4 and defined in the ZNS Command Set spec.',
    bitsOrValues: 'LID BFh · Scope: Namespace (CSI 02h ZNS) · Triggered with Zone Descriptor Changed Notice',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Fig. 31 & Section 5.2.13 (Fig. 209)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Fig. 31 & Fig. 209 (p. 215)',
    relatedEntityIds: ['nvme-zns-kv-extensions', 'nvme-namespace'],
  },
  {
    id: 'gloss-nvme-feature-01h',
    term: 'Feature 01h',
    aliases: ['FID 01h'],
    kind: 'command-log',
    fullName: 'Arbitration Feature (FID 01h)',
    meaning:
      'Controller-scoped Admin Feature configuring the Arbitration Burst cap (AB = 2^n commands, 111b unlimited) and WRRUPC Low, Medium, and High Priority Weights (LPW/MPW/HPW, 0-based).',
    bitsOrValues: 'FID 01h · CDW11: HPW[31:24], MPW[23:16], LPW[15:8], AB[2:0] (Fig. 467)',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.30.1.1 (Fig. 466–467)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Fig. 466 (p. 455) & Fig. 467 (p. 458)',
    relatedEntityIds: ['nvme-cmd-arbiter', 'nvme-controller'],
  },
  {
    id: 'gloss-nvme-feature-07h',
    term: 'Feature 07h',
    aliases: ['FID 07h'],
    kind: 'command-log',
    fullName: 'Number of Queues Feature (FID 07h)',
    meaning:
      'Mandatory controller initialization Feature where the host requests I/O SQ/CQ counts (CDW11 NSQR/NCQR, 0-based) and receives controller-allocated queue counts (CQE DW0 NSQA/NCQA) before sizing MSI-X vectors and creating I/O queues.',
    bitsOrValues: 'FID 07h · CDW11 NCQR[31:16], NSQR[15:0] · CQE DW0 NCQA[31:16], NSQA[15:0]',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.30.1.5 (Fig. 466, 472–473)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Fig. 466 (p. 455) & Section 5.2.30.1.5 Fig. 472–473',
    relatedEntityIds: ['nvme-controller', 'nvme-io-sq', 'nvme-io-cq'],
  },
  {
    id: 'gloss-nvme-feature-08h',
    term: 'Feature 08h',
    aliases: ['FID 08h'],
    kind: 'command-log',
    fullName: 'Interrupt Coalescing Feature (FID 08h)',
    meaning:
      'Controller Feature moderating PCIe MSI-X interrupt rates by deferring completion interrupts until either THR+1 CQEs accumulate on an interrupt vector or TIME * 100 us elapses.',
    bitsOrValues: 'FID 08h · CDW11: TIME[15:8] (100 us units), THR[7:0] (0-based CQEs)',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.30.2.1 (Fig. 543)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 5.2.30.2.1 Fig. 543 (p. 512)',
    relatedEntityIds: ['nvme-msix-coalescing', 'nvme-io-cq', 'pcie-msix-table'],
  },
  {
    id: 'gloss-nvme-feature-09h',
    term: 'Feature 09h',
    aliases: ['FID 09h'],
    kind: 'command-log',
    fullName: 'Interrupt Vector Configuration Feature (FID 09h)',
    meaning:
      'Per-vector Admin Feature allowing the host to selectively enable (CD=0b) or disable (CD=1b) Interrupt Coalescing on a specific MSI-X Interrupt Vector (IV), keeping Admin CQ Vector 0 or latency-critical queues uncoalesced.',
    bitsOrValues: 'FID 09h · CDW11: CD[16] (1b=disable coalescing) · IV[15:0] (vector number)',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.30.2.2 (Fig. 544)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 5.2.30.2.2 Fig. 544 (p. 512)',
    relatedEntityIds: ['nvme-msix-coalescing', 'pcie-msix-table'],
  },
  {
    id: 'gloss-nvme-feature-0bh',
    term: 'Feature 0Bh',
    aliases: ['FID 0Bh'],
    kind: 'command-log',
    fullName: 'Asynchronous Event Configuration Feature (FID 0Bh)',
    meaning:
      'Controller-scoped bitmask Feature controlling which Asynchronous Event Notifications (SMART warnings, Namespace Attribute Changes, Firmware Activation, Telemetry, ANA, Endurance Group Aggregate, Zone/Rate-Limit notices) may fire armed AER commands.',
    bitsOrValues: 'FID 0Bh · CDW11: SHCW[7:0], NAN[8], FAN[9], TLN[10], ANACN[11], EGEALCN[14], ZDCN[27]',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.30.1.6 (Fig. 466, 474) & NVM 1.3 Section 4.1.3.5 (Fig. 99)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Fig. 466 (p. 455) & Fig. 474; NVM Command Set 1.3, Fig. 99',
    relatedEntityIds: ['nvme-aer-cdq', 'nvme-controller'],
  },
  {
    id: 'gloss-nvme-feature-12h',
    term: 'Feature 12h',
    aliases: ['FID 12h', 'RRL'],
    kind: 'command-log',
    fullName: 'Read Recovery Level Config (FID 12h / RRL)',
    meaning:
      'Persistent NVM Set / subsystem Feature capping how deeply the SSD escalates NAND read-retry, soft-decision LDPC, and XOR recovery (Levels 0–15: 0=Max Recovery, 4=Mandatory Default, 15=Fast Fail) to bound read tail latency.',
    bitsOrValues: 'FID 12h · CDW11.NVMSETID[15:0] · RRL 0..15 (0=Max, 4=Default, 15=Fast Fail)',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.30.1.12 (Fig. 484–485) & Section 8.1.23 (Fig. 755)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Fig. 466 (p. 455), Section 5.2.30.1.12 & Section 8.1.23 Fig. 755',
    relatedEntityIds: ['ssd-ecc-ldpc-engine', 'ssd-embedded-cores', 'nvme-nvm-set'],
  },
  {
    id: 'gloss-nvme-feature-13h-14h',
    term: 'Feature 13h',
    aliases: ['FID 13h', 'Feature 14h', 'FID 14h'],
    kind: 'command-log',
    fullName: 'Predictable Latency Mode Config (13h) & Window (14h)',
    meaning:
      'NVM Set Features governing Predictable Latency Mode: FID 13h enables PLM (LPE) and sets Deterministic Window thresholds (DTRT/DTWT/DTTT), while FID 14h switches the active window between DTWIN (001b) and NDWIN (010b).',
    bitsOrValues: 'FID 13h: CDW12.LPE[0], Data(Fig. 488) · FID 14h: CDW12.WSEL[2:0] (001b DTWIN, 010b NDWIN)',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.30.1.13–5.2.30.1.14 (Fig. 486–490)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Fig. 486–488 (p. 472) & Fig. 489–490 (p. 473)',
    relatedEntityIds: ['nvme-nvm-set'],
  },
  {
    id: 'gloss-nvme-feature-16h',
    term: 'Feature 16h',
    aliases: ['FID 16h', 'LBAFEE'],
    kind: 'command-log',
    fullName: 'Host Behavior Support Feature (FID 16h)',
    meaning:
      '512-byte controller Feature letting the host opt into newer NVMe capabilities including Advanced Command Retry (ACRE), Extended Telemetry Data Area 4 (ETDAS), and Extended LBA Formats / 32b-64b Guard PI (LBAFEE=1h).',
    bitsOrValues: 'FID 16h Data Structure (Fig. 491): Byte 0 ACRE · Byte 1 ETDAS · Byte 2 LBAFEE · Byte 3 HDISNS',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.30.1.15 (Fig. 491) & NVM 1.3 Section 4.1.3.7',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 5.2.30.1.15 Fig. 491 (p. 474); NVM Command Set 1.3, Section 4.1.3.7',
    relatedEntityIds: ['nvme-pi-engine', 'ocp-telemetry-engine', 'nvme-controller'],
  },
  {
    id: 'gloss-nvme-feature-17h',
    term: 'Feature 17h',
    aliases: ['FID 17h'],
    kind: 'command-log',
    fullName: 'Sanitize Config Feature (FID 17h)',
    meaning:
      'Persistent NVM-subsystem Feature configuring No-Deallocate Response Mode (CDW11.NODRM bit 0) when a Sanitize command sets No-Deallocate After Sanitize while No-Deallocate Inhibited is active.',
    bitsOrValues: 'FID 17h · CDW11 Bit 0: NODRM (No-Deallocate Response Mode)',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.30.1.16 (Fig. 492)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 5.2.30.1.16 Fig. 492 (p. 475)',
    relatedEntityIds: ['nvme-lockdown-sanitize'],
  },
  {
    id: 'gloss-nvme-feature-18h',
    term: 'Feature 18h',
    aliases: ['FID 18h'],
    kind: 'command-log',
    fullName: 'Endurance Group Event Configuration Feature (FID 18h)',
    meaning:
      'Endurance-Group-scoped Feature selecting which Critical Warning conditions add the Endurance Group ID to the Endurance Group Event Aggregate Log (Log 0Fh) and emit an Asynchronous Event.',
    bitsOrValues: 'FID 18h · Scope: Endurance Group (CDW11.ENDGID) · Feeds Log 0Fh',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.30.1.17 (Fig. 493)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 5.2.30.1.17 Fig. 493 (p. 476)',
    relatedEntityIds: ['nvme-endurance-group', 'nvme-aer-cdq'],
  },
  {
    id: 'gloss-nvme-feature-19h',
    term: 'Feature 19h',
    aliases: ['FID 19h'],
    kind: 'command-log',
    fullName: 'I/O Command Set Profile Feature (FID 19h)',
    meaning:
      'Persistent controller Feature selecting an I/O Command Set Combination Index from Identify CNS 1Ch so the controller activates a supported mix of NVM, KV, and ZNS command sets when CC.CSS=110b.',
    bitsOrValues: 'FID 19h · CDW11 = I/O Command Set Combination Index into Identify CNS 1Ch',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.30.1.18 (Fig. 494–495)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 5.2.30.1.18 Fig. 494–495 (p. 477)',
    relatedEntityIds: ['nvme-zns-kv-extensions', 'nvme-storage-hierarchy'],
  },
  {
    id: 'gloss-nvme-feature-20h',
    term: 'Feature 20h',
    aliases: ['FID 20h'],
    kind: 'command-log',
    fullName: 'Key Value Configuration Feature (FID 20h)',
    meaning:
      'Key Value Command Set (CSI=01h) Feature identifier reserved in NVMe Base 2.4 Figure 466 and defined by the NVMe Key Value Command Set Specification to configure KV namespace parameters.',
    bitsOrValues: 'FID 20h · CSI = 01h (Key Value Command Set)',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.30 (Fig. 32 & Fig. 466)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Fig. 32 & Fig. 466 (p. 455)',
    relatedEntityIds: ['nvme-zns-kv-extensions'],
  },
  {
    id: 'gloss-nvme-feature-21h',
    term: 'Feature 21h',
    aliases: ['FID 21h'],
    kind: 'command-log',
    fullName: 'Controller Data Queue Feature (FID 21h)',
    meaning:
      'Per-CDQ Admin Feature allowing the host to update its consumed Head Pointer (CDW12.HP) and arm/set the Tail Pointer Trigger (CDW11.ETPT, CDW13.TPT) for a Controller Data Queue identified by CDW11.CDQID.',
    bitsOrValues: 'FID 21h · CDW11: ETPT[31], CDQID[15:0] · CDW12: HP[31:0] · CDW13: TPT[31:0]',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.30.1.24 (Fig. 508–511)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 5.2.30.1.24 Fig. 508–510 (p. 482) & Fig. 511 (p. 483)',
    relatedEntityIds: ['nvme-aer-cdq'],
  },
  {
    id: 'gloss-nvme-feature-28h',
    term: 'Feature 28h',
    aliases: ['FID 28h'],
    kind: 'command-log',
    fullName: 'Rate Limiting Feature (FID 28h)',
    meaning:
      'NVM Command Set Feature configuring per-controller Hard or Soft Bandwidth (TBWV/WBWV) and IOPS (TIOPS/WIOPS) ceilings via a 1,024-byte data buffer to enforce multi-tenant QoS isolation.',
    bitsOrValues: 'FID 28h · CDW11: TGT[23:16], TID[15:0] · Buffer RLC(RLE/RLM), TBWV, WBWV, TIOPS, WIOPS',
    specName: 'NVM Express NVM Command Set Specification, Rev 1.3',
    sectionRef: 'Section 4.1.3.9 (Fig. 106–107) & Section 5.10',
    sourceCitation:
      'NVM Command Set Specification, Rev 1.3, Section 4.1.3.9 Fig. 106–107 & Section 5.10; NVMe Base 2.4 Fig. 466 (p. 455)',
    relatedEntityIds: ['nvme-zns-kv-extensions', 'nvme-controller'],
  },
  {
    id: 'gloss-nvme-feature-82h-83h',
    term: 'Feature 82h',
    aliases: ['FID 82h', 'Feature 83h', 'FID 83h'],
    kind: 'command-log',
    fullName: 'Reservation Notification Mask (82h) & Persistence (83h)',
    meaning:
      'Namespace-scoped Reservation Features: FID 82h selectively masks Registration Preempted (REGPRE), Reservation Released (RESREL), and Reservation Preempted (RESPRE) log notifications, while FID 83h configures Persist Through Power Loss (PTPL).',
    bitsOrValues: 'FID 82h CDW11: RESPRE[3], RESREL[2], REGPRE[1] · FID 83h CDW11: PTPL[0]',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.30.1.36–5.2.30.1.37 (Fig. 539–540)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Fig. 539 (p. 508) & Fig. 540 (p. 509)',
    relatedEntityIds: ['nvme-reservation-engine', 'nvme-namespace'],
  },
  {
    id: 'gloss-nvme-feature-84h',
    term: 'Feature 84h',
    aliases: ['FID 84h'],
    kind: 'command-log',
    fullName: 'Namespace Write Protection Config Feature (FID 84h)',
    meaning:
      'Namespace-scoped Feature transitioning a namespace between No Write Protect (000b), Write Protect (001b), Write Protect Until Power Cycle (010b), and Permanent Write Protect (011b) to prevent accidental overwrites or formats.',
    bitsOrValues: 'FID 84h · CDW11.WPS[2:0]: 000b=None, 001b=WP, 010b=WP Until Power Cycle, 011b=Permanent WP',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.30.1.38 (Fig. 541) & Section 8.1.18',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 5.2.30.1.38 Fig. 541 (p. 509) & Section 8.1.18',
    relatedEntityIds: ['nvme-namespace'],
  },
  {
    id: 'gloss-nvme-feature-85h',
    term: 'Feature 85h',
    aliases: ['FID 85h'],
    kind: 'command-log',
    fullName: 'Boot Partition Write Protection Config Feature (FID 85h)',
    meaning:
      'Controller-scoped Feature setting independent write-protection states for Boot Partition 0 (BP0WPS) and Boot Partition 1 (BP1WPS), including Write Locked, Locked Until Power Cycle, and RPMB-authenticated unlock.',
    bitsOrValues: 'FID 85h · CDW11: BP1WPS[5:3], BP0WPS[2:0] (default Write Locked; 100b RPMB controlled)',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.30.1.39 (Fig. 542) & Section 8.1.3.3 (Fig. 680–681)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Fig. 542 (p. 510) & Fig. 680–681 (pp. 585–586)',
    relatedEntityIds: ['nvme-boot-partition'],
  },
  {
    id: 'gloss-nvme-opcode-00h',
    term: 'Opcode 00h',
    aliases: ['OPC 00h'],
    kind: 'command-log',
    fullName: 'Delete I/O SQ (Admin 00h) / NVM Flush (I/O 00h)',
    meaning:
      'In the Admin Command Set, Opcode 00h deletes an I/O Submission Queue (CDW10.QID, never 0h) before its paired CQ is deleted. In the NVM I/O Command Set, Opcode 00h is Flush, committing all volatile write data/metadata for the namespace to non-volatile media.',
    bitsOrValues: 'Admin 00h (Delete I/O SQ: CDW10.QID[15:0]) · I/O 00h (Flush: NSID or FFFFFFFFh)',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.3.4 (Fig. 143, 582) & Section 7.2 (Fig. 645)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Fig. 143 (p. 176), Section 5.3.4 Fig. 582 & Section 7.2 Fig. 645',
    relatedEntityIds: ['nvme-io-sq', 'nvme-admin-sq', 'ssd-dram-write-buffer'],
  },
  {
    id: 'gloss-nvme-opcode-04h',
    term: 'Opcode 04h',
    aliases: ['OPC 04h'],
    kind: 'command-log',
    fullName: 'Delete I/O CQ (Admin 04h) / Write Uncorrectable (I/O 04h)',
    meaning:
      'In the Admin Command Set, Opcode 04h deletes an I/O Completion Queue after all associated SQs are deleted. In the NVM I/O Command Set, Opcode 04h marks specified logical blocks as invalid so subsequent reads return Unrecovered Read Error.',
    bitsOrValues: 'Admin 04h (Delete I/O CQ: CDW10.QID[15:0]) · NVM I/O 04h (Write Uncorrectable: SLBA, NLB)',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.3.3 (Fig. 143) & NVM Cmd Set 1.3 Section 3.3.7 (Fig. 22, 77–79)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Fig. 143 (p. 176) & Section 5.3.3; NVM Command Set 1.3, Section 3.3.7',
    relatedEntityIds: ['nvme-io-cq', 'nvme-admin-sq', 'ssd-ftl-engine'],
  },
  {
    id: 'gloss-nvme-opcode-05h',
    term: 'Opcode 05h',
    aliases: ['OPC 05h'],
    kind: 'command-log',
    fullName: 'Create I/O CQ (Admin 05h) / NVM Compare (I/O 05h)',
    meaning:
      'In the Admin Command Set, Opcode 05h creates an I/O Completion Queue (QID, QSIZE, PRP1, PC, IEN, IV) prior to creating SQs. In the NVM I/O Command Set, Opcode 05h compares host buffer data (and PI on both legs) against NVM blocks, failing with Compare Failure (85h) on mismatch.',
    bitsOrValues: 'Admin 05h (Create I/O CQ: CDW10 QSIZE/QID, CDW11 IV/IEN/PC) · NVM I/O 05h (Compare)',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.3.1 (Fig. 143, 571–572) & NVM Cmd Set 1.3 Section 3.3.1 (Fig. 22)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Fig. 143 (p. 176) & Section 5.3.1; NVM Command Set 1.3, Section 3.3.1',
    relatedEntityIds: ['nvme-io-cq', 'nvme-pi-engine', 'nvme-admin-sq'],
  },
  {
    id: 'gloss-nvme-opcode-0ah',
    term: 'Opcode 0Ah',
    aliases: ['OPC 0Ah'],
    kind: 'command-log',
    fullName: 'Get Features Admin Command (Opcode 0Ah)',
    meaning:
      'Mandatory Admin command retrieving Current (SEL=000b), Default (001b), Saved (010b), or Supported Capabilities (011b) attributes of a specified Feature Identifier (CDW10.FID).',
    bitsOrValues: 'Admin Opcode 0Ah · CDW10: SEL[10:8], FID[7:0] · CDW14: UIDX[6:0]',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.12 (Fig. 143, 197–199)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Fig. 143 (p. 176) & Section 5.2.12 Fig. 197–199 (p. 209)',
    relatedEntityIds: ['nvme-admin-sq', 'nvme-controller'],
  },
  {
    id: 'gloss-nvme-opcode-10h-11h',
    term: 'Opcode 10h',
    aliases: ['OPC 10h', 'Opcode 11h', 'OPC 11h'],
    kind: 'command-log',
    fullName: 'Firmware Commit (10h) & Firmware Image Download (11h)',
    meaning:
      'Firmware update Admin command pair: Opcode 11h streams image chunks (NUMD/OFST in dwords) into controller staging memory, and Opcode 10h verifies and commits the image to Firmware Slot FS (1–7) or Boot Partition BPID under Commit Action CA.',
    bitsOrValues: 'Admin 11h: CDW10 NUMD, CDW11 OFST · Admin 10h: CDW10 BPID[31], CA[5:3], FS[2:0]',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.9 (Fig. 187–189) & Section 5.2.10 (Fig. 190–192)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 5.2.9 (pp. 202–204) & Section 5.2.10 (p. 205)',
    relatedEntityIds: ['ocp-firmware-boot-slot', 'ssd-nor-spi-boot', 'nvme-boot-partition'],
  },
  {
    id: 'gloss-nvme-opcode-12h-1dh',
    term: 'Opcode 12h',
    aliases: ['OPC 12h', 'Opcode 1Dh', 'OPC 1Dh', 'Opcode 1Eh'],
    kind: 'command-log',
    fullName: 'I/O Management Receive (12h) & Send (1Dh) / NVMe-MI In-Band (1Dh/1Eh)',
    meaning:
      'In I/O queues, Opcode 12h (I/O Management Receive, MO=01h) queries FDP RUH Status Descriptors (RUAMW/EARUTR) and Opcode 1Dh (I/O Management Send, MO=01h) triggers manual RUH rollover. In the Admin queue, Opcodes 1Dh/1Eh are NVMe-MI Send and Receive for in-band MI tunneling.',
    bitsOrValues: 'I/O 12h/1Dh: CDW10 MO[7:0], MOS[31:16] · Admin 1Dh/1Eh: NVMe-MI Send/Receive',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 7.3 (Fig. 651), Section 7.4 (Fig. 655) & NVMe-MI 2.2 Section 3.3',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 7.3–7.4 & Fig. 143 (p. 176); NVMe-MI Rev 2.2, Section 3.3',
    relatedEntityIds: ['nvme-fdp-ruh', 'nvme-io-sq', 'nvme-mi-endpoint'],
  },
  {
    id: 'gloss-nvme-opcode-15h',
    term: 'Opcode 15h',
    aliases: ['OPC 15h'],
    kind: 'command-log',
    fullName: 'Namespace Attachment Admin Command (Opcode 15h)',
    meaning:
      'Admin command attaching (SEL=0h) or detaching (SEL=1h) a created namespace NSID to/from a 4 KiB Controller List of CNTLIDs (enabling private or multi-controller shared namespace visibility).',
    bitsOrValues: 'Admin Opcode 15h · NSID target · DPTR 4 KiB Controller List · CDW10.SEL (0h Attach, 1h Detach)',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.24 (Fig. 143)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Fig. 143 (p. 176) & Section 5.2.24',
    relatedEntityIds: ['nvme-namespace', 'nvme-primary-controller', 'nvme-secondary-controller'],
  },
  {
    id: 'gloss-nvme-opcode-1ah',
    term: 'Opcode 1Ah',
    aliases: ['OPC 1Ah'],
    kind: 'command-log',
    fullName: 'Directive Receive Admin Command (Opcode 1Ah)',
    meaning:
      'Admin command retrieving Directive capability bitmaps, Streams parameters (SWS/SGS), or Data Placement configuration data identified by CDW11.DTYPE, CDW11.DOPER, and CDW11.DSPEC.',
    bitsOrValues: 'Admin Opcode 1Ah (DTD 10b Ctrl->Host) · CDW10 NUMD · CDW11 DSPEC/DTYPE/DOPER',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.7 (Fig. 143, 182–183)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Fig. 143 (p. 176) & Section 5.2.7 Fig. 182–183 (p. 201)',
    relatedEntityIds: ['nvme-zns-kv-extensions', 'nvme-fdp-subsystem'],
  },
  {
    id: 'gloss-nvme-opcode-20h',
    term: 'Opcode 20h',
    aliases: ['OPC 20h'],
    kind: 'command-log',
    fullName: 'Capacity Management Admin Command (Opcode 20h)',
    meaning:
      'Admin command dynamically partitioning NVM Domain capacity via CDW10.OPER: Select Capacity Configuration (0h), Create/Delete Endurance Group (1h/2h), Create/Delete NVM Set (3h/4h), or Restore Default Configuration (5h).',
    bitsOrValues: 'Admin Opcode 20h · CDW10: ELID[31:16], OPER[3:0] (0h–5h)',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.3 (Fig. 143, 162)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Fig. 143 (p. 176) & Section 5.2.3 Fig. 162 (p. 191)',
    relatedEntityIds: ['nvme-domain', 'nvme-endurance-group', 'nvme-nvm-set'],
  },
  {
    id: 'gloss-nvme-opcode-24h',
    term: 'Opcode 24h',
    aliases: ['OPC 24h'],
    kind: 'command-log',
    fullName: 'Lockdown Admin Command (Opcode 24h)',
    meaning:
      'Security Admin command prohibiting or allowing execution of specified Admin opcodes, Set Features FIDs, or Security Protocol operations across Admin SQ and/or OOB Management Endpoints (audited in Log 14h).',
    bitsOrValues: 'Admin Opcode 24h · CDW10: CSEL[19:16], OFI[15:8], IFC[6:5], PRHBT[4], SCP[3:0]',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.16 (Fig. 143, 365–366)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Fig. 143 (p. 176) & Section 5.2.16 Fig. 365–366',
    relatedEntityIds: ['nvme-lockdown-sanitize', 'nvme-mi-endpoint'],
  },
  {
    id: 'gloss-nvme-opcode-81h-82h',
    term: 'Opcode 81h',
    aliases: ['OPC 81h', 'Opcode 82h', 'OPC 82h'],
    kind: 'command-log',
    fullName: 'Security Send (81h) & Security Receive (82h)',
    meaning:
      'Mandatory SED/attestation Admin commands tunneling TCG Opal ComPackets (SECP=01h/02h), SPDM/CMA messages, and Supported Security Protocol discovery (SECP=00h) between host/BMC and controller security providers.',
    bitsOrValues: 'Admin 81h (Host->Ctrl) / 82h (Ctrl->Host) · CDW10 SECP/SPSP · CDW11 AL/TL',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.27 (Fig. 456–458) & Section 5.2.29 (Fig. 460–462)',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Fig. 456–458 (pp. 452–453) & Fig. 460–462 (pp. 453–454)',
    relatedEntityIds: ['tcg-session-manager', 'tcg-admin-sp', 'tcg-locking-sp'],
  },
  {
    id: 'gloss-nvme-cns-00h',
    term: 'CNS 00h',
    aliases: ['CNS 08h'],
    kind: 'command-log',
    fullName: 'Identify Namespace Data Structure (CNS 00h / 08h)',
    meaning:
      '4 KiB Identify data structure for a target NSID reporting NSZE, NCAP, NUSE, FLBAS, MC, DPC, DPS, DLFEAT, ENDGID, NVMSETID, and supported LBA Formats (CNS 00h NVM-specific; CNS 08h I/O Command Set independent).',
    bitsOrValues: 'Identify (06h) CDW10.CNS = 00h (NVM CS, Fig. 123) or 08h (CSI-Independent, Fig. 346)',
    specName: 'NVM Express NVM Command Set Specification, Rev 1.3',
    sectionRef: 'Section 4.1.5.1 (Fig. 123) & Base 2.4 Section 5.2.14.2.8 (Fig. 346)',
    sourceCitation:
      'NVM Command Set Specification, Rev 1.3, Section 4.1.5.1 Fig. 123; NVMe Base 2.4, Section 5.2.14.2.8 Fig. 346',
    relatedEntityIds: ['nvme-namespace'],
  },
  {
    id: 'gloss-nvme-cns-02h-07h',
    term: 'CNS 02h',
    aliases: ['CNS 07h', 'CNS 03h'],
    kind: 'command-log',
    fullName: 'Active Namespace ID List (CNS 02h/07h) & NS Descriptors (CNS 03h)',
    meaning:
      'Identify CNS 02h (and CSI-filtered CNS 07h) enumerates active attached NSIDs greater than SQE.NSID, while CNS 03h returns persistent Namespace Identification Descriptors (EUI-64, NGUID, UUID, and CSI) for a given NSID.',
    bitsOrValues: 'CNS 02h/07h: up to 1,024 active NSIDs · CNS 03h: Fig. 342 descriptors (NGUID/UUID/CSI)',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.14.2.2–5.2.14.2.3 (Fig. 342) & Section 5.2.14.2.7',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Section 5.2.14.2.2–5.2.14.2.3 Fig. 342 (p. 386) & Section 5.2.14.2.7',
    relatedEntityIds: ['nvme-namespace', 'nvme-controller'],
  },
  {
    id: 'gloss-nvme-cns-04h-18h-19h',
    term: 'CNS 04h',
    aliases: ['CNS 18h', 'CNS 19h', 'CNS 1Ch'],
    kind: 'command-log',
    fullName: 'Storage Topology & Command Set Identify Lists (CNS 04h / 18h / 19h / 1Ch)',
    meaning:
      'Identify structures mapping the NVMe storage hierarchy: CNS 04h lists up to 31 NVM Sets (NSETID/ENDGID/OWS), CNS 18h lists Domains (DID/TDC/UDC/MEGDC), CNS 19h lists up to 2,047 Endurance Groups, and CNS 1Ch returns supported I/O Command Set Vector combinations.',
    bitsOrValues: 'CNS 04h (Fig. 344–345) · CNS 18h (Fig. 351) · CNS 19h (Fig. 353) · CNS 1Ch (Fig. 354–355)',
    specName: 'NVM Express Base Specification, Rev 2.4',
    sectionRef: 'Section 5.2.14.2.4, 5.2.14.2.15–5.2.14.2.16 & 5.2.14.2.19',
    sourceCitation:
      'NVM Express Base Specification, Rev 2.4, Fig. 343–345 (pp. 386–387), Section 5.2.14.2.15–16 & 5.2.14.2.19',
    relatedEntityIds: ['nvme-storage-hierarchy', 'nvme-domain', 'nvme-endurance-group', 'nvme-nvm-set'],
  },

  // =========================================================================
  // 10. EXTENDED NVME-MI 2.2 & SSD / NAND MEDIA TERMS
  // =========================================================================
  {
    id: 'gloss-nvme-mi-health-structs',
    term: 'NSHDS',
    aliases: ['CHDS', 'CHSCF', 'CCSF', 'SFLGS'],
    kind: 'register-field',
    fullName: 'NVMe-MI Health Status & Change Flag Structures',
    meaning:
      'NVMe-MI telemetry structures polled by the BMC: NSHDS (Opcode 01h) reports subsystem SMART Warnings, Composite Temp, PDLU, and CCSF; CHDS (Opcode 02h) reports per-controller status and CHSCF change flags (cleared via CCF=1b); SFLGS encodes Appendix A Basic Management flags.',
    bitsOrValues: 'MI 01h -> NSHDS (Fig. 105) · MI 02h -> CHDS + CHSCF (Fig. 97) · App A -> SFLGS (Fig. 199)',
    specName: 'NVM Express Management Interface Specification, Rev 2.2',
    sectionRef: 'Section 5.3.1 (Fig. 94–97), Section 5.6 (Fig. 104–105) & Appendix A (Fig. 199)',
    sourceCitation:
      'NVM Express Management Interface Specification, Rev 2.2, Fig. 94–97, Fig. 104–105 & Appendix A Fig. 199',
    relatedEntityIds: ['nvme-mi-endpoint', 'nvme-mi-vpd-fru', 'nvme-mi-aem-buffer'],
  },
  {
    id: 'gloss-nvme-mi-transport-fields',
    term: 'DOFST',
    aliases: ['DLEN', 'CIAP', 'RRO', 'PDA', 'MIC'],
    kind: 'register-field',
    fullName: 'NVMe-MI Windowing, Auto-Pause, Replay, PDA & CRC-32C MIC',
    meaning:
      'Core NVMe-MI protocol fields: DOFST/DLEN slice <=4,096B OOB Admin/VPD payloads; CIAP auto-pauses a Command Slot on Process entry; RRO sets the packet offset for Control Primitive Replay (04h); PDA stores non-volatile OOB data; MIC appends a 32-bit CRC-32C (poly 1EDC6F41h).',
    bitsOrValues: 'CRC-32C MIC (Poly 1EDC6F41h, IC=1b) · DOFST/DLEN (<=4,096 B) · CIAP Byte 2[1] · PDA Opcodes 0Dh–0Fh',
    specName: 'NVM Express Management Interface Specification, Rev 2.2',
    sectionRef: 'Section 3.1.1.1 (Fig. 20–21), Section 4.2.1 (Fig. 38) & Section 6 (Fig. 139)',
    sourceCitation:
      'NVM Express Management Interface Specification, Rev 2.2, Fig. 20–21, Fig. 38 & Fig. 139',
    relatedEntityIds: ['nvme-mi-endpoint', 'nvme-mi-mctp-transport', 'nvme-mi-aem-buffer'],
  },
  {
    id: 'gloss-nvme-ssd-hfifo-nfifo',
    term: 'HFIFO',
    aliases: ['NFIFO', 'LFSR'],
    kind: 'protocol-concept',
    fullName: 'Host/NAND SRAM FIFOs & LBA-Seeded LFSR Data Scrambler',
    meaning:
      'Internal SSD SoC datapath safeguards: Host FIFO (HFIFO) SRAM parity guards host ingress/egress, NAND FIFO (NFIFO) verifies codeword CRC before flash bus transfer, and an LBA-seeded LFSR scrambler randomizes 0/1 density to prevent data-pattern NAND disturb.',
    bitsOrValues: 'HFIFO SRAM Parity -> DRAM MPECC -> LBA-Seeded LFSR (2^n - 1) -> AES-XTS -> LDPC + NFIFO CRC',
    specName: 'Inside Solid State Drives (SSDs), 2nd Ed.',
    sectionRef: 'Ch. 9 Sec. 9.1.3.6 & Sec. 9.1.3.8 (Fig. 9.3, pp. 242–245)',
    sourceCitation:
      'Inside Solid State Drives (SSDs), 2nd Ed., Ch. 9 Sec. 9.1.3.6 & Sec. 9.1.3.8 Fig. 9.3 (pp. 242–245)',
    relatedEntityIds: ['ssd-host-frontend', 'ssd-dram-write-buffer', 'ssd-ftl-engine'],
  },
  {
    id: 'gloss-nvme-ssd-tcq-lun',
    term: 'TCQ',
    aliases: ['LUN', 'BiCS', 'SSL', 'GSL'],
    kind: 'protocol-concept',
    fullName: 'Back-End Target Command Queue & 3D NAND Structural Elements',
    meaning:
      'SSD firmware partitions host commands into per-die Target Command Queues (TCQs) targeting independent NAND dies (LUNs); inside each 3D BiCS Charge-Trap NAND block, vertical strings are gated by String Select Line (SSL) and Ground Select Line (GSL) transistors.',
    bitsOrValues: 'Host CQ -> Per-Die TCQ -> Multi-LUN Package (CE#) -> 3D BiCS Strings (SSL / WLs / GSL)',
    specName: 'Inside Solid State Drives (SSDs), 2nd Ed.',
    sectionRef: 'Ch. 5 Sec. 5.1, Ch. 6 Sec. 6.1–6.2 & Ch. 7 Sec. 7.3.1',
    sourceCitation:
      'Inside Solid State Drives (SSDs), 2nd Ed., Ch. 5 Sec. 5.1, Ch. 6 Sec. 6.1–6.2 & Ch. 7 Sec. 7.3.1',
    relatedEntityIds: ['ssd-embedded-cores', 'nand-package', 'nand-die', 'nand-block'],
  },
  {
    id: 'gloss-nvme-ssd-rber-uber-bch-xor',
    term: 'RBER',
    aliases: ['UBER', 'BCH', 'XOR', 'DWPD'],
    kind: 'protocol-concept',
    fullName: 'Raw/Uncorrectable Bit Error Rates, BCH/XOR Recovery & DWPD Endurance',
    meaning:
      'Raw Bit Error Rate (RBER) measures pre-ECC NAND bit flips rising with P/E cycles and retention age; BCH or LDPC codes plus outer Superpage XOR RAID suppress post-ECC Uncorrectable Bit Error Rate (UBER < 10^-18) across the drive Drive Writes Per Day (DWPD) endurance rating.',
    bitsOrValues: 'RBER (pre-ECC) -> BCH/LDPC + Superpage XOR RAID -> UBER < 1 sector / 10^18 bits',
    specName: 'Inside Solid State Drives (SSDs), 2nd Ed.',
    sectionRef: 'Ch. 8 Sec. 8.2–8.3 (pp. 206–214), Ch. 9 Sec. 9.1.3.10 & Ch. 11',
    sourceCitation:
      'Inside Solid State Drives (SSDs), 2nd Ed., Ch. 8 Sec. 8.2–8.3 (pp. 206–214), Ch. 9 Sec. 9.1.3.10 (pp. 247–248) & Ch. 11 (pp. 370–391)',
    relatedEntityIds: ['ssd-ecc-ldpc-engine', 'ssd-soc-platform'],
  },
  {
    id: 'gloss-nvme-ssd-obb-gbb',
    term: 'OBB',
    aliases: ['GBB'],
    kind: 'protocol-concept',
    fullName: 'Original Bad Block & Growth Bad Block',
    meaning:
      'Defective NAND flash blocks tracked by the FTL Bad Block Table: Original Bad Blocks (OBBs, <2% at factory exit) are marked at manufacture, while Growth Bad Blocks (GBBs) fail erase/program during field use and are remapped to same-plane reserved blocks.',
    bitsOrValues: 'OBB < 2% factory defects · GBB runtime failures remapped in same plane (SMART-3/4)',
    specName: 'Inside Solid State Drives (SSDs), 2nd Ed.',
    sectionRef: 'Ch. 9 Sec. 9.1.3.9 (pp. 246–247)',
    sourceCitation:
      'Inside Solid State Drives (SSDs), 2nd Ed., Ch. 9 Sec. 9.1.3.9 (pp. 246–247)',
    relatedEntityIds: ['ssd-l2p-mapping-table', 'nand-plane', 'nand-block'],
  },
  {
    id: 'gloss-nvme-ssd-vth-vpass-vopt-vref',
    term: 'Vth',
    aliases: ['Vpass', 'Vopt', 'Vref'],
    kind: 'protocol-concept',
    fullName: 'NAND Cell Threshold, Pass-Through & Optimal Read Voltages',
    meaning:
      'Core NAND flash sensing voltages: Vth is a cell stored threshold voltage encoding bits (2/8/16 states); Vpass turns on unread cells in a string during reads; Vref is the applied wordline read voltage; and adaptive Vopt shifts Vref dynamically during Read-Retry to minimize RBER.',
    bitsOrValues: 'Vth states (ER, P1..P7 in TLC) · Vref shifted to Vopt during Read-Retry & Soft LLR sensing',
    specName: 'Inside Solid State Drives (SSDs), 2nd Ed.',
    sectionRef: 'Ch. 9 Sec. 9.2–9.4.5 (Fig. 9.18–9.19, pp. 251–283)',
    sourceCitation:
      'Inside Solid State Drives (SSDs), 2nd Ed., Ch. 9 Sec. 9.2–9.4.5 (pp. 251–283)',
    relatedEntityIds: ['nand-page', 'ssd-nand-channel-ctrl', 'ssd-ecc-ldpc-engine'],
  },
];
