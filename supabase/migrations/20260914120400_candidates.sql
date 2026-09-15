-- =============================================================================
-- 20260914120400_candidates.sql
-- Candidatos, documentos (CV), chunks vectoriales e historial de pipeline.
-- Notas: memory/05-Modelo-Datos/Candidatos/*.md · memory/05-Modelo-Datos/IA/Tabla_Vector_Indexes.md
--        memory/07-IA-y-Vectores/Contrato_Pinecone.md
-- =============================================================================

-- ── platform.vector_indexes (antes de los chunks, que la referencian) ────────
create table platform.vector_indexes (
  id              uuid primary key default gen_random_uuid(),
  provider        text not null default 'pinecone',
  index_name      text not null,
  dimension       integer not null,
  metric          text not null,
  embedding_model text not null,
  cloud_region    text not null,
  status          text not null default 'active',
  created_at      timestamptz not null default now(),
  constraint vector_indexes_index_name_key unique (index_name),
  constraint vector_indexes_provider check (provider in ('pinecone')),
  constraint vector_indexes_dimension_positive check (dimension > 0),
  constraint vector_indexes_metric check (metric in ('cosine', 'dotproduct', 'euclidean')),
  constraint vector_indexes_status check (status in ('active', 'building', 'deprecated'))
);
comment on table platform.vector_indexes is 'Registro de índices vectoriales (re-indexado blue/green). Nota: Tabla_Vector_Indexes.';

create unique index vector_indexes_single_active_uidx
  on platform.vector_indexes (provider)
  where status = 'active';

-- ── public.candidates ────────────────────────────────────────────────────────
create table public.candidates (
  id               uuid primary key default gen_random_uuid(),
  tenant_id        uuid not null references public.tenants (id) on delete cascade,
  full_name        text not null,
  email            extensions.citext,
  phone            text,
  source           text not null default 'upload',
  pipeline_stage   public.pipeline_stage not null default 'new',
  stage_changed_at timestamptz not null default now(),
  uploaded_by      uuid references auth.users (id) on delete set null,
  expires_at       timestamptz,
  legacy_mongo_id  text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint candidates_tenant_id_id_key unique (tenant_id, id),
  constraint candidates_legacy_mongo_id_key unique (legacy_mongo_id),
  constraint candidates_full_name_length check (char_length(full_name) between 1 and 200),
  constraint candidates_email_format check (email is null or email::text ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  constraint candidates_phone_length check (phone is null or char_length(phone) <= 40),
  constraint candidates_source check (source in ('upload', 'demo_seed', 'import', 'api'))
);
comment on table public.candidates is 'Candidato del pool del tenant. Datos de IA en candidate_analyses (3NF). Nota: Tabla_Candidatos.';

-- ── public.candidate_documents ───────────────────────────────────────────────
create table public.candidate_documents (
  id                 uuid primary key default gen_random_uuid(),
  tenant_id          uuid not null,
  candidate_id       uuid not null,
  storage_bucket     text not null default 'cvs',
  storage_path       text not null,
  original_filename  text not null,
  mime_type          text not null default 'application/pdf',
  size_bytes         bigint not null,
  sha256             text not null,
  processing_status  public.processing_status not null default 'uploaded',
  extraction_method  text,
  extracted_text     text,
  text_char_count    integer,
  extraction_version smallint not null default 1,
  uploaded_by        uuid references auth.users (id) on delete set null,
  created_at         timestamptz not null default now(),
  constraint candidate_documents_tenant_id_id_key unique (tenant_id, id),
  constraint candidate_documents_tenant_id_candidate_key unique (tenant_id, id, candidate_id),
  constraint candidate_documents_tenant_sha256_key unique (tenant_id, sha256),
  constraint candidate_documents_storage_path_key unique (storage_path),
  constraint candidate_documents_candidate_fk foreign key (tenant_id, candidate_id)
    references public.candidates (tenant_id, id) on delete cascade,
  constraint candidate_documents_storage_path_prefix
    check (storage_path like (tenant_id::text || '/' || candidate_id::text || '/%')),
  constraint candidate_documents_filename_length check (char_length(original_filename) <= 255),
  constraint candidate_documents_mime_type check (mime_type in ('application/pdf')),
  constraint candidate_documents_size_positive check (size_bytes > 0),
  constraint candidate_documents_sha256_format check (sha256 ~ '^[0-9a-f]{64}$'),
  constraint candidate_documents_char_count check (text_char_count is null or text_char_count >= 0),
  constraint candidate_documents_extraction_version check (extraction_version > 0)
);
comment on table public.candidate_documents is 'CV en Storage + texto extraído completo (solo backend lo lee). Nota: Tabla_Candidate_Documents.';

-- ── public.candidate_document_chunks ─────────────────────────────────────────
create table public.candidate_document_chunks (
  id                 uuid primary key default gen_random_uuid(),
  tenant_id          uuid not null,
  document_id        uuid not null,
  candidate_id       uuid not null,
  chunk_index        integer not null,
  char_start         integer not null,
  char_end           integer not null,
  token_count        integer not null,
  content_sha256     text not null,
  vector_index_id    uuid not null references platform.vector_indexes (id) on delete restrict,
  pinecone_vector_id text not null,
  sync_status        public.sync_status not null default 'pending',
  synced_at          timestamptz,
  sync_error         text,
  created_at         timestamptz not null default now(),
  constraint chunks_pinecone_vector_id_key unique (pinecone_vector_id),
  constraint chunks_document_chunk_key unique (document_id, chunk_index),
  constraint chunks_document_fk foreign key (tenant_id, document_id, candidate_id)
    references public.candidate_documents (tenant_id, id, candidate_id) on delete cascade,
  constraint chunks_chunk_index_non_negative check (chunk_index >= 0),
  constraint chunks_char_range check (char_start >= 0 and char_end > char_start),
  constraint chunks_token_count check (token_count between 1 and 256),
  constraint chunks_content_sha256_format check (content_sha256 ~ '^[0-9a-f]{64}$'),
  constraint chunks_vector_id_format check (
    pinecone_vector_id = ('cand#' || candidate_id::text || '#doc#' || document_id::text || '#chunk#' || chunk_index::text)
  )
);
comment on table public.candidate_document_chunks is 'Chunks (offsets) ↔ vectores Pinecone. Nota: Tabla_Candidate_Document_Chunks.';

-- ── public.candidate_stage_events ────────────────────────────────────────────
create table public.candidate_stage_events (
  id               bigint generated always as identity primary key,
  tenant_id        uuid not null,
  candidate_id     uuid not null,
  from_stage       public.pipeline_stage,
  to_stage         public.pipeline_stage not null,
  reason           text not null default 'manual',
  email_message_id uuid,  -- FK compuesta agregada en 20260914120600_interviews_email.sql
  actor_user_id    uuid references auth.users (id) on delete set null,
  created_at       timestamptz not null default now(),
  constraint stage_events_candidate_fk foreign key (tenant_id, candidate_id)
    references public.candidates (tenant_id, id) on delete cascade,
  constraint stage_events_reason check (reason in (
    'manual', 'created', 'auto_reject', 'email_interview', 'email_rejection',
    'interview_update', 'import', 'system'
  ))
);
comment on table public.candidate_stage_events is 'Historial de pipeline_stage. Solo lo escribe un trigger (R1). Nota: Tabla_Candidate_Stage_Events.';
