-- Run as schema owner after schema.sql. Provision these five NOLOGIN groups once per cluster.
-- Personal LOGIN roles and credentials are managed outside Git and the archive.
REVOKE ALL ON public.inquiries, public.inquiry_outbox, public.inquiry_limits FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO magnum_runtime, magnum_export, magnum_monitor, magnum_retention, magnum_backup;
GRANT SELECT, INSERT ON public.inquiries TO magnum_runtime;
GRANT SELECT, INSERT, UPDATE ON public.inquiry_outbox TO magnum_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.inquiry_limits TO magnum_runtime;
GRANT SELECT (id, created_ms, payload) ON public.inquiries TO magnum_export;
GRANT SELECT (recipient, attempts, due_ms, sent_ms) ON public.inquiry_outbox TO magnum_monitor;
GRANT SELECT (created_ms), DELETE ON public.inquiries TO magnum_retention;
GRANT SELECT ON public.inquiries, public.inquiry_outbox, public.inquiry_limits TO magnum_backup;
