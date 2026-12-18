@echo off
rem ======================================================================
rem  360 gradi - apre il sito in locale, nel modo giusto.
rem  Aprendo index.html con un doppio clic il browser blocca le parti 3D
rem  (intro con la Terra, l'aereo e le nuvole; modello delle Isole Eolie).
rem  Questo file avvia un piccolo server sul computer e apre il sito
rem  all'indirizzo http://localhost:8360/
rem  NON va pubblicato online insieme al sito.
rem ======================================================================
cd /d "%~dp0"
title Sito 360 gradi - lascia aperta questa finestra
echo.
echo   Sito 360 gradi in locale: http://localhost:8360/
echo   Lascia aperta questa finestra mentre guardi il sito.
echo   Per spegnerlo basta chiudere la finestra.
echo.
start "" /min cmd /c "timeout /t 2 /nobreak >nul & start http://localhost:8360/"
python -m http.server 8360 --bind 127.0.0.1
if errorlevel 1 (
  echo.
  echo   Se il sito si e' aperto nel browser va tutto bene: era gia' avviato.
  echo   Se invece non si apre, manca Python: installalo da https://www.python.org
  echo.
  pause
)
