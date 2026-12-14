#!/usr/bin/env bash
# MoCA beta health check (Phase 8): Next health, STT liveness/readiness, CV readiness.
# Usage: ./scripts/health-check.sh [base_url]   (default http://127.0.0.1:3100)
set -u
BASE="${1:-http://127.0.0.1:3100}"
echo "== Next /api/moca/health =="
curl -sS --max-time 10 "$BASE/api/moca/health" || echo "UNREACHABLE"
echo
echo "== STT /health (liveness + model) =="
curl -sS --max-time 10 http://127.0.0.1:8791/health || echo "UNREACHABLE"
echo
echo "== STT /ready (inference warmed) =="
curl -sS -w "\nHTTP:%{http_code}\n" --max-time 10 http://127.0.0.1:8791/ready || echo "UNREACHABLE"
echo "== CV /ready =="
curl -sS -w "\nHTTP:%{http_code}\n" --max-time 10 http://127.0.0.1:8792/ready || echo "UNREACHABLE"
