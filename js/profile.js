document.addEventListener('DOMContentLoaded', () => {
    loadProfile();
});

function loadProfile() {
    // 1. Загружаем данные пользователя
    fetch('/api/get-profile')
        .then(res => {
            if (res.status === 401) {
                window.location.href = '../html/login.html'; // Если не вошел — кидаем на вход
                return;
            }
            return res.json();
        })
        .then(user => {
            if(user) {
                document.getElementById('profileName').textContent = user.name;
                document.getElementById('profileEmail').textContent = user.email;
                // Первая буква имени для аватарки
                document.getElementById('profileAvatar').textContent = user.name.charAt(0).toUpperCase();
                
                // После загрузки профиля грузим историю для факта
                loadHistoryForFact();
            }
        });

    // Кнопка выхода
    document.getElementById('logoutBtnRed').addEventListener('click', () => {
        fetch('/api/logout', { method: 'POST' }).then(() => window.location.reload());
    });
}

function loadHistoryForFact() {
    fetch('/api/get-history')
        .then(res => res.json())
        .then(rows => {
            const list = document.getElementById('historyList');
            const factBlock = document.getElementById('funFactBlock');
            const factText = document.getElementById('factText');
            const factIcon = document.getElementById('factIcon');

            list.innerHTML = '';

            if (!rows || rows.length === 0) {
                list.innerHTML = '<div class="empty-msg">У вас пока нет расчетов. Сделайте первый шаг!</div>';
                return;
            }

            // 1. Рисуем последние 5 записей
            rows.slice(0, 5).forEach(row => {
                const div = document.createElement('div');
                div.className = 'history-item';
                div.innerHTML = `
                    <div class="history-date">${row.date}</div>
                    <div class="history-val">${Math.round(row.total_co2).toLocaleString()} кг CO₂e</div>
                `;
                list.appendChild(div);
            });

            // 2. Генерируем ФАКТ на основе ПОСЛЕДНЕГО расчета
            const lastResult = rows[0].total_co2;
            let message = '';
            let icon = '';

            // Средний след человека ~4-5 тонн. Лимит планеты ~2 тонны.
            // Расчет планет = След / 2000 кг
            const planets = (lastResult / 2000).toFixed(1);

            if (lastResult < 1500) {
                message = `Вы — настоящий эко-ниндзя! Ваш след (${Math.round(lastResult)} кг) минимален. Если бы все жили как вы, нам бы хватило ${planets} планеты Земля.`;
                icon = '🌱';
            } else if (lastResult < 4000) {
                message = `Ваш годовой след весит как взрослый бегемот (${Math.round(lastResult)} кг). Если бы все жили так, нам понадобилось бы ${planets} планеты.`;
                icon = '🦛';
            } else if (lastResult < 8000) {
                message = `Ваш след равен весу 5 белых медведей! Нам нужно ${planets} планет для обеспечения такого уровня жизни.`;
                icon = '🐻';
            } else {
                message = `Ого! Ваш углеродный след (${Math.round(lastResult)} кг) тяжелее школьного автобуса. Если все будут жить так, нам нужно ${planets} планеты!`;
                icon = '🚌';
            }

            factText.textContent = message;
            factIcon.textContent = icon;
            factBlock.style.display = 'block';
        });
}
