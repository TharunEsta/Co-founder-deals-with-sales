PRAGMA journal_mode = WAL;

CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS founder_profile (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  founder_name TEXT NOT NULL,
  company_name TEXT NOT NULL,
  website TEXT NOT NULL,
  emails_json TEXT NOT NULL,
  phone TEXT NOT NULL,
  services_json TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS memory_entries (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  tags_json TEXT NOT NULL DEFAULT '[]',
  source_ref TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS conversations (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  tone TEXT NOT NULL,
  summary TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS messages (
  id TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL,
  role TEXT NOT NULL,
  content TEXT NOT NULL,
  metadata_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (conversation_id) REFERENCES conversations (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS companies (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  niche TEXT NOT NULL,
  website TEXT,
  city TEXT,
  country TEXT,
  source TEXT,
  company_size TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS leads (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL,
  owner_id TEXT NOT NULL DEFAULT 'tharun',
  name TEXT,
  role TEXT,
  email TEXT,
  phone TEXT,
  contact_path TEXT NOT NULL,
  score INTEGER NOT NULL DEFAULT 0,
  priority TEXT NOT NULL DEFAULT 'LOW',
  priority_score REAL NOT NULL DEFAULT 0,
  escalation_level TEXT NOT NULL DEFAULT 'normal',
  deal_narrative TEXT NOT NULL DEFAULT '',
  flags_json TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL,
  deal_stage TEXT NOT NULL DEFAULT 'new',
  expected_value INTEGER NOT NULL DEFAULT 0,
  deal_value INTEGER NOT NULL DEFAULT 0,
  win_probability REAL NOT NULL DEFAULT 0.15,
  pipeline_value INTEGER NOT NULL DEFAULT 0,
  follow_up_due_date TEXT,
  follow_up_due_at TEXT,
  last_contacted_at TEXT,
  stage_entered_at TEXT,
  meeting_scheduled_at TEXT,
  proposal_sent_at TEXT,
  closed_at TEXT,
  follow_up_count INTEGER NOT NULL DEFAULT 0,
  outbound_count INTEGER NOT NULL DEFAULT 0,
  stuck_reason TEXT,
  recommended_next_step TEXT,
  primary_channel TEXT,
  next_action TEXT,
  next_action_due_at TEXT,
  founder_notes TEXT NOT NULL DEFAULT '',
  pitch_angle TEXT,
  pitch_text TEXT,
  why_relevant TEXT,
  signal_summary TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (company_id) REFERENCES companies (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS lead_research (
  id TEXT PRIMARY KEY,
  lead_id TEXT NOT NULL,
  industry TEXT,
  company_summary TEXT,
  main_problem TEXT,
  business_needs_json TEXT NOT NULL DEFAULT '[]',
  website_quality_score INTEGER,
  growth_signals_json TEXT NOT NULL DEFAULT '[]',
  tech_pain_indicators_json TEXT NOT NULL DEFAULT '[]',
  budget_fit TEXT,
  pitch_recommendation TEXT,
  proposal_recommendation TEXT,
  solution_name TEXT,
  solution_features_json TEXT NOT NULL DEFAULT '[]',
  solution_price_range TEXT,
  solution_service_line TEXT,
  next_best_action TEXT,
  extraction_source TEXT,
  rationale TEXT,
  has_website INTEGER NOT NULL DEFAULT 0,
  website_url TEXT,
  has_phone INTEGER NOT NULL DEFAULT 0,
  has_email INTEGER NOT NULL DEFAULT 0,
  review_count INTEGER NOT NULL DEFAULT 0,
  rating REAL NOT NULL DEFAULT 0,
  business_category TEXT,
  business_location TEXT,
  lead_potential TEXT,
  opportunity_type TEXT,
  qualification_score INTEGER NOT NULL DEFAULT 0,
  recommended_pitch TEXT,
  website_flags_json TEXT NOT NULL DEFAULT '[]',
  website_findings_json TEXT NOT NULL DEFAULT '[]',
  opportunity_signals_json TEXT NOT NULL DEFAULT '[]',
  buying_signals_json TEXT NOT NULL DEFAULT '[]',
  operational_signals_json TEXT NOT NULL DEFAULT '[]',
  recommended_actions_json TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (lead_id) REFERENCES leads (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS outreach_sequences (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  channel TEXT NOT NULL,
  description TEXT,
  steps_json TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS outreach_messages (
  id TEXT PRIMARY KEY,
  lead_id TEXT NOT NULL,
  channel TEXT NOT NULL,
  subject TEXT,
  body TEXT NOT NULL,
  status TEXT NOT NULL,
  approved_by_user INTEGER NOT NULL DEFAULT 0,
  personalization_summary TEXT,
  sent_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (lead_id) REFERENCES leads (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS deals (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL,
  lead_id TEXT,
  title TEXT NOT NULL,
  status TEXT NOT NULL,
  estimated_value INTEGER NOT NULL DEFAULT 0,
  close_probability REAL NOT NULL DEFAULT 0,
  next_step TEXT,
  due_date TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (company_id) REFERENCES companies (id) ON DELETE CASCADE,
  FOREIGN KEY (lead_id) REFERENCES leads (id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS tasks (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  kind TEXT NOT NULL,
  status TEXT NOT NULL,
  priority TEXT NOT NULL,
  due_date TEXT,
  linked_entity_type TEXT,
  linked_entity_id TEXT,
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS activity_events (
  id TEXT PRIMARY KEY,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  event_type TEXT NOT NULL,
  payload_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS daily_snapshots (
  date TEXT PRIMARY KEY,
  revenue_gap INTEGER NOT NULL DEFAULT 0,
  pipeline_value INTEGER NOT NULL DEFAULT 0,
  meetings_booked INTEGER NOT NULL DEFAULT 0,
  proposals_sent INTEGER NOT NULL DEFAULT 0,
  outreach_count INTEGER NOT NULL DEFAULT 0,
  notes TEXT
);
