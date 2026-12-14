// PM2 layout for the non-clinical MoCA beta (Phase 8) — ports stay on localhost,
// the existing reverse proxy is the only public entry point. Do not expose 8791/8792.
module.exports = {
  apps: [
    {
      name: "mindmeter",
      cwd: ".",
      script: "node_modules/next/dist/bin/next",
      args: "start -p 3100",
      env: {
        NODE_ENV: "production",
        MOCA_STT_PROVIDER: "local-whisper",
        MOCA_WHISPER_ENDPOINT: "http://127.0.0.1:8791/transcribe",
        MOCA_CV_ENDPOINT: "http://127.0.0.1:8792",
        MOCA_STT_TIMEOUT_MS: "180000",
        MOCA_STT_MAX_CONCURRENT: "2",
        // Clinical/remote/external-AI stay off in beta:
        MOCA_CLINICAL_CONTENT_AUTHORIZED: "false",
        MOCA_CLINICAL_VALIDATION_COMPLETE: "false",
        MOCA_SECURITY_REVIEW_COMPLETE: "false",
        MOCA_REMOTE_ENABLED: "false",
        MOCA_EXTERNAL_AI_ENABLED: "false",
      },
    },
    {
      name: "mindmeter-moca-stt",
      cwd: "services/moca-stt",
      script: "python3",
      args: "app.py",
      env: {
        MOCA_STT_MODEL: "small",
        MOCA_STT_DEVICE: "cpu",
        MOCA_STT_COMPUTE_TYPE: "int8",
        MOCA_STT_HOST: "127.0.0.1",
        MOCA_STT_PORT: "8791",
        // Secondary model stays disabled until benchmarked on human speech:
        MOCA_STT_SECONDARY_MODEL: "",
      },
    },
    {
      name: "mindmeter-moca-cv",
      cwd: "services/moca-cv",
      script: "python3",
      args: "app.py",
      env: { MOCA_CV_HOST: "127.0.0.1", MOCA_CV_PORT: "8792" },
    },
  ],
};
