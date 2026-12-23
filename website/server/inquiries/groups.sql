-- Once per fresh PostgreSQL cluster, as a role administrator. No login or credential is created here.
CREATE ROLE magnum_runtime NOLOGIN;
CREATE ROLE magnum_export NOLOGIN;
CREATE ROLE magnum_monitor NOLOGIN;
CREATE ROLE magnum_retention NOLOGIN;
CREATE ROLE magnum_backup NOLOGIN;
