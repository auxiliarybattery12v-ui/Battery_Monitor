// 1. Chart Setup (White/Glass Theme)
const ctx = document.getElementById('batteryChart').getContext('2d');
Chart.defaults.color = 'rgba(255, 255, 255, 0.7)';
Chart.defaults.font.family = "'Poppins', sans-serif";

const batteryChart = new Chart(ctx, {
    type: 'line',
    data: {
        labels: [],
        datasets: [{
            label: 'Voltage',
            borderColor: '#ffffff',
            backgroundColor: 'rgba(255, 255, 255, 0.1)',
            borderWidth: 2,
            data: [],
            tension: 0.4,
            fill: true,
            pointRadius: 0,
            pointHoverRadius: 6
        }]
    },
    options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
            x: { grid: { color: 'rgba(255, 255, 255, 0.05)' } },
            y: { grid: { color: 'rgba(255, 255, 255, 0.05)' } }
        }
    }
});

// 2. Audio System & Toggle Logic
const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
let isAudioEnabled = false;
let lastAlertTime = 0;

const toggleSwitch = document.getElementById('audio-toggle');
const audioLabel = document.getElementById('audio-label');

toggleSwitch.addEventListener('change', () => {
    if (audioCtx.state === 'suspended') audioCtx.resume();
    isAudioEnabled = toggleSwitch.checked;
    
    if (isAudioEnabled) {
        audioLabel.innerText = "SOUND ACTIVE";
        audioLabel.style.color = "#00d2ff";
        playSound(600, 'sine', 0.1);
    } else {
        audioLabel.innerText = "SOUND OFF";
        audioLabel.style.color = "rgba(255,255,255,0.7)";
    }
});

function playSound(freq, type, duration) {
    if (!isAudioEnabled) return;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
    gain.gain.setValueAtTime(0.1, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + duration);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + duration);
}

// 3. Main Data Loop
async function fetchData() {
    try {
        const response = await fetch('/api/latest');
        const data = await response.json();
        if (!data || data.error) return;

        // Update Numbers
        document.getElementById('volt-display').innerText = data.voltage.toFixed(2);
        document.getElementById('curr-display').innerText = data.current.toFixed(2);
        document.getElementById('temp-display').innerText = data.temperature.toFixed(1);
        document.getElementById('soc-display').innerText = data.soc.toFixed(0);

        // Update AI Panel
        const statusText = document.getElementById('ai-condition');
        const predText = document.getElementById('ai-prediction');
        const statusDot = document.getElementById('status-dot');

        statusText.innerText = data.healthStatus;
        predText.innerText = data.prediction;

        // Visual Logic
        if (data.maintenance) {
            statusText.style.color = "#ff4d4d"; // Red text
            statusDot.style.background = "#ff4d4d";
            statusDot.style.boxShadow = "0 0 15px #ff4d4d";
            
            // Audio Throttle
            const now = Date.now();
            if (now - lastAlertTime > 4000) {
                if (data.voltage < 0.1) playSound(100, 'square', 0.6); // Dead
                else if (data.voltage > 3.7) playSound(1000, 'sawtooth', 0.2); // High
                else playSound(200, 'triangle', 0.4); // Low
                lastAlertTime = now;
            }
        } else {
            statusText.style.color = "#ffffff";
            statusDot.style.background = "#00ff88";
            statusDot.style.boxShadow = "0 0 10px #00ff88";
        }

        // Update Graph
        const timeNow = new Date().toLocaleTimeString();
        if (batteryChart.data.labels.length > 20) {
            batteryChart.data.labels.shift();
            batteryChart.data.datasets[0].data.shift();
        }
        batteryChart.data.labels.push(timeNow);
        batteryChart.data.datasets[0].data.push(data.voltage);
        batteryChart.update();

    } catch (error) { console.error(error); }
}

setInterval(fetchData, 2000);