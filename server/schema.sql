CREATE TABLE users (
  id SERIAL PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  email VARCHAR(255) UNIQUE NOT NULL,
  password VARCHAR(255) NOT NULL,
  role VARCHAR(50) NOT NULL CHECK (role IN ('admin','rb_officer','pgrc_officer','bureau_officer','regional_officer','senior_management')),
  bureau_cell VARCHAR(100),
  region VARCHAR(100),
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE institutions (
  id SERIAL PRIMARY KEY,
  aicte_id VARCHAR(100) UNIQUE NOT NULL,
  name VARCHAR(255) NOT NULL,
  address TEXT,
  region VARCHAR(100),
  state VARCHAR(100),
  type VARCHAR(100),
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE complaints (
  id SERIAL PRIMARY KEY,
  case_id VARCHAR(100) UNIQUE NOT NULL,
  institution_id INTEGER REFERENCES institutions(id),
  date_of_receipt DATE NOT NULL,
  category VARCHAR(100) NOT NULL,
  description TEXT,
  complainant_name VARCHAR(255),
  complainant_contact VARCHAR(255),
  assigned_bureau VARCHAR(100) NOT NULL,
  assigned_officer INTEGER REFERENCES users(id),
  status VARCHAR(50) DEFAULT 'pending' CHECK (
    status IN ('pending','under_process','transferred','escalated','disposed')
  ),
  priority VARCHAR(20) DEFAULT 'normal' CHECK (priority IN ('low','normal','high','urgent')),
  expected_disposal_date DATE,
  last_action TEXT,
  next_action TEXT,
  last_action_date TIMESTAMP,
  submitted_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE action_history (
  id SERIAL PRIMARY KEY,
  complaint_id INTEGER REFERENCES complaints(id) ON DELETE CASCADE,
  action_type VARCHAR(50) NOT NULL,
  action_description TEXT NOT NULL,
  performed_by INTEGER REFERENCES users(id),
  bureau VARCHAR(100),
  remarks TEXT,
  document_url VARCHAR(500),
  document_name VARCHAR(255),
  new_status VARCHAR(50),
  performed_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE overlap_flags (
  id SERIAL PRIMARY KEY,
  complaint_id_1 INTEGER REFERENCES complaints(id),
  complaint_id_2 INTEGER REFERENCES complaints(id),
  institution_id INTEGER REFERENCES institutions(id),
  match_type VARCHAR(20) DEFAULT 'exact',
  detected_at TIMESTAMP DEFAULT NOW(),
  is_resolved BOOLEAN DEFAULT FALSE,
  resolved_at TIMESTAMP,
  resolved_by INTEGER REFERENCES users(id),
  resolution_note TEXT
);

CREATE TABLE notifications (
  id SERIAL PRIMARY KEY,
  user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  message TEXT NOT NULL,
  type VARCHAR(50),
  complaint_id INTEGER REFERENCES complaints(id),
  is_read BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE INDEX idx_complaints_institution ON complaints(institution_id);
CREATE INDEX idx_complaints_status ON complaints(status);
CREATE INDEX idx_complaints_bureau ON complaints(assigned_bureau);
CREATE INDEX idx_action_history_complaint ON action_history(complaint_id);
CREATE INDEX idx_overlap_institution ON overlap_flags(institution_id);
CREATE INDEX idx_institutions_name_trgm ON institutions USING GIN(name gin_trgm_ops);
CREATE INDEX idx_notifications_user ON notifications(user_id);
