---
name: Clinical Prestige v2.0
version: "2.0"
description: Authoritative Design System for FamiDoc Pro — family healthcare platform built for clinical trust, clarity, and accessibility.
source_of_truth: famidoc-frontend/src/app/globals.css
colors:
  primary: "#0037c1"
  primary-hover: "#002c9a"
  primary-deep: "#00258b"
  primary-soft: "#eef2ff"
  on-primary: "#ffffff"
  background: "#ffffff"
  canvas: "#f5f6f8"
  surface-subtle: "#f8fafc"
  muted: "#f1f5f9"
  border: "#e2e8f0"
  border-strong: "#cbd5e1"
  foreground: "#0a1e30"
  foreground-secondary: "#334155"
  muted-foreground: "#475569"
  placeholder: "#94a3b8"
  success: "#03864b"
  success-subtle: "#ecfdf5"
  warning: "#fe8f1a"
  warning-text: "#ae5c04"
  warning-subtle: "#fff7ed"
  destructive: "#ba1a1a"
  destructive-subtle: "#fef2f2"
  info: "#0037c1"
  info-subtle: "#eef2ff"
  chart-1: "#0037c1"
  chart-2: "#00d3c7"
  chart-3: "#fe8f1a"
  chart-4: "#03864b"
  chart-5: "#ba1a1a"
typography:
  fontFamily: Be Vietnam Pro
  weights: [300, 400, 500, 600, 700]
  scale:
    display: { fontSize: 48px, lineHeight: 56px, fontWeight: 700, letterSpacing: "-0.02em" }
    headline: { fontSize: 24px, lineHeight: 32px, fontWeight: 600, letterSpacing: "-0.01em" }
    title: { fontSize: 18px, lineHeight: 24px, fontWeight: 500, letterSpacing: "0em" }
    body: { fontSize: 14px, lineHeight: 20px, fontWeight: 400, letterSpacing: "0em" }
    label: { fontSize: 12px, lineHeight: 16px, fontWeight: 600, letterSpacing: "0.02em" }
radius:
  sm: 6px
  md: 10px
  lg: 16px
  full: 9999px
spacing:
  xs: 4px
  sm: 8px
  md: 16px
  lg: 24px
  xl: 40px
control_heights:
  sm: 32px
  default: 36px
  lg: 40px
  xl: 48px
---

# FamiDoc Pro — Clinical Prestige v2.0 Design System

**Single Source of Truth** for all UI design and frontend implementation across `famidoc-frontend`.  
All CSS custom properties and Tailwind v4 `@theme inline` tokens are defined in `src/app/globals.css`.  
Do **not** invent ad-hoc Tailwind blue hues (`bg-blue-600`, `text-blue-600`) or use deprecated Material 3 / Clinical Sapphire tokens in new code.

---

## 1. Color System (28 Unified Semantic Tokens + 1 WCAG AA Warning Text Token)

### 1.1 Brand Primary — Medical Cobalt (5 Tokens)

| Token | CSS Variable | Hex | Usage |
| :--- | :--- | :--- | :--- |
| `primary` | `--primary` | `#0037c1` | Primary CTAs, active tabs, brand highlights, focus rings |
| `primary-hover` | `--primary-hover` | `#002c9a` | Hover state for primary buttons & interactive links |
| `primary-deep` | `--primary-deep` | `#00258b` | Pressed/active state for interactive controls only — **never** use as a full-bleed hero or header background |
| `primary-soft` | `--primary-soft` | `#eef2ff` | Soft tinted badges, selected row/nav fills, icon containers |
| `on-primary` | `--on-primary` | `#ffffff` | Text & icons placed on `primary`, `primary-hover`, or `primary-deep` |

### 1.2 Neutral & Surface (10 Tokens)

| Token | CSS Variable | Hex | Usage |
| :--- | :--- | :--- | :--- |
| `background` | `--background` | `#ffffff` | Pure white cards, dialogs, popovers, primary content surfaces |
| `canvas` | `--canvas` | `#f5f6f8` | App/dashboard page canvas behind white cards |
| `surface-subtle` | `--surface-subtle` | `#f8fafc` | Table headers, secondary panels, subtle hover areas |
| `muted` | `--muted` | `#f1f5f9` | Disabled surfaces, pill backgrounds, skeleton base |
| `border` | `--border` | `#e2e8f0` | Default dividers, card borders, input borders |
| `border-strong` | `--border-strong` | `#cbd5e1` | Hover input borders, emphasized dividers, checkboxes |
| `foreground` | `--foreground` | `#0a1e30` | Primary body copy, headings, high-contrast clinical ink |
| `foreground-secondary` | `--foreground-secondary` | `#334155` | Secondary copy, sidebar labels, form labels |
| `muted-foreground` | `--muted-foreground` | `#475569` | Captions, metadata, helper text, secondary table columns |
| `placeholder` | `--placeholder` | `#94a3b8` | Input placeholders, disabled icons |

### 1.3 Semantic Status (8 Tokens + 1 WCAG AA Warning Text Token)

| Token | CSS Variable | Hex | Usage |
| :--- | :--- | :--- | :--- |
| `success` | `--success` | `#03864b` | Verified status, completed exams, healthy vitals |
| `success-subtle` | `--success-subtle` | `#ecfdf5` | Success badge & alert backgrounds |
| `warning` | `--warning` | `#fe8f1a` | Warning accents, icons, borders, attention indicators |
| `warning-text` | `--warning-text` | `#ae5c04` | **WCAG AA** accessible text on light warning backgrounds (`#fff7ed` / `#ffffff`); `#b56004` is the high-contrast companion |
| `warning-subtle` | `--warning-subtle` | `#fff7ed` | Warning badge & banner backgrounds |
| `destructive` | `--destructive` | `#ba1a1a` | Errors, critical clinical alerts, destructive actions |
| `destructive-subtle` | `--destructive-subtle` | `#fef2f2` | Error alert & destructive banner backgrounds |
| `info` | `--info` | `#0037c1` | Informational notices, neutral guidance |
| `info-subtle` | `--info-subtle` | `#eef2ff` | Informational badge & callout backgrounds |

> **Accessibility Rule:** Never render `#fe8f1a` (`warning`) as small text on `#ffffff` or `#fff7ed` (fails WCAG AA contrast). Always use `text-warning-text` (`#ae5c04`) for warning text on light surfaces.
>
> **Hero & Page Header Surface Rule:** Public and detail page heroes (`/packages`, `/packages/[id]`, `/doctors`) **must** use the light clinical gradient (`bg-gradient-to-b from-primary-soft/80 via-surface-subtle to-background border-b border-border`) with `text-foreground` / `text-foreground-secondary`. **Never** use full-bleed saturated `primary` (`#0037c1`), `primary-deep` (`#00258b`), or ad-hoc dark cobalt gradients (`from-[#00288f]`) as hero backgrounds; reserve `primary` for badges, key metrics, and primary CTAs.

### 1.4 Chart Palette (5 Tokens)

| Token | CSS Variable | Hex | Semantic Role |
| :--- | :--- | :--- | :--- |
| `chart-1` | `--chart-1` | `#0037c1` | Primary metric / Medical Cobalt |
| `chart-2` | `--chart-2` | `#00d3c7` | Secondary metric / Clinical Teal |
| `chart-3` | `--chart-3` | `#fe8f1a` | Tertiary / Attention Amber |
| `chart-4` | `--chart-4` | `#03864b` | Positive / Clinical Green |
| `chart-5` | `--chart-5` | `#ba1a1a` | Critical / Alert Red |

---

## 2. Typography

- **Primary Font Family:** `Be Vietnam Pro` (weights `300`, `400`, `500`, `600`, `700`), loaded via `next/font/google` (`--font-be-vietnam-pro`) with Vietnamese diacritic optimization.
- **Numeric Tabular Alignment:** All clinical measurements, vitals, timestamps, IDs, and financial amounts **must** apply `tabular-nums` (or `.font-mono`, which maps to `Be Vietnam Pro` with `font-variant-numeric: tabular-nums`).

### 2.1 Type Scale (5 Levels)

| Role | Size / Line-Height | Weight | Tracking | Typical Usage |
| :--- | :--- | :--- | :--- | :--- |
| **Display** | `48px / 56px` | Bold (`700`) | `-2%` (`-0.02em`) | Landing hero headlines, marketing splash |
| **Headline** | `24px / 32px` | SemiBold (`600`) | `-1%` (`-0.01em`) | Page titles, modal/drawer headers, KPI hero values |
| **Title** | `18px / 24px` | Medium (`500`) | `0%` | Card titles, section headers, dialog titles |
| **Body** | `14px / 20px` | Regular (`400`) | `0%` | Standard UI text, forms, table cells, clinical notes |
| **Label** | `12px / 16px` | SemiBold (`600`) | `+2%` (`0.02em`) | Badges, uppercase table headers, metadata, helper labels |

### 2.2 Root `html` Font-Size Policy

`src/app/globals.css` currently sets `html { font-size: 17px; }` on mobile and `html { font-size: 18px; }` at `min-width: 768px` (`md`).  
- **Policy:** Keep this root font-size intact to preserve clinical legibility (especially for older family users) and prevent layout regressions across 200+ existing screens.
- **Developer Note:** Because `1rem` evaluates to `17px` (mobile) or `18px` (desktop) rather than `16px`, Tailwind `rem`-based spacing and typography utilities scale proportionally (~1.06×–1.125×). When pixel-exact dimensions are required (e.g., dense clinical tables or Figma handoff specs), verify rendered size at `18px` root or use explicit pixel utilities where necessary.

---

## 3. Shape, Spacing, Control Heights & Elevation

### 3.1 Border Radius (4 Levels)

| Level | Spec Value | Tailwind Class | Usage |
| :--- | :--- | :--- | :--- |
| `sm` | `6px` | `rounded-sm` / `rounded-[6px]` | Small badges, compact tags, checkboxes |
| `md` | `10px` | `rounded-md` | Default buttons, inputs, selects, dropdown items |
| `lg` | `16px` | `rounded-xl` (`16px` via `--radius-xl`) | Cards, dialogs, auth containers, modals |
| `full` | `9999px` | `rounded-full` | Avatars, status pills, circular icon buttons |

### 3.2 Spacing Scale (5 Core Steps)

| Token | Value | Usage |
| :--- | :--- | :--- |
| `xs` | `4px` | Tight icon-to-label gaps, inline badge padding |
| `sm` | `8px` | Form label-to-input gap, compact button groups |
| `md` | `16px` | Card internal padding (mobile), grid gutters, section gaps |
| `lg` | `24px` | Standard card padding (desktop), modal padding, major section spacing |
| `xl` | `40px` | Page-level vertical rhythm, landing section separation |

### 3.3 Control Heights (Buttons, Inputs, Selects)

| Size | Height | Tailwind | Usage |
| :--- | :--- | :--- | :--- |
| `sm` | `32px` | `h-8` | Compact table row actions, dense filters |
| `default` | `36px` | `h-9` | Standard dashboard buttons, inputs, selects |
| `lg` | `40px` | `h-10` | Emphasized form actions, modal primary CTAs |
| `xl` | `48px` | `h-12` (`<Button size="xl">`) | Auth forms (Login/Register/Reset) & Landing primary CTAs |

> Use `<Button size="xl">` from `src/components/ui/button.tsx` (`h-12 rounded-xl px-6 text-sm font-semibold`) for Auth and Landing CTAs instead of raw `<button>` elements.

### 3.4 Elevation & Glow Utilities

Defined in `src/app/globals.css`:
- `.shadow-glow-cobalt`: `0 0 35px -5px rgba(0, 55, 193, 0.35)` — Primary hero CTAs & featured cards.
- `.shadow-glow-amber`: `0 0 30px -5px rgba(250, 140, 22, 0.4)` — Highlighted alerts or promotional badges.
- `.shadow-glass`: `0 8px 32px 0 rgba(0, 37, 139, 0.08)` — Sticky glass headers, floating toolbars, elevated popovers.
- Standard cards rely on `border border-border` (`#e2e8f0`) on `bg-canvas` (`#f5f6f8`) with subtle `shadow-xs` / `shadow-sm` rather than heavy drop shadows.

---

## 4. Iconography

- **Standard Library:** `lucide-react` with default `strokeWidth={2}`.
- **Sizing:** `size-4` (`16px`) inside buttons and form controls; `size-5` (`20px`) for navigation items and section icons; `size-6` (`24px`) for empty-state or feature badges.
- **Deprecation:** `Material Symbols Outlined` (`.material-symbols-outlined` / `.material-symbols-filled`) is **deprecated** for all new code. Existing usages may remain until refactored, but every new component must use `lucide-react`.

---

## 5. Multi-Role Portal Policy

FamiDoc Pro serves **4 distinct portals** under one unified Clinical Prestige v2.0 visual language — never invent separate brand palettes per role:

| Portal | Primary Users | Navigation Pattern | Visual Differentiation |
| :--- | :--- | :--- | :--- |
| **Family** | Patients, household heads, caregivers | Top/bottom nav + spacious cards (`bg-canvas`) | Warm, approachable copy; prominent `xl` CTAs; simplified clinical metrics |
| **Doctor** | Family physicians, specialists | Left sidebar + clinical workspace | Higher information density, structured encounter wizards, `tabular-nums` vitals |
| **Facility** | Clinic managers, receptionists, coordinators | Left sidebar + operational tables & schedules | Staff/schedule management, legal verification banners, bulk import modals |
| **Admin** | Platform operators, medical auditors | Left sidebar + data tables & config consoles | Audit logs, telehealth governance, matching config, verification approval queues |

Role identity is communicated via portal badge labels, sidebar header context, and navigation IA — **not** by changing `--primary` (`#0037c1`).

---

## 6. Dark Mode Policy

- **Light-Only Product:** FamiDoc Pro is intentionally **Light-only** (`#ffffff` surfaces on `#f5f6f8` canvas, with `from-primary-soft/80 via-surface-subtle to-background` for page heroes).
- There is **no dark mode toggle**, no `.dark` theme override in `globals.css`, and no requirement to author `dark:*` variants in new components.
- Clinical documents, prescriptions, lab results, and elderly-friendly readability are optimized for high-contrast light mode.

---

## 7. Layout Grid & Breakpoints

- **Container Width:** Primary public/landing and centered dashboard content uses `max-w-7xl` (`1280px`) with responsive horizontal padding (`px-4 sm:px-6 lg:px-8`).
- **Breakpoints (Tailwind Standard):**
  - `sm`: `640px` — Large phones
  - `md`: `768px` — Tablets (root `html` font-size steps from `17px` to `18px`; sidebar/table transitions)
  - `lg`: `1024px` — Desktop (persistent left sidebar in Doctor/Facility/Admin portals)
  - `xl`: `1280px` — Wide desktop (`max-w-7xl` container ceiling)
- **Responsive Data Lists (`responsive-data-list`):** Data-heavy views must render structured `<table>` layouts on `md+` viewports and collapse gracefully into stacked summary cards on `< md` mobile viewports — avoid forcing horizontal scroll for primary clinical actions.

---

## 8. Z-Index Scale

Use a deterministic z-index hierarchy to prevent overlapping overlays:

| Layer | Z-Index | Usage |
| :--- | :--- | :--- |
| Base content | `z-0` | Normal document flow, cards, tables |
| Sticky headers / table headers | `z-10` – `z-20` | Sticky section bars, pinned table headers |
| App header & Sidebar | `z-30` | Top navigation bar, fixed portal sidebar |
| Dropdowns & Popovers | `z-40` | Menus, date pickers, comboboxes, tooltips |
| Modals, Drawers & Dialogs | `z-50` | Radix Dialog, Sheet, AlertDialog, Command palette |
| Toasts & Critical System Alerts | `z-[60]` | Sonner toasts, session-expiry / emergency banners |

---

## 9. System States

Every interactive screen and data region must explicitly handle all 4 states:

1. **Empty State:** Centered icon container (`bg-primary-soft text-primary` or `bg-muted text-muted-foreground`), clear title (`Title` scale), concise explanation (`Body` in `text-muted-foreground`), and a single primary action (`<Button>`) when the user can create/add data.
2. **Loading / Skeleton State:** Match the final content geometry using `bg-muted animate-pulse rounded-md` skeletons. Never flash a blank white screen or raw `"Loading..."` text.
3. **Error State:** Inline field errors use `text-destructive` (`#ba1a1a`) with `aria-invalid="true"`. Section/page errors use `bg-destructive-subtle border border-destructive/20 text-destructive` with a clear retry `<Button variant="outline">`.
4. **Verification Gates:** Unverified Doctors or Facilities (e.g., pending medical license / legal documents) display a persistent top banner (`bg-warning-subtle border border-warning/30 text-warning-text`) clearly stating what is restricted and linking directly to the verification upload flow.

---

## 10. Accessibility (WCAG 2.2 AA)

- **Contrast Ratios:** Normal text ≥ `4.5:1`, large text (≥ 18px bold / ≥ 24px regular) and UI controls ≥ `3:1`.
  - `#0a1e30` on `#ffffff` = `16.8:1` (AAA)
  - `#475569` on `#ffffff` = `7.5:1` (AAA)
  - `#0037c1` on `#ffffff` = `8.6:1` (AAA)
  - `#ae5c04` (`warning-text`) on `#fff7ed` = `5.0:1` (AA)
  - `#ba1a1a` on `#ffffff` = `6.4:1` (AA)
  - `#03864b` on `#ffffff` = `4.6:1` (AA)
- **Mobile Touch Targets:** All interactive controls on mobile viewports must meet a minimum `44×44px` hit area (via button height or transparent touch padding) to comply with WCAG 2.2 Target Size & clinical ergonomics.
- **Focus Visible:** Never remove focus outlines. All interactive primitives use `focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:border-ring`.
- **Semantics & Screen Readers:** Icon-only buttons require `aria-label`; forms associate `<label htmlFor>` with inputs; dynamic status updates use `aria-live="polite"` (or `assertive` for errors).

---

## 11. Medical & Financial Data Formatting

Always apply `tabular-nums` to all numeric columns, vitals, and prices:

| Data Type | Format Standard | Example |
| :--- | :--- | :--- |
| **Date** | `dd/MM/yyyy` (Vietnamese standard) | `02/12/2026` |
| **Date & Time** | `HH:mm · dd/MM/yyyy` (24-hour) | `14:30 · 02/12/2026` |
| **Currency (VNĐ)** | Dot thousands separator + `VNĐ` (or `đ`) | `1.250.000 VNĐ` |
| **Blood Pressure** | `Systolic/Diastolic mmHg` | `120/80 mmHg` |
| **Heart Rate** | `bpm` | `72 bpm` |
| **Temperature** | `°C` (1 decimal) | `36.8 °C` |
| **SpO₂** | `%` | `98%` |
| **Weight / Height** | `kg` / `cm` | `64.5 kg` / `168 cm` |

---

## 12. Deprecation Map (Legacy Tokens → v2.0 Unified Tokens)

Legacy aliases remain defined in `src/app/globals.css` strictly for backward compatibility. **Never use deprecated tokens in new or modified files.**

| Deprecated Legacy Token / Class | Unified v2.0 Replacement | Notes |
| :--- | :--- | :--- |
| `bg-blue-600`, `hover:bg-blue-700`, `text-blue-600` | `bg-primary`, `hover:bg-primary-hover`, `text-primary` | Off-brand Tailwind default blue |
| `bg-blue-50`, `border-blue-100` | `bg-primary-soft`, `border-border` | Use Medical Cobalt soft tint |
| `primary-container` (`#0037c1`) | `primary` (`#0037c1`) | Unified primary token |
| `primary` (`#00258b` in v1) | `primary-deep` (`#00258b`) | Deep cobalt shade |
| `text-on-surface`, `text-on-background`, `text-clinical-ink` | `text-foreground` (`#0a1e30`) | Unified primary text |
| `text-on-surface-variant`, `text-clinical-slate` | `text-muted-foreground` (`#475569`) | Unified secondary/muted text |
| `bg-surface-container-lowest` | `bg-background` (`#ffffff`) | Pure white surface |
| `bg-dashboard-canvas` | `bg-canvas` (`#f5f6f8`) | App/dashboard canvas |
| `bg-mist`, `bg-surface-container-low` | `bg-surface-subtle` (`#f8fafc`) or `bg-muted` (`#f1f5f9`) | Subtle/muted surfaces |
| `border-outline-variant`, `border-clinical-hairline` | `border-border` (`#e2e8f0`) | Default border |
| `border-outline` | `border-border-strong` (`#cbd5e1`) | Strong border |
| `bg-clinical-blue`, `bg-clinical-blue-dark` | `bg-primary`, `bg-primary-deep` | Retired Clinical Sapphire palette |
| `text-error`, `bg-error`, `bg-error-container` | `text-destructive`, `bg-destructive`, `bg-destructive-subtle` | Unified error tokens |
| `text-success-text` | `text-success` (`#03864b`) | Unified success token |
| `bg-secondary-container` (`#fe8f1a`) | `bg-warning` (`#fe8f1a`) | Unified warning accent |
| `text-secondary-text` / `text-secondary-contrast` | `text-warning-text` (`#ae5c04`) | WCAG AA warning text |
| `.material-symbols-outlined` / `.material-symbols-filled` | `lucide-react` (`strokeWidth={2}`) | Unified iconography |
