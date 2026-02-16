require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const bodyParser = require('body-parser');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(bodyParser.json());
app.use(express.static('public'));

// MongoDB Connection
mongoose.connect(process.env.MONGO_URI)
  .then(() => console.log("✅ MongoDB Connected"))
  .catch(err => console.log("❌ DB Connection Error:", err));

// Schema
const DataSchema = new mongoose.Schema({
    voltage: Number,      
    current: Number,      
    temperature: Number,  
    soc: Number,          
    healthStatus: String, 
    maintenance: Boolean,
    prediction: String,
    timestamp: { type: Date, default: Date.now }
});

const BatteryData = mongoose.model('BatteryData', DataSchema);

// --- 🧠 AI ENGINE: Trend & Noise Filter ---
function analyzeBatterySystem(v, i, t, soc) {
    let status = "Optimal - Stable";
    let maintenance = false;
    
    // 1. LOAD THRESHOLDS (Strict Limits)
    const MAX_VOLT = parseFloat(process.env.VOLT_HIGH_LIMIT) || 3.7;
    const MIN_VOLT = parseFloat(process.env.VOLT_LOW_LIMIT) || 1.2;
    const MAX_TEMP = parseFloat(process.env.TEMP_CRITICAL) || 45;

    // 2. CRITICAL CHECKS (Violations Only)
    // We ignore minor fluctuations inside the safe zone (1.2V - 3.7V)
    
    if (v === 0 || v < 0.1) {
        status = "❌ DEAD BATTERY / DISCONNECTED";
        maintenance = true;
    } 
    else if (v > MAX_VOLT) {
        status = "⚠️ CRITICAL OVERCHARGE - BURNOUT RISK";
        maintenance = true;
    } 
    else if (v < MIN_VOLT) {
        status = "⚠️ CRITICAL LOW - BATTERY DRAINED";
        maintenance = true;
    } 
    else if (t > MAX_TEMP) {
        status = "🔥 OVERHEATING - STOP IMMEDIATELY";
        maintenance = true;
    }
    // Normal Operation Handling
    else {
        // Check for "Warning" zones (Close to limits but not violating)
        if (v > (MAX_VOLT - 0.1)) {
            status = "Warning: High Voltage (Near Limit)";
        } else if (v < (MIN_VOLT + 0.2)) {
            status = "Warning: Low Voltage (Recharge Soon)";
        } else {
            status = "System Healthy - Parameters Normal";
        }
    }

    return { status, maintenance };
}

// --- API ENDPOINTS ---
app.post('/api/upload', async (req, res) => {
    try {
        const { voltage, current, temperature, soc } = req.body;

        const analysis = analyzeBatterySystem(voltage, current, temperature, soc);

        // Add simplified prediction text (Placeholder for full HW algo if needed)
        const prediction = analysis.maintenance 
            ? "Action Required Immediately" 
            : "Trend Stable - No Issues Predicted";

        const newData = new BatteryData({
            voltage, current, temperature, soc,
            healthStatus: analysis.status,
            maintenance: analysis.maintenance,
            prediction: prediction
        });

        await newData.save();
        console.log(`📡 Rec: ${voltage}V | ${temperature}°C -> ${analysis.status}`);
        res.status(200).json({ message: "Data saved", analysis });

    } catch (error) {
        console.error("Server Error:", error);
        res.status(500).json({ error: "Server Error" });
    }
});

app.get('/api/latest', async (req, res) => {
    try {
        const data = await BatteryData.findOne().sort({ timestamp: -1 });
        res.json(data);
    } catch (error) {
        res.json({ error: "No data found" });
    }
});

app.listen(PORT, () => console.log(`🚀 Server running on http://localhost:${PORT}`));