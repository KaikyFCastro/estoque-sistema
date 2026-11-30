const express = require('express');
const cors = require('cors');
const { Pool } = require('pg');
const app = express();
app.use(cors());
app.use(express.json());

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false }
});

pool.query(`CREATE TABLE IF NOT EXISTS produtos (
  id SERIAL PRIMARY KEY,
  nome TEXT,
  categoria TEXT,
  preco NUMERIC,
  quantidade INT,
  estoque_minimo INT,
  device_id TEXT,
  created_at TIMESTAMP DEFAULT NOW()
)`);

// LISTAR - só os produtos da pessoa
app.get('/api/produtos', async (req, res) => {
  const deviceId = req.headers['x-device-id'];
const { rows } = await pool.query('SELECT * FROM produtos WHERE device_id=$1 ORDER BY created_at DESC', [deviceId]);
  res.json(rows);
});

// CRIAR
app.post('/api/produtos', async (req, res) => {
  try {
    const { nome, categoria, preco, quantidade, estoque_minimo, device_id } = req.body;
    const precoNum = parseFloat(String(preco).replace(',', '.')) || 0;

    await pool.query(
  "INSERT INTO produtos (nome, categoria, preco, quantidade, estoque_minimo, device_id) VALUES ($1,$2,$3,$4,$5,$6)",
  [nome, categoria, precoNum, quantidade, estoque_minimo, device_id]
);
    res.json({ ok: true });
  } catch (e) {
    console.error(e);
    res.status(500).send("Erro ao salvar: " + e.message);
  }
});

// MOVIMENTAR
app.put('/api/produtos/:id/movimentar', async (req, res) => {
  const deviceId = req.headers['x-device-id'];
  const { tipo, qtd } = req.body;
 const delta = tipo === 'entrada' ? Number(qtd) : -Number(qtd);
await pool.query('DELETE FROM produtos WHERE id=$1 AND device_id=$2', [req.params.id, deviceId]);
  res.json({ ok: true });
});

// EXCLUIR
app.delete('/api/produtos/:id', async (req, res) => {
  const deviceId = req.headers['x-device-id'];
  await pool.query('DELETE FROM produtos WHERE id=? AND device_id=?', [req.params.id, deviceId]);
  res.json({ ok: true });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log('Rodando na porta ' + PORT));