# Vanta Architecture Blueprint

## Product Positioning

Vanta is a local-first desktop operating system for a founder. It combines strategic advisory, sales execution, CRM discipline, and operating cadence into one application that runs on the founder's laptop and stays useful offline after setup.

Target company:

- Founder: Tharun
- Business: Revanta AI Services
- Mission: increase lead flow, pipeline velocity, proposal conversion, accountability, and execution quality

## Non-Negotiable Product Principles

- Local-first by default: all core workflows operate on-device with SQLite-backed storage
- Offline-resilient: after local model setup, chat, memory, dashboard, and CRM work without cloud dependency
- Human-in-the-loop: automation drafts and prepares, but never auto-sends messages
- Revenue-weighted UX: every screen should surface next-best actions tied to pipeline and growth
- Modular architecture: AI provider, scraping, automation, CRM, and reporting remain swappable subsystems

## Technical Architecture

### Desktop Shell

- Electron for Windows-first production packaging and mature local automation integration
- `main` process owns database, provider orchestration, filesystem access, and Playwright tasks
- `preload` exposes a narrow secure IPC contract
- `renderer` hosts the founder-facing React application

### Frontend

- React + TypeScript
- Tailwind CSS for velocity and polished dark-mode design system
- Custom component primitives aligned with shadcn-style patterns without over-coupling to a generator
- App shell optimized around persistent navigation, dashboard intelligence, and rapid action taking

### Application Services

- `ai`: local provider abstraction for Ollama first, LM Studio optional
- `memory`: structured founder profile, conversation summaries, fact extraction, and searchable notes
- `crm`: lead, company, outreach, task, and pipeline services
- `automation`: browser preparation flows, follow-up queues, and safe execution checks
- `reporting`: pipeline snapshots, proposal context packs, daily/weekly summaries

### Data Layer

- SQLite as the primary local system of record
- WAL mode for reliability and responsive concurrent reads
- JSON fields where flexibility matters, normalized tables where analytics and workflow state matter
- Schema versioning via SQL migrations

### AI Layer

- Provider interface supports:
  - chat completion
  - structured extraction
  - summarization
  - ranking and scoring
- Initial provider targets:
  - Ollama
  - LM Studio compatibility adapter later
- Model routing strategy:
  - default strategist model for founder chat
  - lighter model for lead scoring and summarization
  - user-configurable profiles in settings

### Security

- Context isolation enabled in Electron
- renderer has no raw Node access
- local secrets store reserved for future encrypted credentials
- explicit consent required for browser execution and message sending

## Core Bounded Contexts

### 1. Founder OS

Primary surfaces:

- strategic chat
- daily priorities
- accountability prompts
- decision support

Key outputs:

- decisions
- plans
- summaries
- tasks

### 2. Growth Engine

Primary surfaces:

- lead discovery queues
- lead scoring
- niche targeting
- outreach angle recommendations

Key outputs:

- qualified leads
- recommended pitches
- target lists

### 3. Sales OS

Primary surfaces:

- CRM pipeline
- follow-up management
- proposals
- objection handling
- close planning

Key outputs:

- replies
- meetings
- proposals sent
- revenue tracked

### 4. Product Strategy

Primary surfaces:

- niche SaaS opportunities
- MVP scoping
- pricing recommendations
- PRD generation

Key outputs:

- product briefs
- scope docs
- landing page drafts

## Folder Structure

```text
Vanta/
├─ docs/
│  └─ architecture.md
├─ electron/
│  ├─ main.ts
│  └─ preload.ts
├─ src/
│  ├─ main/
│  │  ├─ db/
│  │  │  ├─ client.ts
│  │  │  ├─ migrations.ts
│  │  │  └─ schema.sql
│  │  ├─ services/
│  │  │  ├─ ai/
│  │  │  │  ├─ ollama-provider.ts
│  │  │  │  └─ provider.ts
│  │  │  ├─ founder-memory-service.ts
│  │  │  └─ workspace-service.ts
│  │  └─ seeds/
│  │     └─ founder-profile.ts
│  ├─ renderer/
│  │  ├─ app/
│  │  │  ├─ App.tsx
│  │  │  ├─ data.ts
│  │  │  └─ types.ts
│  │  ├─ components/
│  │  │  ├─ layout/
│  │  │  ├─ dashboard/
│  │  │  ├─ crm/
│  │  │  └─ ui/
│  │  ├─ lib/
│  │  │  └─ cn.ts
│  │  ├─ styles/
│  │  │  └─ globals.css
│  │  └─ main.tsx
│  └─ shared/
│     ├─ ipc.ts
│     └─ models.ts
├─ index.html
├─ package.json
├─ tailwind.config.ts
├─ tsconfig.json
├─ tsconfig.electron.json
└─ vite.config.ts
```

## Database Schema

### Core Tables

- `app_settings`: provider, theme, startup behavior, automation preferences
- `founder_profile`: founder identity and business baseline memory
- `memory_entries`: extracted facts, summaries, goals, objections, strategy notes
- `conversations`: chat sessions with mode and tone
- `messages`: user and assistant messages linked to conversations
- `companies`: unique businesses and accounts
- `leads`: qualified people or opportunities under a company
- `lead_research`: raw discovery evidence, pain signals, scoring rationale
- `outreach_sequences`: reusable sequence templates
- `outreach_messages`: draft or approved messages per lead and channel
- `deals`: pipeline-level commercial opportunities
- `tasks`: founder and follow-up tasks
- `activity_events`: timeline for replies, status changes, proposals, meetings
- `daily_snapshots`: startup dashboard metrics by day

### Modeling Choices

- `companies`, `leads`, and `deals` stay separate so Vanta can support multi-contact accounts and pipeline forecasting
- `memory_entries` acts as a searchable business brain with tags and source links
- `activity_events` provides the immutable audit trail for accountability and analytics

## MVP Roadmap

### Phase 1: Founder Core

- desktop shell
- chat workspace
- founder memory
- daily dashboard
- app settings and model switching

### Phase 2: Revenue Engine

- lead workspace
- CRM pipeline
- outreach draft generation
- follow-up queues
- metrics and response tracking

### Phase 3: Execution Layer

- Playwright-powered browser preparation
- proposal and report exports
- local voice integrations
- advanced reminders and automations

### Phase 4: Hardening

- Windows installer
- performance optimization
- migration resilience
- import/export and backup

## UI Screens

- Launch dashboard
- Founder chat
- Lead finder
- CRM pipeline
- Outreach studio
- Deal room
- Product builder
- Accountability tracker
- Reports center
- Settings and model management

## Step-by-Step Build Order

1. Establish shared domain model, IPC contract, and SQLite schema
2. Create Electron shell with secure preload boundary
3. Build premium founder dashboard shell with persistent navigation
4. Add founder profile seed and memory service
5. Build chat interface with local provider abstraction
6. Add CRM entities, views, and pipeline analytics
7. Add outreach draft generation and approval workflow
8. Introduce lead research pipeline and scoring engine
9. Add Playwright browser preparation flows
10. Add exports, packaging, and performance tuning

## Why This Architecture Wins

- Fast iteration: React renderer and Electron services can evolve independently
- Local trust: founder data, deal context, and business IP remain on-device
- Revenue leverage: product structure keeps dashboard, CRM, outreach, and strategy tightly connected
- Production readiness: schema, IPC, services, and feature modules are clean enough to scale into a long-lived internal operating system

