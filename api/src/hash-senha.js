// Gera o ADMIN_PASSWORD_HASH para o .env — uso: node src/hash-senha.js "minha senha"
import bcrypt from 'bcryptjs';
const senha = process.argv[2];
if (!senha || senha.length < 8) {
  console.error('Passe uma senha de pelo menos 8 caracteres entre aspas.');
  process.exit(1);
}
console.log(bcrypt.hashSync(senha, 12));
