@echo off
echo ======================================================================
echo Starting Next.js Frontend Dashboard...
echo ======================================================================
echo Farmer Dashboard: http://localhost:3000
echo.
cd frontend
if exist .next\BUILD_ID (
    echo Cleaning stale production build cache...
    rmdir /s /q .next
)
npm run dev
pause
