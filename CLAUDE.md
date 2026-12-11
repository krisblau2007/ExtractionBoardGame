# Extraction dungeon crawler (working title)

Browser-based, turn-based extraction RPG. Read the design before changing game behaviour:

@docs/DESIGN.md

## Running the application

Never start the application as a hidden or background process. Always start it in
a visible terminal window that Kris can stop with Ctrl+C. From PowerShell:

```powershell
Start-Process powershell -WorkingDirectory (Get-Location).Path -ArgumentList '-NoExit', '-Command', 'npm run dev'
```
