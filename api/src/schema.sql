-- Gigante Pipas — esquema do banco (Postgres / Neon)

CREATE TABLE IF NOT EXISTS images (
  id          BIGSERIAL PRIMARY KEY,
  slot        TEXT NOT NULL,              -- 'produto' | 'logo' | 'hero' | 'hero_mobile' | 'faixa'
  mime        TEXT NOT NULL DEFAULT 'image/webp',
  width       INT  NOT NULL,
  height      INT  NOT NULL,
  bytes       BYTEA NOT NULL,
  hash        TEXT NOT NULL,              -- usado na URL para cache eterno
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS images_hash_idx ON images (hash);

CREATE TABLE IF NOT EXISTS products (
  id            BIGSERIAL PRIMARY KEY,
  slug          TEXT UNIQUE NOT NULL,
  nome          TEXT NOT NULL,
  categoria     TEXT NOT NULL,            -- pipa | linha | carretel | fogo | brinquedo | outro
  preco_centavos INT,                      -- opcional; null = "consultar"
  rascunho      TEXT NOT NULL DEFAULT '', -- o que o lojista escreveu à mão
  descricao     TEXT NOT NULL DEFAULT '', -- texto aprovado que vai ao ar
  zap_mensagem  TEXT NOT NULL DEFAULT '', -- mensagem pré-formatada do WhatsApp
  destaque      BOOLEAN NOT NULL DEFAULT false,
  ativo         BOOLEAN NOT NULL DEFAULT true,
  ordem         INT NOT NULL DEFAULT 0,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS products_cat_idx ON products (categoria, ativo);

CREATE TABLE IF NOT EXISTS product_images (
  product_id BIGINT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  image_id   BIGINT NOT NULL REFERENCES images(id)   ON DELETE CASCADE,
  posicao    INT NOT NULL DEFAULT 0,       -- 0,1,2 — no máximo três
  PRIMARY KEY (product_id, posicao)
);

CREATE TABLE IF NOT EXISTS settings (
  chave  TEXT PRIMARY KEY,
  valor  JSONB NOT NULL
);

CREATE TABLE IF NOT EXISTS leads (
  id          BIGSERIAL PRIMARY KEY,
  nome        TEXT NOT NULL,
  whatsapp    TEXT NOT NULL,
  origem      TEXT,                        -- slug do produto que a pessoa via
  cupom       TEXT,
  user_agent  TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (whatsapp)
);
CREATE INDEX IF NOT EXISTS leads_created_idx ON leads (created_at DESC);

-- cada vez que alguém fecha o pop-up de captura (sem dado pessoal)
CREATE TABLE IF NOT EXISTS popup_fechamentos (
  id          BIGSERIAL PRIMARY KEY,
  como        TEXT NOT NULL,               -- 'x' | 'agora_nao' | 'fora' (clicou fora ou Esc)
  enviado     BOOLEAN NOT NULL DEFAULT false, -- já tinha se cadastrado antes de fechar
  origem      TEXT,                        -- slug do produto, ou null na home
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS popup_fechamentos_created_idx ON popup_fechamentos (created_at DESC);
