# ABU Robocon 2027 — Field Layout & Rule Reference (v1.1)

Sources verified:
- Official Rulebook v1.1 reference site: `https://robocon2027.netlify.app/`
- Official Rulebook v1.1 PDF: `https://robocon2027.netlify.app/robocon-2027-rulebook-v1.1.pdf`
- Existing local project template: `BR / 04 FAST` (`3d.html`, `field3d.html`, `app.js`, `BoxWithHole.FCStd`)

## Coordinate Convention (Meters, Right-Handed Y-Up)
- Origin `(0, 0, 0)` = center of Game Field on Ground Area surface (`y = 0`).
- `+X` = Storage Areas / Mustika Pillar side.
- `-X` = Start Zones / Ground Shared Area (Sky Block bank) side.
- `-Z` = **Red Team half**.
- `+Z` = **Blue Team half** (exact mirror across `z = 0`).

## Field Geometry (Exact Rulebook v1.1 + CAD-Derived Positions)
| Element | Size (m) | Center / Range (x, y, z) m | Notes |
|---|---|---|---|
| Game Field Interior | 11.00 × 11.00 | x ∈ [-5.5, 5.5], z ∈ [-5.5, 5.5] | Boundary kerb 0.10 thick × 0.12 high |
| Ground Area | 11.00 × 11.00 | y = 0.00 | Red (-z) RGB 240-210-210, Blue (+z) 170-210-230 |
| Level 1 (L1) | 6.00 × 6.00 | x, z ∈ [-3.0, 3.0], y_top = 0.60 | Red (-z) 235-180-160, Blue (+z) 150-215-220 |
| Level 2 (L2) Shared | 3.00 × 3.00 | x, z ∈ [-1.5, 1.5], y_top = 0.90 | Neutral RGB 190-190-185 |
| Transfer Area (TA) | 1.00 × 1.00 | (-1.30, 0.60, ±3.50) | Red 245-170-60, Blue 60-170-245 |
| Ground → L1 Stairs | 0.90 × 1.00 | x ∈ [-2.70, -1.80], \|z\| ∈ [3.0, 4.0] | 3 treads (0.30 deep, 0.15 rise each) + 4th riser to TA |
| Ground → L1 Ramp | 3.50 × 1.00 | x ∈ [-0.80, +2.70], \|z\| ∈ [3.0, 4.0] | Slopes y: 0.60 → 0.00 (9.73° grade) |
| L1 → L2 Stairs | 1.00 × 0.30 | x ∈ [-0.50, 0.50], \|z\| ∈ [1.50, 1.80] | Step height y = 0.75 (+0.15 above L1) |
| Start / Retry (Ground) | 0.70 × 0.70 | (-5.15, 0, ±5.15) & (-5.15, 0, ±4.35) | 2 per team (BR outer, TR inner) |
| L1 Retry Zone | 0.70 × 0.70 | (+2.65, 0.60, ±1.85) | 1 per team |
| Storage Area | 1.00 × 2.00 | (+5.00, 0, ±4.50) | 20 Earth Blocks per team (2×5×2 grid) |
| Ground Shared Area | 1.20 × 1.20 | (-4.25, 0, 0) | 12 Sky Blocks (v1.1 Fig. 4 5×5 layout) |
| Mustika Shared Area | 1.00 × 1.00 | (+4.25, 0, 0) | Cream pad RGB 245-240-200 |
| Mustika Pillar | Ø0.27 × 0.50 | (+4.25, 0..0.50, 0) | Cup Ø0.18 × 0.10 deep; ball center y ≈ 0.554 |
| Central Pillar | Ø0.27 × 0.80 | (0, 0.90..1.70, 0) | Cup Ø0.18 × 0.10 deep; ball center y ≈ 1.754 |
| L1 Shared Areas | 0.75 × 1.00 | (±2.625, 0.60, 0) | 2 cream pads |
| Building Spots (10) | 0.50 × 0.50 | 4 L1 Excl, 2 L1 Shared, 4 L2 Shared | Green RGB 40-100-50 |

### Building Spot Centers
- L1 Exclusive: `(-2.75, 0.60, -2.75)`, `(+2.75, 0.60, -2.75)`, `(-2.75, 0.60, +2.75)`, `(+2.75, 0.60, +2.75)`
- L1 Shared: `(-2.75, 0.60, 0)`, `(+2.75, 0.60, 0)`
- L2 Shared: `(-1.25, 0.90, -1.25)`, `(+1.25, 0.90, -1.25)`, `(-1.25, 0.90, +1.25)`, `(+1.25, 0.90, +1.25)`

### Center Divider Fence (0.05 thick × 0.18 high, z = 0)
- Ground: `x ∈ [-5.50, -4.85]`, `[-3.65, +3.75]`, `[+4.75, +5.50]`
- L1: `x ∈ [-2.25, -1.50]`, `[+1.50, +2.25]`

### L1 Perimeter Barrier (0.05 thick × 0.14 high, y = 0.60..0.74)
- Along `z = ±3.00`: `x ∈ [-3.00, -1.80]` and `[-0.80, +3.00]` (open at TA `[-1.80, -0.80]`)
- Along `x = ±3.00`: `z ∈ [-3.00, -0.50]` and `[+0.50, +3.00]` (open at L1 Shared `[-0.50, +0.50]`)

## Game Objects
- **Earth Block** (20/team = 40): `0.35 × 0.35 × 0.35 m`, `0.60 kg`, Red RGB `223-34-34` / Blue RGB `50-0-255`.
- **Sky Block** (12 shared): `0.20 × 0.20 × 0.20 m`, `0.22 kg`, one face Red, opposite face Blue, 4 neutral cream faces. Initial v1.1 Fig. 4 layout (all colored faces vertical):
  - `(0,0) +X`, `(0,2) +X`, `(0,4) -X`, `(1,1) +Z`, `(1,3) -Z`, `(2,0) -X`, `(2,4) +X`, `(3,1) -Z`, `(3,3) +Z`, `(4,0) +X`, `(4,2) -X`, `(4,4) -X`
- **Mustika** (1): Mikasa V300W volleyball, `Ø0.21 m`, `0.27 kg`, Yellow/Blue panels.

## Official Scoring & Rules (v1.1)
- Duration: `180 s`, never ends early.
- Carry limits: **TR ≤ 3 blocks**, **BR ≤ 2 blocks**.
- Allowed zones: TR = Ground + Ramp + TA (cannot place on TA while touching Ground per §3.4.5). BR = Start/Stairs/TA/L1/L2 (must be on L2 to place Sky Block on L2 tower per §3.5.4).
- Transfer points: `+5` per Earth/Sky block released completely inside TA (0 for Mustika).
- Complete Tower: `Earth (bottom) → Earth (middle) → Sky (top, team color UP)` on a Building Spot.
  - L1: `+10` / `+20` / `+40` (total `70`)
  - L2: `+20` / `+40` / `+80` (total `140`)
- Earth Block points lock to placing team; Sky Block points belong to team whose color faces UP at match end.
- **Sanctuary Mandate**: ≥ 2 Complete Towers simultaneously with ≥ 1 in L1 Shared or L2 Shared Area. Permanently unlocked once achieved.
- **Mustika**: `+250` if resting stably in Central Pillar cup at match end with Sanctuary Mandate fulfilled.
- End-of-match rule (§8.6.1): any object still held/touched by a robot at `0:00` scores `0`.
- Tie-breakers (§9.3): 1) Mustika enshrined → 2) Sky Blocks color-up → 3) Blocks on L2 → 4) Blocks on L1.

## Note on Mini ABU vs Official ABU Robocon 2027
The local PDF (`กติกา Mini abu อาชีวศึกษา ปี 2027`) is the Thai vocational Mini ABU subset (1 BR robot, 6×6m L1 field, 3 towers for Sanctuary Mandate). Per project specification, this full 3D simulator implements the **Official ABU Robocon 2027 V1.1** full rules (11×11m field, 4 robots TR+BR per team, Sanctuary Mandate ≥ 2 towers w/ ≥ 1 shared), while preserving the exact **BR / 04 FAST** 4-column sliding-beam robot architecture from the existing project as the Builder Robot model.
