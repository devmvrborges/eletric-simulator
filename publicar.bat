@echo off
setlocal
chcp 65001 >nul

REM ============================================================
REM  Envia o simulador para github.com/devmvrborges/eletric-simulator
REM  Uso:  publicar.bat "mensagem do commit"
REM ============================================================

set "REMOTO=https://github.com/devmvrborges/eletric-simulator.git"
set "MSG=%~1"
if "%MSG%"=="" set "MSG=Atualiza o Simulador Eletrico Residencial"

cd /d "%~dp0"

where git >nul 2>nul || (
  echo.
  echo [ERRO] O git nao esta instalado ou nao esta no PATH.
  echo        Baixe em https://git-scm.com/download/win
  echo.
  exit /b 1
)

if not exist ".git" (
  echo.
  echo [1/4] Primeira publicacao: iniciando o repositorio...
  git init || exit /b 1
  git branch -M main || exit /b 1
  git remote add origin "%REMOTO%" || exit /b 1
) else (
  echo.
  echo [1/4] Repositorio ja iniciado.
  git remote get-url origin >nul 2>nul || git remote add origin "%REMOTO%"
)

echo.
echo [2/4] Registrando os arquivos...
git add -A || exit /b 1

git diff --cached --quiet && (
  echo Nada mudou desde a ultima publicacao.
  exit /b 0
)

echo.
echo [3/4] Commit...
git commit -m "%MSG%" || exit /b 1

echo.
echo [4/4] Enviando para o GitHub...
git push -u origin main || (
  echo.
  echo [ERRO] Falha no push. Se pediu usuario e senha, autentique antes com:
  echo        gh auth login          ^(GitHub CLI^)
  exit /b 1
)

echo.
echo ============================================================
echo  Enviado.
echo  Repositorio: https://github.com/devmvrborges/eletric-simulator
echo  Site:        https://devmvrborges.github.io/eletric-simulator/
echo.
echo  Na primeira vez, ligue o Pages em Settings ^> Pages:
echo  Source = Deploy from a branch, Branch = main, pasta = / (root)
echo ============================================================
echo.
endlocal
