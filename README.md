# ATM Monitoring System

Real-time ATM fleet monitoring with ML-powered root cause classification.

## Tech Stack

| Layer     | Technology                         |
|-----------|------------------------------------|
| Backend   | Python 3.12 · Flask 3.1            |
| ML        | scikit-learn 1.8 · numpy 2.4 · pandas 3.0 · scipy 1.17 |
| Frontend  | React 18 · Vite 5 · DM Sans        |
| Model     | RandomForest · F1-macro 0.984 (5-fold CV) |

## Setup

### Backend
```bash
cd backend
pip install flask scikit-learn numpy pandas scipy joblib
python main.py
# Server starts on http://localhost:8000
```

### Frontend
```bash
cd frontend
npm install
npm run dev
# Opens on http://localhost:5173
```

## Features

- **Live ATM Grid** — colour-coded cells (green/yellow/orange/blue/red/grey) by health state
- **ML Classification** — RandomForest trained on 12,780 records, 6 failure classes
- **Dual ISP failover** — ATMs auto-switch ISP on degradation
- **Hardware failures** — never auto-resolve, require human technician acknowledgement
- **Demo scenarios** — inject failures with region/ISP targeting
- **Dark / Light theme**
- **Tabbed UI** — Fleet, Incidents, Engine Log
