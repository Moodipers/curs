document.addEventListener('DOMContentLoaded', () => {
    const content = document.getElementById('contentArea');

    fetch('/api/get-achievements')
        .then(res => {
            if (res.status === 401) {
                // Не авторизован
                content.innerHTML = `
                    <div class="login-prompt">
                        <h1>Достижения недоступны</h1>
                        <p style="color: #555; font-size:1.1rem;">
                            Войдите в аккаунт, чтобы открывать награды за свои экологические успехи.
                        </p>
                        <a href="../html/login.html" class="btn-login">Войти в аккаунт</a>
                    </div>
                `;
                return null;
            }
            return res.json();
        })
        .then(data => {
            if (data) {
                let html = `<h1>Ваши достижения</h1><div class="achievements-grid">`;
                data.forEach(item => {
                    const st = item.unlocked ? 'unlocked' : 'locked';
                    const txt = item.unlocked ? 'Получено' : 'Закрыто';
                    html += `
                        <div class="card ${st}">
                            <div class="icon">${item.icon}</div>
                            <div class="title">${item.title}</div>
                            <div class="desc">${item.desc}</div>
                            <div class="status">${txt}</div>
                        </div>
                    `;
                });
                html += `</div>`;
                content.innerHTML = html;
            }
        })
        .catch(err => {
            if(!content.innerHTML.includes('login')) {
                content.innerHTML = '<p style="text-align:center">Ошибка загрузки</p>';
            }
        });
});
