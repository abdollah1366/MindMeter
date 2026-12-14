# Install MoCA STT dependencies + pre-download the Whisper model (Windows).
# Usage:  .\install.ps1 [tiny|base|small|medium|large-v3]   (default: small)
param([string]$Model = "small")
$ErrorActionPreference = "Stop"
python -m pip install -r "$PSScriptRoot\requirements.txt"
# Pre-download weights so first /health is fast and readiness is real.
python -c "from faster_whisper import WhisperModel; import sys; m=WhisperModel(sys.argv[1], device='cpu', compute_type='int8'); print('model ready:', sys.argv[1])" $Model
Write-Host "Done. Start with:  python app.py   (env MOCA_STT_MODEL=$Model)"
Write-Host "Cache location:    $env:HF_HOME (default %USERPROFILE%\.cache\huggingface)"
