@echo off
echo ======================================================================
echo Starting Next.js Frontend Dashboard...
echo ======================================================================
echo Farmer Dashboard: http://localhost:3000
echo.
cd frontend
if exist .next\cache (
    echo Refreshing Next.js cache...
    rmdir /s /q .next\cache
)
npm run dev
pause
