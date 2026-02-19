// 1. Chart Setup
const ctx = document.getElementById('batteryChart').getContext('2d');
Chart.defaults.color = 'rgba(255, 255, 255, 0.7)';
Chart.defaults.font.family = "'Poppins', sans-serif";

const batteryChart = new Chart(ctx, {
    type: 'line',
    data: {
        labels: [],
        datasets: [
            { label: 'Bat 1 Voltage', borderColor: '#00d2ff', backgroundColor: 'rgba(0, 210, 255, 0.1)', borderWidth: 2, data: [], tension: 0.4, pointRadius: 0 },
            { label: 'Bat 2 Voltage', borderColor: '#ff0055', backgroundColor: 'rgba(255, 0, 85, 0.1)', borderWidth: 2, data: [], tension: 0.4, pointRadius: 0 }
        ]
    },
    options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: true, position: 'top' } },
        scales: {
            x: { grid: { color: 'rgba(255, 255, 255, 0.05)' } },
            y: { grid: { color: 'rgba(255, 255, 255, 0.05)' } }
        }
    }
});

// 2. Audio Logic
const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
let isAudioEnabled = false;
let lastAlertTime = 0;
let previousSwitchReason = "";

document.getElementById('audio-toggle').addEventListener('change', (e) => {
    if (audioCtx.state === 'suspended') audioCtx.resume();
    isAudioEnabled = e.target.checked;
    const label = document.getElementById('audio-label');
    if (isAudioEnabled) {
        label.innerText = "SOUND ACTIVE"; label.style.color = "#00d2ff"; playSound(600, 'sine', 0.1);
    } else {
        label.innerText = "SOUND OFF"; label.style.color = "rgba(255,255,255,0.7)";
    }
});

function playSound(freq, type, duration) {
    if (!isAudioEnabled) return;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
    gain.gain.setValueAtTime(0.1, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + duration);
    osc.connect(gain); gain.connect(audioCtx.destination);
    osc.start(); osc.stop(audioCtx.currentTime + duration);
}

// 3. DEMO MODE ENGINE
let isDemoMode = false;
let demoScenario = 'normal'; // 'normal', 'undervoltage', 'overvoltage', 'thermal'

// Simulation State Variables
let simBat1_V = 11.6, simBat1_T = 32;
let simActive = 1, simReason = "System Boot";

const demoToggle = document.getElementById('demo-toggle');
const demoLabel = document.getElementById('demo-label');
const demoControls = document.getElementById('demo-controls');
const chartBadge = document.getElementById('chart-mode-badge');

demoToggle.addEventListener('change', (e) => {
    isDemoMode = e.target.checked;
    
    // Clear Chart Data so lines don't connect real and fake data
    batteryChart.data.labels = [];
    batteryChart.data.datasets[0].data = [];
    batteryChart.data.datasets[1].data = [];
    batteryChart.update();

    if (isDemoMode) {
        demoLabel.innerText = "DEMO MODE ON";
        demoLabel.className = "demo-text";
        demoControls.classList.remove('hidden');
        chartBadge.innerText = "SIMULATOR";
        chartBadge.className = "badge-demo";
        setDemoScenario('normal'); // Reset state
    } else {
        demoLabel.innerText = "LIVE MODE";
        demoLabel.className = "live-text";
        demoControls.classList.add('hidden');
        chartBadge.innerText = "LIVE";
        chartBadge.className = "badge-live";
    }
});

// Called by the HTML buttons
window.setDemoScenario = function(scenario) {
    demoScenario = scenario;
    if (scenario === 'normal') {
        simBat1_V = 11.6; simBat1_T = 32; simActive = 1; simReason = "Stable Operation";
    }
}

function generateDemoData() {
    // Add random noise so it looks like real sensor data
    const jitter = () => (Math.random() * 0.1 - 0.05);

    if (demoScenario === 'normal') {
        simBat1_V = 11.5 + jitter() * 2;
        simBat1_T = 32 + jitter();
    } else if (demoScenario === 'undervoltage') {
        simBat1_V -= 0.3; // Rapid drop
        if (simBat1_V < 11.0) { simActive = 2; simReason = "Bat 1 Undervoltage (<11V)"; }
    } else if (demoScenario === 'overvoltage') {
        simBat1_V += 0.3; // Rapid spike
        if (simBat1_V > 12.0) { simActive = 2; simReason = "Bat 1 Overvoltage (>12V)"; }
    } else if (demoScenario === 'thermal') {
        simBat1_V = 11.5 + jitter();
        simBat1_T += 2.0; // Rapid heating
        if (simBat1_T > 45.0) { simActive = 2; simReason = "Bat 1 Thermal Critical"; }
    }

    // Keep Bat 2 stable as a backup
    let simBat2_V = 11.8 + jitter();

    return {
        bat1: { v: Math.max(0, simBat1_V), i: 2.1 + jitter(), t: simBat1_T, soc: 80 + jitter() },
        bat2: { v: simBat2_V, i: (simActive===2 ? 2.0 : 0.0) + jitter(), t: 30 + jitter(), soc: 98 + jitter() },
        active_battery: simActive,
        switch_reason: simReason
    };
}


// 4. MAIN DATA LOOP
async function fetchData() {
    try {
        let data;

        // Routing Logic: Fetch Real DB Data OR Generate Fake Data
        if (isDemoMode) {
            data = generateDemoData();
        } else {
            const response = await fetch('/api/latest');
            data = await response.json();
            if (!data || data.error || !data.bat1) return;
        }

        // Populate Battery 1
        document.getElementById('b1-v').innerText = data.bat1.v.toFixed(2);
        document.getElementById('b1-i').innerText = data.bat1.i.toFixed(2);
        document.getElementById('b1-t').innerText = data.bat1.t.toFixed(1);
        document.getElementById('b1-soc').innerText = data.bat1.soc.toFixed(0);

        // Populate Battery 2
        document.getElementById('b2-v').innerText = data.bat2.v.toFixed(2);
        document.getElementById('b2-i').innerText = data.bat2.i.toFixed(2);
        document.getElementById('b2-t').innerText = data.bat2.t.toFixed(1);
        document.getElementById('b2-soc').innerText = data.bat2.soc.toFixed(0);

        // UI Elements
        const p1 = document.getElementById('panel-bat1');
        const p2 = document.getElementById('panel-bat2');
        const activeText = document.getElementById('active-bat-text');
        const relayDot = document.getElementById('relay-dot');
        const aiCond = document.getElementById('ai-condition');
        const aiStatusDot = document.getElementById('status-dot');

        document.getElementById('switch-reason-text').innerText = data.switch_reason;

        // Smart Switch Visual Logic
        if (data.active_battery === 1) {
            activeText.innerText = "ACTIVE: BATTERY 1";
            relayDot.style.background = "#00d2ff"; relayDot.style.boxShadow = "0 0 15px #00d2ff";
            p1.className = "battery-panel glass-panel is-active";
            p2.className = "battery-panel glass-panel is-inactive";
        } else {
            activeText.innerText = "ACTIVE: BATTERY 2 (AUX)";
            relayDot.style.background = "#ff0055"; relayDot.style.boxShadow = "0 0 15px #ff0055";
            p2.className = "battery-panel glass-panel is-active";
            p1.className = "battery-panel glass-panel is-inactive";
        }

        // Error Detection & Alarms
        let isErrorState = data.switch_reason.includes("Undervoltage") || 
                           data.switch_reason.includes("Overvoltage") || 
                           data.switch_reason.includes("Thermal");

        if (isErrorState) {
            aiCond.innerText = "FAULT DETECTED";
            aiCond.style.color = "#ff4d4d";
            aiStatusDot.style.background = "#ff4d4d"; aiStatusDot.style.boxShadow = "0 0 10px #ff4d4d";
            
            if (data.switch_reason !== previousSwitchReason) playSound(1000, 'sawtooth', 0.5);
        } else {
            aiCond.innerText = "STABLE";
            aiCond.style.color = "#ffffff";
            aiStatusDot.style.background = "#00ff88"; aiStatusDot.style.boxShadow = "0 0 10px #00ff88";
        }
        
        previousSwitchReason = data.switch_reason;

        // Update Graph
        const timeNow = new Date().toLocaleTimeString();
        if (batteryChart.data.labels.length > 20) {
            batteryChart.data.labels.shift();
            batteryChart.data.datasets[0].data.shift();
            batteryChart.data.datasets[1].data.shift();
        }
        batteryChart.data.labels.push(timeNow);
        batteryChart.data.datasets[0].data.push(data.bat1.v);
        batteryChart.data.datasets[1].data.push(data.bat2.v);
        batteryChart.update();

    } catch (error) { console.error("Data Error:", error); }
}

setInterval(fetchData, 2000);