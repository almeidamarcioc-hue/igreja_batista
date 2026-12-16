import { neon } from '@neondatabase/serverless'
import { createHash } from 'crypto'
import { hashPassword } from './auth'

// ─── Connection ────────────────────────────────────────────────────────────

export function getDb() {
  const raw = process.env.DATABASE_URL
  if (!raw) throw new Error('DATABASE_URL não configurado.')
  const url = raw
    .replace(/[?&]channel_binding=[^&]*/g, '')
    .replace(/\?&/, '?')
    .replace(/[?&]$/, '')
  return neon(url)
}

// ─── Init ──────────────────────────────────────────────────────────────────
//
// initDb() era chamado a cada página aberta (componente InitDb → /api/init) e
// rodava todas as ~76 instruções de criação/migração toda vez. Agora:
//  1. Em memória: cada instância do servidor executa no máximo uma vez
//     (pedidos simultâneos aguardam a mesma promessa).
//  2. No banco: a versão do schema é o hash do código de executarMigracoes().
//     Se o banco já está nessa versão, uma instância nova faz 1 consulta e pula
//     o resto. Qualquer mudança no código das migrações muda o hash e elas rodam
//     de novo sozinhas — não há número de versão para lembrar de atualizar.

let inicializacao: Promise<void> | null = null

export function initDb(): Promise<void> {
  if (!inicializacao) {
    // Em caso de erro, libera para a próxima chamada tentar de novo
    inicializacao = garantirSchema().catch(e => { inicializacao = null; throw e })
  }
  return inicializacao
}

function versaoSchema(): string {
  return createHash('sha256').update(executarMigracoes.toString()).digest('hex').slice(0, 16)
}

async function garantirSchema(): Promise<void> {
  const sql = getDb()
  const versao = versaoSchema()

  let versaoNoBanco: string | null = null
  try {
    const rows = await sql`SELECT versao FROM schema_versao WHERE id = 1`
    versaoNoBanco = (rows[0] as { versao: string } | undefined)?.versao ?? null
  } catch (e) {
    // 42P01 = tabela não existe (primeira execução com este controle)
    if ((e as { code?: string })?.code !== '42P01') throw e
  }
  if (versaoNoBanco === versao) return

  await executarMigracoes()

  await sql`
    CREATE TABLE IF NOT EXISTS schema_versao (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      versao VARCHAR(64) NOT NULL,
      aplicado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `
  await sql`
    INSERT INTO schema_versao (id, versao) VALUES (1, ${versao})
    ON CONFLICT (id) DO UPDATE SET versao = EXCLUDED.versao, aplicado_em = NOW()
  `
}

/** Todas as criações/migrações. Precisam ser idempotentes (IF NOT EXISTS etc.). */
async function executarMigracoes(): Promise<void> {
  const sql = getDb()

  // ── Secretaria tables ──
  await sql`
    CREATE TABLE IF NOT EXISTS pastores (
      id SERIAL PRIMARY KEY,
      nome VARCHAR(100) NOT NULL,
      telefone VARCHAR(20) DEFAULT '',
      endereco TEXT DEFAULT '',
      numero VARCHAR(20) DEFAULT '',
      bairro VARCHAR(100) DEFAULT '',
      cidade VARCHAR(100) DEFAULT '',
      estado VARCHAR(2) DEFAULT '',
      imagem TEXT DEFAULT '',
      usuario VARCHAR(100),
      usuario_id INTEGER
    )
  `

  // Add usuario columns if they don't exist (migration)
  await sql`ALTER TABLE pastores ADD COLUMN IF NOT EXISTS usuario VARCHAR(100)`
  await sql`ALTER TABLE pastores ADD COLUMN IF NOT EXISTS usuario_id INTEGER`

  await sql`
    CREATE TABLE IF NOT EXISTS agendamentos (
      id SERIAL PRIMARY KEY,
      nome_fiel VARCHAR(100) NOT NULL,
      telefone VARCHAR(20) DEFAULT '',
      assunto TEXT DEFAULT '',
      pastor_id INTEGER REFERENCES pastores(id),
      data DATE NOT NULL,
      hora TIME NOT NULL,
      duracao_min INTEGER DEFAULT 30,
      status VARCHAR(20) DEFAULT 'pendente',
      recorrencia VARCHAR(20) DEFAULT 'nenhuma',
      observacoes TEXT DEFAULT '',
      data_criacao TIMESTAMP DEFAULT NOW(),
      lembrete_enviado INTEGER DEFAULT 0,
      confirmacao_enviada INTEGER DEFAULT 0
    )
  `

  await sql`
    CREATE TABLE IF NOT EXISTS bloqueios (
      id SERIAL PRIMARY KEY,
      pastor_id INTEGER REFERENCES pastores(id),
      data DATE NOT NULL,
      hora TIME NOT NULL,
      motivo TEXT DEFAULT '',
      data_criacao TIMESTAMP DEFAULT NOW()
    )
  `

  await sql`
    CREATE TABLE IF NOT EXISTS ferias (
      id SERIAL PRIMARY KEY,
      pastor_id INTEGER REFERENCES pastores(id),
      data_inicio DATE NOT NULL,
      data_fim DATE NOT NULL,
      motivo TEXT DEFAULT 'Férias',
      data_criacao TIMESTAMP DEFAULT NOW()
    )
  `

  await sql`
    CREATE TABLE IF NOT EXISTS fieis (
      id SERIAL PRIMARY KEY,
      nome VARCHAR(100) NOT NULL,
      telefone VARCHAR(20) DEFAULT '',
      email VARCHAR(100) DEFAULT '',
      endereco TEXT DEFAULT '',
      numero VARCHAR(20) DEFAULT '',
      bairro VARCHAR(100) DEFAULT '',
      cidade VARCHAR(100) DEFAULT '',
      estado VARCHAR(2) DEFAULT '',
      observacoes TEXT DEFAULT '',
      data_criacao TIMESTAMP DEFAULT NOW()
    )
  `

  await sql`
    CREATE TABLE IF NOT EXISTS configuracoes (
      id INTEGER PRIMARY KEY DEFAULT 1,
      horas_lembrete INTEGER DEFAULT 24,
      msg_confirmacao TEXT DEFAULT '',
      msg_lembrete TEXT DEFAULT '',
      msg_cancelamento TEXT DEFAULT '',
      msg_remarcacao TEXT DEFAULT '',
      msg_pastor TEXT DEFAULT '',
      imagem_fundo_dashboard TEXT DEFAULT ''
    )
  `

  await sql`ALTER TABLE configuracoes ADD COLUMN IF NOT EXISTS imagem_fundo_dashboard TEXT DEFAULT ''`

  await sql`
    CREATE TABLE IF NOT EXISTS horarios_atendimento (
      dia_semana INTEGER PRIMARY KEY,
      ativo BOOLEAN DEFAULT true,
      inicio TIME DEFAULT '08:00',
      intervalo_inicio TIME,
      intervalo_fim TIME,
      fim TIME DEFAULT '18:00'
    )
  `

  await sql`
    INSERT INTO horarios_atendimento (dia_semana, ativo, inicio, intervalo_inicio, intervalo_fim, fim)
    VALUES
      (0, false, '08:00', '12:00', '13:00', '18:00'),
      (1, true,  '08:00', '12:00', '13:00', '18:00'),
      (2, true,  '08:00', '12:00', '13:00', '18:00'),
      (3, true,  '08:00', '12:00', '13:00', '18:00'),
      (4, true,  '08:00', '12:00', '13:00', '18:00'),
      (5, true,  '08:00', '12:00', '13:00', '18:00'),
      (6, false, '08:00', '12:00', '13:00', '18:00')
    ON CONFLICT (dia_semana) DO NOTHING
  `

  // Migrate secretaria tables
  await sql`ALTER TABLE agendamentos ADD COLUMN IF NOT EXISTS duracao_min INTEGER DEFAULT 30`
  await sql`ALTER TABLE pastores ADD COLUMN IF NOT EXISTS numero VARCHAR(20) DEFAULT ''`
  await sql`ALTER TABLE pastores ADD COLUMN IF NOT EXISTS bairro VARCHAR(100) DEFAULT ''`
  await sql`ALTER TABLE pastores ADD COLUMN IF NOT EXISTS cidade VARCHAR(100) DEFAULT ''`
  await sql`ALTER TABLE pastores ADD COLUMN IF NOT EXISTS estado VARCHAR(2) DEFAULT ''`
  await sql`ALTER TABLE fieis ADD COLUMN IF NOT EXISTS numero VARCHAR(20) DEFAULT ''`
  await sql`ALTER TABLE fieis ADD COLUMN IF NOT EXISTS bairro VARCHAR(100) DEFAULT ''`
  await sql`ALTER TABLE fieis ADD COLUMN IF NOT EXISTS cidade VARCHAR(100) DEFAULT ''`
  await sql`ALTER TABLE fieis ADD COLUMN IF NOT EXISTS estado VARCHAR(2) DEFAULT ''`

  // Seed default pastores if none exist
  const pastoresExistentes = await sql`SELECT COUNT(*) AS cnt FROM pastores`
  const countPastores = Number((pastoresExistentes[0] as { cnt: string }).cnt)
  if (countPastores === 0) {
    await sql`INSERT INTO pastores (nome, telefone, endereco, imagem) VALUES ('Haimo', '', '', '')`
    await sql`INSERT INTO pastores (nome, telefone, endereco, imagem) VALUES ('Jou', '', '', '')`
    await sql`INSERT INTO pastores (nome, telefone, endereco, imagem) VALUES ('Marisa', '', '', '')`
    await sql`INSERT INTO pastores (nome, telefone, endereco, imagem) VALUES ('Sâmela', '', '', '')`
  }

  await sql`
    INSERT INTO configuracoes (id, horas_lembrete, msg_confirmacao, msg_lembrete, msg_cancelamento, msg_remarcacao, msg_pastor)
    VALUES (
      1,
      24,
      'Olá {nome}! Seu agendamento com o(a) pastor(a) {pastor} foi confirmado para o dia {data} às {hora}. Assunto: {assunto}. Que Deus abençoe! 🙏',
      'Olá {nome}! Lembramos que você tem um agendamento com o(a) pastor(a) {pastor} amanhã, dia {data} às {hora}. Estamos esperando por você!',
      'Olá {nome}! Seu agendamento com o(a) pastor(a) {pastor} para o dia {data} às {hora} foi cancelado. Entre em contato para remarcar.',
      'Olá {nome}! Seu agendamento foi remarcado para o dia {data} às {hora} com o(a) pastor(a) {pastor}. Qualquer dúvida, estamos à disposição.',
      'Pastor(a), novo agendamento: {nome_fiel} - Assunto: {assunto} - {data} às {hora}. Telefone: {telefone}.'
    )
    ON CONFLICT (id) DO UPDATE SET
      msg_confirmacao = CASE WHEN configuracoes.msg_confirmacao = '' THEN EXCLUDED.msg_confirmacao ELSE configuracoes.msg_confirmacao END,
      msg_lembrete    = CASE WHEN configuracoes.msg_lembrete    = '' THEN EXCLUDED.msg_lembrete    ELSE configuracoes.msg_lembrete    END,
      msg_cancelamento= CASE WHEN configuracoes.msg_cancelamento= '' THEN EXCLUDED.msg_cancelamento ELSE configuracoes.msg_cancelamento END,
      msg_remarcacao  = CASE WHEN configuracoes.msg_remarcacao  = '' THEN EXCLUDED.msg_remarcacao  ELSE configuracoes.msg_remarcacao  END,
      msg_pastor      = CASE WHEN configuracoes.msg_pastor      = '' THEN EXCLUDED.msg_pastor      ELSE configuracoes.msg_pastor      END
  `

  // ── Educational tables ──
  await sql`
    CREATE TABLE IF NOT EXISTS professores (
      id SERIAL PRIMARY KEY,
      nome VARCHAR(200) NOT NULL,
      email VARCHAR(200) DEFAULT '',
      telefone VARCHAR(20) DEFAULT '',
      disciplina VARCHAR(200) DEFAULT '',
      endereco VARCHAR(300) DEFAULT '',
      numero VARCHAR(20) DEFAULT '',
      bairro VARCHAR(100) DEFAULT '',
      cidade VARCHAR(100) DEFAULT '',
      estado VARCHAR(2) DEFAULT '',
      observacoes TEXT DEFAULT '',
      data_criacao TIMESTAMPTZ DEFAULT NOW()
    )
  `

  await sql`
    CREATE TABLE IF NOT EXISTS turmas (
      id SERIAL PRIMARY KEY,
      nome VARCHAR(200) NOT NULL,
      descricao TEXT DEFAULT '',
      professor_id INTEGER REFERENCES professores(id) ON DELETE SET NULL,
      turno VARCHAR(20) DEFAULT 'Manhã',
      ano_letivo VARCHAR(10) DEFAULT '',
      ativo BOOLEAN DEFAULT TRUE,
      data_criacao TIMESTAMPTZ DEFAULT NOW()
    )
  `

  await sql`
    CREATE TABLE IF NOT EXISTS alunos (
      id SERIAL PRIMARY KEY,
      nome VARCHAR(200) NOT NULL,
      email VARCHAR(200) DEFAULT '',
      telefone VARCHAR(20) DEFAULT '',
      data_nascimento DATE,
      turma_id INTEGER REFERENCES turmas(id) ON DELETE SET NULL,
      responsavel VARCHAR(200) DEFAULT '',
      telefone_responsavel VARCHAR(20) DEFAULT '',
      endereco VARCHAR(300) DEFAULT '',
      numero VARCHAR(20) DEFAULT '',
      bairro VARCHAR(100) DEFAULT '',
      cidade VARCHAR(100) DEFAULT '',
      estado VARCHAR(2) DEFAULT '',
      observacoes TEXT DEFAULT '',
      ativo BOOLEAN DEFAULT TRUE,
      data_criacao TIMESTAMPTZ DEFAULT NOW()
    )
  `

  await sql`
    CREATE TABLE IF NOT EXISTS agendamentos_edu (
      id SERIAL PRIMARY KEY,
      turma_id INTEGER NOT NULL REFERENCES turmas(id) ON DELETE CASCADE,
      aluno_id INTEGER REFERENCES alunos(id) ON DELETE SET NULL,
      professor_id INTEGER REFERENCES professores(id) ON DELETE SET NULL,
      data DATE NOT NULL,
      hora TIME NOT NULL,
      duracao_min INTEGER DEFAULT 50,
      assunto VARCHAR(300) DEFAULT '',
      status VARCHAR(20) DEFAULT 'confirmado',
      observacoes TEXT DEFAULT '',
      recorrencia_id VARCHAR(36),
      data_criacao TIMESTAMPTZ DEFAULT NOW()
    )
  `
  await sql`ALTER TABLE agendamentos_edu ADD COLUMN IF NOT EXISTS recorrencia_id VARCHAR(36)`

  // ── Users table ──
  await sql`
    CREATE TABLE IF NOT EXISTS usuarios (
      id SERIAL PRIMARY KEY,
      usuario VARCHAR(100) NOT NULL UNIQUE,
      senha_hash VARCHAR(300) NOT NULL,
      nome VARCHAR(200) NOT NULL,
      role VARCHAR(20) DEFAULT 'admin',
      modulos TEXT DEFAULT '*',
      ativo BOOLEAN DEFAULT TRUE,
      data_criacao TIMESTAMPTZ DEFAULT NOW()
    )
  `

  // Add modulos column if it doesn't exist (migration)
  await sql`ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS modulos TEXT DEFAULT '*'`
  await sql`ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS email VARCHAR(200) DEFAULT ''`
  await sql`ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS permissoes TEXT DEFAULT '[]'`
  await sql`ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS perfil_id INTEGER`
  await sql`ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS criado_por_usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL`

  // ── Perfis de acesso ──
  await sql`
    CREATE TABLE IF NOT EXISTS perfis_acesso (
      id SERIAL PRIMARY KEY,
      nome VARCHAR(100) NOT NULL,
      descricao TEXT DEFAULT '',
      permissoes TEXT NOT NULL DEFAULT '[]',
      padrao BOOLEAN NOT NULL DEFAULT FALSE
    )
  `

  const perfisExistentes = await sql`SELECT COUNT(*) AS cnt FROM perfis_acesso`
  if (Number((perfisExistentes[0] as { cnt: string }).cnt) === 0) {
    await sql`
      INSERT INTO perfis_acesso (nome, descricao, permissoes, padrao) VALUES
        ('Administrador',           'Acesso total ao sistema',                                                               '["*"]',                                                                                                                         true),
        ('Secretaria — Completo',   'Acesso completo ao módulo Secretaria',                                                  '["secretaria.visualizar","secretaria.criar","secretaria.editar","secretaria.excluir"]',                                        true),
        ('Secretaria — Leitura',    'Somente visualização no módulo Secretaria',                                             '["secretaria.visualizar"]',                                                                                                    true),
        ('Educacional — Completo',  'Acesso completo ao módulo Educacional',                                                 '["educacional.visualizar","educacional.criar","educacional.editar","educacional.excluir"]',                                      true),
        ('Educacional — Leitura',   'Somente visualização no módulo Educacional',                                            '["educacional.visualizar"]',                                                                                                   true),
        ('Completo (sem admin)',     'Acesso completo a todos os módulos, sem acesso às configurações de sistema',            '["secretaria.visualizar","secretaria.criar","secretaria.editar","secretaria.excluir","educacional.visualizar","educacional.criar","educacional.editar","educacional.excluir"]', true)
    `
  }

  // Remover perfis de Comunicação antigos (se existirem)
  await sql`DELETE FROM perfis_acesso WHERE nome LIKE 'Comunicação —' AND nome NOT LIKE '% (Operador)' AND nome NOT LIKE '% (Coordenador)' AND nome != 'Comunicação — Coordenador Geral'`

  // Adicionar perfis de Comunicação novos com granularidade
  const perfis_comm = [
    { nome: 'Comunicação — Transmissão (Operador)', desc: 'Pode marcar checklist de Transmissão', perms: '["comunicacao.visualizar","comunicacao.criar"]' },
    { nome: 'Comunicação — Transmissão (Coordenador)', desc: 'Acesso completo à Transmissão', perms: '["comunicacao.visualizar","comunicacao.criar","comunicacao.editar","comunicacao.excluir"]' },
    { nome: 'Comunicação — Mix de Som (Operador)', desc: 'Pode marcar checklist de Mix', perms: '["comunicacao.visualizar","comunicacao.criar"]' },
    { nome: 'Comunicação — Mix de Som (Coordenador)', desc: 'Acesso completo ao Mix', perms: '["comunicacao.visualizar","comunicacao.criar","comunicacao.editar","comunicacao.excluir"]' },
    { nome: 'Comunicação — Datashow (Operador)', desc: 'Pode marcar checklist do Datashow', perms: '["comunicacao.visualizar","comunicacao.criar"]' },
    { nome: 'Comunicação — Datashow (Coordenador)', desc: 'Acesso completo ao Datashow', perms: '["comunicacao.visualizar","comunicacao.criar","comunicacao.editar","comunicacao.excluir"]' },
    { nome: 'Comunicação — Câmeras (Operador)', desc: 'Pode marcar checklist de Câmeras', perms: '["comunicacao.visualizar","comunicacao.criar"]' },
    { nome: 'Comunicação — Câmeras (Coordenador)', desc: 'Acesso completo à Câmeras', perms: '["comunicacao.visualizar","comunicacao.criar","comunicacao.editar","comunicacao.excluir"]' },
    { nome: 'Comunicação — Iluminação (Operador)', desc: 'Pode marcar checklist de Iluminação', perms: '["comunicacao.visualizar","comunicacao.criar"]' },
    { nome: 'Comunicação — Iluminação (Coordenador)', desc: 'Acesso completo à Iluminação', perms: '["comunicacao.visualizar","comunicacao.criar","comunicacao.editar","comunicacao.excluir"]' },
    { nome: 'Comunicação — Coordenador Geral', desc: 'Visão completa de todas as áreas', perms: '["comunicacao.visualizar","comunicacao.criar","comunicacao.editar","comunicacao.excluir"]' },
  ]
  for (const perfil of perfis_comm) {
    const existe = await sql`SELECT id FROM perfis_acesso WHERE nome = ${perfil.nome}`
    if ((existe as unknown[]).length === 0) {
      await sql`
        INSERT INTO perfis_acesso (nome, descricao, permissoes, padrao)
        VALUES (${perfil.nome}, ${perfil.desc}, ${perfil.perms}, true)
      `
    }
  }

  // ── Tokens de recuperação de senha ──
  await sql`
    CREATE TABLE IF NOT EXISTS password_reset_tokens (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
      token VARCHAR(64) NOT NULL UNIQUE,
      expires_at TIMESTAMPTZ NOT NULL,
      used_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ DEFAULT NOW()
    )
  `

  // Seed admin user
  const existsAdmin = await sql`SELECT id FROM usuarios WHERE usuario = 'admin'`
  if ((existsAdmin as unknown[]).length === 0) {
    const hash = hashPassword('admin')
    await sql`
      INSERT INTO usuarios (usuario, senha_hash, nome, role, modulos)
      VALUES ('admin', ${hash}, 'Administrador', 'admin', '*')
    `
  }

  // ── Carousel slides ──
  await sql`
    CREATE TABLE IF NOT EXISTS carousel_slides (
      id SERIAL PRIMARY KEY,
      ordem INTEGER NOT NULL DEFAULT 0,
      variante INTEGER NOT NULL DEFAULT 0,
      eyebrow TEXT NOT NULL DEFAULT '',
      titulo_antes TEXT NOT NULL DEFAULT '',
      titulo_italico TEXT NOT NULL DEFAULT '',
      titulo_depois TEXT NOT NULL DEFAULT '',
      descricao TEXT NOT NULL DEFAULT '',
      imagem_fundo TEXT NOT NULL DEFAULT '',
      ativo BOOLEAN NOT NULL DEFAULT TRUE
    )
  `

  await sql`ALTER TABLE carousel_slides ADD COLUMN IF NOT EXISTS imagem_fundo TEXT NOT NULL DEFAULT ''`

  const slidesExistentes = await sql`SELECT COUNT(*) AS cnt FROM carousel_slides`
  if (Number((slidesExistentes[0] as { cnt: string }).cnt) === 0) {
    await sql`
      INSERT INTO carousel_slides (ordem, variante, eyebrow, titulo_antes, titulo_italico, titulo_depois, descricao, ativo)
      VALUES
        (0, 0, 'Bem-vindo', 'Toda boa', 'dádiva', 'vem do alto.', 'Tiago 1:17 — A força da nossa comunidade está em servir uns aos outros com alegria.', true),
        (1, 1, 'Quartas, 19h30', 'Estudo', 'bíblico', 'de quarta-feira.', 'Encontros semanais para aprofundar a Palavra, com momentos de oração e comunhão entre irmãos.', true),
        (2, 2, 'Acampadentro 2026', 'Três dias para', 'respirar', 'na presença d''Ele.', 'Inscrições abertas para o retiro anual da família IBTM. Programação completa em breve.', true),
        (3, 3, 'Domingo · Culto da Família', 'Um lugar onde', 'cabe', 'a sua história.', 'Cultos às 9h, 11h e 19h. Ministério infantil, jovens e família — para todas as idades.', true)
    `
  }

  // ── Financial tables ──
  await sql`
    CREATE TABLE IF NOT EXISTS ministerios (
      id SERIAL PRIMARY KEY,
      nome VARCHAR(100) NOT NULL UNIQUE,
      descricao TEXT DEFAULT '',
      orcamento_anual DECIMAL(14,2) DEFAULT 0,
      responsavel VARCHAR(100) DEFAULT '',
      ativa BOOLEAN DEFAULT TRUE,
      data_criacao TIMESTAMPTZ DEFAULT NOW()
    )
  `

  await sql`
    CREATE TABLE IF NOT EXISTS contas (
      id SERIAL PRIMARY KEY,
      tipo VARCHAR(20) NOT NULL CHECK (tipo IN ('bancaria', 'caixa')),
      nome VARCHAR(100) NOT NULL,
      instituicao VARCHAR(100) DEFAULT '',
      agencia VARCHAR(20) DEFAULT '',
      numero_conta VARCHAR(30) DEFAULT '',
      saldo_inicial DECIMAL(12,2) DEFAULT 0,
      saldo_atual DECIMAL(12,2) DEFAULT 0,
      ministerio_id INTEGER REFERENCES ministerios(id) ON DELETE SET NULL,
      ativa BOOLEAN DEFAULT TRUE,
      data_criacao TIMESTAMPTZ DEFAULT NOW(),
      data_atualizacao TIMESTAMPTZ DEFAULT NOW()
    )
  `

  await sql`
    CREATE TABLE IF NOT EXISTS contas_receber (
      id SERIAL PRIMARY KEY,
      descricao VARCHAR(200) NOT NULL,
      tipo VARCHAR(50) NOT NULL CHECK (tipo IN ('dizimo', 'oferta', 'doacao', 'evento', 'outro')),
      ministerio_id INTEGER REFERENCES ministerios(id) ON DELETE SET NULL,
      conta_id INTEGER NOT NULL REFERENCES contas(id) ON DELETE RESTRICT,
      valor DECIMAL(12,2) NOT NULL,
      data_vencimento DATE NOT NULL,
      data_recebimento DATE,
      forma_pagamento VARCHAR(30) DEFAULT '',
      status VARCHAR(20) DEFAULT 'aberto' CHECK (status IN ('aberto', 'recebido', 'cancelado')),
      observacoes TEXT DEFAULT '',
      data_criacao TIMESTAMPTZ DEFAULT NOW(),
      data_atualizacao TIMESTAMPTZ DEFAULT NOW()
    )
  `

  await sql`
    CREATE TABLE IF NOT EXISTS contas_pagar (
      id SERIAL PRIMARY KEY,
      descricao VARCHAR(200) NOT NULL,
      tipo VARCHAR(50) NOT NULL CHECK (tipo IN ('aluguel', 'energia', 'salario', 'compra', 'outro')),
      fornecedor VARCHAR(150) DEFAULT '',
      ministerio_id INTEGER REFERENCES ministerios(id) ON DELETE SET NULL,
      conta_id INTEGER NOT NULL REFERENCES contas(id) ON DELETE RESTRICT,
      valor DECIMAL(12,2) NOT NULL,
      data_vencimento DATE NOT NULL,
      data_pagamento DATE,
      forma_pagamento VARCHAR(30) DEFAULT '',
      status VARCHAR(20) DEFAULT 'pendente' CHECK (status IN ('pendente', 'pago', 'cancelado')),
      observacoes TEXT DEFAULT '',
      data_criacao TIMESTAMPTZ DEFAULT NOW(),
      data_atualizacao TIMESTAMPTZ DEFAULT NOW()
    )
  `

  await sql`
    CREATE TABLE IF NOT EXISTS historico_saldo (
      id SERIAL PRIMARY KEY,
      conta_id INTEGER NOT NULL REFERENCES contas(id) ON DELETE CASCADE,
      saldo_anterior DECIMAL(12,2),
      saldo_novo DECIMAL(12,2),
      tipo_movimento VARCHAR(30) CHECK (tipo_movimento IN ('recebimento', 'pagamento', 'ajuste')),
      referencia_id INTEGER,
      descricao TEXT DEFAULT '',
      data_criacao TIMESTAMPTZ DEFAULT NOW()
    )
  `

  // Seed ministérios padrão
  const ministeriosExistentes = await sql`SELECT COUNT(*) AS cnt FROM ministerios`
  if (Number((ministeriosExistentes[0] as { cnt: string }).cnt) === 0) {
    await sql`
      INSERT INTO ministerios (nome, descricao, orcamento_anual, responsavel, ativa) VALUES
        ('Geral', 'Fundo geral da igreja', 0, '', true),
        ('Louvor', 'Ministério de Louvor e Adoração', 0, '', true),
        ('Infantil', 'Ministério Infantil', 0, '', true),
        ('Jovens', 'Ministério de Jovens', 0, '', true),
        ('Missões', 'Ministério de Missões', 0, '', true),
        ('Educacional', 'Ministério Educacional', 0, '', true)
    `
  }

  // ── Servos Facilitadores ──
  await sql`
    CREATE TABLE IF NOT EXISTS servos_facilitadores (
      id SERIAL PRIMARY KEY,
      nome VARCHAR(100) NOT NULL,
      data_nascimento DATE NOT NULL,
      telefone VARCHAR(20) NOT NULL,
      idade INTEGER,
      genero VARCHAR(1) DEFAULT 'M',
      endereco TEXT DEFAULT '',
      numero VARCHAR(20) DEFAULT '',
      complemento TEXT DEFAULT '',
      bairro VARCHAR(100) DEFAULT '',
      cidade VARCHAR(100) DEFAULT '',
      uf VARCHAR(2) DEFAULT '',
      ativo BOOLEAN DEFAULT TRUE,
      data_criacao TIMESTAMPTZ DEFAULT NOW()
    )
  `

  // Add genero column if it doesn't exist (migration)
  await sql`ALTER TABLE servos_facilitadores ADD COLUMN IF NOT EXISTS genero VARCHAR(1) DEFAULT 'M'`

  // ── Salvos (Conversões) ──
  await sql`
    CREATE TABLE IF NOT EXISTS salvos (
      id SERIAL PRIMARY KEY,
      nome_responsavel VARCHAR(100) NOT NULL,
      data_cadastro DATE NOT NULL,
      nome VARCHAR(100) NOT NULL,
      telefone VARCHAR(20) NOT NULL,
      idade INTEGER,
      data_nascimento DATE,
      endereco TEXT DEFAULT '',
      numero VARCHAR(20) DEFAULT '',
      complemento TEXT DEFAULT '',
      bairro VARCHAR(100) DEFAULT '',
      cidade VARCHAR(100) DEFAULT '',
      uf VARCHAR(2) DEFAULT '',
      servo_facilitador_id INTEGER REFERENCES servos_facilitadores(id) ON DELETE SET NULL,
      data_atribuicao TIMESTAMPTZ,
      ativo BOOLEAN DEFAULT TRUE,
      data_criacao TIMESTAMPTZ DEFAULT NOW()
    )
  `

  // Add data_nascimento column to salvos if it doesn't exist (migration)
  await sql`ALTER TABLE salvos ADD COLUMN IF NOT EXISTS data_nascimento DATE`

  // ── Prayers table ──
  await sql`
    CREATE TABLE IF NOT EXISTS motivos_oracao (
      id SERIAL PRIMARY KEY,
      motivo TEXT NOT NULL,
      data_fim DATE NOT NULL,
      ativo BOOLEAN DEFAULT TRUE,
      data_criacao TIMESTAMPTZ DEFAULT NOW()
    )
  `

  // ── Comunicação — Checklist de progresso ──
  await sql`
    CREATE TABLE IF NOT EXISTS checklist_progresso (
      id SERIAL PRIMARY KEY,
      culto_data DATE NOT NULL,
      area_id VARCHAR(50) NOT NULL,
      passo_id VARCHAR(50) NOT NULL,
      usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
      marcado BOOLEAN DEFAULT FALSE,
      atualizado_em TIMESTAMPTZ DEFAULT NOW(),
      UNIQUE(culto_data, area_id, passo_id, usuario_id)
    )
  `

  // ── Comunicação — Passos customizados por checklist ──
  await sql`
    CREATE TABLE IF NOT EXISTS checklist_passos_customizados (
      id SERIAL PRIMARY KEY,
      culto_data DATE NOT NULL,
      area_id VARCHAR(50) NOT NULL,
      titulo VARCHAR(255) NOT NULL,
      descricao TEXT DEFAULT '',
      tipo VARCHAR(20) NOT NULL DEFAULT 'pre',
      criado_em TIMESTAMPTZ DEFAULT NOW(),
      UNIQUE(culto_data, area_id, titulo)
    )
  `

  // ── Comunicação — Passos desabilitados por área ──
  await sql`
    CREATE TABLE IF NOT EXISTS area_passos_desabilitados (
      id SERIAL PRIMARY KEY,
      area_id VARCHAR(50) NOT NULL,
      passo_id VARCHAR(50) NOT NULL,
      desabilitado_em TIMESTAMPTZ DEFAULT NOW(),
      UNIQUE(area_id, passo_id)
    )
  `

  // Edições dos passos padrão. O texto original vive em procedimentos.ts (código),
  // então a alteração feita pelo coordenador é guardada aqui como sobreposição.
  await sql`
    CREATE TABLE IF NOT EXISTS area_passos_override (
      id SERIAL PRIMARY KEY,
      area_id VARCHAR(50) NOT NULL,
      passo_id VARCHAR(50) NOT NULL,
      titulo TEXT NOT NULL,
      descricao TEXT DEFAULT '',
      atualizado_em TIMESTAMPTZ DEFAULT NOW(),
      UNIQUE(area_id, passo_id)
    )
  `

  // ── Eventos ──
  // Ministérios de apoio são uma tabela própria: a tabela `ministerios` é do
  // Financeiro (centros de custo) e misturar Datashow/Iluminação lá poluiria
  // o dashboard financeiro.
  await sql`
    CREATE TABLE IF NOT EXISTS ministerios_apoio (
      id SERIAL PRIMARY KEY,
      nome VARCHAR(100) NOT NULL UNIQUE,
      descricao TEXT DEFAULT '',
      ativo BOOLEAN NOT NULL DEFAULT TRUE,
      data_criacao TIMESTAMPTZ DEFAULT NOW()
    )
  `

  await sql`
    CREATE TABLE IF NOT EXISTS eventos (
      id SERIAL PRIMARY KEY,
      nome VARCHAR(200) NOT NULL,
      descricao TEXT DEFAULT '',
      data_inicio DATE NOT NULL,
      data_fim DATE,
      hora_inicio VARCHAR(5) DEFAULT '',
      hora_fim VARCHAR(5) DEFAULT '',
      local VARCHAR(200) DEFAULT '',
      responsavel_nome VARCHAR(150) NOT NULL,
      responsavel_telefone VARCHAR(20) DEFAULT '',
      status VARCHAR(20) NOT NULL DEFAULT 'planejado' CHECK (status IN ('planejado', 'confirmado', 'cancelado')),
      observacoes TEXT DEFAULT '',
      criado_por_usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
      data_criacao TIMESTAMPTZ DEFAULT NOW(),
      data_atualizacao TIMESTAMPTZ DEFAULT NOW()
    )
  `
  await sql`CREATE INDEX IF NOT EXISTS idx_eventos_data_inicio ON eventos (data_inicio)`

  await sql`
    CREATE TABLE IF NOT EXISTS evento_ministerios_apoio (
      evento_id INTEGER NOT NULL REFERENCES eventos(id) ON DELETE CASCADE,
      ministerio_apoio_id INTEGER NOT NULL REFERENCES ministerios_apoio(id) ON DELETE RESTRICT,
      observacao TEXT DEFAULT '',
      PRIMARY KEY (evento_id, ministerio_apoio_id)
    )
  `

  const apoioExistentes = await sql`SELECT COUNT(*) AS cnt FROM ministerios_apoio`
  if (Number((apoioExistentes[0] as { cnt: string }).cnt) === 0) {
    await sql`
      INSERT INTO ministerios_apoio (nome, descricao) VALUES
        ('Comunicação', 'Divulgação, artes e redes sociais'),
        ('Filmagem', 'Captação de vídeo do evento'),
        ('Fotografia', 'Cobertura fotográfica'),
        ('Iluminação', 'Operação de luz'),
        ('Datashow', 'Projeção de letras, slides e vídeos'),
        ('Som', 'Mix e operação de áudio'),
        ('Transmissão', 'Transmissão ao vivo'),
        ('Recepção', 'Acolhimento das pessoas')
      ON CONFLICT (nome) DO NOTHING
    `
  }

  // ── Conecta (negócios dos membros e vagas de emprego) ──
  // Exibidos numa página pública (/conecta): autorizacao_divulgacao registra que
  // a pessoa consentiu em ter seus contatos divulgados.
  await sql`
    CREATE TABLE IF NOT EXISTS negocios (
      id SERIAL PRIMARY KEY,
      nome VARCHAR(150) NOT NULL,
      membro_nome VARCHAR(150) NOT NULL,
      categoria VARCHAR(80) NOT NULL,
      historico TEXT DEFAULT '',
      logo TEXT DEFAULT '',
      logo_atualizado_em TIMESTAMPTZ,
      telefone VARCHAR(20) DEFAULT '',
      email VARCHAR(200) DEFAULT '',
      instagram VARCHAR(100) DEFAULT '',
      site VARCHAR(200) DEFAULT '',
      cidade VARCHAR(100) DEFAULT '',
      autorizacao_divulgacao BOOLEAN NOT NULL DEFAULT FALSE,
      ativo BOOLEAN NOT NULL DEFAULT TRUE,
      criado_por_usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
      data_criacao TIMESTAMPTZ DEFAULT NOW(),
      data_atualizacao TIMESTAMPTZ DEFAULT NOW()
    )
  `

  // Produtos e serviços que cada negócio oferece
  await sql`
    CREATE TABLE IF NOT EXISTS negocio_itens (
      id SERIAL PRIMARY KEY,
      negocio_id INTEGER NOT NULL REFERENCES negocios(id) ON DELETE CASCADE,
      tipo VARCHAR(10) NOT NULL DEFAULT 'produto' CHECK (tipo IN ('produto', 'servico')),
      nome VARCHAR(150) NOT NULL,
      descricao TEXT DEFAULT '',
      preco VARCHAR(60) DEFAULT '',
      ordem INTEGER NOT NULL DEFAULT 0
    )
  `
  await sql`CREATE INDEX IF NOT EXISTS idx_negocio_itens_negocio ON negocio_itens (negocio_id, ordem)`

  await sql`
    CREATE TABLE IF NOT EXISTS vagas (
      id SERIAL PRIMARY KEY,
      titulo VARCHAR(150) NOT NULL,
      empresa VARCHAR(150) NOT NULL,
      descricao TEXT DEFAULT '',
      requisitos TEXT DEFAULT '',
      tipo VARCHAR(20) NOT NULL DEFAULT 'clt' CHECK (tipo IN ('clt', 'pj', 'estagio', 'temporario', 'freelancer', 'outro')),
      modalidade VARCHAR(20) NOT NULL DEFAULT 'presencial' CHECK (modalidade IN ('presencial', 'remoto', 'hibrido')),
      local VARCHAR(150) DEFAULT '',
      salario VARCHAR(100) DEFAULT '',
      contato_nome VARCHAR(150) NOT NULL,
      contato_telefone VARCHAR(20) DEFAULT '',
      contato_email VARCHAR(200) DEFAULT '',
      como_candidatar TEXT DEFAULT '',
      data_expiracao DATE NOT NULL,
      autorizacao_divulgacao BOOLEAN NOT NULL DEFAULT FALSE,
      ativo BOOLEAN NOT NULL DEFAULT TRUE,
      criado_por_usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
      data_criacao TIMESTAMPTZ DEFAULT NOW(),
      data_atualizacao TIMESTAMPTZ DEFAULT NOW()
    )
  `
}

// ─── Pastores──────────────────────────────────────────────────────────────

export async function getPastores() {
  const sql = getDb()
  const rows = await sql`SELECT * FROM pastores ORDER BY nome`
  return rows
}

export async function getPastor(id: number) {
  const sql = getDb()
  const rows = await sql`SELECT * FROM pastores WHERE id = ${id}`
  if (rows.length === 0) return null
  return rows[0]
}

export async function criarPastor(dados: Record<string, unknown>): Promise<number> {
  const sql = getDb()
  const nome = (dados.nome as string) ?? ''
  const telefone = (dados.telefone as string) ?? ''
  const endereco = (dados.endereco as string) ?? ''
  const numero = (dados.numero as string) ?? ''
  const bairro = (dados.bairro as string) ?? ''
  const cidade = (dados.cidade as string) ?? ''
  const estado = (dados.estado as string) ?? ''
  const imagem = (dados.imagem as string) ?? ''
  const rows = await sql`
    INSERT INTO pastores (nome, telefone, endereco, numero, bairro, cidade, estado, imagem)
    VALUES (${nome}, ${telefone}, ${endereco}, ${numero}, ${bairro}, ${cidade}, ${estado}, ${imagem})
    RETURNING id
  `
  return (rows[0] as { id: number }).id
}

export async function updatePastor(id: number, dados: Record<string, unknown>): Promise<void> {
  const sql = getDb()
  const pastor = await getPastor(id)
  if (!pastor) return
  const p = pastor as Record<string, unknown>
  const nome = (dados.nome as string) ?? p.nome
  const telefone = (dados.telefone as string) ?? p.telefone
  const endereco = (dados.endereco as string) ?? p.endereco
  const numero = (dados.numero as string) ?? p.numero ?? ''
  const bairro = (dados.bairro as string) ?? p.bairro ?? ''
  const cidade = (dados.cidade as string) ?? p.cidade ?? ''
  const estado = (dados.estado as string) ?? p.estado ?? ''
  const imagem = (dados.imagem as string) ?? p.imagem
  await sql`
    UPDATE pastores
    SET nome = ${nome}, telefone = ${telefone}, endereco = ${endereco},
        numero = ${numero}, bairro = ${bairro}, cidade = ${cidade}, estado = ${estado}, imagem = ${imagem}
    WHERE id = ${id}
  `
}

export async function deletePastor(id: number): Promise<void> {
  const sql = getDb()
  await sql`DELETE FROM pastores WHERE id = ${id}`
}

export async function pastorTemAgendamentos(id: number): Promise<boolean> {
  const sql = getDb()
  const rows = await sql`
    SELECT COUNT(*) AS cnt FROM agendamentos
    WHERE pastor_id = ${id} AND status NOT IN ('cancelado')
  `
  return Number((rows[0] as { cnt: string }).cnt) > 0
}

// ─── Agendamentos Pastorais ────────────────────────────────────────────────

export async function criarAgendamentoPastoral(dados: Record<string, unknown>): Promise<number> {
  const sql = getDb()
  const nome_fiel = (dados.nome_fiel as string) ?? ''
  const telefone = (dados.telefone as string) ?? ''
  const assunto = (dados.assunto as string) ?? ''
  const pastor_id = (dados.pastor_id as number) ?? 0
  const data = (dados.data as string) ?? ''
  const hora = (dados.hora as string) ?? ''
  const duracao_min = (dados.duracao_min as number) ?? 30
  const status = (dados.status as string) ?? 'pendente'
  const recorrencia = (dados.recorrencia as string) ?? 'nenhuma'
  const observacoes = (dados.observacoes as string) ?? ''

  const [hh, mm] = hora.split(':').map(Number)
  const endMin = hh * 60 + mm + duracao_min
  const endHora = `${String(Math.floor(endMin / 60)).padStart(2, '0')}:${String(endMin % 60).padStart(2, '0')}`
  const bloqueados = await sql`
    SELECT id FROM bloqueios
    WHERE pastor_id = ${pastor_id}
      AND data = ${data}::date
      AND LEFT(hora::text, 5) >= ${hora}
      AND LEFT(hora::text, 5) < ${endHora}
    LIMIT 1
  `
  if (bloqueados.length > 0) {
    throw new Error('BLOQUEADO: Este horário está bloqueado para o pastor.')
  }

  const rows = await sql`
    INSERT INTO agendamentos (nome_fiel, telefone, assunto, pastor_id, data, hora, duracao_min, status, recorrencia, observacoes)
    VALUES (${nome_fiel}, ${telefone}, ${assunto}, ${pastor_id}, ${data}::date, ${hora}::time, ${duracao_min}, ${status}, ${recorrencia}, ${observacoes})
    RETURNING id
  `
  return (rows[0] as { id: number }).id
}

export async function getAgendamentoPastoral(id: number) {
  const sql = getDb()
  const rows = await sql`
    SELECT a.*, p.nome AS pastor_nome, p.telefone AS pastor_tel
    FROM agendamentos a
    LEFT JOIN pastores p ON a.pastor_id = p.id
    WHERE a.id = ${id}
  `
  if (rows.length === 0) return null
  return rows[0]
}

export async function getAgendamentosPastorais(opts?: {
  pastorId?: number
  dataInicio?: string
  dataFim?: string
  status?: string
}) {
  const sql = getDb()
  const { pastorId, dataInicio, dataFim, status } = opts ?? {}

  let rows

  if (pastorId && dataInicio && dataFim && status) {
    rows = await sql`
      SELECT a.*, p.nome AS pastor_nome, p.telefone AS pastor_tel
      FROM agendamentos a
      LEFT JOIN pastores p ON a.pastor_id = p.id
      WHERE a.pastor_id = ${pastorId}
        AND a.data >= ${dataInicio}::date
        AND a.data <= ${dataFim}::date
        AND a.status = ${status}
      ORDER BY a.data, a.hora
    `
  } else if (pastorId && dataInicio && dataFim) {
    rows = await sql`
      SELECT a.*, p.nome AS pastor_nome, p.telefone AS pastor_tel
      FROM agendamentos a
      LEFT JOIN pastores p ON a.pastor_id = p.id
      WHERE a.pastor_id = ${pastorId}
        AND a.data >= ${dataInicio}::date
        AND a.data <= ${dataFim}::date
      ORDER BY a.data, a.hora
    `
  } else if (pastorId && status) {
    rows = await sql`
      SELECT a.*, p.nome AS pastor_nome, p.telefone AS pastor_tel
      FROM agendamentos a
      LEFT JOIN pastores p ON a.pastor_id = p.id
      WHERE a.pastor_id = ${pastorId}
        AND a.status = ${status}
      ORDER BY a.data, a.hora
    `
  } else if (pastorId) {
    rows = await sql`
      SELECT a.*, p.nome AS pastor_nome, p.telefone AS pastor_tel
      FROM agendamentos a
      LEFT JOIN pastores p ON a.pastor_id = p.id
      WHERE a.pastor_id = ${pastorId}
      ORDER BY a.data, a.hora
    `
  } else if (dataInicio && dataFim && status) {
    rows = await sql`
      SELECT a.*, p.nome AS pastor_nome, p.telefone AS pastor_tel
      FROM agendamentos a
      LEFT JOIN pastores p ON a.pastor_id = p.id
      WHERE a.data >= ${dataInicio}::date
        AND a.data <= ${dataFim}::date
        AND a.status = ${status}
      ORDER BY a.data, a.hora
    `
  } else if (dataInicio && dataFim) {
    rows = await sql`
      SELECT a.*, p.nome AS pastor_nome, p.telefone AS pastor_tel
      FROM agendamentos a
      LEFT JOIN pastores p ON a.pastor_id = p.id
      WHERE a.data >= ${dataInicio}::date
        AND a.data <= ${dataFim}::date
      ORDER BY a.data, a.hora
    `
  } else if (status) {
    rows = await sql`
      SELECT a.*, p.nome AS pastor_nome, p.telefone AS pastor_tel
      FROM agendamentos a
      LEFT JOIN pastores p ON a.pastor_id = p.id
      WHERE a.status = ${status}
      ORDER BY a.data, a.hora
    `
  } else {
    rows = await sql`
      SELECT a.*, p.nome AS pastor_nome, p.telefone AS pastor_tel
      FROM agendamentos a
      LEFT JOIN pastores p ON a.pastor_id = p.id
      ORDER BY a.data, a.hora
    `
  }

  return rows
}

export async function updateAgendamentoPastoral(id: number, dados: Record<string, unknown>): Promise<void> {
  const sql = getDb()
  const atual = await getAgendamentoPastoral(id)
  if (!atual) return
  const a = atual as Record<string, unknown>

  const nome_fiel = (dados.nome_fiel as string) ?? a.nome_fiel
  const telefone = (dados.telefone as string) ?? a.telefone
  const assunto = (dados.assunto as string) ?? a.assunto
  const pastor_id = (dados.pastor_id as number) ?? a.pastor_id
  const data = (dados.data as string) ?? a.data
  const hora = (dados.hora as string) ?? a.hora
  const duracao_min = (dados.duracao_min as number) ?? a.duracao_min ?? 30
  const status = (dados.status as string) ?? a.status
  const recorrencia = (dados.recorrencia as string) ?? a.recorrencia
  const observacoes = (dados.observacoes as string) ?? a.observacoes
  const lembrete_enviado = (dados.lembrete_enviado as number) ?? a.lembrete_enviado
  const confirmacao_enviada = (dados.confirmacao_enviada as number) ?? a.confirmacao_enviada

  await sql`
    UPDATE agendamentos
    SET
      nome_fiel = ${nome_fiel},
      telefone = ${telefone},
      assunto = ${assunto},
      pastor_id = ${pastor_id},
      data = ${data}::date,
      hora = ${hora}::time,
      duracao_min = ${duracao_min},
      status = ${status},
      recorrencia = ${recorrencia},
      observacoes = ${observacoes},
      lembrete_enviado = ${lembrete_enviado},
      confirmacao_enviada = ${confirmacao_enviada}
    WHERE id = ${id}
  `
}

export async function deleteAgendamentoPastoral(id: number): Promise<void> {
  const sql = getDb()
  await sql`DELETE FROM agendamentos WHERE id = ${id}`
}

export async function checarConflito(
  pastorId: number,
  data: string,
  hora: string,
  duracao = 30,
  ignorarId?: number
) {
  const sql = getDb()
  let rows
  if (ignorarId) {
    rows = await sql`
      SELECT * FROM agendamentos
      WHERE pastor_id = ${pastorId}
        AND data = ${data}::date
        AND status NOT IN ('cancelado')
        AND id != ${ignorarId}
        AND hora::time < (${hora}::time + (${duracao} || ' minutes')::interval)
        AND (hora::time + (duracao_min || ' minutes')::interval) > ${hora}::time
      LIMIT 1
    `
  } else {
    rows = await sql`
      SELECT * FROM agendamentos
      WHERE pastor_id = ${pastorId}
        AND data = ${data}::date
        AND status NOT IN ('cancelado')
        AND hora::time < (${hora}::time + (${duracao} || ' minutes')::interval)
        AND (hora::time + (duracao_min || ' minutes')::interval) > ${hora}::time
      LIMIT 1
    `
  }
  if (rows.length === 0) return null
  return rows[0]
}

function agoraBrasil(): { data: string; hora: string } {
  const now = new Date()
  const fmt = new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hour12: false,
  })
  const p = fmt.formatToParts(now)
  const get = (t: string) => p.find((x) => x.type === t)?.value ?? '00'
  return { data: `${get('year')}-${get('month')}-${get('day')}`, hora: `${get('hour')}:${get('minute')}` }
}

export async function getProximoHorarioLivre(
  pastorId: number,
  aPartir?: string
): Promise<{ data: string; hora: string } | null> {
  const sql = getDb()
  const br = agoraBrasil()
  const dataBase = aPartir ?? br.data
  const horaMin = dataBase === br.data ? br.hora : '00:00'

  const rows = await sql`
    WITH slots AS (
      SELECT
        (gs_date::date)::text AS data,
        to_char(('08:00'::time + (gs_h * INTERVAL '30 minutes')), 'HH24:MI') AS hora
      FROM
        generate_series(
          ${dataBase}::date,
          ${dataBase}::date + INTERVAL '30 days',
          INTERVAL '1 day'
        ) AS gs_date,
        generate_series(0, 21) AS gs_h
    ),
    ocupados AS (
      SELECT
        a.data::text,
        LEFT((a.hora::time + (g.offset_min * INTERVAL '1 minute'))::text, 5) AS hora
      FROM agendamentos a
      CROSS JOIN generate_series(0, a.duracao_min - 1, 30) AS g(offset_min)
      WHERE a.pastor_id = ${pastorId}
        AND a.status NOT IN ('cancelado')
        AND a.data >= ${dataBase}::date
        AND a.data <= ${dataBase}::date + INTERVAL '30 days'
      UNION ALL
      SELECT data::text, LEFT(hora::text, 5) AS hora
      FROM bloqueios
      WHERE pastor_id = ${pastorId}
        AND data >= ${dataBase}::date
        AND data <= ${dataBase}::date + INTERVAL '30 days'
    )
    SELECT s.data, s.hora
    FROM slots s
    WHERE NOT EXISTS (
      SELECT 1 FROM ocupados o
      WHERE o.data = s.data AND o.hora = s.hora
    )
    AND (s.data > ${dataBase} OR (s.data = ${dataBase} AND s.hora > ${horaMin}))
    ORDER BY s.data, s.hora
    LIMIT 1
  `

  if (rows.length === 0) return null
  const row = rows[0] as { data: string; hora: string }
  return { data: row.data, hora: row.hora }
}

// ─── Bloqueios ─────────────────────────────────────────────────────────────

export async function getBloqueios(pastorId: number, dataInicio: string, dataFim: string) {
  const sql = getDb()
  const rows = await sql`
    SELECT b.*, p.nome AS pastor_nome
    FROM bloqueios b
    LEFT JOIN pastores p ON b.pastor_id = p.id
    WHERE b.pastor_id = ${pastorId}
      AND b.data >= ${dataInicio}::date
      AND b.data <= ${dataFim}::date
    ORDER BY b.data, b.hora
  `
  return rows
}

export async function criarBloqueio(pastorId: number, data: string, hora: string, motivo?: string): Promise<number> {
  const sql = getDb()
  const mot = motivo ?? ''
  const rows = await sql`
    INSERT INTO bloqueios (pastor_id, data, hora, motivo)
    VALUES (${pastorId}, ${data}::date, ${hora}::time, ${mot})
    RETURNING id
  `
  return (rows[0] as { id: number }).id
}

export async function deleteBloqueio(id: number): Promise<void> {
  const sql = getDb()
  await sql`DELETE FROM bloqueios WHERE id = ${id}`
}

export async function criarBloqueiosDia(pastorId: number, data: string, motivo: string): Promise<void> {
  const sql = getDb()
  const HORAS = ['08:00','08:30','09:00','09:30','10:00','10:30','11:00','11:30','12:00','13:00','14:00','14:30','15:00','15:30','16:00','16:30','17:00','17:30','18:00']
  await sql`DELETE FROM bloqueios WHERE pastor_id = ${pastorId} AND data = ${data}::date`
  for (const hora of HORAS) {
    await sql`INSERT INTO bloqueios (pastor_id, data, hora, motivo) VALUES (${pastorId}, ${data}::date, ${hora}::time, ${motivo})`
  }
}

export async function deleteBloqueiosDia(pastorId: number, data: string): Promise<void> {
  const sql = getDb()
  await sql`DELETE FROM bloqueios WHERE pastor_id = ${pastorId} AND data = ${data}::date`
}

export async function getSlotsPastor(pastorId: number, dataInicio: string, dataFim: string): Promise<Map<string, { tipo: string; dados: Record<string, unknown> }>> {
  const sql = getDb()

  const agendamentosRows = await sql`
    SELECT
      a.id,
      a.data::text,
      LEFT((a.hora::time + (g.offset_min * INTERVAL '1 minute'))::text, 5) AS hora,
      a.status,
      a.nome_fiel,
      a.telefone,
      a.assunto,
      a.observacoes,
      a.duracao_min,
      a.hora::text AS hora_inicio
    FROM agendamentos a
    CROSS JOIN generate_series(0, a.duracao_min - 1, 30) AS g(offset_min)
    WHERE a.pastor_id = ${pastorId}
      AND a.data >= ${dataInicio}::date
      AND a.data <= ${dataFim}::date
      AND a.status NOT IN ('cancelado')
    ORDER BY a.data, hora
  `

  const bloqueiosRows = await sql`
    SELECT id, data::text, LEFT(hora::text, 5) AS hora, motivo
    FROM bloqueios
    WHERE pastor_id = ${pastorId}
      AND data >= ${dataInicio}::date
      AND data <= ${dataFim}::date
    ORDER BY data, hora
  `

  const mapa = new Map<string, { tipo: string; dados: Record<string, unknown> }>()

  for (const row of agendamentosRows) {
    const r = row as { data: string; hora: string; status: string; [key: string]: unknown }
    const chave = `${r.data}|${r.hora}`
    mapa.set(chave, {
      tipo: r.status === 'confirmado' ? 'confirmado' : 'pendente',
      dados: r as Record<string, unknown>,
    })
  }

  for (const row of bloqueiosRows) {
    const r = row as { data: string; hora: string; [key: string]: unknown }
    const chave = `${r.data}|${r.hora}`
    if (!mapa.has(chave)) {
      mapa.set(chave, {
        tipo: 'bloqueado',
        dados: r as Record<string, unknown>,
      })
    }
  }

  return mapa
}

// ─── Fiéis ─────────────────────────────────────────────────────────────────

export async function buscarFieis(termo?: string) {
  const sql = getDb()
  if (termo && termo.trim() !== '') {
    const like = `%${termo}%`
    const rows = await sql`
      SELECT * FROM fieis
      WHERE nome ILIKE ${like} OR telefone ILIKE ${like}
      ORDER BY nome
    `
    return rows
  }
  const rows = await sql`SELECT * FROM fieis ORDER BY nome`
  return rows
}

export async function getFiel(id: number) {
  const sql = getDb()
  const rows = await sql`SELECT * FROM fieis WHERE id = ${id}`
  if (rows.length === 0) return null
  return rows[0]
}

export async function salvarFiel(dados: Record<string, unknown>): Promise<number> {
  const sql = getDb()
  const nome = (dados.nome as string) ?? ''
  const telefone = (dados.telefone as string) ?? ''
  const email = (dados.email as string) ?? ''
  const endereco = (dados.endereco as string) ?? ''
  const numero = (dados.numero as string) ?? ''
  const bairro = (dados.bairro as string) ?? ''
  const cidade = (dados.cidade as string) ?? ''
  const estado = (dados.estado as string) ?? ''
  const observacoes = (dados.observacoes as string) ?? ''
  const rows = await sql`
    INSERT INTO fieis (nome, telefone, email, endereco, numero, bairro, cidade, estado, observacoes)
    VALUES (${nome}, ${telefone}, ${email}, ${endereco}, ${numero}, ${bairro}, ${cidade}, ${estado}, ${observacoes})
    RETURNING id
  `
  return (rows[0] as { id: number }).id
}

export async function updateFiel(id: number, dados: Record<string, unknown>): Promise<void> {
  const sql = getDb()
  const atual = await getFiel(id)
  if (!atual) return
  const a = atual as Record<string, unknown>
  const nome = (dados.nome as string) ?? a.nome
  const telefone = (dados.telefone as string) ?? a.telefone
  const email = (dados.email as string) ?? a.email
  const endereco = (dados.endereco as string) ?? a.endereco
  const numero = (dados.numero as string) ?? a.numero ?? ''
  const bairro = (dados.bairro as string) ?? a.bairro ?? ''
  const cidade = (dados.cidade as string) ?? a.cidade ?? ''
  const estado = (dados.estado as string) ?? a.estado ?? ''
  const observacoes = (dados.observacoes as string) ?? a.observacoes
  await sql`
    UPDATE fieis
    SET nome = ${nome}, telefone = ${telefone}, email = ${email}, endereco = ${endereco},
        numero = ${numero}, bairro = ${bairro}, cidade = ${cidade}, estado = ${estado}, observacoes = ${observacoes}
    WHERE id = ${id}
  `
}

export async function deleteFiel(id: number): Promise<void> {
  const sql = getDb()
  await sql`DELETE FROM fieis WHERE id = ${id}`
}

// ─── Configurações ─────────────────────────────────────────────────────────

export async function getConfiguracoes() {
  const sql = getDb()
  const rows = await sql`SELECT * FROM configuracoes WHERE id = 1`
  if (rows.length === 0) {
    return { id: 1, horas_lembrete: 24, msg_confirmacao: '', msg_lembrete: '', msg_cancelamento: '', msg_remarcacao: '', msg_pastor: '', imagem_fundo_dashboard: '' }
  }
  return rows[0]
}

export async function updateConfiguracoes(dados: Record<string, unknown>): Promise<void> {
  const sql = getDb()
  const atual = await getConfiguracoes() as Record<string, unknown>
  const horas_lembrete = (dados.horas_lembrete as number) ?? atual.horas_lembrete
  const msg_confirmacao = (dados.msg_confirmacao as string) ?? atual.msg_confirmacao
  const msg_lembrete = (dados.msg_lembrete as string) ?? atual.msg_lembrete
  const msg_cancelamento = (dados.msg_cancelamento as string) ?? atual.msg_cancelamento
  const msg_remarcacao = (dados.msg_remarcacao as string) ?? atual.msg_remarcacao
  const msg_pastor = (dados.msg_pastor as string) ?? atual.msg_pastor
  const imagem_fundo_dashboard = (dados.imagem_fundo_dashboard as string) ?? atual.imagem_fundo_dashboard

  await sql`
    UPDATE configuracoes
    SET
      horas_lembrete = ${horas_lembrete},
      msg_confirmacao = ${msg_confirmacao},
      msg_lembrete = ${msg_lembrete},
      msg_cancelamento = ${msg_cancelamento},
      msg_remarcacao = ${msg_remarcacao},
      msg_pastor = ${msg_pastor},
      imagem_fundo_dashboard = ${imagem_fundo_dashboard}
    WHERE id = 1
  `
}

// ─── Horários de Atendimento ───────────────────────────────────────────────

export async function getHorarios() {
  const sql = getDb()
  const rows = await sql`
    SELECT
      dia_semana,
      ativo,
      LEFT(inicio::text, 5) AS inicio,
      CASE WHEN intervalo_inicio IS NOT NULL THEN LEFT(intervalo_inicio::text, 5) END AS intervalo_inicio,
      CASE WHEN intervalo_fim IS NOT NULL THEN LEFT(intervalo_fim::text, 5) END AS intervalo_fim,
      LEFT(fim::text, 5) AS fim
    FROM horarios_atendimento
    ORDER BY dia_semana
  `
  return rows
}

export async function salvarHorarios(horarios: Array<{
  dia_semana: number
  ativo: boolean
  inicio: string
  intervalo_inicio: string | null
  intervalo_fim: string | null
  fim: string
}>): Promise<void> {
  const sql = getDb()
  for (const h of horarios) {
    const ini: string | null = h.intervalo_inicio || null
    const ifim: string | null = h.intervalo_fim || null
    await sql`
      INSERT INTO horarios_atendimento (dia_semana, ativo, inicio, intervalo_inicio, intervalo_fim, fim)
      VALUES (${h.dia_semana}, ${h.ativo}, ${h.inicio}, ${ini}, ${ifim}, ${h.fim})
      ON CONFLICT (dia_semana) DO UPDATE SET
        ativo            = EXCLUDED.ativo,
        inicio           = EXCLUDED.inicio,
        intervalo_inicio = EXCLUDED.intervalo_inicio,
        intervalo_fim    = EXCLUDED.intervalo_fim,
        fim              = EXCLUDED.fim
    `
  }
}

// ─── Férias ────────────────────────────────────────────────────────────────

function datesBetween(start: string, end: string): string[] {
  const dates: string[] = []
  const d = new Date(start + 'T12:00:00')
  const e = new Date(end + 'T12:00:00')
  while (d <= e) {
    dates.push(d.toISOString().slice(0, 10))
    d.setDate(d.getDate() + 1)
  }
  return dates
}

export async function getFerias(pastorId: number) {
  const sql = getDb()
  const rows = await sql`
    SELECT id, pastor_id, data_inicio::text, data_fim::text, motivo, data_criacao
    FROM ferias WHERE pastor_id = ${pastorId} ORDER BY data_inicio
  `
  return rows
}

export async function criarFerias(pastorId: number, dataInicio: string, dataFim: string, motivo: string): Promise<number> {
  const sql = getDb()
  const mot = motivo || 'Férias'
  const rows = await sql`
    INSERT INTO ferias (pastor_id, data_inicio, data_fim, motivo)
    VALUES (${pastorId}, ${dataInicio}::date, ${dataFim}::date, ${mot})
    RETURNING id
  `
  const id = (rows[0] as { id: number }).id
  for (const data of datesBetween(dataInicio, dataFim)) {
    await criarBloqueiosDia(pastorId, data, mot)
  }
  return id
}

export async function deletarFerias(id: number): Promise<void> {
  const sql = getDb()
  const rows = await sql`SELECT pastor_id, data_inicio::text, data_fim::text FROM ferias WHERE id = ${id}`
  if (rows.length === 0) return
  const { pastor_id, data_inicio, data_fim } = rows[0] as { pastor_id: number; data_inicio: string; data_fim: string }
  await sql`DELETE FROM ferias WHERE id = ${id}`
  for (const data of datesBetween(data_inicio, data_fim)) {
    await deleteBloqueiosDia(pastor_id, data)
  }
}

// ─── Educational: Professores ──────────────────────────────────────────────

export async function getProfessores() {
  const sql = getDb()
  const rows = await sql`SELECT * FROM professores ORDER BY nome`
  return rows
}

export async function getProfessor(id: number) {
  const sql = getDb()
  const rows = await sql`SELECT * FROM professores WHERE id = ${id}`
  return rows[0] ?? null
}

export async function criarProfessor(data: Record<string, unknown>) {
  const sql = getDb()
  const rows = await sql`
    INSERT INTO professores (nome, email, telefone, disciplina, endereco, numero, bairro, cidade, estado, observacoes)
    VALUES (${data.nome ?? ''}, ${data.email ?? ''}, ${data.telefone ?? ''}, ${data.disciplina ?? ''},
            ${data.endereco ?? ''}, ${data.numero ?? ''}, ${data.bairro ?? ''}, ${data.cidade ?? ''}, ${data.estado ?? ''}, ${data.observacoes ?? ''})
    RETURNING *
  `
  return rows[0]
}

export async function updateProfessor(id: number, data: Record<string, unknown>) {
  const sql = getDb()
  const rows = await sql`
    UPDATE professores SET
      nome = COALESCE(${data.nome ?? null}, nome),
      email = COALESCE(${data.email ?? null}, email),
      telefone = COALESCE(${data.telefone ?? null}, telefone),
      disciplina = COALESCE(${data.disciplina ?? null}, disciplina),
      endereco = COALESCE(${data.endereco ?? null}, endereco),
      numero = COALESCE(${data.numero ?? null}, numero),
      bairro = COALESCE(${data.bairro ?? null}, bairro),
      cidade = COALESCE(${data.cidade ?? null}, cidade),
      estado = COALESCE(${data.estado ?? null}, estado),
      observacoes = COALESCE(${data.observacoes ?? null}, observacoes)
    WHERE id = ${id}
    RETURNING *
  `
  return rows[0]
}

export async function deleteProfessor(id: number): Promise<void> {
  const sql = getDb()
  await sql`DELETE FROM professores WHERE id = ${id}`
}

// ─── Educational: Turmas ───────────────────────────────────────────────────

export async function getTurmas() {
  const sql = getDb()
  const rows = await sql`
    SELECT t.*, p.nome AS professor_nome
    FROM turmas t
    LEFT JOIN professores p ON t.professor_id = p.id
    ORDER BY t.nome
  `
  return rows
}

export async function getTurma(id: number) {
  const sql = getDb()
  const rows = await sql`
    SELECT t.*, p.nome AS professor_nome
    FROM turmas t
    LEFT JOIN professores p ON t.professor_id = p.id
    WHERE t.id = ${id}
  `
  return rows[0] ?? null
}

export async function criarTurma(data: Record<string, unknown>) {
  const sql = getDb()
  const rows = await sql`
    INSERT INTO turmas (nome, descricao, professor_id, turno, ano_letivo, ativo)
    VALUES (${data.nome ?? ''}, ${data.descricao ?? ''}, ${data.professor_id ?? null},
            ${data.turno ?? 'Manhã'}, ${data.ano_letivo ?? ''}, ${data.ativo ?? true})
    RETURNING *
  `
  return rows[0]
}

export async function updateTurma(id: number, data: Record<string, unknown>) {
  const sql = getDb()
  const rows = await sql`
    UPDATE turmas SET
      nome = COALESCE(${data.nome ?? null}, nome),
      descricao = COALESCE(${data.descricao ?? null}, descricao),
      professor_id = CASE WHEN ${data.professor_id !== undefined} THEN ${data.professor_id ?? null} ELSE professor_id END,
      turno = COALESCE(${data.turno ?? null}, turno),
      ano_letivo = COALESCE(${data.ano_letivo ?? null}, ano_letivo),
      ativo = COALESCE(${data.ativo ?? null}, ativo)
    WHERE id = ${id}
    RETURNING *
  `
  return rows[0]
}

export async function deleteTurma(id: number): Promise<void> {
  const sql = getDb()
  await sql`DELETE FROM turmas WHERE id = ${id}`
}

// ─── Educational: Alunos ───────────────────────────────────────────────────

export async function getAlunos(filtros?: { turma_id?: number; busca?: string }) {
  const sql = getDb()
  let rows

  if (filtros?.turma_id) {
    rows = await sql`
      SELECT a.*, t.nome AS turma_nome
      FROM alunos a
      LEFT JOIN turmas t ON a.turma_id = t.id
      WHERE a.turma_id = ${filtros.turma_id}
      ORDER BY a.nome
    `
  } else if (filtros?.busca) {
    const busca = `%${filtros.busca}%`
    rows = await sql`
      SELECT a.*, t.nome AS turma_nome
      FROM alunos a
      LEFT JOIN turmas t ON a.turma_id = t.id
      WHERE a.nome ILIKE ${busca} OR a.telefone ILIKE ${busca} OR a.email ILIKE ${busca}
      ORDER BY a.nome
    `
  } else {
    rows = await sql`
      SELECT a.*, t.nome AS turma_nome
      FROM alunos a
      LEFT JOIN turmas t ON a.turma_id = t.id
      ORDER BY a.nome
    `
  }

  return rows
}

export async function getAluno(id: number) {
  const sql = getDb()
  const rows = await sql`
    SELECT a.*, t.nome AS turma_nome
    FROM alunos a
    LEFT JOIN turmas t ON a.turma_id = t.id
    WHERE a.id = ${id}
  `
  return rows[0] ?? null
}

export async function criarAluno(data: Record<string, unknown>) {
  const sql = getDb()
  const rows = await sql`
    INSERT INTO alunos (nome, email, telefone, data_nascimento, turma_id, responsavel,
                        telefone_responsavel, endereco, numero, bairro, cidade, estado, observacoes, ativo)
    VALUES (${data.nome ?? ''}, ${data.email ?? ''}, ${data.telefone ?? ''},
            ${data.data_nascimento || null}, ${data.turma_id ?? null},
            ${data.responsavel ?? ''}, ${data.telefone_responsavel ?? ''},
            ${data.endereco ?? ''}, ${data.numero ?? ''}, ${data.bairro ?? ''}, ${data.cidade ?? ''}, ${data.estado ?? ''},
            ${data.observacoes ?? ''}, ${data.ativo ?? true})
    RETURNING *
  `
  return rows[0]
}

export async function updateAluno(id: number, data: Record<string, unknown>) {
  const sql = getDb()
  const rows = await sql`
    UPDATE alunos SET
      nome = COALESCE(${data.nome ?? null}, nome),
      email = COALESCE(${data.email ?? null}, email),
      telefone = COALESCE(${data.telefone ?? null}, telefone),
      data_nascimento = CASE WHEN ${data.data_nascimento !== undefined} THEN ${data.data_nascimento || null} ELSE data_nascimento END,
      turma_id = CASE WHEN ${data.turma_id !== undefined} THEN ${data.turma_id ?? null} ELSE turma_id END,
      responsavel = COALESCE(${data.responsavel ?? null}, responsavel),
      telefone_responsavel = COALESCE(${data.telefone_responsavel ?? null}, telefone_responsavel),
      endereco = COALESCE(${data.endereco ?? null}, endereco),
      numero = COALESCE(${data.numero ?? null}, numero),
      bairro = COALESCE(${data.bairro ?? null}, bairro),
      cidade = COALESCE(${data.cidade ?? null}, cidade),
      estado = COALESCE(${data.estado ?? null}, estado),
      observacoes = COALESCE(${data.observacoes ?? null}, observacoes),
      ativo = COALESCE(${data.ativo ?? null}, ativo)
    WHERE id = ${id}
    RETURNING *
  `
  return rows[0]
}

export async function deleteAluno(id: number): Promise<void> {
  const sql = getDb()
  await sql`DELETE FROM alunos WHERE id = ${id}`
}

// ─── Educational: Agendamentos (agendamentos_edu) ──────────────────────────

export async function getAgendamentosEdu(filtros?: {
  turma_id?: number
  data?: string
  data_inicio?: string
  data_fim?: string
}) {
  const sql = getDb()

  if (filtros?.turma_id && filtros?.data) {
    const rows = await sql`
      SELECT ag.*, t.nome AS turma_nome, a.nome AS aluno_nome, p.nome AS professor_nome
      FROM agendamentos_edu ag
      LEFT JOIN turmas t ON ag.turma_id = t.id
      LEFT JOIN alunos a ON ag.aluno_id = a.id
      LEFT JOIN professores p ON ag.professor_id = p.id
      WHERE ag.turma_id = ${filtros.turma_id} AND ag.data = ${filtros.data}
      ORDER BY ag.hora
    `
    return rows
  }

  if (filtros?.data_inicio && filtros?.data_fim && filtros?.turma_id) {
    const rows = await sql`
      SELECT ag.*, t.nome AS turma_nome, a.nome AS aluno_nome, p.nome AS professor_nome
      FROM agendamentos_edu ag
      LEFT JOIN turmas t ON ag.turma_id = t.id
      LEFT JOIN alunos a ON ag.aluno_id = a.id
      LEFT JOIN professores p ON ag.professor_id = p.id
      WHERE ag.turma_id = ${filtros.turma_id}
        AND ag.data BETWEEN ${filtros.data_inicio} AND ${filtros.data_fim}
      ORDER BY ag.data, ag.hora
    `
    return rows
  }

  if (filtros?.data_inicio && filtros?.data_fim) {
    const rows = await sql`
      SELECT ag.*, t.nome AS turma_nome, a.nome AS aluno_nome, p.nome AS professor_nome
      FROM agendamentos_edu ag
      LEFT JOIN turmas t ON ag.turma_id = t.id
      LEFT JOIN alunos a ON ag.aluno_id = a.id
      LEFT JOIN professores p ON ag.professor_id = p.id
      WHERE ag.data BETWEEN ${filtros.data_inicio} AND ${filtros.data_fim}
      ORDER BY ag.data, ag.hora
    `
    return rows
  }

  if (filtros?.data) {
    const rows = await sql`
      SELECT ag.*, t.nome AS turma_nome, a.nome AS aluno_nome, p.nome AS professor_nome
      FROM agendamentos_edu ag
      LEFT JOIN turmas t ON ag.turma_id = t.id
      LEFT JOIN alunos a ON ag.aluno_id = a.id
      LEFT JOIN professores p ON ag.professor_id = p.id
      WHERE ag.data = ${filtros.data}
      ORDER BY ag.hora
    `
    return rows
  }

  const rows = await sql`
    SELECT ag.*, t.nome AS turma_nome, a.nome AS aluno_nome, p.nome AS professor_nome
    FROM agendamentos_edu ag
    LEFT JOIN turmas t ON ag.turma_id = t.id
    LEFT JOIN alunos a ON ag.aluno_id = a.id
    LEFT JOIN professores p ON ag.professor_id = p.id
    ORDER BY ag.data DESC, ag.hora
  `
  return rows
}

export async function getAgendamentoEdu(id: number) {
  const sql = getDb()
  const rows = await sql`
    SELECT ag.*, t.nome AS turma_nome, a.nome AS aluno_nome, p.nome AS professor_nome
    FROM agendamentos_edu ag
    LEFT JOIN turmas t ON ag.turma_id = t.id
    LEFT JOIN alunos a ON ag.aluno_id = a.id
    LEFT JOIN professores p ON ag.professor_id = p.id
    WHERE ag.id = ${id}
  `
  return rows[0] ?? null
}

export async function criarAgendamentoEdu(data: Record<string, unknown>) {
  const sql = getDb()
  const rows = await sql`
    INSERT INTO agendamentos_edu (turma_id, aluno_id, professor_id, data, hora, duracao_min, assunto, status, observacoes, recorrencia_id)
    VALUES (${data.turma_id}, ${data.aluno_id ?? null}, ${data.professor_id ?? null},
            ${data.data}, ${data.hora}, ${data.duracao_min ?? 50},
            ${data.assunto ?? ''}, ${data.status ?? 'confirmado'}, ${data.observacoes ?? ''}, ${data.recorrencia_id ?? null})
    RETURNING *
  `
  return rows[0]
}

export async function deleteAgendamentosRecorrenciaFuturos(recorrencia_id: string, data_partir: string): Promise<number> {
  const sql = getDb()
  const rows = await sql`
    DELETE FROM agendamentos_edu
    WHERE recorrencia_id = ${recorrencia_id} AND data >= ${data_partir}
    RETURNING id
  `
  return rows.length
}

export async function updateAgendamentoEdu(id: number, data: Record<string, unknown>) {
  const sql = getDb()
  const rows = await sql`
    UPDATE agendamentos_edu SET
      turma_id   = COALESCE(${data.turma_id ?? null}, turma_id),
      aluno_id   = CASE WHEN ${data.aluno_id !== undefined} THEN ${data.aluno_id ?? null} ELSE aluno_id END,
      professor_id = CASE WHEN ${data.professor_id !== undefined} THEN ${data.professor_id ?? null} ELSE professor_id END,
      data       = COALESCE(${data.data ?? null}, data),
      hora       = COALESCE(${data.hora ?? null}, hora),
      duracao_min = COALESCE(${data.duracao_min ?? null}, duracao_min),
      assunto    = COALESCE(${data.assunto ?? null}, assunto),
      status     = COALESCE(${data.status ?? null}, status),
      observacoes = COALESCE(${data.observacoes ?? null}, observacoes)
    WHERE id = ${id}
    RETURNING *
  `
  return rows[0]
}

export async function deleteAgendamentoEdu(id: number): Promise<void> {
  const sql = getDb()
  await sql`DELETE FROM agendamentos_edu WHERE id = ${id}`
}

// ─── Educational: Stats ────────────────────────────────────────────────────

export async function getStats() {
  const sql = getDb()
  const [alunos, turmas, professores, ativos] = await Promise.all([
    sql`SELECT COUNT(*) AS count FROM alunos`,
    sql`SELECT COUNT(*) AS count FROM turmas`,
    sql`SELECT COUNT(*) AS count FROM professores`,
    sql`SELECT COUNT(*) AS count FROM alunos WHERE ativo = TRUE`,
  ])
  return {
    totalAlunos: Number(alunos[0].count),
    totalTurmas: Number(turmas[0].count),
    totalProfessores: Number(professores[0].count),
    alunosAtivos: Number(ativos[0].count),
  }
}

// ─── Usuários ──────────────────────────────────────────────────────────────

export async function getUsuarioPorLogin(usuario: string) {
  const sql = getDb()
  const rows = await sql`SELECT * FROM usuarios WHERE usuario = ${usuario} AND ativo = TRUE`
  return rows[0] ?? null
}

/**
 * Busca o login incluindo contas inativas, para que o login possa distinguir
 * "senha errada" de "conta desativada" — antes o usuário desativado recebia
 * "usuário ou senha incorretos" e não tinha como saber o motivo.
 */
export async function getUsuarioPorLoginIncluindoInativos(usuario: string) {
  const sql = getDb()
  const rows = await sql`SELECT * FROM usuarios WHERE usuario = ${usuario}`
  return rows[0] ?? null
}

export async function getUsuarios() {
  const sql = getDb()
  const rows = await sql`SELECT id, usuario, nome, email, role, modulos, perfil_id, ativo, data_criacao, criado_por_usuario_id FROM usuarios ORDER BY nome`
  return rows
}

export async function getUsuario(id: number) {
  const sql = getDb()
  const rows = await sql`SELECT id, usuario, nome, email, role, modulos, perfil_id, ativo, data_criacao, criado_por_usuario_id FROM usuarios WHERE id = ${id}`
  return rows[0] ?? null
}

export async function getUsuariosPorCriador(criadorId: number) {
  const sql = getDb()
  const rows = await sql`SELECT id, usuario, nome, email, role, modulos, perfil_id, ativo, data_criacao, criado_por_usuario_id FROM usuarios WHERE criado_por_usuario_id = ${criadorId} ORDER BY nome`
  return rows
}

// ── Liderados de um coordenador ────────────────────────────────────────────
// Um usuário é "liderado" de um coordenador quando o perfil dele pertence a uma
// das áreas de comunicação que o coordenador lidera, ou quando foi criado por ele.
// Usuários criados antes do rastreamento (criado_por_usuario_id = NULL) também
// aparecem, pois o vínculo é resolvido pela área do perfil.

const AREA_LABELS: Record<string, string[]> = {
  'transmissao-youtube': ['transmissão', 'transmissao'],
  'mix-som': ['mix de som', 'mix'],
  'datashow': ['datashow'],
  'cameras': ['câmeras', 'cameras'],
  'iluminacao': ['iluminação', 'iluminacao'],
}

function parsePerms(raw: unknown): string[] {
  try {
    const v = JSON.parse(String(raw ?? '[]'))
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}

/** Áreas de comunicação lideradas pelo coordenador, deduzidas do perfil dele. */
export async function getAreasDoCoordenador(coordenadorId: number): Promise<string[]> {
  const sql = getDb()
  const rows = await sql`
    SELECT p.nome AS perfil_nome, p.permissoes AS permissoes
    FROM usuarios u LEFT JOIN perfis_acesso p ON p.id = u.perfil_id
    WHERE u.id = ${coordenadorId}
  `
  if (rows.length === 0) return []
  const perfilNome = String((rows[0] as any).perfil_nome ?? '').toLowerCase()
  const perms = parsePerms((rows[0] as any).permissoes)

  // Só conta como coordenador da área quem tem permissão de nível gerencial.
  // `.criar` é "marcar checklist" (operador) e não pode entrar aqui, senão o
  // operador viraria líder dos colegas da própria área.
  const areas = new Set<string>()
  for (const p of perms) {
    const m = p.match(/^comunicacao:([a-z0-9-]+)\.(editar|excluir|coordenador)$/)
    if (m) areas.add(m[1])
  }

  // Fallback: perfis antigos não têm a área nas permissões. Usa o nome do perfil,
  // exigindo que ele indique coordenação.
  const temAlgumaScoped = perms.some(p => p.startsWith('comunicacao:'))
  if (areas.size === 0 && !temAlgumaScoped && perfilNome.includes('coordenador')) {
    for (const [areaId, labels] of Object.entries(AREA_LABELS)) {
      if (labels.some(l => perfilNome.includes(l))) areas.add(areaId)
    }
  }
  return [...areas]
}

/** Lista os liderados do coordenador (mesma área do perfil, ou criados por ele). */
export async function getLideradosDoCoordenador(coordenadorId: number) {
  const sql = getDb()
  const areas = await getAreasDoCoordenador(coordenadorId)

  const coordRows = await sql`SELECT perfil_id FROM usuarios WHERE id = ${coordenadorId}`
  const perfilCoordenador = coordRows.length > 0 ? (coordRows[0] as any).perfil_id : null

  // Perfis que pertencem às áreas lideradas (excluindo o próprio perfil do coordenador,
  // para que ele não gerencie outros coordenadores da mesma área)
  let perfisDaArea: number[] = []
  if (areas.length > 0) {
    const perfis = await sql`SELECT id, nome, permissoes FROM perfis_acesso`
    perfisDaArea = perfis
      .filter((p: any) => {
        if (perfilCoordenador != null && Number(p.id) === Number(perfilCoordenador)) return false
        const nome = String(p.nome ?? '').toLowerCase()
        const perms = parsePerms(p.permissoes)
        return areas.some(areaId => {
          if (perms.some(x => x.startsWith(`comunicacao:${areaId}`))) return true
          const labels = AREA_LABELS[areaId] ?? []
          return nome.includes('comunica') && labels.some(l => nome.includes(l))
        })
      })
      .map((p: any) => Number(p.id))
  }

  const rows = await sql`
    SELECT id, usuario, nome, email, role, modulos, perfil_id, ativo, data_criacao, criado_por_usuario_id
    FROM usuarios
    WHERE id <> ${coordenadorId}
      AND role <> 'admin'
      AND (criado_por_usuario_id = ${coordenadorId} OR perfil_id = ANY(${perfisDaArea}::int[]))
    ORDER BY nome
  `
  return rows
}

/** Perfil de operador correspondente a uma área de comunicação. */
export async function getPerfilOperadorDaArea(areaId: string): Promise<number | null> {
  const sql = getDb()
  const perfis = await sql`SELECT id, nome, permissoes FROM perfis_acesso`
  const labels = AREA_LABELS[areaId] ?? []

  // 1) Pelo nome do perfil: "Comunicação — <Área> (Operador)"
  const porNome = perfis.find((p: any) => {
    const nome = String(p.nome ?? '').toLowerCase()
    return nome.includes('operador') && labels.some(l => nome.includes(l))
  })
  if (porNome) return Number((porNome as any).id)

  // 2) Fallback: perfil com permissões da área, mas sem editar/excluir (não é coordenador)
  const porPerms = perfis.find((p: any) => {
    const perms = parsePerms((p as any).permissoes)
    const daArea = perms.some(x => x.startsWith(`comunicacao:${areaId}`))
    if (!daArea) return false
    return !perms.some(x => x.startsWith(`comunicacao:${areaId}`) && (x.endsWith('.editar') || x.endsWith('.excluir')))
  })
  return porPerms ? Number((porPerms as any).id) : null
}

/** True se o coordenador pode gerenciar (senha/status) o usuário alvo. */
export async function coordenadorPodeGerenciar(coordenadorId: number, alvoId: number): Promise<boolean> {
  const liderados = await getLideradosDoCoordenador(coordenadorId)
  return liderados.some((l: any) => Number(l.id) === Number(alvoId))
}

export async function criarUsuario(dados: { usuario: string; senha: string; nome: string; email?: string | null; role?: string; modulos?: string; perfil_id?: number | null; criado_por_usuario_id?: number | null }): Promise<number> {
  const sql = getDb()
  const hash = hashPassword(dados.senha)
  const rows = await sql`
    INSERT INTO usuarios (usuario, senha_hash, nome, email, role, modulos, perfil_id, criado_por_usuario_id)
    VALUES (${dados.usuario}, ${hash}, ${dados.nome}, ${dados.email ?? null}, ${dados.role ?? 'admin'}, ${dados.modulos ?? '*'}, ${dados.perfil_id ?? null}, ${dados.criado_por_usuario_id ?? null})
    RETURNING id
  `
  return (rows[0] as { id: number }).id
}

export async function updateUsuario(id: number, dados: { nome?: string; senha?: string; email?: string | null; role?: string; modulos?: string; perfil_id?: number | null; ativo?: boolean }): Promise<void> {
  const sql = getDb()
  const hasEmail = 'email' in dados
  const hasPerfil = 'perfil_id' in dados
  if (dados.senha) {
    const hash = hashPassword(dados.senha)
    if (hasEmail && hasPerfil) {
      await sql`UPDATE usuarios SET nome = COALESCE(${dados.nome ?? null}, nome), email = ${dados.email ?? null}, perfil_id = ${dados.perfil_id ?? null}, senha_hash = ${hash}, role = COALESCE(${dados.role ?? null}, role), modulos = COALESCE(${dados.modulos ?? null}, modulos), ativo = COALESCE(${dados.ativo ?? null}, ativo) WHERE id = ${id}`
    } else if (hasEmail) {
      await sql`UPDATE usuarios SET nome = COALESCE(${dados.nome ?? null}, nome), email = ${dados.email ?? null}, senha_hash = ${hash}, role = COALESCE(${dados.role ?? null}, role), modulos = COALESCE(${dados.modulos ?? null}, modulos), ativo = COALESCE(${dados.ativo ?? null}, ativo) WHERE id = ${id}`
    } else if (hasPerfil) {
      await sql`UPDATE usuarios SET nome = COALESCE(${dados.nome ?? null}, nome), perfil_id = ${dados.perfil_id ?? null}, senha_hash = ${hash}, role = COALESCE(${dados.role ?? null}, role), modulos = COALESCE(${dados.modulos ?? null}, modulos), ativo = COALESCE(${dados.ativo ?? null}, ativo) WHERE id = ${id}`
    } else {
      await sql`UPDATE usuarios SET nome = COALESCE(${dados.nome ?? null}, nome), senha_hash = ${hash}, role = COALESCE(${dados.role ?? null}, role), modulos = COALESCE(${dados.modulos ?? null}, modulos), ativo = COALESCE(${dados.ativo ?? null}, ativo) WHERE id = ${id}`
    }
  } else {
    if (hasEmail && hasPerfil) {
      await sql`UPDATE usuarios SET nome = COALESCE(${dados.nome ?? null}, nome), email = ${dados.email ?? null}, perfil_id = ${dados.perfil_id ?? null}, role = COALESCE(${dados.role ?? null}, role), modulos = COALESCE(${dados.modulos ?? null}, modulos), ativo = COALESCE(${dados.ativo ?? null}, ativo) WHERE id = ${id}`
    } else if (hasEmail) {
      await sql`UPDATE usuarios SET nome = COALESCE(${dados.nome ?? null}, nome), email = ${dados.email ?? null}, role = COALESCE(${dados.role ?? null}, role), modulos = COALESCE(${dados.modulos ?? null}, modulos), ativo = COALESCE(${dados.ativo ?? null}, ativo) WHERE id = ${id}`
    } else if (hasPerfil) {
      await sql`UPDATE usuarios SET nome = COALESCE(${dados.nome ?? null}, nome), perfil_id = ${dados.perfil_id ?? null}, role = COALESCE(${dados.role ?? null}, role), modulos = COALESCE(${dados.modulos ?? null}, modulos), ativo = COALESCE(${dados.ativo ?? null}, ativo) WHERE id = ${id}`
    } else {
      await sql`UPDATE usuarios SET nome = COALESCE(${dados.nome ?? null}, nome), role = COALESCE(${dados.role ?? null}, role), modulos = COALESCE(${dados.modulos ?? null}, modulos), ativo = COALESCE(${dados.ativo ?? null}, ativo) WHERE id = ${id}`
    }
  }
}

export async function deleteUsuario(id: number): Promise<void> {
  const sql = getDb()
  await sql`DELETE FROM usuarios WHERE id = ${id}`
}

// ─── Carousel Slides ───────────────────────────────────────────────────────

export async function getCarouselSlides() {
  const sql = getDb()
  const rows = await sql`SELECT * FROM carousel_slides ORDER BY ordem, id`
  return rows
}

export async function updateCarouselSlides(slides: Array<{
  id?: number
  ordem: number
  variante: number
  eyebrow: string
  titulo_antes: string
  titulo_italico: string
  titulo_depois: string
  descricao: string
  imagem_fundo: string
  ativo: boolean
}>): Promise<void> {
  const sql = getDb()
  await sql`DELETE FROM carousel_slides`
  for (const s of slides) {
    await sql`
      INSERT INTO carousel_slides (ordem, variante, eyebrow, titulo_antes, titulo_italico, titulo_depois, descricao, imagem_fundo, ativo)
      VALUES (${s.ordem}, ${s.variante}, ${s.eyebrow}, ${s.titulo_antes}, ${s.titulo_italico}, ${s.titulo_depois}, ${s.descricao}, ${s.imagem_fundo}, ${s.ativo})
    `
  }
}

// ─── Perfis de Acesso ──────────────────────────────────────────────────────

export async function getPerfis() {
  const sql = getDb()
  return sql`SELECT * FROM perfis_acesso ORDER BY nome`
}

export async function getPerfil(id: number) {
  const sql = getDb()
  const rows = await sql`SELECT * FROM perfis_acesso WHERE id = ${id}`
  return rows[0] ?? null
}

export async function criarPerfil(dados: { nome: string; descricao?: string; permissoes: string[] }): Promise<number> {
  const sql = getDb()
  const rows = await sql`
    INSERT INTO perfis_acesso (nome, descricao, permissoes, padrao)
    VALUES (${dados.nome}, ${dados.descricao ?? ''}, ${JSON.stringify(dados.permissoes)}, false)
    RETURNING id
  `
  return (rows[0] as { id: number }).id
}

export async function updatePerfil(id: number, dados: { nome?: string; descricao?: string; permissoes?: string[] }): Promise<void> {
  const sql = getDb()
  const perfil = await getPerfil(id) as any
  if (!perfil) return
  const nome = dados.nome ?? perfil.nome
  const descricao = dados.descricao ?? perfil.descricao
  const permissoes = dados.permissoes ? JSON.stringify(dados.permissoes) : perfil.permissoes
  await sql`UPDATE perfis_acesso SET nome = ${nome}, descricao = ${descricao}, permissoes = ${permissoes} WHERE id = ${id}`
}

export async function deletePerfil(id: number): Promise<void> {
  const sql = getDb()
  await sql`DELETE FROM perfis_acesso WHERE id = ${id} AND padrao = FALSE`
}

// ─── Password Reset Tokens ─────────────────────────────────────────────────

export async function criarResetToken(userId: number, token: string): Promise<void> {
  const sql = getDb()
  await sql`DELETE FROM password_reset_tokens WHERE user_id = ${userId} AND used_at IS NULL`
  const expiresAt = new Date(Date.now() + 60 * 60 * 1000) // 1 hora
  await sql`
    INSERT INTO password_reset_tokens (user_id, token, expires_at)
    VALUES (${userId}, ${token}, ${expiresAt.toISOString()})
  `
}

export async function getResetToken(token: string) {
  const sql = getDb()
  const rows = await sql`
    SELECT t.*, u.usuario, u.nome, u.email
    FROM password_reset_tokens t
    JOIN usuarios u ON u.id = t.user_id
    WHERE t.token = ${token}
      AND t.used_at IS NULL
      AND t.expires_at > NOW()
  `
  return rows[0] ?? null
}

export async function consumirResetToken(token: string, novaSenha: string): Promise<boolean> {
  const sql = getDb()
  const row = await getResetToken(token)
  if (!row) return false
  const hash = hashPassword(novaSenha)
  await sql`UPDATE usuarios SET senha_hash = ${hash} WHERE id = ${(row as any).user_id}`
  await sql`UPDATE password_reset_tokens SET used_at = NOW() WHERE token = ${token}`
  return true
}

export async function getUsuarioPorEmail(email: string) {
  const sql = getDb()
  const rows = await sql`SELECT * FROM usuarios WHERE LOWER(email) = LOWER(${email}) AND ativo = TRUE`
  return rows[0] ?? null
}

export async function updateUsuarioEmail(id: number, email: string): Promise<void> {
  const sql = getDb()
  await sql`UPDATE usuarios SET email = ${email} WHERE id = ${id}`
}

// ─── Servos Facilitadores ──────────────────────────────────────────────────

export async function getServosFacilitadores() {
  const sql = getDb()
  const rows = await sql`SELECT * FROM servos_facilitadores WHERE ativo = TRUE ORDER BY nome`
  return (rows as any[]).map(r => ({ ...r, idade: calcularIdade(r.data_nascimento) }))
}

export async function getServoFacilitador(id: number) {
  const sql = getDb()
  const rows = await sql`SELECT * FROM servos_facilitadores WHERE id = ${id} AND ativo = TRUE`
  if (rows.length === 0) return null
  const r = rows[0] as any
  return { ...r, idade: calcularIdade(r.data_nascimento) }
}

export async function criarServoFacilitador(dados: Record<string, unknown>): Promise<number> {
  const sql = getDb()
  const nome = (dados.nome as string) ?? ''
  const dataNascimento = (dados.data_nascimento as string) ?? ''
  const telefone = (dados.telefone as string) ?? ''
  const genero = (dados.genero as string) ?? 'M'
  const endereco = (dados.endereco as string) ?? ''
  const numero = (dados.numero as string) ?? ''
  const complemento = (dados.complemento as string) ?? ''
  const bairro = (dados.bairro as string) ?? ''
  const cidade = (dados.cidade as string) ?? ''
  const uf = (dados.uf as string) ?? ''
  const rows = await sql`
    INSERT INTO servos_facilitadores (nome, data_nascimento, telefone, genero, endereco, numero, complemento, bairro, cidade, uf)
    VALUES (${nome}, ${dataNascimento}, ${telefone}, ${genero}, ${endereco}, ${numero}, ${complemento}, ${bairro}, ${cidade}, ${uf})
    RETURNING id
  `
  return (rows[0] as { id: number }).id
}

export async function updateServoFacilitador(id: number, dados: Record<string, unknown>): Promise<void> {
  const sql = getDb()
  const nome = (dados.nome as string) ?? ''
  const dataNascimento = (dados.data_nascimento as string) ?? ''
  const telefone = (dados.telefone as string) ?? ''
  const genero = (dados.genero as string) ?? 'M'
  const endereco = (dados.endereco as string) ?? ''
  const numero = (dados.numero as string) ?? ''
  const complemento = (dados.complemento as string) ?? ''
  const bairro = (dados.bairro as string) ?? ''
  const cidade = (dados.cidade as string) ?? ''
  const uf = (dados.uf as string) ?? ''
  await sql`
    UPDATE servos_facilitadores
    SET nome = ${nome}, data_nascimento = ${dataNascimento}, telefone = ${telefone}, genero = ${genero}, endereco = ${endereco}, numero = ${numero}, complemento = ${complemento}, bairro = ${bairro}, cidade = ${cidade}, uf = ${uf}
    WHERE id = ${id}
  `
}

export async function deleteServoFacilitador(id: number): Promise<void> {
  const sql = getDb()
  await sql`UPDATE servos_facilitadores SET ativo = FALSE WHERE id = ${id}`
}

// ─── Salvos ────────────────────────────────────────────────────────────────

export async function getSalvos() {
  const sql = getDb()
  const rows = await sql`
    SELECT s.*, sf.nome AS servo_nome, sf.telefone AS servo_telefone, sf.data_nascimento AS servo_data_nascimento, sf.genero AS servo_genero
    FROM salvos s
    LEFT JOIN servos_facilitadores sf ON s.servo_facilitador_id = sf.id
    WHERE s.ativo = TRUE
    ORDER BY s.data_cadastro DESC
  `
  return (rows as any[]).map(r => ({
    ...r,
    servo: r.servo_facilitador_id ? {
      id: r.servo_facilitador_id,
      nome: r.servo_nome,
      telefone: r.servo_telefone,
      data_nascimento: r.servo_data_nascimento,
      genero: r.servo_genero,
    } : undefined,
  }))
}

export async function getSalvo(id: number) {
  const sql = getDb()
  const rows = await sql`
    SELECT s.id, s.nome_responsavel, s.data_cadastro, s.nome, s.telefone, s.idade, s.endereco, s.numero, s.complemento, s.bairro, s.cidade, s.uf, s.servo_facilitador_id, s.data_atribuicao, s.ativo, s.data_criacao,
           sf.id AS servo_id, sf.nome AS servo_nome, sf.telefone AS servo_telefone, sf.data_nascimento AS servo_data_nascimento, sf.genero AS servo_genero
    FROM salvos s
    LEFT JOIN servos_facilitadores sf ON s.servo_facilitador_id = sf.id
    WHERE s.id = ${id}
  `
  if (rows.length === 0) return null
  const r = rows[0] as any
  return {
    id: r.id,
    nome_responsavel: r.nome_responsavel,
    data_cadastro: r.data_cadastro,
    nome: r.nome,
    telefone: r.telefone,
    idade: r.idade,
    endereco: r.endereco,
    numero: r.numero,
    complemento: r.complemento,
    bairro: r.bairro,
    cidade: r.cidade,
    uf: r.uf,
    servo_facilitador_id: r.servo_facilitador_id,
    data_atribuicao: r.data_atribuicao,
    ativo: r.ativo,
    data_criacao: r.data_criacao,
    servo: r.servo_id ? {
      id: r.servo_id,
      nome: r.servo_nome || '',
      telefone: r.servo_telefone || '',
      data_nascimento: r.servo_data_nascimento || '',
      genero: r.servo_genero || 'M',
    } : undefined,
  }
}

export async function criarSalvo(dados: Record<string, unknown>): Promise<number> {
  const sql = getDb()
  const nomeResponsavel = (dados.nome_responsavel as string) ?? ''
  const dataCadastro = (dados.data_cadastro as string) ? (dados.data_cadastro as string) : null
  const nome = (dados.nome as string) ?? ''
  const telefone = (dados.telefone as string) ?? ''
  const idade = dados.idade ? Number(dados.idade) : null
  const dataNascimento = (dados.data_nascimento as string) ? (dados.data_nascimento as string) : null
  const endereco = (dados.endereco as string) ?? ''
  const numero = (dados.numero as string) ?? ''
  const complemento = (dados.complemento as string) ?? ''
  const bairro = (dados.bairro as string) ?? ''
  const cidade = (dados.cidade as string) ?? ''
  const uf = (dados.uf as string) ?? ''
  const rows = await sql`
    INSERT INTO salvos (nome_responsavel, data_cadastro, nome, telefone, idade, data_nascimento, endereco, numero, complemento, bairro, cidade, uf)
    VALUES (${nomeResponsavel}, ${dataCadastro}, ${nome}, ${telefone}, ${idade}, ${dataNascimento}, ${endereco}, ${numero}, ${complemento}, ${bairro}, ${cidade}, ${uf})
    RETURNING id
  `
  return (rows[0] as { id: number }).id
}

export async function updateSalvo(id: number, dados: Record<string, unknown>): Promise<void> {
  try {
    const sql = getDb()
    const nomeResponsavel = (dados.nome_responsavel as string) ?? ''
    const dataCadastro = (dados.data_cadastro as string) ? (dados.data_cadastro as string) : null
    const nome = (dados.nome as string) ?? ''
    const telefone = (dados.telefone as string) ?? ''
    const idade = dados.idade ? Number(dados.idade) : null
    const dataNascimento = (dados.data_nascimento as string) ? (dados.data_nascimento as string) : null
    const endereco = (dados.endereco as string) ?? ''
    const numero = (dados.numero as string) ?? ''
    const complemento = (dados.complemento as string) ?? ''
    const bairro = (dados.bairro as string) ?? ''
    const cidade = (dados.cidade as string) ?? ''
    const uf = (dados.uf as string) ?? ''

    console.log('[DB] Updating salvo:', { id, nome, telefone })

    await sql`
      UPDATE salvos
      SET
        nome_responsavel = ${nomeResponsavel},
        data_cadastro = ${dataCadastro},
        nome = ${nome},
        telefone = ${telefone},
        idade = ${idade},
        data_nascimento = ${dataNascimento},
        endereco = ${endereco},
        numero = ${numero},
        complemento = ${complemento},
        bairro = ${bairro},
        cidade = ${cidade},
        uf = ${uf}
      WHERE id = ${id}
    `
    console.log('[DB] Update successful')
  } catch (err) {
    console.error('[DB] Update failed:', err)
    throw err
  }
}

export async function deleteSalvo(id: number): Promise<void> {
  const sql = getDb()
  await sql`UPDATE salvos SET ativo = FALSE WHERE id = ${id}`
}

// ─── Motivos de Oração ─────────────────────────────────────────────────────

export async function getMotivosoracao(): Promise<any[]> {
  const sql = getDb()
  const rows = await sql`
    SELECT id, motivo, data_fim, ativo, data_criacao
    FROM motivos_oracao
    ORDER BY data_criacao DESC
  `
  return rows
}

export async function getMotivoOracaoAtivos(): Promise<any[]> {
  const sql = getDb()
  const hoje = new Date().toISOString().split('T')[0]
  const rows = await sql`
    SELECT id, motivo, data_fim, data_criacao
    FROM motivos_oracao
    WHERE ativo = TRUE AND data_fim >= ${hoje}
    ORDER BY data_fim ASC
  `
  return rows
}

export async function getMotivoOracao(id: number): Promise<any> {
  const sql = getDb()
  const rows = await sql`SELECT id, motivo, data_fim, ativo, data_criacao FROM motivos_oracao WHERE id = ${id}`
  return rows.length > 0 ? rows[0] : null
}

export async function criarMotivoOracao(dados: Record<string, unknown>): Promise<number> {
  const sql = getDb()
  const motivo = (dados.motivo as string) ?? ''
  const dataFim = (dados.data_fim as string) ?? ''
  const rows = await sql`
    INSERT INTO motivos_oracao (motivo, data_fim)
    VALUES (${motivo}, ${dataFim})
    RETURNING id
  `
  return (rows[0] as { id: number }).id
}

export async function updateMotivoOracao(id: number, dados: Record<string, unknown>): Promise<void> {
  const sql = getDb()
  const motivo = (dados.motivo as string) ?? ''
  const dataFim = (dados.data_fim as string) ?? ''
  const ativo = dados.ativo !== undefined ? dados.ativo : true

  await sql`
    UPDATE motivos_oracao
    SET motivo = ${motivo}, data_fim = ${dataFim}, ativo = ${ativo}
    WHERE id = ${id}
  `
}

export async function deleteMotivoOracao(id: number): Promise<void> {
  const sql = getDb()
  await sql`DELETE FROM motivos_oracao WHERE id = ${id}`
}

export async function toggleMotivoOracao(id: number): Promise<void> {
  const sql = getDb()
  await sql`UPDATE motivos_oracao SET ativo = NOT ativo WHERE id = ${id}`
}

function calcularIdade(dataNascimento: string | Date): number {
  const data = typeof dataNascimento === 'string' ? new Date(dataNascimento) : dataNascimento
  const hoje = new Date()
  let idade = hoje.getFullYear() - data.getFullYear()
  const mes = hoje.getMonth() - data.getMonth()
  if (mes < 0 || (mes === 0 && hoje.getDate() < data.getDate())) idade--
  return idade
}

// ─── Comunicação — Checklist de Progresso ─────────────────────────────────

export async function obterProgressoCulto(cultoData: string, areaId: string, usuarioId: number) {
  const sql = getDb()
  const rows = await sql`
    SELECT passo_id, marcado, atualizado_em
    FROM checklist_progresso
    WHERE culto_data = ${cultoData} AND area_id = ${areaId} AND usuario_id = ${usuarioId}
  `
  return rows
}

/**
 * Progresso consolidado da equipe: um passo conta como marcado se qualquer
 * pessoa da área o marcou. Usado quando o coordenador visualiza um checklist,
 * já que as marcações ficam gravadas por usuário e ele veria a tela vazia se
 * olhasse apenas as próprias.
 */
export async function obterProgressoCultoEquipe(cultoData: string, areaId: string) {
  const sql = getDb()
  const rows = await sql`
    SELECT passo_id, BOOL_OR(marcado) AS marcado, MAX(atualizado_em) AS atualizado_em
    FROM checklist_progresso
    WHERE culto_data = ${cultoData} AND area_id = ${areaId}
    GROUP BY passo_id
  `
  return rows
}

/**
 * Nomes de quem efetivamente marcou passos no checklist. Quando `usuarioId` é
 * informado, restringe às marcações dessa pessoa (usado para o operador, que só
 * vê o próprio trabalho).
 */
export async function obterResponsaveisChecklist(
  cultoData: string,
  areaId: string,
  usuarioId?: number,
): Promise<string[]> {
  const sql = getDb()
  const rows = usuarioId
    ? await sql`
        SELECT DISTINCT u.nome
        FROM checklist_progresso cp
        JOIN usuarios u ON u.id = cp.usuario_id
        WHERE cp.culto_data = ${cultoData} AND cp.area_id = ${areaId}
          AND cp.marcado = TRUE AND cp.usuario_id = ${usuarioId}
        ORDER BY u.nome
      `
    : await sql`
        SELECT DISTINCT u.nome
        FROM checklist_progresso cp
        JOIN usuarios u ON u.id = cp.usuario_id
        WHERE cp.culto_data = ${cultoData} AND cp.area_id = ${areaId}
          AND cp.marcado = TRUE
        ORDER BY u.nome
      `
  return rows.map((r: any) => String(r.nome))
}

export async function alternarPassoProgresso(cultoData: string, areaId: string, passoId: string, usuarioId: number, marcado: boolean) {
  const sql = getDb()
  await sql`
    INSERT INTO checklist_progresso (culto_data, area_id, passo_id, usuario_id, marcado, atualizado_em)
    VALUES (${cultoData}, ${areaId}, ${passoId}, ${usuarioId}, ${marcado}, NOW())
    ON CONFLICT (culto_data, area_id, passo_id, usuario_id)
    DO UPDATE SET marcado = ${marcado}, atualizado_em = NOW()
  `
}

export async function reiniciarAreaProgresso(cultoData: string, areaId: string, usuarioId: number) {
  const sql = getDb()
  await sql`
    DELETE FROM checklist_progresso
    WHERE culto_data = ${cultoData} AND area_id = ${areaId} AND usuario_id = ${usuarioId}
  `
}

export async function obterResumoAreaCulto(cultoData: string, areaId: string) {
  const sql = getDb()
  const rows = await sql`
    SELECT usuario_id, passo_id, marcado
    FROM checklist_progresso
    WHERE culto_data = ${cultoData} AND area_id = ${areaId}
  `
  return rows
}
