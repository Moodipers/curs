const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const bcrypt = require('bcrypt');
const session = require('express-session');
const bodyParser = require('body-parser');
const axios = require('axios'); // Если используешь внешний API
const path = require('path');

const app = express();
const PORT = 3000;

// --- КОНСТАНТЫ: СПИСОК ДОСТИЖЕНИЙ ---
// Мы храним определения здесь, а в БД будем писать только ID выданных наград
const ACHIEVEMENTS_DEFS = [
    { id: 1, title: 'Первый шаг', desc: 'Сделайте 1 расчет', icon: '🌱', threshold: 1, type: 'count' },
    { id: 2, title: 'Интересующийся', desc: 'Сделайте 3 расчета', icon: '📝', threshold: 3, type: 'count' },
    { id: 3, title: 'Эко-активист', desc: 'Сделайте 5 расчетов', icon: '♻️', threshold: 5, type: 'count' },
    { id: 4, title: 'Постоянный', desc: 'Сделайте 10 расчетов', icon: '📅', threshold: 10, type: 'count' },
    { id: 5, title: 'Эксперт', desc: 'Сделайте 20 расчетов', icon: '🎓', threshold: 20, type: 'count' },
    { id: 6, title: 'Средний уровень', desc: 'Результат ниже 6000 кг', icon: '⚖️', threshold: 6000, type: 'score_below' },
    { id: 7, title: 'Хороший старт', desc: 'Результат ниже 4000 кг', icon: '👍', threshold: 4000, type: 'score_below' },
    { id: 8, title: 'Чистое дыхание', desc: 'Результат ниже 2000 кг', icon: '🍃', threshold: 2000, type: 'score_below' },
    { id: 9, title: 'Эко-герой', desc: 'Результат ниже 1000 кг', icon: '🦸‍♂️', threshold: 1000, type: 'score_below' },
    { id: 10, title: 'Идеал', desc: 'Результат ниже 500 кг', icon: '💎', threshold: 500, type: 'score_below' }
];

// --- 1. БАЗА ДАННЫХ ---
const db = new sqlite3.Database('./database.db', (err) => {
    if (err) console.error(err.message);
    console.log('База данных подключена.');
});

db.serialize(() => {
    // Таблица пользователей
    db.run(`CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT,
        email TEXT UNIQUE,
        password TEXT,
        is_admin INTEGER DEFAULT 0
    )`);
    
    // Таблица истории
    db.run(`CREATE TABLE IF NOT EXISTS history (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER,
        date TEXT,
        total_co2 REAL,
        breakdown TEXT, 
        FOREIGN KEY(user_id) REFERENCES users(id)
    )`);

    // НОВАЯ ТАБЛИЦА: Достижения пользователя
    // Хранит пару "ID юзера - ID достижения". PRIMARY KEY (user_id, achievement_id) защищает от дублей.
    db.run(`CREATE TABLE IF NOT EXISTS user_achievements (
        user_id INTEGER,
        achievement_id INTEGER,
        date_unlocked TEXT,
        PRIMARY KEY (user_id, achievement_id),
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


// Вспомогательная функция: Проверка и выдача достижений
function checkAndUnlockAchievements(userId) {
    // 1. Получаем всю статистику пользователя
    db.all(`SELECT total_co2 FROM history WHERE user_id = ?`, [userId], (err, rows) => {
        if (err || !rows) return;

        const count = rows.length;
        // Если расчетов нет, минимум = бесконечность
        const bestResult = count > 0 ? Math.min(...rows.map(r => r.total_co2)) : Infinity;
        const today = new Date().toLocaleDateString('ru-RU');

        // 2. Проверяем каждое достижение из списка
        ACHIEVEMENTS_DEFS.forEach(ach => {
            let unlocked = false;

            if (ach.type === 'count' && count >= ach.threshold) {
                unlocked = true;
            } else if (ach.type === 'score_below' && bestResult < ach.threshold) {
                unlocked = true;
            }

            // 3. Если условие выполнено, пытаемся записать в БД
            if (unlocked) {
                // INSERT OR IGNORE проигнорирует запись, если такое достижение у юзера уже есть
                db.run(`INSERT OR IGNORE INTO user_achievements (user_id, achievement_id, date_unlocked) VALUES (?, ?, ?)`, 
                    [userId, ach.id, today], 
                    (err) => {
                        if (!err) {
                            // Можно добавить лог, если нужно: console.log(`User ${userId} unlocked achievement ${ach.id}`);
                        }
                    }
                );
            }
        });
    });
}

// --- 3. API ---

// Регистрация
app.post('/api/register', async (req, res) => {
    const { name, email, password } = req.body;
    try {
        const hashedPassword = await bcrypt.hash(password, 10);
        // Админский доступ для теста
        const isAdmin = email === 'admin@admin.com' ? 1 : 0;

        db.run(`INSERT INTO users (name, email, password, is_admin) VALUES (?, ?, ?, ?)`, 
            [name, email, hashedPassword, isAdmin], 
            function(err) {
                if (err) return res.status(400).json({ error: "Email занят" });
                req.session.userId = this.lastID;
                req.session.userName = name;
                req.session.isAdmin = isAdmin;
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
            req.session.isAdmin = user.is_admin;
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
        res.json({ authenticated: true, name: req.session.userName, isAdmin: req.session.isAdmin === 1 });
    } else {
        res.json({ authenticated: false });
    }
});

// Профиль
app.get('/api/get-profile', (req, res) => {
    if (!req.session.userId) return res.status(401).json({ error: "Не авторизован" });
    db.get(`SELECT name, email FROM users WHERE id = ?`, [req.session.userId], (err, row) => {
        if (err || !row) return res.status(500).json({ error: "Ошибка БД" });
        res.json(row);
    });
});


// Сохранение расчета (ОБНОВЛЕНО: ТЕПЕРЬ ТРИГГЕРИТ ПРОВЕРКУ ДОСТИЖЕНИЙ)
app.post('/api/save-calc', (req, res) => {
    if (!req.session.userId) return res.status(401).json({ error: "Не авторизован" });
    const { totalKg, breakdown } = req.body;
    const date = new Date().toLocaleDateString('ru-RU');
    
    db.run(`INSERT INTO history (user_id, date, total_co2, breakdown) VALUES (?, ?, ?, ?)`,
        [req.session.userId, date, totalKg, JSON.stringify(breakdown)],
        function(err) { // Используем function, чтобы работал 'this' если нужно, но здесь не обязательно
            if (err) return res.status(500).json({ error: "Ошибка" });
            
            // ВАЖНО: После успешного сохранения запускаем проверку достижений
            checkAndUnlockAchievements(req.session.userId);
            
            res.json({ success: true });
        }
    );
});

// История
app.get('/api/get-history', (req, res) => {
    if (!req.session.userId) return res.status(401).json({ error: "Не авторизован" });
    db.all(`SELECT date, total_co2 FROM history WHERE user_id = ? ORDER BY id DESC`, 
        [req.session.userId], (err, rows) => res.json(rows || [])
    );
});

// Получение достижений (ОБНОВЛЕНО: ЧИТАЕТ ИЗ БД)
app.get('/api/get-achievements', (req, res) => {
    if (!req.session.userId) return res.status(401).json({ error: "Не авторизован" });

    // Запрашиваем из БД список ID достижений, которые есть у этого пользователя
    db.all(`SELECT achievement_id FROM user_achievements WHERE user_id = ?`, [req.session.userId], (err, rows) => {
        if (err) return res.status(500).json({ error: "Ошибка БД" });

        // Создаем Set (набор) ID для быстрого поиска. Например: {1, 2, 7}
        const unlockedIds = new Set(rows.map(r => r.achievement_id));

        // Формируем финальный список для фронтенда
        // Берем статичное определение и добавляем поле unlocked: true/false
        const response = ACHIEVEMENTS_DEFS.map(ach => ({
            id: ach.id,
            title: ach.title,
            desc: ach.desc,
            icon: ach.icon,
            unlocked: unlockedIds.has(ach.id) // True, если ID есть в базе
        }));

        res.json(response);
    });
});

// Внешний API (если нужен)
app.get('/api/external/countries', async (req, res) => {
    try {
        const response = await axios.get('https://api.footprintnetwork.org/v1/countries', {
            auth: { username: 'any-user', password: 'YOUR_API_KEY_HERE' },
            headers: { 'Accept': 'application/json' }
        });
        res.json(response.data);
    } catch (error) {
        res.status(500).json({ error: "API Error" });
    }
});

app.get('/', (req, res) => { res.redirect('/html/main.html'); });
app.listen(PORT, () => { console.log(`Сервер: http://localhost:${PORT}`); });
