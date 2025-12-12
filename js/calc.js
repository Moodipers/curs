// js/calc.js - Логика калькулятора + Авторизация + История

const C = {
    car_per_km:0.192,
    bus_per_km:0.105,
    train_per_km:0.041,
    electricity_kwh:0.40,
    gas_m3:2.00,
    waste_kg:0.30,
    flight_short:128,
    flight_med:195,
    flight_long:750,
    diet_meat: 1700,
    diet_mixed: 1000,
    diet_veg: 700,
    diet_vegan: 500
};

function byId(id){ return document.getElementById(id) }

// Инициализация при загрузке (включает проверку входа)
document.addEventListener('DOMContentLoaded', () => {
    // 1. Инициализация кнопок калькулятора
    byId('resetBtn').addEventListener('click', resetForm);
    byId('calcBtn').addEventListener('click', calculate);
    document.getElementById('ecoForm').addEventListener('keydown', (e)=>{
        if(e.key === 'Enter'){
            e.preventDefault();
            calculate();
        }
    });

    // 2. Логика авторизации и истории
    checkAuthAndSetupHistory();
});

// --- ОСНОВНОЙ РАСЧЕТ ---
function calculate(){
    // Считывание
    const carKmW = Number(byId('carKm').value) || 0;
    const busKmW = Number(byId('busKm').value) || 0;
    const trainKmW = Number(byId('trainKm').value) || 0;
    const flShort = Math.max(0, Number(byId('flShort').value) || 0);
    const flMed = Math.max(0, Number(byId('flMed').value) || 0);
    const flLong = Math.max(0, Number(byId('flLong').value) || 0);
    const elecMonth = Number(byId('elec').value) || 0;
    const gasMonth = Number(byId('gas').value) || 0;
    const diet = byId('diet').value;
    const wasteKgW = Number(byId('waste').value) || 0;
    const recyclePercent = Math.min(100, Math.max(0, Number(byId('recycle').value) || 0));
    const household = Math.max(1, Math.floor(Number(byId('household').value) || 1));

    // Валидация
    const errEl = byId('error');
    errEl.style.display = 'none';
    if(carKmW < 0 || busKmW < 0 || trainKmW < 0){
        errEl.textContent = 'Километры не могут быть отрицательными';
        errEl.style.display='block'; return;
    }

    const weeksPerYear = 52;
    const monthsPerYear = 12;

    // Расчеты
    const car_annual = carKmW * weeksPerYear * C.car_per_km;
    const bus_annual = busKmW * weeksPerYear * C.bus_per_km;
    const train_annual = trainKmW * weeksPerYear * C.train_per_km;
    const flights_annual = flShort * C.flight_short + flMed * C.flight_med + flLong * C.flight_long;
    const electricity_annual = elecMonth * monthsPerYear * C.electricity_kwh;
    const gas_annual = gasMonth * monthsPerYear * C.gas_m3;

    let diet_annual = C.diet_mixed;
    if(diet === 'meat') diet_annual = C.diet_meat;
    if(diet === 'vegetarian') diet_annual = C.diet_veg;
    if(diet === 'vegan') diet_annual = C.diet_vegan;

    const waste_annual_house = wasteKgW * weeksPerYear;
    const waste_saved = waste_annual_house * (recyclePercent / 100) * 0.5;
    const waste_annual_net = Math.max(0, (waste_annual_house * C.waste_kg) - waste_saved * C.waste_kg);
    const waste_per_person = waste_annual_net / household;

    const electricity_per_person = electricity_annual / household;
    const gas_per_person = gas_annual / household;

    const transport_total = car_annual + bus_annual + train_annual;
    const energy_total = electricity_per_person + gas_per_person;
    const flights_total = flights_annual;
    const food_total = diet_annual;
    const waste_total = waste_per_person;

    const totalKg = transport_total + energy_total + flights_total + food_total + waste_total;

    const breakdown = [
        {key:'Транспорт', value: Math.round(transport_total)},
        {key:'Энергия', value: Math.round(energy_total)},
        {key:'Полёты', value: Math.round(flights_total)},
        {key:'Питание', value: Math.round(food_total)},
        {key:'Отходы', value: Math.round(waste_total)}
    ];

    showResults(totalKg, breakdown);

    // --- СОХРАНЕНИЕ В БАЗУ ---
    saveCalculationToDb(totalKg, breakdown);
}


function showResults(totalKg, breakdown){
    byId('resultsEmpty').style.display='none';
    const res = byId('results');
    res.style.display = 'block';
    byId('totalKg').textContent = `${Math.round(totalKg).toLocaleString('ru-RU')} кг CO₂e / год`;

    const tons = totalKg / 1000;
    const pill = byId('scoreText');
    const explain = byId('scoreExplain');
    pill.className = 'pill';

    if(tons < 2){
        pill.classList.add('low'); pill.textContent='Низкий';
        explain.textContent = 'Вы ниже среднего — продолжайте в том же духе';
    } else if(tons < 6){
        pill.classList.add('mid'); pill.textContent='Средний';
        explain.textContent = 'Умеренный след — есть хорошие возможности для улучшения';
    } else {
        pill.classList.add('high');pill.textContent='Высокий';
        explain.textContent = 'Ваш след высокий — стоит сфокусироваться на изменениях';
    }

    const tbody = byId('tableBody');
    tbody.innerHTML = '';
    breakdown.forEach(row=>{
        const tr = document.createElement('tr');
        const td1 = document.createElement('td'); td1.textContent = row.key;
        const td2 = document.createElement('td'); td2.style.textAlign = 'right'; td2.textContent = row.value.toLocaleString('ru-RU');
        tr.appendChild(td1); tr.appendChild(td2);
        tbody.appendChild(tr);
    });

    const bars = byId('barsContainer');
    bars.innerHTML = '';
    const total = breakdown.reduce((s,r)=>s + (r.value||0), 0) || 1;
    
    breakdown.forEach(item=>{
        const row = document.createElement('div'); row.className = 'bar-row';
        const label = document.createElement('div'); label.className = 'bar-label'; label.textContent = item.key;
        const barWrap = document.createElement('div'); barWrap.className = 'bar';
        const inner = document.createElement('i');
        const pct = Math.round((item.value / total) * 100);
        inner.style.width = '0%';
        barWrap.appendChild(inner);
        row.appendChild(label); row.appendChild(barWrap);
        bars.appendChild(row);
        setTimeout(()=> inner.style.width = pct + '%', 50);
    });

    const dominant = breakdown.slice().sort((a,b)=>b.value-a.value)[0];
    byId('adviceText').innerHTML = generateAdvice(dominant.key, breakdown, total);
}

function generateAdvice(dominantKey, breakdown, total){
    const find = (name) => (breakdown.find(b=>b.key.includes(name))||{value:0}).value;
    const p = (val)=> Math.round((val/total)*100);
    
    // Упростил ключи поиска для надежности
    if(dominantKey.includes('Транспорт')) return `<p>Транспорт — ${p(find('Транспорт'))}%. Чаще ходите пешком или используйте автобус.</p>`;
    if(dominantKey.includes('Энергия')) return `<p>Энергия — ${p(find('Энергия'))}%. Экономьте свет и тепло дома.</p>`;
    if(dominantKey.includes('Полёты')) return `<p>Полёты — ${p(find('Полёты'))}%. Летайте реже, выбирайте поезда.</p>`;
    if(dominantKey.includes('Питание')) return `<p>Питание — ${p(find('Питание'))}%. Меньше мяса, больше овощей.</p>`;
    if(dominantKey.includes('Отходы')) return `<p>Отходы — ${p(find('Отходы'))}%. Сортируйте мусор.</p>`;
    return `<p>Попробуйте снизить потребление во всех сферах.</p>`;
}

function resetForm(){
    document.getElementById('ecoForm').reset();
    // сброс значений по умолчанию
    byId('trainKm').value = 100;
    byId('elec').value = 250;
    byId('gas').value = 50;
    byId('waste').value = 5;
    byId('recycle').value = 30;
    byId('household').value = 1;
    byId('results').style.display = 'none';
    byId('resultsEmpty').style.display = 'block';
}

// --- ФУНКЦИИ БЭКЕНДА ---

function checkAuthAndSetupHistory() {
    fetch('/api/check-auth')
        .then(res => res.json())
        .then(data => {
            const loginLink = document.querySelector('a[href*="login.html"]');
            
            // Находим нашу новую кнопку (ссылку)
            const historyBtnLink = document.getElementById('historyBtnLink');

            if (data.authenticated) {
                // 1. Меняем Вход -> Выход
                if (loginLink) {
                    loginLink.href = "#";
                    const btn = loginLink.querySelector('button');
                    if(btn) btn.textContent = `Выход`;
                    loginLink.addEventListener('click', (e) => {
                        e.preventDefault();
                        fetch('/api/logout', { method: 'POST' }).then(() => window.location.reload());
                    });
                }
                
                // 2. Показываем кнопку истории (делаем видимой)
                if (historyBtnLink) {
                    historyBtnLink.style.display = 'inline-block';
                }
            }
        });
}


function saveCalculationToDb(totalKg, breakdown) {
    fetch('/api/save-calc', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ totalKg, breakdown })
    }).then(res => {
        if (res.ok) console.log("Сохранено");
    });
}

function loadHistory() {
    const list = byId('historyList');
    list.innerHTML = 'Загрузка...';
    
    fetch('/api/get-history')
        .then(res => res.json())
        .then(rows => {
            list.innerHTML = '';
            if (!rows || rows.length === 0) {
                list.innerHTML = '<div class="small muted">История пуста</div>';
                return;
            }
            rows.forEach(row => {
                const div = document.createElement('div');
                div.style = "padding: 10px; border-bottom: 1px solid #eee; font-size: 0.9rem;";
                div.innerHTML = `
                    <span style="font-weight:bold; color:#2c3e50;">${row.date}</span>: 
                    <span style="color:#27ae60;">${Math.round(row.total_co2)} кг CO₂e</span>
                `;
                list.appendChild(div);
            });
        })
        .catch(() => list.innerHTML = 'Ошибка загрузки');
}
