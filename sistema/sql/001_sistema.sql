-- =====================================================================
-- MM CRÉDITO — SISTEMA DE GESTÃO (esteiras, contratos, campanhas)
-- Tabelas com prefixo sis_ para conviver com o CRM atual sem conflito.
-- =====================================================================

-- ---------------------------------------------------------------------
-- USUÁRIOS, PERFIS E PERMISSÕES
-- ---------------------------------------------------------------------
create table if not exists sis_usuarios (
  id uuid primary key references auth.users(id) on delete cascade,
  nome text not null,
  email text,
  perfil text not null default 'operador'
    check (perfil in ('master','gerente','supervisor','backoffice','operador')),
  equipe text,
  ativo boolean not null default true,
  criado_em timestamptz not null default now()
);

create table if not exists sis_permissoes (
  perfil text not null,
  chave text not null,
  permitido boolean not null default false,
  primary key (perfil, chave)
);

create or replace function sis_meu_perfil() returns text
language sql stable security definer set search_path = public as $$
  select perfil from sis_usuarios where id = auth.uid() and ativo
$$;

create or replace function sis_ativo() returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from sis_usuarios where id = auth.uid() and ativo)
$$;

-- master pode tudo; os outros perfis seguem a tabela sis_permissoes
create or replace function sis_pode(p_chave text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(
    (select true from sis_usuarios u where u.id = auth.uid() and u.ativo and u.perfil = 'master'),
    (select p.permitido from sis_permissoes p join sis_usuarios u on u.perfil = p.perfil
      where u.id = auth.uid() and u.ativo and p.chave = p_chave),
    false)
$$;

-- ---------------------------------------------------------------------
-- CADASTROS DE APOIO
-- ---------------------------------------------------------------------
create table if not exists sis_bancos (
  id serial primary key,
  nome text not null unique,
  opera boolean not null default false,   -- banco em que a MM digita contratos
  credor boolean not null default true,   -- aparece como credor (dívida a quitar)
  ativo boolean not null default true
);

create table if not exists sis_convenios (
  id serial primary key,
  nome text not null unique,
  ativo boolean not null default true
);

create table if not exists sis_tipos_contrato (
  id serial primary key,
  nome text not null unique,
  ativo boolean not null default true
);

create table if not exists sis_tabelas (
  id serial primary key,
  banco_id int not null references sis_bancos(id),
  convenio_id int references sis_convenios(id),  -- nulo = vale para todos os convênios
  produto text not null default 'cartao_beneficio'
    check (produto in ('cartao_credito','cartao_beneficio','emprestimo')),
  nome text not null,
  ativo boolean not null default true
);

create table if not exists sis_tabela_prazos (
  id serial primary key,
  tabela_id int not null references sis_tabelas(id) on delete cascade,
  prazo int not null,
  fator numeric(14,10),
  comissao_pct numeric(6,2),
  unique (tabela_id, prazo)
);

create table if not exists sis_esteiras (
  id serial primary key,
  ordem int not null,
  nome text not null unique,
  cor text not null default '#1f4fd1',
  situacao_auto text check (situacao_auto in ('iniciado','em_averbacao','averbado','cancelado')),
  exige_motivo boolean not null default false,
  ativo boolean not null default true
);

create table if not exists sis_esteira_responsaveis (
  esteira_id int references sis_esteiras(id) on delete cascade,
  usuario_id uuid references sis_usuarios(id) on delete cascade,
  primary key (esteira_id, usuario_id)
);

create table if not exists sis_motivos_cancelamento (
  id serial primary key,
  nome text not null unique,
  ativo boolean not null default true
);

create table if not exists sis_tabulacoes (
  id serial primary key,
  ordem int not null default 0,
  nome text not null unique,
  cor text not null default '#7a8199',
  tipo text not null default 'sem_contato'
    check (tipo in ('inicio','sem_contato','agendar','encerrar','venda')),
  ativo boolean not null default true
);

create table if not exists sis_checklist_itens (
  id serial primary key,
  nome text not null,
  banco_id int references sis_bancos(id),
  convenio_id int references sis_convenios(id),
  obrigatorio boolean not null default true,
  ordem int not null default 0,
  ativo boolean not null default true
);

create table if not exists sis_rotinas (
  id serial primary key,
  convenio_id int not null references sis_convenios(id),
  banco_id int not null references sis_bancos(id),
  texto text not null default '',
  atualizado_por uuid references sis_usuarios(id),
  atualizado_em timestamptz not null default now(),
  unique (convenio_id, banco_id)
);

create table if not exists sis_premio_regras (
  id serial primary key,
  nome text not null,
  base text not null default 'valor_producao' check (base in ('valor_producao','liberacao','total')),
  percentual numeric(6,2) not null default 0,
  so_averbados boolean not null default true,
  ativo boolean not null default true
);

-- ---------------------------------------------------------------------
-- CLIENTES E VÍNCULOS (matrícula por convênio)
-- ---------------------------------------------------------------------
create table if not exists sis_clientes (
  id bigserial primary key,
  cpf text not null unique,
  nome text,
  nascimento date,
  telefones text[] not null default '{}',
  email text,
  cadastro jsonb not null default '{}'::jsonb,   -- cadastro operacional completo
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create table if not exists sis_vinculos (
  id bigserial primary key,
  cliente_id bigint not null references sis_clientes(id) on delete cascade,
  convenio_id int not null references sis_convenios(id),
  matricula text not null default '',
  orgao text,
  margem_cartao_credito numeric(12,2) not null default 0,
  margem_cartao_beneficio numeric(12,2) not null default 0,
  margem_emprestimo numeric(12,2) not null default 0,
  senha text,
  atualizado_por uuid references sis_usuarios(id),
  atualizado_em timestamptz not null default now(),
  unique (cliente_id, convenio_id, matricula)
);

create table if not exists sis_credores (
  id bigserial primary key,
  vinculo_id bigint not null references sis_vinculos(id) on delete cascade,
  produto text not null check (produto in ('cartao_credito','cartao_beneficio','emprestimo')),
  banco_nome text not null,
  numero_contrato text,
  parcelas_pendentes int,
  parcelas_pagas int,
  prestacao numeric(12,2) not null default 0,
  saldo_devedor numeric(12,2) not null default 0,
  criado_em timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- CAMPANHAS / FUNIL / SORTEIO
-- ---------------------------------------------------------------------
create table if not exists sis_campanhas (
  id serial primary key,
  nome text not null,
  categoria text,
  descricao text,
  convenio_id int references sis_convenios(id),
  sorteio_ativo boolean not null default true,
  max_tentativas int not null default 5,
  horas_retorno int not null default 2,   -- sem contato: volta pra fila depois de X horas
  concluida boolean not null default false,
  criado_em timestamptz not null default now()
);

create table if not exists sis_campanha_operadores (
  campanha_id int references sis_campanhas(id) on delete cascade,
  usuario_id uuid references sis_usuarios(id) on delete cascade,
  primary key (campanha_id, usuario_id)
);

create table if not exists sis_campanha_clientes (
  id bigserial primary key,
  campanha_id int not null references sis_campanhas(id) on delete cascade,
  cliente_id bigint not null references sis_clientes(id) on delete cascade,
  operador_id uuid references sis_usuarios(id),
  tabulacao_id int references sis_tabulacoes(id),
  proxima_tentativa timestamptz,
  qtd_sorteios int not null default 0,
  qtd_tentativas int not null default 0,
  ordem_sorteio bigint not null default 0,
  indicado_por text,
  ultimo_contato_em timestamptz,
  ultimo_contato_obs text,
  em_atendimento boolean not null default false,
  encerrado boolean not null default false,
  dados jsonb not null default '{}'::jsonb,   -- colunas extras do CSV (PMT, convênio etc.)
  criado_em timestamptz not null default now(),
  unique (campanha_id, cliente_id)
);
create index if not exists sis_cc_fila on sis_campanha_clientes (campanha_id, encerrado, em_atendimento, operador_id, ordem_sorteio);

create table if not exists sis_contatos (
  id bigserial primary key,
  campanha_cliente_id bigint references sis_campanha_clientes(id) on delete set null,
  cliente_id bigint not null references sis_clientes(id) on delete cascade,
  operador_id uuid references sis_usuarios(id),
  tabulacao_id int references sis_tabulacoes(id),
  tipo_contato text,     -- presencial, telefonema, receptivo, email_sms, whatsapp
  midia text,            -- como o cliente chegou
  obs text,
  proxima_tentativa timestamptz,
  criado_em timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- OPERAÇÕES E CONTRATOS
-- ---------------------------------------------------------------------
create table if not exists sis_operacoes (
  id bigserial primary key,
  cliente_id bigint not null references sis_clientes(id),
  vinculo_id bigint references sis_vinculos(id),
  convenio_id int references sis_convenios(id),
  campanha_id int references sis_campanhas(id),
  operador_id uuid references sis_usuarios(id),
  situacao text not null default 'em_andamento'
    check (situacao in ('em_andamento','concluida','recusada','cancelada','teste')),
  objetivo text not null default 'liberacao_maxima',
  midia text,
  quitacao_total numeric(14,2) not null default 0,
  liberacao_total numeric(14,2) not null default 0,
  valor_total numeric(14,2) not null default 0,
  soma_pmt numeric(14,2) not null default 0,
  criado_em timestamptz not null default now()
);

create table if not exists sis_contratos (
  id bigserial primary key,
  codigo_provisorio text,
  operacao_id bigint references sis_operacoes(id),
  cliente_id bigint not null references sis_clientes(id),
  vinculo_id bigint references sis_vinculos(id),
  convenio_id int references sis_convenios(id),
  banco_id int references sis_bancos(id),
  tabela_id int references sis_tabelas(id),
  prazo int,
  fator numeric(14,10),
  produto text,
  tipo_contrato text not null default 'Compra',
  quitacoes numeric(14,2) not null default 0,
  liberacao numeric(14,2) not null default 0,
  total numeric(14,2) not null default 0,
  parcela numeric(14,2) not null default 0,
  valor_producao numeric(14,2) not null default 0,
  situacao text not null default 'iniciado'
    check (situacao in ('iniciado','em_averbacao','averbado','cancelado')),
  esteira_id int references sis_esteiras(id),
  esteira_desde timestamptz not null default now(),
  vendedor_id uuid references sis_usuarios(id),
  equipe text,
  cod_proposta text,
  cod_contrato_banco text,
  cod_orgao text,
  comentarios text,
  localizacao text,
  recebimento_banco text not null default 'indisponivel',
  tipo_recebimento text,
  senha_averbacao text,
  digitacao_situacao text not null default 'pendente' check (digitacao_situacao in ('indisponivel','pendente','digitado')),
  digitacao_data date,
  cod_lojista text,
  formalizacao_situacao text not null default 'pendente' check (formalizacao_situacao in ('pendente','formalizado')),
  formalizacao_tipo text,
  formalizacao_resp text,
  formalizacao_local text,
  formalizacao_data timestamptz,
  formalizacao_instr text,
  liberacao_situacao text not null default 'indisponivel' check (liberacao_situacao in ('indisponivel','pendente','realizada')),
  liberacao_tipo text,
  liberacao_data date,
  liberacao_detalhes text,
  averbacao_data date,
  motivo_cancelamento_id int references sis_motivos_cancelamento(id),
  pendencias text[] not null default '{}',     -- senha_incorreta, boleto_vencido, documento_pendente
  devolvido boolean not null default false,
  devolvido_motivo text,
  devolvido_de_esteira_id int references sis_esteiras(id),
  devolvido_por uuid references sis_usuarios(id),
  devolvido_em timestamptz,
  criado_por uuid references sis_usuarios(id),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index if not exists sis_contratos_esteira on sis_contratos (esteira_id);
create index if not exists sis_contratos_cliente on sis_contratos (cliente_id);

create table if not exists sis_contrato_dividas (
  id bigserial primary key,
  contrato_id bigint not null references sis_contratos(id) on delete cascade,
  banco_credor text not null,
  cod_contrato_credor text,
  tipo_quitacao text default 'BOLETO',
  parcelas_quitadas int,
  parcelas_pendentes int,
  prestacao numeric(12,2) not null default 0,
  saldo_devedor numeric(12,2) not null default 0,
  averbacao text,
  situacao text not null default 'em_andamento' check (situacao in ('em_andamento','quitada','descartada')),
  data_quitacao date,
  boleto_vencimento date,
  boleto_valor numeric(12,2),
  boleto_linha text
);

create table if not exists sis_contrato_esteiras (
  id bigserial primary key,
  contrato_id bigint not null references sis_contratos(id) on delete cascade,
  esteira_id int references sis_esteiras(id),
  usuario_id uuid references sis_usuarios(id),
  motivo text,
  criado_em timestamptz not null default now()
);

create table if not exists sis_ocorrencias (
  id bigserial primary key,
  contrato_id bigint references sis_contratos(id) on delete cascade,
  operacao_id bigint references sis_operacoes(id) on delete cascade,
  usuario_id uuid references sis_usuarios(id),
  texto text not null,
  automatica boolean not null default false,
  criado_em timestamptz not null default now()
);

create table if not exists sis_documentos (
  id bigserial primary key,
  contrato_id bigint references sis_contratos(id) on delete cascade,
  cliente_id bigint references sis_clientes(id) on delete cascade,
  tipo text not null,
  caminho text not null,
  nome_arquivo text,
  tamanho bigint,
  mime text,
  usuario_id uuid references sis_usuarios(id),
  criado_em timestamptz not null default now()
);

create table if not exists sis_contrato_checklist (
  contrato_id bigint references sis_contratos(id) on delete cascade,
  item_id int references sis_checklist_itens(id) on delete cascade,
  ok boolean not null default false,
  usuario_id uuid references sis_usuarios(id),
  em timestamptz not null default now(),
  primary key (contrato_id, item_id)
);

-- ---------------------------------------------------------------------
-- TRIGGERS DE CONTRATO: esteira inicial, situação automática, histórico, ocorrências
-- ---------------------------------------------------------------------
create or replace function sis_contrato_antes() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_auto text; v_bypass text := coalesce(current_setting('sis.bypass', true), '');
begin
  if tg_op = 'INSERT' then
    if new.esteira_id is null then
      select id into new.esteira_id from sis_esteiras where ativo order by ordem limit 1;
    end if;
    new.criado_por := coalesce(new.criado_por, auth.uid());
    new.vendedor_id := coalesce(new.vendedor_id, auth.uid());
    new.esteira_desde := now();
  else
    if new.esteira_id is distinct from old.esteira_id then
      if v_bypass <> '1' and auth.uid() is not null and not sis_pode('esteira_mover') then
        raise exception 'Seu perfil não tem permissão para mudar a esteira do contrato.';
      end if;
      new.esteira_desde := now();
    end if;
    if v_bypass <> '1' and auth.uid() is not null and not sis_pode('contrato_editar')
       and (new.esteira_id is not distinct from old.esteira_id) then
      raise exception 'Seu perfil não tem permissão para alterar contratos.';
    end if;
  end if;
  -- situação automática da esteira
  if tg_op = 'INSERT' or new.esteira_id is distinct from old.esteira_id then
    select situacao_auto into v_auto from sis_esteiras where id = new.esteira_id;
    if v_auto is not null then new.situacao := v_auto; end if;
  end if;
  if new.situacao = 'averbado' and new.averbacao_data is null then new.averbacao_data := current_date; end if;
  -- cálculo: total = quitações + liberação; parcela = total × fator
  new.total := coalesce(new.quitacoes,0) + coalesce(new.liberacao,0);
  if new.fator is not null and new.fator > 0 then new.parcela := round(new.total * new.fator, 2); end if;
  new.valor_producao := new.total;
  new.atualizado_em := now();
  return new;
end $$;

drop trigger if exists sis_contrato_antes on sis_contratos;
create trigger sis_contrato_antes before insert or update on sis_contratos
for each row execute function sis_contrato_antes();

create or replace function sis_contrato_depois() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_txt text := '';
  v_nome_de text; v_nome_para text;
  v_motivo text := nullif(current_setting('sis.motivo', true), '');
  r record;
begin
  if tg_op = 'INSERT' then
    insert into sis_contrato_esteiras (contrato_id, esteira_id, usuario_id, motivo)
      values (new.id, new.esteira_id, auth.uid(), 'Contrato criado');
    select nome into v_nome_para from sis_esteiras where id = new.esteira_id;
    insert into sis_ocorrencias (contrato_id, operacao_id, usuario_id, texto, automatica)
      values (new.id, new.operacao_id, auth.uid(), 'Contrato criado e atribuído à esteira ' || coalesce(v_nome_para,'-') || '.', true);
    return new;
  end if;

  if new.esteira_id is distinct from old.esteira_id then
    select nome into v_nome_de from sis_esteiras where id = old.esteira_id;
    select nome into v_nome_para from sis_esteiras where id = new.esteira_id;
    insert into sis_contrato_esteiras (contrato_id, esteira_id, usuario_id, motivo)
      values (new.id, new.esteira_id, auth.uid(), v_motivo);
    v_txt := v_txt || 'Esteira: ' || coalesce(v_nome_de,'-') || ' → ' || coalesce(v_nome_para,'-')
             || coalesce(' (motivo: ' || v_motivo || ')', '') || E'\n';
  end if;

  for r in select * from (values
      ('Situação', old.situacao::text, new.situacao::text),
      ('Banco', (select nome from sis_bancos where id = old.banco_id), (select nome from sis_bancos where id = new.banco_id)),
      ('Tabela', (select nome from sis_tabelas where id = old.tabela_id), (select nome from sis_tabelas where id = new.tabela_id)),
      ('Prazo', old.prazo::text, new.prazo::text),
      ('Fator', old.fator::text, new.fator::text),
      ('Quitações', old.quitacoes::text, new.quitacoes::text),
      ('Liberação', old.liberacao::text, new.liberacao::text),
      ('Parcela', old.parcela::text, new.parcela::text),
      ('Tipo', old.tipo_contrato, new.tipo_contrato),
      ('Equipe', old.equipe, new.equipe),
      ('Nº proposta banco', old.cod_proposta, new.cod_proposta),
      ('Nº contrato banco', old.cod_contrato_banco, new.cod_contrato_banco),
      ('Digitação', old.digitacao_situacao, new.digitacao_situacao),
      ('Formalização', old.formalizacao_situacao, new.formalizacao_situacao),
      ('Liberação ao cliente', old.liberacao_situacao, new.liberacao_situacao),
      ('Pendências', array_to_string(old.pendencias, ', '), array_to_string(new.pendencias, ', ')),
      ('Comentários', old.comentarios, new.comentarios)
    ) as t(campo, de, para)
  loop
    if r.de is distinct from r.para then
      v_txt := v_txt || r.campo || ': ' || coalesce(nullif(r.de,''),'vazio') || ' → ' || coalesce(nullif(r.para,''),'vazio') || E'\n';
    end if;
  end loop;

  if v_txt <> '' then
    insert into sis_ocorrencias (contrato_id, operacao_id, usuario_id, texto, automatica)
      values (new.id, new.operacao_id, auth.uid(), trim(trailing E'\n' from v_txt), true);
  end if;
  return new;
end $$;

drop trigger if exists sis_contrato_depois on sis_contratos;
create trigger sis_contrato_depois after insert or update on sis_contratos
for each row execute function sis_contrato_depois();

-- ---------------------------------------------------------------------
-- RPCs DE ESTEIRA
-- ---------------------------------------------------------------------
create or replace function sis_mover_esteira(p_ids bigint[], p_esteira int, p_motivo text default null)
returns int language plpgsql security definer set search_path = public as $$
declare n int; v_exige boolean;
begin
  if not sis_pode('esteira_mover') then raise exception 'Seu perfil não tem permissão para mudar esteira.'; end if;
  select exige_motivo into v_exige from sis_esteiras where id = p_esteira;
  if coalesce(v_exige,false) and coalesce(trim(p_motivo),'') = '' then
    raise exception 'Esta esteira exige um motivo.';
  end if;
  perform set_config('sis.bypass', '1', true);
  perform set_config('sis.motivo', coalesce(p_motivo,''), true);
  update sis_contratos set esteira_id = p_esteira, devolvido = false where id = any(p_ids) and esteira_id is distinct from p_esteira;
  get diagnostics n = row_count;
  return n;
end $$;

-- Devolver para ajuste: volta para a esteira inicial (Supervisão) guardando de onde veio
create or replace function sis_devolver(p_ids bigint[], p_motivo text)
returns int language plpgsql security definer set search_path = public as $$
declare n int; v_dest int;
begin
  if not (sis_pode('esteira_devolver') or sis_pode('esteira_mover')) then
    raise exception 'Seu perfil não tem permissão para devolver contratos.';
  end if;
  if coalesce(trim(p_motivo),'') = '' then raise exception 'Informe o motivo da devolução.'; end if;
  select id into v_dest from sis_esteiras where ativo order by ordem limit 1;
  perform set_config('sis.bypass', '1', true);
  perform set_config('sis.motivo', 'DEVOLVIDO PARA AJUSTE: ' || p_motivo, true);
  update sis_contratos set
      devolvido_de_esteira_id = esteira_id,
      esteira_id = v_dest,
      devolvido = true, devolvido_motivo = p_motivo, devolvido_por = auth.uid(), devolvido_em = now()
    where id = any(p_ids) and esteira_id is distinct from v_dest;
  get diagnostics n = row_count;
  return n;
end $$;

-- Reenviar: depois do ajuste volta para a esteira de onde foi devolvido
create or replace function sis_reenviar(p_ids bigint[], p_obs text default null)
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not sis_pode('esteira_mover') then raise exception 'Seu perfil não tem permissão para reenviar.'; end if;
  perform set_config('sis.bypass', '1', true);
  perform set_config('sis.motivo', 'AJUSTE FEITO' || coalesce(': ' || nullif(trim(p_obs),''), ''), true);
  update sis_contratos set esteira_id = devolvido_de_esteira_id, devolvido = false
    where id = any(p_ids) and devolvido and devolvido_de_esteira_id is not null;
  get diagnostics n = row_count;
  return n;
end $$;

-- ---------------------------------------------------------------------
-- RPCs DE CAMPANHA: SORTEIO E TABULAÇÃO
-- ---------------------------------------------------------------------
create or replace function sis_sortear(p_campanha int default null)
returns bigint language plpgsql security definer set search_path = public as $$
declare v_id bigint;
begin
  if not sis_ativo() then raise exception 'Usuário inativo.'; end if;
  select cc.id into v_id
    from sis_campanha_clientes cc
    join sis_campanhas c on c.id = cc.campanha_id
    join sis_campanha_operadores co on co.campanha_id = c.id and co.usuario_id = auth.uid()
   where c.sorteio_ativo and not c.concluida
     and (p_campanha is null or c.id = p_campanha)
     and not cc.encerrado and not cc.em_atendimento
     and cc.operador_id is null
     and (cc.proxima_tentativa is null or cc.proxima_tentativa <= now())
     and cc.qtd_tentativas < c.max_tentativas
   order by cc.ordem_sorteio, cc.qtd_sorteios, cc.id
   limit 1
   for update of cc skip locked;
  if v_id is null then return null; end if;
  update sis_campanha_clientes
     set operador_id = auth.uid(), em_atendimento = true, qtd_sorteios = qtd_sorteios + 1
   where id = v_id;
  return v_id;
end $$;

create or replace function sis_tabular(p_cc bigint, p_tabulacao int, p_obs text default null,
                                       p_proxima timestamptz default null, p_tipo_contato text default 'telefonema')
returns void language plpgsql security definer set search_path = public as $$
declare v_tipo text; v_cc sis_campanha_clientes; v_camp sis_campanhas; v_max bigint;
begin
  select * into v_cc from sis_campanha_clientes where id = p_cc for update;
  if v_cc.id is null then raise exception 'Cliente da campanha não encontrado.'; end if;
  if v_cc.operador_id is distinct from auth.uid() and not sis_pode('campanha_gerenciar') then
    raise exception 'Este cliente está com outro operador.';
  end if;
  select tipo into v_tipo from sis_tabulacoes where id = p_tabulacao;
  select * into v_camp from sis_campanhas where id = v_cc.campanha_id;

  insert into sis_contatos (campanha_cliente_id, cliente_id, operador_id, tabulacao_id, tipo_contato, obs, proxima_tentativa)
    values (p_cc, v_cc.cliente_id, auth.uid(), p_tabulacao, p_tipo_contato, p_obs, p_proxima);

  update sis_campanha_clientes set
    tabulacao_id = p_tabulacao, ultimo_contato_em = now(), ultimo_contato_obs = p_obs, em_atendimento = false
   where id = p_cc;

  if v_tipo = 'agendar' then
    if p_proxima is null then raise exception 'Informe a data e hora do retorno.'; end if;
    update sis_campanha_clientes set proxima_tentativa = p_proxima where id = p_cc;          -- continua com o operador
  elsif v_tipo in ('encerrar','venda') then
    update sis_campanha_clientes set encerrado = true, proxima_tentativa = null where id = p_cc;
  else
    -- sem contato: conta tentativa, libera e volta pro FIM da fila
    select coalesce(max(ordem_sorteio),0) + 1 into v_max from sis_campanha_clientes where campanha_id = v_cc.campanha_id;
    update sis_campanha_clientes set
      qtd_tentativas = qtd_tentativas + 1,
      operador_id = null,
      ordem_sorteio = v_max,
      proxima_tentativa = now() + make_interval(hours => v_camp.horas_retorno),
      encerrado = (qtd_tentativas + 1) >= v_camp.max_tentativas
     where id = p_cc;
  end if;
end $$;

-- Libera de volta pra fila um cliente sorteado sem tabular (ex.: operador saiu)
create or replace function sis_liberar(p_cc bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  update sis_campanha_clientes set operador_id = null, em_atendimento = false
   where id = p_cc and (operador_id = auth.uid() or sis_pode('campanha_gerenciar'));
end $$;

-- ---------------------------------------------------------------------
-- GRAVAR OPERAÇÃO (venda) — cria operação + contratos + dívidas de uma vez
-- payload: { cliente_id, vinculo_id, convenio_id, campanha_id, midia, objetivo,
--            contratos: [ { banco_id, tabela_id, prazo, fator, produto, tipo_contrato,
--                           liberacao, dividas: [ {banco_credor, cod_contrato_credor, prestacao, saldo_devedor, parcelas_pendentes} ] } ] }
-- ---------------------------------------------------------------------
create or replace function sis_gravar_operacao(p jsonb) returns bigint
language plpgsql security definer set search_path = public as $$
declare v_op bigint; v_ct bigint; c jsonb; d jsonb; v_quit numeric; v_equipe text;
begin
  if not sis_pode('venda_cadastrar') then raise exception 'Seu perfil não tem permissão para cadastrar venda.'; end if;
  if jsonb_array_length(coalesce(p->'contratos','[]'::jsonb)) = 0 then raise exception 'Inclua pelo menos um contrato.'; end if;
  select equipe into v_equipe from sis_usuarios where id = auth.uid();

  insert into sis_operacoes (cliente_id, vinculo_id, convenio_id, campanha_id, operador_id, objetivo, midia)
    values ((p->>'cliente_id')::bigint, nullif(p->>'vinculo_id','')::bigint, nullif(p->>'convenio_id','')::int,
            nullif(p->>'campanha_id','')::int, auth.uid(), coalesce(p->>'objetivo','liberacao_maxima'), p->>'midia')
    returning id into v_op;

  for c in select * from jsonb_array_elements(p->'contratos') loop
    select coalesce(sum((x->>'saldo_devedor')::numeric),0) into v_quit from jsonb_array_elements(coalesce(c->'dividas','[]'::jsonb)) x;
    insert into sis_contratos (operacao_id, cliente_id, vinculo_id, convenio_id, banco_id, tabela_id, prazo, fator,
                               produto, tipo_contrato, quitacoes, liberacao, equipe, codigo_provisorio)
      values (v_op, (p->>'cliente_id')::bigint, nullif(p->>'vinculo_id','')::bigint, nullif(p->>'convenio_id','')::int,
              nullif(c->>'banco_id','')::int, nullif(c->>'tabela_id','')::int, nullif(c->>'prazo','')::int,
              nullif(c->>'fator','')::numeric, c->>'produto', coalesce(c->>'tipo_contrato','Compra'),
              v_quit, coalesce(nullif(c->>'liberacao','')::numeric,0), v_equipe,
              to_char(now(),'YYYYMM') || '.' || v_op)
      returning id into v_ct;
    for d in select * from jsonb_array_elements(coalesce(c->'dividas','[]'::jsonb)) loop
      insert into sis_contrato_dividas (contrato_id, banco_credor, cod_contrato_credor, prestacao, saldo_devedor, parcelas_pendentes)
        values (v_ct, d->>'banco_credor', d->>'cod_contrato_credor', coalesce(nullif(d->>'prestacao','')::numeric,0),
                coalesce(nullif(d->>'saldo_devedor','')::numeric,0), nullif(d->>'parcelas_pendentes','')::int);
    end loop;
  end loop;

  update sis_operacoes o set
    quitacao_total = s.q, liberacao_total = s.l, valor_total = s.t, soma_pmt = s.p
  from (select coalesce(sum(quitacoes),0) q, coalesce(sum(liberacao),0) l, coalesce(sum(total),0) t, coalesce(sum(parcela),0) p
          from sis_contratos where operacao_id = v_op) s
  where o.id = v_op;

  insert into sis_ocorrencias (operacao_id, usuario_id, texto, automatica)
    values (v_op, auth.uid(), 'Início da operação.', true);
  return v_op;
end $$;

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['sis_usuarios','sis_permissoes','sis_bancos','sis_convenios','sis_tipos_contrato','sis_tabelas',
    'sis_tabela_prazos','sis_esteiras','sis_esteira_responsaveis','sis_motivos_cancelamento','sis_tabulacoes',
    'sis_checklist_itens','sis_rotinas','sis_premio_regras','sis_clientes','sis_vinculos','sis_credores','sis_campanhas',
    'sis_campanha_operadores','sis_campanha_clientes','sis_contatos','sis_operacoes','sis_contratos','sis_contrato_dividas',
    'sis_contrato_esteiras','sis_ocorrencias','sis_documentos','sis_contrato_checklist']
  loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists sis_ler on %I', t);
    execute format('drop policy if exists sis_gravar on %I', t);
  end loop;
end $$;

-- leitura: qualquer usuário ativo do sistema (contratos/operações: operador vê só os dele)
do $$
declare t text;
begin
  foreach t in array array['sis_usuarios','sis_permissoes','sis_bancos','sis_convenios','sis_tipos_contrato','sis_tabelas',
    'sis_tabela_prazos','sis_esteiras','sis_esteira_responsaveis','sis_motivos_cancelamento','sis_tabulacoes',
    'sis_checklist_itens','sis_rotinas','sis_premio_regras','sis_clientes','sis_vinculos','sis_credores','sis_campanhas',
    'sis_campanha_operadores','sis_contatos','sis_contrato_dividas','sis_contrato_esteiras','sis_ocorrencias',
    'sis_documentos','sis_contrato_checklist']
  loop
    execute format('create policy sis_ler on %I for select to authenticated using (sis_ativo())', t);
  end loop;
end $$;

create policy sis_ler on sis_contratos for select to authenticated
  using (sis_ativo() and (sis_pode('contratos_ver_todos') or vendedor_id = auth.uid()));
create policy sis_ler on sis_operacoes for select to authenticated
  using (sis_ativo() and (sis_pode('contratos_ver_todos') or operador_id = auth.uid()));
create policy sis_ler on sis_campanha_clientes for select to authenticated
  using (sis_ativo() and (sis_pode('campanha_gerenciar') or operador_id = auth.uid()));

-- gravação
do $$
declare t text;
begin
  foreach t in array array['sis_permissoes','sis_bancos','sis_convenios','sis_tipos_contrato','sis_tabelas','sis_tabela_prazos',
    'sis_esteiras','sis_esteira_responsaveis','sis_motivos_cancelamento','sis_tabulacoes','sis_checklist_itens','sis_premio_regras']
  loop
    execute format('create policy sis_gravar on %I for all to authenticated using (sis_pode(''config'')) with check (sis_pode(''config''))', t);
  end loop;
end $$;

create policy sis_gravar on sis_usuarios for all to authenticated using (sis_pode('usuarios')) with check (sis_pode('usuarios'));
create policy sis_gravar on sis_rotinas for all to authenticated using (sis_pode('rotinas_editar')) with check (sis_pode('rotinas_editar'));
create policy sis_gravar on sis_campanhas for all to authenticated using (sis_pode('campanha_gerenciar')) with check (sis_pode('campanha_gerenciar'));
create policy sis_gravar on sis_campanha_operadores for all to authenticated using (sis_pode('campanha_gerenciar')) with check (sis_pode('campanha_gerenciar'));
create policy sis_gravar on sis_campanha_clientes for all to authenticated using (sis_pode('campanha_gerenciar')) with check (sis_pode('campanha_gerenciar'));
create policy sis_gravar on sis_clientes for all to authenticated using (sis_ativo()) with check (sis_ativo());
create policy sis_gravar on sis_vinculos for all to authenticated using (sis_ativo()) with check (sis_ativo());
create policy sis_gravar on sis_credores for all to authenticated using (sis_ativo()) with check (sis_ativo());
create policy sis_gravar on sis_contatos for insert to authenticated with check (sis_ativo());
create policy sis_gravar on sis_operacoes for update to authenticated using (sis_pode('contrato_editar')) with check (sis_pode('contrato_editar'));
create policy sis_gravar on sis_contratos for update to authenticated
  using (sis_pode('contrato_editar') or sis_pode('esteira_mover')) with check (true);
create policy sis_gravar on sis_contrato_dividas for all to authenticated using (sis_pode('contrato_editar')) with check (sis_pode('contrato_editar'));
create policy sis_gravar on sis_ocorrencias for insert to authenticated with check (sis_ativo() and usuario_id = auth.uid());
create policy sis_gravar on sis_documentos for all to authenticated using (sis_ativo()) with check (sis_ativo());
create policy sis_gravar on sis_contrato_checklist for all to authenticated using (sis_pode('contrato_editar')) with check (sis_pode('contrato_editar'));

-- storage para documentos
insert into storage.buckets (id, name, public) values ('sis-documentos', 'sis-documentos', false)
  on conflict (id) do nothing;
drop policy if exists sis_docs_ler on storage.objects;
drop policy if exists sis_docs_gravar on storage.objects;
create policy sis_docs_ler on storage.objects for select to authenticated using (bucket_id = 'sis-documentos' and sis_ativo());
create policy sis_docs_gravar on storage.objects for insert to authenticated with check (bucket_id = 'sis-documentos' and sis_ativo());

-- usado na tela de usuários para achar um login já existente
create or replace function sis_id_por_email(p_email text) returns uuid
language plpgsql stable security definer set search_path = public, auth as $$
begin
  if not sis_pode('usuarios') then raise exception 'Sem permissão.'; end if;
  return (select id from auth.users where lower(email) = lower(p_email) limit 1);
end $$;

-- funções só para usuário logado (nada exposto ao público)
revoke execute on function sis_ativo(), sis_meu_perfil(), sis_pode(text), sis_contrato_antes(), sis_contrato_depois(),
  sis_devolver(bigint[], text), sis_reenviar(bigint[], text), sis_mover_esteira(bigint[], int, text), sis_gravar_operacao(jsonb),
  sis_sortear(int), sis_tabular(bigint, int, text, timestamptz, text), sis_liberar(bigint), sis_id_por_email(text) from public, anon;
grant execute on function sis_ativo(), sis_meu_perfil(), sis_pode(text), sis_devolver(bigint[], text), sis_reenviar(bigint[], text),
  sis_mover_esteira(bigint[], int, text), sis_gravar_operacao(jsonb), sis_sortear(int), sis_tabular(bigint, int, text, timestamptz, text),
  sis_liberar(bigint), sis_id_por_email(text) to authenticated;
revoke execute on function sis_contrato_antes(), sis_contrato_depois() from authenticated;
