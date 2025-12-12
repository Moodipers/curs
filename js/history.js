document.addEventListener('DOMContentLoaded', () => {
    loadHistoryPage();
});

function loadHistoryPage() {
    const container = document.getElementById('historyContent');

    fetch('/api/get-history')
        .then(res => {
            if (res.status === 401) {
                container.innerHTML = `
                    <div class="empty-message">
                        <h3>Вы не авторизованы</h3>
                        <p>Пожалуйста, войдите в аккаунт, чтобы просматривать историю.</p>
                        <a href="../html/login.html" style="color:#27ae60; font-weight:bold;">Войти</a>
                    </div>
                `;
                throw new Error('Not authorized');
            }
            return res.json();
        })
        .then(rows => {
            if (!rows || rows.length === 0) {
                container.innerHTML = '<div class="empty-message">История расчетов пуста. Сделайте первый расчет!</div>';
                return;
            }

            // Создаем таблицу
            let html = `
                <table>
                    <thead>
                        <tr>
                            <th>Дата</th>
                            <th>Всего CO₂e (кг/год)</th>
                            <th>Оценка</th>
                        </tr>
                    </thead>
                    <tbody>
            `;

            rows.forEach(row => {
                const total = Math.round(row.total_co2);
                // Определяем цвет и текст оценки
                let scoreClass = 'score-high';
                let scoreText = 'Высокий';
                
                if (total < 2000) {
                    scoreClass = 'score-low';
                    scoreText = 'Низкий';
                } else if (total < 6000) {
                    scoreClass = 'score-mid';
                    scoreText = 'Средний';
                }

                html += `
                    <tr>
                        <td>${row.date}</td>
                        <td style="font-size: 1.1em;">${total.toLocaleString('ru-RU')}</td>
                        <td class="${scoreClass}">${scoreText}</td>
                    </tr>
                `;
            });

            html += `</tbody></table>`;
            container.innerHTML = html;
        })
        .catch(err => {
            if(err.message !== 'Not authorized') {
                container.innerHTML = '<p style="color:red; text-align:center">Ошибка загрузки данных</p>';
            }
        });
}
