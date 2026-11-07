@echo off
echo ======================================================================
echo Starting AI-Powered Smart Irrigation FastAPI Backend...
echo ======================================================================
echo URL:      http://127.0.0.1:8000
echo Swagger:  http://127.0.0.1:8000/docs
echo Health:   http://127.0.0.1:8000/api/health
echo ======================================================================
python -m uvicorn backend.app.main:app --reload --host 127.0.0.1 --port 8000
pause
