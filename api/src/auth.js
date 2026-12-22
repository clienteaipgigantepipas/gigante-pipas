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

/** Tira aspas, espaços e quebras de linha que costumam vir junto ao colar o hash. */
function hashLimpo() {
  return String(process.env.ADMIN_PASSWORD_HASH ?? '').trim().replace(/^["']|["']$/g, '').trim();
}

const HASH_VALIDO = /^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/;

/** Para o log de inicialização: diz qual senha está valendo, sem revelar nada. */
export function diagnosticoSenha() {
  if (process.env.ADMIN_PASSWORD) {
    return `Painel: usando ADMIN_PASSWORD (${process.env.ADMIN_PASSWORD.trim().length} caracteres).`;
  }
  const h = hashLimpo();
  if (!h) return 'Painel: ATENÇÃO, nenhuma senha definida (ADMIN_PASSWORD ou ADMIN_PASSWORD_HASH).';
  if (!HASH_VALIDO.test(h)) {
    return `Painel: ATENÇÃO, ADMIN_PASSWORD_HASH inválido (${h.length} caracteres, o certo são 60 começando com $2a$12$). Cole de novo ou use ADMIN_PASSWORD.`;
  }
  return 'Painel: usando ADMIN_PASSWORD_HASH (formato válido).';
}

function iguais(a, b) {
  const ha = crypto.createHash('sha256').update(a).digest();
  const hb = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(ha, hb);
}

/**
 * Confere a senha do painel.
 * ADMIN_PASSWORD (senha direto) tem prioridade; senão usa ADMIN_PASSWORD_HASH (bcrypt).
 */
export async function senhaConfere(senha) {
  if (typeof senha !== 'string') return false;
  const digitada = senha.trim(); // teclado de celular às vezes põe espaço no fim
  if (!digitada) return false;

  const direta = process.env.ADMIN_PASSWORD?.trim();
  if (direta) return iguais(digitada, direta);

  const hash = hashLimpo();
  if (!hash) throw new Error('Senha do painel não definida. Configure ADMIN_PASSWORD no Railway.');
  if (!HASH_VALIDO.test(hash)) return false;
  return (await bcrypt.compare(digitada, hash)) || (await bcrypt.compare(senha, hash));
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
