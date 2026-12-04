-- Ranking de vendas do dia + foto e frase do operador (aplicado no Supabase em 04/12/2026)
alter table sis_usuarios add column if not exists foto_url text;
alter table sis_usuarios add column if not exists frase_ranking text;
-- funções sis_salvar_meu_perfil(text,text) e sis_ranking_dia(date), bucket público 'sis-fotos'
-- (ver migration "ranking_vendas_dia" no projeto Supabase)
