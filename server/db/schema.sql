
-- Enable UUID generation
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- =========================================
-- 1. AREAS
-- Regions and sub-cities
-- =========================================

CREATE TABLE areas (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(120) NOT NULL,
    name_am VARCHAR(120),
    parent_id UUID REFERENCES areas(id) ON DELETE RESTRICT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (name, parent_id)
);

-- =========================================
-- 2. INCIDENT CATEGORIES
-- =========================================

CREATE TABLE incident_categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR(60) UNIQUE NOT NULL,
    name VARCHAR(120) NOT NULL,
    name_am VARCHAR(120),
    is_active BOOLEAN NOT NULL DEFAULT TRUE
);

-- =========================================
-- 3. ORGANIZATIONS
-- =========================================

CREATE TABLE organizations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(180) NOT NULL,
    description TEXT,
    contact_ciphertext BYTEA,
    verification_status VARCHAR(20) NOT NULL DEFAULT 'pending'
        CHECK (verification_status IN ('pending', 'verified', 'rejected')),
    is_available BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- =========================================
-- 4. ORGANIZATION SERVICES
-- =========================================

CREATE TABLE organization_services (
    organization_id UUID NOT NULL
        REFERENCES organizations(id) ON DELETE CASCADE,
    service_type VARCHAR(30) NOT NULL
        CHECK (service_type IN (
            'medical',
            'legal',
            'psychological',
            'shelter',
            'protection'
        )),
    PRIMARY KEY (organization_id, service_type)
);

-- =========================================
-- 5. ORGANIZATION AREAS
-- =========================================

CREATE TABLE organization_areas (
    organization_id UUID NOT NULL
        REFERENCES organizations(id) ON DELETE CASCADE,
    area_id UUID NOT NULL
        REFERENCES areas(id) ON DELETE RESTRICT,
    PRIMARY KEY (organization_id, area_id)
);

-- =========================================
-- 6. STAFF USERS
-- Organization staff, coordinators, administrators
-- =========================================

CREATE TABLE staff_users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID REFERENCES organizations(id) ON DELETE RESTRICT,
    full_name VARCHAR(120) NOT NULL,
    username VARCHAR(80) UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    role VARCHAR(30) NOT NULL
        CHECK (role IN ('organization_staff', 'coordinator', 'admin')),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CHECK (
        (role = 'organization_staff' AND organization_id IS NOT NULL)
        OR
        (role IN ('coordinator', 'admin') AND organization_id IS NULL)
    )
);

-- =========================================
-- 7. REPORTS
-- Anonymous survivor submissions
-- =========================================

CREATE TABLE reports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    case_code VARCHAR(30) UNIQUE NOT NULL,
    pin_hash TEXT NOT NULL,

    category_id UUID NOT NULL
        REFERENCES incident_categories(id) ON DELETE RESTRICT,

    area_id UUID NOT NULL
        REFERENCES areas(id) ON DELETE RESTRICT,

    description TEXT
        CHECK (description IS NULL OR LENGTH(description) <= 2000),

    language VARCHAR(5) NOT NULL DEFAULT 'am'
        CHECK (language IN ('am', 'en')),

    status VARCHAR(20) NOT NULL DEFAULT 'submitted'
        CHECK (status IN ('submitted', 'active', 'closed')),

    failed_pin_attempts INTEGER NOT NULL DEFAULT 0
        CHECK (failed_pin_attempts >= 0),

    locked_until TIMESTAMPTZ,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- =========================================
-- 8. REPORT SUPPORT NEEDS
-- One report can request multiple services
-- =========================================

CREATE TABLE report_support_needs (
    report_id UUID NOT NULL
        REFERENCES reports(id) ON DELETE CASCADE,

    service_type VARCHAR(30) NOT NULL
        CHECK (service_type IN (
            'medical',
            'legal',
            'psychological',
            'shelter',
            'protection',
            'unsure'
        )),

    PRIMARY KEY (report_id, service_type)
);

-- =========================================
-- 9. REFERRALS
-- One referral = one organization + one service
-- =========================================

CREATE TABLE referrals (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    report_id UUID NOT NULL
        REFERENCES reports(id) ON DELETE CASCADE,

    organization_id UUID NOT NULL
        REFERENCES organizations(id) ON DELETE RESTRICT,

    service_type VARCHAR(30) NOT NULL
        CHECK (service_type IN (
            'medical',
            'legal',
            'psychological',
            'shelter',
            'protection'
        )),

    status VARCHAR(30) NOT NULL DEFAULT 'pending_consent'
        CHECK (status IN (
            'pending_consent',
            'sent',
            'accepted',
            'declined',
            'in_progress',
            'resolved',
            'withdrawn'
        )),

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    UNIQUE (report_id, organization_id, service_type)
);

-- =========================================
-- 10. CONSENTS
-- Consent is specific to each organization
-- =========================================

CREATE TABLE consents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    report_id UUID NOT NULL
        REFERENCES reports(id) ON DELETE CASCADE,

    organization_id UUID NOT NULL
        REFERENCES organizations(id) ON DELETE RESTRICT,

    -- Example: ARRAY['area', 'description']
    fields_shared TEXT[] NOT NULL DEFAULT '{}',

    granted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    withdrawn_at TIMESTAMPTZ,

    CHECK (
        fields_shared <@ ARRAY[
            'area',
            'category',
            'description',
            'language'
        ]::TEXT[]
    ),

    UNIQUE (report_id, organization_id)
);

-- =========================================
-- 11. REFERRAL EVENTS
-- Keeps a history of referral status changes
-- =========================================

CREATE TABLE referral_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    referral_id UUID NOT NULL
        REFERENCES referrals(id) ON DELETE CASCADE,

    actor_id UUID REFERENCES staff_users(id) ON DELETE SET NULL,

    old_status VARCHAR(30),
    new_status VARCHAR(30) NOT NULL,

    note TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- =========================================
-- 12. COORDINATOR QUEUE
-- Stores unmatched cases for human review
-- =========================================

CREATE TABLE coordinator_queue (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    report_id UUID NOT NULL UNIQUE
        REFERENCES reports(id) ON DELETE CASCADE,

    reason VARCHAR(40) NOT NULL
        CHECK (reason IN (
            'no_matching_organization',
            'survivor_unsure',
            'manual_review'
        )),

    assigned_coordinator_id UUID
        REFERENCES staff_users(id) ON DELETE SET NULL,

    status VARCHAR(20) NOT NULL DEFAULT 'open'
        CHECK (status IN ('open', 'assigned', 'completed')),

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- =========================================
-- 13. AUDIT LOGS
-- Records sensitive staff actions
-- =========================================

CREATE TABLE audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    actor_id UUID REFERENCES staff_users(id) ON DELETE SET NULL,

    action VARCHAR(100) NOT NULL,
    target_type VARCHAR(50) NOT NULL,
    target_id UUID,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);



CREATE TABLE organization_users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    organization_id UUID NOT NULL
        REFERENCES organizations(id) ON DELETE CASCADE,

    email VARCHAR(255) NOT NULL UNIQUE,

    password_hash TEXT NOT NULL,

    role VARCHAR(30) NOT NULL DEFAULT 'staff'
        CHECK (role IN ('staff', 'coordinator', 'admin')),

    is_active BOOLEAN NOT NULL DEFAULT TRUE,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- =========================================
-- 14. INDEXES
-- Improve common lookup operations
-- =========================================

CREATE INDEX idx_reports_case_code
    ON reports(case_code);

CREATE INDEX idx_reports_area
    ON reports(area_id);

CREATE INDEX idx_referrals_report
    ON referrals(report_id);

CREATE INDEX idx_referrals_organization
    ON referrals(organization_id);

CREATE INDEX idx_referrals_status
    ON referrals(status);

CREATE INDEX idx_queue_status
    ON coordinator_queue(status);

CREATE INDEX idx_organizations_verification
    ON organizations(verification_status);

CREATE INDEX idx_staff_username
    ON staff_users(username);
