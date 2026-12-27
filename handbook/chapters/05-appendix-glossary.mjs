/**
 * Appendix A — Master Acronym, Register, Log Page & Feature ID Index
 *   - A.1 Complete A–Z Engineering Acronym & Technical Field Index (3-column .acro-grid)
 *   - A.2 Master NVMe 2.4 & OCP DSSD v2.8 Log Pages & Feature IDs Reference Tables
 *   - A.3 Master PCIe 6.0, NVMe BAR0, I/O Opcodes, TCG Opal 2.30 & NVMe-MI 2.2 Identifiers
 */

const ACRONYMS = [
  ['ACQ / ASQ', 'Admin Completion / Submission Queue', 'Mandatory QID 0 ring buffers configured via BAR0 offsets 28h/30h and sized by AQA (24h) for controller management.', 'NVMe 2.4 Fig.44–46, p.66–67'],
  ['ACS', 'Access Control Services', 'PCIe Extended Capability governing peer-to-peer TLP routing, request redirection, and IOMMU DMA isolation across switches/SR-IOV.', 'PCIe 6.0 §6.12, §7.7.11 p.1083'],
  ['AEM', 'Asynchronous Event Message', 'Out-of-band NVMe-MI notification (NMIMT=5h, Config ID 04h) pushed from Management Endpoint to BMC on health/thermal alerts.', 'NVMe-MI 2.2 §4.4.4 Fig.59, p.83'],
  ['AEN / AER', 'Async Event Notification / Adv. Error Reporting', 'NVMe AEN delivers controller alerts via Admin CQ; PCIe AER logs correctable/uncorrectable link & TLP faults.', 'NVMe 2.4 · PCIe 6.0 §6.2, §7.8.4'],
  ['AES-XTS', 'AES XEX-based Tweaked-Codebook with Ciphertext Stealing', 'Inline 256-bit block-cipher mode encrypting data-at-rest per LBA sector inside SSD ASIC without expanding media footprint.', 'TCG Core 2.01 §5.7.2.4, p.260'],
  ['ANA', 'Asymmetric Namespace Access', 'Multi-controller path-state reporting (Optimized, Non-Optimized, Inaccessible) via Log Page 0Ch for dual-port HA failover.', 'NVMe 2.4 §8.1.1, p.574; Log 0Ch'],
  ['ASPM', 'Active State Power Management', 'Hardware-autonomous PCIe link power states (L0s, L1, L1.1/L1.2) trading idle power savings against exit wake latency.', 'PCIe 6.0 §4.2.6.6, p.445'],
  ['ATS', 'Address Translation Services', 'PCIe protocol allowing an endpoint Device TLB (DevTLB) to request and cache IOVA→HPA translations directly from the IOMMU.', 'PCIe 6.0 Ch.10 §10.1.1, p.1470'],
  ['AWUN / AWUPF', 'Atomic Write Unit Normal / Power Fail', 'Maximum logical block count guaranteed to be written atomically during normal operation or across abrupt power loss.', 'NVM 1.3 §2.1.4; ID Ctrl 529:526'],
  ['AXI4', 'Advanced eXtensible Interface 4', 'High-throughput 512-bit on-chip bus fabric connecting HFE, Crypto, DRAM ctrl, firmware cores, LDPC, and NAND back-end.', 'SSD Architecture Ref.'],
  ['BAR0 (MLBAR)', 'Base Address Register 0 (Memory Lower BAR)', 'PCIe Config offset 10h mapping NVMe controller properties (00h–FFFh) and Submission/Completion Doorbells (1000h+).', 'NVMe PCIe 1.4 §3.8.1.10 Fig.20'],
  ['BE / FE', 'Back-End / Front-End', 'Controller firmware/hardware split: FE manages PCIe/NVMe queues & host DMA; BE schedules ONFI channels, dies, and ECC.', 'SSD Architecture Ref.'],
  ['blk-mq', 'Linux Multi-Queue Block Layer', 'Linux kernel I/O architecture mapping per-CPU software submission queues (sw_ctx) 1:1 onto NVMe hardware SQ/CQ pairs (hw_ctx).', 'Host Systems Eng.'],
  ['BMC', 'Baseboard Management Controller', 'Independent server service processor monitoring SSD thermals, VPD/FRU, and health out-of-band via SMBus/I3C or PCIe VDM.', 'NVMe-MI 2.2 §1.3.1'],
  ['CAP / CC / CSTS', 'Controller Capabilities / Config / Status', 'Core NVMe BAR0 control/status registers at 00h, 14h, and 1Ch orchestrating controller enable (CC.EN) and readiness (CSTS.RDY).', 'NVMe 2.4 Fig.36/41/42, p.60–63'],
  ['CDQ', 'Controller Data Queue', 'Host-resident circular queue (FID 21h) enabling controllers to push asynchronous telemetry/log streams without Admin polling.', 'NVMe 2.4 §5.2.5, §8.1.7 p.608'],
  ['CE#', 'Chip Enable (Active Low)', 'NAND package select pin arbitrating which stacked die target owns the shared 8-bit ONFI/Toggle DQ channel bus.', 'SSD Architecture Ref.'],
  ['CID', 'Command Identifier', '16-bit tag in SQE CDW0[31:16] echoed in CQE DW3[15:00] uniquely identifying each in-flight command per Submission Queue.', 'NVMe 2.4 Fig.92/99, p.139/145'],
  ['CMB', 'Controller Memory Buffer', 'General-purpose PCIe BAR memory on SSD (BAR0 38h–60h) usable for host SQs, PRPs/SGLs, or peer-to-peer DMA buffers.', 'NVMe 2.4 §8.2.1, p.738'],
  ['ComID', 'Communication Identifier', '16-bit TCG channel ID multiplexing concurrent host-to-TPer sessions over Security Send/Receive (0001h Discovery; 1000h–FFFFh).', 'TCG Opal 2.30 Table 14'],
  ['CplD', 'Completion with Data', 'PCIe Transaction Layer Packet returning read payload bytes from Completer to Requester tagged by Request ID and Tag.', 'PCIe 6.0 Table 2-41 / 6-33'],
  ['CQE / SQE', 'Completion / Submission Queue Entry', 'Fixed-size NVMe memory descriptors: 64-byte SQE posted by Host; 16-byte CQE posted by Controller with Status & Phase Tag.', 'NVMe 2.4 §4.1–4.2, p.139–145'],
  ['CRC', 'Cyclic Redundancy Check', 'Error-detecting polynomial code used in PCIe 256B Flits (8B CRC), T10 Guard PI (CRC-16/32C/64), and internal DRAM/SRAM paths.', 'PCIe 6.0 §4.2.3.3 · NVM 1.3 §5.3'],
  ['CRWMT / CRIMT', 'Controller Ready With / Indep. of Media Timeout', 'Controller readiness timeouts (BAR0 CRTO 68h) permitting fast Admin init independent of NAND media recovery (CC.CRIME=1b).', 'NVMe 2.4 §3.5.3–3.5.4, Fig.57 p.73'],
  ['CSI', 'Command Set Identifier', '8-bit namespace command set selector: 00h NVM Command Set, 01h Key Value (KV), 02h Zoned Namespace (ZNS).', 'NVMe 2.4 Fig.337, p.338'],
  ['DDIO', 'Data Direct I/O', 'CPU technology injecting inbound PCIe DMA writes directly into Last-Level Cache (LLC) to cut host DDR5 round-trip latency.', 'Host Systems Eng.'],
  ['DICE', 'Device Identifier Composition Engine', 'TCG silicon hardware root-of-trust architecture deriving immutable layered cryptographic device identities during secure boot.', 'OCP v2.8 §12.2'],
  ['DIF / DIX', 'Data Integrity Field / Extensions', 'T10 Protection Information (Types 1/2/3) embedding Guard CRC, App Tag, and Ref Tag inline (Extended LBA) or via MPTR buffer.', 'NVM 1.3 §5.3, p.131–147'],
  ['DLLP / DLP', 'Data Link Layer Packet / Payload', 'PCIe link-level framing carrying Ack/Nak replay and Flow Control credits; compacted into 6B DLP bytes 236–241 in 256B Flit Mode.', 'PCIe 6.0 §4.2.3.3, p.351'],
  ['DMA', 'Direct Memory Access', 'Autonomous hardware transfer moving payload between host DDR5 and SSD ASIC without CPU copy instructions.', 'Host Systems Eng. · PCIe 6.0'],
  ['DSTRD', 'Doorbell Stride', '4-bit CAP[35:32] field setting spacing between consecutive BAR0 doorbell registers as 2^(2+DSTRD) bytes (default 4 B).', 'NVMe 2.4 Fig.36 · PCIe 1.4 §3.1.2'],
  ['DTYPE / DSPEC', 'Directive Type / Directive Specific', 'Write SQE CDW12[23:20] & CDW13[31:16] fields conveying placement hints; DTYPE=02h carries FDP Placement Identifier (PID).', 'NVMe 2.4 §8.1.9.4 · NVM 1.3 p.54'],
  ['DTWIN / NDWIN', 'Deterministic / Non-Deterministic Window', 'Predictable Latency Mode (PLM) NVM Set execution windows isolating bounded-latency host I/O from background GC/maintenance.', 'NVMe 2.4 §8.1.21 Fig.751, p.678'],
  ['DWPD', 'Drive Writes Per Day', 'Endurance rating expressing full logical user capacity writable daily across warranty life: Years = PEC·(1+OP)/(365·DWPD·WAF).', 'SSD Architecture Ref.'],
  ['ECC', 'Error Correcting Code', 'Redundant parity bits correcting bit flips across host DDR5, controller LPDDR5 (MPECC), PCIe 6.0 Flit FEC, and 3D NAND LDPC.', 'PCIe 6.0 · OCP v2.8 · SSD Arch.'],
  ['EDSFF', 'Enterprise & Datacenter Standard Form Factor', 'Modern thermal/signal-optimized eSSD form-factor family (E1.S, E3.S, E3.L) using SFF-TA-1002 high-speed PCIe Gen5/6 connectors.', 'OCP v2.8 · SSD Architecture Ref.'],
  ['EG', 'Endurance Group', 'NVMe storage entity aggregating NAND media sharing a common wear pool, spare capacity, and Endurance Group Log Page 09h.', 'NVMe 2.4 §3.2.3, Log 09h'],
  ['FDP', 'Flexible Data Placement', 'NVMe 2.4 architecture allowing hosts to tag writes (DTYPE=02h, PID) into isolated Reclaim Units (RUs), collapsing GC WAF to ~1.05×.', 'NVMe 2.4 §3.2.4, §8.1.12 p.645'],
  ['FEC', 'Forward Error Correction', 'Mandatory 6-byte 3-way interleaved GF(2⁸) ECC (bytes 250–255) in every PCIe 6.0 256B Flit correcting PAM4 burst bit errors.', 'PCIe 6.0 §4.2.3.3, p.351'],
  ['FID', 'Feature Identifier', '8-bit parameter selector used by Set/Get Features Admin commands (e.g., 01h Arbitration, 08h Int. Coalescing, C0h–CCh OCP).', 'NVMe 2.4 Fig.466 · OCP §4.15'],
  ['Flit', 'Flow Control Unit (256-Byte)', 'Fixed 256-byte PCIe 6.0 framing unit (236B TLP + 6B DLP + 8B CRC + 6B FEC) mandatory at 64.0 GT/s PAM4 with 1b/1b encoding.', 'PCIe 6.0 §4.2.3.3, p.351'],
  ['FLR', 'Function Level Reset', 'PCIe transport-specific Controller Level Reset preserving CMBMSC while resetting PCIe config space, Admin Queues, and PMR.', 'NVMe PCIe 1.4 §3.3 · Base §3.7.2'],
  ['FRU / VPD', 'Field Replaceable Unit / Vital Product Data', 'EEPROM/NVMe-MI inventory metadata (serial, model, power, PCIe caps) readable out-of-band via Op 05h even when main CPU is off.', 'NVMe-MI 2.2 §1.3.1, Fig.68/176'],
  ['FTL', 'Flash Translation Layer', 'Embedded firmware translating logical LBAs to physical NAND pages via L2P table, Checkpoint/Journal, Superblock GC, and WL.', 'SSD Architecture Ref.'],
  ['FUA', 'Force Unit Access', 'Write/Read command flag bypassing volatile cache so acknowledged writes reach non-volatile media (satisfied via PLP DRAM on eSSD).', 'NVM 1.3 §3.3.6 · OCP §7.8'],
  ['GBB / OBB', 'Grown Bad Block / Original Bad Block', 'Runtime-retired (GBB) vs. factory-marked (OBB) defective NAND blocks remapped within the same plane; tracked in SMART-3/4/52.', 'OCP v2.8 §4.8.6, p.31'],
  ['GC', 'Garbage Collection', 'Background/foreground FTL reclaim relocating valid pages out of fragmented victim blocks so full erase blocks can be freed.', 'SSD Architecture Ref.'],
  ['HBMW / MBMW', 'Host / Media Bytes with Metadata Written', '16-byte audited counters in FDP Statistics Log Page 22h (bytes 15:00 & 31:16) computing exact Write Amplification: WAF = MBMW/HBMW.', 'NVMe 2.4 §5.2.13.1.31 Fig.300 p.295'],
  ['HFIFO / NFIFO', 'Host FIFO / NAND FIFO', 'High-speed on-die ASIC SRAM buffers absorbing rate mismatches between PCIe DMA bursts, AXI4 NoC, and ONFI NAND channels.', 'SSD Architecture Ref.'],
  ['HMB', 'Host Memory Buffer', 'Optional host DDR region allocated to DRAM-less controllers (FID 0Dh) for L2P caching; unused on full-DRAM OCP enterprise SSDs.', 'NVMe 2.4 §8.2.4, FID 0Dh p.513'],
  ['HPA / IOVA', 'Host Physical Address / I/O Virtual Address', 'Physical RAM frame address vs. device-visible DMA address translated and isolated per device/VF by the platform IOMMU.', 'Host Systems Eng. · PCIe 6.0 Ch.10'],
  ['IDE', 'Integrity and Data Encryption', 'PCIe 6.0 hardware link/selective TLP encryption and authentication (AES-GCM + PCRC) protecting data in transit across the bus.', 'PCIe 6.0 §6.33 p.862, §7.9.26'],
  ['IOMMU / IOTLB', 'I/O Memory Mgmt Unit / I/O Translation Buffer', 'Hardware unit translating device DMA IOVAs to HPAs with per-VF isolation; IOTLB caches translations (2M HugePages give 512× reach).', 'Host Systems Eng. · PCIe 6.0 Ch.10'],
  ['IPR', 'Independent Plane Read', '3D NAND capability permitting each plane inside a single die to execute reads at completely independent block/page addresses.', 'SSD Architecture Ref.'],
  ['ISPP', 'Incremental Step Pulse Programming', 'Stepped high-voltage wordline pulse sequence (18–24 V) with verify cycles tightening charge-trap Vth distributions during tPROG.', 'SSD Architecture Ref.'],
  ['IU', 'Indirection Unit', 'Minimum logical mapping granularity tracked by one FTL L2P entry (4 KiB on TLC RI/WI; 16–64 KiB on ultra-high-capacity QLC).', 'SSD Architecture Ref. · SMART-21'],
  ['KPIO', 'Key Per I/O', 'NVMe 2.4 inline per-command encryption selecting a specific key tag (CETYPE=1h KPIOTAG, CEV=KEYTAG) per I/O without Locking Ranges.', 'NVMe 2.4 §8.1.15 Fig.734'],
  ['KV', 'Key Value Command Set (CSI 01h)', 'Alternative NVMe I/O command set storing variable-length values directly by opaque keys rather than fixed LBA block offsets.', 'NVMe 2.4 Fig.337, p.338'],
  ['L2P', 'Logical-to-Physical Mapping Table', 'DRAM-resident FTL indirection array mapping each logical IU to its current physical {Ch, Die, Plane, Block, Page} address.', 'SSD Architecture Ref.'],
  ['LBA', 'Logical Block Address', 'Contiguous 0-based host block index (typically 512 B or 4096 B sector size) exported by an NVMe Namespace.', 'NVM 1.3 §2.1'],
  ['LDPC (QC-LDPC)', 'Quasi-Cyclic Low-Density Parity-Check', 'Capacity-approaching NAND ECC supporting fast Hard-Decision decode (~1–2 µs) and multi-read Soft-Decision LLR recovery.', 'SSD Architecture Ref. · SMART-7'],
  ['LLC', 'Last-Level Cache (L3)', 'Shared CPU socket cache where DDIO lands inbound PCIe DMA descriptors/data and where cross-NUMA misses incur heavy penalties.', 'Host Systems Eng.'],
  ['LLR', 'Log-Likelihood Ratio', 'Soft probability metric per bit derived from multi-threshold Vref±ΔV NAND reads feeding Tier-3 Soft-LDPC iterative decoding.', 'SSD Architecture Ref.'],
  ['LTSSM', 'Link Training and Status State Machine', 'PCIe PHY state machine managing Detect, Polling, Configuration, L0, L0s/L0p/L2, Recovery, Disabled, and Loopback link transitions.', 'PCIe 6.0 §4.2.6–4.2.7, p.445–521'],
  ['LUN', 'Logical Unit (NAND Die)', 'Independent silicon die inside a NAND package capable of concurrently executing its own Read, Program, or Erase state machine.', 'SSD Architecture Ref.'],
  ['MBR Shadow', 'Master Boot Record Shadow', 'TCG Opal Locking SP feature (min 128 MB) presenting a pre-boot authentication image at LBA 0 until host unlocks data ranges.', 'TCG Opal 2.30 §4.3.5.3–4.3.5.4'],
  ['MCTP', 'Management Component Transport Protocol', 'Packet framing/routing layer carrying NVMe-MI and SPDM messages over 2-Wire SMBus/I2C/I3C (64B MTU) or PCIe VDM.', 'NVMe-MI 2.2 §1.3.1 Fig.2 · OCP §12.3'],
  ['MDTS', 'Maximum Data Transfer Size', 'Identify Controller cap (in 2ⁿ × CAP.MPSMIN units) limiting payload size per single NVMe I/O command (typically 128K–1 MiB).', 'NVMe 2.4 Fig.338, p.338'],
  ['MMIO / MMU', 'Memory-Mapped I/O / Memory Management Unit', 'MMIO accesses BAR0 registers over PCIe; CPU MMU + TLB translates process Virtual Addresses (VA) into Host Physical Addresses.', 'Host Systems Eng. · NVMe PCIe 1.4'],
  ['MPECC', 'Memory Path End-to-End ECC', 'Inline ECC + CRC/parity protecting controller DRAM and internal SRAM buses; errors audited in SMART-8 bytes 79:72.', 'OCP v2.8 §4.8.6 SMART-8, p.31'],
  ['MPS / MRRS', 'Max Payload Size / Max Read Request Size', 'PCIe Device Control (08h) limits: MPS (bits 7:5) bounds single TLP write payload; MRRS (bits 14:12) bounds single MRd request size.', 'PCIe 6.0 §7.5.3.4, p.958'],
  ['MPTR', 'Metadata Pointer', '64-bit SQE pointer (Bytes 23:16) referencing separate contiguous metadata/PI buffer (DIX) when metadata is not interleaved inline.', 'NVMe 2.4 §4.1.1 Fig.93, p.140'],
  ['MRd / MWr', 'Memory Read / Memory Write TLP', 'Core PCIe Transaction Layer Packets: non-posted MRd fetches SQEs/host buffers (returns CplD); posted MWr pushes Doorbells/CQEs.', 'PCIe 6.0 §2.2.1 Table 2-3/2-5'],
  ['MSI-X', 'Message Signaled Interrupts Extended', 'PCIe posted-MWr interrupt mechanism supporting up to 2,048 per-CQ vectors with configurable THR/TIME coalescing (FID 08h).', 'NVMe PCIe 1.4 §3.5 Fig.7 · FID 08h'],
  ['MTFA', 'Maximum Time for Firmware Activation', 'Identify Controller bound on hitless live FW commit (CA=011b); OCP DSSD requires MTFA ≤ Ah (1.0 second) preserving queues & locks.', 'OCP v2.8 §4.11 FWUP-7/11/30'],
  ['NSID', 'Namespace Identifier', '32-bit identifier selecting an addressable logical block/KV/ZNS storage volume within an NVM Subsystem (FFFFFFFFh = broadcast).', 'NVMe 2.4 §3.2.1 Fig.65, p.78'],
  ['NSSR', 'NVM Subsystem Reset', 'BAR0 offset 20h register; writing 4E564D65h ("NVMe") resets all controllers, disables PMRs, and drives PCIe links to LTSSM Detect.', 'NVMe 2.4 §3.7.1 Fig.43 p.66'],
  ['NUMA', 'Non-Uniform Memory Access', 'Multi-socket server topology where remote-socket DDR5/PCIe hops add latency and cross-interconnect traffic; pin queues to local node.', 'Host Systems Eng.'],
  ['NVMe-MI', 'NVMe Management Interface', 'Out-of-band (MCTP over SMBus/I3C/VDM) and in-band tunneled (Log 13h) protocol for health polls, VPD/FRU, AEMs, and recovery.', 'NVMe-MI 2.2 §1.3, §4.3–4.4'],
  ['OCP DSSD', 'Open Compute Project Datacenter NVMe SSD', 'Hyperscale profile standardizing Log C0h–CBh telemetry, Latency Monitor, FID C0h fault injection, PLP-1..9, UBER-1, and SPDM.', 'OCP DSSD v2.8'],
  ['ONFI', 'Open NAND Flash Interface', 'High-speed synchronous DDR electrical/command interface (e.g., ONFI 5.1 @ 2400–3600 MT/s) linking Controller BE channels to NAND.', 'SSD Architecture Ref.'],
  ['OP', 'Over-Provisioning', 'Hidden spare NAND ratio OP = (PBA − LBA) / LBA (7% RI to 28% WI) providing free blocks for GC, wear leveling, and bad-block remap.', 'SSD Architecture Ref.'],
  ['PAM4 / NRZ', '4-Level Pulse Amplitude / Non-Return-to-Zero', 'PCIe signaling: Gen3–5 use 2-level NRZ (128b/130b); Gen6 uses 4-level Gray-coded PAM4 (±400/±133 mV, 2 b/UI) at 64.0 GT/s.', 'PCIe 6.0 §4.2.3.1.1 Table 4-6'],
  ['PASID', 'Process Address Space ID', '20-bit PCIe TLP prefix (OHC-A1/A4 in Flit Mode) identifying per-process virtual address spaces for IOMMU/ATS/PRI translation.', 'PCIe 6.0 §6.20, §10.1.3 p.1477'],
  ['PBA', 'Physical Block Address', 'Actual media coordinate {Ch, Die, Plane, Block, Page} stored in the FTL L2P table and rotated on every out-of-place write.', 'SSD Architecture Ref.'],
  ['PEC', 'Program/Erase Cycle  /  Packet Error Code', 'Dual usage — NAND: wear counter per block erase (SMART-11); SMBus: CRC-8 integrity byte (bytes 07/31) in NVMe-MI Basic Mgmt.', 'SSD Arch. · NVMe-MI App.A Fig.199'],
  ['PID / PHNDL', 'Placement Identifier / Placement Handle', '16-bit FDP write tag in CDW13.DSPEC encoding Reclaim Group ID (RGID) + Placement Handle (PHNDL) mapping host stream to RUH.', 'NVMe 2.4 Fig.296–297, p.294'],
  ['PLM', 'Predictable Latency Mode', 'NVMe NVM Set mode coordinating Deterministic (DTWIN) and Non-Deterministic (NDWIN) windows to isolate read tail latency from GC.', 'NVMe 2.4 §8.1.21 p.678; Log 0Ah/0Bh'],
  ['PLP', 'Power Loss Protection', 'Tantalum hold-up capacitor energy rail + periodic health-check margin (SMART-19, 15 min default) guaranteeing zero data loss on cut.', 'OCP v2.8 §7.8 PLP-1..9, FID C2h/C6h'],
  ['PMD / SPDK', 'Poll Mode Driver / Storage Perf. Dev. Kit', 'User-space NVMe driver bypassing Linux VFS/blk-mq/IRQs via VFIO, HugePages, and Phase-Tag polling (~1.2K CPU cycles/IOPS).', 'Host Systems Eng.'],
  ['PMR', 'Persistent Memory Region', 'Optional byte-addressable non-volatile PCIe BAR memory (BAR0 E00h–E18h) directly accessible by Host loads/stores.', 'NVMe 2.4 §8.2.5, Fig.58–64 p.73–77'],
  ['PRACT / PRCHK', 'Protection Info Action / Check', 'SQE control bits instructing controller whether to strip/insert PI (PRACT) and verify Guard/App/Ref Tags (PRCHK) inline.', 'NVM 1.3 §5.3 Fig.11 p.21, Fig.174–178'],
  ['PRI', 'Page Request Interface', 'PCIe ATS extension allowing endpoints to request OS demand-paging of unmapped host virtual memory pages via IOMMU.', 'PCIe 6.0 §10.1.2 p.1476, §10.5.2'],
  ['PRP / SGL', 'Physical Region Page / Scatter Gather List', 'Host DMA descriptors selected by CDW0.PSDT: PRPs (mandatory for PCIe Admin) map fixed host pages; SGLs map arbitrary byte ranges.', 'NVMe 2.4 §4.3, Fig.92–93 p.139–140'],
  ['PSID / SID', 'Physical Security ID / Security ID', 'TCG Opal Admin SP credentials: SID manages SP activation/revert; 32-char printed PSID authorizes factory cryptographic wipe.', 'TCG Opal 2.30 §2.10 · OCP §12.5.8'],
  ['pSLC', 'Pseudo-SLC Mode', 'TLC/QLC NAND blocks operated at 1 bit/cell (2 Vth states) for ultra-fast tPROG (~80 µs) write buffering or PLP emergency flush.', 'SSD Architecture Ref.'],
  ['QD', 'Queue Depth', 'Number of concurrently outstanding commands submitted to an SQ or subsystem; governs throughput via Little’s Law (QD = IOPS × Lat).', 'Host Systems Eng.'],
  ['RAIN', 'Redundant Array of Independent NAND', 'Die-level XOR parity striped across superblock channels/dies providing Tier-4 recovery when Soft-LDPC fails (SMART-5).', 'SSD Arch. · OCP v2.8 SMART-5'],
  ['RBER / UBER', 'Raw / Uncorrectable Bit Error Rate', 'RBER = raw pre-ECC NAND bit errors (rising with PEC/retention); UBER = post-ECC+RAIN residual rate (< 1 sector / 10¹⁸ bits).', 'OCP v2.8 §7.1 UBER-1 · SSD Arch.'],
  ['RG / RU / RUH', 'Reclaim Group / Reclaim Unit / RU Handle', 'FDP placement hierarchy inside an Endurance Group: RUH references one erase-aligned RU per RG (Initially or Persistently Isolated).', 'NVMe 2.4 §3.2.4, §8.1.12 Fig.730–732'],
  ['RMW', 'Read-Modify-Write', 'Penalty triggered when host write is smaller than or unaligned to FTL IU (e.g., 4K write on 16K IU), forcing extra read + SMART-21.', 'SSD Arch. · OCP v2.8 SMART-21'],
  ['RO', 'Relaxed Ordering', 'PCIe Device Control bit 4 allowing fabric switches/RC to reorder completions/writes for higher throughput without strict producer order.', 'PCIe 6.0 §2.4, §7.5.3.4 p.958'],
  ['RoT / SVN', 'Root of Trust / Security Version Number', 'Immutable silicon secure-boot anchor verifying signed FW images + monotonic anti-rollback SVN counter (SMART-22 bytes 151:144).', 'OCP v2.8 §12.1–12.2, SMART-22'],
  ['SES', 'Secure Erase Settings', 'Format NVM CDW10[11:09] field selecting No Erase (000b), User Data Erase (001b), or Cryptographic Erase (010b).', 'NVMe 2.4 §5.2.11 Fig.195, p.208'],
  ['SLC / MLC / TLC / QLC', '1 / 2 / 3 / 4 Bits Per NAND Cell', 'Charge-trap density tiers storing 2/4/8/16 Vth states per cell; higher bits/cell trade lower PEC and slower tR/tPROG for $/GB density.', 'SSD Architecture Ref.'],
  ['SPDM', 'Security Protocol and Data Model', 'DMTF protocol (v1.4.1+) providing certificate-chain identity, runtime FW attestation (CoRIM/CoSWID), and IDE key negotiation.', 'OCP v2.8 §12.3 SPDM-1..15'],
  ['SQHD', 'Submission Queue Head Pointer', '16-bit field in CQE DW2[15:00] informing Host how far the controller has consumed SQEs, releasing circular SQ slots for reuse.', 'NVMe 2.4 §4.2.1 Fig.98, p.144'],
  ['SR-IOV (PF / VF)', 'Single Root I/O Virtualization (Phys / Virt Fn)', 'PCIe hardware partitioning exposing 1 Physical Function and multiple lightweight Virtual Functions directly to guest VMs.', 'PCIe 6.0 §9.3.3, p.1450–1462'],
  ['tBERS / tPROG / tR', 'NAND Block Erase / Page Program / Read Time', 'Fundamental TLC flash latencies: tR ~40–65 µs (read), tPROG ~500–900 µs (program), tBERS ~3–10 ms (whole-block erase).', 'SSD Architecture Ref.'],
  ['TCG Opal / TPer', 'Trusted Computing Group Opal / Trusted Peripheral', 'Self-encrypting drive architecture using Security Send/Recv (81h/82h), ComPackets, Admin SP, and Locking SP ranges + GenKey wipe.', 'TCG Core 2.01 · Opal 2.30'],
  ['TCQ', 'Target Command Queue (Per-Die)', 'Controller Back-End per-die queue scheduling host reads, GC writes, and block erases while orchestrating Program/Erase Suspend.', 'SSD Architecture Ref.'],
  ['TDISP', 'TEE Device Interface Security Protocol', 'PCIe confidential-compute protocol locking/measuring SR-IOV VF configuration (CONFIG_LOCKED → RUN) before trusted DMA begins.', 'NVMe PCIe 1.4 Fig.69'],
  ['TLP', 'Transaction Layer Packet', 'Core PCIe packet unit (MRd, MWr, CplD, Messages) packed densely into 236-byte payload slots inside PCIe 6.0 256B Flits.', 'PCIe 6.0 §2.2.1, §4.2.3.3 p.351'],
  ['VFIO', 'Virtual Function I/O', 'Linux kernel driver exposing IOMMU-protected PCIe devices/VFs safely to user space (SPDK) or KVM/QEMU guests with zero emulation.', 'Host Systems Eng.'],
  ['Vth', 'Threshold Voltage', 'Gate voltage at which a 3D charge-trap NAND cell conducts; trapped electrons raise Vth into discrete 2ᵇ programmed states.', 'SSD Architecture Ref.'],
  ['WAF', 'Write Amplification Factor', 'Ratio of physical NAND bytes written to logical host bytes written (MBMW/HBMW or SMART-1 / Host Writes); ideal = 1.0×.', 'SSD Arch. · NVMe 2.4 Log 22h'],
  ['WL', 'Wordline  /  Wear Leveling', 'Dual usage — NAND: horizontal gate plane addressing 16 KiB page(s); FTL: Dual-Pool dynamic/static balancing of block PEC counts.', 'SSD Architecture Ref.'],
  ['WRR / RAB', 'Weighted Round Robin / Rec. Arbitration Burst', 'Optional NVMe SQ arbitration (CAP.AMS, FID 01h HPW/MPW/LPW + Urgent class) preventing background queues from starving latency-critical I/O.', 'NVMe 2.4 §3.4.4, p.102–104'],
  ['WTM', 'Write-Through Mode', 'Fallback operating mode configured via FID C2h (10b) upon PLP capacitor failure: disables volatile write caching instead of entering ROM.', 'OCP v2.8 §4.15.5 FID C2h'],
  ['ZNS', 'Zoned Namespace Command Set (CSI 02h)', 'Append-only sequential-write zone interface aligning host storage directly to NAND erase blocks to eliminate device-side GC.', 'NVMe 2.4 Fig.337, p.338']
];

export function render(_assets) {
  const acroHtml = ACRONYMS.map(
    ([term, exp, desc, ref]) => `
      <div class="acro-item">
        <span class="acro-term">${term}</span><span class="acro-exp">${exp}</span>
        <span class="acro-desc">${desc}</span>
        <span class="acro-ref">[${ref}]</span>
      </div>`
  ).join('');

  return `
<!-- ========================================================================
     APPENDIX A BANNER & MASTER GLOSSARY / SPEC REFERENCE INDEX
     ======================================================================== -->
<div class="part-banner amber">
  <div class="part-eyebrow">APPENDIX A · QUICK-LOOKUP ENGINEERING REFERENCE</div>
  <h1 class="part-title">Master Acronym Glossary, Register Offsets, Log Pages &amp; Feature ID Index</h1>
  <p class="part-desc">
    Consolidated desk-side lookup covering all <strong>${ACRONYMS.length} core engineering acronyms</strong> across Parts I–IV (Host Compute/OS/SPDK, PCIe 6.0, NVMe 2.4, NVM 1.3, OCP DSSD v2.8, TCG Opal 2.30, SPDM/IDE/TDISP, NVMe-MI 2.2, FTL, and 3D NAND physics) plus verified hexadecimal Log Page IDs, Feature IDs, BAR0 controller registers, security protocols, and OOB identifiers.
  </p>
</div>

<section class="chapter" id="appendix-a-index">
  <div class="ch-header amber">
    <h2 class="ch-title">Appendix A. Master Acronym, Register, Log Page &amp; Spec Index</h2>
    <span class="ch-spec-pill">NVMe 2.4 · NVM 1.3 · PCIe 6.0 · OCP v2.8 · TCG 2.30 · NVMe-MI 2.2</span>
  </div>

  <!-- A.1 Complete A-Z Engineering Acronym Index -->
  <div class="sec-h">A.1 Complete A–Z Engineering Acronym &amp; Technical Field Index <span class="hint">${ACRONYMS.length} Terms · End-to-End PCIe eSSD Stack</span></div>
  <div class="acro-grid">
    ${acroHtml}
  </div>

  <!-- A.2 Master NVMe 2.4 & OCP DSSD v2.8 Log Pages & Feature IDs -->
  <div class="sec-h">A.2 Master NVMe 2.4 &amp; OCP DSSD v2.8 Log Pages &amp; Feature IDs <span class="hint">Verified Hex IDs, Sizes, Offsets &amp; Spec Citations</span></div>

  <table class="dense">
    <thead>
      <tr>
        <th style="width:9%;">Log ID</th>
        <th style="width:24%;">Log Page Name &amp; Scope</th>
        <th style="width:11%;">Size</th>
        <th style="width:34%;">Key Verified Fields &amp; Byte Offsets</th>
        <th style="width:22%;">Normative Citation</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td class="k">09h</td>
        <td>Endurance Group Information (EG)</td>
        <td>512 B</td>
        <td>Critical warning, available spare, % used, endurance estimate, data units written/read</td>
        <td>NVMe 2.4 §5.2.13.1.10, Fig.224–225</td>
      </tr>
      <tr>
        <td class="k">0Ah / 0Bh</td>
        <td>PLM Per NVM Set / Event Aggregate</td>
        <td>512 B / Var</td>
        <td><code>DTWIN</code> / <code>NDWIN</code> read/write/time estimates &amp; NVM Set deterministic-window transition events</td>
        <td>NVMe 2.4 §5.2.13.1.11–12, p.239–240</td>
      </tr>
      <tr>
        <td class="k">0Ch</td>
        <td>Asymmetric Namespace Access (ANA)</td>
        <td>Variable</td>
        <td>Change count + ANA Group Descriptors (Optimized, Non-Optimized, Inaccessible, Persistent Loss)</td>
        <td>NVMe 2.4 §5.2.13.1.13, Fig.229–230 p.241</td>
      </tr>
      <tr>
        <td class="k">13h</td>
        <td>NVMe-MI Commands Supported &amp; Effects</td>
        <td>4,096 B</td>
        <td>Advertises in-band tunneled NVMe-MI Send/Receive supported opcodes &amp; side effects</td>
        <td>NVMe 2.4 §5.2.13.1.19; OCP <code>STD-LOG-27</code></td>
      </tr>
      <tr>
        <td class="k">14h</td>
        <td>Command and Feature Lockdown</td>
        <td>Variable</td>
        <td>Lists Admin commands, Features, and Set/Get ops prohibited via Lockdown (Op <code>24h</code>)</td>
        <td>NVMe 2.4 §5.2.13.1.20; OCP <code>STD-LOG-14</code></td>
      </tr>
      <tr>
        <td class="k">20h / 21h</td>
        <td>FDP Configurations / RUH Usage</td>
        <td>Variable</td>
        <td><code>20h</code>: FDP Config &amp; RUH Descriptors (RG count, RU size); <code>21h</code>: per-RUH remaining media capacity</td>
        <td>NVMe 2.4 §5.2.13.1.29–30, p.291–295</td>
      </tr>
      <tr>
        <td class="k">22h / 23h</td>
        <td>FDP Statistics / FDP Events</td>
        <td>64 B / Var</td>
        <td><code>22h</code>: <code>HBMW</code> (<code>15:00</code>), <code>MBMW</code> (<code>31:16</code>), <code>MBE</code> (<code>47:32</code>) → audited WAF; <code>23h</code>: RU reallocation/invalid PID events</td>
        <td>NVMe 2.4 §5.2.13.1.31–32, Fig.300 p.295</td>
      </tr>
      <tr>
        <td class="k">7Fh / 81h</td>
        <td>Sanitize Status (NS / Subsystem)</td>
        <td>512 B</td>
        <td>Sanitize progress (<code>SPROG</code>), status (<code>SSTAT</code>), CDW10 echo, and estimated time per action</td>
        <td>NVMe 2.4 §5.2.13.1.36/38, Fig.310/312</td>
      </tr>
      <tr>
        <td class="k">C0h</td>
        <td>OCP SMART / Health Extended (Ctrl)</td>
        <td>512 B</td>
        <td><code>SMART-1</code> Media Wr (<code>15:0</code>), <code>-3/-4/-52</code> Bad Blks (<code>39:32/47:40/365:358</code>), <code>-5/-6/-7</code> XOR/UECC/Soft (<code>71:48</code>), <code>-8</code> E2E (<code>79:72</code>), <code>-17</code> %Free (<code>120</code>), <code>-19</code> Cap (<code>129:128</code>), <code>-21</code> Unaligned (<code>143:136</code>), <code>-53</code> PCIe UE (<code>373:366</code>, v2.8), v<code>0007h</code></td>
        <td>OCP v2.8 §4.8.6, p.31</td>
      </tr>
      <tr>
        <td class="k">C1h</td>
        <td>OCP Error Recovery (Subsystem)</td>
        <td>512 B</td>
        <td><code>EREC-1</code> Wait (<code>1:0</code>), <code>EREC-2</code> Reset Action (<code>2</code>), <code>EREC-3</code> Rec Action 1 (<code>3</code>), <code>EREC-4</code> Error ID (<code>11:4</code>; <code>01h</code>=PLP flush loss), <code>EREC-17</code> Prev IDs (<code>63:32</code>), v<code>0004h</code></td>
        <td>OCP v2.8 §4.8.7, p.41</td>
      </tr>
      <tr>
        <td class="k">C3h</td>
        <td>OCP Latency Monitor (Ctrl)</td>
        <td>4,096 B</td>
        <td><code>LMDATA-1</code> Status (<code>0</code>; v2.8 bit3 <code>LMDPHRE</code>), Active Buckets 0–3 (<code>95:32</code>), Stamps (<code>191:96</code>), Static Buckets (<code>303:272</code>), Debug Size (<code>447:436</code>), Pointer <code>CAh</code> (<code>461:460</code>)</td>
        <td>OCP v2.8 §4.8.8–4.8.9, p.54–55</td>
      </tr>
      <tr>
        <td class="k">C4h / C5h</td>
        <td>OCP Device Caps / Unsupported Reqs</td>
        <td>4,096 B ea.</td>
        <td><code>C4h</code>: PCIe/DSSD capability matrix &amp; power states; <code>C5h</code>: explicit Requirement ID list not supported (<code>URLP-6</code>)</td>
        <td>OCP v2.8 §4.8.10 p.69 / §4.8.12 p.77</td>
      </tr>
      <tr>
        <td class="k">C6h / C7h</td>
        <td>OCP HW Component / TCG Config</td>
        <td>Var / 512 B</td>
        <td><code>C6h</code>: ASIC/DRAM/NAND/PMIC component descriptors (offset 64+); <code>C7h</code>: TCG Opal/locking status (<code>TCGL-21</code> v<code>0003h</code>)</td>
        <td>OCP v2.8 §4.8.13 p.78 / §4.8.14 p.81</td>
      </tr>
      <tr>
        <td class="k">C9h / CAh</td>
        <td>OCP Telemetry String / LM Debug Log</td>
        <td>Variable</td>
        <td><code>C9h</code>: ASCII strings for VU telemetry stats/events (offset 432+); <code>CAh</code>: Latency Monitor debug capture (<code>LMDLOG-1..10</code>)</td>
        <td>OCP v2.8 §4.8.15 p.85 / §4.8.16</td>
      </tr>
      <tr>
        <td class="k">CBh</td>
        <td>OCP Admin Command History (New v2.8)</td>
        <td>Var (4 KiB def.)</td>
        <td>Ring log of recent Admin commands &amp; completions (<code>ADML-1..8</code>, <code>ACLD-1..9</code>; default <code>400h</code> Dwords)</td>
        <td>OCP v2.8 §4.8.17 (New in v2.8)</td>
      </tr>
    </tbody>
  </table>

  <table class="dense">
    <thead>
      <tr>
        <th style="width:10%;">FID / Class</th>
        <th style="width:24%;">Feature / Telemetry Identifier</th>
        <th style="width:14%;">Scope / Save</th>
        <th style="width:31%;">Key Command Dword / Data Structure Parameters</th>
        <th style="width:21%;">Normative Citation</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td class="k">FID 01h</td>
        <td>Arbitration &amp; Command Processing</td>
        <td>Ctrl / Opt</td>
        <td>CDW11: <code>HPW</code> (31:24), <code>MPW</code> (23:16), <code>LPW</code> (15:08), <code>AB</code> Arbitration Burst (02:00)</td>
        <td>NVMe 2.4 §5.2.30.1.1, Fig.467 p.458</td>
      </tr>
      <tr>
        <td class="k">FID 08h/09h</td>
        <td>Interrupt Coalescing / Vector Config</td>
        <td>Ctrl / Opt</td>
        <td><code>08h</code>: <code>TIME</code> (15:08 × 100 µs), <code>THR</code> (07:00, 0’s-based); <code>09h</code>: per-vector coalescing disable</td>
        <td>NVMe 2.4 §5.2.30.2.1–2, Fig.543–544</td>
      </tr>
      <tr>
        <td class="k">FID 0Dh / 21h</td>
        <td>Host Memory Buffer / Ctrl Data Queue</td>
        <td>Ctrl / No</td>
        <td><code>0Dh</code>: <code>EHM</code>/<code>MR</code> + HMB descriptor list (CDW11–15); <code>21h</code>: CDQ config &amp; status (CDW11–12)</td>
        <td>NVMe 2.4 Fig.545 p.513 / Fig.508 p.482</td>
      </tr>
      <tr>
        <td class="k">FID 23h–25h</td>
        <td>Power Limit / Threshold / Measurement</td>
        <td>Subsys</td>
        <td><code>FID 23h</code> <strong>PROHIBITED</strong> (<code>NVMe-OPT-21</code>); <code>FID 24h</code> Power Threshold &amp; <code>25h</code> Measurement required</td>
        <td>OCP v2.8 §4.6, p.18 (<code>NVMe-OPT-18/19/21</code>)</td>
      </tr>
      <tr>
        <td class="k">FID C0h</td>
        <td>OCP Error / Event Injection</td>
        <td>Subsys / No</td>
        <td>32B entries (<code>ERRIE-1..4</code>), <code>EVTDEF-1..43</code> (<code>0001h</code> CPU Hang, <code>0003h</code> PLP, <code>000Dh</code> GC, <code>000Eh</code> Lat Spike, <code>0016h</code> Die Off, <code>0023h–0029h</code> New v2.8)</td>
        <td>OCP v2.8 §4.15.3 (Rec 1–4, Notif 0–3)</td>
      </tr>
      <tr>
        <td class="k">FID C2h / C6h</td>
        <td>EOL/PLP Failure Mode / PLP Interval</td>
        <td>Subsys / Save</td>
        <td><code>C2h</code> CDW11[31:30]: <code>01b</code> ROM (def), <code>10b</code> WTM on PLP/ROM EOL, <code>11b</code> Normal/ROM; <code>C6h</code> [31:16] min (def 15m)</td>
        <td>OCP v2.8 §4.15.5 / §4.15.13 p.193</td>
      </tr>
      <tr>
        <td class="k">FID C5h</td>
        <td>OCP Latency Monitor Configuration</td>
        <td>Ctrl / Save</td>
        <td>4 KiB <code>LMDS-1..12</code>: Bucket Timer, Thresholds <code>A&lt;B&lt;C&lt;D</code>, Debug Trigger, Enable, v2.8 <code>LMDS-12</code></td>
        <td>OCP v2.8 §4.15.11, p.190</td>
      </tr>
      <tr>
        <td class="k">FID C7h / C8h</td>
        <td>DSSD Power State / Telemetry Profile</td>
        <td>Subsys / Save</td>
        <td><code>C7h</code> CDW11[6:0]=Watts (<code>SDSSDPS-14</code>); <code>C8h</code> [7:0]=<code>TPS</code> + v2.8 <code>TDFHRSF</code>/<code>TDFHRSFV</code>/Disable; <code>CCh</code> Admin Hist</td>
        <td>OCP v2.8 §4.15.15–17, p.195–197</td>
      </tr>
      <tr>
        <td class="k">Ctx / Cls 05h</td>
        <td>Telemetry Contexts &amp; Boot Debug Class</td>
        <td>Telemetry</td>
        <td>Contexts: <code>6Dh</code> NSID, <code>6Eh</code> Ctrl ID, <code>6Fh</code> QID, <code>71h</code> FDP (v2.8); Boot <code>05h</code>: <code>0000h</code> Done, <code>0001h</code> FTL Load, <code>0002h</code> Rebuild Start, <code>0003h</code> Rebuild Done</td>
        <td>OCP v2.8 §4.9.12.2 / §4.9.15.2.6</td>
      </tr>
    </tbody>
  </table>

  <!-- A.3 Master PCIe 6.0, NVMe BAR0, I/O Opcodes, TCG Opal 2.30 & NVMe-MI 2.2 Identifiers -->
  <div class="avoid-break">
  <div class="sec-h"><span>A.3 Master PCIe 6.0, BAR0, Opcodes, TCG Opal 2.30 &amp; NVMe-MI 2.2</span> <span class="hint">Hardware Registers, Crypto UIDs &amp; OOB</span></div>

  <div class="grid-2">
    <div>
      <table class="dense" style="margin-top:0;">
        <thead>
          <tr>
            <th style="width:22%;">BAR0 / Opcode</th>
            <th style="width:26%;">Name / Size</th>
            <th style="width:52%;">Key Fields &amp; Normative Citation</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td class="k">00h / 08h</td>
            <td><code>CAP</code> (8B) / <code>VS</code> (4B)</td>
            <td><code>MQES</code>, <code>AMS</code>, <code>TO</code>, <code>DSTRD</code>[35:32], <code>CRMS</code> [NVMe 2.4 Fig.33/36]</td>
          </tr>
          <tr>
            <td class="k">14h / 1Ch</td>
            <td><code>CC</code> (4B) / <code>CSTS</code> (4B)</td>
            <td><code>CC.EN</code>, <code>CC.CRIME</code>, <code>CC.SHN</code>; <code>CSTS.RDY</code>, <code>CFS</code>, <code>SHST</code> [Fig.41–42, p.60–63]</td>
          </tr>
          <tr>
            <td class="k">20h</td>
            <td><code>NSSR</code> (4B)</td>
            <td>Write <code>4E564D65h</code> (<code>"NVMe"</code>) → Subsystem Reset [Fig.43, p.66]</td>
          </tr>
          <tr>
            <td class="k">24h / 28h / 30h</td>
            <td><code>AQA</code> / <code>ASQ</code> / <code>ACQ</code></td>
            <td>Admin Queue sizes (4B) &amp; 64-bit host base addresses [Fig.44–46, p.66–67]</td>
          </tr>
          <tr>
            <td class="k">38h–60h</td>
            <td>CMB Registers</td>
            <td><code>CMBLOC</code>(38h), <code>CMBSZ</code>(3Ch), <code>CMBMSC</code>(50h), <code>CMBSTS</code>(58h), <code>CMBEBS</code>(5Ch), <code>CMBSWTP</code>(60h) [Fig.47–55]</td>
          </tr>
          <tr>
            <td class="k">68h</td>
            <td><code>CRTO</code> (4B)</td>
            <td><code>CRWMT</code> (With Media) &amp; <code>CRIMT</code> (Indep. of Media) [Fig.57, p.73]</td>
          </tr>
          <tr>
            <td class="k">E00h–E18h</td>
            <td>PMR Registers</td>
            <td><code>PMRCAP</code>(E00h), <code>PMRCTL</code>(E04h), <code>PMRSTS</code>(E08h), <code>PMREBS</code>..<code>PMRMSCU</code>(E18h) [Fig.58–64, p.73–77]</td>
          </tr>
          <tr>
            <td class="k">1000h+</td>
            <td><code>SQyTDBL</code>/<code>CQyHDBL</code></td>
            <td>Offset <code>1000h + (2y × (4 &lt;&lt; CAP.DSTRD))</code> [NVMe PCIe 1.4 §3.1.2.1]</td>
          </tr>
          <tr>
            <td class="k">NVM I/O Ops</td>
            <td><code>CSI 00h</code> Opcodes</td>
            <td><code>01h</code> Write, <code>02h</code> Read, <code>05h</code> Compare, <code>08h</code> Write Zeroes, <code>09h</code> DSM/Dealloc, <code>19h</code> Copy [NVM 1.3 Fig.22]</td>
          </tr>
          <tr>
            <td class="k">Key Admin Ops</td>
            <td>Control &amp; Security</td>
            <td><code>24h</code> Lockdown [§5.2.16], <code>7Ch</code> Doorbell Buf Config [§5.3.5], <code>81h</code> Sec Send, <code>82h</code> Sec Recv [§5.2.28], Format [§5.2.11], Sanitize [§5.2.26–27]</td>
          </tr>
        </tbody>
      </table>
    </div>

    <div>
      <table class="dense" style="margin-top:0;">
        <thead>
          <tr>
            <th style="width:24%;">Domain / ID</th>
            <th style="width:24%;">Structure / Code</th>
            <th style="width:52%;">Exact Fields &amp; Normative Citation</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td class="k">PCIe 6.0 DevCtl</td>
            <td>Cap Offset <code>08h</code></td>
            <td><code>RO</code> Bit 4, <code>MPS</code> [7:5], <code>Ext Tag</code> Bit 8, <code>MRRS</code> [14:12] (128B–4096B) [PCIe 6.0 §7.5.3.4 p.958]</td>
          </tr>
          <tr>
            <td class="k">PCIe 6.0 Flit</td>
            <td>256-Byte Frame</td>
            <td><code>236B</code> TLP (0–235), <code>6B</code> DLP (236–241), <code>8B</code> CRC (242–249), <code>6B</code> FEC (250–255, 3-way GF(2⁸)) [§4.2.3.3 p.351]</td>
          </tr>
          <tr>
            <td class="k">PCIe Ext Caps</td>
            <td>Fabric / Security</td>
            <td><code>AER</code> §7.8.4 · <code>ACS</code> §7.7.11 p.1083 · <code>IDE</code> §6.33 p.862 / §7.9.26 · <code>SR-IOV</code> §9.3.3 p.1450 · <code>ATS/PRI</code> Ch.10 p.1469</td>
          </tr>
          <tr>
            <td class="k">TCG Protocols</td>
            <td><code>01h</code> / <code>02h</code> (<code>01h–06h</code>)</td>
            <td><code>01h</code> Level 0 Discovery (<code>ComID 0001h</code>), <code>02h</code> TPer/Comm; Dyn ComIDs <code>1000h–FFFFh</code> [TCG Core §3.3.6; Opal Table 14; OCP SEC-51]</td>
          </tr>
          <tr>
            <td class="k">TCG L0 Features</td>
            <td>Feature Codes</td>
            <td><code>0001h</code> TPer [Table 3], <code>0002h</code> Locking [Table 4], <code>0203h</code> Opal SSC V2 [Table 6]; MBR min 128 MB, min 8 Ranges [Table 44]</td>
          </tr>
          <tr>
            <td class="k">TCG Core UIDs</td>
            <td>SP &amp; Method UIDs</td>
            <td><code>SMUID</code> <code>00..00FF</code>; Admin SP <code>00000205_00000001</code>; <code>Activate</code> <code>..0203</code>, <code>Revert</code> <code>..0202</code>, <code>GenKey</code> <code>..0010</code>, <code>RevertSP</code> <code>..0011</code> [Opal Tables 18/21/37]</td>
          </tr>
          <tr>
            <td class="k">NVMe-MI 2.2</td>
            <td>OOB Opcodes</td>
            <td><code>01h</code> Subsys Health Poll (<code>NSHDS</code> Fig.105), <code>02h</code> Ctrl Health Poll (<code>CHSCF</code> Fig.97), <code>05h</code> VPD Rd, <code>06h</code> VPD Wr [Fig.68]; <code>AEM</code> <code>NMIMT=5h</code> [Fig.59 p.83]</td>
          </tr>
          <tr>
            <td class="k">NVMe-MI 2-Wire</td>
            <td>SMBus / I2C / I3C</td>
            <td>MCTP default 64B MTU; I3C <code>MDB AEh</code>, <code>DCR CCh</code> [Fig.119]; Basic Mgmt [App.A Fig.199]: <code>CTemp</code>(03), <code>PDLU</code>(04), <code>PEC</code>(07/31), <code>VID</code>(10:09), <code>SN</code>(30:11)</td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
  </div>

  <!-- A.4 Essential Formulas & Normative Spec Thresholds Pocket Card -->
  <div class="sec-h"><span>A.4 Pocket Reference — Essential Storage Equations &amp; Normative OCP v2.8 SLAs</span> <span class="hint">End-to-End Quick Check</span></div>
  <div class="grid-2">
    <div class="math-box">
      <div class="math-title">Core Performance, Link &amp; Endurance Equations</div>
      <div class="eq-line">Little's Law:     QD = IOPS × Avg_Latency   |   PCIe Tags ≥ (BW × RTT) / MRRS</div>
      <div class="eq-line">PCIe 6.0 Flit:    236 / 256 = 92.19% frame eff. @ 64 GT/s PAM4 (1b/1b)</div>
      <div class="eq-line">FDP Audited WAF:  WAF = MBMW / HBMW   (NVMe 2.4 Log 22h, Fig.300 p.295)</div>
      <div class="eq-line">SSD Endurance:    Years = [PEC × (1 + OP)] / (365 × DWPD × WAF)</div>
      <div class="eq-line">PLP Energy:       E_usable = ½ · C · (V_init² − V_min²) · η  ≥  P_flush · t_flush</div>
    </div>
    <div class="card tint-blue" style="margin:0;">
      <h4>Normative OCP DSSD v2.8 Hard SLA Thresholds</h4>
      <ul style="margin:2pt 0 0 0;padding-left:11pt;font-size:7.25pt;line-height:1.3;">
        <li><strong>UBER Reliability (<code>UBER-1</code>, §7.1):</strong> <code>&lt; 1 sector / 10¹⁸ bits</code> read (physical demo <code>&lt; 10⁻¹⁷</code> per JESD218B).</li>
        <li><strong>Watchdog Hang Recovery (<code>CRASH-5</code>, §7.4):</strong> Firmware/HW hang timeout <code>&lt; 2 seconds</code>.</li>
        <li><strong>Hitless Live FW Commit (<code>FWUP-7/30</code>, §4.11):</strong> Commit Action <code>011b</code> completes within <code>MTFA ≤ Ah (1.0 s)</code>.</li>
        <li><strong>Thermal Throttling (<code>TTHROTTLE-5..10</code>, §9.2):</strong> Engage at <code>77°C</code> (<code>WCTEMP 015Eh</code>), exit <code>&lt; 75°C</code>, critical shutdown <code>85°C</code> (<code>CCTEMP 0166h</code>).</li>
        <li><strong>PLP &amp; Telemetry Impact (<code>PLP-7</code> / <code>TEL-6</code>):</strong> 15-min default PLP health check (<code>0</code> I/O impact); Telemetry Area 1 <code>&lt; 1 ms</code> typ / <code>&lt; 5 ms</code> max.</li>
      </ul>
    </div>
  </div>
</section>
`;
}
