# Vanta Architecture

## Mission
Vanta is a local-first desktop revenue operating system for Revanta AI Services. It combines founder strategy, CRM discipline, outreach execution, and workbook-based operating visibility into one Electron application that runs on the founder's laptop.

## System Architecture
- Desktop shell: Electron main process for IPC, local services, browser handoff, and filesystem access.
- Frontend: React + TypeScript + Tailwind CRM/dashboard workspace focused on daily founder usage.
- Persistence: SQLite as the source of truth for leads, research, outreach, tasks, and dashboard metrics.
- Workbook sync: `src/main/services/sheet-service.ts` keeps `~/Documents/Vanta/vanta-leads.xlsx` synced on every lead and outreach mutation.
- AI layer: Ollama for optional local reasoning and copy refinement, with deterministic fallbacks so core CRM flows keep working even when a model is unavailable.
- Execution layer: Gmail and WhatsApp draft opening through the OS browser, never auto-sending.

## Folder Structure
- `electron/`
  - `main.ts`: window boot, database init, workbook init, IPC routing
  - `preload.ts`: secure renderer API bridge
- `src/main/`
  - `db/`: schema, migrations, SQLite bootstrap
  - `services/`
    - `sheet-service.ts`: workbook lifecycle and row sync
    - `lead-service.ts`: lead CRUD + task sync + workbook sync
    - `intelligence-service.ts`: company analysis + solution mapping persistence
    - `outreach-service.ts`: pitch generation, send flow, follow-ups, reply tracking
    - `growth-engine/`
      - `analyzer.ts`
      - `solution-engine.ts`
      - `pitch-engine.ts`
      - `followup-engine.ts`
      - `execution-engine.ts`
    - `ai/`: local model provider adapters
- `src/renderer/`
  - `components/crm/`: sales operating console
  - `components/dashboard/`: founder dashboard
  - `components/layout/`, `components/ui/`
- `src/shared/`
  - `models.ts`: canonical app contracts
  - `ipc.ts`: renderer/main API surface

## Database Schema
- `companies`: account-level company identity and website/location context
- `leads`: contact-level CRM state, pipeline value, next action, pitch text, last contact, channel
- `lead_research`: latest account intelligence, pain detection, solution recommendation, proposal direction
- `outreach_messages`: generated drafts and send/reply state
- `tasks`: follow-up task mirror for founder accountability
- `activity_events`: outreach event audit trail
- `founder_profile`, `memory_entries`, `conversations`, `messages`, `deals`, `daily_snapshots`: broader Vanta operating memory

## UI Screens
1. Dashboard
2. CRM
3. Outreach Desk
4. Founder Chat
5. Lead Generation
6. Product Builder
7. Reports
8. Settings

## MVP Roadmap
1. Phase 1: desktop shell, dashboard, CRM, workbook sync, account analysis, pitch execution
2. Phase 2: lead generation, source ingestion, richer follow-up sequencing, proposal exports
3. Phase 3: browser automation, reporting center, voice layer, local reminders
4. Phase 4: packaging, installer, startup optimization, permission hardening, telemetry-free diagnostics

## Build Order
1. Stabilize canonical contracts in `src/shared`
2. Make SQLite the source of truth for revenue workflows
3. Add workbook sync with deterministic row matching
4. Add intelligence engine and Revanta solution mapping
5. Add outreach generation and draft execution
6. Wire CRM and dashboard to real data
7. Add exports, automation, and packaging polish
