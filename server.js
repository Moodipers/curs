const express = require('express');
const { Pool } = require('pg');
const bcrypt = require('bcrypt');
const session = require('express-session');
const bodyParser = require('body-parser');
const path = require('path');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;

/* ---------- 1. БАЗА ДАННЫХ (PostgreSQL) ---------- */
const pool = new Pool({
    connectionString: process.env.DATABASE_URL
});

(async () => {
    try {
        await pool.query(`
            CREATE TABLE IF NOT EXISTS users (
                id SERIAL PRIMARY KEY,
                name TEXT,
                email TEXT UNIQUE NOT NULL,
                password TEXT NOT NULL
            );
        `);

        await pool.query(`
            CREATE TABLE IF NOT EXISTS history (
                id SERIAL PRIMARY KEY,
                user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
                date TEXT,
                total_co2 REAL,
                breakdown JSONB
            );
        `);

        console.log('PostgreSQL подключена');
    } catch (err) {
        console.error('Ошибка инициализации БД:', err);
    }
})();

/* ---------- 2. НАСТРОЙКИ ---------- */
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));
app.use(express.static(__dirname));

app.use(session({
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: { maxAge: 24 * 60 * 60 * 1000 }
}));

/* ---------- 3. API ---------- */

// Регистрация
app.post('/api/register', async (req, res) => {
    const { name, email, password } = req.body;
    try {
        const hashedPassword = await bcrypt.hash(password, 10);
        const result = await pool.query(
            `INSERT INTO users (name, email, password)
             VALUES ($1, $2, $3)
             RETURNING id`,
            [name, email, hashedPassword]
        );

        req.session.userId = result.rows[0].id;
        req.session.userName = name;
        res.json({ success: true });

    } catch (err) {
        if (err.code === '23505') {
            return res.status(400).json({ error: 'Email занят' });
        }
        res.status(500).json({ error: 'Ошибка сервера' });
    }
});

// Вход
app.post('/api/login', async (req, res) => {
    const { email, password } = req.body;

    try {
        const result = await pool.query(
            `SELECT * FROM users WHERE email = $1`,
            [email]
        );

        const user = result.rows[0];
        if (!user) return res.status(400).json({ error: 'Пользователь не найден' });

        const match = await bcrypt.compare(password, user.password);
        if (!match) return res.status(400).json({ error: 'Неверный пароль' });

        req.session.userId = user.id;
        req.session.userName = user.name;
        res.json({ success: true });

    } catch {
        res.status(500).json({ error: 'Ошибка сервера' });
    }
});

// Выход
app.post('/api/logout', (req, res) => {
    req.session.destroy();
    res.json({ success: true });
});

// Проверка статуса
app.get('/api/check-auth', (req, res) => {
    if (req.session.userId) {
        res.json({ authenticated: true, name: req.session.userName });
    } else {
        res.json({ authenticated: false });
    }
});

// Профиль
app.get('/api/get-profile', async (req, res) => {
    if (!req.session.userId) return res.status(401).json({ error: 'Не авторизован' });

    const result = await pool.query(
        `SELECT name, email FROM users WHERE id = $1`,
        [req.session.userId]
    );

    res.json(result.rows[0]);
});

// Сохранение расчета
app.post('/api/save-calc', async (req, res) => {
    if (!req.session.userId) return res.status(401).json({ error: 'Не авторизован' });

    const { totalKg, breakdown } = req.body;
    const date = new Date().toLocaleDateString('ru-RU');

    try {
        await pool.query(
            `INSERT INTO history (user_id, date, total_co2, breakdown)
             VALUES ($1, $2, $3, $4)`,
            [req.session.userId, date, totalKg, breakdown]
        );
        res.json({ success: true });
    } catch {
        res.status(500).json({ error: 'Ошибка' });
    }
});

// История
app.get('/api/get-history', async (req, res) => {
    if (!req.session.userId) return res.status(401).json({ error: 'Не авторизован' });

    const result = await pool.query(
        `SELECT date, total_co2
         FROM history
         WHERE user_id = $1
         ORDER BY id DESC`,
        [req.session.userId]
    );

    res.json(result.rows);
});

// Достижения
app.get('/api/get-achievements', async (req, res) => {
    if (!req.session.userId) return res.status(401).json({ error: 'Не авторизован' });

    const result = await pool.query(
        `SELECT total_co2 FROM history WHERE user_id = $1`,
        [req.session.userId]
    );

    const rows = result.rows;
    const count = rows.length;
    const bestResult = count ? Math.min(...rows.map(r => r.total_co2)) : Infinity;

    const achievements = [
        { id: 1, title: 'Первый шаг', unlocked: count >= 1 },
        { id: 2, title: 'Интересующийся', unlocked: count >= 3 },
        { id: 3, title: 'Эко-активист', unlocked: count >= 5 },
        { id: 4, title: 'Постоянный', unlocked: count >= 10 },
        { id: 5, title: 'Эксперт', unlocked: count >= 20 },
        { id: 6, title: 'Средний уровень', unlocked: bestResult < 6000 },
        { id: 7, title: 'Хороший старт', unlocked: bestResult < 4000 },
        { id: 8, title: 'Чистое дыхание', unlocked: bestResult < 2000 },
        { id: 9, title: 'Эко-герой', unlocked: bestResult < 1000 },
        { id: 10, title: 'Идеал', unlocked: bestResult < 500 }
    ];

    res.json(achievements);
});

/* ---------- 4. FRONT ---------- */
app.get('/', (req, res) => {
    res.redirect('/html/main.html');
});

app.listen(PORT, () => {
    console.log(`Сервер: http://localhost:${PORT}`);
});
