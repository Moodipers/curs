// js/script.js - Обновленный с Профилем

document.addEventListener('DOMContentLoaded', () => {
    checkAuthStatusGlobal();
    
    if(document.getElementById('mainGear')) createGearTeeth();
    if(document.getElementById('ecoSlider')) updateSlider();
});

function checkAuthStatusGlobal() {
    fetch('/api/check-auth')
        .then(res => res.json())
        .then(data => {
            // 1. Вход/Выход
            const loginLink = document.querySelector('a[href*="login.html"]');
            
            if (data.authenticated && loginLink) {
                loginLink.href = "#";
                const btn = loginLink.querySelector('button');
                if(btn) btn.textContent = `Выход`;
                
                loginLink.addEventListener('click', (e) => {
                    e.preventDefault();
                    fetch('/api/logout', { method: 'POST' })
                        .then(() => window.location.reload());
                });

                // 2. Добавляем пункты меню
                addNavLink('achievements.html', 'Достижения');
                
                // НОВОЕ: Ссылка на Профиль
                addNavLink('profile.html', 'Профиль');
            }
        })
        .catch(err => console.error("Auth check failed", err));
}

function addNavLink(filename, text) {
    const navDiv = document.querySelector('.nav_list div'); 
    if (navDiv) {
        if (document.querySelector(`a[href*="${filename}"]`)) return;
        const li = document.createElement('li');
        li.innerHTML = `<a href="../html/${filename}">${text}</a>`;
        navDiv.appendChild(li);
    }
}

// Старые функции для About Us
function createGearTeeth() {
    const gear = document.getElementById('mainGear');
    if(!gear) return;
    const teethCount = 8;
    for (let i = 0; i < teethCount; i++) {
        const tooth = document.createElement('div');
        tooth.className = 'gear-tooth';
        tooth.style.transform = `translate(-50%, -50%) rotate(${i * (360 / teethCount)}deg) translateX(40px)`;
        gear.appendChild(tooth);
    }
}
function toggleTreeInfo() {
    const ti = document.getElementById('treeInfo');
    if(ti) ti.style.display = ti.style.display === 'block' ? 'none' : 'block';
}
function updateSlider() {
    const slider = document.getElementById('ecoSlider');
    if(!slider) return;
    const v = slider.value;
    let m = '', t = '';
    if (v <= 25) { m = `${v}% - Эко`; t = 'Отличный результат!'; }
    else if (v <= 50) { m = `${v}% - Умеренно`; t = 'Хороший баланс.'; }
    else if (v <= 75) { m = `${v}% - Высокое`; t = 'Стоит задуматься.'; }
    else { m = `${v}% - Чрезмерное`; t = 'Очень высокий след.'; }
    document.getElementById('sliderValue').textContent = m;
    document.getElementById('ecoImpact').textContent = t;
}
