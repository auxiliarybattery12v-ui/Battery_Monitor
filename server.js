require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const bodyParser = require('body-parser');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(bodyParser.json());
app.use(express.static(path.join(__dirname, 'public')));

// MongoDB Connection
mongoose.connect(process.env.MONGO_URI)
  .then(() => console.log("✅ MongoDB Connected"))
  .catch(err => console.log("❌ DB Connection Error:", err));

// Updated Schema for Dual Batteries
const DataSchema = new mongoose.Schema({
    bat1: { v: Number, i: Number, t: Number, soc: Number },
    bat2: { v: Number, i: Number, t: Number, soc: Number },
    active_battery: Number,
    switch_reason: String,
    timestamp: { type: Date, default: Date.now }
});

const BatteryData = mongoose.model('BatteryData', DataSchema);

// --- API ENDPOINTS ---
app.post('/api/upload', async (req, res) => {
    try {
        const payload = req.body;
        
        const newData = new BatteryData(payload);
        await newData.save();
        
        console.log(`📡 Rec: Bat1[${payload.bat1.v}V] | Bat2[${payload.bat2.v}V] | Active: ${payload.active_battery}`);
        res.status(200).json({ message: "Data saved successfully" });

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

// Explicit Route for HTML
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Bind to 0.0.0.0 for Cloud Deployment (Render)
app.listen(PORT, '0.0.0.0', () => {
    console.log(`🚀 Server running on Port ${PORT}`);
});