import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';

import { q, migrate } from './db.js';
import { publico } from './routes/publico.js';
import { admin } from './routes/admin.js';
import { diagnosticoSenha } from './auth.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();

app.set('trust proxy', 1); // Railway fica atrás de proxy

const origens = (process.env.CORS_ORIGINS ?? '')
  .split(',').map((s) => s.trim()).filter(Boolean);

app.use(
  cors({
    origin: (origem, cb) => {
      if (!origem) return cb(null, true);              // curl, apps, SSR
      if (!origens.length) return cb(null, true);       // dev: libera
      cb(null, origens.includes(origem));
    },
    credentials: true,
  }),
);

app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());

app.get('/health', (_req, res) => res.json({ ok: true }));

/** Imagens: /img/<id>-<hash>.webp — o hash na URL permite cache eterno. */
app.get('/img/:arquivo', async (req, res, next) => {
  try {
    const m = /^(\d+)-([a-f0-9]{16})\.webp$/.exec(req.params.arquivo);
    if (!m) return res.status(404).end();

    const { rows } = await q('SELECT bytes, mime, hash FROM images WHERE id = $1', [m[1]]);
    const img = rows[0];
    if (!img || img.hash !== m[2]) return res.status(404).end();

    res.set('Content-Type', img.mime);
    res.set('Cache-Control', 'public, max-age=31536000, immutable');
    res.send(img.bytes);
  } catch (e) {
    next(e);
  }
});

app.use('/api', publico);
app.use('/api/admin', admin);

// Painel admin (HTML estático servido pela própria API)
app.use('/admin', express.static(path.join(__dirname, '..', 'public', 'admin')));

app.use((err, _req, res, _next) => {
  console.error(err);
  if (err?.code === 'LIMIT_FILE_SIZE') {
    return res.status(413).json({ erro: 'Imagem grande demais (máximo 12 MB).' });
  }
  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({ erro: 'Dados inválidos.' });
  }
  // erros "esperados" (IA fora do ar, imagem inválida) trazem status e mensagem amigável
  const status = Number(err?.status) >= 400 && Number(err?.status) < 600 ? Number(err.status) : 500;
  res.status(status).json({ erro: status === 500 ? 'Erro no servidor.' : err.message });
});

const porta = process.env.PORT || 3333;
migrate()
  .then(() => {
    app.listen(porta, () => {
      console.log(`API da Gigante Pipas na porta ${porta}`);
      console.log(diagnosticoSenha());
    });
  })
  .catch((e) => {
    console.error('Falha ao preparar o banco:', e);
    process.exit(1);
  });
