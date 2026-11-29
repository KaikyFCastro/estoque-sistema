require('dotenv').config();
const express = require('express');
const mysql = require('mysql2/promise');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const app = express();
app.use(cors());
app.use(express.json());

const JWT_SECRET = process.env.JWT_SECRET || 'estoque-secreto-123';

const pool = mysql.createPool({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  port: process.env.DB_PORT || 3306,
  waitForConnections: true,
  connectionLimit: 10
});

// CRIA TABELAS AUTOMATICO
async function initDB() {
  await pool.query(`CREATE TABLE IF NOT EXISTS usuarios (
    id INT AUTO_INCREMENT PRIMARY KEY,
    nome VARCHAR(100),
    email VARCHAR(100) UNIQUE,
    senha VARCHAR(255),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  )`);
  await pool.query(`CREATE TABLE IF NOT EXISTS produtos (
    id INT AUTO_INCREMENT PRIMARY KEY,
    usuario_id INT,
    nome VARCHAR(100),
    categoria VARCHAR(50),
    preco DECIMAL(10,2),
    quantidade INT DEFAULT 0,
    estoque_minimo INT DEFAULT 5,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
  )`);
  await pool.query(`CREATE TABLE IF NOT EXISTS movimentacoes (
    id INT AUTO_INCREMENT PRIMARY KEY,
    produto_id INT,
    usuario_id INT,
    tipo ENUM('entrada','saida'),
    quantidade INT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (produto_id) REFERENCES produtos(id) ON DELETE CASCADE
  )`);
  console.log('Tabelas prontas!');
}
initDB();

// AUTH
function auth(req, res, next) {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) return res.status(401).json({ erro: 'Sem token' });
  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch { return res.status(401).json({ erro: 'Token inválido' }); }
}

app.post('/api/cadastro', async (req, res) => {
  const { nome, email, senha } = req.body;
  const hash = await bcrypt.hash(senha, 10);
  try {
    const [r] = await pool.query('INSERT INTO usuarios (nome,email,senha) VALUES (?,?,?)', [nome, email, hash]);
    res.json({ id: r.insertId, nome, email });
  } catch { res.status(400).json({ erro: 'Email já existe' }); }
});

app.post('/api/login', async (req, res) => {
  const { email, senha } = req.body;
  const [rows] = await pool.query('SELECT * FROM usuarios WHERE email=?', [email]);
  if (!rows.length) return res.status(400).json({ erro: 'Usuário não encontrado' });
  const ok = await bcrypt.compare(senha, rows[0].senha);
  if (!ok) return res.status(400).json({ erro: 'Senha incorreta' });
  const token = jwt.sign({ id: rows[0].id, nome: rows[0].nome }, JWT_SECRET, { expiresIn: '7d' });
  res.json({ token, nome: rows[0].nome });
});

// PRODUTOS
app.get('/api/produtos', auth, async (req, res) => {
  const [rows] = await pool.query('SELECT * FROM produtos WHERE usuario_id=? ORDER BY created_at DESC', [req.user.id]);
  res.json(rows);
});

app.post('/api/produtos', auth, async (req, res) => {
  const { nome, categoria, preco, quantidade, estoque_minimo } = req.body;
  const [r] = await pool.query('INSERT INTO produtos (usuario_id,nome,categoria,preco,quantidade,estoque_minimo) VALUES (?,?,?,?,?,?)',
    [req.user.id, nome, categoria, preco, quantidade, estoque_minimo || 5]);
  res.json({ id: r.insertId });
});

app.put('/api/produtos/:id/movimentar', auth, async (req, res) => {
  const { tipo, quantidade } = req.body;
  const qtd = parseInt(quantidade);
  const [rows] = await pool.query('SELECT * FROM produtos WHERE id=? AND usuario_id=?', [req.params.id, req.user.id]);
  if (!rows.length) return res.status(404).json({ erro: 'Produto não encontrado' });
  let novaQtd = tipo === 'entrada' ? rows[0].quantidade + qtd : rows[0].quantidade - qtd;
  if (novaQtd < 0) return res.status(400).json({ erro: 'Estoque insuficiente!' });
  await pool.query('UPDATE produtos SET quantidade=? WHERE id=?', [novaQtd, req.params.id]);
  await pool.query('INSERT INTO movimentacoes (produto_id,usuario_id,tipo,quantidade) VALUES (?,?,?,?)', [req.params.id, req.user.id, tipo, qtd]);
  res.json({ novaQtd });
});

app.delete('/api/produtos/:id', auth, async (req, res) => {
  await pool.query('DELETE FROM produtos WHERE id=? AND usuario_id=?', [req.params.id, req.user.id]);
  res.json({ ok: true });
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => console.log('Estoque rodando na porta ' + PORT));