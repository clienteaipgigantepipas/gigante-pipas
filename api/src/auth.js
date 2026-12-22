import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';

const COOKIE = 'gp_admin';
const DURACAO_MS = 1000 * 60 * 60 * 12; // 12 horas

function segredo() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 16) {
    throw new Error('SESSION_SECRET precisa ter pelo menos 16 caracteres. Veja o .env.example.');
  }
  return s;
}

function assinar(payload) {
  const corpo = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const mac = crypto.createHmac('sha256', segredo()).update(corpo).digest('base64url');
  return `${corpo}.${mac}`;
}

function verificar(token) {
  if (typeof token !== 'string' || !token.includes('.')) return null;
  const [corpo, mac] = token.split('.');
  const esperado = crypto.createHmac('sha256', segredo()).update(corpo).digest('base64url');
  const a = Buffer.from(mac || '');
  const b = Buffer.from(esperado);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const dados = JSON.parse(Buffer.from(corpo, 'base64url').toString());
    if (!dados.exp || dados.exp < Date.now()) return null;
    return dados;
  } catch {
    return null;
  }
}

/** Confere a senha do painel contra ADMIN_PASSWORD_HASH (bcrypt). */
export async function senhaConfere(senha) {
  const hash = process.env.ADMIN_PASSWORD_HASH;
  if (!hash) throw new Error('ADMIN_PASSWORD_HASH não definida. Rode: npm run hash-senha');
  if (typeof senha !== 'string' || senha.length === 0) return false;
  return bcrypt.compare(senha, hash);
}

export function abrirSessao(res) {
  const token = assinar({ exp: Date.now() + DURACAO_MS });
  res.cookie(COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: DURACAO_MS,
    path: '/',
  });
}

export function fecharSessao(res) {
  res.clearCookie(COOKIE, { path: '/' });
}

/** Middleware: bloqueia tudo que não tiver sessão válida. */
export function exigeAdmin(req, res, next) {
  if (verificar(req.cookies?.[COOKIE])) return next();
  res.status(401).json({ erro: 'Faça login no painel.' });
}
