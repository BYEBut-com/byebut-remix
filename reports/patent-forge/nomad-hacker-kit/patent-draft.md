# System and method for monthly-cost-dynamic with prior-art differentiation and cryptographic claim synthesis

## Abstract

A computer-implemented system and method directed to monthly-cost-dynamic implemented across 47 source units in 1 file(s) under `app/nomad-kit`, evaluated for non-obviousness against a prior-art corpus (novelty delta 1.00) and classified under CPC/IPC (G06F 11/30, G06F 8/30), with claims synthesized under USPTO/EPO conventions and sealed by a SHA-256 repository-state anchor.

## Background

The present disclosure relates generally to automated intellectual-property generation from source code, and more particularly to local-first systems that extract technical invariants, evaluate their non-obviousness against prior art, and synthesize patent claims with cryptographic priority anchoring.

## Summary

The disclosed subject matter comprises the technical units clustered under `app/nomad-kit`: 47 public-layer invariants whose aggregate novelty score is 0.45, including the most novel functions, data structures and interfaces driving the claimed method and system.

## Detailed Description

## Detailed Description — Invention Cluster

### `NomadKit` (Function, novelty 0.45)

`function NomadKit() {`

File: `app/nomad-kit/page.tsx`

### `[activeTab, setActiveTab]` (Function, novelty 0.45)

`[activeTab, setActiveTab] = useState<'planner' | 'calculator'>('planner')`

File: `app/nomad-kit/page.tsx`

### `[plan, setPlan]` (Function, novelty 0.45)

`[plan, setPlan] = useState<NomadPlan | null>(null)`

File: `app/nomad-kit/page.tsx`

### `[loading, setLoading]` (Function, novelty 0.45)

`[loading, setLoading] = useState(false)`

File: `app/nomad-kit/page.tsx`

### `[climate, setClimate]` (Function, novelty 0.45)

`[climate, setClimate] = useState<string>('Warm and Humid')`

File: `app/nomad-kit/page.tsx`

### `[selectedActivities, setSelectedActivities]` (Function, novelty 0.45)

`[selectedActivities, setSelectedActivities] = useState<string[]>(['Co-working'])`

File: `app/nomad-kit/page.tsx`

### `[travelStyle, setTravelStyle]` (Function, novelty 0.45)

`[travelStyle, setTravelStyle] = useState<TravelStyle>('Mid-range')`

File: `app/nomad-kit/page.tsx`

### `[tripDuration, setTripDuration]` (Function, novelty 0.45)

`[tripDuration, setTripDuration] = useState<number>(3)`

File: `app/nomad-kit/page.tsx`

### `[targetMonthlyBudget, setTargetMonthlyBudget]` (Function, novelty 0.45)

`[targetMonthlyBudget, setTargetMonthlyBudget] = useState<number>(1800)`

File: `app/nomad-kit/page.tsx`

### `[convertAmount, setConvertAmount]` (Function, novelty 0.45)

`[convertAmount, setConvertAmount] = useState<number>(1000)`

File: `app/nomad-kit/page.tsx`

### `[sourceCurrency, setSourceCurrency]` (Function, novelty 0.45)

`[sourceCurrency, setSourceCurrency] = useState<string>('USD')`

File: `app/nomad-kit/page.tsx`

### `[originCity, setOriginCity]` (Function, novelty 0.45)

`[originCity, setOriginCity] = useState<string>('New York')`

File: `app/nomad-kit/page.tsx`

### `[includeFlight, setIncludeFlight]` (Function, novelty 0.45)

`[includeFlight, setIncludeFlight] = useState<boolean>(false)`

File: `app/nomad-kit/page.tsx`

### `[travelerName, setTravelerName]` (Function, novelty 0.45)

`[travelerName, setTravelerName] = useState<string>('')`

File: `app/nomad-kit/page.tsx`

### `[departureMonth, setDepartureMonth]` (Function, novelty 0.45)

`[departureMonth, setDepartureMonth] = useState<string>('')`

File: `app/nomad-kit/page.tsx`



## Claims

1. A computer-implemented method for monthly-cost-dynamic (a) performing { breakdown: dynamicBreakdown, totalCost: dynamicTotal, monthlyCost: dynamicMonthly }; (b) performing [targetMonthlyBudget, setTargetMonthlyBudget]; (c) performing getDynamicBreakdownAndTotal; (d) performing [includeFlight, setIncludeFlight]; (e) performing monthlyCost; (f) performing [plan, setPlan]; and (g) performing generatePlan

2. A system for monthly-cost-dynamic comprising (a) a processing engine

3. A non-transitory computer-readable medium storing instructions that, when executed by one or more processors, cause the one or more processors to perform operations comprising the method of claim 1 for monthly-cost-dynamic

4. The method of claim 1, wherein the method further comprises a function `NomadKit` implemented in typescript source (`app/nomad-kit/page.tsx`), operative features including nomad, kit

5. The method of claim 1, wherein the method further comprises a function `[activeTab, setActiveTab]` implemented in typescript source (`app/nomad-kit/page.tsx`), operative features including [active, tab, ,

6. The method of claim 1, wherein the method further comprises a function `[plan, setPlan]` implemented in typescript source (`app/nomad-kit/page.tsx`), operative features including [plan,, set, plan

7. The method of claim 1, wherein the method further comprises a function `[loading, setLoading]` implemented in typescript source (`app/nomad-kit/page.tsx`), operative features including [loading,, set, loading

8. The method of claim 1, wherein the method further comprises a function `[climate, setClimate]` implemented in typescript source (`app/nomad-kit/page.tsx`), operative features including [climate,, set, climate

9. The method of claim 1, wherein the method further comprises a function `[selectedActivities, setSelectedActivities]` implemented in typescript source (`app/nomad-kit/page.tsx`), operative features including [selected, activities, ,

## Enablement Analysis

Sufficient for PHOSITA implementation: **YES**

- ⚠️ Independent claim body is thin — add more limitations.
- ⚠️ Independent claim body is thin — add more limitations.
- ⚠️ No pseudocode/algorithm section — enablement risk under § 112(a).
- ✅ 3 independent claim(s) define the monopoly perimeter.
- ✅ Claim categories cover method, system and computer-readable medium.
- ✅ Independent claim recites a detailed limitation set.
- ✅ 6 dependent claims provide fallback positions.
- ✅ Detailed description anchors 28 extracted code units.
- ✅ Abstract within 150-word limit (49 words).
- ✅ 173 public-layer units support the claimed subject matter.
