# MindMeter MoCA optional CV service

Optional OpenCV augmentation for clock-drawing images. The primary drawing
analysis in MindMeter is stroke-vector geometry in TypeScript
(`src/lib/moca/ai/analyzers/clock-drawing.ts`); this service only adds
raster-image circle candidates when OpenCV is installed.

```bash
pip install -r requirements.txt
python app.py   # 127.0.0.1:8792 (MOCA_CV_HOST / MOCA_CV_PORT)
python -m unittest test_cv -v
```

Endpoints:
- `GET /health` → `{status, cv2Available, numpyAvailable}`
- `POST /analyze/clock-strokes` `{strokes:[{kind,points:[{x,y,t}]}]}` →
  NumPy Kasa circle fit `{circle:{cx,cy,radius,residualRms,circularity,completeness}|null}`
- `POST /analyze/clock-image` `{imageBase64}` → Hough circle candidates,
  or **503** when OpenCV is unavailable (never fabricates detections)

Config: `MOCA_CV_HOST`, `MOCA_CV_PORT`. Not required for normal operation.
