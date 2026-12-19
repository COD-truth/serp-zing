@echo off
cd /d "%~dp0dist"
echo SERP-ZING demarre sur http://localhost:8080  (fermez cette fenetre pour arreter)
start "" http://localhost:8080/index.html
where python >nul 2>nul && (python -m http.server 8080 & goto :eof)
where py >nul 2>nul && (py -m http.server 8080 & goto :eof)
npx --yes serve -l 8080 .
