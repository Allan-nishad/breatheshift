# BreatheShift Scientific Methodology

## 1. Exposure Proxy Calculations (`src/domain/impact/exposure.ts`)

- **Basic concentration-time exposure proxy:**
  $$E = \sum (C \times \Delta t)$$
  where $C$ is hourly PM2.5 ($\mu\text{g/m}^3$) and $\Delta t$ is duration in hours.
- **Activity-weighted exposure proxy:**
  $$W = \sum (C \times F_{\text{micro}} \times F_{\text{activity}} \times \Delta t)$$
- **Microenvironment Assumptions ($F_{\text{micro}}$):** `outdoor_general: 1.0`, `roadside: 1.25`, `indoor_room: 0.65`, `indoor_filtered: 0.25`, `vehicle_cabin: 0.70`.
- **Exertion Assumptions ($F_{\text{activity}}$):** `resting: 0.8`, `indoor_work: 1.0`, `indoor_household: 1.2`, `walking: 1.8`, `vehicle_travel: 1.0`, `outdoor_exercise: 2.6`, `vigorous_exercise: 3.4`.
- **Missing Data & Measured Indoor PM2.5:** Missing hourly PM2.5 (`null`) is never treated as zero; `completenessRatio` is reported explicitly. If measured indoor PM2.5 is provided for an indoor activity, it is used directly without applying outdoor infiltration $F_{\text{micro}}$.

## 2. Multi-Member Routine Optimizer (`src/domain/optimization/optimizer.ts`)

- **Algorithm:** Bounded discrete-slot beam search (`slotStepMinutes = 30`, `beamWidth = 8`, `maxIterations = 250`).
- **Objective Function:**
  $$\text{Score} = w_E \frac{W}{W_{\text{ref}}} + w_C \frac{\text{CO}_2\text{e}}{C_{\text{ref}}} + w_D \frac{\Delta t}{180} + w_B \frac{\text{Cost}}{B_{\text{ref}}}$$
  with positive minimum reference floors to prevent division by zero.
- **Hard Constraints (`src/domain/routines/validator.ts`):** Fixed commitments, durations, permissible time windows, per-member non-overlap, shared-resource capacity, activity dependencies, budget limits, and prohibited alternatives.

## 3. Transport Emissions & Community Impact

- **Operational Emission Factors (kg CO2e/passenger-km):** `none/walk/cycle: 0`, `metro: 0.035`, `two_wheeler: 0.062`, `shared_carpool: 0.085`, `bus: 0.089`, `car_ev: 0.095`, `car_petrol: 0.171`.
- **Scope:** Direct operational emissions only (excludes vehicle manufacturing lifecycle).
- **Community Multiplier (`src/domain/community/calculator.ts`):** Quantifies hypothetical avoided vehicle-km and CO2e; explicitly notes that avoided CO2e does not directly translate to a specific local AQI drop.

## 4. Evidence Registry (`src/domain/evidence/registry.ts`)

Curated entries: `WHO_AQG_2021`, `EPA_PM_BASICS`, `EPA_INDOOR_AIR`, `CPCB_AQI_PORTAL`, `OPEN_METEO_AQ`, `DEFRA_GHG_FACTORS`.
