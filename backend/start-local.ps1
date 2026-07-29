$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
npm install
npm run build
npm run start:dev
