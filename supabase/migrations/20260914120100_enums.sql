-- =============================================================================
-- 20260914120100_enums.sql
-- Enums del sistema. Nota: memory/05-Modelo-Datos/Enums.md
-- =============================================================================

create type public.tenant_kind         as enum ('personal', 'organization');
create type public.tenant_status       as enum ('active', 'suspended', 'pending_deletion');
create type public.tenant_role         as enum ('owner', 'admin', 'recruiter', 'viewer');
create type public.membership_status   as enum ('invited', 'active', 'suspended');
create type public.processing_status   as enum ('uploaded', 'extracting', 'extracted', 'extraction_failed');
create type public.fit_tier            as enum ('high', 'medium', 'low');
create type public.pipeline_stage      as enum ('new', 'shortlisted', 'interview', 'offer', 'hired', 'rejected', 'auto_rejected', 'archived');
create type public.ai_feature          as enum ('cv_scoring', 'versus', 'digital_twin', 'dashboard_assistant', 'embedding');
create type public.ai_request_status   as enum ('succeeded', 'failed', 'rate_limited', 'blocked', 'timeout');
create type public.conversation_kind   as enum ('digital_twin', 'dashboard_assistant');
create type public.message_role        as enum ('user', 'assistant', 'system');
create type public.sync_status         as enum ('pending', 'synced', 'failed', 'pending_delete');
create type public.subscription_status as enum ('on_trial', 'active', 'paused', 'past_due', 'unpaid', 'cancelled', 'expired');
create type public.email_status        as enum ('queued', 'sending', 'sent', 'delivered', 'bounced', 'failed', 'suppressed');
create type public.interview_status    as enum ('proposed', 'scheduled', 'completed', 'cancelled', 'no_show');
create type public.quota_metric        as enum ('cv_uploads', 'ai_dashboard_queries', 'twin_messages', 'comparisons', 'emails_sent');
create type public.reset_interval      as enum ('never', 'monthly');
