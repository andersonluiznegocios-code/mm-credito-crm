-- =====================================================================
-- CADASTROS INICIAIS (podem ser editados depois em Configurações)
-- =====================================================================

-- Permissões padrão por perfil (master pode tudo e edita esta tabela)
insert into sis_permissoes (perfil, chave, permitido) values
  ('gerente','config',false),('gerente','usuarios',true),('gerente','esteira_mover',true),('gerente','esteira_devolver',true),
  ('gerente','contrato_editar',true),('gerente','contratos_ver_todos',true),('gerente','campanha_gerenciar',true),
  ('gerente','venda_cadastrar',true),('gerente','relatorios',true),('gerente','rotinas_editar',true),
  ('supervisor','config',false),('supervisor','usuarios',false),('supervisor','esteira_mover',true),('supervisor','esteira_devolver',true),
  ('supervisor','contrato_editar',true),('supervisor','contratos_ver_todos',true),('supervisor','campanha_gerenciar',true),
  ('supervisor','venda_cadastrar',true),('supervisor','relatorios',true),('supervisor','rotinas_editar',false),
  ('backoffice','config',false),('backoffice','usuarios',false),('backoffice','esteira_mover',false),('backoffice','esteira_devolver',true),
  ('backoffice','contrato_editar',false),('backoffice','contratos_ver_todos',true),('backoffice','campanha_gerenciar',false),
  ('backoffice','venda_cadastrar',false),('backoffice','relatorios',true),('backoffice','rotinas_editar',false),
  ('operador','config',false),('operador','usuarios',false),('operador','esteira_mover',false),('operador','esteira_devolver',false),
  ('operador','contrato_editar',false),('operador','contratos_ver_todos',false),('operador','campanha_gerenciar',false),
  ('operador','venda_cadastrar',true),('operador','relatorios',false),('operador','rotinas_editar',false)
on conflict do nothing;

insert into sis_esteiras (ordem, nome, cor, situacao_auto, exige_motivo) values
  (1,'01.SUPERVISÃO','#1f4fd1',null,false),
  (2,'02.DIGITAÇÃO','#2e7d32',null,false),
  (3,'03.PENDÊNCIA','#e0a100',null,true),
  (4,'04.BOLETO PENDENTE','#ef6c00',null,false),
  (5,'05.AUDITORIA','#6a1b9a',null,false),
  (6,'06.AGUARDANDO ANÁLISE','#0277bd',null,false),
  (7,'07.NOTA PROMISSÓRIA PENDENTE','#8d6e63',null,false),
  (8,'08.ASSINATURA','#00838f',null,false),
  (9,'09.PÓS VENDA','#5c6bc0',null,false),
  (10,'10.PAGAMENTO BOLETO','#f57c00',null,false),
  (11,'11.AGUARDANDO AVERBAÇÃO','#0097a7','em_averbacao',false),
  (12,'12.AGUARDANDO ANUÊNCIA','#7b1fa2',null,false),
  (13,'13.LIBERAÇÃO TROCO','#388e3c',null,false),
  (14,'14.OPERAÇÃO SUSPENSA','#757575',null,true),
  (15,'15.CANCELADOS','#c62828','cancelado',true),
  (16,'16.AVERBADO','#1b5e20','averbado',false),
  (17,'17.PROBLEMA AVERBAÇÃO','#d84315',null,true),
  (18,'18.AGUARDANDO CANCELAMENTO DO CARTÃO','#ad1457',null,false),
  (19,'19.AGUARDANDO APROVAÇÃO','#455a64',null,false),
  (20,'20.AGUARDANDO REPASSE CLIENTE','#827717',null,false)
on conflict (nome) do nothing;

insert into sis_tabulacoes (ordem, nome, cor, tipo) values
  (1,'Início de contato','#1f4fd1','inicio'),
  (2,'Caixa postal','#9e9e9e','sem_contato'),
  (3,'Não atende','#9e9e9e','sem_contato'),
  (4,'Telefone incorreto','#c62828','sem_contato'),
  (5,'Contato com terceiros','#8d6e63','sem_contato'),
  (6,'Negociando no WhatsApp','#2e7d32','agendar'),
  (7,'Retornar mais tarde','#0277bd','agendar'),
  (8,'Sem interesse','#6d4c41','encerrar'),
  (9,'Encerrar contato','#455a64','encerrar'),
  (10,'Venda realizada com sucesso','#e0a100','venda')
on conflict (nome) do nothing;

insert into sis_motivos_cancelamento (nome) values
  ('Cliente desistiu'),('Margem insuficiente'),('Saldo divergente'),('Recusado pelo banco'),('Documentação incompleta'),('Sem motivo')
on conflict (nome) do nothing;

insert into sis_tipos_contrato (nome) values
  ('Compra'),('Cartão benefício'),('Cartão de crédito'),('Margem livre'),('Refin'),('Portabilidade'),
  ('Portabilidade do Refin'),('Margem extra'),('Renovação'),('13º Salário'),('Empréstimo')
on conflict (nome) do nothing;

-- bancos onde a MM digita
insert into sis_bancos (nome, opera, credor) values
  ('NEO CRÉDITO',true,true),('FUTURO',true,true),('AMIGOZ',true,true),('DIGIMAIS',true,true),('CAPITAL',true,true),
  ('BMG',true,true),('SENFF',true,true),('DAYCOVAL',true,true),('BTW',true,false),('OCREDI',true,false)
on conflict (nome) do nothing;

-- credores comuns (dívidas que são compradas)
insert into sis_bancos (nome, opera, credor) values
  ('AMORTIZAÇÃO CB - PKL',false,true),('AMORTIZAÇÃO CB - MASTER',false,true),('AMORTIZAÇÃO CC - MASTER',false,true),
  ('AMORTIZAÇÃO CB - PAN',false,true),('AMORTIZAÇÃO CC - PAN',false,true),('AMORTIZAÇÃO CB - BMG',false,true),
  ('AMORTIZAÇÃO CC - BMG',false,true),('AMORTIZAÇÃO CB - DAYCOVAL',false,true),('AMORTIZAÇÃO CC - DAYCOVAL',false,true),
  ('AMORTIZAÇÃO CB - CAPITAL',false,true),('AMORTIZAÇÃO CC - CAPITAL',false,true),('AMORTIZAÇÃO CB - DIGIMAIS',false,true),
  ('AMORTIZAÇÃO CC - DIGIMAIS',false,true),('AMORTIZAÇÃO CB - SANTANDER',false,true),('AMORTIZAÇÃO CC - SANTANDER',false,true),
  ('AMORTIZAÇÃO CB - KEYPAY',false,true),('AMORTIZAÇÃO CB - MEU CASHCARD',false,true),('CREDCESTA',false,true),('M FÁCIL',false,true)
on conflict (nome) do nothing;

insert into sis_convenios (nome) values
  ('GOVERNO DE SÃO PAULO'),('SPPREV'),('IPREM'),('PREFEITURA DE SÃO PAULO'),('GOVERNO DE MINAS GERAIS - SEPLAG'),
  ('GOVERNO DE MINAS GERAIS - PMMG'),('GOVERNO DO MARANHÃO'),('GOVERNO DO AMAZONAS'),('GOVERNO DA PARAÍBA'),
  ('GOVERNO DO PARANÁ'),('GOVERNO DO RIO DE JANEIRO'),('PREFEITURA DE CAMPINAS'),('PREFEITURA DE FLORIANÓPOLIS'),
  ('PREFEITURA DE SOROCABA'),('PREFEITURA DE SANTOS'),('PREFEITURA DE GOIÂNIA'),('SIAPE')
on conflict (nome) do nothing;

insert into sis_checklist_itens (nome, ordem)
  select x.nome, x.ordem from (values ('RG ou CNH',1),('Comprovante de residência',2),('Contracheque 1',3),('Contracheque 2',4),('Contracheque 3',5),
  ('Extrato de margem',6),('Extrato de consignações',7),('Comprovante bancário da conta de destino',8),('Boleto de quitação',9)) x(nome, ordem)
  where not exists (select 1 from sis_checklist_itens);

insert into sis_premio_regras (nome, base, percentual, so_averbados)
  select 'Prêmio padrão (ajuste o percentual)', 'valor_producao', 0, true
  where not exists (select 1 from sis_premio_regras);

-- usuários do CRM antigo: o admin vira Master, os demais Operador
insert into sis_usuarios (id, nome, email, perfil, ativo)
  select p.id, trim(p.nome), u.email, case when p.role = 'admin' then 'master' else 'operador' end, p.ativo
  from profiles p join auth.users u on u.id = p.id
on conflict (id) do nothing;
