-- O pg_net ficou no schema public; o Supabase recomenda o schema extensions.
-- O pg_net não aceita SET SCHEMA, então sai e volta. O job do cron chama net.http_post,
-- que continua no schema net.
drop extension if exists pg_net;
create extension pg_net with schema extensions;
