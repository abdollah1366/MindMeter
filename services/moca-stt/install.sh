#!/usr/bin/env bash
# Install MoCA STT dependencies + pre-download the Whisper model (Linux/macOS).
# Usage: ./install.sh [tiny|base|small|medium|large-v3]   (default: small)
set -euo pipefail
MODEL="${1:-small}"
cd "$(dirname "$0")"
python3 -m pip install -r requirements.txt
python3 -c "from faster_whisper import WhisperModel; import sys; WhisperModel(sys.argv[1], device='cpu', compute_type='int8'); print('model ready:', sys.argv[1])" "$MODEL"
echo "Done. Start with: MOCA_STT_MODEL=$MODEL python3 app.py"
echo "Cache location:   \${HF_HOME:-~/.cache/huggingface}"
