const express = require('express');
const cors = require('cors');
const mysql = require('mysql2/promise');
const app = express();
app.use(cors());
app.use(express.json());

const pool = mysql.createPool({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  port: process.env.DB_PORT || 3306
});

// LISTAR - só os produtos da pessoa
app.get('/api/produtos', async (req, res) => {
  const deviceId = req.headers['x-device-id'];
  const [rows] = await pool.query('SELECT * FROM produtos WHERE device_id=? ORDER BY created_at DESC', [deviceId]);
  res.json(rows);
});

// CRIAR
app.post('/api/produtos', async (req, res) => {
  try {
    const { nome, categoria, preco, quantidade, estoque_minimo, device_id } = req.body;
    const precoNum = parseFloat(String(preco).replace(',', '.')) || 0;

    await pool.query(
      "INSERT INTO produtos (nome, categoria, preco, quantidade, estoque_minimo, device_id) VALUES (?, ?, ?, ?, ?, ?)",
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
  const sinal = tipo === 'entrada' ? '+' : '-';
  await pool.query(`UPDATE produtos SET quantidade = quantidade ${sinal} ? WHERE id=? AND device_id=?`, [qtd, req.params.id, deviceId]);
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