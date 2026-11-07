@echo off
echo ======================================================================
echo Starting AI-Powered Smart Irrigation FastAPI Backend...
echo ======================================================================
echo URL:      http://127.0.0.1:8000
echo Swagger:  http://127.0.0.1:8000/docs
echo Health:   http://127.0.0.1:8000/api/health
echo ======================================================================
set PYTHONPATH=%CD%\backend;%PYTHONPATH%
python -m uvicorn app.main:app --app-dir backend --reload --host 127.0.0.1 --port 8000
pause
