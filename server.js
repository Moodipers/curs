const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const bcrypt = require('bcrypt');
const session = require('express-session');
const bodyParser = require('body-parser');
const path = require('path');

require('dotenv').config();
const app = express();
const PORT = process.env.PORT || 3000;

// --- 1. БАЗА ДАННЫХ ---
const db = new sqlite3.Database(process.env.DB_URL, (err) => {
    if (err) console.error(err.message);
    console.log('База данных подключена.');
});

db.serialize(() => {
    db.run(`CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT,
        email TEXT UNIQUE,
        password TEXT
    )`);
    db.run(`CREATE TABLE IF NOT EXISTS history (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER,
        date TEXT,
        total_co2 REAL,
        breakdown TEXT, 
        FOREIGN KEY(user_id) REFERENCES users(id)
    )`);
});

// --- 2. НАСТРОЙКИ ---
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));
app.use(express.static(__dirname)); 
app.use(session({
    secret: 'super-secret-key',
    resave: false,
    saveUninitialized: false,
    cookie: { maxAge: 24 * 60 * 60 * 1000 }
}));

// --- 3. API ---

// Регистрация
app.post('/api/register', async (req, res) => {
    const { name, email, password } = req.body;
    try {
        const hashedPassword = await bcrypt.hash(password, 10);
        db.run(`INSERT INTO users (name, email, password) VALUES (?, ?, ?)`, 
            [name, email, hashedPassword], 
            function(err) {
                if (err) return res.status(400).json({ error: "Email занят" });
                req.session.userId = this.lastID;
                req.session.userName = name;
                res.json({ success: true });
            }
        );
    } catch (e) { res.status(500).json({ error: "Ошибка сервера" }); }
});

// Вход
app.post('/api/login', (req, res) => {
    const { email, password } = req.body;
    db.get(`SELECT * FROM users WHERE email = ?`, [email], async (err, user) => {
        if (err || !user) return res.status(400).json({ error: "Пользователь не найден" });
        const match = await bcrypt.compare(password, user.password);
        if (match) {
            req.session.userId = user.id;
            req.session.userName = user.name;
            res.json({ success: true });
        } else {
            res.status(400).json({ error: "Неверный пароль" });
        }
    });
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

// НОВОЕ: Получение профиля (Имя + Email)
app.get('/api/get-profile', (req, res) => {
    if (!req.session.userId) return res.status(401).json({ error: "Не авторизован" });
    
    db.get(`SELECT name, email FROM users WHERE id = ?`, [req.session.userId], (err, row) => {
        if (err || !row) return res.status(500).json({ error: "Ошибка БД" });
        res.json(row);
    });
});

// Сохранение расчета
app.post('/api/save-calc', (req, res) => {
    if (!req.session.userId) return res.status(401).json({ error: "Не авторизован" });
    const { totalKg, breakdown } = req.body;
    const date = new Date().toLocaleDateString('ru-RU');
    db.run(`INSERT INTO history (user_id, date, total_co2, breakdown) VALUES (?, ?, ?, ?)`,
        [req.session.userId, date, totalKg, JSON.stringify(breakdown)],
        (err) => {
            if (err) res.status(500).json({ error: "Ошибка" });
            else res.json({ success: true });
        }
    );
});


// История
app.get('/api/get-history', (req, res) => {
    if (!req.session.userId) return res.status(401).json({ error: "Не авторизован" });
    db.all(`SELECT date, total_co2 FROM history WHERE user_id = ? ORDER BY id DESC`, 
        [req.session.userId], (err, rows) => {
            res.json(rows || []);
        }
    );
});

// Достижения
app.get('/api/get-achievements', (req, res) => {
    if (!req.session.userId) return res.status(401).json({ error: "Не авторизован" });
    db.all(`SELECT total_co2 FROM history WHERE user_id = ?`, [req.session.userId], (err, rows) => {
        if (err) return res.status(500).json({ error: "Ошибка БД" });
        
        const count = rows.length;
        const bestResult = count > 0 ? Math.min(...rows.map(r => r.total_co2)) : Infinity;
        
        const achievements = [
            { id: 1, title: 'Первый шаг', desc: 'Сделайте 1 расчет', icon: '🌱', unlocked: count >= 1 },
            { id: 2, title: 'Интересующийся', desc: 'Сделайте 3 расчета', icon: '📝', unlocked: count >= 3 },
            { id: 3, title: 'Эко-активист', desc: 'Сделайте 5 расчетов', icon: '♻️', unlocked: count >= 5 },
            { id: 4, title: 'Постоянный', desc: 'Сделайте 10 расчетов', icon: '📅', unlocked: count >= 10 },
            { id: 5, title: 'Эксперт', desc: 'Сделайте 20 расчетов', icon: '🎓', unlocked: count >= 20 },
            { id: 6, title: 'Средний уровень', desc: 'Результат ниже 6000 кг', icon: '⚖️', unlocked: bestResult < 6000 },
            { id: 7, title: 'Хороший старт', desc: 'Результат ниже 4000 кг', icon: '👍', unlocked: bestResult < 4000 },
            { id: 8, title: 'Чистое дыхание', desc: 'Результат ниже 2000 кг', icon: '🍃', unlocked: bestResult < 2000 },
            { id: 9, title: 'Эко-герой', desc: 'Результат ниже 1000 кг', icon: '🦸‍♂️', unlocked: bestResult < 1000 },
            { id: 10, title: 'Идеал', desc: 'Результат ниже 500 кг', icon: '💎', unlocked: bestResult < 500 }
        ];
        res.json(achievements);
    });
});

app.get('/', (req, res) => { res.redirect('/html/main.html'); });
app.listen(PORT, () => { console.log(`Сервер: http://localhost:${PORT}`); });
